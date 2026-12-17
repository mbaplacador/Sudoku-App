(function () {
  'use strict';

  const STORAGE_KEY = 'sudoku_flash_app_state_v2';
  const STATS_KEY = 'sudoku_flash_app_stats_v1';
  const LEADERBOARD_KEY = 'sudoku_flash_app_leaderboard_v1';
  const MAX_HISTORY = 200;
  const MAX_SAVED_HISTORY = 25;
  const MAX_MISTAKES = 3;
  const MAX_LEADERBOARD = 10;

  const BASE_CELL_POINTS = {
    easy: 50,
    medium: 85,
    hard: 130
  };
  const UNIT_COMPLETE_BONUS = {
    easy: 120,
    medium: 200,
    hard: 320
  };
  const TIME_BONUS_SCALE = {
    easy: 0.5,
    medium: 1,
    hard: 1.5
  };

  const confettiCanvas = document.getElementById('confetti-canvas');
  const homeScreenEl = document.getElementById('home-screen');
  const gameScreenEl = document.getElementById('game-screen');
  const modeBtns = Array.from(document.querySelectorAll('.mode-btn'));
  const homeDiffCards = Array.from(document.querySelectorAll('.home-diff-card'));
  const continueGameBtn = document.getElementById('continue-game-btn');

  const bestEasyEl = document.getElementById('best-easy');
  const bestMediumEl = document.getElementById('best-medium');
  const bestHardEl = document.getElementById('best-hard');
  const bestScoreEl = document.getElementById('best-score');
  const winStreakEl = document.getElementById('win-streak');

  const lbTabBtns = Array.from(document.querySelectorAll('.lb-tab'));
  const leaderboardListEl = document.getElementById('leaderboard-list');
  const leaderboardHintEl = document.getElementById('leaderboard-hint');
  const exportHtmlBtn = document.getElementById('export-html-btn');

  const boardEl = document.getElementById('board');
  const numpadEl = document.getElementById('numpad');
  const difficultyBadgeEl = document.getElementById('difficulty-badge');
  const modeBadgeEl = document.getElementById('mode-badge');
  const remainingEl = document.getElementById('remaining-count');
  const mistakesPillEl = document.getElementById('mistakes-pill');
  const mistakesLabelEl = document.getElementById('mistakes-label');
  const lifePipsEl = document.getElementById('life-pips');
  const lifePipEls = Array.from(document.querySelectorAll('#life-pips .life-pip'));
  const mistakesCountEl = document.getElementById('mistakes-count');
  const scoreCountEl = document.getElementById('score-count');
  const comboBadgeEl = document.getElementById('combo-badge');
  const hintsCountEl = document.getElementById('hints-count');
  const timerEl = document.getElementById('timer-display');
  const statusMsgEl = document.getElementById('status-message');

  const soundBtn = document.getElementById('sound-btn');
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
  const redoBtn = document.getElementById('redo-btn');
  const eraseBtn = document.getElementById('erase-btn');
  const notesBtn = document.getElementById('notes-btn');
  const notesBadgeEl = document.getElementById('notes-badge');
  const hintBtn = document.getElementById('hint-btn');
  const fastFillBtn = document.getElementById('fast-fill-btn');
  const fastFillBadgeEl = document.getElementById('fast-fill-badge');
  const autoNotesBtn = document.getElementById('auto-notes-btn');
  const resetBtn = document.getElementById('reset-btn');
  const solveBtn = document.getElementById('solve-btn');

  const pauseOverlayEl = document.getElementById('pause-overlay');
  const winOverlayEl = document.getElementById('win-overlay');
  const winSummaryEl = document.getElementById('win-summary');
  const winRankBoxEl = document.getElementById('win-rank-box');
  const winRankLabelEl = document.getElementById('win-rank-label');
  const winNameFormEl = document.getElementById('win-name-form');
  const winNameInputEl = document.getElementById('win-name-input');
  const saveRankBtn = document.getElementById('save-rank-btn');
  const winRankStatusEl = document.getElementById('win-rank-status');
  const githubSubmitBtn = document.getElementById('github-submit-btn');
  const gameoverOverlayEl = document.getElementById('gameover-overlay');
  const gameoverSummaryEl = document.getElementById('gameover-summary');

  const cellEls = [];
  const valueEls = [];
  const ghostEls = [];
  const noteDigitEls = [];
  const numBtnEls = {};
  const numLeftEls = {};

  let timerIntervalId = null;
  let statusTimeoutId = null;
  let confettiRafId = null;
  let warmIdleId = null;
  let unitWaveTimeoutId = null;
  let audioCtx = null;

  const dragState = {
    active: false,
    mode: null,
    digit: null,
    snapshotPushed: false,
    changedCount: 0,
    visited: new Set(),
    suppressClickCell: -1
  };

  const stats = {
    bestTimes: { easy: null, medium: null, hard: null },
    bestScore: 0,
    winStreak: 0,
    soundEnabled: true,
    preferredMode: 'classic',
    playerName: ''
  };

  const leaderboard = {
    easy: [],
    medium: [],
    hard: []
  };

  const state = {
    screen: 'home',
    gameMode: 'classic',
    difficulty: 'medium',
    activeLeaderboardDiff: 'easy',
    puzzle: [],
    solution: [],
    board: [],
    notes: [],
    hintedCells: [],
    scoredCells: [],
    scoredUnits: {},
    history: [],
    redoStack: [],
    selectedIndex: null,
    notesMode: false,
    fastFillMode: false,
    activeDigit: null,
    mistakes: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hintsUsed: 0,
    elapsedSeconds: 0,
    isPaused: false,
    isCompleted: false,
    isSolvedByAuto: false,
    isGameOver: false,
    pendingRankRun: null,
    savedWinEntryId: null,
    lastSavedEntryId: null,
    lastPoppedIndex: -1,
    lastWrongIndex: -1,
    lastBrokenPipIndex: -1,
    lastCompletedDigits: new Set(),
    hasSavedGame: false
  };

  function formatTime(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) {
      return '--:--';
    }
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function capitalize(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  function blurTarget(event) {
    if (event && event.currentTarget && typeof event.currentTarget.blur === 'function') {
      event.currentTarget.blur();
    }
  }

  function playScreenEnter(el) {
    el.classList.remove('screen-enter');
    void el.offsetWidth;
    el.classList.add('screen-enter');
  }

  /* Synthesized Sound Effects (Web Audio API, zero external assets) */
  function getAudioContext() {
    if (audioCtx) return audioCtx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
    return audioCtx;
  }

  function playTone(freqStart, freqEnd, durationSec, type, gainPeak, delaySec) {
    if (!stats.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const startAt = ctx.currentTime + (delaySec || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, startAt);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + durationSec);
      }
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(gainPeak || 0.08, startAt + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + durationSec + 0.02);
    } catch (_) {
      // Ignore audio errors when autoplay/audio is restricted
    }
  }

  function playSound(kind, comboCount) {
    if (!stats.soundEnabled) return;
    const semitones = Math.min(Math.max((comboCount || 1) - 1, 0), 10);
    const pitchMult = Math.pow(2, semitones / 12);

    if (kind === 'place') {
      playTone(480 * pitchMult, 640 * pitchMult, 0.065, 'triangle', 0.07, 0);
    } else if (kind === 'unit') {
      playTone(523.25 * pitchMult, 523.25 * pitchMult, 0.09, 'triangle', 0.075, 0);
      playTone(783.99 * pitchMult, 783.99 * pitchMult, 0.14, 'triangle', 0.08, 0.06);
    } else if (kind === 'digitComplete') {
      playTone(659.25 * pitchMult, 987.77 * pitchMult, 0.14, 'triangle', 0.08, 0);
    } else if (kind === 'note') {
      playTone(430, 470, 0.04, 'sine', 0.04, 0);
    } else if (kind === 'error') {
      playTone(190, 125, 0.14, 'sawtooth', 0.06, 0);
    } else if (kind === 'win') {
      playTone(523.25, 523.25, 0.11, 'triangle', 0.08, 0);
      playTone(659.25, 659.25, 0.11, 'triangle', 0.08, 0.08);
      playTone(783.99, 783.99, 0.13, 'triangle', 0.08, 0.16);
      playTone(1046.5, 1046.5, 0.24, 'triangle', 0.09, 0.24);
    } else if (kind === 'gameover') {
      playTone(240, 180, 0.14, 'sawtooth', 0.07, 0);
      playTone(170, 110, 0.24, 'sawtooth', 0.07, 0.14);
    }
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

  /* Background Puzzle Pre-warming */
  function scheduleWarmPuzzle(difficulty) {
    if (warmIdleId) {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(warmIdleId);
      } else {
        clearTimeout(warmIdleId);
      }
      warmIdleId = null;
    }

    const runWarm = () => {
      warmIdleId = null;
      SudokuEngine.warmPuzzle(difficulty || state.difficulty);
    };

    if (typeof window.requestIdleCallback === 'function') {
      warmIdleId = window.requestIdleCallback(runWarm, { timeout: 600 });
    } else {
      warmIdleId = setTimeout(runWarm, 120);
    }
  }

  /* Unit Wave & Numpad Pop Animations */
  function triggerUnitWave(waveSteps) {
    if (!waveSteps || waveSteps.length === 0) return;
    if (unitWaveTimeoutId) {
      clearTimeout(unitWaveTimeoutId);
      unitWaveTimeoutId = null;
    }
    for (let i = 0; i < cellEls.length; i++) {
      cellEls[i].classList.remove('unit-wave');
    }
    for (let i = 0; i < waveSteps.length; i++) {
      const item = waveSteps[i];
      const cellEl = cellEls[item.index];
      cellEl.style.setProperty('--wave-delay', `${item.step * 38}ms`);
      void cellEl.offsetWidth;
      cellEl.classList.add('unit-wave');
    }
    unitWaveTimeoutId = setTimeout(() => {
      for (let i = 0; i < cellEls.length; i++) {
        cellEls[i].classList.remove('unit-wave');
      }
      unitWaveTimeoutId = null;
    }, 850);
  }

  function triggerNumpadCompleteAnimation(digit) {
    const btn = numBtnEls[digit];
    if (!btn) return;
    btn.classList.remove('just-completed');
    void btn.offsetWidth;
    btn.classList.add('just-completed');
  }

  /* Confetti Celebration */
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
    const width = window.innerWidth || 680;
    const height = window.innerHeight || 900;
    confettiCanvas.width = Math.floor(width * dpr);
    confettiCanvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    confettiCanvas.dataset.confettiActive = 'true';

    const colors = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#f97316'];
    const particles = [];
    const total = 150;

    for (let i = 0; i < total; i++) {
      const fromLeft = i % 2 === 0;
      const startX = i < 95 ? (fromLeft ? width * 0.22 : width * 0.78) : width * Math.random();
      const startY = i < 95 ? height * 0.55 : -20 - Math.random() * 140;
      const angle =
        i < 95
          ? (fromLeft ? -Math.PI * 0.35 : -Math.PI * 0.65) + (Math.random() - 0.5) * 0.65
          : Math.PI * 0.5;
      const speed = i < 95 ? 6 + Math.random() * 9 : 1.5 + Math.random() * 3.5;

      particles.push({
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
        isCircle: i % 5 === 0,
        alpha: 1
      });
    }

    const startTime = performance.now();
    const durationMs = 3800;

    function frame(now) {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.vy += 0.22;
        p.vx *= 0.99;
        p.x += p.vx + Math.sin(elapsed * 0.005 + p.swayPhase) * 0.6;
        p.y += p.vy;
        p.rotation += p.rotSpeed;

        if (elapsed > durationMs - 900) {
          p.alpha = Math.max(0, (durationMs - elapsed) / 900);
        }

        if (p.y < height + 40 && p.alpha > 0.01) {
          alive++;
          ctx.save();
          ctx.globalAlpha = p.alpha;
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
      }

      if (alive > 0 && elapsed < durationMs) {
        confettiRafId = requestAnimationFrame(frame);
      } else {
        stopConfetti();
      }
    }

    confettiRafId = requestAnimationFrame(frame);
  }

  /* Persistence: Stats & Game State */
  function loadStats() {
    try {
      const raw = window.localStorage.getItem(STATS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed) return;
      if (parsed.bestTimes) {
        ['easy', 'medium', 'hard'].forEach((d) => {
          const val = parsed.bestTimes[d];
          stats.bestTimes[d] = typeof val === 'number' && val >= 0 ? val : null;
        });
      }
      stats.bestScore = Math.max(0, Number(parsed.bestScore) || 0);
      stats.winStreak = Math.max(0, Number(parsed.winStreak) || 0);
      stats.soundEnabled = parsed.soundEnabled !== false;
      stats.preferredMode = parsed.preferredMode === 'zen' ? 'zen' : 'classic';
      stats.playerName = typeof parsed.playerName === 'string' ? parsed.playerName.slice(0, 18) : '';
      state.gameMode = stats.preferredMode;
    } catch (_) {
      // Ignore storage errors
    }
  }

  function saveStats() {
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (_) {
      // Ignore storage errors
    }
  }

  /* Top 10 Leaderboard (Embedded HTML + LocalStorage Sync) */
  function compareLeaderboardEntries(a, b) {
    if (a.time !== b.time) return a.time - b.time;
    if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
    if (a.hints !== b.hints) return a.hints - b.hints;
    if (a.score !== b.score) return b.score - a.score;
    return (a.createdAt || 0) - (b.createdAt || 0);
  }

  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 18) : '';
    const time = Number(raw.time);
    if (!name || !Number.isFinite(time) || time < 0) return null;
    const score = Math.max(0, Math.round(Number(raw.score) || 0));
    const mistakes = Math.max(0, Math.round(Number(raw.mistakes) || 0));
    const hints = Math.max(0, Math.round(Number(raw.hints) || 0));
    const mode = raw.mode === 'zen' ? 'zen' : 'classic';
    const createdAt = Number(raw.createdAt) || 0;
    const id =
      typeof raw.id === 'string' && raw.id
        ? raw.id
        : `${name}|${time}|${score}|${mistakes}|${hints}|${createdAt}`;
    return { id, name, time, score, mistakes, hints, mode, createdAt };
  }

  function normalizeLeaderboardBucket(entries) {
    const seen = new Set();
    const clean = [];
    for (let i = 0; i < entries.length; i++) {
      const item = sanitizeEntry(entries[i]);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      clean.push(item);
    }
    clean.sort(compareLeaderboardEntries);
    return clean.slice(0, MAX_LEADERBOARD);
  }

  function readEmbeddedLeaderboard() {
    const fallback = { easy: [], medium: [], hard: [] };
    try {
      const el = document.getElementById('leaderboard-data');
      if (!el) return fallback;
      const parsed = JSON.parse(el.textContent || '{}');
      ['easy', 'medium', 'hard'].forEach((diff) => {
        if (Array.isArray(parsed[diff])) {
          fallback[diff] = parsed[diff];
        }
      });
    } catch (_) {
      // Ignore malformed embedded JSON
    }
    return fallback;
  }

  function syncEmbeddedLeaderboardScript() {
    const el = document.getElementById('leaderboard-data');
    if (!el) return;
    el.textContent = '\n' + JSON.stringify(leaderboard, null, 2) + '\n  ';
  }

  function loadLeaderboard() {
    const embedded = readEmbeddedLeaderboard();
    let local = { easy: [], medium: [], hard: [] };
    try {
      const raw = window.localStorage.getItem(LEADERBOARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          local = parsed;
        }
      }
    } catch (_) {
      // Ignore storage errors
    }

    ['easy', 'medium', 'hard'].forEach((diff) => {
      const merged = []
        .concat(Array.isArray(embedded[diff]) ? embedded[diff] : [])
        .concat(Array.isArray(local[diff]) ? local[diff] : []);
      leaderboard[diff] = normalizeLeaderboardBucket(merged);
    });
    syncEmbeddedLeaderboardScript();
  }

  function saveLeaderboard() {
    syncEmbeddedLeaderboardScript();
    try {
      window.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(leaderboard));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function previewPlacementRank(difficulty, candidate) {
    const list = leaderboard[difficulty] || [];
    const probeId = '__probe__';
    const simulated = list.concat([{ ...candidate, id: probeId }]);
    simulated.sort(compareLeaderboardEntries);
    const rank = simulated.findIndex((item) => item.id === probeId) + 1;
    const qualifies = rank >= 1 && rank <= MAX_LEADERBOARD;
    const tenthEntry = list.length >= MAX_LEADERBOARD ? list[MAX_LEADERBOARD - 1] : null;
    return { qualifies, rank, tenthEntry };
  }

  function addLeaderboardEntry(difficulty, entryInput) {
    const level = ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium';
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const entry = sanitizeEntry({ ...entryInput, id });
    if (!entry) return null;

    const updated = normalizeLeaderboardBucket(leaderboard[level].concat([entry]));
    leaderboard[level] = updated;
    saveLeaderboard();

    const rank = updated.findIndex((item) => item.id === entry.id) + 1;
    return rank > 0 ? { entry, rank } : null;
  }

  function detectGitHubRepo() {
    try {
      const host = window.location.hostname || '';
      if (!host.endsWith('.github.io')) return null;
      const owner = host.slice(0, host.indexOf('.github.io'));
      if (!owner) return null;
      const parts = (window.location.pathname || '/').split('/').filter(Boolean);
      const repo = parts.length > 0 ? parts[0] : `${owner}.github.io`;
      return { owner, repo };
    } catch (_) {
      return null;
    }
  }

  function openGitHubLeaderboardIssue(difficulty, entry) {
    const repoInfo = detectGitHubRepo();
    if (!repoInfo || !entry) return;
    const payload = {
      difficulty,
      name: entry.name,
      time: entry.time,
      score: entry.score,
      mistakes: entry.mistakes,
      hints: entry.hints,
      mode: entry.mode,
      createdAt: entry.createdAt
    };
    const title = `Leaderboard: ${capitalize(difficulty)} ${formatTime(entry.time)} by ${entry.name}`;
    const body = [
      'Automated Sudoku Top-10 Leaderboard Submission (do not edit JSON below):',
      '',
      '```json',
      JSON.stringify(payload, null, 2),
      '```'
    ].join('\n');

    const url =
      `https://github.com/${encodeURIComponent(repoInfo.owner)}/${encodeURIComponent(repoInfo.repo)}/issues/new` +
      `?labels=leaderboard&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener');
  }

  function buildCleanSerializedHtml() {
    const clone = document.documentElement.cloneNode(true);
    const lbScript = clone.querySelector('#leaderboard-data');
    if (lbScript) {
      lbScript.textContent = '\n' + JSON.stringify(leaderboard, null, 2) + '\n  ';
    }
    const home = clone.querySelector('#home-screen');
    const game = clone.querySelector('#game-screen');
    if (home) {
      home.classList.remove('hidden', 'screen-enter');
    }
    if (game) {
      game.classList.add('hidden');
      game.classList.remove('screen-enter');
    }
    const clearIds = ['#board', '#numpad', '#leaderboard-list', '#status-message'];
    clearIds.forEach((sel) => {
      const node = clone.querySelector(sel);
      if (node) node.innerHTML = '';
    });
    ['#pause-overlay', '#win-overlay', '#gameover-overlay', '#continue-game-btn'].forEach((sel) => {
      const node = clone.querySelector(sel);
      if (node) node.classList.add('hidden');
    });
    return '<!DOCTYPE html>\n' + clone.outerHTML;
  }

  async function exportUpdatedHtml() {
    const jsonBlock = '\n' + JSON.stringify(leaderboard, null, 2) + '\n  ';
    let htmlText = null;

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const res = await fetch('index.html', { cache: 'no-store' });
        if (res.ok) {
          const raw = await res.text();
          const replaced = raw.replace(
            /(<script\s+id=["']leaderboard-data["'][^>]*>)[\s\S]*?(<\/script>)/i,
            () => `<script id="leaderboard-data" type="application/json">${jsonBlock}</script>`
          );
          if (replaced !== raw || raw.includes('leaderboard-data')) {
            htmlText = replaced;
          }
        }
      } catch (_) {
        // Fallback to clean DOM serialization below
      }
    }

    if (!htmlText) {
      htmlText = buildCleanSerializedHtml();
    }

    const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'index.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (leaderboardHintEl) {
      leaderboardHintEl.textContent = 'Downloaded updated index.html with Top 10!';
      setTimeout(() => {
        if (leaderboardHintEl) {
          leaderboardHintEl.textContent = 'Fastest 10 times per difficulty';
        }
      }, 3000);
    }
  }

  function renderLeaderboard() {
    if (!leaderboardListEl) return;
    const diff = ['easy', 'medium', 'hard'].includes(state.activeLeaderboardDiff)
      ? state.activeLeaderboardDiff
      : 'easy';

    lbTabBtns.forEach((tab) => {
      const tabDiff = tab.dataset.lbDiff;
      const isActive = tabDiff === diff;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    const entries = leaderboard[diff] || [];
    leaderboardListEl.innerHTML = '';

    if (entries.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'lb-empty';
      emptyLi.textContent = `No Top 10 times yet for ${capitalize(diff)} — finish a puzzle to claim #1!`;
      leaderboardListEl.appendChild(emptyLi);
      return;
    }

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const rankNum = i + 1;

      const li = document.createElement('li');
      li.className = 'lb-row';
      if (entry.id === state.lastSavedEntryId) {
        li.classList.add('lb-highlight');
      }

      const rankSpan = document.createElement('span');
      rankSpan.className = 'lb-rank' + (rankNum <= 3 ? ` rank-${rankNum}` : '');
      rankSpan.textContent = `#${rankNum}`;

      const playerDiv = document.createElement('div');
      playerDiv.className = 'lb-player';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'lb-name';
      nameSpan.textContent = entry.name;
      playerDiv.appendChild(nameSpan);

      if (entry.mode === 'zen') {
        const modeTag = document.createElement('span');
        modeTag.className = 'lb-mode-tag';
        modeTag.textContent = 'Zen';
        playerDiv.appendChild(modeTag);
      }

      const scoreSpan = document.createElement('span');
      scoreSpan.className = 'lb-score';
      scoreSpan.textContent = `${entry.score} pts`;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'lb-time';
      timeSpan.textContent = formatTime(entry.time);

      li.appendChild(rankSpan);
      li.appendChild(playerDiv);
      li.appendChild(scoreSpan);
      li.appendChild(timeSpan);
      leaderboardListEl.appendChild(li);
    }
  }

  function renderHomeStats() {
    bestEasyEl.textContent = formatTime(stats.bestTimes.easy);
    bestMediumEl.textContent = formatTime(stats.bestTimes.medium);
    bestHardEl.textContent = formatTime(stats.bestTimes.hard);
    bestScoreEl.textContent = String(stats.bestScore);
    winStreakEl.textContent = String(stats.winStreak);

    modeBtns.forEach((btn) => {
      const active = btn.dataset.mode === state.gameMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function cloneSnapshot() {
    return {
      board: state.board.slice(),
      notes: state.notes.slice(),
      hintedCells: state.hintedCells.slice()
    };
  }

  function pushHistory() {
    state.history.push(cloneSnapshot());
    if (state.history.length > MAX_HISTORY) {
      state.history.shift();
    }
    state.redoStack = [];
  }

  function isValidSnapshot(snap) {
    return (
      snap &&
      Array.isArray(snap.board) &&
      Array.isArray(snap.notes) &&
      Array.isArray(snap.hintedCells) &&
      snap.board.length === 81 &&
      snap.notes.length === 81 &&
      snap.hintedCells.length === 81
    );
  }

  function saveState() {
    try {
      const recentHistory = state.history.slice(-MAX_SAVED_HISTORY);
      const payload = {
        gameMode: state.gameMode,
        difficulty: state.difficulty,
        puzzle: state.puzzle,
        solution: state.solution,
        board: state.board,
        notes: state.notes,
        hintedCells: state.hintedCells,
        scoredCells: state.scoredCells,
        scoredUnits: state.scoredUnits,
        history: recentHistory,
        notesMode: state.notesMode,
        fastFillMode: state.fastFillMode,
        activeDigit: state.activeDigit,
        mistakes: state.mistakes,
        score: state.score,
        combo: state.combo,
        maxCombo: state.maxCombo,
        hintsUsed: state.hintsUsed,
        elapsedSeconds: state.elapsedSeconds,
        isCompleted: state.isCompleted,
        isSolvedByAuto: state.isSolvedByAuto,
        isGameOver: state.isGameOver
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      state.hasSavedGame = !state.isCompleted && !state.isGameOver && state.puzzle.length === 81;
    } catch (_) {
      // Ignore storage errors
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

      state.gameMode = parsed.gameMode === 'zen' ? 'zen' : 'classic';
      state.difficulty = ['easy', 'medium', 'hard'].includes(parsed.difficulty)
        ? parsed.difficulty
        : 'medium';
      state.puzzle = parsed.puzzle.slice();
      state.solution = parsed.solution.slice();
      state.board = parsed.board.slice();
      state.notes = parsed.notes.slice();
      state.hintedCells = parsed.hintedCells.map(Boolean);
      state.scoredCells = Array.isArray(parsed.scoredCells) && parsed.scoredCells.length === 81
        ? parsed.scoredCells.map(Boolean)
        : new Array(SudokuEngine.CELL_COUNT).fill(false);
      state.scoredUnits = parsed.scoredUnits && typeof parsed.scoredUnits === 'object' ? parsed.scoredUnits : {};
      state.history = Array.isArray(parsed.history)
        ? parsed.history.filter(isValidSnapshot).map((s) => ({
            board: s.board.slice(),
            notes: s.notes.slice(),
            hintedCells: s.hintedCells.map(Boolean)
          }))
        : [];
      state.redoStack = [];
      state.notesMode = Boolean(parsed.notesMode);
      state.fastFillMode = Boolean(parsed.fastFillMode);
      state.activeDigit =
        typeof parsed.activeDigit === 'number' && parsed.activeDigit >= 1 && parsed.activeDigit <= 9
          ? parsed.activeDigit
          : null;
      state.mistakes = Math.max(0, Number(parsed.mistakes) || 0);
      if (state.gameMode === 'classic') {
        state.mistakes = Math.min(MAX_MISTAKES, state.mistakes);
      }
      state.score = Math.max(0, Number(parsed.score) || 0);
      state.combo = Math.max(0, Number(parsed.combo) || 0);
      state.maxCombo = Math.max(0, Number(parsed.maxCombo) || 0);
      state.hintsUsed = Number(parsed.hintsUsed) || 0;
      state.elapsedSeconds = Number(parsed.elapsedSeconds) || 0;
      state.isCompleted = Boolean(parsed.isCompleted);
      state.isSolvedByAuto = Boolean(parsed.isSolvedByAuto);
      state.isGameOver =
        state.gameMode === 'classic' &&
        (Boolean(parsed.isGameOver) || state.mistakes >= MAX_MISTAKES);
      state.isPaused = false;
      state.selectedIndex = findInitialSelection(state.board);
      state.lastCompletedDigits = computeCompletedDigitSet();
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
    clearAllGhosts();
    state.screen = 'home';
    state.isPaused = false;
    gameScreenEl.classList.add('hidden');
    homeScreenEl.classList.remove('hidden');
    playScreenEnter(homeScreenEl);
    renderHomeStats();
    renderLeaderboard();

    if (state.hasSavedGame && state.puzzle.length === 81 && !state.isCompleted && !state.isGameOver) {
      continueGameBtn.classList.remove('hidden');
      const mLabel =
        state.gameMode === 'zen'
          ? `Zen • ${state.mistakes} mistakes`
          : `${state.mistakes}/${MAX_MISTAKES} mistakes`;
      continueGameBtn.textContent =
        `Continue ${capitalize(state.difficulty)} (${formatTime(state.elapsedSeconds)} • ${mLabel})`;
    } else {
      continueGameBtn.classList.add('hidden');
    }

    scheduleWarmPuzzle('medium');
  }

  function showGameScreen() {
    state.screen = 'game';
    homeScreenEl.classList.add('hidden');
    gameScreenEl.classList.remove('hidden');
    playScreenEnter(gameScreenEl);
  }

  /* Ghost Preview & Drag-to-Paint Helpers */
  function showGhost(idx) {
    if (
      state.screen !== 'game' ||
      state.isPaused ||
      state.isCompleted ||
      state.isGameOver ||
      dragState.active ||
      !state.fastFillMode ||
      !state.activeDigit ||
      state.board[idx] !== 0
    ) {
      return;
    }
    ghostEls[idx].textContent = String(state.activeDigit);
    cellEls[idx].classList.add('has-ghost');
  }

  function clearGhost(idx) {
    if (idx < 0 || idx >= SudokuEngine.CELL_COUNT) return;
    ghostEls[idx].textContent = '';
    cellEls[idx].classList.remove('has-ghost');
  }

  function clearAllGhosts() {
    for (let i = 0; i < ghostEls.length; i++) {
      ghostEls[i].textContent = '';
      cellEls[i].classList.remove('has-ghost');
    }
  }

  function beginDragPaint(idx, e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    if (!state.fastFillMode || !state.activeDigit) return;
    if (state.board[idx] !== 0 || isCellLocked(idx)) return;

    const canDragNotes = state.notesMode;
    const canDragZenFill = !state.notesMode && state.gameMode === 'zen';
    if (!canDragNotes && !canDragZenFill) return;

    const d = state.activeDigit;
    dragState.active = true;
    dragState.digit = d;
    dragState.visited = new Set([idx]);
    dragState.snapshotPushed = false;
    dragState.changedCount = 0;
    dragState.suppressClickCell = idx;

    if (canDragNotes) {
      const hasNote = (state.notes[idx] & (1 << d)) !== 0;
      dragState.mode = hasNote ? 'note-remove' : 'note-add';
    } else {
      dragState.mode = 'fast-fill';
    }

    boardEl.classList.add('drag-painting');
    state.selectedIndex = idx;
    clearAllGhosts();
    applyDragPaintStep(idx);
  }

  function applyDragPaintStep(idx) {
    if (!dragState.active || idx < 0 || idx >= SudokuEngine.CELL_COUNT) return;
    if (state.board[idx] !== 0 || isCellLocked(idx)) return;

    const d = dragState.digit;
    if (dragState.mode === 'note-add' || dragState.mode === 'note-remove') {
      const bit = 1 << d;
      const hasNote = (state.notes[idx] & bit) !== 0;
      const wantAdd = dragState.mode === 'note-add';
      if (hasNote === wantAdd) return;

      if (!dragState.snapshotPushed) {
        pushHistory();
        dragState.snapshotPushed = true;
      }

      if (wantAdd) {
        state.notes[idx] |= bit;
      } else {
        state.notes[idx] &= ~bit;
      }
      dragState.changedCount++;
      playSound('note');

      if (wantAdd && SudokuEngine.findNoteRowColConflicts(state.board, idx, d).hasConflict) {
        setStatusMessage(`Note ${d} highlighted in light red — ${d} is already in this row or column.`, 'error');
      } else {
        setStatusMessage(
          `Painted note ${d} across ${dragState.changedCount} ${dragState.changedCount === 1 ? 'cell' : 'cells'}.`
        );
      }
      saveState();
      render();
    } else if (dragState.mode === 'fast-fill') {
      applyDigitToCell(idx, d, false);
    }
  }

  function endDragPaint() {
    if (!dragState.active) return;
    dragState.active = false;
    dragState.mode = null;
    dragState.digit = null;
    dragState.visited.clear();
    boardEl.classList.remove('drag-painting');
    setTimeout(() => {
      dragState.suppressClickCell = -1;
    }, 0);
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

      const ghostSpan = document.createElement('span');
      ghostSpan.className = 'cell-ghost';
      ghostSpan.setAttribute('aria-hidden', 'true');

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
      cellBtn.appendChild(ghostSpan);
      cellBtn.appendChild(notesGrid);

      cellBtn.addEventListener('pointerenter', () => showGhost(i));
      cellBtn.addEventListener('pointerleave', () => clearGhost(i));
      cellBtn.addEventListener('pointerdown', (e) => beginDragPaint(i, e));
      cellBtn.addEventListener('click', (e) => {
        blurTarget(e);
        if (dragState.suppressClickCell === i) {
          dragState.suppressClickCell = -1;
          return;
        }
        handleCellClick(i);
      });

      boardEl.appendChild(cellBtn);
      cellEls.push(cellBtn);
      valueEls.push(valSpan);
      ghostEls.push(ghostSpan);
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

      btn.addEventListener('click', (e) => {
        blurTarget(e);
        handleNumpadClick(d);
      });

      btn.addEventListener('dblclick', (e) => {
        blurTarget(e);
        if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
        if (getValidDigitCounts()[d] >= 9) return;
        state.fastFillMode = true;
        state.activeDigit = d;
        setStatusMessage(`Fast Fill locked on ${d} — click empty cells to place ${d}.`);
        saveState();
        renderSelectionOnly();
      });

      numpadEl.appendChild(btn);
      numBtnEls[d] = btn;
      numLeftEls[d] = leftSpan;
    }
  }

  function startNewGame(difficulty, modeOverride) {
    if (difficulty) {
      state.difficulty = difficulty;
    }
    if (modeOverride) {
      state.gameMode = modeOverride;
    }
    state.activeLeaderboardDiff = state.difficulty;
    stopConfetti();
    clearAllGhosts();

    const generated = SudokuEngine.generatePuzzle(state.difficulty);
    state.puzzle = generated.puzzle;
    state.solution = generated.solution;
    state.board = generated.puzzle.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.hintedCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.scoredCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.scoredUnits = {};
    state.history = [];
    state.redoStack = [];
    state.selectedIndex = findInitialSelection(state.board);
    state.mistakes = 0;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hintsUsed = 0;
    state.elapsedSeconds = 0;
    state.isPaused = false;
    state.isCompleted = false;
    state.isSolvedByAuto = false;
    state.isGameOver = false;
    state.pendingRankRun = null;
    state.savedWinEntryId = null;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;
    state.lastBrokenPipIndex = -1;
    state.lastCompletedDigits = computeCompletedDigitSet();

    if (state.fastFillMode) {
      state.activeDigit = pickNextIncompleteDigit(1);
    }

    showGameScreen();
    setStatusMessage(
      `${capitalize(state.difficulty)} (${capitalize(state.gameMode)}) ready — ${generated.clues} clues.`
    );
    startTimer();
    saveState();
    render();
    scheduleWarmPuzzle(state.difficulty);
  }

  function retryCurrentPuzzle() {
    if (state.puzzle.length !== SudokuEngine.CELL_COUNT) {
      startNewGame(state.difficulty);
      return;
    }
    stopConfetti();
    clearAllGhosts();

    state.board = state.puzzle.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.hintedCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.scoredCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.scoredUnits = {};
    state.history = [];
    state.redoStack = [];
    state.selectedIndex = findInitialSelection(state.board);
    state.mistakes = 0;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hintsUsed = 0;
    state.elapsedSeconds = 0;
    state.isPaused = false;
    state.isCompleted = false;
    state.isSolvedByAuto = false;
    state.isGameOver = false;
    state.pendingRankRun = null;
    state.savedWinEntryId = null;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;
    state.lastBrokenPipIndex = -1;
    state.lastCompletedDigits = computeCompletedDigitSet();

    if (state.fastFillMode) {
      state.activeDigit = pickNextIncompleteDigit(1);
    }

    showGameScreen();
    setStatusMessage(
      state.gameMode === 'zen' ? 'Puzzle restarted (Zen mode).' : 'Retrying puzzle — 3 lives restored.'
    );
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
    clearAllGhosts();
    state.isPaused = false;
    showGameScreen();
    setStatusMessage(`Resumed ${capitalize(state.difficulty)} (${capitalize(state.gameMode)}) game.`);
    startTimer();
    render();
  }

  function getValidDigitCounts() {
    const counts = new Array(10).fill(0);
    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      const val = state.board[i];
      if (val >= 1 && val <= 9 && val === state.solution[i]) {
        counts[val]++;
      }
    }
    return counts;
  }

  function computeCompletedDigitSet() {
    const counts = getValidDigitCounts();
    const done = new Set();
    for (let d = 1; d <= 9; d++) {
      if (counts[d] >= 9) done.add(d);
    }
    return done;
  }

  function pickNextIncompleteDigit(preferredStart) {
    const counts = getValidDigitCounts();
    const start = preferredStart && preferredStart >= 1 && preferredStart <= 9 ? preferredStart : 1;
    for (let offset = 0; offset < 9; offset++) {
      const d = ((start - 1 + offset) % 9) + 1;
      if (counts[d] < 9) return d;
    }
    return null;
  }

  function isCellLocked(idx) {
    return state.puzzle[idx] !== 0 || state.hintedCells[idx];
  }

  function isCellProtected(idx) {
    return isCellLocked(idx) || (state.board[idx] !== 0 && state.board[idx] === state.solution[idx]);
  }

  function handleCellClick(idx) {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver) return;
    state.selectedIndex = idx;

    if (state.fastFillMode && !state.isCompleted) {
      const cellVal = state.board[idx];
      if (cellVal !== 0 && isCellProtected(idx)) {
        if (getValidDigitCounts()[cellVal] < 9) {
          state.activeDigit = cellVal;
          setStatusMessage(`Fast Fill locked on ${cellVal}.`);
          saveState();
        }
        renderSelectionOnly();
        return;
      }

      if (state.activeDigit) {
        applyDigitToCell(idx, state.activeDigit, state.notesMode);
        return;
      }
    }

    renderSelectionOnly();
  }

  function handleNumpadClick(digit) {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    if (getValidDigitCounts()[digit] >= 9) return;

    if (state.fastFillMode) {
      state.activeDigit = digit;
      setStatusMessage(`Fast Fill locked on ${digit} — click cells to apply ${digit}.`);
      saveState();
      renderSelectionOnly();
      return;
    }

    applyDigitToCell(state.selectedIndex, digit, state.notesMode);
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

  function applyDigitToCell(idx, digit, useNotes) {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    if (idx === null || idx < 0 || idx >= SudokuEngine.CELL_COUNT) {
      setStatusMessage('Select a cell first.', 'warning');
      return;
    }

    if (isCellLocked(idx)) {
      setStatusMessage('Given and hinted clues are locked.', 'warning');
      return;
    }

    if (state.board[idx] !== 0 && state.board[idx] === state.solution[idx]) {
      setStatusMessage('Cell is already solved correctly (press Z to Undo if needed).', 'warning');
      renderSelectionOnly();
      return;
    }

    if (useNotes) {
      if (state.board[idx] !== 0) {
        setStatusMessage('Erase the placed number before adding notes.', 'warning');
        return;
      }
      const wasPresent = (state.notes[idx] & (1 << digit)) !== 0;
      pushHistory();
      state.notes[idx] ^= 1 << digit;
      state.lastPoppedIndex = -1;
      state.lastWrongIndex = -1;
      playSound('note');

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
    clearGhost(idx);

    if (isCorrect) {
      const cleanup = eliminateNotesOnPlacement(idx, digit, true);
      state.lastPoppedIndex = idx;
      state.lastWrongIndex = -1;

      state.combo++;
      if (state.combo > state.maxCombo) {
        state.maxCombo = state.combo;
      }

      const basePts = BASE_CELL_POINTS[state.difficulty] || 85;
      const mult = 1 + Math.min(state.combo - 1, 8) * 0.25;
      if (!state.scoredCells[idx]) {
        state.scoredCells[idx] = true;
        state.score += Math.round(basePts * mult);
      }

      const completedUnits = SudokuEngine.getCompletedUnitsAt(state.board, state.solution, idx);
      let newlyCompletedUnitCount = 0;
      for (let u = 0; u < completedUnits.unitIds.length; u++) {
        const uid = completedUnits.unitIds[u];
        if (!state.scoredUnits[uid]) {
          state.scoredUnits[uid] = true;
          state.score += UNIT_COMPLETE_BONUS[state.difficulty] || 200;
          newlyCompletedUnitCount++;
        }
      }

      const digitCompletedNow = getValidDigitCounts()[digit] >= 9 && !state.lastCompletedDigits.has(digit);
      if (state.fastFillMode && getValidDigitCounts()[digit] >= 9) {
        state.activeDigit = pickNextIncompleteDigit(digit + 1);
      }

      if (SudokuEngine.isSolved(state.board)) {
        checkCompletion();
      } else {
        if (completedUnits.waveSteps.length > 0) {
          triggerUnitWave(completedUnits.waveSteps);
        }

        if (newlyCompletedUnitCount > 0) {
          playSound('unit', state.combo);
        } else if (digitCompletedNow) {
          playSound('digitComplete', state.combo);
        } else {
          playSound('place', state.combo);
        }

        const logic = SudokuEngine.analyzePlacementLogic(boardBefore, notesBefore, idx, digit);
        const unitBonusLabel = newlyCompletedUnitCount > 0 ? ' Section complete!' : '';
        const noteSuffix =
          cleanup.totalCleared > 0
            ? ` (Cleared ${cleanup.totalCleared} matching ${cleanup.totalCleared === 1 ? 'note' : 'notes'}.)`
            : '';
        setStatusMessage(logic.message + unitBonusLabel + noteSuffix, 'logic', 7500);
      }
    } else {
      state.mistakes++;
      state.combo = 0;
      state.lastPoppedIndex = -1;
      state.lastWrongIndex = idx;

      const boxConflicts = SudokuEngine.findBoxConflicts(state.board);
      const allConflicts = SudokuEngine.findConflicts(state.board);

      if (state.gameMode === 'classic') {
        state.lastBrokenPipIndex = MAX_MISTAKES - state.mistakes;
        if (state.mistakes >= MAX_MISTAKES) {
          state.isGameOver = true;
          stats.winStreak = 0;
          saveStats();
          stopTimer();
          playSound('gameover');
          setStatusMessage(`Game Over — reached ${MAX_MISTAKES}/${MAX_MISTAKES} mistakes.`, 'error', 0);
        } else {
          playSound('error');
          const remainingMistakes = MAX_MISTAKES - state.mistakes;
          const leftLabel = remainingMistakes === 1 ? '1 life left' : `${remainingMistakes} lives left`;
          if (boxConflicts.has(idx)) {
            setStatusMessage(`Repeating ${digit} in this 3×3 section! (${leftLabel}.)`, 'error');
          } else if (allConflicts.has(idx)) {
            setStatusMessage(`Repeating ${digit} in row or column! (${leftLabel}.)`, 'error');
          } else {
            setStatusMessage(`Wrong number (${digit})! (${leftLabel}.)`, 'error');
          }
        }
      } else {
        playSound('error');
        if (boxConflicts.has(idx)) {
          setStatusMessage(`Repeating ${digit} in this 3×3 section (Zen mode).`, 'error');
        } else if (allConflicts.has(idx)) {
          setStatusMessage(`Repeating ${digit} in row or column (Zen mode).`, 'error');
        } else {
          setStatusMessage(`Wrong number (${digit}) — try another digit.`, 'error');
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

    if (state.board[idx] !== 0 && state.board[idx] === state.solution[idx]) {
      setStatusMessage('Correct entries are protected (press Z to Undo if needed).', 'warning');
      return;
    }

    if (state.board[idx] === 0 && state.notes[idx] === 0) {
      return;
    }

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

    state.redoStack.push(cloneSnapshot());
    if (state.redoStack.length > MAX_HISTORY) {
      state.redoStack.shift();
    }

    const prev = state.history.pop();
    state.board = prev.board;
    state.notes = prev.notes;
    state.hintedCells = prev.hintedCells;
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

  function handleRedo() {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver || state.redoStack.length === 0) return;

    state.history.push(cloneSnapshot());
    if (state.history.length > MAX_HISTORY) {
      state.history.shift();
    }

    const next = state.redoStack.pop();
    state.board = next.board;
    state.notes = next.notes;
    state.hintedCells = next.hintedCells;
    state.isCompleted = SudokuEngine.isSolved(state.board);
    state.isSolvedByAuto = false;
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;

    saveState();
    render();
  }

  function toggleNotesMode() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    state.notesMode = !state.notesMode;
    saveState();
    render();
  }

  function toggleFastFillMode() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;
    state.fastFillMode = !state.fastFillMode;

    if (state.fastFillMode) {
      const selVal = state.selectedIndex !== null ? state.board[state.selectedIndex] : 0;
      const counts = getValidDigitCounts();
      if (selVal >= 1 && selVal <= 9 && counts[selVal] < 9) {
        state.activeDigit = selVal;
      } else if (!state.activeDigit || counts[state.activeDigit] >= 9) {
        state.activeDigit = pickNextIncompleteDigit(1);
      }
      if (state.activeDigit) {
        setStatusMessage(
          `Fast Fill ON (locked on ${state.activeDigit}) — click or drag notes across cells.`
        );
      }
    } else {
      clearAllGhosts();
      setStatusMessage('Fast Fill OFF.');
    }

    saveState();
    renderSelectionOnly();
  }

  function toggleSound() {
    stats.soundEnabled = !stats.soundEnabled;
    saveStats();
    soundBtn.setAttribute('aria-pressed', stats.soundEnabled ? 'true' : 'false');
    soundBtn.textContent = stats.soundEnabled ? 'Sound: ON' : 'Sound: OFF';
    if (stats.soundEnabled) {
      playSound('note');
    }
  }

  function handleAutoNotes() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;

    const masks = SudokuEngine.computeAllCandidateMasks(state.board);
    let updatedCells = 0;

    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      if (state.board[i] === 0 && state.notes[i] !== masks[i]) {
        updatedCells++;
      }
    }

    if (updatedCells === 0) {
      setStatusMessage('All candidate notes are already up to date.');
      return;
    }

    pushHistory();
    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      if (state.board[i] === 0) {
        state.notes[i] = masks[i];
      }
    }
    state.lastPoppedIndex = -1;
    state.lastWrongIndex = -1;
    playSound('note');
    setStatusMessage(
      `Auto-filled valid candidate notes in ${updatedCells} ${updatedCells === 1 ? 'cell' : 'cells'}.`,
      'logic'
    );
    saveState();
    render();
  }

  function handleHint() {
    if (state.screen !== 'game' || state.isPaused || state.isCompleted || state.isGameOver) return;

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
    state.scoredCells[target] = true;
    state.combo = 0;
    eliminateNotesOnPlacement(target, correctDigit, true);

    state.selectedIndex = target;
    state.hintsUsed++;
    state.lastPoppedIndex = target;
    state.lastWrongIndex = -1;

    if (state.fastFillMode && getValidDigitCounts()[correctDigit] >= 9) {
      state.activeDigit = pickNextIncompleteDigit(correctDigit + 1);
    }

    const { row, col } = SudokuEngine.getCellMeta(target);
    setStatusMessage(`Hint placed at Row ${row + 1}, Column ${col + 1}.`, 'success');

    if (SudokuEngine.isSolved(state.board)) {
      checkCompletion();
    } else {
      const completedUnits = SudokuEngine.getCompletedUnitsAt(state.board, state.solution, target);
      if (completedUnits.waveSteps.length > 0) {
        triggerUnitWave(completedUnits.waveSteps);
      }
      playSound('place', 1);
    }

    saveState();
    render();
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
    pushHistory();
    state.board = state.puzzle.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.hintedCells = new Array(SudokuEngine.CELL_COUNT).fill(false);
    state.combo = 0;
    state.isCompleted = false;
    state.isSolvedByAuto = false;
    state.pendingRankRun = null;
    state.savedWinEntryId = null;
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
    pushHistory();
    state.board = state.solution.slice();
    state.notes = new Array(SudokuEngine.CELL_COUNT).fill(0);
    state.combo = 0;
    state.isCompleted = true;
    state.isSolvedByAuto = true;
    state.pendingRankRun = null;
    state.savedWinEntryId = null;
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
    if (state.isPaused) {
      clearAllGhosts();
    }
    render();
  }

  function checkCompletion() {
    if (SudokuEngine.isSolved(state.board)) {
      state.isCompleted = true;
      state.isSolvedByAuto = false;
      stopTimer();

      const cleanBonus = state.mistakes === 0 ? 500 : 0;
      const speedScale = TIME_BONUS_SCALE[state.difficulty] || 1;
      const timeBonus = Math.round(Math.max(0, 600 - state.elapsedSeconds) * speedScale);
      state.score += cleanBonus + timeBonus;

      if (state.gameMode === 'classic') {
        stats.winStreak++;
      }

      const prevBestTime = stats.bestTimes[state.difficulty];
      const isNewTimeRecord = prevBestTime === null || state.elapsedSeconds < prevBestTime;
      if (isNewTimeRecord) {
        stats.bestTimes[state.difficulty] = state.elapsedSeconds;
      }
      if (state.score > stats.bestScore) {
        stats.bestScore = state.score;
      }
      saveStats();

      const candidate = {
        difficulty: state.difficulty,
        time: state.elapsedSeconds,
        score: state.score,
        mistakes: state.mistakes,
        hints: state.hintsUsed,
        mode: state.gameMode,
        createdAt: Date.now()
      };
      const rankPreview = previewPlacementRank(state.difficulty, candidate);
      state.pendingRankRun = {
        ...candidate,
        qualifies: rankPreview.qualifies,
        rank: rankPreview.rank,
        tenthTime: rankPreview.tenthEntry ? rankPreview.tenthEntry.time : null
      };
      state.savedWinEntryId = null;
      state.activeLeaderboardDiff = state.difficulty;

      playSound('win');
      setStatusMessage(
        isNewTimeRecord
          ? `New personal best! Final score: ${state.score}.`
          : `Puzzle solved! Final score: ${state.score}.`,
        'success'
      );
      launchConfetti();
    }
  }

  function savePendingRank(rawName) {
    if (!state.pendingRankRun || !state.pendingRankRun.qualifies) {
      return { ok: false, reason: 'ineligible' };
    }
    if (state.savedWinEntryId) {
      return { ok: true, alreadySaved: true };
    }

    const cleanName = typeof rawName === 'string' ? rawName.trim().slice(0, 18) : '';
    if (!cleanName) {
      return { ok: false, reason: 'empty' };
    }

    stats.playerName = cleanName;
    saveStats();

    const result = addLeaderboardEntry(state.pendingRankRun.difficulty, {
      name: cleanName,
      time: state.pendingRankRun.time,
      score: state.pendingRankRun.score,
      mistakes: state.pendingRankRun.mistakes,
      hints: state.pendingRankRun.hints,
      mode: state.pendingRankRun.mode,
      createdAt: state.pendingRankRun.createdAt
    });

    if (!result) {
      return { ok: false, reason: 'rejected' };
    }

    state.savedWinEntryId = result.entry.id;
    state.lastSavedEntryId = result.entry.id;
    state.activeLeaderboardDiff = state.pendingRankRun.difficulty;
    state.pendingRankRun.rank = result.rank;
    state.pendingRankRun.savedEntry = result.entry;
    renderWinRankPrompt();
    renderLeaderboard();
    return { ok: true, rank: result.rank, entry: result.entry };
  }

  function maybeAutoSavePendingRank() {
    if (!state.pendingRankRun || !state.pendingRankRun.qualifies || state.savedWinEntryId) {
      return;
    }
    const typed = winNameInputEl ? winNameInputEl.value.trim() : '';
    if (typed) {
      savePendingRank(typed);
    }
  }

  function renderWinRankPrompt() {
    if (!winRankBoxEl) return;
    const run = state.pendingRankRun;
    if (!run || state.isSolvedByAuto) {
      winRankBoxEl.classList.add('hidden');
      if (githubSubmitBtn) githubSubmitBtn.classList.add('hidden');
      return;
    }

    winRankBoxEl.classList.remove('hidden');

    if (!run.qualifies) {
      winRankBoxEl.classList.add('outside-top10');
      winNameFormEl.classList.add('hidden');
      winRankStatusEl.textContent = '';
      winRankStatusEl.className = 'win-rank-status';
      winRankLabelEl.textContent = `Top 10 cutoff is ${formatTime(run.tenthTime)} — beat it to rank!`;
      if (githubSubmitBtn) githubSubmitBtn.classList.add('hidden');
      return;
    }

    winRankBoxEl.classList.remove('outside-top10');
    winNameFormEl.classList.remove('hidden');

    if (state.savedWinEntryId) {
      winRankLabelEl.textContent =
        run.rank === 1
          ? `🏆 #1 Fastest on ${capitalize(run.difficulty)}!`
          : `Saved at Rank #${run.rank} on ${capitalize(run.difficulty)}!`;
      winNameInputEl.disabled = true;
      saveRankBtn.disabled = true;
      saveRankBtn.textContent = 'Saved ✓';
      winRankStatusEl.textContent = `Added "${stats.playerName}" to your Top 10 list.`;
      winRankStatusEl.className = 'win-rank-status';
      if (githubSubmitBtn) {
        githubSubmitBtn.classList.toggle('hidden', !detectGitHubRepo());
      }
    } else {
      winRankLabelEl.textContent =
        run.rank === 1
          ? `🏆 New #1 Fastest on ${capitalize(run.difficulty)}!`
          : `Top 10 Qualifier — Rank #${run.rank} on ${capitalize(run.difficulty)}!`;
      winNameInputEl.disabled = false;
      saveRankBtn.disabled = false;
      saveRankBtn.textContent = 'Save';
      winRankStatusEl.textContent = '';
      winRankStatusEl.className = 'win-rank-status';
      if (githubSubmitBtn) githubSubmitBtn.classList.add('hidden');
    }
  }

  function moveSelection(dRow, dCol) {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver) return;
    const current = state.selectedIndex === null ? 0 : state.selectedIndex;
    const meta = SudokuEngine.getCellMeta(current);
    const nextRow = (meta.row + dRow + SudokuEngine.GRID_SIZE) % SudokuEngine.GRID_SIZE;
    const nextCol = (meta.col + dCol + SudokuEngine.GRID_SIZE) % SudokuEngine.GRID_SIZE;
    state.selectedIndex = nextRow * SudokuEngine.GRID_SIZE + nextCol;
    renderSelectionOnly();
  }

  function jumpToNextOpenCell(reverse) {
    if (state.screen !== 'game' || state.isPaused || state.isGameOver) return;
    const start = state.selectedIndex === null ? 0 : state.selectedIndex;
    const step = reverse ? -1 : 1;
    for (let offset = 1; offset <= SudokuEngine.CELL_COUNT; offset++) {
      const idx = (start + offset * step + SudokuEngine.CELL_COUNT) % SudokuEngine.CELL_COUNT;
      if (state.board[idx] === 0 || state.board[idx] !== state.solution[idx]) {
        state.selectedIndex = idx;
        renderSelectionOnly();
        return;
      }
    }
  }

  function getActiveHighlightDigit() {
    if (state.fastFillMode && state.activeDigit) {
      return state.activeDigit;
    }
    return state.selectedIndex !== null ? state.board[state.selectedIndex] : 0;
  }

  function computeSelectedBlockerSet() {
    const blockerSet = new Set();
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
          blockerSet.add(rowColCheck.rowMatches[r]);
        }
        for (let c = 0; c < rowColCheck.colMatches.length; c++) {
          blockerSet.add(rowColCheck.colMatches[c]);
        }
      }
    }
    return blockerSet;
  }

  /* Fast selection/peer/fast-fill refresh without full board conflict scan */
  function renderSelectionOnly() {
    if (state.screen !== 'game') return;

    const highlightVal = getActiveHighlightDigit();
    const selectedMeta =
      state.selectedIndex !== null ? SudokuEngine.getCellMeta(state.selectedIndex) : null;
    const selectedBlockerSet = computeSelectedBlockerSet();

    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      const cellEl = cellEls[i];
      const val = state.board[i];
      const meta = SudokuEngine.getCellMeta(i);

      cellEl.classList.remove('selected', 'peer', 'same-number', 'note-blocker');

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
      }

      if (i !== state.selectedIndex && highlightVal !== 0 && val === highlightVal) {
        cellEl.classList.add('same-number');
      }

      if (selectedBlockerSet.has(i)) {
        cellEl.classList.add('note-blocker');
      }

      if (val === 0) {
        const noteMask = state.notes[i];
        for (let d = 1; d <= 9; d++) {
          const span = noteDigitEls[i][d];
          const hasNote = (noteMask & (1 << d)) !== 0;
          const isConflict = span.classList.contains('note-conflict');
          span.classList.toggle('match-highlight', hasNote && highlightVal === d && !isConflict);
        }
      }
    }

    fastFillBtn.setAttribute('aria-pressed', state.fastFillMode ? 'true' : 'false');
    fastFillBadgeEl.textContent = state.fastFillMode ? 'ON' : 'OFF';

    for (let d = 1; d <= 9; d++) {
      numBtnEls[d].classList.toggle(
        'locked-digit',
        state.fastFillMode && state.activeDigit === d && !numBtnEls[d].disabled
      );
    }
  }

  function render() {
    if (state.screen !== 'game') return;

    const conflicts = SudokuEngine.findConflicts(state.board);
    const boxConflicts = SudokuEngine.findBoxConflicts(state.board);
    const { rowMasks, colMasks } = SudokuEngine.getRowColMasks(state.board);
    const highlightVal = getActiveHighlightDigit();
    const selectedMeta =
      state.selectedIndex !== null ? SudokuEngine.getCellMeta(state.selectedIndex) : null;
    const selectedBlockerSet = computeSelectedBlockerSet();

    const validDigitCounts = new Array(10).fill(0);
    let emptyCount = 0;

    for (let i = 0; i < SudokuEngine.CELL_COUNT; i++) {
      const val = state.board[i];
      if (val === 0) {
        emptyCount++;
      } else if (val === state.solution[i]) {
        validDigitCounts[val]++;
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
      }

      if (i !== state.selectedIndex && highlightVal !== 0 && val === highlightVal) {
        cellEl.classList.add('same-number');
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
        clearGhost(i);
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
          span.classList.toggle('match-highlight', hasNote && highlightVal === d && !isNoteConflict);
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
      const remaining = Math.max(0, 9 - validDigitCounts[d]);
      const isDone = remaining === 0;
      const wasDone = state.lastCompletedDigits.has(d);
      numLeftEls[d].textContent = isDone ? '✓' : String(remaining);
      numBtnEls[d].classList.toggle('completed', isDone);
      numBtnEls[d].disabled = lockedInput || isDone;
      numBtnEls[d].classList.toggle(
        'locked-digit',
        !lockedInput && !isDone && state.fastFillMode && state.activeDigit === d
      );
      if (isDone && !wasDone) {
        triggerNumpadCompleteAnimation(d);
      }
      if (isDone) {
        state.lastCompletedDigits.add(d);
      } else {
        state.lastCompletedDigits.delete(d);
      }
    }

    difficultyBadgeEl.textContent = capitalize(state.difficulty);
    modeBadgeEl.textContent = capitalize(state.gameMode);
    modeBadgeEl.classList.toggle('mode-pill-zen', state.gameMode === 'zen');
    modeBadgeEl.classList.toggle('mode-pill-subtle', state.gameMode !== 'zen');

    remainingEl.textContent = String(emptyCount);

    // Life Pips / Mistakes
    const isClassic = state.gameMode === 'classic';
    mistakesLabelEl.textContent = isClassic ? 'Lives' : 'Mistakes';
    lifePipsEl.classList.toggle('hidden', !isClassic);
    if (isClassic) {
      mistakesCountEl.textContent = `${state.mistakes} / ${MAX_MISTAKES}`;
      mistakesPillEl.classList.toggle('warn', state.mistakes === MAX_MISTAKES - 1);
      mistakesPillEl.classList.toggle('danger', state.mistakes >= MAX_MISTAKES);
      for (let p = 0; p < lifePipEls.length; p++) {
        const pip = lifePipEls[p];
        const alive = p < MAX_MISTAKES - state.mistakes;
        pip.textContent = alive ? '♥' : '♡';
        pip.classList.toggle('alive', alive);
        pip.classList.toggle('lost', !alive);
        pip.classList.remove('breaking');
        if (p === state.lastBrokenPipIndex && !alive) {
          void pip.offsetWidth;
          pip.classList.add('breaking');
        }
      }
    } else {
      mistakesCountEl.textContent = `${state.mistakes} ∞`;
      mistakesPillEl.classList.remove('warn', 'danger');
    }
    state.lastBrokenPipIndex = -1;

    // Score & Combo
    scoreCountEl.textContent = String(state.score);
    if (state.combo >= 2) {
      comboBadgeEl.textContent = `×${state.combo}`;
      comboBadgeEl.classList.remove('hidden', 'combo-pop');
      void comboBadgeEl.offsetWidth;
      comboBadgeEl.classList.add('combo-pop');
    } else {
      comboBadgeEl.classList.add('hidden');
    }

    hintsCountEl.textContent = String(state.hintsUsed);
    timerEl.textContent = formatTime(state.elapsedSeconds);

    soundBtn.setAttribute('aria-pressed', stats.soundEnabled ? 'true' : 'false');
    soundBtn.textContent = stats.soundEnabled ? 'Sound: ON' : 'Sound: OFF';

    notesBtn.setAttribute('aria-pressed', state.notesMode ? 'true' : 'false');
    notesBadgeEl.textContent = state.notesMode ? 'ON' : 'OFF';

    fastFillBtn.setAttribute('aria-pressed', state.fastFillMode ? 'true' : 'false');
    fastFillBadgeEl.textContent = state.fastFillMode ? 'ON' : 'OFF';

    undoBtn.disabled = lockedInput || state.history.length === 0;
    redoBtn.disabled = lockedInput || state.redoStack.length === 0;
    eraseBtn.disabled = lockedInput;
    notesBtn.disabled = lockedInput;
    hintBtn.disabled = lockedInput;
    fastFillBtn.disabled = lockedInput;
    autoNotesBtn.disabled = lockedInput;
    resetBtn.disabled = state.isPaused || state.isGameOver;
    solveBtn.disabled = lockedInput;
    pauseBtn.disabled = state.isCompleted || state.isGameOver;
    pauseBtn.textContent = state.isPaused ? 'Resume' : 'Pause';

    // Overlays
    pauseOverlayEl.classList.toggle('hidden', !state.isPaused);
    pauseOverlayEl.setAttribute('aria-hidden', String(!state.isPaused));

    const showWin = state.isCompleted && !state.isSolvedByAuto;
    const wasWinHidden = winOverlayEl.classList.contains('hidden');
    if (showWin) {
      for (let i = 0; i < cellEls.length; i++) {
        const meta = SudokuEngine.getCellMeta(i);
        cellEls[i].style.setProperty('--win-delay', `${(meta.row + meta.col) * 24}ms`);
      }
    }
    winOverlayEl.classList.toggle('hidden', !showWin);
    winOverlayEl.setAttribute('aria-hidden', String(!showWin));
    boardEl.classList.toggle('won', showWin);

    if (showWin) {
      const hintLabel = state.hintsUsed === 1 ? '1 hint' : `${state.hintsUsed} hints`;
      const mistakeLabel = state.mistakes === 1 ? '1 mistake' : `${state.mistakes} mistakes`;
      winSummaryEl.textContent =
        `${capitalize(state.difficulty)} (${capitalize(state.gameMode)}) • ${formatTime(state.elapsedSeconds)} • Score ${state.score} (Max ×${Math.max(1, state.maxCombo)}, ${mistakeLabel}, ${hintLabel})`;
      if (wasWinHidden && winNameInputEl && state.pendingRankRun && state.pendingRankRun.qualifies && !state.savedWinEntryId) {
        winNameInputEl.value = stats.playerName || '';
        requestAnimationFrame(() => {
          if (!winOverlayEl.classList.contains('hidden') && !winNameInputEl.disabled) {
            winNameInputEl.focus();
            if (winNameInputEl.value) {
              winNameInputEl.select();
            }
          }
        });
      }
      renderWinRankPrompt();
    } else if (winRankBoxEl) {
      winRankBoxEl.classList.add('hidden');
    }

    gameoverOverlayEl.classList.toggle('hidden', !state.isGameOver);
    gameoverOverlayEl.setAttribute('aria-hidden', String(!state.isGameOver));
    if (state.isGameOver) {
      gameoverSummaryEl.textContent =
        `You reached ${MAX_MISTAKES}/${MAX_MISTAKES} mistakes on ${capitalize(state.difficulty)} (${formatTime(state.elapsedSeconds)}, Score ${state.score}).`;
    }
  }

  function extractDigitFromKeyEvent(e) {
    if (e.key >= '1' && e.key <= '9') {
      return Number(e.key);
    }
    if (e.code) {
      const match = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (match) return Number(match[1]);
    }
    return null;
  }

  function bindEvents() {
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        blurTarget(e);
        const chosenMode = btn.dataset.mode === 'zen' ? 'zen' : 'classic';
        state.gameMode = chosenMode;
        stats.preferredMode = chosenMode;
        saveStats();
        renderHomeStats();
      });
    });

    homeDiffCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        blurTarget(e);
        const chosen = card.dataset.difficulty || 'medium';
        startNewGame(chosen, state.gameMode);
      });
    });

    continueGameBtn.addEventListener('click', (e) => {
      blurTarget(e);
      continueSavedGame();
    });

    const wireClick = (btn, handler) => {
      btn.addEventListener('click', (e) => {
        blurTarget(e);
        handler();
      });
    };

    wireClick(soundBtn, toggleSound);
    wireClick(homeBtn, () => {
      maybeAutoSavePendingRank();
      showHomeScreen();
    });
    wireClick(pauseHomeBtn, showHomeScreen);
    wireClick(winHomeBtn, () => {
      maybeAutoSavePendingRank();
      showHomeScreen();
    });
    wireClick(gameoverHomeBtn, showHomeScreen);

    wireClick(newGameBtn, () => {
      maybeAutoSavePendingRank();
      startNewGame(state.difficulty);
    });
    wireClick(playAgainBtn, () => {
      maybeAutoSavePendingRank();
      startNewGame(state.difficulty);
    });
    wireClick(retryBtn, retryCurrentPuzzle);

    lbTabBtns.forEach((tab) => {
      tab.addEventListener('click', (e) => {
        blurTarget(e);
        const diff = tab.dataset.lbDiff;
        if (['easy', 'medium', 'hard'].includes(diff)) {
          state.activeLeaderboardDiff = diff;
          renderLeaderboard();
        }
      });
    });

    if (exportHtmlBtn) {
      wireClick(exportHtmlBtn, exportUpdatedHtml);
    }

    if (githubSubmitBtn) {
      wireClick(githubSubmitBtn, () => {
        if (state.pendingRankRun && state.pendingRankRun.savedEntry) {
          openGitHubLeaderboardIssue(state.pendingRankRun.difficulty, state.pendingRankRun.savedEntry);
        }
      });
    }

    if (winNameFormEl) {
      winNameFormEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const res = savePendingRank(winNameInputEl.value);
        if (!res.ok && res.reason === 'empty') {
          winRankStatusEl.textContent = 'Please enter a name to save.';
          winRankStatusEl.className = 'win-rank-status error';
          winNameInputEl.focus();
        } else if (res.ok && playAgainBtn) {
          playAgainBtn.focus();
        }
      });
    }

    wireClick(pauseBtn, togglePause);
    wireClick(resumeBtn, togglePause);
    wireClick(undoBtn, handleUndo);
    wireClick(redoBtn, handleRedo);
    wireClick(eraseBtn, handleErase);
    wireClick(notesBtn, toggleNotesMode);
    wireClick(hintBtn, handleHint);
    wireClick(fastFillBtn, toggleFastFillMode);
    wireClick(autoNotesBtn, handleAutoNotes);
    wireClick(resetBtn, handleReset);
    wireClick(solveBtn, handleSolve);

    // Drag-to-paint listeners across the board
    document.addEventListener('pointermove', (e) => {
      if (!dragState.active) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell = el ? el.closest('.cell') : null;
      if (!cell || !boardEl.contains(cell)) return;
      const idx = Number(cell.dataset.index);
      if (Number.isNaN(idx) || dragState.visited.has(idx)) return;
      dragState.visited.add(idx);
      applyDragPaintStep(idx);
    });
    document.addEventListener('pointerup', endDragPaint);
    document.addEventListener('pointercancel', endDragPaint);

    document.addEventListener('keydown', (e) => {
      if (state.screen !== 'game') return;
      if (e.altKey || e.metaKey) return;
      if (
        e.target &&
        (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Enter') {
        if (state.isGameOver) {
          e.preventDefault();
          retryCurrentPuzzle();
          return;
        }
        if (state.isCompleted && !state.isSolvedByAuto) {
          e.preventDefault();
          maybeAutoSavePendingRank();
          startNewGame(state.difficulty);
          return;
        }
        if (state.isPaused) {
          e.preventDefault();
          togglePause();
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.ctrlKey) return;

      const digitKey = extractDigitFromKeyEvent(e);
      if (digitKey !== null) {
        e.preventDefault();
        const useNotes = e.shiftKey ? !state.notesMode : state.notesMode;
        applyDigitToCell(state.selectedIndex, digitKey, useNotes);
        return;
      }

      switch (e.key) {
        case 'Tab':
          e.preventDefault();
          jumpToNextOpenCell(e.shiftKey);
          break;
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
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFastFillMode();
          break;
        case 'h':
        case 'H':
          e.preventDefault();
          handleHint();
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          handleUndo();
          break;
        case 'y':
        case 'Y':
          e.preventDefault();
          handleRedo();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          togglePause();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleSound();
          break;
      }
    });
  }

  function init() {
    loadStats();
    loadLeaderboard();
    buildBoardDOM();
    buildNumpadDOM();
    bindEvents();
    loadState();
    showHomeScreen();
  }

  init();
})();
