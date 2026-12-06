import {
  startKlassikGhostRacer, endKlassikGame,
  startFormenGame, endFormenGame,
  startExpertGame, endExpertGame,
  startUltraGame, endUltraGame,
  startMatheGame, endMatheGame,
  startAlgebraGame, endAlgebraGame,
  startWorteGame, endWorteGame,
  startHauptstaedteGame, endHauptstaedteGame,
  startWissenGame, endWissenGame,
  startMemoGame, endMemoGame,
  startSequenzGame, endSequenzGame,
  startStroopGame, endStroopGame,
  startFokusGame, endFokusGame,
  startChaosGame, endChaosGame,
} from '../../game/ModeMastery.js';

const MODE_MASTERY = {
  klassik: { start: startKlassikGhostRacer, end: endKlassikGame },
  beginner: { start: startFormenGame, end: endFormenGame },
  expert: { start: startExpertGame, end: endExpertGame },
  ultra: { start: startUltraGame, end: endUltraGame },
  mathe: { start: startMatheGame, end: endMatheGame },
  algebra: { start: startAlgebraGame, end: endAlgebraGame },
  worte: { start: startWorteGame, end: endWorteGame },
  hauptstaedte: { start: startHauptstaedteGame, end: endHauptstaedteGame },
  wissen: { start: startWissenGame, end: endWissenGame },
  memo: { start: startMemoGame, end: endMemoGame },
  sequenz: { start: startSequenzGame, end: endSequenzGame },
  stroop: { start: startStroopGame, end: endStroopGame },
  fokus: { start: startFokusGame, end: endFokusGame },
  chaos: { start: startChaosGame, end: endChaosGame },
};

export function startModeMastery(mode, mastery) {
  const handler = MODE_MASTERY[mode];
  if (handler && mastery) handler.start(mastery);
}

export function finishModeMastery(mode, mastery, stats, previousPB) {
  const handler = MODE_MASTERY[mode];
  if (!handler || !mastery) return;
  handler.end(mastery, stats, stats.score > previousPB);
}
