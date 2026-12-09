(function () {
  'use strict';

  const STORAGE_KEY = 'sudoku_flash_app_state_v2';
  const PREFS_KEY = 'sudoku_flash_prefs_v1';
  const MAX_HISTORY = 200;
  const MAX_MISTAKES = 3;

  const confettiCanvas = document.getElementById('confetti-canvas');
  const homeScreenEl = document.getElementById('home-screen');
  const gameScreenEl = document.getElementById('game-screen');
  const homeDiffCards = Array.from(document.querySelectorAll('.home-diff-card'));
  const continueGameBtn = document.getElementById('continue-game-btn');
  const homeThemeBtn = document.getElementById('home-theme-btn');
  const themeBtn = document.getElementById('theme-btn');

  const boardEl = document.getElementById('board');
  const numpadEl = document.getElementById('numpad');
  const difficultyBadgeEl = document.getElementById('difficulty-badge');
  const remainingEl = document.getElementById('remaining-count');
  const mistakesPillEl = document.getElementById('mistakes-pill');
  const mistakesCountEl = document.getElementById('mistakes-count');
  const hintsCountEl = document.getElementById('hints-count');
  const timerEl = document.getElementById('timer-display');
  const statusMsgEl = document.getElementById('status-message');

  const homeBtn = document.getElementById('home-btn');
  const newGameBtn = document.getElementById('new-game-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const resumeBtn = document.getElementById('resume-btn');
  const pauseHomeBtn = document.getElementById('pause-home-btn');
  const playAgainBtn = document.getElementById('play-again-btn');
  const winHomeBtn = document.getElementById('win-home-btn');
  const retryBtn = document.getElementById('retry-btn');
  const gameoverHomeBtn = document.getElementById('gameover-home-btn');

  const undoBtn = document.getElementById('undo-btn');
  const eraseBtn = document.getElementById('erase-btn');
  const notesBtn = document.getElementById('notes-btn');
  const notesBadgeEl = document.getElementById('notes-badge');
  const hintBtn = document.getElementById('hint-btn');
  const checkBtn = document.getElementById('check-btn');
  const resetBtn = document.getElementById('reset-btn');
  const solveBtn = document.getElementById('solve-btn');

  const pauseOverlayEl = document.getElementById('pause-overlay');
  const winOverlayEl = document.getElementById('win-overlay');
  const winSummaryEl = document.getElementById('win-summary');
  const gameoverOverlayEl = document.getElementById('gameover-overlay');
  const gameoverSummaryEl = document.getElementById('gameover-summary');

  const cellEls = [];
  const valueEls = [];
  const noteDigitEls = [];
  const numBtnEls = {};
  const numLeftEls = {};

  let timerIntervalId = null;
  let checkTimeoutId = null;
  let statusTimeoutId = null;
  let confettiRafId = null;
  let confettiWidth = 680;
  let confettiHeight = 900;

  const prefs = {
    theme: 'light'
  };

  const state = {
    screen: 'home',
    difficulty: 'medium',
    puzzle: [],
    solution: [],
    board: [],
    notes: [],
    hintedCells: [],
    history: [],
    selectedIndex: null,
    notesMode: false,
    mistakes: 0,
    hintsUsed: 0,
    elapsedSeconds: 0,
    isPaused: false,
    isCompleted: false,
    isSolvedByAuto: false,
    isGameOver: false,
    checkedWrong: new Set(),
    checkedOk: new Set(),
    lastPoppedIndex: -1,
    lastWrongIndex: -1,
    hasSavedGame: false
  };

  function formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function capitalize(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  function applyThemeUI() {
    document.documentElement.dataset.theme = prefs.theme;
    const label = prefs.theme === 'dark' ? 'Light' : 'Dark';
    if (homeThemeBtn) homeThemeBtn.textContent = label;
    if (themeBtn) themeBtn.textContent = label;
  }

  function loadPrefs() {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.theme === 'dark' || parsed.theme === 'light')) {
          prefs.theme = parsed.theme;
        }
      }
    } catch (_) {
      // Ignore storage errors in restricted environments
    }
    applyThemeUI();
  }

  function savePrefs() {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {
      // Ignore storage errors in restricted environments
    }
  }

  function toggleTheme() {
    prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
    savePrefs();
    applyThemeUI();
  }

  function setStatusMessage(text, tone, durationMs) {
    if (statusTimeoutId) {
      clearTimeout(statusTimeoutId);
      statusTimeoutId = null;
    }
    statusMsgEl.textContent = text || '';
    statusMsgEl.className = 'status-message' + (tone ? ' ' + tone : '');

    if (text && durationMs !== 0) {
      const timeout = typeof durationMs === 'number' ? durationMs : 6000;
      statusTimeoutId = setTimeout(() => {
        statusMsgEl.textContent = '';
        statusMsgEl.className = 'status-message';
      }, timeout);
    }
  }

  function clearCheckHighlights() {
    if (checkTimeoutId) {
      clearTimeout(checkTimeoutId);
      checkTimeoutId = null;
    }
    state.checkedWrong.clear();
    state.checkedOk.clear();
  }

  /* Confetti Celebration with Live Resize Handling */
  function resizeConfettiCanvas() {
    if (!confettiCanvas || !confettiRafId) return;
    const ctx = confettiCanvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiWidth = window.innerWidth || 680;
    confettiHeight = window.innerHeight || 900;
    confettiCanvas.width = Math.floor(confettiWidth * dpr);
    confettiCanvas.height = Math.floor(confettiHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stopConfetti() {
    if (confettiRafId) {
      cancelAnimationFrame(confettiRafId);
      confettiRafId = null;
    }
    if (confettiCanvas) {
      const ctx = confettiCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      }
      confettiCanvas.dataset.confettiActive = 'false';
    }
  }

  function launchConfetti() {
    if (!confettiCanvas) return;
    stopConfetti();

    const ctx = confettiCanvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiWidth = window.innerWidth || 680;
    confettiHeight = window.innerHeight || 900;
    confettiCanvas.width = Math.floor(confettiWidth * dpr);
    confettiCanvas.height = Math.floor(confettiHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    confettiCanvas.dataset.confettiActive = 'true';

    const colors = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#f97316'];
    const total = 140;

    function createParticle(i, useCannon) {
      const fromLeft = i % 2 === 0;
      const isCannon = useCannon && i < 90;
      const startX = isCannon
        ? (fromLeft ? confettiWidth * 0.22 : confettiWidth * 0.78)
        : confettiWidth * Math.random();
      const startY = isCannon ? confettiHeight * 0.55 : -20 - Math.random() * 140;
      const angle = isCannon
        ? (fromLeft ? -Math.PI * 0.35 : -Math.PI * 0.65) + (Math.random() - 0.5) * 0.65
        : Math.PI * 0.5;
      const speed = isCannon ? 6 + Math.random() * 9 : 1.5 + Math.random() * 3.5;

      return {
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 6,
        color: colors[i % colors.length],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.24,
        swayPhase: Math.random() * Math.PI * 2,
        isCircle: i % 5 === 0
      };
    }

    const particles = Array.from({ length: total }, (_, i) => createParticle(i, true));
    let lastBurstTime = performance.now();
    const burstIntervalMs = 2800;

    function frame(now) {
      ctx.clearRect(0, 0, confettiWidth, confettiHeight);

      const reburst = now - lastBurstTime >= burstIntervalMs;
      if (reburst) {
        lastBurstTime = now;
      }

      for (let i = 0; i < particles.length; i++) {
        if (reburst && i < 90) {
          particles[i] = createParticle(i, true);
        }

        const p = particles[i];
        p.vy += 0.22; // gravity
        p.vx *= 0.99;
        p.x += p.vx + Math.sin(now * 0.005 + p.swayPhase) * 0.6;
        p.y += p.vy;
        p.rotation += p.rotSpeed;

        if (p.y > confettiHeight + 40) {
          particles[i] = createParticle(i, false);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.isCircle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      confettiRafId = requestAnimationFrame(frame);
    }

    confettiRafId = requestAnimationFrame(frame);
  }

  function cloneSnapshot() {
    return {
      board: state.board.slice(),
      notes: state.notes.slice(),
      hintedCells: state.hintedCells.slice(),
      selectedIndex: state.selectedIndex
    };
  }

  function pushHistory() {
    state.history.push(cloneSnapshot());
    if (state.history.length > MAX_HISTORY) {
      state.history.shift();
    }
  }

  function saveState() {
    try {
      const payload = {
        difficulty: state.difficulty,
        puzzle: state.puzzle,
        solution: state.solution,
        board: state.board,
        notes: state.notes,
        hintedCells: state.hintedCells,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed,
        elapsedSeconds: state.elapsedSeconds,
        isCompleted: state.isCompleted,
        isSolvedByAuto: state.isSolvedByAuto,
        isGameOver: state.isGameOver
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      state.hasSavedGame = !state.isCompleted && !state.isGameOver && state.puzzle.length === 81;
    } catch (_) {
      // Ignore storage errors in restricted environments
    }
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);

      if (
        !parsed ||
        !Array.isArray(parsed.puzzle) ||
        !Array.isArray(parsed.solution) ||
        !Array.isArray(parsed.board) ||
        !Array.isArray(parsed.notes) ||
        !Array.isArray(parsed.hintedCells) ||
        parsed.puzzle.length !== 81 ||
        parsed.solution.length !== 81 ||
        parsed.board.length !== 81 ||
        parsed.notes.length !== 81 ||
        parsed.hintedCells.length !== 81
      ) {
        return false;
      }

      state.difficulty = ['easy', 'medium', 'hard'].includes(parsed.difficulty)
        ? parsed.difficulty
        : 'medium';
      state.puzzle = parsed.puzzle.slice();
      state.solution = parsed.solution.slice();
      state.board = parsed.board.slice();
      state.notes = parsed.notes.slice();
      state.hintedCells = parsed.hintedCells.map(Boolean);
      state.history = [];
      state.mistakes = Math.min(MAX_MISTAKES, Math.max(0, Number(parsed.mistakes) || 0));
      state.hintsUsed = Number(parsed.hintsUsed) || 0;
      state.elapsedSeconds = Number(parsed.elapsedSeconds) || 0;
      state.isCompleted = Boolean(parsed.isCompleted);
      state.isSolvedByAuto = Boolean(parsed.isSolvedByAuto);
      state.isGameOver = Boolean(parsed.isGameOver) || state.mistakes >= MAX_MISTAKES;
      state.isPaused = false;
      state.selectedIndex = findInitialSelection(state.board);
      state.hasSavedGame = !state.isCompleted && !state.isGameOver;
      return true;
    } catch (_) {
      return false;
    }
  }

  function findInitialSelection(board) {
    const firstEmpty = board.findIndex((v) => v === 0);
    return firstEmpty !== -1 ? firstEmpty : 0;
  }

  function findNextSmartCell(fromIdx) {
    const meta = SudokuEngine.getCellMeta(fromIdx);
    const boxCells = SudokuEngine.BOXES[meta.box];
    const posInBox = boxCells.indexOf(fromIdx);

    for (let offset = 1; offset < boxCells.length; offset++) {
      const candidate = boxCells[(posInBox + offset) % boxCells.length];
      if (state.board[candidate] === 0) {
        return candidate;
      }
    }

    for (let offset = 1; offset < SudokuEngine.CELL_COUNT; offset++) {
      const candidate = (fromIdx + offset) % SudokuEngine.CELL_COUNT;
      if (state.board[candidate] === 0) {
        return candidate;
      }
    }

    return fromIdx;
  }

  function startTimer() {
    stopTimer();
    timerIntervalId = setInterval(() => {
      if (state.screen === 'game' && !state.isPaused && !state.isCompleted && !state.isGameOver) {
        state.elapsedSeconds++;
        timerEl.textContent = formatTime(state.elapsedSeconds);
        if (state.elapsedSeconds % 5 === 0) {
          saveState();
        }
      }
    }, 1000);
  }

  function stopTimer() {
    if (timerIntervalId) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function showHomeScreen() {
    stopConfetti();
    stopTimer();
    state.screen = 'home';
    state.isPaused = false;
    homeScreenEl.classList.remove('hidden');
    gameScreenEl.classList.add('hidden');

    if (state.hasSavedGame && state.puzzle.length === 81 && !state.isCompleted && !state.isGameOver) {
      continueGameBtn.classList.remove('hidden');
      continueGameBtn.textContent =
        `Continue ${capitalize(state.difficulty)} (${formatTime(state.elapsedSeconds)} • ${state.mistakes}/${MAX_MISTAKES} mistakes)`;
    } else {
      continueGameBtn.classList.add('hidden');
    }
  }

  function showGameScreen() {
    state.screen = 'game';
    homeScreenEl.classList.add('hidden');
    gameScreenEl.classList.remove('hidden');
  }

  function buildBoardDOM() {
    boardEl.innerHTML = '';
    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      const { row, col } = SudokuEngine.getCellMeta(i);
      const cellBtn = document.createElement('button');
      cellBtn.type = 'button';
      cellBtn.className = 'cell';
      cellBtn.dataset.index = String(i);
      cellBtn.setAttribute('role', 'gridcell');
      cellBtn.setAttribute('aria-label', `Row ${row + 1}, Column ${col + 1}`);

      if (col === 2 || col === 5) cellBtn.classList.add('box-right');
      if (row === 2 || row === 5) cellBtn.classList.add('box-bottom');
      if (col === 8) cellBtn.classList.add('edge-right');
      if (row === 8) cellBtn.classList.add('edge-bottom');

      const valSpan = document.createElement('span');
      valSpan.className = 'cell-value';

      const notesGrid = document.createElement('div');
      notesGrid.className = 'cell-notes';
      const digitSpans = [null];
      for (let d = 1; d <= 9; d++) {
        const noteSpan = document.createElement('span');
        noteSpan.className = 'note-digit';
        noteSpan.textContent = String(d);
        notesGrid.appendChild(noteSpan);
        digitSpans.push(noteSpan);
      }

      cellBtn.appendChild(valSpan);
      cellBtn.appendChild(notesGrid);
      cellBtn.addEventListener('click', () => selectCell(i));

      boardEl.appendChild(cellBtn);
      cellEls.push(cellBtn);
      valueEls.push(valSpan);
      noteDigitEls.push(digitSpans);
    }
  }

  function buildNumpadDOM() {
    numpadEl.innerHTML = '';
    for (let d = 1; d <= 9; d++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'num-btn';
      btn.dataset.digit = String(d);
      btn.setAttribute('aria-label', `Digit ${d}`);

      const digitSpan = document.createElement('span');
      digitSpan.className = 'digit';
      digitSpan.textContent = String(d);

      const leftSpan = document.createElement('span');
      leftSpan.className = 'left';
      leftSpan.textContent = '9';

      btn.appendChild(digitSpan);
      btn.appendChild(leftSpan);
      btn.addEventListener('click', () => handleDigitInput(d));

      numpadEl.appendChild(btn);
      numBtnEls[d] = btn;
      numLeftEls[d] = leftSpan;
    }
  }

  function startNewGame(difficulty) {
    if (difficulty) {
      state.difficulty = difficulty;
    }
    stopConfetti();
    clearCheckHighlights();

    const generated = SudokuEngine.generatePuzzle(state.difficulty);
    state.puzzle = generated.puzzle;
    state.solution = generated.solution;
    state.board = generated.puzzle.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.hintedCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.history = [];
    state.selectedIndex = findInitialSelection(state.board);
    state.mistakes = 0;
    state.hintsUsed = 0;
    state.elapsedSeconds = 0;
    state.isPaused = false;
    state.isCompleted = false;
    state.isSolvedByAuto = false;
    state.isGameOver = false;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;

    showGameScreen();
    setStatusMessage(`${capitalize(state.difficulty)} puzzle ready (${generated.clues} clues).`);
    startTimer();
    saveState();
    render();
  }

  function retryCurrentPuzzle() {
    if (state.puzzle.length !== SudokuEngine.CELL_COUNT) {
      startNewGame(state.difficulty);
      return;
    }
    stopConfetti();
    clearCheckHighlights();

    state.board = state.puzzle.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.hintedCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.history = [];
    state.selectedIndex = findInitialSelection(state.board);
    state.mistakes = 0;
    state.hintsUsed = 0;
    state.elapsedSeconds = 0;
    state.isPaused = false;
    state.isCompleted = false;
    state.isSolvedByAuto = false;
    state.isGameOver = false;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;

    showGameScreen();
    setStatusMessage('Retrying puzzle — 3 mistakes available.');
    startTimer();
    saveState();
    render();
  }

  function continueSavedGame() {
    if (!state.hasSavedGame || state.puzzle.length !== SudokuEngine.CELL_COUNT) {
      startNewGame('medium');
      return;
    }
    stopConfetti();
    clearCheckHighlights();
    state.isPaused = false;
    showGameScreen();
    startTimer();
    render();
  }

  function selectCell(idx) {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver) return;
    state.selectedIndex = idx;
    render();
  }

  function isCellLocked(idx) {
    return state.puzzle[idx] !== 0 || state.hintedCells[idx];
  }

  function eliminateNotesOnPlacement(cellIndex, digit, applyBoxLocked) {
    const bit = ~(1 << digit);
    const peers = SudokuEngine.getPeers(cellIndex);
    let directCleared = 0;

    for (let i = 0; i < peers.length; i++) {
      const peerIdx = peers[i];
      if ((state.notes[peerIdx] & (1 << digit)) !== 0) {
        state.notes[peerIdx] &= bit;
        directCleared++;
      }
    }

    let lockedCleared = 0;
    if (applyBoxLocked && SudokuEngine.findConflicts(state.board).size === 0) {
      const { box } = SudokuEngine.getCellMeta(cellIndex);
      const pointing = SudokuEngine.findBoxPointingEliminations(state.board, box);
      for (let p = 0; p < pointing.length; p++) {
        const entry = pointing[p];
        const lockedBit = 1 << entry.digit;
        for (let t = 0; t < entry.targetCells.length; t++) {
          const targetIdx = entry.targetCells[t];
          if ((state.notes[targetIdx] & lockedBit) !== 0) {
            state.notes[targetIdx] &= ~lockedBit;
            lockedCleared++;
          }
        }
      }
    }

    return {
      directCleared,
      lockedCleared,
      totalCleared: directCleared + lockedCleared
    };
  }

  function handleDigitInput(digit) {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    const idx = state.selectedIndex;
    if (idx === null || idx < 0 || idx >= SudokuEngine.CELL_COUNT) {
      setStatusMessage('Select a cell first.', 'warning');
      return;
    }

    if (isCellLocked(idx)) {
      setStatusMessage('Given and hinted clues are locked.', 'warning');
      return;
    }

    clearCheckHighlights();

    if (state.notesMode) {
      if (state.board[idx] !== 0) {
        setStatusMessage('Erase the placed number before adding notes.', 'warning');
        return;
      }
      const wasPresent = (state.notes[idx] & (1 << digit)) !== 0;
      pushHistory();
      state.notes[idx] ^= 1 << digit;
      state.lastPoppedIndex = -1;
      state.lastWrongIndex = -1;

      if (!wasPresent) {
        const rowColCheck = SudokuEngine.findNoteRowColConflicts(state.board, idx, digit);
        if (rowColCheck.hasConflict) {
          const where =
            rowColCheck.rowMatches.length > 0 && rowColCheck.colMatches.length > 0
              ? 'row and column'
              : rowColCheck.rowMatches.length > 0
                ? 'row'
                : 'column';
          setStatusMessage(
            `Note ${digit} highlighted in light red — ${digit} is already in this ${where}.`,
            'error'
          );
        } else {
          setStatusMessage('');
        }
      }

      saveState();
      render();
      return;
    }

    if (state.board[idx] === digit && state.notes[idx] === 0) {
      return;
    }

    const boardBefore = state.board.slice();
    const notesBefore = state.notes.slice();
    const isCorrect = digit === state.solution[idx];

    pushHistory();
    state.board[idx] = digit;
    state.notes[idx] = 0;

    if (isCorrect) {
      const cleanup = eliminateNotesOnPlacement(idx, digit, true);
      state.lastPoppedIndex = idx;
      state.lastWrongIndex = -1;

      if (SudokuEngine.isSolved(state.board)) {
        checkCompletion();
      } else {
        state.selectedIndex = findNextSmartCell(idx);
        const logic = SudokuEngine.analyzePlacementLogic(boardBefore, notesBefore, idx, digit);
        const noteSuffix =
          cleanup.totalCleared > 0
            ? ` (Cleared ${cleanup.totalCleared} matching ${cleanup.totalCleared === 1 ? 'note' : 'notes'}.)`
            : '';
        setStatusMessage(logic.message + noteSuffix, 'logic', 7500);
      }
    } else {
      state.mistakes++;
      state.lastPoppedIndex = -1;
      state.lastWrongIndex = idx;

      const boxConflicts = SudokuEngine.findBoxConflicts(state.board);
      const allConflicts = SudokuEngine.findConflicts(state.board);

      if (state.mistakes >= MAX_MISTAKES) {
        state.isGameOver = true;
        stopTimer();
        setStatusMessage(`Game Over — reached ${MAX_MISTAKES}/${MAX_MISTAKES} mistakes.`, 'error', 0);
      } else {
        const remainingMistakes = MAX_MISTAKES - state.mistakes;
        const leftLabel = remainingMistakes === 1 ? '1 mistake left' : `${remainingMistakes} mistakes left`;
        if (boxConflicts.has(idx)) {
          setStatusMessage(`Repeating ${digit} in this 3×3 section! (${leftLabel}.)`, 'error');
        } else if (allConflicts.has(idx)) {
          setStatusMessage(`Repeating ${digit} in row or column! (${leftLabel}.)`, 'error');
        } else {
          setStatusMessage(`Wrong number (${digit})! (${leftLabel}.)`, 'error');
        }
      }
    }

    saveState();
    render();
  }

  function handleErase() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    const idx = state.selectedIndex;
    if (idx === null) return;

    if (isCellLocked(idx)) {
      setStatusMessage('Given and hinted clues cannot be erased.', 'warning');
      return;
    }

    if (state.board[idx] === 0 && state.notes[idx] === 0) {
      return;
    }

    clearCheckHighlights();
    pushHistory();
    state.board[idx] = 0;
    state.notes[idx] = 0;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;
    saveState();
    render();
  }

  function handleUndo() {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver || state.history.length === 0) return;

    clearCheckHighlights();
    const prev = state.history.pop();
    state.board = prev.board;
    state.notes = prev.notes;
    state.hintedCells = prev.hintedCells;
    if (typeof prev.selectedIndex === 'number') {
      state.selectedIndex = prev.selectedIndex;
    }
    state.isCompleted = SudokuEngine.isSolved(state.board);
    state.isSolvedByAuto = false;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;

    if (!state.isCompleted && !timerIntervalId) {
      startTimer();
    }

    saveState();
    render();
  }

  function toggleNotesMode() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    state.notesMode = !state.notesMode;
    render();
  }

  function handleHint() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    clearCheckHighlights();

    let target = -1;
    if (
      state.selectedIndex !== null &&
      !isCellLocked(state.selectedIndex) &&
      state.board[state.selectedIndex] !== state.solution[state.selectedIndex]
    ) {
      target = state.selectedIndex;
    } else {
      const candidates = [];
      for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
        if (!isCellLocked(i) && state.board[i] !== state.solution[i]) {
          candidates.push(i);
        }
      }
      if (candidates.length === 0) return;
      target = candidates[Math.floor(Math.random() * candidates.length)];
    }

    pushHistory();
    const correctDigit = state.solution[target];
    state.board[target] = correctDigit;
    state.notes[target] = 0;
    state.hintedCells[target] = true;
    eliminateNotesOnPlacement(target, correctDigit, true);

    state.selectedIndex = target;
    state.hintsUsed++;
    state.lastPoppedIndex = target;
    state.lastWrongIndex = -1;

    const { row, col } = SudokuEngine.getCellMeta(target);
    setStatusMessage(`Hint placed at Row ${row + 1}, Column ${col + 1}.`, 'success');

    checkCompletion();
    saveState();
    render();
  }

  function handleCheck() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    clearCheckHighlights();

    let userPlacedCount = 0;
    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      if (isCellLocked(i) || state.board[i] === 0) continue;
      userPlacedCount++;
      if (state.board[i] === state.solution[i]) {
        state.checkedOk.add(i);
      } else {
        state.checkedWrong.add(i);
      }
    }

    if (userPlacedCount === 0) {
      setStatusMessage('Fill in at least one cell before checking.', 'warning');
      return;
    }

    if (state.checkedWrong.size === 0) {
      const remaining = state.board.filter((v) => v === 0).length;
      setStatusMessage(`Looking good! All ${userPlacedCount} entries match (${remaining} left).`, 'success');
    } else {
      setStatusMessage(
        `${state.checkedWrong.size} ${state.checkedWrong.size === 1 ? 'entry is' : 'entries are'} incorrect.`,
        'error'
      );
    }

    render();
    checkTimeoutId = setTimeout(() => {
      state.checkedWrong.clear();
      state.checkedOk.clear();
      render();
    }, 1800);
  }

  function handleReset() {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver) return;
    const hasProgress =
      state.board.some((val, i) => val !== state.puzzle[i]) ||
      state.notes.some((mask) => mask !== 0) ||
      state.hintedCells.some(Boolean);

    if (!hasProgress) {
      setStatusMessage('Board is already at the starting puzzle.');
      return;
    }

    stopConfetti();
    clearCheckHighlights();
    pushHistory();
    state.board = state.puzzle.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.hintedCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.isCompleted = false;
    state.isSolvedByAuto = false;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;

    if (!timerIntervalId) {
      startTimer();
    }
    setStatusMessage('Board reset to starting clues.');
    saveState();
    render();
  }

  function handleSolve() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    stopConfetti();
    clearCheckHighlights();
    pushHistory();
    state.board = state.solution.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.isCompleted = true;
    state.isSolvedByAuto = true;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;
    stopTimer();
    setStatusMessage('Solution revealed.');
    saveState();
    render();
  }

  function togglePause() {
    if (state.screen !== 'game' || state.isCompleted || state.isGameOver) return;
    state.isPaused = !state.isPaused;
    render();
  }

  function checkCompletion() {
    if (SudokuEngine.isSolved(state.board)) {
      state.isCompleted = true;
      state.isSolvedByAuto = false;
      stopTimer();
      setStatusMessage('Congratulations! Puzzle solved.', 'success');
      launchConfetti();
    }
  }

  function moveSelection(dRow, dCol) {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver) return;
    const current = state.selectedIndex === null ? 0 : state.selectedIndex;
    const meta = SudokuEngine.getCellMeta(current);
    const nextRow = Math.max(0, Math.min(8, meta.row + dRow));
    const nextCol = Math.max(0, Math.min(8, meta.col + dCol));
    state.selectedIndex = nextRow * 9 + nextCol;
    render();
  }

  function render() {
    if (state.screen !== 'game') return;

    const conflicts = SudokuEngine.findConflicts(state.board);
    const boxConflicts = SudokuEngine.findBoxConflicts(state.board);
    const { rowMasks, colMasks } = SudokuEngine.getRowColMasks(state.board);
    const selectedVal = state.selectedIndex !== null ? state.board[state.selectedIndex] : 0;
    const selectedMeta =
      state.selectedIndex !== null ? SudokuEngine.getCellMeta(state.selectedIndex) : null;

    const selectedBlockerSet = new Set();
    if (
      state.selectedIndex !== null &&
      state.board[state.selectedIndex] === 0 &&
      state.notes[state.selectedIndex] !== 0
    ) {
      const selNoteMask = state.notes[state.selectedIndex];
      for (let d = 1; d <= 9; d++) {
        if ((selNoteMask & (1 << d)) === 0) continue;
        const rowColCheck = SudokuEngine.findNoteRowColConflicts(state.board, state.selectedIndex, d);
        for (let r = 0; r < rowColCheck.rowMatches.length; r++) {
          selectedBlockerSet.add(rowColCheck.rowMatches[r]);
        }
        for (let c = 0; c < rowColCheck.colMatches.length; c++) {
          selectedBlockerSet.add(rowColCheck.colMatches[c]);
        }
      }
    }

    const digitCounts = new Array(10).fill(0);
    let emptyCount = 0;

    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      const val = state.board[i];
      if (val === 0) {
        emptyCount++;
      } else {
        digitCounts[val]++;
      }

      const cellEl = cellEls[i];
      const valEl = valueEls[i];
      const noteMask = state.notes[i];
      const meta = SudokuEngine.getCellMeta(i);
      const isLocked = isCellLocked(i);
      const isWrongEntry = !isLocked && val !== 0 && val !== state.solution[i];
      const hasConflict = conflicts.has(i) || boxConflicts.has(i);

      cellEl.classList.remove(
        'selected',
        'peer',
        'same-number',
        'given',
        'user-filled',
        'hint-filled',
        'conflict',
        'wrong-entry',
        'wrong-shake',
        'checked-wrong',
        'checked-ok',
        'has-note-conflict',
        'note-blocker',
        'pop'
      );

      if (state.puzzle[i] !== 0) {
        cellEl.classList.add('given');
      } else if (state.hintedCells[i]) {
        cellEl.classList.add('hint-filled');
      } else if (val !== 0) {
        cellEl.classList.add('user-filled');
      }

      if (i === state.selectedIndex) {
        cellEl.classList.add('selected');
      } else if (selectedMeta) {
        if (
          meta.row === selectedMeta.row ||
          meta.col === selectedMeta.col ||
          meta.box === selectedMeta.box
        ) {
          cellEl.classList.add('peer');
        }
        if (selectedVal !== 0 && val === selectedVal) {
          cellEl.classList.add('same-number');
        }
      }

      if (hasConflict) {
        cellEl.classList.add('conflict');
      }
      if (isWrongEntry) {
        cellEl.classList.add('wrong-entry');
      }
      if (selectedBlockerSet.has(i)) {
        cellEl.classList.add('note-blocker');
      }
      if (state.checkedWrong.has(i)) {
        cellEl.classList.add('checked-wrong');
      } else if (state.checkedOk.has(i)) {
        cellEl.classList.add('checked-ok');
      }

      if (i === state.lastPoppedIndex && val !== 0) {
        void cellEl.offsetWidth;
        cellEl.classList.add('pop');
      }
      if (i === state.lastWrongIndex && val !== 0) {
        void cellEl.offsetWidth;
        cellEl.classList.add('wrong-shake');
      }

      if (val !== 0) {
        valEl.textContent = String(val);
        for (let d = 1; d <= 9; d++) {
          noteDigitEls[i][d].classList.remove('active', 'match-highlight', 'note-conflict');
        }
      } else {
        valEl.textContent = '';
        let cellHasNoteConflict = false;
        for (let d = 1; d <= 9; d++) {
          const span = noteDigitEls[i][d];
          const hasNote = (noteMask & (1 << d)) !== 0;
          const isNoteConflict =
            hasNote &&
            ((rowMasks[meta.row] & (1 << d)) !== 0 || (colMasks[meta.col] & (1 << d)) !== 0);
          if (isNoteConflict) cellHasNoteConflict = true;

          span.classList.toggle('active', hasNote);
          span.classList.toggle('match-highlight', hasNote && selectedVal === d && !isNoteConflict);
          span.classList.toggle('note-conflict', isNoteConflict);
        }
        if (cellHasNoteConflict) {
          cellEl.classList.add('has-note-conflict');
        }
      }
    }

    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;

    const lockedInput = state.isPaused || state.isCompleted || state.isGameOver;

    for (let d = 1; d <= 9; d++) {
      const remaining = Math.max(0, 9 - digitCounts[d]);
      numLeftEls[d].textContent = String(remaining);
      numBtnEls[d].classList.toggle('completed', remaining === 0);
      numBtnEls[d].disabled = lockedInput;
    }

    difficultyBadgeEl.textContent = capitalize(state.difficulty);
    remainingEl.textContent = String(emptyCount);
    mistakesCountEl.textContent = `${state.mistakes} / ${MAX_MISTAKES}`;
    mistakesPillEl.classList.toggle('warn', state.mistakes === MAX_MISTAKES - 1);
    mistakesPillEl.classList.toggle('danger', state.mistakes >= MAX_MISTAKES);
    hintsCountEl.textContent = String(state.hintsUsed);
    timerEl.textContent = formatTime(state.elapsedSeconds);

    notesBtn.setAttribute('aria-pressed', state.notesMode ? 'true' : 'false');
    notesBadgeEl.textContent = state.notesMode ? 'ON' : 'OFF';

    undoBtn.disabled = lockedInput || state.history.length === 0;
    eraseBtn.disabled = lockedInput;
    notesBtn.disabled = lockedInput;
    hintBtn.disabled = lockedInput;
    checkBtn.disabled = lockedInput;
    resetBtn.disabled = state.isPaused || state.isGameOver;
    solveBtn.disabled = lockedInput;
    pauseBtn.disabled = state.isCompleted || state.isGameOver;
    pauseBtn.textContent = state.isPaused ? 'Resume' : 'Pause';

    // Overlays
    pauseOverlayEl.classList.toggle('hidden', !state.isPaused);
    pauseOverlayEl.setAttribute('aria-hidden', String(!state.isPaused));

    const showWin = state.isCompleted && !state.isSolvedByAuto;
    winOverlayEl.classList.toggle('hidden', !showWin);
    winOverlayEl.setAttribute('aria-hidden', String(!showWin));
    boardEl.classList.toggle('won', showWin);

    if (showWin) {
      const hintLabel = state.hintsUsed === 1 ? '1 hint' : `${state.hintsUsed} hints`;
      const mistakeLabel = state.mistakes === 1 ? '1 mistake' : `${state.mistakes} mistakes`;
      winSummaryEl.textContent =
        `${capitalize(state.difficulty)} solved in ${formatTime(state.elapsedSeconds)} (${mistakeLabel}, ${hintLabel})`;
    }

    gameoverOverlayEl.classList.toggle('hidden', !state.isGameOver);
    gameoverOverlayEl.setAttribute('aria-hidden', String(!state.isGameOver));
    if (state.isGameOver) {
      gameoverSummaryEl.textContent =
        `You reached ${MAX_MISTAKES}/${MAX_MISTAKES} mistakes on ${capitalize(state.difficulty)} (${formatTime(state.elapsedSeconds)}).`;
    }
  }

  function bindEvents() {
    homeDiffCards.forEach((card) => {
      card.addEventListener('click', () => {
        const chosen = card.dataset.difficulty || 'medium';
        startNewGame(chosen);
      });
    });

    homeThemeBtn.addEventListener('click', toggleTheme);
    themeBtn.addEventListener('click', toggleTheme);
    window.addEventListener('resize', resizeConfettiCanvas);

    continueGameBtn.addEventListener('click', continueSavedGame);

    homeBtn.addEventListener('click', showHomeScreen);
    pauseHomeBtn.addEventListener('click', showHomeScreen);
    winHomeBtn.addEventListener('click', showHomeScreen);
    gameoverHomeBtn.addEventListener('click', showHomeScreen);

    newGameBtn.addEventListener('click', () => startNewGame(state.difficulty));
    playAgainBtn.addEventListener('click', () => startNewGame(state.difficulty));
    retryBtn.addEventListener('click', retryCurrentPuzzle);

    pauseBtn.addEventListener('click', togglePause);
    resumeBtn.addEventListener('click', togglePause);
    undoBtn.addEventListener('click', handleUndo);
    eraseBtn.addEventListener('click', handleErase);
    notesBtn.addEventListener('click', toggleNotesMode);
    hintBtn.addEventListener('click', handleHint);
    checkBtn.addEventListener('click', handleCheck);
    resetBtn.addEventListener('click', handleReset);
    solveBtn.addEventListener('click', handleSolve);

    document.addEventListener('keydown', (e) => {
      if (state.screen !== 'game') return;
      if (e.altKey || e.metaKey) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.ctrlKey) return;

      const key = e.key;
      if (key >= '1' && key <= '9') {
        e.preventDefault();
        handleDigitInput(Number(key));
        return;
      }

      switch (key) {
        case 'Backspace':
        case 'Delete':
        case '0':
          e.preventDefault();
          handleErase();
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          moveSelection(-1, 0);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          moveSelection(1, 0);
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          moveSelection(0, -1);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          moveSelection(0, 1);
          break;
        case 'n':
        case 'N':
          e.preventDefault();
          toggleNotesMode();
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          handleUndo();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          togglePause();
          break;
      }
    });
  }

  function init() {
    loadPrefs();
    buildBoardDOM();
    buildNumpadDOM();
    bindEvents();
    loadState();
    showHomeScreen();
  }

  init();
})();