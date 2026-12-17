(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SudokuEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GRID_SIZE = 9;
  const BOX_SIZE = 3;
  const CELL_COUNT = 81;
  const ALL_DIGITS_MASK = 0x3fe; // Bits 1..9 set

  const DIFFICULTY_TARGETS = {
    easy: 40,
    medium: 32,
    hard: 25
  };

  // Precompute row, column, box indices and unique peers for each cell 0..80
  const CELL_META = Array.from({ length: CELL_COUNT }, (_, idx) => {
    const row = Math.floor(idx / GRID_SIZE);
    const col = idx % GRID_SIZE;
    const box = Math.floor(row / BOX_SIZE) * BOX_SIZE + Math.floor(col / BOX_SIZE);
    return { row, col, box };
  });

  const ROWS = Array.from({ length: GRID_SIZE }, (_, r) =>
    Array.from({ length: GRID_SIZE }, (__, c) => r * GRID_SIZE + c)
  );
  const COLS = Array.from({ length: GRID_SIZE }, (_, c) =>
    Array.from({ length: GRID_SIZE }, (__, r) => r * GRID_SIZE + c)
  );
  const BOXES = Array.from({ length: GRID_SIZE }, (_, b) => {
    const startRow = Math.floor(b / BOX_SIZE) * BOX_SIZE;
    const startCol = (b % BOX_SIZE) * BOX_SIZE;
    const cells = [];
    for (let dr = 0; dr < BOX_SIZE; dr++) {
      for (let dc = 0; dc < BOX_SIZE; dc++) {
        cells.push((startRow + dr) * GRID_SIZE + (startCol + dc));
      }
    }
    return cells;
  });

  const PEERS = Array.from({ length: CELL_COUNT }, (_, idx) => {
    const { row, col, box } = CELL_META[idx];
    const set = new Set([...ROWS[row], ...COLS[col], ...BOXES[box]]);
    set.delete(idx);
    return Array.from(set);
  });

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function bitCount(mask) {
    let count = 0;
    let m = mask;
    while (m) {
      m &= m - 1;
      count++;
    }
    return count;
  }

  function initMasks(board) {
    const rowMasks = new Int32Array(GRID_SIZE);
    const colMasks = new Int32Array(GRID_SIZE);
    const boxMasks = new Int32Array(GRID_SIZE);

    for (let i = 0; i < CELL_COUNT; i++) {
      const val = board[i];
      if (val === 0) continue;
      if (val < 1 || val > 9) return null;

      const bit = 1 << val;
      const { row, col, box } = CELL_META[i];
      if ((rowMasks[row] & bit) || (colMasks[col] & bit) || (boxMasks[box] & bit)) {
        return null;
      }
      rowMasks[row] |= bit;
      colMasks[col] |= bit;
      boxMasks[box] |= bit;
    }

    return { rowMasks, colMasks, boxMasks };
  }

  function solveInternal(board, limit, randomize, firstSolutionOut) {
    const work = board.slice();
    const masks = initMasks(work);
    if (!masks) return 0;

    const { rowMasks, colMasks, boxMasks } = masks;
    let solutions = 0;

    function backtrack() {
      let bestIdx = -1;
      let bestMask = 0;
      let bestCount = 10;

      for (let i = 0; i < CELL_COUNT; i++) {
        if (work[i] !== 0) continue;
        const { row, col, box } = CELL_META[i];
        const candidates = ALL_DIGITS_MASK & ~(rowMasks[row] | colMasks[col] | boxMasks[box]);
        const count = bitCount(candidates);

        if (count === 0) return; // Dead end
        if (count < bestCount) {
          bestIdx = i;
          bestMask = candidates;
          bestCount = count;
          if (count === 1) break;
        }
      }

      if (bestIdx === -1) {
        solutions++;
        if (solutions === 1 && firstSolutionOut) {
          for (let i = 0; i < CELL_COUNT; i++) {
            firstSolutionOut[i] = work[i];
          }
        }
        return;
      }

      const digits = [];
      for (let d = 1; d <= 9; d++) {
        if (bestMask & (1 << d)) digits.push(d);
      }
      const order = randomize ? shuffle(digits) : digits;
      const { row, col, box } = CELL_META[bestIdx];

      for (let k = 0; k < order.length; k++) {
        const d = order[k];
        const bit = 1 << d;

        work[bestIdx] = d;
        rowMasks[row] |= bit;
        colMasks[col] |= bit;
        boxMasks[box] |= bit;

        backtrack();

        work[bestIdx] = 0;
        rowMasks[row] &= ~bit;
        colMasks[col] &= ~bit;
        boxMasks[box] &= ~bit;

        if (solutions >= limit) return;
      }
    }

    backtrack();
    return solutions;
  }

  function countSolutions(board, limit) {
    const cap = typeof limit === 'number' && limit > 0 ? limit : 2;
    return solveInternal(board, cap, false, null);
  }

  function solve(board) {
    const solution = new Array(CELL_COUNT).fill(0);
    const found = solveInternal(board, 1, false, solution);
    return found > 0 ? solution : null;
  }

  function generateSolvedBoard() {
    const empty = new Array(CELL_COUNT).fill(0);
    const solution = new Array(CELL_COUNT).fill(0);
    solveInternal(empty, 1, true, solution);
    return solution;
  }

  function carvePuzzle(solution, targetClues) {
    const puzzle = solution.slice();
    const indices = shuffle(Array.from({ length: CELL_COUNT }, (_, i) => i));
    let remainingClues = CELL_COUNT;

    for (let i = 0; i < indices.length; i++) {
      if (remainingClues <= targetClues) break;
      const idx = indices[i];
      const backup = puzzle[idx];
      puzzle[idx] = 0;

      if (countSolutions(puzzle, 2) !== 1) {
        puzzle[idx] = backup;
      } else {
        remainingClues--;
      }
    }

    return { puzzle, clues: remainingClues };
  }

  const puzzleCache = {
    easy: null,
    medium: null,
    hard: null
  };

  function generatePuzzleFresh(difficulty) {
    const level = Object.prototype.hasOwnProperty.call(DIFFICULTY_TARGETS, difficulty)
      ? difficulty
      : 'medium';
    const targetClues = DIFFICULTY_TARGETS[level];

    let bestCandidate = null;

    // Make up to 4 fast attempts to match both target clue count and human-logic tier
    for (let attempt = 0; attempt < 4; attempt++) {
      const solution = generateSolvedBoard();
      const result = carvePuzzle(solution, targetClues);
      const grade = gradePuzzleDifficulty(result.puzzle);

      const clueGap = Math.max(0, result.clues - targetClues);
      let tierPenalty = 0;
      if (level === 'easy' && grade.tier > 1) tierPenalty = 20 * grade.tier;
      if (level === 'medium' && grade.tier === 3) tierPenalty = 12;
      if (level === 'medium' && grade.tier === 1) tierPenalty = 4;
      if (level === 'hard' && grade.tier === 1) tierPenalty = 18;
      if (level === 'hard' && grade.tier === 2 && grade.advancedSteps < 2) tierPenalty = 6;

      const score = clueGap * 5 + tierPenalty;

      if (!bestCandidate || score < bestCandidate.score) {
        bestCandidate = {
          difficulty: level,
          puzzle: result.puzzle,
          solution,
          clues: result.clues,
          grade,
          score
        };
      }

      if (score === 0) break;
    }

    return {
      difficulty: bestCandidate.difficulty,
      puzzle: bestCandidate.puzzle,
      solution: bestCandidate.solution,
      clues: bestCandidate.clues,
      grade: bestCandidate.grade
    };
  }

  function warmPuzzle(difficulty) {
    const level = Object.prototype.hasOwnProperty.call(DIFFICULTY_TARGETS, difficulty)
      ? difficulty
      : 'medium';
    if (!puzzleCache[level]) {
      puzzleCache[level] = generatePuzzleFresh(level);
    }
  }

  function generatePuzzle(difficulty) {
    const level = Object.prototype.hasOwnProperty.call(DIFFICULTY_TARGETS, difficulty)
      ? difficulty
      : 'medium';
    if (puzzleCache[level]) {
      const cached = puzzleCache[level];
      puzzleCache[level] = null;
      return {
        difficulty: cached.difficulty,
        puzzle: cached.puzzle.slice(),
        solution: cached.solution.slice(),
        clues: cached.clues,
        grade: cached.grade
      };
    }
    return generatePuzzleFresh(level);
  }

  function collectUnitDuplicates(board, unitCells, conflicts) {
    const firstSeenByDigit = new Int16Array(10);
    firstSeenByDigit.fill(-1);

    for (let i = 0; i < unitCells.length; i++) {
      const idx = unitCells[i];
      const val = board[idx];
      if (val < 1 || val > 9) continue;

      const prev = firstSeenByDigit[val];
      if (prev === -1) {
        firstSeenByDigit[val] = idx;
      } else {
        conflicts.add(prev);
        conflicts.add(idx);
      }
    }
  }

  function findBoxConflicts(board) {
    const conflicts = new Set();
    for (let b = 0; b < GRID_SIZE; b++) {
      collectUnitDuplicates(board, BOXES[b], conflicts);
    }
    return conflicts;
  }

  function findConflicts(board) {
    const conflicts = new Set();
    for (let u = 0; u < GRID_SIZE; u++) {
      collectUnitDuplicates(board, ROWS[u], conflicts);
      collectUnitDuplicates(board, COLS[u], conflicts);
      collectUnitDuplicates(board, BOXES[u], conflicts);
    }
    return conflicts;
  }

  function isSolved(board) {
    for (let i = 0; i < CELL_COUNT; i++) {
      if (board[i] < 1 || board[i] > 9) return false;
    }
    return findConflicts(board).size === 0;
  }

  function getPeers(idx) {
    return PEERS[idx];
  }

  function getCellMeta(idx) {
    return CELL_META[idx];
  }

  function getRowColMasks(board) {
    const rowMasks = new Int32Array(GRID_SIZE);
    const colMasks = new Int32Array(GRID_SIZE);
    for (let i = 0; i < CELL_COUNT; i++) {
      const val = board[i];
      if (val < 1 || val > 9) continue;
      const bit = 1 << val;
      const { row, col } = CELL_META[i];
      rowMasks[row] |= bit;
      colMasks[col] |= bit;
    }
    return { rowMasks, colMasks };
  }

  function findNoteRowColConflicts(board, cellIndex, digit) {
    const { row, col } = CELL_META[cellIndex];
    const rowMatches = [];
    const colMatches = [];

    for (let i = 0; i < GRID_SIZE; i++) {
      const rIdx = ROWS[row][i];
      if (rIdx !== cellIndex && board[rIdx] === digit) {
        rowMatches.push(rIdx);
      }
      const cIdx = COLS[col][i];
      if (cIdx !== cellIndex && board[cIdx] === digit) {
        colMatches.push(cIdx);
      }
    }

    return {
      rowMatches,
      colMatches,
      hasConflict: rowMatches.length > 0 || colMatches.length > 0
    };
  }

  function getCandidatesMask(board, cellIndex) {
    if (board[cellIndex] !== 0) return 0;
    let used = 0;
    const peers = PEERS[cellIndex];
    for (let i = 0; i < peers.length; i++) {
      const val = board[peers[i]];
      if (val >= 1 && val <= 9) {
        used |= 1 << val;
      }
    }
    return ALL_DIGITS_MASK & ~used;
  }

  function computeAllCandidateMasks(board) {
    const masks = new Int32Array(CELL_COUNT);
    for (let i = 0; i < CELL_COUNT; i++) {
      if (board[i] === 0) {
        masks[i] = getCandidatesMask(board, i);
      }
    }
    return masks;
  }

  /**
   * Finds pointing-line eliminations originating from a 3x3 section:
   * when all legal candidates for digit `d` in `boxIndex` sit on a single row or column,
   * `d` can be removed from notes along that matching row/column outside the box.
   */
  function findBoxPointingEliminations(board, boxIndex) {
    const masks = computeAllCandidateMasks(board);
    const boxCells = BOXES[boxIndex];
    const eliminations = [];

    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const rowsSeen = new Set();
      const colsSeen = new Set();

      for (let i = 0; i < boxCells.length; i++) {
        const cell = boxCells[i];
        if ((masks[cell] & bit) !== 0) {
          const meta = CELL_META[cell];
          rowsSeen.add(meta.row);
          colsSeen.add(meta.col);
        }
      }

      if (rowsSeen.size === 1) {
        const targetRow = Array.from(rowsSeen)[0];
        const targetCells = ROWS[targetRow].filter((c) => CELL_META[c].box !== boxIndex);
        eliminations.push({ digit: d, lineType: 'row', lineIndex: targetRow, targetCells });
      }
      if (colsSeen.size === 1) {
        const targetCol = Array.from(colsSeen)[0];
        const targetCells = COLS[targetCol].filter((c) => CELL_META[c].box !== boxIndex);
        eliminations.push({ digit: d, lineType: 'column', lineIndex: targetCol, targetCells });
      }
    }

    return eliminations;
  }

  function countEmptyInUnit(board, unitCells) {
    let empty = 0;
    for (let i = 0; i < unitCells.length; i++) {
      if (board[unitCells[i]] === 0) empty++;
    }
    return empty;
  }

  function isHiddenSingleInUnit(candidateMasks, unitCells, cellIndex, digitBit) {
    if ((candidateMasks[cellIndex] & digitBit) === 0) return false;
    for (let i = 0; i < unitCells.length; i++) {
      const idx = unitCells[i];
      if (idx !== cellIndex && (candidateMasks[idx] & digitBit) !== 0) {
        return false;
      }
    }
    return true;
  }

  function applyLockedAndPairReductions(board, baseMasks) {
    const reduced = new Int32Array(baseMasks);
    let usedLocked = false;
    let usedPair = false;

    // Locked Candidates (Pointing in boxes)
    for (let b = 0; b < GRID_SIZE; b++) {
      const boxCells = BOXES[b];
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        const rowsSeen = new Set();
        const colsSeen = new Set();
        for (let i = 0; i < boxCells.length; i++) {
          const c = boxCells[i];
          if ((baseMasks[c] & bit) !== 0) {
            rowsSeen.add(CELL_META[c].row);
            colsSeen.add(CELL_META[c].col);
          }
        }
        if (rowsSeen.size === 1) {
          const r = Array.from(rowsSeen)[0];
          ROWS[r].forEach((c) => {
            if (CELL_META[c].box !== b && (reduced[c] & bit) !== 0) {
              reduced[c] &= ~bit;
              usedLocked = true;
            }
          });
        }
        if (colsSeen.size === 1) {
          const col = Array.from(colsSeen)[0];
          COLS[col].forEach((c) => {
            if (CELL_META[c].box !== b && (reduced[c] & bit) !== 0) {
              reduced[c] &= ~bit;
              usedLocked = true;
            }
          });
        }
      }
    }

    // Naked Pairs across rows, columns, and boxes
    const allUnits = ROWS.concat(COLS, BOXES);
    for (let u = 0; u < allUnits.length; u++) {
      const unit = allUnits[u];
      const byMask = new Map();
      for (let i = 0; i < unit.length; i++) {
        const c = unit[i];
        const m = baseMasks[c];
        if (m !== 0 && bitCount(m) === 2) {
          if (!byMask.has(m)) byMask.set(m, []);
          byMask.get(m).push(c);
        }
      }
      byMask.forEach((pairCells, pairMask) => {
        if (pairCells.length === 2) {
          for (let i = 0; i < unit.length; i++) {
            const c = unit[i];
            if (c !== pairCells[0] && c !== pairCells[1] && (reduced[c] & pairMask) !== 0) {
              reduced[c] &= ~pairMask;
              usedPair = true;
            }
          }
        }
      });
    }

    return { reduced, usedLocked, usedPair };
  }

  function findFirstHumanMove(board, masks, units) {
    for (let i = 0; i < CELL_COUNT; i++) {
      if (board[i] === 0 && bitCount(masks[i]) === 1) {
        for (let d = 1; d <= 9; d++) {
          if (masks[i] === (1 << d)) return { index: i, digit: d };
        }
      }
    }
    for (let u = 0; u < units.length; u++) {
      const unit = units[u];
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let matchCell = -1;
        let count = 0;
        for (let i = 0; i < unit.length; i++) {
          const c = unit[i];
          if ((masks[c] & bit) !== 0) {
            matchCell = c;
            count++;
            if (count > 1) break;
          }
        }
        if (count === 1) return { index: matchCell, digit: d };
      }
    }
    return null;
  }

  function gradePuzzleDifficulty(puzzle) {
    const work = puzzle.slice();
    const allUnits = ROWS.concat(COLS, BOXES);
    let maxTier = 1;
    let advancedSteps = 0;

    while (true) {
      let emptyLeft = false;
      for (let i = 0; i < CELL_COUNT; i++) {
        if (work[i] === 0) {
          emptyLeft = true;
          break;
        }
      }
      if (!emptyLeft) break;

      const masks = computeAllCandidateMasks(work);
      const basicMove = findFirstHumanMove(work, masks, allUnits);
      if (basicMove) {
        work[basicMove.index] = basicMove.digit;
        continue;
      }

      const { reduced } = applyLockedAndPairReductions(work, masks);
      const reducedMove = findFirstHumanMove(work, reduced, allUnits);
      if (reducedMove) {
        maxTier = Math.max(maxTier, 2);
        advancedSteps++;
        work[reducedMove.index] = reducedMove.digit;
        continue;
      }

      maxTier = 3;
      break;
    }

    return {
      tier: maxTier,
      advancedSteps,
      solvedWithoutGuessing: maxTier <= 2
    };
  }

  function analyzePlacementLogic(boardBefore, notesBefore, cellIndex, digit) {
    const grid = boardBefore.slice();
    grid[cellIndex] = 0; // Treat target as open cell before placing `digit`
    const meta = CELL_META[cellIndex];
    const digitBit = 1 << digit;

    // 1. Full House (Last Free Cell in Row, Column, or 3x3 Box)
    if (countEmptyInUnit(grid, BOXES[meta.box]) === 1) {
      return {
        technique: 'full_house_box',
        message: `Full House (3×3 Box)! ${digit} completed the last open cell in this section — keep scanning almost-finished boxes!`
      };
    }
    if (countEmptyInUnit(grid, ROWS[meta.row]) === 1) {
      return {
        technique: 'full_house_row',
        message: `Full House (Row ${meta.row + 1})! ${digit} filled the final open spot in this row — keep spotting nearly complete lines!`
      };
    }
    if (countEmptyInUnit(grid, COLS[meta.col]) === 1) {
      return {
        technique: 'full_house_col',
        message: `Full House (Column ${meta.col + 1})! ${digit} filled the final open spot in this column — keep scanning nearly complete columns!`
      };
    }

    const candidateMasks = computeAllCandidateMasks(grid);

    // 2. Naked Single (Sole Candidate)
    if (candidateMasks[cellIndex] === digitBit) {
      return {
        technique: 'naked_single',
        message: `Naked Single! Row, column, and 3×3 section eliminated every digit except ${digit} — keep cross-checking intersecting units for sole candidates!`
      };
    }

    // 3. Hidden Single (Box Cross-Hatching, Row, Column)
    if (isHiddenSingleInUnit(candidateMasks, BOXES[meta.box], cellIndex, digitBit)) {
      return {
        technique: 'hidden_single_box',
        message: `Box Cross-Hatching (Hidden Single)! This was the only cell in the 3×3 section where ${digit} could fit — keep cross-hatching boxes, it's your sharpest tool!`
      };
    }
    if (isHiddenSingleInUnit(candidateMasks, ROWS[meta.row], cellIndex, digitBit)) {
      return {
        technique: 'hidden_single_row',
        message: `Hidden Single (Row ${meta.row + 1})! ${digit} had no other valid spot in this row — keep scanning rows for unique candidates!`
      };
    }
    if (isHiddenSingleInUnit(candidateMasks, COLS[meta.col], cellIndex, digitBit)) {
      return {
        technique: 'hidden_single_col',
        message: `Hidden Single (Column ${meta.col + 1})! ${digit} had no other valid spot in this column — keep scanning columns for lonely digits!`
      };
    }

    // 4. Locked Candidates (Pointing) / Naked Pair reductions
    const { reduced, usedLocked, usedPair } = applyLockedAndPairReductions(grid, candidateMasks);
    const solvedByReduction =
      reduced[cellIndex] === digitBit ||
      isHiddenSingleInUnit(reduced, BOXES[meta.box], cellIndex, digitBit) ||
      isHiddenSingleInUnit(reduced, ROWS[meta.row], cellIndex, digitBit) ||
      isHiddenSingleInUnit(reduced, COLS[meta.col], cellIndex, digitBit);

    if (solvedByReduction) {
      if (usedLocked && !usedPair) {
        return {
          technique: 'locked_candidates',
          message: `Locked Candidates! Pointing candidates along a row or column ruled out alternatives for ${digit} — great advanced scanning, keep using it!`
        };
      }
      if (usedPair) {
        return {
          technique: 'naked_pair',
          message: `Pair & Intersection Logic! Eliminating paired candidates isolated ${digit} here — keep hunting for pairs and locked lines!`
        };
      }
    }

    // 5. Note-Assisted Elimination
    if (notesBefore && notesBefore[cellIndex] === digitBit) {
      return {
        technique: 'note_single',
        message: `Note Elimination! Your pencil notes narrowed this cell down to ${digit} — keep using Notes to spot singles quickly!`
      };
    }

    // 6. Multi-step / Deep Deduction fallback
    return {
      technique: 'deduction',
      message: `Sharp Deduction! Correct placement of ${digit} — keep combining Notes with Cross-Hatching to uncover tough cells even faster!`
    };
  }

  function isUnitSolved(board, solution, unitCells) {
    for (let i = 0; i < unitCells.length; i++) {
      const idx = unitCells[i];
      if (board[idx] === 0 || board[idx] !== solution[idx]) {
        return false;
      }
    }
    return true;
  }

  function getCompletedUnitsAt(board, solution, cellIndex) {
    const meta = CELL_META[cellIndex];
    const unitDefs = [
      { id: `row-${meta.row}`, cells: ROWS[meta.row] },
      { id: `col-${meta.col}`, cells: COLS[meta.col] },
      { id: `box-${meta.box}`, cells: BOXES[meta.box] }
    ];

    const unitIds = [];
    const distanceByCell = new Map();

    for (let u = 0; u < unitDefs.length; u++) {
      const def = unitDefs[u];
      if (!isUnitSolved(board, solution, def.cells)) continue;
      unitIds.push(def.id);
      for (let i = 0; i < def.cells.length; i++) {
        const idx = def.cells[i];
        const cellMeta = CELL_META[idx];
        const dist = Math.abs(cellMeta.row - meta.row) + Math.abs(cellMeta.col - meta.col);
        const prev = distanceByCell.get(idx);
        if (prev === undefined || dist < prev) {
          distanceByCell.set(idx, dist);
        }
      }
    }

    const waveSteps = [];
    distanceByCell.forEach((step, index) => {
      waveSteps.push({ index, step });
    });
    return { unitIds, waveSteps };
  }

  return {
    GRID_SIZE,
    BOX_SIZE,
    CELL_COUNT,
    DIFFICULTY_TARGETS,
    ROWS,
    COLS,
    BOXES,
    getCellMeta,
    getPeers,
    getRowColMasks,
    findNoteRowColConflicts,
    getCandidatesMask,
    computeAllCandidateMasks,
    findBoxPointingEliminations,
    analyzePlacementLogic,
    getCompletedUnitsAt,
    gradePuzzleDifficulty,
    countSolutions,
    solve,
    generateSolvedBoard,
    generatePuzzle,
    warmPuzzle,
    findBoxConflicts,
    findConflicts,
    isSolved
  };
});
