/* ═══════════════════════════════════════════════
   SCS Play — Game Engine
   Core game logic: spawning, scoring, timer,
   rush, fever, adaptive difficulty,
   math / word / memo modes.
   ═══════════════════════════════════════════════ */
import { CONFIG, COLORBLIND_PATTERNS, targetPalette } from '../config.js';
import { BRAIN_MODES, REFLEX_MODES, isQuickBlitz, roundDuration, competitionTarget, challengeDay } from './roundRules.js';
import { getRoundRewards } from '../services/ProgressionService.js';

function colorblindMetadata(index) {
  return {
    colorblind: CONFIG.COLORS.colorblind[index % CONFIG.COLORS.colorblind.length],
    colorblindPattern: COLORBLIND_PATTERNS[index % COLORBLIND_PATTERNS.length]
  };
}

/* ─── Mulberry32 seeded PRNG ─── */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function todaySeed() {
  return Number(challengeDay().replaceAll('-', ''));
}
function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function randomIntInclusive(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

export class GameEngine {
  constructor() { this.reset(); }

  reset() {
    this.roundId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    clearTimeout(this._feverTimeout);
    this._seqFlashTimeouts?.forEach(t => clearTimeout(t));
    this.mode = 'beginner';
    this.playType = 'blitz';
    this.isDaily = false;
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.multiplier = 1;
    this.correct = 0;
    this.wrong = 0;
    this.total = 0;
    this.timer = CONFIG.GAME_DURATION;
    this.running = false;
    this.practice = false;
    this.paused = false;
    this.continued = false;
    this.ranked = false;
    this._bonusTimeAwarded = 0;
    this._competitionWon = false;
    this._gameOverFinalized = false;

    /* Achievement tracking counters */
    this._goldenCaught = 0;
    this._diamondCaught = 0;
    this._feverTriggered = 0;
    this._maxMultiplier = 1;

    this.endlessLives = CONFIG.ENDLESS_MAX_MISSES;
    this.endlessTotalMisses = 0;

    this.competitionLevel = 0;
    this.competitionTarget = 0;

    this.spawnInterval = CONFIG.SPAWN_INTERVAL_START;
    this.currentShape = null;
    this._stimulusId = 0;
    this.mixRule = 'color';
    this._startClocksOnSpawn = false;
    this.cornerMap = {};
    this.rng = Math.random;

    this.reactionTimes = [];
    this.lastSpawnTime = 0;
    clearInterval(this._elapsedInterval);
    this._elapsedInterval = null;
    clearTimeout(this._timerInterval);
    this._timerInterval = null;
    this._timerWallStart = null;
    this._timerTarget = 0;
    this._timerPausedAccum = 0;
    this._timerPauseStart = null;
    clearTimeout(this._spawnTimeout);
    this._spawnTimeout = null;
    this.inRush = false;
    this._rushIndex = 0;
    this._lastRushTimer = null;
    this._consecutiveMisses = 0;
    this._recentWindow = [];

    this.feverActive = false;
    this._feverTimeout = null;
    this._feverCooldownUntil = 0;
    this.bonusType = null;
    this.feverStreak = 0;

    /* Combo decay */
    clearTimeout(this._comboDecayTimeout);
    this._comboDecayTimeout = null;
    clearInterval(this._comboDecayInterval);
    this._comboDecayInterval = null;

    /* Corner shuffle */
    this._nextShuffleAt = Infinity;
    this._shuffleCount = 0;
    clearTimeout(this._shuffleTimeout);
    this._shuffleTimeout = null;
    this._shuffleInProgress = false;

    /* Word mode: corner-label shuffle tracking */
    this._wordShuffleCounter = 0;
    this._wordShuffledDirs = null;

    /* Memo (hidden corners) state */
    this._memoRevealCount = 0;
    this._memoCorrectSinceReveal = 0;
    this._memoPhase = 'idle';
    this._memoPhaseStartedAt = 0;
    this._memoPhaseRemainingMs = 0;
    clearTimeout(this._memoPreviewTimeout);
    this._memoPreviewTimeout = null;

    /* Sequenz (Simon Says) state */
    this._seqRound = 0;
    this._seqPattern = [];
    this._seqInputIndex = 0;
    this._seqWatchIndex = -1;
    this._seqRetry = false;
    this._seqReplayPending = false;
    this._seqPhase = 'idle'; // 'idle' | 'watch' | 'go'
    this._seqFlashTimeouts = [];
    clearTimeout(this._seqInputTimeout);
    this._seqInputTimeout = null;

    this.elapsed = 0;

    /* callbacks */
    this.onTick = null;
    this.onSpawn = null;
    this.onResult = null;
    this.onRush = null;
    this.onGameOver = null;
    this.onMultiplierChange = null;
    this.onPerfect = null;
    this.onStreak = null;
    this.onFeverStart = null;
    this.onFeverEnd = null;
    this.onBonus = null;
    this.onContinuePrompt = null;
    this.onEndlessMiss = null;
    this.onComboMilestone = null;
    this.onCompetitionComplete = null;
    this.onCornersUpdate = null;
    this.onScoreMilestone = null;
    this.onStreakBreak = null;
    this.onCornerShuffleWarn = null;
    this.onCornerShuffle = null;
    this.onChaosRuleSwitch = null;
    /* Streak time bonus callbacks */
    this.onTimerBonus = null;
    this.onTimerPenalty = null;
    this.onEndlessLifeEarned = null;
    /* Memo (hidden corners) callbacks */
    this.onMemoPreview = null;
    this.onMemoCover = null;
    this.onMemoReveal = null;
    /* Sequenz callbacks */
    this.onSequenzFlash = null;
    this.onSequenzReady = null;
    this.onSequenzResult = null;
    this.onSequenzRoundStart = null;
    /* Anti-frustration callbacks (v22) */
    this.onStreakProtected = null;
    this.onShowCorrectAnswer = null;
    /* Combo decay callback */
    this.onComboDecay = null;
    this.onShuffleExplain = null;
    this.onWissenLevelUp = null;
    this._lastMilestoneIndex = -1;
    this._lang = 'de';
    /* Anti-frustration state (v22) */
    this._streakProtectionUsed = false;
    this._firstShuffleDone = false;
    this._wissenLevel = 0;
    this._stroopChallengeUntil = 0;
  }

  get contentType() {
    if (this.mode === 'mathe' || this.mode === 'algebra') return 'math';
    if (this.mode === 'hauptstaedte') return 'capitals';
    if (this.mode === 'wissen') return 'wissen';
    if (this.mode === 'worte') return 'word';
    if (this.mode === 'stroop') return 'stroop';
    if (this.mode === 'fokus') return 'fokus';
    if (this.mode === 'chaos') return 'chaos';
    return 'shape';
  }

  get isBrainMode() {
    return BRAIN_MODES.includes(this.mode);
  }

  get isReflexMode() {
    return REFLEX_MODES.includes(this.mode);
  }

  get isMemoMode() {
    return this.mode === 'memo';
  }

  get isSequenzMode() {
    return this.mode === 'sequenz';
  }

  get refreshCornersEachSpawn() {
    return false;
  }

  get difficultyProgress() {
    const offset = this.playType === 'competition'
      ? (CONFIG.COMPETITION_DIFFICULTY_OFFSETS?.[this.competitionLevel] || 0)
      : 0;
    return this.correct + offset;
  }

  get _spawnStart() {
    if (this.isSequenzMode || this.isMemoMode) return CONFIG.SPAWN_MEMO_START;
    if (!this.isBrainMode && !this.isReflexMode) return CONFIG.SPAWN_INTERVAL_START;
    if (this.playType === 'classic')  return CONFIG.SPAWN_BRAIN_CLASSIC_START;
    if (this.playType === 'endless')  return CONFIG.SPAWN_BRAIN_ENDLESS_START;
    return CONFIG.SPAWN_BRAIN_START;
  }
  get _spawnMin() {
    if (this.isSequenzMode || this.isMemoMode) return CONFIG.SPAWN_MEMO_MIN;
    return (this.isBrainMode || this.isReflexMode) ? CONFIG.SPAWN_BRAIN_MIN : CONFIG.SPAWN_INTERVAL_MIN;
  }
  get _spawnMax() {
    if (this.isSequenzMode || this.isMemoMode) return CONFIG.SPAWN_MEMO_MAX;
    return (this.isBrainMode || this.isReflexMode) ? CONFIG.SPAWN_BRAIN_MAX : CONFIG.SPAWN_INTERVAL_MAX;
  }
  get _spawnStep() {
    if (this.isSequenzMode || this.isMemoMode) return CONFIG.SPAWN_MEMO_STEP;
    return (this.isBrainMode || this.isReflexMode) ? CONFIG.SPAWN_BRAIN_STEP : CONFIG.SPAWN_INTERVAL_STEP;
  }
  get _speedStep() {
    return Math.max(1, Math.round((this._spawnStart - this._spawnMin) / CONFIG.SPEED_CORRECT_DIVISOR));
  }

  get _minAnswerWindow() {
    if (this.isMemoMode) return CONFIG.MIN_ANSWER_WINDOW_MEMO || CONFIG.MIN_ANSWER_WINDOW || 1200;
    if (this.isBrainMode) return CONFIG.MIN_ANSWER_WINDOW_BRAIN || CONFIG.MIN_ANSWER_WINDOW || 1200;
    if (this.isReflexMode) return CONFIG.MIN_ANSWER_WINDOW_REFLEX || CONFIG.MIN_ANSWER_WINDOW || 1200;
    return CONFIG.MIN_ANSWER_WINDOW || 1200;
  }

  get shapes() {
    if (this.mode === 'ultra')    return CONFIG.SHAPES_ULTRA;
    if (this.mode === 'expert')   return CONFIG.SHAPES_EXPERT;
    if (this.mode === 'klassik')  return CONFIG.SHAPES_KLASSIK;
    if (this.mode === 'memo' || this.mode === 'sequenz') return CONFIG.SHAPES_MEMO;
    return CONFIG.SHAPES_BEGINNER;
  }

  get directions() {
    if (this.mode === 'ultra')    return CONFIG.DIRECTIONS_ULTRA;
    if (this.mode === 'expert')   return CONFIG.DIRECTIONS_EXPERT;
    if (this.mode === 'klassik')  return CONFIG.DIRECTIONS_KLASSIK;
    if (this.mode === 'mathe' || this.mode === 'worte' || this.mode === 'memo' || this.mode === 'sequenz'
        || this.mode === 'stroop' || this.mode === 'fokus' || this.mode === 'chaos'
        || this.mode === 'hauptstaedte' || this.mode === 'algebra' || this.mode === 'wissen')
      return CONFIG.DIRECTIONS_4;
    return CONFIG.DIRECTIONS_BEGINNER;
  }

  _getDuration() {
    return roundDuration(this.mode, this.playType, this.competitionLevel);
  }

  start(mode = 'beginner', playType = 'blitz', options = {}) {
    this.reset();
    const daily = options.daily ? (options.dailyConfig || GameEngine.dailyConfig()) : null;
    this.dailyKey = daily?.day;
    if (daily) {
      mode = daily.mode;
      playType = daily.playType;
    }
    if (mode === 'mix') playType = 'blitz';
    this.mode = mode;
    this.playType = playType;
    this.practice = options.practice || false;
    this.isDaily = options.daily || false;
    this.ranked = this.isDaily || playType === 'competition';
    this._lang = options.lang || 'de';
    this.running = true;

    if (playType === 'competition') {
      this.competitionLevel = options.competitionLevel || 0;
      this.competitionTarget = competitionTarget(mode, this.competitionLevel);
    }

    const dur = this._getDuration();
    this.timer = dur || 0;

    if (playType === 'endless') {
      this.endlessLives = CONFIG.ENDLESS_MAX_MISSES;
    }

    this.rng = mulberry32(daily ? daily.seed : Date.now() & 0xFFFFFFFF);
    const stageOffset = this.playType === 'competition'
      ? (CONFIG.COMPETITION_DIFFICULTY_OFFSETS?.[this.competitionLevel] || 0)
      : 0;
    this.spawnInterval = Math.max(this._spawnMin, this._spawnStart - stageOffset * this._speedStep);
    this._isFirstSpawn = true;
    this._assignCorners();
    /* Corner shuffle: set first threshold for stable-map shape modes */
    if (mode !== 'mix' && !this.refreshCornersEachSpawn && !this.isBrainMode && !this.isMemoMode && !this.isSequenzMode && !this.isReflexMode) {
      this._nextShuffleAt = CONFIG.CORNER_SHUFFLE_FIRST;
      this._shuffleCount = 0;
    }

    /* Sequenz mode: lives-based, no timed spawning — purely round-based */
    if (this.isSequenzMode) {
      this.playType = 'endless';
      this.endlessLives = CONFIG.ENDLESS_MAX_MISSES;
      this._startElapsedTimer();
      this._scheduleSequenzRound(1000);
      return this.cornerMap;
    }

    /* Memo (hidden corners): show corners briefly, then cover and start */
    if (this.isMemoMode) {
      this._memoRevealCount = 0;
      this._memoCorrectSinceReveal = 0;
      this._showMemoPreview('initialPreview', CONFIG.MEMO_PREVIEW_MS, 600);
      return this.cornerMap;
    }

    this._startTask();
    return this.cornerMap;
  }

  _assignCorners() {
    const dirs = this.directions;

    if (this.mode === 'mathe') {
      this.cornerMap = {};
      dirs.forEach((d, i) => {
        this.cornerMap[d] = {
          display: '?', value: 0, type: 'math',
          color: CONFIG.COLORS.normal[i],
          colorblind: CONFIG.COLORS.colorblind[i],
          colorIndex: i
        };
      });
      return;
    }

    if (this.mode === 'algebra') {
      this.cornerMap = {};
      dirs.forEach((d, i) => {
        this.cornerMap[d] = {
          display: '?', value: 0, type: 'algebra',
          color: CONFIG.COLORS.normal[i],
          colorblind: CONFIG.COLORS.colorblind[i],
          colorIndex: i
        };
      });
      return;
    }

    if (this.mode === 'hauptstaedte') {
      this.cornerMap = {};
      dirs.forEach((d, i) => {
        this.cornerMap[d] = {
          display: '?', value: '', type: 'capitals',
          color: CONFIG.COLORS.normal[i],
          colorblind: CONFIG.COLORS.colorblind[i],
          colorIndex: i
        };
      });
      return;
    }

    if (this.mode === 'wissen') {
      this._wissenUsed = new Set();
      this.cornerMap = {};
      dirs.forEach((d, i) => {
        this.cornerMap[d] = {
          display: '?', value: '', type: 'wissen',
          color: CONFIG.COLORS.normal[i],
          colorblind: CONFIG.COLORS.colorblind[i],
          colorIndex: i
        };
      });
      return;
    }

    if (this.mode === 'worte') {
      const lang = this._lang || 'de';
      const cats = CONFIG.WORD_CATEGORIES[lang];
      const labels = CONFIG.WORD_CAT_LABELS[lang];
      const emojis = CONFIG.WORD_CAT_EMOJIS;
      this.cornerMap = {};
      dirs.forEach((d, i) => {
        const cat = cats[i];
        this.cornerMap[d] = {
          display: `${emojis[cat] || ''} ${labels[cat] || cat}`,
          value: cat, type: 'word',
          color: CONFIG.COLORS.normal[i],
          colorblind: CONFIG.COLORS.colorblind[i],
          colorIndex: i
        };
      });
      return;
    }

    /* ── STROOP: corners show color swatches ── */
    if (this.mode === 'stroop') {
      const pool = dirs.length <= 4 ? CONFIG.STROOP_COLORS_4 : CONFIG.STROOP_COLORS_8;
      this.cornerMap = {};
      this._assignStroopCorners(pool);
      return;
    }

    /* ── FOKUS: corners show arrow directions ── */
    if (this.mode === 'fokus') {
      const arrows = dirs.length <= 4 ? CONFIG.FOKUS_ARROWS : CONFIG.FOKUS_ARROWS_8;
      this.cornerMap = {};
      dirs.forEach((d, i) => {
        this.cornerMap[d] = {
          display: arrows[i], value: arrows[i], type: 'fokus',
          color: CONFIG.COLORS.normal[i],
          colorblind: CONFIG.COLORS.colorblind[i], colorIndex: i
        };
      });
      return;
    }

    /* ── CHAOS: corners show shape+color combinations ── */
    if (this.mode === 'chaos') {
      const chaosColors = CONFIG.CHAOS_COLORS;
      const chaosShapes = CONFIG.CHAOS_SHAPES;
      const chaosSizes  = CONFIG.CHAOS_SIZES;
      this.cornerMap = {};
      this._chaosRuleSwitchIn = CONFIG.CHAOS_RULE_SWITCH_MIN + Math.floor(this.rng() * (CONFIG.CHAOS_RULE_SWITCH_MAX - CONFIG.CHAOS_RULE_SWITCH_MIN + 1));
      this._chaosCorrectSinceSwitch = 0;
      const chaosDimensions = this.difficultyProgress >= (CONFIG.CHAOS_EXTRA_THRESHOLD || 15)
        ? [...CONFIG.CHAOS_DIMENSIONS, ...(CONFIG.CHAOS_EXTRA_DIMENSIONS || [])]
        : CONFIG.CHAOS_DIMENSIONS;
      this._chaosRule = chaosDimensions[Math.floor(this.rng() * chaosDimensions.length)];
      dirs.forEach((d, i) => {
        this.cornerMap[d] = {
          shape: chaosShapes[i % chaosShapes.length],
          color: chaosColors[i % chaosColors.length],
          ...colorblindMetadata(i),
          size: chaosSizes[i % chaosSizes.length],
          type: 'chaos', colorIndex: i
        };
      });
      return;
    }

    let shapes;
    if (this.mode === 'klassik') {
      shapes = dirs.map(() => 'square');
    } else {
      shapes = shuffle(this.shapes.slice(0, dirs.length), this.rng);
    }
    const palette = targetPalette(this.mode);
    this.cornerMap = {};
    dirs.forEach((d, i) => {
      this.cornerMap[d] = {
        shape: shapes[i],
        color: palette.normal[i],
        colorblind: palette.colorblind[i],
        colorIndex: i
      };
    });
  }

  _startTimer() {
    /* Drift-corrected countdown using wall clock instead of setInterval.
       Tracks total paused time so pause/resume doesn't cause drift. */
    this._timerWallStart = Date.now();
    this._timerTarget = this.timer;
    this._timerPausedAccum = 0;
    this._timerPauseStart = null;
    const tick = () => {
      if (!this.running) return;
      const wallElapsed = (Date.now() - this._timerWallStart - this._timerPausedAccum) / 1000;
      this.timer = Math.max(0, Math.ceil(this._timerTarget - wallElapsed));
      if (this.onTick) this.onTick(this.timer);
      if (this.timer <= 0) { this._endGame(); return; }
      /* Schedule next tick at the next whole-second boundary */
      const nextSecond = this._timerTarget - this.timer + 1;
      const nextTickIn = nextSecond * 1000 - (Date.now() - this._timerWallStart - this._timerPausedAccum);
      this._timerInterval = setTimeout(tick, Math.max(50, nextTickIn));
    };
    this._timerInterval = setTimeout(tick, 1000);
  }

  _startElapsedTimer() {
    clearInterval(this._elapsedInterval);
    this._elapsedInterval = setInterval(() => {
      if (this.paused) return;
      this.elapsed++;
      /* Timed games emit from the drift-corrected countdown only. */
      if (!this._timerWallStart && this.onTick) this.onTick(this.elapsed);
    }, 1000);
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    /* Record pause start for drift-corrected timer */
    this._timerPauseStart = Date.now();
    clearTimeout(this._timerInterval);
    clearTimeout(this._spawnTimeout);
    clearTimeout(this._shuffleTimeout);
    if (this.isMemoMode && (this._memoPhase === 'initialPreview' || this._memoPhase === 'reveal')) {
      const elapsed = Date.now() - this._memoPhaseStartedAt;
      this._memoPhaseRemainingMs = Math.max(0, this._memoPhaseRemainingMs - elapsed);
    }
    clearTimeout(this._memoPreviewTimeout);
    this._stopComboDecay();
    this.inRush = false;
    this._rushIndex = 0;
    /* Sequenz: clear queued flashes + input timeout */
    this._seqFlashTimeouts.forEach(t => clearTimeout(t));
    this._seqFlashTimeouts = [];
    clearTimeout(this._seqStartTimeout);
    this._seqStartTimeout = null;
    clearTimeout(this._seqInputTimeout);
    this._seqInputTimeout = null;
    /* Fever: save remaining duration so it can resume later */
    if (this._feverTimeout && this.feverActive) {
      const feverElapsed = performance.now() - (this._feverStartedAt || 0);
      const remaining = this._feverRemainingMs || CONFIG.FEVER_DURATION;
      this._feverRemainingMs = Math.max(0, remaining - feverElapsed);
      clearTimeout(this._feverTimeout);
      this._feverTimeout = null;
    }
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    /* Accumulate paused duration for drift-corrected timer */
    let pausedDuration = 0;
    if (this._timerPauseStart) {
      pausedDuration = Date.now() - this._timerPauseStart;
      this._timerPausedAccum = (this._timerPausedAccum || 0) + pausedDuration;
      this._timerPauseStart = null;
      if (this.currentShape && this.lastSpawnTime) this.lastSpawnTime += pausedDuration;
    }
    /* Fever: restart with remaining duration */
    if (this.feverActive && this._feverRemainingMs > 0) {
      this._feverStartedAt = performance.now();
      this._feverTimeout = setTimeout(() => this._endFever(), this._feverRemainingMs);
    }
    /* A practice step stays available to read, including the last one before recall. */
    if (this.isSequenzMode) {
      if (!this.practice || this._seqPhase === 'idle') {
        this._scheduleSequenzRound(600, this._seqPhase !== 'idle' || this._seqReplayPending);
        this._seqPhase = 'idle';
      }
      return;
    }
    /* Restart countdown tick if we have an active timer */
    if (this._timerWallStart && this.timer > 0) {
      const wallElapsed = (Date.now() - this._timerWallStart - this._timerPausedAccum) / 1000;
      const nextSecond = this._timerTarget - this.timer + 1;
      const nextTickIn = nextSecond * 1000 - wallElapsed * 1000;
      const tick = () => {
        if (!this.running) return;
        const we = (Date.now() - this._timerWallStart - this._timerPausedAccum) / 1000;
        this.timer = Math.max(0, Math.ceil(this._timerTarget - we));
        if (this.onTick) this.onTick(this.timer);
        if (this.timer <= 0) { this._endGame(); return; }
        const ns = this._timerTarget - this.timer + 1;
        const nti = ns * 1000 - (Date.now() - this._timerWallStart - this._timerPausedAccum);
        this._timerInterval = setTimeout(tick, Math.max(50, nti));
      };
      this._timerInterval = setTimeout(tick, Math.max(50, nextTickIn));
    }
    /* Memo: continue the exact preview phase that was interrupted. */
    if (this.isMemoMode) {
      if (this._memoPhase === 'playing') {
        if (this.currentShape) {
          const remaining = Math.max(100, this._minAnswerWindow - (performance.now() - this.lastSpawnTime));
          this._scheduleSpawn(remaining);
          this._startComboDecay();
        } else {
          this._scheduleSpawn(400);
        }
        return;
      }
      const wasInitialPreview = this._memoPhase === 'initialPreview';
      const previewMs = wasInitialPreview
        ? this._memoPhaseRemainingMs
        : Math.max(250, this._memoPhaseRemainingMs || CONFIG.MEMO_PREVIEW_MIN_MS);
      this._showMemoPreview(this._memoPhase, previewMs, 400);
      return;
    }
    if (this._shuffleInProgress) {
      this._shuffleCorners();
      this._shuffleInProgress = false;
      if (this.onCornerShuffle) this.onCornerShuffle(this.cornerMap);
      this.currentShape = null;
      this._scheduleSpawn(0);
      return;
    }
    if (this.currentShape) {
      if (this.mode !== 'wissen' || !CONFIG.WISSEN_GLOBAL_TIMER) {
        const deadline = Math.max(this.spawnInterval, this._minAnswerWindow);
        const remaining = Math.max(100, deadline - (performance.now() - this.lastSpawnTime));
        this._scheduleSpawn(remaining);
      }
      this._startComboDecay();
      return;
    }
    this._scheduleSpawn(this._startClocksOnSpawn ? 0 : 400);
  }

  continueGame() {
    if (this.continued) return false;
    this.continued = true;
    clearTimeout(this._spawnTimeout);
    this.inRush = false;
    this._rushIndex = 0;
    clearTimeout(this._shuffleTimeout);
    this._shuffleInProgress = false;
    if (this.feverActive) this._endFever();
    this._feverRemainingMs = 0;
    this.currentShape = null;
    this.timer = CONFIG.CONTINUE_EXTRA_TIME;
    this.running = true;
    this._gameOverFinalized = false;
    this._startTask();
    return true;
  }

  _startTask() {
    if (isQuickBlitz(this.mode, this.playType)) {
      // Let the screen wire input and rendering before the first task. Neither
      // countdown nor reaction time includes HUD/renderer initialization.
      this._startClocksOnSpawn = true;
      this._timerWallStart = null;
      this._scheduleSpawn(0);
      return;
    }
    if (!this.practice && this.timer > 0) this._startTimer();
    this._startElapsedTimer();
    // The calculator opens on a real equation as soon as the countdown ends.
    if (this.mode === 'mathe') this._spawnMath();
    else this._scheduleSpawn(600);
  }

  // The screen can present the pending Blitz task in its first paint after
  // wiring input. Standalone callers and resume still use the spawn scheduler.
  presentFirstTask() {
    if (!this._startClocksOnSpawn || !this.running || this.paused) return;
    clearTimeout(this._spawnTimeout);
    this._spawnTimeout = null;
    this._spawn();
  }

  _scheduleSpawn(delay) {
    if (!this.running || this.paused || this._shuffleInProgress) return;
    // The optional practice entry point is self-paced. Keep its current task
    // until an answer; scored-round deadlines and scheduler are unchanged.
    if (this.practice && this.currentShape) return;
    clearTimeout(this._spawnTimeout);
    /* One owner for BOTH normal and Rush spawning. RUSH_DELAY is an unanswered
       item's deadline, not a forced wait after a successful answer. */
    const rushDeadline = (this.isBrainMode || this.isMemoMode || this.isReflexMode)
      ? (CONFIG.RUSH_DELAY_BRAIN || CONFIG.RUSH_DELAY) : CONFIG.RUSH_DELAY;
    let d = delay != null ? delay : this.inRush
      ? Math.max(rushDeadline, this._minAnswerWindow)
      : (this.practice ? CONFIG.PRACTICE_INTERVAL : this.spawnInterval);
    if (this._isFirstSpawn && delay == null) {
      this._isFirstSpawn = false;
      d += (this.isBrainMode || this.isMemoMode || this.isReflexMode) ? 800 : 500;
    }
    this._spawnTimeout = setTimeout(() => {
      this._spawnTimeout = null;
      this._spawn();
    }, d);
  }

  /* Central spawn finalization: records time, starts combo decay, fires callback */
  _emitSpawn() {
    if (this.inRush) this._rushIndex++;
    this.currentShape.stimulusId = ++this._stimulusId;
    this.lastSpawnTime = performance.now();
    if (this.onSpawn) this.onSpawn(this.currentShape);
    if (this._startClocksOnSpawn) {
      this._startClocksOnSpawn = false;
      this.lastSpawnTime = performance.now();
      if (!this.practice) this._startTimer();
      this._startElapsedTimer();
    }
    this._startComboDecay();
  }

  _spawn() {
    if (!this.running || this.paused) return;
    /* Grace period: don't auto-miss if the player hasn't had enough time to answer */
    if (this.currentShape && !this.practice) {
      const elapsed = performance.now() - this.lastSpawnTime;
      const minAnswerWindow = this._minAnswerWindow;
      if (elapsed < minAnswerWindow) {
        /* Delay this spawn instead of penalizing the player */
        const remaining = minAnswerWindow - elapsed;
        this._scheduleSpawn(remaining + 50);
        return;
      }
      this.autoMiss();
      if (!this.running) return;
    }

    if (this.mode === 'mathe')  { this._spawnMath();  return; }
    if (this.mode === 'algebra') { this._spawnAlgebra(); return; }
    if (this.mode === 'hauptstaedte') { this._spawnHauptstaedte(); return; }
    if (this.mode === 'wissen') { this._spawnWissen(); return; }
    if (this.mode === 'worte')  { this._spawnWord();  return; }
    if (this.mode === 'stroop') { this._spawnStroop(); return; }
    if (this.mode === 'fokus')  { this._spawnFokus();  return; }
    if (this.mode === 'chaos')  { this._spawnChaos();  return; }

    if (this.refreshCornersEachSpawn) {
      this._assignCorners();
      if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
    }

    const dirs = this.directions;
    const idx = Math.floor(this.rng() * dirs.length);
    const dir = dirs[idx];
    const info = this.cornerMap[dir];

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    if (this.mode === 'mix') {
      // Each attribute points to a different target; the displayed rule alone
      // determines which one scores. The four targets never move in this mode.
      this.mixRule = Math.floor(this._stimulusId / CONFIG.MIX_RULE_BLOCK) % 2 === 0 ? 'color' : 'shape';
      const offset = randomIntInclusive(1, dirs.length - 1, this.rng);
      const other = this.cornerMap[dirs[(idx + offset) % dirs.length]];
      const colorSource = this.mixRule === 'color' ? info : other;
      const shapeSource = this.mixRule === 'shape' ? info : other;
      this.currentShape = { direction: dir, shape: shapeSource.shape, color: colorSource.color,
        colorblind: colorSource.colorblind, mixRule: this.mixRule, bonus };
    } else {
      const stimulusColor = this.mode === 'klassik' ? info.color : '#E5E7EB';
      const stimulusColorblind = this.mode === 'klassik' ? info.colorblind : '#E5E7EB';
      this.currentShape = { direction: dir, shape: info.shape, color: stimulusColor,
                            colorblind: stimulusColorblind, bonus };
    }
    this.bonusType = bonus;
    this._emitSpawn();
    this._scheduleSpawn();
  }

  _getMathPhase() {
    const phases = CONFIG.MATH_PHASES;
    let phase = phases[0];
    for (const p of phases) { if (this.difficultyProgress >= p.threshold) phase = p; }
    return phase;
  }

  _generateEquation(phase) {
    let op = phase.ops[Math.floor(this.rng() * phase.ops.length)];
    let a, b, answer;
    switch (op) {
      case '+':
        a = randomIntInclusive(phase.min, phase.max, this.rng);
        b = randomIntInclusive(phase.min, phase.max, this.rng);
        answer = a + b;
        break;
      case '\u2212':
        a = randomIntInclusive(phase.min + 1, phase.max, this.rng);
        b = randomIntInclusive(phase.min, a - 1, this.rng);
        answer = a - b;
        break;
      case '\u00D7': {
        const mMax = phase.multMax || phase.max;
        a = Math.floor(this.rng() * (mMax - 1)) + 2;
        b = Math.floor(this.rng() * (mMax - 1)) + 2;
        answer = a * b;
        break;
      }
      case '\u00F7': {
        const dMax = phase.divMax || phase.max;
        b = Math.floor(this.rng() * (dMax - 1)) + 2;
        answer = Math.floor(this.rng() * (dMax - 1)) + 2;
        a = b * answer;
        break;
      }
      default:
        op = '+';
        a = Math.floor(this.rng() * 10) + 1;
        b = Math.floor(this.rng() * 10) + 1;
        answer = a + b;
    }
    return { equation: `${a} ${op} ${b}`, answer, a, op, b };
  }

  _generateDistractors(correct, count, { a, op, b } = {}) {
    const candidates = new Set();
    switch (op) {
      case '+':
        candidates.add(Math.abs(a - b));
        if (a % 10 + b % 10 >= 10) candidates.add(correct - 10); // missed carry
        break;
      case '−':
        candidates.add(a + b);
        if (a % 10 < b % 10) candidates.add(correct + 10); // missed borrowing
        break;
      case '×':
        candidates.add(a + b);
        for (const step of [a, b]) {
          candidates.add(correct - step);
          candidates.add(correct + step);
        }
        break;
      case '÷':
        candidates.add(b); // confused divisor and quotient
        candidates.add(a / (b + 1));
        candidates.add(a / (b - 1));
        break;
    }

    // Counting slips also provide enough choices on each feasible side, even for 1 or 2.
    for (let step = 1; step <= count + 1; step++) {
      candidates.add(correct - step);
      candidates.add(correct + step);
    }
    const pool = shuffle([...candidates].filter(n => Number.isInteger(n) && n > 0), this.rng);
    const lowerCount = randomIntInclusive(0, Math.min(correct - 1, count), this.rng);
    const lower = pool.filter(n => n < correct).slice(0, lowerCount);
    const higher = pool.filter(n => n > correct).slice(0, count - lowerCount);
    return shuffle([...lower, ...higher], this.rng);
  }

  _spawnMath() {
    const dirs = this.directions;
    const phase = this._getMathPhase();
    const problem = this._generateEquation(phase);
    const { equation, answer } = problem;
    const correctIdx = Math.floor(this.rng() * dirs.length);
    const correctDir = dirs[correctIdx];
    const distractors = this._generateDistractors(answer, dirs.length - 1, problem);

    let dIdx = 0;
    dirs.forEach((d, i) => {
      if (i === correctIdx) {
        this.cornerMap[d].display = String(answer);
        this.cornerMap[d].value = answer;
      } else {
        this.cornerMap[d].display = String(distractors[dIdx]);
        this.cornerMap[d].value = distractors[dIdx];
        dIdx++;
      }
    });

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir, display: equation, type: 'math',
      color: this.cornerMap[correctDir].color,
      colorblind: this.cornerMap[correctDir].colorblind,
      bonus
    };
    this.bonusType = bonus;

    if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
    this._emitSpawn();
    this._scheduleSpawn();
  }

  /* ═══ HAUPTSTÄDTE (Capitals) spawn ═══ */
  _getCapitalsTier() {
    const tiers = CONFIG.CAPITALS_TIERS;
    let tier = tiers[0];
    for (const t of tiers) { if (this.difficultyProgress >= t.threshold) tier = t; }
    return tiers.indexOf(tier);
  }

  _spawnHauptstaedte() {
    const dirs = this.directions;
    const lang = this._lang || 'de';
    const bank = CONFIG.CAPITALS_BANK;
    const tierIdx = this._getCapitalsTier();

    /* Filter pool: allow entries up to current tier */
    const pool = bank.filter(e => e.tier <= tierIdx);
    /* Pick a random entry */
    const entry = pool[Math.floor(this.rng() * pool.length)];
    const countryName = lang === 'en' ? entry.country_en : entry.country_de;
    const correctCapital = lang === 'en' && entry.capital_en ? entry.capital_en : entry.capital;

    /* Generate 3 distractor capitals from same region first, then fill from global pool */
    const sameRegion = pool.filter(e => e.region === entry.region && e !== entry);
    const otherPool = pool.filter(e => e.region !== entry.region);
    const distractorEntries = [];
    const usedCapitals = new Set([correctCapital]);

    /* Prefer same-region distractors (plausible wrong answers) */
    const shuffledRegion = shuffle(sameRegion, this.rng);
    for (const d of shuffledRegion) {
      if (distractorEntries.length >= 3) break;
      const cap = lang === 'en' && d.capital_en ? d.capital_en : d.capital;
      if (!usedCapitals.has(cap)) {
        distractorEntries.push(cap);
        usedCapitals.add(cap);
      }
    }
    /* Fill remaining with global pool */
    const shuffledGlobal = shuffle(otherPool, this.rng);
    for (const d of shuffledGlobal) {
      if (distractorEntries.length >= 3) break;
      const cap = lang === 'en' && d.capital_en ? d.capital_en : d.capital;
      if (!usedCapitals.has(cap)) {
        distractorEntries.push(cap);
        usedCapitals.add(cap);
      }
    }

    /* Place correct + distractors into corners */
    const correctIdx = Math.floor(this.rng() * dirs.length);
    const correctDir = dirs[correctIdx];
    let dIdx = 0;
    dirs.forEach((d, i) => {
      if (i === correctIdx) {
        this.cornerMap[d].display = correctCapital;
        this.cornerMap[d].value = correctCapital;
      } else {
        this.cornerMap[d].display = distractorEntries[dIdx] || '???';
        this.cornerMap[d].value = distractorEntries[dIdx] || '';
        dIdx++;
      }
    });

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir, display: countryName, type: 'capitals',
      color: this.cornerMap[correctDir].color,
      colorblind: this.cornerMap[correctDir].colorblind,
      bonus
    };
    this.bonusType = bonus;

    if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
    this._emitSpawn();
    this._scheduleSpawn();
  }

  /* ═══ WISSEN (General Knowledge) spawn ═══ */
  _getWissenTier() {
    const tiers = CONFIG.WISSEN_TIERS;
    let tier = tiers[0];
    for (const t of tiers) { if (this.difficultyProgress >= t.threshold) tier = t; }
    return tiers.indexOf(tier);
  }

  _spawnWissen() {
    const dirs = this.directions;
    const lang = this._lang || 'de';
    const bank = CONFIG.WISSEN_BANK;
    const tierIdx = this._getWissenTier();

    /* Filter pool by tier, exclude recently used questions */
    let pool = bank.filter(e => e.tier <= tierIdx && !this._wissenUsed.has(e));
    /* If pool exhausted, reset tracking */
    if (pool.length === 0) {
      this._wissenUsed.clear();
      pool = bank.filter(e => e.tier <= tierIdx);
    }

    const entry = pool[Math.floor(this.rng() * pool.length)];
    this._wissenUsed.add(entry);
    const question = lang === 'en' ? entry.q_en : entry.q_de;
    const correctAnswer = entry.a.find(x => x.ok);
    const correctText = lang === 'en' ? correctAnswer.en : correctAnswer.de;

    /* Build shuffled answer list */
    const answers = shuffle(entry.a, this.rng);

    /* Place answers into corners */
    const correctIdx = answers.indexOf(correctAnswer);
    const correctDir = dirs[correctIdx];
    dirs.forEach((d, i) => {
      const ans = answers[i];
      const text = lang === 'en' ? ans.en : ans.de;
      this.cornerMap[d].display = text;
      this.cornerMap[d].value = text;
    });

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir, display: question, type: 'wissen',
      color: this.cornerMap[correctDir].color,
      colorblind: this.cornerMap[correctDir].colorblind,
      bonus
    };
    this.bonusType = bonus;

    if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
    this._emitSpawn();
    /* Wissen global timer (v22): question stays until answered, no auto-miss timeout */
    if (CONFIG.WISSEN_GLOBAL_TIMER) {
      /* Don't schedule next spawn — wait for player to answer */
    } else {
      this._scheduleSpawn();
    }
  }

  /* ═══ ALGEBRA spawn ═══ */
  _getAlgebraPhase() {
    const phases = CONFIG.ALGEBRA_PHASES;
    let phase = phases[0];
    for (const p of phases) { if (this.difficultyProgress >= p.threshold) phase = p; }
    return phase;
  }

  _generateAlgebraEquation(phase) {
    switch (phase.type) {
      case 'linear_add': {
        /* ax + b = c → solve for x */
        const a = Math.floor(this.rng() * 8) + 2;    /* 2-9 */
        const x = Math.floor(this.rng() * 10) + 1;    /* 1-10 */
        const b = Math.floor(this.rng() * 15) + 1;    /* 1-15 */
        const c = a * x + b;
        return { equation: `${a}x + ${b} = ${c}`, answer: x, answerDisplay: String(x) };
      }
      case 'linear_sub': {
        /* ax - b = c → solve for x */
        const a = Math.floor(this.rng() * 8) + 2;
        const x = Math.floor(this.rng() * 10) + 2;    /* 2-11: ensure ax > b */
        const b = Math.floor(this.rng() * (a * x - 1)) + 1;
        const c = a * x - b;
        return { equation: `${a}x \u2212 ${b} = ${c}`, answer: x, answerDisplay: String(x) };
      }
      case 'two_step': {
        /* a(x + b) = c → solve for x */
        const a = Math.floor(this.rng() * 6) + 2;     /* 2-7 */
        const x = Math.floor(this.rng() * 10) + 1;    /* 1-10 */
        const b = Math.floor(this.rng() * 10) + 1;    /* 1-10 */
        const c = a * (x + b);
        return { equation: `${a}(x + ${b}) = ${c}`, answer: x, answerDisplay: String(x) };
      }
      case 'square': {
        /* Restrict x to the positive root so the four-choice answer is unambiguous. */
        const squares = CONFIG.ALGEBRA_PERFECT_SQUARES;
        const n = squares[Math.floor(this.rng() * squares.length)];
        const x = Math.round(Math.sqrt(n));
        return { equation: `x > 0: x\u00B2 = ${n}`, answer: x, answerDisplay: String(x) };
      }
      case 'sqrt': {
        /* √n = ? */
        const squares = CONFIG.ALGEBRA_PERFECT_SQUARES;
        const n = squares[Math.floor(this.rng() * squares.length)];
        const answer = Math.round(Math.sqrt(n));
        return { equation: `\u221A${n}`, answer, answerDisplay: String(answer) };
      }
      case 'power': {
        /* aⁿ = ? */
        const powers = CONFIG.ALGEBRA_POWERS;
        const p = powers[Math.floor(this.rng() * powers.length)];
        const exp = p.exps[Math.floor(this.rng() * p.exps.length)];
        const answer = Math.pow(p.base, exp);
        const superscript = String(exp).split('').map(d => '\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079'[+d]).join('');
        return { equation: `${p.base}${superscript}`, answer, answerDisplay: String(answer) };
      }
      case 'fraction_add': {
        /* a/b + c/d = rn/rd (pre-computed fractions for clean results) */
        const fracs = CONFIG.ALGEBRA_FRACTIONS;
        const f = fracs[Math.floor(this.rng() * fracs.length)];
        const equation = `${f.a}/${f.b} + ${f.c}/${f.d}`;
        /* Use numeric answer for distractor generation; display fraction result */
        const answer = f.rd === 1 ? f.rn : f.rn / f.rd;
        const answerDisplay = f.rd === 1 ? String(f.rn) : `${f.rn}/${f.rd}`;
        return { equation, answer, answerDisplay, isFraction: f.rd !== 1, rn: f.rn, rd: f.rd };
      }
      default:
        return this._generateAlgebraEquation(CONFIG.ALGEBRA_PHASES[0]);
    }
  }

  _generateAlgebraDistractors(correct, count, isFraction, rn, rd) {
    if (isFraction) {
      /* For fraction answers, generate plausible fraction distractors */
      const set = new Set();
      const tryAdd = (n, d) => {
        const key = `${n}/${d}`;
        const val = n / d;
        if (val > 0 && Math.abs(val - correct) > 0.001 && !set.has(key)) set.add(key);
      };
      /* Common fraction mistakes */
      tryAdd(rn + 1, rd);
      tryAdd(Math.max(1, rn - 1), rd);
      tryAdd(rn, rd + 1);
      tryAdd(rn, Math.max(1, rd - 1));
      tryAdd(rd, rn); /* swapped */
      tryAdd(rn + rd, rd);
      tryAdd(rn, rn + rd);
      /* Fill remaining */
      for (let i = 1; set.size < count; i++) {
        tryAdd(rn + i, rd);
        if (set.size < count) tryAdd(Math.max(1, rn - i), rd);
        if (set.size < count) tryAdd(rn + i, rd + 1);
      }
      const arr = [...set].slice(0, count);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr; /* returns string fractions like "3/4" */
    }
    /* Integer answers: reuse math distractor generator */
    return this._generateDistractors(correct, count);
  }

  _spawnAlgebra() {
    const dirs = this.directions;
    const phase = this._getAlgebraPhase();
    const { equation, answer, answerDisplay, isFraction, rn, rd } = this._generateAlgebraEquation(phase);
    const correctIdx = Math.floor(this.rng() * dirs.length);
    const correctDir = dirs[correctIdx];

    const distractors = this._generateAlgebraDistractors(answer, dirs.length - 1, isFraction, rn, rd);

    let dIdx = 0;
    dirs.forEach((d, i) => {
      if (i === correctIdx) {
        this.cornerMap[d].display = answerDisplay;
        this.cornerMap[d].value = answer;
      } else {
        const dist = distractors[dIdx];
        this.cornerMap[d].display = String(dist);
        if (isFraction) {
          const [n, denominator] = String(dist).split('/').map(Number);
          this.cornerMap[d].value = denominator ? n / denominator : 0;
        } else {
          this.cornerMap[d].value = dist;
        }
        dIdx++;
      }
    });

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir, display: equation, type: 'math', equationType: phase.type,
      color: this.cornerMap[correctDir].color,
      colorblind: this.cornerMap[correctDir].colorblind,
      bonus
    };
    this.bonusType = bonus;

    if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
    this._emitSpawn();
    this._scheduleSpawn();
  }

  _spawnWord() {
    const dirs = this.directions;
    const lang = this._lang || 'de';
    const cats = CONFIG.WORD_CATEGORIES[lang];
    const banks = CONFIG.WORD_BANKS[lang];
    const emojiBanks = CONFIG.WORD_EMOJI_BANKS;

    const catIdx = Math.floor(this.rng() * cats.length);
    const correctCat = cats[catIdx];
    /* Shuffle category→corner mapping periodically to prevent memorization,
       but NOT every single spawn (too demanding) */
    const shuffleEvery = CONFIG.WORD_SHUFFLE_INTERVAL || 5;
    if (!this._wordShuffledDirs || this._wordShuffleCounter >= shuffleEvery) {
      this._wordShuffledDirs = shuffle([...dirs], this.rng);
      this._wordShuffleCounter = 0;
    }
    this._wordShuffleCounter++;
    const shuffledDirs = this._wordShuffledDirs;
    const correctDir = shuffledDirs[catIdx];
    /* Re-assign corner labels to match shuffled dirs */
    const labels = CONFIG.WORD_CAT_LABELS[lang];
    const emojis = CONFIG.WORD_CAT_EMOJIS;
    shuffledDirs.forEach((d, i) => {
      const cat = cats[i];
      this.cornerMap[d].display = `${emojis[cat] || ''} ${labels[cat] || cat}`;
      this.cornerMap[d].value = cat;
    });
    if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);

    let displayStr = '';

    /* Progressive difficulty phases for visual interference:
       Phase 0 (< 20 correct): plain words only
       Phase 1 (20+ correct):  emoji spawns mixed in
       Phase 2 (30+ correct):  Stroop-style text coloring added */
    const wordPhase = this.difficultyProgress >= 30 ? 2 : this.difficultyProgress >= 20 ? 1 : 0;

    if (wordPhase >= 1 && this.rng() < 0.25 && emojiBanks && emojiBanks[correctCat]) {
      const eBank = emojiBanks[correctCat];
      displayStr = eBank[Math.floor(this.rng() * eBank.length)];
    } else {
      const words = banks[correctCat];
      displayStr = words[Math.floor(this.rng() * words.length)];
    }

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    /* Stroop-style text coloring — only in phase 2+ (30+ correct) and at 40% rate */
    let textColor = null;
    if (wordPhase >= 2 && this.rng() < 0.4) {
      const randomDir = dirs[Math.floor(this.rng() * dirs.length)];
      textColor = this.cornerMap[randomDir].color;
    }

    this.currentShape = {
      direction: correctDir, display: displayStr, type: 'word',
      category: correctCat,
      color: this.cornerMap[correctDir].color,
      colorblind: this.cornerMap[correctDir].colorblind,
      textColor: textColor,
      bonus
    };
    this.bonusType = bonus;

    this._emitSpawn();
    this._scheduleSpawn();
  }

  /* ═══ STROOP spawn ═══ */
  _assignStroopCorners(colors) {
    this.directions.forEach((dir, index) => {
      const ink = colors[index];
      // Recoloring ink would change the meaning of congruent trials.
      this.cornerMap[dir] = {
        type: 'stroop', display: ink[`name_${this._lang}`] || ink.name_en,
        value: ink.hex, color: ink.hex, colorblind: ink.hex,
        colorIndex: index, colorblindPattern: COLORBLIND_PATTERNS[index],
      };
    });
  }

  _getStroopCongruentRate() {
    const curve = CONFIG.STROOP_CONGRUENT_CURVE || [];
    if (curve.length === 0) return CONFIG.STROOP_CONGRUENT_RATE ?? 0.2;

    const progress = this.difficultyProgress;
    if (progress <= curve[0].threshold) return curve[0].rate;
    for (let i = 1; i < curve.length; i++) {
      const previous = curve[i - 1];
      const current = curve[i];
      if (progress <= current.threshold) {
        const range = current.threshold - previous.threshold;
        const ratio = range > 0 ? (progress - previous.threshold) / range : 1;
        return previous.rate + (current.rate - previous.rate) * ratio;
      }
    }
    return curve[curve.length - 1].rate;
  }

  _spawnStroop() {
    const dirs = this.directions;
    const lang = this._lang || 'de';
    const pool = dirs.length <= 4 ? CONFIG.STROOP_COLORS_4 : CONFIG.STROOP_COLORS_8;
    const colors = pool.slice(0, dirs.length);

    /* Pick a random INK color — this is what the player must match */
    const inkIdx = Math.floor(this.rng() * colors.length);
    const inkColor = colors[inkIdx];
    const correctDir = dirs[inkIdx]; /* corner showing this color swatch */

    /* Pick a WORD — different color name for incongruent, same for congruent */
    /* During challenge rounds, force all-incongruent */
    const inChallenge = performance.now() < this._stroopChallengeUntil;
    let wordIdx;
    if (!inChallenge && this.rng() < this._getStroopCongruentRate()) {
      wordIdx = inkIdx; /* congruent: word matches ink */
    } else {
      do { wordIdx = Math.floor(this.rng() * colors.length); } while (wordIdx === inkIdx);
    }
    const wordColor = colors[wordIdx];
    const displayWord = wordColor[`name_${lang}`] || wordColor.name_en;

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir,
      display: displayWord,        /* The text word (e.g., "ROT") */
      inkColor: inkColor.hex,       /* The actual ink color the word is drawn in */
      isCongruent: wordIdx === inkIdx,
      type: 'stroop',
      color: inkColor.hex,
      wordColor: wordColor.hex,
      colorblind: inkColor.hex,
      colorblindPattern: this.cornerMap[correctDir].colorblindPattern,
      bonus
    };
    this.bonusType = bonus;

    this._emitSpawn();
    this._scheduleSpawn();
  }

  /* ═══ FOKUS (Flanker) spawn ═══ */
  _spawnFokus() {
    const dirs = this.directions;
    const arrows = dirs.length <= 4 ? CONFIG.FOKUS_ARROWS : CONFIG.FOKUS_ARROWS_8;

    /* Pick the CENTER arrow direction */
    const centerIdx = Math.floor(this.rng() * arrows.length);
    const centerArrow = arrows[centerIdx];
    const correctDir = dirs[centerIdx];

    /* Pick flanker arrows */
    const focusLevels = CONFIG.FOKUS_DISTRACTION_LEVELS || [];
    let focusLevel = 1;
    for (const level of focusLevels) {
      if (this.difficultyProgress >= level.threshold) focusLevel = level.level;
    }
    const flankerCount = Math.max(2, focusLevel * 2);
    const isCongruent = this.rng() < (CONFIG.FOKUS_CONGRUENT_RATE || 0.3);
    let flankerArrow;
    if (isCongruent) {
      flankerArrow = centerArrow;
    } else {
      do {
        flankerArrow = arrows[Math.floor(this.rng() * arrows.length)];
      } while (flankerArrow === centerArrow);
    }
    const flankers = Array(flankerCount).fill(flankerArrow);

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir,
      display: centerArrow,
      flankers: flankers,
      isCongruent: isCongruent,
      type: 'fokus',
      color: CONFIG.COLORS.normal[centerIdx],
      colorblind: CONFIG.COLORS.colorblind[centerIdx],
      bonus
    };
    this.bonusType = bonus;

    this._emitSpawn();
    this._scheduleSpawn();
  }

  /* ═══ CHAOS (Rule Switch) spawn ═══ */
  _spawnChaos() {
    const dirs = this.directions;
    const rule = this._chaosRule;

    /* ── CHAOS-MATH: show equation, corners show numbers ── */
    if (rule === 'math') {
      const phase = { ops: ['+', '\u2212'], min: 1, max: 15 };
      const problem = this._generateEquation(phase);
      const { equation, answer } = problem;
      const correctIdx = Math.floor(this.rng() * dirs.length);
      const correctDir = dirs[correctIdx];
      const distractors = this._generateDistractors(answer, dirs.length - 1, problem);
      let dIdx = 0;
      dirs.forEach((d, i) => {
        if (i === correctIdx) {
          this.cornerMap[d] = { display: String(answer), value: answer, type: 'math',
            color: CONFIG.COLORS.normal[i], ...colorblindMetadata(i), colorIndex: i };
        } else {
          this.cornerMap[d] = { display: String(distractors[dIdx]), value: distractors[dIdx], type: 'math',
            color: CONFIG.COLORS.normal[i], ...colorblindMetadata(i), colorIndex: i };
          dIdx++;
        }
      });
      let bonus = null;
      if (!this.practice && !this.ranked) {
        const roll = this.rng();
        if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
        else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
      }
      this.currentShape = {
        direction: correctDir, display: equation, type: 'math', chaosRule: rule,
        color: this.cornerMap[correctDir].color,
        colorblind: this.cornerMap[correctDir].colorblind,
        colorblindPattern: this.cornerMap[correctDir].colorblindPattern, bonus
      };
      this.bonusType = bonus;

      if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
      this._emitSpawn();
      this._scheduleSpawn();
      return;
    }

    /* ── CHAOS-STROOP: show color word in conflicting ink ── */
    if (rule === 'stroop') {
      const lang = this._lang || 'de';
      const pool = CONFIG.STROOP_COLORS_4;
      const colors = pool.slice(0, dirs.length);
      this._assignStroopCorners(colors);
      const inkIdx = Math.floor(this.rng() * colors.length);
      const inkColor = colors[inkIdx];
      const correctDir = dirs[inkIdx];
      let wordIdx;
      if (this.rng() < 0.25) { wordIdx = inkIdx; }
      else { do { wordIdx = Math.floor(this.rng() * colors.length); } while (wordIdx === inkIdx); }
      const wordColor = colors[wordIdx];
      const displayWord = wordColor[`name_${lang}`] || wordColor.name_en;
      let bonus = null;
      if (!this.practice && !this.ranked) {
        const roll = this.rng();
        if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
        else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
      }
      this.currentShape = {
        direction: correctDir, display: displayWord,
        inkColor: inkColor.hex, type: 'stroop', chaosRule: rule,
        wordColor: wordColor.hex, isCongruent: wordIdx === inkIdx,
        color: inkColor.hex, colorblind: inkColor.hex,
        colorblindPattern: this.cornerMap[correctDir].colorblindPattern, bonus
      };
      this.bonusType = bonus;

      if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
      this._emitSpawn();
      this._scheduleSpawn();
      return;
    }

    /* ── Standard CHAOS: color / shape / size ── */
    const chaosShapes = CONFIG.CHAOS_SHAPES;
    const chaosColors = CONFIG.CHAOS_COLORS;
    const chaosSizes = CONFIG.CHAOS_SIZES;

    /* Shuffle corner properties each spawn to prevent memorization.
       Each dimension value appears exactly once across corners. */
    const sShapes = shuffle(chaosShapes.slice(0, dirs.length), this.rng);
    const sColors = shuffle(chaosColors.slice(0, dirs.length), this.rng);
    const sSizes  = shuffle(chaosSizes.slice(0, dirs.length), this.rng);
    dirs.forEach((d, i) => {
      const colorIndex = chaosColors.indexOf(sColors[i]);
      this.cornerMap[d] = {
        shape: sShapes[i], color: sColors[i], ...colorblindMetadata(colorIndex),
        size: sSizes[i], type: 'chaos', colorIndex
      };
    });

    /* Pick a random correct corner, then build stimulus to match it
       on the active rule dimension; other dimensions are random noise */
    const correctIdx = Math.floor(this.rng() * dirs.length);
    const correctDir = dirs[correctIdx];
    const cc = this.cornerMap[correctDir];
    let stimShape, stimColor, stimSize;
    if (rule === 'color') {
      stimColor = cc.color;
      stimShape = chaosShapes[Math.floor(this.rng() * chaosShapes.length)];
      stimSize  = chaosSizes[Math.floor(this.rng() * chaosSizes.length)];
    } else if (rule === 'shape') {
      stimShape = cc.shape;
      stimColor = chaosColors[Math.floor(this.rng() * chaosColors.length)];
      stimSize  = chaosSizes[Math.floor(this.rng() * chaosSizes.length)];
    } else { /* size */
      stimSize  = cc.size;
      stimShape = chaosShapes[Math.floor(this.rng() * chaosShapes.length)];
      stimColor = chaosColors[Math.floor(this.rng() * chaosColors.length)];
    }

    let bonus = null;
    if (!this.practice && !this.ranked) {
      const roll = this.rng();
      if (roll < CONFIG.DIAMOND_CHANCE) bonus = 'diamond';
      else if (roll < CONFIG.DIAMOND_CHANCE + CONFIG.GOLDEN_CHANCE) bonus = 'golden';
    }

    this.currentShape = {
      direction: correctDir,
      display: stimShape,
      stimColor: stimColor,
      stimSize: stimSize,
      chaosRule: rule,
      type: 'chaos',
      color: stimColor,
      ...colorblindMetadata(chaosColors.indexOf(stimColor)),
      stimColorblind: colorblindMetadata(chaosColors.indexOf(stimColor)).colorblind,
      bonus
    };
    this.bonusType = bonus;

    if (this.onCornersUpdate) this.onCornersUpdate(this.cornerMap);
    this._emitSpawn();
    this._scheduleSpawn();
  }

  /* Called from handleSwipe on correct chaos answer */
  _checkChaosRuleSwitch() {
    this._chaosCorrectSinceSwitch++;
    if (this._chaosCorrectSinceSwitch >= this._chaosRuleSwitchIn) {
      this._chaosCorrectSinceSwitch = 0;
      this._chaosRuleSwitchIn = CONFIG.CHAOS_RULE_SWITCH_MIN + Math.floor(this.rng() * (CONFIG.CHAOS_RULE_SWITCH_MAX - CONFIG.CHAOS_RULE_SWITCH_MIN + 1));
      /* After threshold, include extra dimensions (math, stroop) */
      const baseDims = CONFIG.CHAOS_DIMENSIONS;
      const extraDims = CONFIG.CHAOS_EXTRA_DIMENSIONS || [];
      const threshold = CONFIG.CHAOS_EXTRA_THRESHOLD || 15;
      const dims = this.difficultyProgress >= threshold ? [...baseDims, ...extraDims] : baseDims;
      let newRule;
      do { newRule = dims[Math.floor(this.rng() * dims.length)]; } while (newRule === this._chaosRule && dims.length > 1);
      this._chaosRule = newRule;
      if (this.onChaosRuleSwitch) this.onChaosRuleSwitch(newRule);
    }
  }

  handleSwipe(direction, timestamp, stimulusId) {
    if (!this.running || this.paused || !this.currentShape) return null;
    if (!direction) return null;  /* guard against null from dead-zone or missed hit-test */
    if (stimulusId !== undefined && stimulusId !== this.currentShape.stimulusId) return null;
    if (!Number.isFinite(timestamp)) return null;
    const reaction = timestamp - this.lastSpawnTime;
    if (reaction < CONFIG.ANTI_CHEAT_MIN_REACTION) return null;
    if (this.mode === 'wissen' && reaction < (CONFIG.WISSEN_MIN_DISPLAY_MS || 0)) return null;
    this._stopComboDecay();

    const answeredItem = Object.freeze({ ...this.currentShape });

    this.total++;
    const isCorrect = direction === this.currentShape.direction;
    const bonus = this.currentShape.bonus;
    let pointsEarned = 0;

    const prevStreak = this.streak;
    let shouldEndGame = false;

    if (isCorrect) {
      this.correct++;
      this.streak++;
      this.feverStreak++;
      this._consecutiveMisses = 0;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;

      if (!this.practice) {
        /* ── Wissen speed-based scoring (v22) ── */
        const isWissenGlobal = this.mode === 'wissen' && CONFIG.WISSEN_GLOBAL_TIMER;
        let base;
        if (isWissenGlobal) {
          const speedBonusTiers = CONFIG.WISSEN_SPEED_BONUS || [];
          let speedBonus = 0;
          for (const tier of speedBonusTiers) {
            if (reaction <= tier.maxMs) { speedBonus = tier.bonus; break; }
          }
          base = (CONFIG.WISSEN_BASE_POINTS || 100) + speedBonus;
        } else {
          const tbWindow = (this.isBrainMode || this.isMemoMode || this.isReflexMode)
            ? (CONFIG.TIME_BONUS_WINDOW_BRAIN || CONFIG.TIME_BONUS_WINDOW)
            : CONFIG.TIME_BONUS_WINDOW;
          const timeBonus = Math.max(0, Math.round(CONFIG.TIME_BONUS_MAX * (1 - reaction / tbWindow)));
          base = CONFIG.BASE_SCORE + timeBonus;
        }
        if (bonus === 'diamond')     base *= CONFIG.DIAMOND_MULT;
        else if (bonus === 'golden') base *= CONFIG.GOLDEN_MULT;
        if (this.feverActive) base *= CONFIG.FEVER_MULT;
        base *= this.multiplier;
        pointsEarned = Math.round(base);
        this.score += pointsEarned;

        /* Score milestone check */
        if (this.onScoreMilestone) {
          const milestones = CONFIG.SCORE_MILESTONES || [];
          for (let mi = 0; mi < milestones.length; mi++) {
            if (mi > this._lastMilestoneIndex && this.score >= milestones[mi]) {
              this._lastMilestoneIndex = mi;
              this.onScoreMilestone(milestones[mi], mi);
              break; /* one milestone per answer to avoid overlapping celebrations */
            }
          }
        }

        const newMult = Math.min(CONFIG.MULTIPLIER_MAX, 1 + Math.floor(this.streak / CONFIG.STREAK_PER_MULTIPLIER));
        if (newMult !== this.multiplier) {
          this.multiplier = newMult;
          if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
        }
        if (reaction <= CONFIG.PERFECT_WINDOW_MS && this.onPerfect) this.onPerfect();
        if (this.streak % 10 === 0 && this.onStreak) this.onStreak(this.streak);

        /* Variable combo milestone rewards */
        if (this.streak === 20 || this.streak === 30 || this.streak === 40 || this.streak === 50 || this.streak === 75) {
          const tierIdx = [20, 30, 40, 50, 75].indexOf(this.streak);
          const baseBonuses = [50, 100, 200, 350, 500];
          const variance = this.ranked ? 0 : Math.floor(baseBonuses[tierIdx] * 0.3 * (this.rng() - 0.5));
          const bonusPoints = baseBonuses[tierIdx] + variance;
          this.score += bonusPoints;
          if (this.onComboMilestone) this.onComboMilestone(this.streak, bonusPoints);
        }

        const _feverReq = (this.isBrainMode || this.isReflexMode) ? (CONFIG.FEVER_STREAK_BRAIN || 8) : CONFIG.FEVER_STREAK;
        if (!this.feverActive && this.feverStreak >= _feverReq && performance.now() >= this._feverCooldownUntil) this._startFever();

        /* ── Streak Time Bonus ── */
        if (this.streak > CONFIG.STREAK_TIME_THRESHOLD) {
          if (this.playType === 'endless') {
            // Endless: award life at milestone streaks
            if (this.streak % CONFIG.ENDLESS_LIFE_STREAK === 0) {
              if (this.endlessLives < CONFIG.ENDLESS_MAX_MISSES) {
                this.endlessTotalMisses = Math.max(0, this.endlessTotalMisses - 1);
                this.endlessLives = CONFIG.ENDLESS_MAX_MISSES - this.endlessTotalMisses;
                if (this.onEndlessLifeEarned) this.onEndlessLifeEarned(this.endlessLives);
              }
            }
          } else if (this.mode !== 'wissen' && (CONFIG.STREAK_TIME_MILESTONES || []).includes(this.streak)) {
            this._awardTimerBonus(CONFIG.STREAK_TIME_BONUS);
          }
        }

        /* ── Direct speed-up on correct ── */
        /* Gentle Start (v22): first N answers stay at base speed */
        const gentleCount = CONFIG.GENTLE_START_COUNT || 5;
        if (this.total > gentleCount) {
          this.spawnInterval = Math.max(this._spawnMin, this.spawnInterval - this._speedStep);
        }

        /* ── Wissen time bonus + level system (v22) ── */
        if (isWissenGlobal) {
          /* Award bonus time for fast answers */
          const wissenBonusThreshold = CONFIG.WISSEN_TIME_BONUS_THRESHOLD || 3000;
          if (reaction <= wissenBonusThreshold) {
            const bonusSec = (CONFIG.WISSEN_TIME_BONUS_MS || 5000) / 1000;
            this._awardTimerBonus(bonusSec);
          }
          /* Level-up when score crosses thresholds */
          const levelThresholds = CONFIG.WISSEN_LEVEL_THRESHOLDS || [];
          let newLevel = 0;
          for (let li = 0; li < levelThresholds.length; li++) {
            if (this.score >= levelThresholds[li]) newLevel = li + 1;
          }
          if (newLevel > this._wissenLevel) {
            this._wissenLevel = newLevel;
            if (this.onWissenLevelUp) this.onWissenLevelUp(newLevel);
          }
        }
      }
      /* Both practice and scored rounds periodically show the mapping again. */
      if (this.isMemoMode) {
        this._memoCorrectSinceReveal++;
        if (this._memoCorrectSinceReveal >= CONFIG.MEMO_REVEAL_EVERY) {
          this._memoCorrectSinceReveal = 0;
          this._memoRevealCount++;
          if (this._memoRevealCount % CONFIG.MEMO_SHUFFLE_AFTER === 0) {
            this._shuffleCorners();
          }
          const previewMs = Math.max(
            CONFIG.MEMO_PREVIEW_MIN_MS,
            CONFIG.MEMO_PREVIEW_MS - this._memoRevealCount * CONFIG.MEMO_PREVIEW_SHRINK
          );
          if (this._timerWallStart && this.timer > 0) this._timerTarget += previewMs / 1000;
          clearTimeout(this._spawnTimeout);
          this._showMemoPreview('reveal', previewMs, 400);
        }
      }
      this.reactionTimes.push(reaction);
      this._addRecentResult(true, reaction);
      /* Track bonus catches for achievements */
      if (bonus === 'golden')  this._goldenCaught++;
      if (bonus === 'diamond') this._diamondCaught++;
      this._maxMultiplier = Math.max(this._maxMultiplier, this.multiplier);
      if (bonus && this.onBonus) this.onBonus(bonus, pointsEarned);
      if (this.mode === 'stroop' && this.streak > 0 && this.streak % (CONFIG.STROOP_CHALLENGE_EVERY || 15) === 0) {
        this._stroopChallengeUntil = performance.now() + (CONFIG.STROOP_CHALLENGE_DURATION || 5000);
      }
      /* Chaos: check rule switch on correct */
      if (this.mode === 'chaos') this._checkChaosRuleSwitch();
    } else {
      this.wrong++;
      const brokenStreak = this.streak;

      /* ── Streak Protection (v22): first miss at streak >= threshold is a warning ── */
      const protectionThreshold = CONFIG.STREAK_PROTECTION_THRESHOLD || 10;
      const isProtected = brokenStreak >= protectionThreshold && !this._streakProtectionUsed;
      if (isProtected) {
        this._streakProtectionUsed = true;
        /* Soft penalty: lose some multiplier but keep the streak */
        this.streak = Math.max(0, brokenStreak - 3);
        this.feverStreak = Math.max(0, this.feverStreak - 3);
        this._consecutiveMisses = 0;
        if (!this.practice) {
          const penalty = CONFIG.STREAK_PROTECTION_PENALTY || 1;
          this.multiplier = Math.max(1, this.multiplier - penalty);
          if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
        }
        if (this.onStreakProtected) this.onStreakProtected(brokenStreak);
      } else {
        this.streak = 0;
        this.feverStreak = 0;
        this._consecutiveMisses++;
        this._streakProtectionUsed = false;
      }

      if (!this.practice && !isProtected) {
        /* Rush No-Multiplier-Loss (v22): miss during rush keeps multiplier */
        const rushNoLoss = CONFIG.RUSH_NO_MULTIPLIER_LOSS && this.inRush;
        if (!rushNoLoss) {
          this.multiplier = Math.max(1, this.multiplier - CONFIG.MISS_PENALTY);
          if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
        }

        /* ── Wrong answer time penalty (brain modes: reduced/no penalty) ── */
        /* Wissen mode (v22): use dedicated penalty */
        const isWissenWrong = this.mode === 'wissen' && CONFIG.WISSEN_GLOBAL_TIMER;
        const wrongPenalty = isWissenWrong
          ? (CONFIG.WISSEN_WRONG_PENALTY_SEC || 3)
          : (this.isBrainMode || this.isReflexMode)
            ? (CONFIG.WRONG_TIME_PENALTY_BRAIN ?? CONFIG.WRONG_TIME_PENALTY)
            : CONFIG.WRONG_TIME_PENALTY;
        if (wrongPenalty > 0 && this.playType !== 'endless' && this._timerWallStart && this.timer > 0) {
          this._timerTarget -= wrongPenalty;
          this.timer = Math.max(0, Math.ceil(
            this._timerTarget - (Date.now() - this._timerWallStart - this._timerPausedAccum) / 1000
          ));
          if (this.onTimerPenalty) this.onTimerPenalty(wrongPenalty);
          if (this.timer <= 0) shouldEndGame = true;
        }

        /* ── Speed recovery on wrong ── */
        this.spawnInterval = Math.min(this._spawnMax, this.spawnInterval + this._speedStep * CONFIG.SPEED_WRONG_RECOVERY_MULT);
      }
      this._addRecentResult(false, reaction);

      if (brokenStreak >= 5 && this.onStreakBreak) {
        this.onStreakBreak(brokenStreak);
      }

      if (this.playType === 'endless') {
        this.endlessTotalMisses++;
        this.endlessLives = CONFIG.ENDLESS_MAX_MISSES - this.endlessTotalMisses;
        if (this.onEndlessMiss) this.onEndlessMiss(this.endlessLives);
        if (this.endlessLives <= 0) {
          shouldEndGame = true;
        }
      }
    }

    if (!this.practice) this._adjustDifficulty();

    const result = {
      correct: isCorrect, direction, expected: this.currentShape.direction,
      points: pointsEarned, reaction, bonus, prevStreak,
      streak: this.streak, multiplier: this.multiplier, score: this.score,
      item: answeredItem
    };

    /* ── Show correct answer on miss (v22) ── */
    if (!isCorrect && this.onShowCorrectAnswer) {
      this.onShowCorrectAnswer(this.currentShape.direction, CONFIG.MISS_SHOW_CORRECT_MS || 400);
    }

    this.currentShape = null;
    this.bonusType = null;
    this._finishRushItem();

    clearTimeout(this._spawnTimeout);
    /* After an answer: spawn next item quickly.
       On miss: add grace period so player can recover.
       Brain/Memo modes get a slightly longer pause so the player can read new corners.
       Wissen global timer: spawn next question immediately (min display enforced in _spawnWissen).
       Normal modes: minimal delay for snappy feel. */
    let postAnswerDelay;
    const isWissenGlobalTimer = this.mode === 'wissen' && CONFIG.WISSEN_GLOBAL_TIMER;
    if (isWissenGlobalTimer) {
      /* Wissen (v22): next question appears after brief feedback flash */
      postAnswerDelay = isCorrect ? 200 : (CONFIG.MISS_GRACE_PERIOD_MS || 600);
    } else if (!isCorrect) {
      postAnswerDelay = CONFIG.MISS_GRACE_PERIOD_MS || 600;
    } else if (this.isBrainMode || this.isMemoMode || this.isReflexMode) {
      postAnswerDelay = Math.max(150, Math.min(400, this.spawnInterval * 0.2));
    } else {
      postAnswerDelay = this.practice ? Math.min(400, CONFIG.PRACTICE_INTERVAL) : Math.max(80, this.spawnInterval * 0.15);
    }
    if (!shouldEndGame && this._memoPhase !== 'reveal') this._scheduleSpawn(postAnswerDelay);
    if (this.onResult) this.onResult(result);
    if (shouldEndGame) {
      this._endGame();
      return result;
    }

    /* ── Gentle Start (v22): suppress rush/shuffle during opening seconds ── */
    const gentleActive = this.elapsed < (CONFIG.GENTLE_START_NO_RUSH_SEC || 10);

    /* Corner shuffle check (shape modes only) */
    if (isCorrect && !this.practice && this.correct >= this._nextShuffleAt && !gentleActive) {
      this._triggerCornerShuffle();
    }

    const dur = this._getDuration();
    const hasTimer = dur > 0;
    if (this.mode !== 'wissen' && !this.practice && hasTimer && this.timer > 5 && this.timer < dur &&
        isCorrect && this.timer % CONFIG.RUSH_INTERVAL === 0 && this.streak >= 3 && !gentleActive) {
      this._triggerRush();
    }
    if (this.mode !== 'wissen' && this.playType === 'endless' && isCorrect && this.correct > 0 && this.correct % 20 === 0 && this.streak >= 3 && !gentleActive) {
      this._triggerRush();
    }

    if (this.playType === 'competition' && !this._competitionWon
        && this.score >= this.competitionTarget && isCorrect) {
      this._competitionWon = true;
      if (this.onCompetitionComplete) this.onCompetitionComplete(this.competitionLevel, this.score);
    }

    return result;
  }

  /* ── Combo Decay: streak ticks down if player idles too long ── */
  _startComboDecay() {
    this._stopComboDecay();
    if (this.practice || this.streak <= 0) return;
    const threshold = Math.max(
      this._minAnswerWindow,
      (CONFIG.COMBO_DECAY_THRESHOLD || 2.0) * this.spawnInterval
    );
    this._comboDecayTimeout = setTimeout(() => {
      if (!this.running || this.paused || this.streak <= 0) return;
      this._comboDecayInterval = setInterval(() => {
        if (!this.running || this.paused || this.streak <= 0) {
          this._stopComboDecay();
          return;
        }
        const loss = CONFIG.COMBO_DECAY_AMOUNT || 1;
        this.streak = Math.max(0, this.streak - loss);
        this.feverStreak = Math.max(0, this.feverStreak - loss);
        const newMult = Math.min(CONFIG.MULTIPLIER_MAX, 1 + Math.floor(this.streak / CONFIG.STREAK_PER_MULTIPLIER));
        if (newMult !== this.multiplier) {
          this.multiplier = newMult;
          if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
        }
        if (this.onComboDecay) this.onComboDecay(this.streak);
        if (this.streak <= 0) this._stopComboDecay();
      }, CONFIG.COMBO_DECAY_INTERVAL || 500);
    }, threshold);
  }

  _stopComboDecay() {
    clearTimeout(this._comboDecayTimeout);
    this._comboDecayTimeout = null;
    clearInterval(this._comboDecayInterval);
    this._comboDecayInterval = null;
  }

  autoMiss() {
    if (this.practice || !this.currentShape) return;
    this._stopComboDecay();
    this.total++;
    this.wrong++;
    this.streak = 0;
    this.feverStreak = 0;
    this._consecutiveMisses++;
    this.multiplier = Math.max(1, this.multiplier - CONFIG.MISS_PENALTY);
    if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
    this._addRecentResult(false, 9999);
    let shouldEndGame = false;

    /* ── Auto-miss time penalty & speed recovery ── */
    const autoMissPenalty = (this.isBrainMode || this.isReflexMode)
      ? (CONFIG.WRONG_TIME_PENALTY_BRAIN ?? CONFIG.WRONG_TIME_PENALTY)
      : CONFIG.WRONG_TIME_PENALTY;
    if (autoMissPenalty > 0 && this.playType !== 'endless' && this._timerWallStart && this.timer > 0) {
      this._timerTarget -= autoMissPenalty;
      this.timer = Math.max(0, Math.ceil(
        this._timerTarget - (Date.now() - this._timerWallStart - this._timerPausedAccum) / 1000
      ));
      if (this.onTimerPenalty) this.onTimerPenalty(autoMissPenalty);
      if (this.timer <= 0) shouldEndGame = true;
    }
    this.spawnInterval = Math.min(this._spawnMax, this.spawnInterval + this._speedStep * CONFIG.SPEED_WRONG_RECOVERY_MULT);

    if (!this.practice) this._adjustDifficulty();

    if (this.playType === 'endless') {
      this.endlessTotalMisses++;
      this.endlessLives = CONFIG.ENDLESS_MAX_MISSES - this.endlessTotalMisses;
      if (this.onEndlessMiss) this.onEndlessMiss(this.endlessLives);
    }

    const answeredItem = Object.freeze({ ...this.currentShape });
    const result = {
      correct: false, direction: null, expected: this.currentShape?.direction,
      points: 0, reaction: 9999, bonus: null, streak: 0,
      multiplier: this.multiplier, score: this.score, autoMiss: true,
      item: answeredItem
    };
    this.currentShape = null;
    this._finishRushItem();
    if (this.onResult) this.onResult(result);

    if (this.playType === 'endless' && this.endlessLives <= 0) {
      shouldEndGame = true;
    }

    if (shouldEndGame) this._endGame();

    return result;
  }

  _showMemoPreview(phase, duration, spawnDelay) {
    this._memoPhase = phase;
    this._memoPhaseStartedAt = Date.now();
    this._memoPhaseRemainingMs = this.practice ? 0 : duration;
    if (phase === 'initialPreview') this.onMemoPreview?.(this.cornerMap, this._memoPhaseRemainingMs);
    else this.onMemoReveal?.(this.cornerMap, this._memoPhaseRemainingMs);
    if (!this.practice) this._memoPreviewTimeout = setTimeout(() => this._coverMemo(spawnDelay), duration);
  }

  coverMemoPractice() {
    if (this.practice) this._coverMemo(400);
  }

  _coverMemo(spawnDelay) {
    if (!this.isMemoMode || !this.running || this.paused || !['initialPreview', 'reveal'].includes(this._memoPhase)) return;
    const initial = this._memoPhase === 'initialPreview';
    this._memoPhase = 'playing';
    this._memoPhaseRemainingMs = 0;
    this._memoPreviewTimeout = null;
    this.currentShape = null;
    this.onMemoCover?.();
    if (initial) {
      if (!this.practice && this._getDuration() > 0) this._startTimer();
      this._startElapsedTimer();
    }
    this._scheduleSpawn(spawnDelay);
  }

  /* ─── Sequenz (Simon Says) Mode ─── */

  _getSequenzFlashMs() {
    const base = CONFIG.SEQUENZ_FLASH_MS;
    const min = CONFIG.SEQUENZ_FLASH_MIN || 250;
    const every = CONFIG.SEQUENZ_SPEED_UP_EVERY || 3;
    return Math.max(min, base - Math.floor(this._seqRound / every) * (CONFIG.SEQUENZ_SPEED_STEP || 50));
  }

  _scheduleSequenzRound(delay, replay = false) {
    this._seqReplayPending = replay;
    clearTimeout(this._seqStartTimeout);
    this._seqStartTimeout = setTimeout(() => {
      this._seqStartTimeout = null;
      this._startSequenzRound(replay);
    }, delay);
  }

  _startSequenzRound(replay = false) {
    if (!this.running || this.paused) return;
    const dirs = this.directions;
    const seqLen = Math.min(
      CONFIG.SEQUENZ_START_LENGTH + this._seqRound,
      CONFIG.SEQUENZ_MAX_LENGTH || 20
    );

    /* Generate random pattern */
    if (!replay) {
      this._seqPattern = Array.from({ length: seqLen }, () => dirs[Math.floor(this.rng() * dirs.length)]);
    }
    this._seqInputIndex = 0;
    this._seqWatchIndex = -1;
    this._seqPhase = 'watch';
    this._seqRetry = false;

    if (this.onSequenzRoundStart) this.onSequenzRoundStart(this._seqRound, seqLen);
    if (this.practice) return;

    /* Flash each direction one by one */
    const flashMs = this._getSequenzFlashMs();
    const pauseMs = CONFIG.SEQUENZ_PAUSE_MS;
    this._seqFlashTimeouts = [];

    this._seqPattern.forEach((_dir, i) => {
      const delay = (flashMs + pauseMs) * i + pauseMs;
      const t = setTimeout(() => {
        this._flashSequenzStep(i, flashMs);
      }, delay);
      this._seqFlashTimeouts.push(t);
    });

    /* After final flash, enter "go" phase */
    const totalDelay = (flashMs + pauseMs) * seqLen + (CONFIG.SEQUENZ_READY_DELAY || 400);
    const readyT = setTimeout(() => this._beginSequenzRecall(), totalDelay);
    this._seqFlashTimeouts.push(readyT);
  }

  advanceSequenzPractice() {
    if (!this.practice || !this.running || this.paused || this._seqPhase !== 'watch') return;
    const next = this._seqWatchIndex + 1;
    if (next === this._seqPattern.length) this._beginSequenzRecall();
    else this._flashSequenzStep(next, this._getSequenzFlashMs());
  }

  _flashSequenzStep(index, flashMs) {
    if (!this.running || this.paused || this._seqPhase !== 'watch') return;
    this._seqWatchIndex = index;
    this.onSequenzFlash?.(this._seqPattern[index], index, this._seqPattern.length, flashMs);
  }

  _beginSequenzRecall() {
    if (!this.running || this.paused || this._seqPhase !== 'watch') return;
    this._seqPhase = 'go';
    this._seqWatchIndex = -1;
    this.lastSpawnTime = performance.now();
    this.onSequenzReady?.(this._seqPattern.length);
    this._startSeqInputTimeout();
  }

  _startSeqInputTimeout() {
    clearTimeout(this._seqInputTimeout);
    if (this.practice) { this._seqInputTimeout = null; return; }
    let ms = CONFIG.SEQUENZ_INPUT_TIMEOUT_MS || 4000;
    /* After difficulty plateau, progressively reduce input timeout */
    const maxLen = CONFIG.SEQUENZ_MAX_LENGTH || 20;
    const plateauRound = maxLen - (CONFIG.SEQUENZ_START_LENGTH || 3);
    if (this._seqRound > plateauRound) {
      const extra = this._seqRound - plateauRound;
      ms = Math.max(
        CONFIG.SEQUENZ_INPUT_TIMEOUT_MIN || 2000,
        ms - extra * (CONFIG.SEQUENZ_INPUT_TIMEOUT_STEP || 100)
      );
    }
    this._seqInputTimeout = setTimeout(() => {
      if (!this.running || this.paused || this._seqPhase !== 'go') return;
      /* Treat timeout as a wrong answer — pick an impossible direction */
      this.handleSequenzInput('__timeout__');
    }, ms);
  }

  handleSequenzInput(direction) {
    if (!this.running || this.paused) return null;
    if (this._seqPhase !== 'go') return null;
    clearTimeout(this._seqInputTimeout);

    const expected = this._seqPattern[this._seqInputIndex];
    const isCorrect = direction === expected;
    const reaction = performance.now() - this.lastSpawnTime;
    this.total++;

    if (isCorrect) {
      this._seqInputIndex++;
      this.correct++;

      /* Full sequence reproduced? */
      if (this._seqInputIndex >= this._seqPattern.length) {
        this.streak++;
        this.feverStreak++;
        this._consecutiveMisses = 0;
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;

        const seqLen = this._seqPattern.length;
        let pts = Math.round(CONFIG.BASE_SCORE * Math.pow(seqLen, 1.2)) * this.multiplier;
        if (this.feverActive) pts *= CONFIG.FEVER_MULT;
        pts = Math.round(pts);
        this.score += pts;

        /* Multiplier */
        const newMult = Math.min(CONFIG.MULTIPLIER_MAX,
          1 + Math.floor(this.streak / CONFIG.STREAK_PER_MULTIPLIER));
        if (newMult !== this.multiplier) {
          this.multiplier = newMult;
          if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
        }
        if (this.streak % 5 === 0 && this.onStreak) this.onStreak(this.streak);
        if (this.streak === 5 || this.streak === 10 || this.streak === 15 || this.streak === 20) {
          const seqBonuses = [25, 50, 100, 200];
          const sIdx = [5, 10, 15, 20].indexOf(this.streak);
          const bonusPts = seqBonuses[sIdx] || 50;
          this.score += bonusPts;
          if (this.onComboMilestone) this.onComboMilestone(this.streak, bonusPts);
        }

        /* ── Sequenz life recovery (mirrors handleSwipe endless logic) ── */
        if (this.streak % CONFIG.ENDLESS_LIFE_STREAK === 0) {
          if (this.endlessLives < CONFIG.ENDLESS_MAX_MISSES) {
            this.endlessTotalMisses = Math.max(0, this.endlessTotalMisses - 1);
            this.endlessLives = CONFIG.ENDLESS_MAX_MISSES - this.endlessTotalMisses;
            if (this.onEndlessLifeEarned) this.onEndlessLifeEarned(this.endlessLives);
          }
        }

        /* Fever */
        const _feverReqSeq = CONFIG.FEVER_STREAK_BRAIN || 8;
        if (!this.feverActive && this.feverStreak >= _feverReqSeq
            && performance.now() >= this._feverCooldownUntil) this._startFever();

        /* Score milestone */
        if (this.onScoreMilestone) {
          const milestones = CONFIG.SCORE_MILESTONES || [];
          for (let mi = 0; mi < milestones.length; mi++) {
            if (mi > this._lastMilestoneIndex && this.score >= milestones[mi]) {
              this._lastMilestoneIndex = mi;
              this.onScoreMilestone(milestones[mi], mi);
              break; /* one milestone per answer */
            }
          }
        }

        this.reactionTimes.push(reaction);
        this._addRecentResult(true, reaction);

        const result = {
          correct: true, direction, expected, points: pts, reaction,
          streak: this.streak, multiplier: this.multiplier, score: this.score,
          sequenzRound: this._seqRound, sequenzComplete: true,
          seqLen
        };
        if (this.onSequenzResult) this.onSequenzResult(result);

        /* Next round */
        this._seqRound++;
        this._seqPhase = 'idle';
        this._scheduleSequenzRound(1200);
        return result;
      }

      /* Partial — correct step, not yet complete */
      this.lastSpawnTime = performance.now();
      this._startSeqInputTimeout();
      const partial = {
        correct: true, direction, expected, points: 0, reaction,
        streak: this.streak, multiplier: this.multiplier, score: this.score,
        sequenzStep: this._seqInputIndex, sequenzComplete: false
      };
      if (this.onSequenzResult) this.onSequenzResult(partial);
      return partial;
    }

    /* ─ Wrong input ─ */
    this.wrong++;
    const brokenStreak = this.streak;
    this.streak = 0;
    this.feverStreak = 0;
    this._consecutiveMisses++;
    this.multiplier = Math.max(1, this.multiplier - CONFIG.MISS_PENALTY);
    if (this.onMultiplierChange) this.onMultiplierChange(this.multiplier);
    if (brokenStreak >= 3 && this.onStreakBreak) this.onStreakBreak(brokenStreak);
    this._addRecentResult(false, reaction);

    if (!this.practice) {
      this.endlessTotalMisses++;
      this.endlessLives = CONFIG.ENDLESS_MAX_MISSES - this.endlessTotalMisses;
      if (this.onEndlessMiss) this.onEndlessMiss(this.endlessLives);
    }

    this._seqPhase = 'idle';
    this._seqRetry = direction === '__timeout__' ? 'timeout' : 'wrong';
    const fail = {
      correct: false, direction, expected, points: 0, reaction,
      streak: 0, multiplier: this.multiplier, score: this.score,
      sequenzRound: this._seqRound, sequenzComplete: false
    };
    if (this.onSequenzResult) this.onSequenzResult(fail);

    if (this.endlessLives <= 0) { this._endGame(); return fail; }

    /* Retry same round */
    this._scheduleSequenzRound(1500, true);
    return fail;
  }

  /* ─── Corner Shuffle ─── */
  _triggerCornerShuffle() {
    if (this.inRush || this._shuffleInProgress || this.refreshCornersEachSpawn || this.isBrainMode || this.isMemoMode || this.isSequenzMode || this.isReflexMode) return;
    this._shuffleInProgress = true;
    this._shuffleCount++;
    const interval = Math.max(
      CONFIG.CORNER_SHUFFLE_MIN_INTERVAL,
      CONFIG.CORNER_SHUFFLE_INTERVAL - (this._shuffleCount - 1) * CONFIG.CORNER_SHUFFLE_STEP
    );
    this._nextShuffleAt = this.correct + interval;

    /* Fire warning callback */
    if (this.onCornerShuffleWarn) this.onCornerShuffleWarn();

    /* First-shuffle explanation (v22): explain mechanic on first occurrence */
    if (!this._firstShuffleDone) {
      this._firstShuffleDone = true;
      if (this.onShuffleExplain) this.onShuffleExplain();
    }

    /* Pause spawning during shuffle animation */
    clearTimeout(this._spawnTimeout);
    this._shuffleTimeout = setTimeout(() => {
      this._shuffleTimeout = null;
      if (!this.running || this.paused) return;
      this._shuffleCorners();
      this._shuffleInProgress = false;
      if (this.onCornerShuffle) this.onCornerShuffle(this.cornerMap);
      /* The warning already gave orientation time. Do not wait for the label
         or the corner pop animation before showing the next stimulus. */
      this._scheduleSpawn(0);
    }, CONFIG.CORNER_SHUFFLE_WARNING_MS);
  }

  _shuffleCorners() {
    const dirs = this.directions;
    const entries = dirs.map(d => ({ ...this.cornerMap[d] }));
    const shuffled = shuffle(entries, this.rng);

    /* Also shuffle color assignments to increase difficulty */
    if (CONFIG.CORNER_SHUFFLE_COLORS && this._shuffleCount >= 2) {
      const colorIndices = shuffled.map(e => ({ color: e.color, colorblind: e.colorblind, colorIndex: e.colorIndex }));
      const shuffledColors = shuffle(colorIndices, this.rng);
      shuffled.forEach((e, i) => {
        e.color = shuffledColors[i].color;
        e.colorblind = shuffledColors[i].colorblind;
        e.colorIndex = shuffledColors[i].colorIndex;
      });
    }

    dirs.forEach((d, i) => { this.cornerMap[d] = shuffled[i]; });
  }

  _startFever() {
    this.feverActive = true;
    this.feverStreak = 0;
    this._feverTriggered++;  /* count for achievements */
    this._feverStartedAt = performance.now();
    this._feverRemainingMs = CONFIG.FEVER_DURATION;
    if (this.onFeverStart) this.onFeverStart();
    clearTimeout(this._feverTimeout);
    this._feverTimeout = setTimeout(() => this._endFever(), CONFIG.FEVER_DURATION);
  }

  _endFever() {
    this.feverActive = false;
    clearTimeout(this._feverTimeout);
    this._feverTimeout = null;
    this._feverRemainingMs = 0;
    this._feverCooldownUntil = performance.now() + (CONFIG.FEVER_COOLDOWN_MS || 3000);
    if (this.onFeverEnd) this.onFeverEnd();
  }

  _finishRushItem() {
    if (this.inRush && this._rushIndex >= CONFIG.RUSH_COUNT) {
      this.inRush = false;
      this._rushIndex = 0;
    }
  }

  _triggerRush() {
    if (this.inRush || this._shuffleInProgress || this.mode === 'wissen'
        || (this.isMemoMode && this._memoPhase !== 'playing')) return;
    if (this.playType !== 'endless' && this._lastRushTimer === this.timer) return;
    this.inRush = true;
    this._rushIndex = 0;
    if (this.playType !== 'endless') this._lastRushTimer = this.timer;
    if (this.onRush) this.onRush();
    /* Keep the fast successor already queued by handleSwipe. The announcement
       is visual feedback only; it never reserves seconds of empty playfield. */
    if (this._spawnTimeout === null) this._scheduleSpawn(0);
  }

  _addRecentResult(correct, reaction) {
    this._recentWindow.push({ correct, reaction });
    if (this._recentWindow.length > 10) this._recentWindow.shift();
  }

  _awardTimerBonus(requestedSeconds) {
    if (this.ranked || !this._timerWallStart || this.timer <= 0) return 0;
    const cap = CONFIG.MAX_BONUS_TIME_PER_ROUND || 0;
    const awarded = Math.max(0, Math.min(requestedSeconds, cap - this._bonusTimeAwarded));
    if (awarded <= 0) return 0;
    this._bonusTimeAwarded += awarded;
    this._timerTarget += awarded;
    this.timer = Math.max(0, Math.ceil(
      this._timerTarget - (Date.now() - this._timerWallStart - this._timerPausedAccum) / 1000
    ));
    if (this.onTimerBonus) this.onTimerBonus(awarded);
    return awarded;
  }

  _adjustDifficulty() {
    if (this._recentWindow.length < 5) return;
    if (this.correct < 8) return;             // grace period: no adaptive changes in first 8 correct
    const w = this._recentWindow;
    const acc = w.filter(r => r.correct).length / w.length;
    const avgReact = w.filter(r => r.correct).reduce((s, r) => s + r.reaction, 0) /
                     Math.max(1, w.filter(r => r.correct).length);
    const maxI = this._spawnMax, step = this._spawnStep;
    /* Correct answers already follow the smooth 90-answer speed curve. Adaptive
       difficulty only adds recovery, otherwise both systems accelerate at once. */
    if (acc <= CONFIG.DIFFICULTY_BAD_ACCURACY || this._consecutiveMisses >= CONFIG.DIFFICULTY_BAD_CONSECUTIVE_MISSES) {
      this.spawnInterval = Math.min(maxI, this.spawnInterval + step);
    }
  }

  _endGame() {
    this.running = false;
    clearTimeout(this._timerInterval);
    clearInterval(this._elapsedInterval);
    clearTimeout(this._spawnTimeout);
    clearTimeout(this._feverTimeout);
    clearTimeout(this._shuffleTimeout);
    clearTimeout(this._memoPreviewTimeout);
    this._stopComboDecay();
    this.inRush = false;
    this._rushIndex = 0;
    this._seqFlashTimeouts.forEach(t => clearTimeout(t));
    this._seqFlashTimeouts = [];
    clearTimeout(this._seqStartTimeout);
    this._seqStartTimeout = null;
    clearTimeout(this._seqInputTimeout);
    this._seqInputTimeout = null;

    if (!this.ranked && this.playType !== 'endless' && !this.continued && this.onContinuePrompt && this._getDuration() > 0) {
      this.onContinuePrompt(this._buildStats());
      return;
    }

    this._finalizeGameOver();
  }

  _buildStats() {
    const accuracy = this.total > 0 ? this.correct / this.total : 0;
    const avgReaction = this.reactionTimes.length > 0
      ? Math.round(this.reactionTimes.reduce((a, b) => a + b, 0) / this.reactionTimes.length) : 0;
    const streakBonus = Math.min(
      this.bestStreak * CONFIG.END_BONUS_STREAK_MULT,
      Math.round(this.score * 0.1)
    );
    const accBonus = this.total >= (CONFIG.END_BONUS_MIN_ANSWERS || 10)
      ? Math.round(this.score * accuracy * (CONFIG.END_BONUS_ACCURACY_SCORE_SHARE || 0.25))
      : 0;
    const finalScore = this.score + streakBonus + accBonus;
    const lightningCount = this.reactionTimes.filter(r => r < 300).length;
    const bestReactionTime = this.reactionTimes.length > 0 ? Math.min(...this.reactionTimes) : 0;
    const rewards = getRoundRewards({
      correct: this.correct, total: this.total, elapsed: this.elapsed,
      mode: this.mode, playType: this.playType, practice: this.practice, streak: this.bestStreak,
    });
    const isPerfectRound = rewards.perfectXP > 0;
    const perfectBonus = rewards.perfectXP;
    const lightningBonus = 0;
    const day = new Date().getDay();
    const isWeekend = (day === 0 || day === 6);
    const weekendMult = 1;
    const totalXp = rewards.xp;
    const competitionStars = this.playType !== 'competition' || this.score < this.competitionTarget ? 0
      : this.score >= this.competitionTarget * 2 ? 3
        : this.score >= this.competitionTarget * 1.5 ? 2 : 1;
    return {
      score: finalScore, rawScore: this.score, streak: this.bestStreak,
      accuracy: Math.round(accuracy * 100),
      correct: this.correct, wrong: this.wrong, total: this.total,
      avgReaction, streakBonus, accBonus, xp: totalXp,
      mode: this.mode, playType: this.playType, isDaily: this.isDaily, dailyKey: this.dailyKey,
      roundId: this.roundId, practice: this.practice,
      competitionLevel: this.competitionLevel,
      competitionTarget: this.competitionTarget,
      competitionWon: competitionStars > 0,
      competitionStars,
      elapsed: this.elapsed,
      /* Achievement tracking extras */
      goldenCaught: this._goldenCaught,
      diamondCaught: this._diamondCaught,
      feverTriggered: this._feverTriggered,
      maxMultiplier: this._maxMultiplier,
      /* Enhanced stats */
      lightningCount,
      bestReactionTime,
      isPerfectRound,
      perfectBonus,
      lightningBonus,
      isWeekend,
      weekendMult,
      sequenzRounds: this._seqRound,
    };
  }

  _finalizeGameOver() {
    if (this._gameOverFinalized) return null;
    this._gameOverFinalized = true;
    const stats = this._buildStats();
    this.score = stats.score;
    if (this.onGameOver) this.onGameOver(stats);
    return stats;
  }

  declineContinue() {
    this.continued = true;
    this._finalizeGameOver();
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.inRush = false;
    clearTimeout(this._timerInterval);
    clearInterval(this._elapsedInterval);
    clearTimeout(this._spawnTimeout);
    clearTimeout(this._feverTimeout);
    clearTimeout(this._shuffleTimeout);
    clearTimeout(this._memoPreviewTimeout);
    this._stopComboDecay();
    this._rushIndex = 0;
    this._seqFlashTimeouts.forEach(t => clearTimeout(t));
    this._seqFlashTimeouts = [];
    clearTimeout(this._seqStartTimeout);
    this._seqStartTimeout = null;
    clearTimeout(this._seqInputTimeout);
    this._seqInputTimeout = null;
  }

  static dailyConfig() {
    const modes = CONFIG.MODE_ORDER.filter(mode => mode !== 'sequenz' && mode !== 'mix');
    const day = challengeDay(), seed = Number(day.replaceAll('-', ''));
    return { mode: modes[seed % modes.length], playType: 'blitz', day, seed };
  }
  static todaySeed() { return todaySeed(); }
  static todayKey()  { return challengeDay(); }
}
