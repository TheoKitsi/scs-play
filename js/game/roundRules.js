import { CONFIG } from '../config.js';

export const BRAIN_MODES = ['mathe', 'worte', 'hauptstaedte', 'algebra', 'wissen'];
export const REFLEX_MODES = ['stroop', 'fokus', 'chaos'];

export function isQuickBlitz(mode, playType) {
  return playType === 'blitz' && ['klassik', 'beginner', 'mix'].includes(mode);
}

export function challengeDay() {
  return new Date().toISOString().slice(0, 10);
}

export function recordRuleset(round) {
  return round.isDaily ? `daily_${round.dailyKey || challengeDay()}` : (round.playType || 'blitz');
}

function usesLongerClock(mode) {
  return BRAIN_MODES.includes(mode) || REFLEX_MODES.includes(mode);
}

export function roundDuration(mode, playType, level = 0) {
  if (mode === 'mix') return CONFIG.DURATION_BLITZ;
  const longer = usesLongerClock(mode);
  if (playType === 'endless') return CONFIG.DURATION_ENDLESS;
  if (playType === 'competition') {
    const table = longer ? CONFIG.DURATION_COMPETITION_BRAIN : CONFIG.DURATION_COMPETITION;
    return table[level] || 30;
  }
  if (playType === 'classic') return longer ? CONFIG.DURATION_CLASSIC_BRAIN : CONFIG.DURATION_CLASSIC;
  if (mode === 'wissen' && CONFIG.WISSEN_GLOBAL_TIMER) return CONFIG.WISSEN_GAME_DURATION;
  return longer ? CONFIG.DURATION_BLITZ_BRAIN : CONFIG.DURATION_BLITZ;
}

export function competitionTarget(mode, level) {
  const base = CONFIG.COMPETITION_SCORE_TARGETS[level] || 2000;
  const scale = usesLongerClock(mode) ? 0.7 : ['memo', 'sequenz'].includes(mode) ? 0.8 : 1;
  return Math.round(base * scale);
}
