import { PRISM_LEVELS } from '../game/prism/levels.js';
import { PrismSimulation } from '../game/prism/PrismSimulation.js';

/** Independent campaign namespace. Never reinterpret or erase arcade records. */
export function prismProgress(data) {
  const source = data.prism?.version === 1 ? data.prism : {};
  const levels = {};
  for (const level of PRISM_LEVELS) {
    const item = source.levels?.[level.id];
    if (Number.isInteger(item?.stars) && item.stars >= 1 && item.stars <= 3 && Number.isInteger(item.bestShots) && item.bestShots >= 1 && item.bestShots <= level.shots) {
      levels[level.id] = { stars: item.stars, bestShots: item.bestShots };
    }
  }
  const blooms = [...new Set(Array.isArray(source.blooms) ? source.blooms : [])]
    .filter(id => typeof id === 'string' && levels[id]?.stars === 3);
  let unlocked = 0;
  while (unlocked < PRISM_LEVELS.length - 1 && levels[PRISM_LEVELS[unlocked].id]) unlocked++;
  return { version: 1, levels, blooms, unlocked, stars: Object.values(levels).reduce((sum, item) => sum + item.stars, 0),
    completed: Object.keys(levels).length };
}

export async function savePrismWin(save, simulation) {
  if (simulation.phase !== 'won' || !PRISM_LEVELS.includes(simulation.level)) return false;
  const index = PRISM_LEVELS.indexOf(simulation.level);
  if (index > prismProgress(save.data).unlocked) return false;
  await save.withBatch(() => {
    const progress = prismProgress(save.data);
    const previous = progress.levels[simulation.level.id];
    progress.levels[simulation.level.id] = {
      stars: Math.max(previous?.stars || 0, simulation.stars),
      bestShots: Math.min(previous?.bestShots || Infinity, simulation.shots),
    };
    const {levels, blooms} = progress;
    if (simulation.earnedBloom && !blooms.includes(simulation.level.id)) blooms.push(simulation.level.id);
    save.data.prism = { version: 1, levels, blooms };
  });
  return true;
}

const profile = auth => encodeURIComponent(!auth?.isGuest && auth?.user?.id ? auth.user.id : 'guest');
const selectionKey = auth => `scs_prism_route:${profile(auth)}`;
const levelIndex = new Map(PRISM_LEVELS.map((level, index) => [level.id, index]));
const routeLimit = JSON.stringify([...levelIndex.keys()]).length;

function readSelections(auth) {
  try {
    const raw = localStorage.getItem(selectionKey(auth));
    if (!raw || raw.length > routeLimit) return [];
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids) || ids.length > PRISM_LEVELS.length) return [];
    return [...new Set(ids.filter(id => levelIndex.has(id)))];
  } catch { return []; }
}

// Only entering a campaign puzzle reorders this list. In particular a late
// pause, checkpoint, result, or pagehide in another tab cannot become "last".
export function selectPrismAttempt(auth, level) {
  const ids = readSelections(auth);
  if (ids[0] === level.id) return;
  try {
    localStorage.setItem(selectionKey(auth), JSON.stringify([level.id, ...ids.filter(id => id !== level.id)]));
  } catch { /* The puzzle and its normal per-level checkpoint remain usable. */ }
}

export function prismResumeIndex(save, { unlocked } = prismProgress(save.data)) {
  const selected = new Set(readSelections(save.auth).map(id => levelIndex.get(id)));
  // Older saves can have a valid per-puzzle checkpoint without route history.
  // Prefer explicitly selected puzzles; then look back from the open frontier.
  for (let index = unlocked; index >= 0; index--) selected.add(index);
  for (const index of selected) {
    if (index > unlocked) continue;
    const level = PRISM_LEVELS[index];
    if (PrismSimulation.restore(level, openPrismAttempt(save.auth, level).record)) return index;
  }
  return null;
}

// Separate local slot per profile and puzzle: a shared link, another level
// or a failed checkpoint can never replace an earned campaign record.
export function openPrismAttempt(auth, level) {
  const key = `scs_prism_turn:${profile(auth)}:${level.id}`;
  let previous, record = null;
  try {
    previous = localStorage.getItem(key);
    if (previous && previous.length <= 2048) record = JSON.parse(previous);
  } catch { /* Missing access or invalid JSON: start with a playable board. */ }
  return {
    record,
    write(checkpoint) {
      try {
        const next = checkpoint ? JSON.stringify(checkpoint) : null;
        // Avoid replacing a newer turn observed since this puzzle was opened.
        if (localStorage.getItem(key) !== (previous ?? null)) return false;
        if (previous === next) return true;
        if (next === null) localStorage.removeItem(key);
        else localStorage.setItem(key, next);
        previous = next;
        return true;
      } catch { return false; }
    },
  };
}
