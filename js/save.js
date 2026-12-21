/* ═══════════════════════════════════════
   SCS Play — Save Service
   localStorage + Firestore sync
   XP, levels, achievements, daily, IAP lives
   Competition progress tracking
   ═══════════════════════════════════════ */
import { CONFIG } from './config.js';
import { challengeDay, recordRuleset } from './game/roundRules.js';
import { getLanguage, t } from './i18n.js';
import { isModeUnlocked as isModeUnlockedByData } from './helpers/modeUnlockHelper.js';
import { ensureProgression, getRoundRewards, isQualifiedRound, recordRoundProgress, DAILY_REWARD } from './services/ProgressionService.js';
import { ModeMastery } from './game/ModeMastery.js';
import { mergeLocalSave, SaveConflict, withLocalSaveLock } from './services/LocalSaveCommit.js';
import { showStatusToast } from './services/EffectsService.js';
import {
  ensureAchStats, updateAchStats, checkAllAchievements,
  migrateOldAchievements, getAchById
} from './achievements/AchievementSystem.js';

const LEGACY_KEY = 'scs_save';
const KEY_PREFIX = 'scs_save:';

function readLocalSource(key) {
  const raw = localStorage.getItem(key);
  return raw !== null ? { key, raw } : { key: LEGACY_KEY, raw: localStorage.getItem(LEGACY_KEY) };
}

function defaults() {
  return {
    scores_klassik:  [],
    scores_beginner: [],
    scores_mix:      [],
    scores_expert:   [],
    scores_ultra:    [],
    /* v14: New mode scores */
    scores_mathe:    [],
    scores_worte:    [],
    scores_memo:     [],
    scores_sequenz:  [],
    scores_stroop:   [],
    scores_fokus:    [],
    scores_chaos:    [],
    scores_hauptstaedte:[],
    scores_algebra:  [],
    scores_wissen:   [],
    pb_klassik:  0,
    pb_mix:      0,
    pb_beginner: 0,
    pb_expert:   0,
    pb_ultra:    0,
    /* v14: New mode PBs */
    pb_mathe:    0,
    pb_worte:    0,
    pb_memo:     0,
    pb_sequenz:  0,
    pb_stroop:   0,
    pb_fokus:    0,
    pb_chaos:    0,
    pb_hauptstaedte:0,
    pb_algebra:  0,
    pb_wissen:   0,
    /* Endless PBs (by correct count) */
    pb_endless_klassik:  0,
    pb_endless_beginner: 0,
    pb_endless_expert:   0,
    pb_endless_ultra:    0,
    pb_endless_mathe:    0,
    pb_endless_worte:    0,
    pb_endless_memo:     0,
    pb_endless_sequenz:  0,
    pb_endless_stroop:   0,
    pb_endless_fokus:    0,
    pb_endless_chaos:    0,
    pb_endless_hauptstaedte:0,
    pb_endless_algebra:  0,
    pb_endless_wissen:   0,
    totalXP:   0,
    level:     0,
    gamesPlayed: 0,
    achievements: [],
    dailyChallenges: {},
    /* Competition progress */
    competitionLevel: 0,     // highest completed level (0-9)
    competitionStars: [],    // stars per level [0-3]
    ultraUnlockedViaCompetition: false,
    /* v5: IAP / Lives */
    lives: 3,
    purchases: {},
    /* v23: Fire currency */
    fire: 0,
    /* v11: Daily login */
    lastLoginDate: null,
    loginStreak: 0,
    _lastDailyRewardDate: null,
    /* v12: Daily XP diminishing returns */
    dailyXPDate: null,
    dailyXPEarned: 0,
    /* v11: Unlockables */
    activeTheme: 'default',
    activeTrail: 'default',
    settings: {
      colorblind: false,
      reducedMotion: false,
      arenaDepth: false,
      coastTime: 'auto',
      bestRunGhost: false,
      haptics: true,
      sound: true,
      music: true,
      sfxVolume: 80,
      musicVolume: 70,
      language: 'auto',
      gameMode: 'klassik',
      playType: 'blitz',          // blitz | classic | endless | competition
      tutorialDone: false
    },
    /* v20: Per-mode instruction view counter */
    instructionViews: {},
    /* v7: Avatar */
    avatar: null,   // { icon: 'star', colorIndex: 3 }
    /* v46: Onboarding hints tracking */
    hintsShown: {},
    /* v46: Wheel of Fortune */
    lastWheelSpin: null,
    wheelSpinsToday: 0,
    wheelStreak: 0,
    lastWheelDate: null,
    wheelBonusSpinUnlockedDate: null,
    wheelBonusSpinUsedDate: null,
    /* v23: Daily streak freeze system */
    streakFreezes: 0,           // banked streak freezes (max 2)
    streakFreezesUsed: 0,       // total freezes used ever
    lastStreakFreezeEarned: null, // date when last freeze was earned
    /* v50: Mode Mastery — per-mode engagement tracking */
    modeMastery: {},
    progression: null,
    dailyQuests: null,   /* Versioned state for one multi-round daily goal. */
    seasonPass:  null    /* Retained legacy state; no new season rewards. */
  };
}

export class SaveService {
  constructor(authService) {
    this.auth = authService;
    this.data = defaults();
    this._loaded = false;
    this._activeScope = null;
    this._activeKey = null;
    this._batchDepth = 0;
    this._writes = Promise.resolve();
    this._generation = 0;
  }

  _scope() {
    return this.auth && !this.auth.isGuest && this.auth.user?.id
      ? this.auth.user.id
      : 'guest';
  }

  _key(scope = this._scope()) { return KEY_PREFIX + scope; }

  async load() {
    const scope = this._scope();
    const key = this._key(scope);
    const generation = ++this._generation;
    this._loaded = false;
    this._mustReload = false;
    this._refreshBeforeBatch = false;
    this._lastRaw = null;
    this._pendingLegacyRaw = null;
    this._activeScope = scope;
    this._activeKey = key;
    this.data = defaults();
    try {
      let source = readLocalSource(key);
      if (source.key === LEGACY_KEY) {
        try {
          source = await withLocalSaveLock(() => {
            const latest = readLocalSource(key);
            if (latest.key === key || latest.raw === null || generation !== this._generation) return latest;
            localStorage.setItem(key, latest.raw);
            localStorage.removeItem(LEGACY_KEY);
            return { key, raw: latest.raw };
          });
        } catch {
          // A full store can still be read. Another tab may already have
          // migrated it by the time the failed lock/write returns.
          source = readLocalSource(key);
        }
        if (generation !== this._generation) return this.data;
      }
      const { raw } = source;
      this._lastRaw = raw;
      if (raw) {
        const parsed = JSON.parse(raw);
        this.data = { ...defaults(), ...parsed, settings: { ...defaults().settings, ...(parsed.settings || {}) } };
        /* Migration: indie → beginner */
        if (parsed.scores_indie?.length) {
          this.data.scores_beginner = this._mergeScores(this.data.scores_beginner || [], parsed.scores_indie);
          delete this.data.scores_indie;
        }
        if (parsed.pb_indie) {
          this.data.pb_beginner = Math.max(this.data.pb_beginner || 0, parsed.pb_indie || 0);
          delete this.data.pb_indie;
        }
        if (this.data.settings.gameMode === 'indie') {
          this.data.settings.gameMode = 'beginner';
        }
        /* Ensure fields exist for old saves */
        if (this.data.lives == null) this.data.lives = 3;
        if (!this.data.purchases) this.data.purchases = {};
        if (!this.data.scores_ultra) this.data.scores_ultra = [];
        if (this.data.competitionLevel == null) this.data.competitionLevel = 0;
        if (!this.data.competitionStars) this.data.competitionStars = [];
        if (!this.data.settings.playType) this.data.settings.playType = 'blitz';
        /* v11: Ensure unlock fields */
        if (!this.data.activeTheme) this.data.activeTheme = 'default';
        if (!this.data.activeTrail) this.data.activeTrail = 'default';
        if (this.data.lastLoginDate == null) this.data.lastLoginDate = null;
        if (this.data.loginStreak == null) this.data.loginStreak = 0;
        /* v12: daily XP tracking */
        if (this.data.dailyXPDate == null) this.data.dailyXPDate = null;
        if (this.data.dailyXPEarned == null) this.data.dailyXPEarned = 0;
        /* v50: Mode Mastery migration */
        if (!this.data.modeMastery) this.data.modeMastery = {};
        /* v12: recalc level with new thresholds */
        this.data.level = this._calcLevel(this.data.totalXP);
        if (source.key === LEGACY_KEY) this._pendingLegacyRaw = raw;
      }
    } catch { /* ignore corrupt data */ }

    /* Cloud sync */
    if (scope !== 'guest') {
      try {
        const cloud = await this.auth.cloudLoad('saves');
        if (this._scope() !== scope || generation !== this._generation) return this.data;
        if (cloud) {
          const local = this.data;
          this.data = {
            ...defaults(),
            ...local,
            ...cloud,
            settings: { ...defaults().settings, ...(local.settings || {}), ...(cloud.settings || {}) }
          };
          new Set([...Object.keys(defaults()), ...Object.keys(local), ...Object.keys(cloud)]).forEach(k => {
            if (!k.startsWith('pb_')) return;
            this.data[k] = Math.max(local[k] || 0, cloud[k] || 0);
          });
          ['totalXP', 'gamesPlayed', 'competitionLevel'].forEach(k => {
            this.data[k] = Math.max(local[k] || 0, cloud[k] || 0);
          });
          Object.keys(defaults()).filter(k => k.startsWith('scores_')).forEach(k => {
            const cloudScores = k === 'scores_beginner' ? (cloud[k] || cloud.scores_indie) : cloud[k];
            this.data[k] = this._mergeScores(local[k] || [], cloudScores || []);
          });
          this.data.achievements = [...new Set([...(local.achievements || []), ...(cloud.achievements || [])])];
          this.data.dailyChallenges = { ...(local.dailyChallenges || {}), ...(cloud.dailyChallenges || {}) };
          this.data.pb_klassik = Math.max(this.data.pb_klassik, cloud.pb_klassik || 0);
          this.data.pb_beginner = Math.max(this.data.pb_beginner, cloud.pb_beginner || cloud.pb_indie || 0);
          this.data.pb_expert = Math.max(this.data.pb_expert, cloud.pb_expert || 0);
          this.data.pb_ultra = Math.max(this.data.pb_ultra, cloud.pb_ultra || 0);
          this.data.pb_mathe = Math.max(this.data.pb_mathe || 0, cloud.pb_mathe || 0);
          this.data.pb_worte = Math.max(this.data.pb_worte || 0, cloud.pb_worte || 0);
          this.data.pb_memo = Math.max(this.data.pb_memo || 0, cloud.pb_memo || 0);
          this.data.pb_sequenz = Math.max(this.data.pb_sequenz || 0, cloud.pb_sequenz || 0);
          this.data.pb_stroop = Math.max(this.data.pb_stroop || 0, cloud.pb_stroop || 0);
          this.data.pb_fokus = Math.max(this.data.pb_fokus || 0, cloud.pb_fokus || 0);
          this.data.pb_chaos = Math.max(this.data.pb_chaos || 0, cloud.pb_chaos || 0);
          this.data.pb_wissen = Math.max(this.data.pb_wissen || 0, cloud.pb_wissen || 0);
          this.data.pb_hauptstaedte = Math.max(this.data.pb_hauptstaedte || 0, cloud.pb_hauptstaedte || 0);
          this.data.pb_algebra = Math.max(this.data.pb_algebra || 0, cloud.pb_algebra || 0);
          /* Endless PBs */
          ['klassik','beginner','expert','ultra','mathe','worte','memo','sequenz','stroop','fokus','chaos','hauptstaedte','algebra','wissen'].forEach(m => {
            const k = 'pb_endless_' + m;
            this.data[k] = Math.max(this.data[k] || 0, cloud[k] || 0);
          });
          this.data.totalXP = Math.max(this.data.totalXP, cloud.totalXP || 0);
          this.data.level = Math.max(this.data.level, cloud.level || 0);
          this.data.gamesPlayed = Math.max(this.data.gamesPlayed, cloud.gamesPlayed || 0);
          this.data.competitionLevel = Math.max(this.data.competitionLevel, cloud.competitionLevel || 0);
          const localStars = local.competitionStars || [];
          const cloudStars = cloud.competitionStars || [];
          this.data.competitionStars = Array.from(
            { length: Math.max(localStars.length, cloudStars.length) },
            (_, i) => Math.max(localStars[i] || 0, cloudStars[i] || 0)
          );
          this.data.purchases = {};
          for (const id of new Set([...Object.keys(local.purchases || {}), ...Object.keys(cloud.purchases || {})])) {
            this.data.purchases[id] = Boolean(local.purchases?.[id] || cloud.purchases?.[id]);
          }
          if (cloud.ultraUnlockedViaCompetition) this.data.ultraUnlockedViaCompetition = true;
          if (cloud.achievements) {
            this.data.achievements = [...new Set([...this.data.achievements, ...cloud.achievements])];
          }
          if (cloud.dailyChallenges) {
            this.data.dailyChallenges = { ...this.data.dailyChallenges, ...cloud.dailyChallenges };
          }
          ['scores_klassik','scores_beginner','scores_expert','scores_ultra','scores_mathe','scores_worte','scores_memo','scores_sequenz','scores_stroop','scores_fokus','scores_chaos','scores_hauptstaedte','scores_algebra','scores_wissen'].forEach(k => {
            const ck = k === 'scores_beginner' ? (cloud[k] || cloud.scores_indie) : cloud[k];
            if (ck) this.data[k] = this._mergeScores(this.data[k] || [], ck);
          });
        }
      } catch {}
    }
    if (generation !== this._generation) return this.data;
    /* v20: Achievement system migration & achStats init */
    migrateOldAchievements(this.data);
    ensureAchStats(this.data);
    ensureProgression(this.data);
    new ModeMastery(this).migrateRanks();

    this._baseline = JSON.stringify(this.data);
    this._loaded = true;
    return this.data;
  }

  _mergeScores(a, b) {
    const map = new Map();
    [...(a||[]), ...(b||[])].forEach(s => {
      const key = s.date + '_' + s.score;
      if (!map.has(key)) map.set(key, s);
    });
    return [...map.values()].sort((x, y) => y.score - x.score).slice(0, 50);
  }

  _queueWrite(operation, requireActive = false) {
    const generation = this._generation;
    const write = this._writes.then(() => {
      if (this._mustReload) throw new SaveConflict();
      if (!this._loaded || generation !== this._generation || this._scope() !== this._activeScope) {
        if (requireActive) throw new Error('No active save profile');
        return false;
      }
      return operation(generation);
    }).catch(error => {
      if (error instanceof SaveConflict) this._showSyncToast('save_conflict');
      throw error;
    });
    this._writes = write.catch(() => {});
    return write;
  }

  _mergeLatest(raw) {
    if (raw === this._lastRaw) return this.data;
    if (!raw) throw new SaveConflict();
    return mergeLocalSave(JSON.parse(this._baseline), this.data, JSON.parse(raw));
  }

  _currentSource() {
    const source = readLocalSource(this._activeKey);
    // Only the exact legacy snapshot we loaded can be promoted. A replaced
    // or removed source may belong to a different profile.
    if (source.key === LEGACY_KEY && source.raw !== this._pendingLegacyRaw) throw new SaveConflict();
    return source;
  }

  async _commit(generation) {
    const committed = await withLocalSaveLock(() => {
      if (generation !== this._generation || this._scope() !== this._activeScope) return false;
      const source = this._currentSource();
      const next = this._mergeLatest(source.raw);
      const serialized = JSON.stringify(next);
      localStorage.setItem(this._activeKey, serialized);
      if (source.key === LEGACY_KEY && source.raw !== null) localStorage.removeItem(LEGACY_KEY);
      this._pendingLegacyRaw = null;
      this._lastRaw = this._baseline = serialized;
      this.data = next;
      return true;
    });
    if (!committed || generation !== this._generation || this._scope() !== this._activeScope) return false;
    if (this._activeScope !== 'guest') {
      try { await this.auth.cloudSave('saves', JSON.parse(this._lastRaw)); } catch (e) {
        this._showSyncToast();
      }
    }
    return true;
  }

  async save() {
    if (this._batchDepth > 0) return true;
    return this._queueWrite(generation => this._commit(generation));
  }

  /* Completed-round mutations commit together, including goals and receipts. */
  async withBatch(callback) {
    if (this._batchDepth) return callback();
    return this._queueWrite(async generation => {
      // An explicit retry reruns the game's eligibility/best-record logic on
      // current progress. Never replay a failed reward callback automatically.
      if (this._refreshBeforeBatch) {
        const { raw } = this._currentSource();
        if (raw !== this._lastRaw) {
          this.data = this._mergeLatest(raw);
          this._baseline = this._lastRaw = raw;
        }
        this._refreshBeforeBatch = false;
      }
      const snapshot = JSON.parse(JSON.stringify(this.data));
      let staged;
      try {
        this._batchDepth++;
        let result;
        try { result = await callback(); } finally { this._batchDepth--; }
        staged = JSON.stringify(this.data);
        if (!await this._commit(generation)) throw new Error('Save profile changed');
        return result;
      } catch (error) {
        if (generation === this._generation) {
          this._refreshBeforeBatch = true;
          const current = this.data;
          this.data = snapshot;
          // A preference/other ordinary mutation can arrive while awaiting the
          // cross-tab lock. Roll back the failed batch, not that later edit.
          if (staged && staged !== JSON.stringify(current)) {
            try { this.data = mergeLocalSave(JSON.parse(staged), current, snapshot); }
            catch {
              this._mustReload = true;
              error = new SaveConflict();
            }
          }
        }
        throw error;
      }
    }, true);
  }

  _showSyncToast(key = 'sync_failed') {
    if (globalThis.document?.body) showStatusToast(this._t(key));
  }

  _t(key) {
    const de = getLanguage() === 'de';
    const msgs = {
      sync_failed: de ? 'Cloud-Sync fehlgeschlagen – lokal gespeichert' : 'Cloud sync failed – saved locally',
      save_conflict: de ? 'Ein anderer Tab hat gespeichert. Änderung nicht gespeichert. Bitte erneut versuchen oder neu laden.' : 'Another tab saved changes. Your change was not saved. Try again or reload.',
    };
    return msgs[key] || key;
  }

  /* ─── Score ─── */
  async addScore(stats) {
    const progression = ensureProgression(this.data);
    const savedRound = stats.roundId && progression.recentRounds.find(round => round.id === stats.roundId);
    if (savedRound) return { ...savedRound.result, duplicate: true };
    const rewards = getRoundRewards(stats);
    const entry = {
      score: stats.score, streak: stats.streak, accuracy: stats.accuracy,
      avgReaction: stats.avgReaction, mode: stats.mode, playType: stats.playType || 'blitz',
      date: new Date().toISOString(), correct: stats.correct, total: stats.total,
      elapsed: stats.elapsed, isDaily: !!stats.isDaily
    };
    const key = `scores_${stats.mode}`;
    if (!this.data[key]) this.data[key] = [];
    this.data[key].push(entry);
    this.data[key].sort((a, b) => b.score - a.score);
    this.data[key] = this.data[key].slice(0, 50);

    const ruleset = recordRuleset(stats);
    const scopedPBKey = `pb_${stats.mode}_${ruleset}`;
    const previousPB = this.data[scopedPBKey] ?? (stats.isDaily ? 0 : Math.max(0,
      ...this.data[key].filter(score => score !== entry && !score.isDaily && score.playType === ruleset).map(score => score.score || 0)));
    const isNewPB = previousPB > 0 && stats.score > previousPB;
    this.data[scopedPBKey] = Math.max(previousPB, stats.score);
    const allTimePBKey = `pb_${stats.mode}`;
    this.data[allTimePBKey] = Math.max(this.data[allTimePBKey] || 0, stats.score);

    /* Endless PB tracking (by correct count) */
    if (stats.playType === 'endless') {
      const endlessPBKey = `pb_endless_${stats.mode}`;
      if (stats.correct > (this.data[endlessPBKey] || 0)) {
        this.data[endlessPBKey] = stats.correct;
      }
    }

    this.data.gamesPlayed++;

    /* v12: Daily diminishing returns */
    const rawXP = rewards.xp;
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.dailyXPDate !== today) {
      this.data.dailyXPDate = today;
      this.data.dailyXPEarned = 0;
    }
    const effectiveXP = this._applyDailyDiminish(rawXP);
    this.data.dailyXPEarned += rawXP; // track raw for bracket calc
    this.data.totalXP += effectiveXP;
    const oldLevel = this.data.level;
    this.data.level = this._calcLevel(this.data.totalXP);
    const leveledUp = this.data.level > oldLevel;

    /* v25: Per-mode XP & level tracking */
    const modeXPKey = `modeXP_${stats.mode}`;
    const modeLevelKey = `modeLevel_${stats.mode}`;
    this.data[modeXPKey] = (this.data[modeXPKey] || 0) + effectiveXP;
    const oldModeLevel = this.data[modeLevelKey] || 0;
    this.data[modeLevelKey] = this._calcLevel(this.data[modeXPKey]);
    const modeLeveledUp = (this.data[modeLevelKey] || 0) > oldModeLevel;

    for (let level = oldLevel + 1; level <= this.data.level; level++) {
      if (level % 3 === 0) this.data.lives = Math.min((this.data.lives || 0) + CONFIG.LIVES_LEVEL_UP, CONFIG.LIVES_MAX);
    }

    const fireEarned = rewards.fire;
    if (fireEarned > 0) {
      this.data.fire = (this.data.fire || 0) + fireEarned;
    }

    recordRoundProgress(this.data, stats);
    if (stats.isDaily && rewards.qualified) {
      const dayKey = stats.dailyKey || today;
      const existing = this.data.dailyChallenges[dayKey];
      if (!existing || stats.score > existing.score) {
        this.data.dailyChallenges[dayKey] = { ...existing, score: stats.score, mode: stats.mode };
      }
    }
    const result = { isNewPB, leveledUp, newLevel: this.data.level, xpEarned: effectiveXP, fireEarned, modeLeveledUp, modeLevel: this.data[modeLevelKey] || 0, qualified: rewards.qualified };
    if (stats.roundId) {
      progression.recentRounds.push({ id: stats.roundId, result });
      progression.recentRounds = progression.recentRounds.slice(-100);
    }
    await this.save();
    return result;
  }

  /* ── Per-mode level getters ── */
  getModeXP(mode)    { return this.data[`modeXP_${mode}`] || 0; }
  getModeLevel(mode) { return this.data[`modeLevel_${mode}`] || 0; }
  getModeLevelName(mode, lang) {
    const lv = this.getModeLevel(mode);
    const names = lang === 'en' ? CONFIG.LEVEL_NAMES_EN : CONFIG.LEVEL_NAMES_DE;
    return names[Math.min(lv, names.length - 1)];
  }
  getModeLevelProgress(mode) {
    const xp = this.getModeXP(mode);
    const lv = this.getModeLevel(mode);
    const t = CONFIG.LEVEL_THRESHOLDS;
    const current = t[lv] || 0;
    const next = t[lv + 1] || t[t.length - 1];
    if (next <= current) return 1;
    return (xp - current) / (next - current);
  }

  _calcLevel(xp) {
    const t = CONFIG.LEVEL_THRESHOLDS;
    for (let i = t.length - 1; i >= 0; i--) {
      if (xp >= t[i]) return i;
    }
    return 0;
  }

  /* v12: Apply daily diminishing returns to XP */
  _applyDailyDiminish(rawXP) {
    if (rawXP <= 0) return 0;
    const brackets = CONFIG.DAILY_XP_BRACKETS;
    if (!brackets || !brackets.length) return rawXP;
    const earned = this.data.dailyXPEarned || 0;
    let remaining = rawXP;
    let effective = 0;
    let consumed = earned;
    for (const b of brackets) {
      if (remaining <= 0) break;
      if (consumed >= b.limit) continue; // already past this bracket
      const spaceInBracket = b.limit - consumed;
      const take = Math.min(remaining, spaceInBracket);
      effective += Math.round(take * b.rate);
      remaining -= take;
      consumed += take;
    }
    return Math.max(1, effective); // always at least 1 XP
  }

  /* Return today's daily XP info for UI display */
  getDailyXPInfo() {
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.dailyXPDate !== today) return { earned: 0, rate: 1.0 };
    const earned = this.data.dailyXPEarned || 0;
    const brackets = CONFIG.DAILY_XP_BRACKETS || [];
    let currentRate = 1.0;
    for (const b of brackets) {
      if (earned < b.limit) { currentRate = b.rate; break; }
      currentRate = b.rate;
    }
    return { earned, rate: currentRate };
  }

  /* ─── Competition progress ─── */
  getCompetitionLevel() {
    return Math.min(this.data.competitionLevel || 0, CONFIG.COMPETITION_LEVELS - 1);
  }

  async completeCompetitionLevel(level, stars) {
    if (!Number.isInteger(level) || !Number.isInteger(stars) || level < 0 ||
        level >= CONFIG.COMPETITION_LEVELS || level > this.getCompetitionLevel()) return false;
    const safeLevel = Math.max(0, Math.min(CONFIG.COMPETITION_LEVELS - 1, Math.trunc(level)));
    const safeStars = Math.max(0, Math.min(3, Math.trunc(stars)));
    if (safeStars < 1) return false;
    const current = Math.min(this.data.competitionLevel || 0, CONFIG.COMPETITION_LEVELS);
    if (safeLevel <= current) {
      this.data.competitionLevel = Math.max(current, Math.min(safeLevel + 1, CONFIG.COMPETITION_LEVELS));
    }
    if (!this.data.competitionStars) this.data.competitionStars = [];
    const prev = this.data.competitionStars[safeLevel] || 0;
    this.data.competitionStars[safeLevel] = Math.max(prev, safeStars);

    /* Unlock Ultra through competition (all 10 levels) */
    this.data.ultraUnlockedViaCompetition ||= this.data.competitionStars
      .slice(0, CONFIG.COMPETITION_LEVELS)
      .filter(value => value >= 1).length === CONFIG.COMPETITION_LEVELS;
    await this.save();
    return this.data.ultraUnlockedViaCompetition;
  }

  isUltraUnlockedViaCompetition() {
    return !!this.data.ultraUnlockedViaCompetition;
  }

  /* ─── Achievements (v20: template-based system) ─── */
  /**
   * Update achievement stats and check all template achievements.
   * @param {object} stats - game stats from GameEngine._buildStats() (extended)
   * @param {number} sessionGames - app.sessionGames count
   * @returns {string[]} array of newly-unlocked achievement IDs
   */
  checkAchievements(stats, sessionGames) {
    if (!isQualifiedRound(stats)) return [];
    // Update accumulated stats for the achievement system
    updateAchStats(stats, this.data, sessionGames || 0);

    // Run the full template-based check
    const newlyUnlocked = checkAllAchievements(this.data);
    return newlyUnlocked;
  }

  /**
   * Get the localized name of an achievement by its id.
   * @param {string} id
   * @param {string} lang - 'de' or 'en'
   * @returns {string}
   */
  getAchievementName(id, lang) {
    const ach = getAchById(id);
    if (!ach) return id;
    return ach.name[lang || getLanguage()] || ach.name.en || id;
  }

  addAchievement(id) {
    if (!this.data.achievements.includes(id)) {
      this.data.achievements.push(id);
      void this.save();
      return true;
    }
    return false;
  }

  /* ─── Settings ─── */
  getSetting(key) { return this.data.settings[key]; }
  async setSetting(key, val) { this.data.settings[key] = val; await this.save(); }

  // Menu navigation can continue with an in-session choice after a failed
  // write. Settings with an explicit retry still use the rejecting setSetting.
  async rememberSetting(key, val) {
    try { await this.setSetting(key, val); }
    catch (error) {
      if (!(error instanceof SaveConflict) && globalThis.document?.body) showStatusToast(t('settings_save_error'));
    }
  }

  /* ─── Mode instruction view tracking ─── */
  getInstructionViews(mode) { return (this.data.instructionViews || {})[mode] || 0; }
  async incrementInstructionViews(mode) {
    if (!this.data.instructionViews) this.data.instructionViews = {};
    this.data.instructionViews[mode] = (this.data.instructionViews[mode] || 0) + 1;
    await this.save();
  }

  /* ─── Getters ─── */
  getPB(mode, ruleset) {
    return this.data[ruleset ? `pb_${mode}_${ruleset}` : `pb_${mode}`] || 0;
  }
  getEndlessPB(mode) { return this.data[`pb_endless_${mode}`] || 0; }
  getScores(mode)    { return this.data[`scores_${mode}`] || []; }
  getLevel()         { return this.data.level; }
  getTotalXP()       { return this.data.totalXP; }
  getGamesPlayed()   { return this.data.gamesPlayed; }
  getAchievements()  { return this.data.achievements; }

  getLevelName() {
    const lang = getLanguage();
    const names = lang === 'de' ? CONFIG.LEVEL_NAMES_DE : CONFIG.LEVEL_NAMES_EN;
    return names[this.data.level] || names[0];
  }

  getXPProgress() {
    const t = CONFIG.LEVEL_THRESHOLDS;
    const lvl = this.data.level;
    const current = this.data.totalXP - t[lvl];
    const needed = (t[lvl + 1] || t[lvl] * 2) - t[lvl];
    return { current, needed, pct: Math.min(1, current / needed) };
  }

  _dailyRecord(day = challengeDay()) {
    const legacy = day.split('-').map(Number).join('-');
    return this.data.dailyChallenges[day] || this.data.dailyChallenges[legacy];
  }
  hasDailyToday() { return Boolean(this._dailyRecord()); }
  getDailyScore() { return this._dailyRecord()?.score || 0; }

  /* v23: Claim daily challenge rewards (escalating with streak) */
  async claimDailyReward(stats) {
    if (!stats?.isDaily || !isQualifiedRound(stats)) return null;
    const day = stats.dailyKey || challengeDay();
    const record = this._dailyRecord(day);
    if (!record || record.rewardClaimed || this.data._lastDailyRewardDate === day) return null;
    record.rewardClaimed = true;
    if (!this.data._lastDailyRewardDate || day > this.data._lastDailyRewardDate) this.data._lastDailyRewardDate = day;
    this.data.fire = (this.data.fire || 0) + DAILY_REWARD.fire;
    const reward = await this.grantXP(DAILY_REWARD.xp);
    return { ...DAILY_REWARD, ...reward };
  }

  /* ─── Mode unlock check (v6: competition-gate for Ultra) ─── */
  isModeUnlocked(mode) {
    return isModeUnlockedByData(this.data, mode);
  }

  isCompetitionUnlocked() {
    return this.data.level >= CONFIG.UNLOCK_COMPETITION && this.isModeUnlocked('expert');
  }

  /* ─── Lives / IAP (v5) ─── */
  getLives()       { return this.data.lives || 0; }
  async useLive()  { if (this.data.lives > 0) { this.data.lives--; await this.save(); return true; } return false; }
  async addLives(n) { this.data.lives = Math.min((this.data.lives || 0) + n, CONFIG.LIVES_MAX); await this.save(); }
  async grantXP(n) {
    const xp = Math.max(0, Math.round(n || 0));
    if (!xp) return { leveledUp: false, livesAwarded: 0 };

    this.data.totalXP += xp;
    const oldLevel = this.data.level;
    this.data.level = this._calcLevel(this.data.totalXP);

    let livesAwarded = 0;
    if (this.data.level > oldLevel) {
      for (let lvl = oldLevel + 1; lvl <= this.data.level; lvl++) {
        if (lvl % 3 === 0) livesAwarded += CONFIG.LIVES_LEVEL_UP;
      }
      if (livesAwarded > 0) {
        this.data.lives = Math.min((this.data.lives || 0) + livesAwarded, CONFIG.LIVES_MAX);
      }
    }

    await this.save();
    return { leveledUp: this.data.level > oldLevel, livesAwarded };
  }
  hasPurchase(id)  { return !!this.data.purchases[id]; }
  async setPurchase(id) { this.data.purchases[id] = true; await this.save(); }

  /* ─── Daily Login Streak (v23: intelligent streak with freezes) ─── */
  getStreakFreezes() { return this.data.streakFreezes || 0; }
  getLoginStreak() { return this.data.loginStreak || 0; }

  /** Get streak tier for visual display (flame size) */
  getStreakTier() {
    const s = this.data.loginStreak || 0;
    if (s >= 30) return 'inferno';
    if (s >= 14) return 'blaze';
    if (s >= 7)  return 'flame';
    if (s >= 3)  return 'spark';
    return 'none';
  }

  async useStreakFreeze() {
    if ((this.data.streakFreezes || 0) > 0) {
      this.data.streakFreezes--;
      this.data.streakFreezesUsed = (this.data.streakFreezesUsed || 0) + 1;
      await this.save();
      return true;
    }
    return false;
  }

  /* ─── Avatar (v7) ─── */
  getAvatar() {
    const a = { ...(this.data.avatar || { icon: 'circle', colorIndex: 0 }) };
    // Include photo from separate key (too large for avatar object in some saves)
    if (this.data.avatarPhoto) a.photo = this.data.avatarPhoto;
    return a;
  }
  async setAvatar(icon, colorIndex) {
    this.data.avatar = { icon, colorIndex };
    await this.save();
  }
  async setAvatarPhoto(base64) {
    this.data.avatarPhoto = base64;
    await this.save();
  }
  async removeAvatarPhoto() {
    delete this.data.avatarPhoto;
    if (this.data.avatar) delete this.data.avatar.photo;
    await this.save();
  }

  /* ─── Daily Login / Lives Earning (v11) ─── */
  async claimDailyLogin() {
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.lastLoginDate === today) return null; // already claimed

    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const isConsecutive = this.data.lastLoginDate === yesterday;
    const oldStreak = this.data.loginStreak || 0;
    const newStreak = isConsecutive ? oldStreak + 1 : 1;

    this.data.lastLoginDate = today;
    this.data.loginStreak = newStreak;

    let livesAwarded = CONFIG.LIVES_DAILY_LOGIN;
    let streakBonus = 0;
    if (newStreak >= 7 && newStreak % 7 === 0) {
      streakBonus = 2;
    } else if (newStreak >= 3 && newStreak % 3 === 0) {
      streakBonus = 1;
    }
    livesAwarded += streakBonus;

    this.data.lives = Math.min((this.data.lives || 0) + livesAwarded, CONFIG.LIVES_MAX);

    /* A small daily allowance, bounded independently of a long login streak. */
    const fireLogin = Math.min(5, newStreak);
    this.data.fire = (this.data.fire || 0) + fireLogin;

    await this.save();
    return { livesAwarded, streak: newStreak, streakBonus };
  }

  getDailyLoginStreak() {
    return this.data.loginStreak || 0;
  }

  async awardLevelUpLife() {
    this.data.lives = Math.min((this.data.lives || 0) + CONFIG.LIVES_LEVEL_UP, CONFIG.LIVES_MAX);
    await this.save();
  }

  /* ─── Fire Currency (v23) ─── */
  getFireBalance() { return this.data.fire || 0; }
  async addFire(n) {
    this.data.fire = (this.data.fire || 0) + Math.max(0, Math.floor(n));
    await this.save();
  }
  async spendFire(n) {
    const cost = Math.max(0, Math.floor(n));
    if ((this.data.fire || 0) < cost) return false;
    this.data.fire -= cost;
    await this.save();
    return true;
  }

  /* ─── Themes / Trails (v11) ─── */
  getActiveTheme() { return this.data.activeTheme || 'default'; }
  getActiveTrail()  { return this.data.activeTrail || 'default'; }

  async setActiveTheme(id) {
    const theme = CONFIG.THEMES.find(t => t.id === id);
    if (!theme || this.data.level < theme.unlockLevel) return false;
    this.data.activeTheme = id;
    await this.save();
    return true;
  }

  async setActiveTrail(id) {
    const trail = CONFIG.TRAILS.find(t => t.id === id);
    if (!trail || this.data.level < trail.unlockLevel) return false;
    this.data.activeTrail = id;
    await this.save();
    return true;
  }

  getUnlockedThemes() {
    return CONFIG.THEMES.filter(t => this.data.level >= t.unlockLevel).map(t => t.id);
  }

  getUnlockedTrails() {
    return CONFIG.TRAILS.filter(t => this.data.level >= t.unlockLevel).map(t => t.id);
  }
}
