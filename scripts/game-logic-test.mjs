import assert from 'node:assert/strict';

globalThis.location = { hostname: 'localhost' };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'de-DE', locks: { request: (_, commit) => commit() } }, configurable: true });
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
  clear: () => storage.clear()
};
globalThis.document = { documentElement: {}, addEventListener() {} };

const { GameEngine } = await import('../js/game/GameEngine.js');
const { SaveService } = await import('../js/save.js');
const { CONFIG } = await import('../js/config.js');
const { SwipeHandler } = await import('../js/input.js');
const { getCornerRenderKey, getGameplayCornerLabel, getGameplayStimulusLabel, getMemoCornerLabel, isCurrentSequenzGesture } = await import('../js/screens/GameScreen.js');
const { setLanguage } = await import('../js/i18n.js');
const { default: app } = await import('../js/appState.js');
const {
  ModeMastery,
  endMemoGame,
  endUltraGame,
  endStroopGame,
  getMemoGhostDelta,
  getMemoInsights,
  getSequenzInsights,
  getStroopInsights,
  startMemoGame,
  startStroopGame,
  startKlassikGhostRacer,
  startUltraGame,
  trackKlassikAnswer,
  trackMemoAnswer,
  trackSequenzResult,
  trackStroopAnswer,
  trackUltraAnswer
} = await import('../js/game/ModeMastery.js');

const mastery = new ModeMastery({ data: {} });
trackSequenzResult(mastery, {
  correct: true,
  sequenzComplete: true,
  seqLen: 3,
  sequenzRound: 0
}, { _seqPattern: ['ul', 'ur', 'dr'] });
assert.deepEqual(
  mastery.get('sequenz', 'bestPattern'),
  ['ul', 'ur', 'dr'],
  'Sequenz best pattern must use the engine sequence state'
);

assert.equal(
  getMemoCornerLabel('ul', { shape: 'circle' }, true),
  'Verdeckte Ecke, Oben links',
  'Covered Memo corners must not expose their symbol through accessible names'
);
assert.equal(
  getMemoCornerLabel('ul', { shape: 'circle' }),
  'Oben links: Kreis',
  'Visible Memo corners must provide a localized direction and symbol'
);
assert.equal(
  getGameplayCornerLabel('ur', { type: 'stroop', display: 'BLAU', value: '#3B82F6' }),
  'Oben rechts: BLAU',
  'Stroop targets must expose their decisive ink color'
);
assert.equal(
  getGameplayCornerLabel('dl', { type: 'chaos', color: '#10B981', shape: 'triangle', size: 'small' }),
  'Unten links: GRÜN, Dreieck, klein',
  'Chaos targets must expose every potentially active matching property'
);

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  for (const colorblind of [false, true]) {
    app.colorblind = colorblind;
    const labels = CONFIG.COLORS.normal.map((color, i) => {
      const data = { shape: 'square', color, colorblind: CONFIG.COLORS.colorblind[i] };
      const label = getGameplayCornerLabel('ul', data, 'klassik');
      const stimulus = getGameplayStimulusLabel({ ...data, direction: 'ul' }, 'klassik', colorblind);
      assert.doesNotMatch(label, /square|Quadrat|#[0-9a-f]{6}/i, 'Color targets describe their displayed color, not identical squares or hex');
      assert.ok(stimulus.startsWith(lang === 'de' ? 'Farbe: ' : 'Color: '));
      assert.doesNotMatch(stimulus, /links|Upper|ul/, 'The stimulus must never announce the correct direction');
      return label;
    });
    assert.equal(new Set(labels).size, 12, 'All normal/accessible palette colors have unique localized labels');
  }
  CONFIG.SHAPES_ULTRA.forEach(shape => {
    const label = getGameplayStimulusLabel({ shape }, 'expert');
    assert.doesNotMatch(label, /memo_symbol_/);
    assert.ok(getGameplayCornerLabel('ur', { shape }, 'expert').endsWith(`: ${label}`));
  });
  assert.equal(getGameplayStimulusLabel({ type: 'fokus', display: '↑', flankers: Array(8).fill('←') }, 'fokus'),
    lang === 'de' ? 'Mitte: Oben' : 'Center: Up', 'The spoken cue identifies the framed arrow at the highest difficulty');
}
setLanguage('de');
app.colorblind = false;

const sequenceGestureState = { _seqPhase: 'go', _seqRound: 2 };
assert.equal(isCurrentSequenzGesture({ phase: 'watch', round: 2 }, sequenceGestureState), false,
  'Gestures started while watching must not cross into the input phase');
assert.equal(isCurrentSequenzGesture({ phase: 'go', round: 1 }, sequenceGestureState), false,
  'Gestures from a previous round must not count');
assert.equal(isCurrentSequenzGesture({ phase: 'go', round: 2 }, sequenceGestureState), true,
  'Current input-phase gestures must remain valid');

const memoMastery = new ModeMastery({ data: {} });
startMemoGame(memoMastery);
trackMemoAnswer(memoMastery, { correct: true, reaction: 500 }, { elapsed: 2, score: 100 });
trackMemoAnswer(memoMastery, { correct: true, reaction: 450 }, { elapsed: 4, score: 250 });
endMemoGame(memoMastery, { correct: 2 }, true);
startMemoGame(memoMastery);
assert.equal(getMemoGhostDelta(memoMastery, 130, 3), 30,
  'Memo ghost pace must compare actual score at elapsed seconds');
memoMastery.set('memo', '_reveals', 100);
const memoPreviewInsight = getMemoInsights(memoMastery, {}).find(insight => insight.type === 'preview-milestone');
assert.equal(memoPreviewInsight.data.currentMs, CONFIG.MEMO_PREVIEW_MIN_MS,
  'Memo insights must use the same preview floor as gameplay');

const sequenzInsightsMastery = new ModeMastery({ data: { modeMastery: { sequenz: { bestSeqLength: 8 } } } });
const sequenceRecordInsight = getSequenzInsights(sequenzInsightsMastery, {})
  .find(insight => insight.type === 'seq-record');
assert.equal(sequenceRecordInsight.data.target, CONFIG.SEQUENZ_MAX_LENGTH,
  'Sequenz mastery target must match the gameplay cap');

assert.equal(CONFIG.SEQUENZ_START_LENGTH, 3, 'Sequenz must start with three inputs');
assert.equal(CONFIG.SEQUENZ_MAX_LENGTH, 20, 'Sequenz must retain its maximum length');
for (const [round, expectedLength] of [[0, 3], [100, 20]]) {
  const sequenzLength = new GameEngine();
  sequenzLength.running = true;
  sequenzLength.mode = 'sequenz';
  sequenzLength._seqRound = round;
  sequenzLength.rng = () => 0;
  let announcedLength = 0;
  sequenzLength.onSequenzRoundStart = (_round, length) => { announcedLength = length; };
  sequenzLength._startSequenzRound();
  assert.equal(sequenzLength._seqPattern.length, expectedLength);
  assert.equal(announcedLength, expectedLength, 'Displayed Sequenz length must match the generated pattern');
  sequenzLength.stop();
}

const klassikMastery = new ModeMastery({ data: {} });
startKlassikGhostRacer(klassikMastery);
const klassikEngine = { cornerMap: { ul: { colorIndex: 2 } }, elapsed: 1, score: 100 };
trackKlassikAnswer(klassikMastery, { correct: true, reaction: 150, direction: 'ul' }, klassikEngine);
trackKlassikAnswer(klassikMastery, { correct: true, reaction: 250, direction: 'ul' }, klassikEngine);
trackKlassikAnswer(klassikMastery, { correct: false, reaction: 100, direction: 'dr' }, klassikEngine);
assert.equal(klassikMastery.get('klassik', 'zone200'), 1, 'Klassik speed zones must ignore wrong answers');
assert.equal(klassikMastery.get('klassik', 'currentFlawless'), 0, 'Klassik misses must reset the flawless streak');
assert.equal(klassikMastery.get('klassik', 'bestFlawless'), 2, 'Klassik must preserve the best flawless streak');
assert.equal(klassikMastery.get('klassik', '_colorCombo'), 0, 'Klassik misses must reset the color streak');
assert.equal(klassikMastery.get('klassik', 'bestColorCombo'), 2, 'Klassik must preserve the best color streak');

startStroopGame(mastery);
trackStroopAnswer(mastery, {
  correct: false,
  reaction: 0,
  item: { isCongruent: true }
}, { _stroopChallengeUntil: 0 });
trackStroopAnswer(mastery, {
  correct: false,
  reaction: 0,
  item: { isCongruent: false }
}, { _stroopChallengeUntil: 0 });
endStroopGame(mastery, { correct: 0 }, false);
assert.equal(mastery.get('stroop', 'lastCongRt'), 0, 'Stroop congruent RT must be zero without correct answers');
assert.equal(mastery.get('stroop', 'lastIncongRt'), 0, 'Stroop incongruent RT must be zero without correct answers');
assert.equal(mastery.get('stroop', 'lastInterference'), -1, 'Stroop interference requires correct samples in both groups');
assert.equal(mastery.get('stroop', 'bestInterference', null), null, 'Unqualified Stroop rounds must not create a best value');
assert.equal(mastery.getMasteryScore('stroop'), 0, 'Stroop mastery requires correct samples in both groups');
assert.equal(getStroopInsights(mastery, {}).some(insight => insight.type === 'interference'), false);

startStroopGame(mastery);
for (let i = 0; i < 3; i++) {
  trackStroopAnswer(mastery, { correct: true, reaction: 400, item: { isCongruent: true } }, { _stroopChallengeUntil: 0 });
  trackStroopAnswer(mastery, { correct: true, reaction: 500, item: { isCongruent: false } }, { _stroopChallengeUntil: 0 });
}
endStroopGame(mastery, { correct: 6 }, false);
assert.equal(mastery.get('stroop', 'bestInterference'), 0, 'Qualified Stroop rounds may set a best value');
assert.ok(mastery.getMasteryScore('stroop') > 0, 'Qualified samples may contribute to Stroop mastery');

mastery.set('stroop', '_inChallenge', true);
trackStroopAnswer(mastery, {
  correct: false,
  reaction: 0,
  item: { isCongruent: true }
}, { _stroopChallengeUntil: performance.now() - 1 });
assert.equal(mastery.get('stroop', '_inChallenge'), false, 'Expired Stroop challenges must reset their tracking state');

const ultraMastery = new ModeMastery({ data: {} });
startUltraGame(ultraMastery);
trackUltraAnswer(ultraMastery, {
  correct: false,
  direction: 'left',
  expected: 'ene',
  reaction: 500
}, { elapsed: 12, score: 0 });
assert.equal(ultraMastery.mapGet('ultra', 'dirWrong', 'ene'), 1, 'Ultra misses must count against the expected direction');
assert.equal(ultraMastery.mapGet('ultra', 'dirWrong', 'left'), 0);
endUltraGame(ultraMastery, { correct: 0, elapsed: 42 }, false);
assert.equal(ultraMastery.get('ultra', 'bestSurvivorTime'), 42000, 'Ultra survival time must be stored in milliseconds');

const wissenEndless = new GameEngine();
wissenEndless.start('wissen', 'endless', { lang: 'de' });
assert.equal(wissenEndless.timer, 0, 'Wissen endless must not start a countdown');
wissenEndless.stop();

const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;
let elapsedCallback = null;
globalThis.setInterval = callback => { elapsedCallback = callback; return 1; };
globalThis.clearInterval = () => {};
try {
  const timedTicks = new GameEngine();
  timedTicks._timerWallStart = Date.now();
  let ticks = 0;
  timedTicks.onTick = () => { ticks++; };
  timedTicks._startElapsedTimer();
  elapsedCallback();
  assert.equal(timedTicks.elapsed, 1, 'Timed games must continue tracking elapsed time');
  assert.equal(ticks, 0, 'Elapsed tracking must not duplicate countdown onTick events');

  timedTicks._timerWallStart = null;
  elapsedCallback();
  assert.equal(ticks, 1, 'Untimed games must continue emitting elapsed onTick events');
} finally {
  globalThis.setInterval = originalSetInterval;
  globalThis.clearInterval = originalClearInterval;
}

const dailyA = GameEngine.dailyConfig();
const dailyB = GameEngine.dailyConfig();
assert.deepEqual(dailyA, dailyB, 'Daily configuration must be deterministic');
assert.notEqual(dailyA.mode, 'sequenz', 'Daily must use a comparable timed mode');
assert.equal(dailyA.playType, 'blitz');

const ranked = new GameEngine();
ranked.mode = 'beginner';
ranked.playType = 'competition';
ranked.ranked = true;
ranked.running = true;
ranked.rng = () => 0;
ranked._assignCorners();
ranked._scheduleSpawn = () => {};
ranked._spawn();
assert.equal(ranked.currentShape.bonus, null, 'Ranked runs must not roll score bonuses');
ranked.stop();

const stableBeginner = new GameEngine();
stableBeginner.running = true;
stableBeginner.mode = 'beginner';
stableBeginner.practice = true;
let beginnerRoll = 0;
stableBeginner.rng = () => ((beginnerRoll++ * 0.37) % 1);
stableBeginner._assignCorners();
const initialBeginnerMapping = Object.fromEntries(
  Object.entries(stableBeginner.cornerMap).map(([direction, corner]) => [direction, corner.shape])
);
let hiddenCornerUpdates = 0;
stableBeginner.onCornersUpdate = () => { hiddenCornerUpdates++; };
stableBeginner._scheduleSpawn = () => {};
stableBeginner._spawn();
stableBeginner._spawn();
assert.deepEqual(
  Object.fromEntries(Object.entries(stableBeginner.cornerMap).map(([direction, corner]) => [direction, corner.shape])),
  initialBeginnerMapping,
  'Beginner corner-to-shape mapping must remain stable between spawns'
);
assert.equal(hiddenCornerUpdates, 0, 'Beginner spawns must not hide a corner remap');

const beginnerShuffle = new GameEngine();
beginnerShuffle.start('beginner', 'blitz');
assert.equal(beginnerShuffle._nextShuffleAt, CONFIG.CORNER_SHUFFLE_FIRST, 'Beginner must use the announced corner shuffle schedule');
beginnerShuffle.stop();

for (const mode of ['klassik', 'beginner', 'mix']) {
  const game = new GameEngine();
  let delay;
  game._scheduleSpawn = ms => { delay = ms; };
  game.start(mode, 'blitz');
  game.pause();
  game.resume();
  assert.equal(delay, 0, `${mode}: the first playable task is scheduled immediately`);
  assert.equal(game._elapsedInterval, null);
  game.onSpawn = first => {
    assert.equal(first.stimulusId, 1);
    assert.equal(game._timerWallStart, null, 'The clock waits for first-task rendering');
    assert.equal(game.timer, CONFIG.DURATION_BLITZ);
  };
  game.presentFirstTask();
  const firstItem = game.currentShape;
  game.presentFirstTask();
  assert.equal(game.currentShape, firstItem, 'Repeated presentation keeps the same answerable task');
  assert.ok(game._timerWallStart > 0);
  assert.ok(game._elapsedInterval);
  game.stop();
}

const directPractice = new GameEngine();
directPractice.start('beginner', 'blitz', { practice: true });
directPractice.presentFirstTask();
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(directPractice.currentShape.stimulusId, 1, 'The scheduled first spawn cannot replace the directly presented practice task');
assert.equal(directPractice._timerWallStart, null);
directPractice.stop();

const mix = new GameEngine();
mix._scheduleSpawn = () => {};
mix.start('mix', 'competition');
assert.equal(mix.playType, 'blitz');
assert.equal(mix.ranked, false);
assert.equal(mix._nextShuffleAt, Infinity);
const mixTargets = structuredClone(mix.cornerMap);
assert.equal(Object.keys(mixTargets).length, 4);
for (const attribute of ['shape', 'color', 'colorblind']) {
  assert.equal(new Set(Object.values(mixTargets).map(target => target[attribute])).size, 4);
}
for (let i = 0; i < CONFIG.MIX_RULE_BLOCK * 4; i++) {
  mix._spawn();
  const item = mix.currentShape;
  const rule = Math.floor(i / CONFIG.MIX_RULE_BLOCK) % 2 ? 'shape' : 'color';
  assert.equal(item.mixRule, rule);
  assert.equal(mix.mixRule, rule);
  const match = by => Object.keys(mix.cornerMap).find(dir => mix.cornerMap[dir][by] === item[by]);
  assert.equal(match(rule), item.direction);
  assert.equal(match('colorblind'), match('color'));
  assert.notEqual(match('color'), match('shape'));
  const correct = i % 4 !== 1;
  const choice = correct ? item.direction : match(rule === 'shape' ? 'color' : 'shape');
  const timestamp = mix.lastSpawnTime + 250;
  assert.equal(mix.handleSwipe(choice, timestamp, item.stimulusId).correct, correct);
  assert.equal(mix.handleSwipe(choice, timestamp, item.stimulusId), null);
  assert.equal(mix.total, i + 1);
}
assert.deepEqual(mix.cornerMap, mixTargets);
const mixStats = mix._buildStats();
mix.stop();

const competitionStage = new GameEngine();
competitionStage.running = true;
competitionStage.mode = 'klassik';
competitionStage.playType = 'competition';
competitionStage.ranked = true;
competitionStage.competitionLevel = 0;
competitionStage.competitionTarget = 100;
competitionStage.currentShape = { direction: 'ul', stimulusId: 1 };
competitionStage.lastSpawnTime = performance.now() - 200;
competitionStage._scheduleSpawn = () => {};
let competitionCompletions = 0;
competitionStage.onCompetitionComplete = () => { competitionCompletions++; };
competitionStage.handleSwipe('ul', performance.now(), 1);
assert.equal(competitionStage.running, true, 'Competition must continue after reaching the one-star target');
assert.equal(competitionStage._competitionWon, true);
competitionStage.currentShape = { direction: 'ul', stimulusId: 2 };
competitionStage.lastSpawnTime = performance.now() - 200;
competitionStage.handleSwipe('ul', performance.now(), 2);
assert.equal(competitionCompletions, 1, 'Competition completion feedback must only fire once');
competitionStage.stop();

for (const [score, expectedStars] of [[99, 0], [100, 1], [150, 2], [200, 3]]) {
  const starStage = new GameEngine();
  starStage.playType = 'competition';
  starStage.competitionTarget = 100;
  starStage.score = score;
  assert.equal(starStage._buildStats().competitionStars, expectedStars, `Score ${score} must award ${expectedStars} stars`);
}

const earlyStage = new GameEngine();
earlyStage.start('mathe', 'competition', { competitionLevel: 0 });
const earlyInterval = earlyStage.spawnInterval;
earlyStage.stop();
const lateStage = new GameEngine();
lateStage.start('mathe', 'competition', { competitionLevel: 9 });
assert.ok(lateStage.spawnInterval < earlyInterval, 'Later stages must start faster');
assert.equal(lateStage.correct, 0, 'Stage difficulty must not prefill correct-answer statistics');
assert.equal(lateStage._getMathPhase(), CONFIG.MATH_PHASES[4], 'Late stages must start in a higher content phase');
lateStage.stop();

const preservedQuestion = new GameEngine();
preservedQuestion.running = true;
preservedQuestion.mode = 'mathe';
preservedQuestion.playType = 'competition';
preservedQuestion.currentShape = { direction: 'dr', stimulusId: 7 };
preservedQuestion.lastSpawnTime = performance.now() - 200;
preservedQuestion.pause();
let resumedDelay = null;
preservedQuestion._scheduleSpawn = delay => { resumedDelay = delay; };
preservedQuestion.resume();
assert.equal(preservedQuestion.currentShape.direction, 'dr', 'Pause must preserve the active task');
assert.ok(resumedDelay > 0, 'Resumed tasks must retain an answer deadline');
preservedQuestion.stop();

const wissenRush = new GameEngine();
wissenRush.running = true;
wissenRush.mode = 'wissen';
let wissenRushTriggered = false;
wissenRush.onRush = () => { wissenRushTriggered = true; };
wissenRush._triggerRush();
assert.equal(wissenRushTriggered, false, 'Wissen must not use the generic timed Rush');

const algebraSquare = new GameEngine();
algebraSquare.rng = () => 0;
const positiveRoot = algebraSquare._generateAlgebraEquation({ type: 'square' });
assert.match(positiveRoot.equation, /^x > 0:/, 'Square equations must state the positive-root restriction');

const stroopCurve = new GameEngine();
stroopCurve.mode = 'stroop';
for (const [correct, expectedRate] of [[0, 0.55], [4, 0.45], [8, 0.35], [20, 0.2], [50, 0.2]]) {
  stroopCurve.correct = correct;
  assert.ok(
    Math.abs(stroopCurve._getStroopCongruentRate() - expectedRate) < 1e-10,
    `Stroop congruent rate must follow the configured curve at ${correct} correct answers`
  );
}

const stroopChallenge = new GameEngine();
stroopChallenge.mode = 'stroop';
stroopChallenge.practice = true;
stroopChallenge._assignCorners();
stroopChallenge._scheduleSpawn = () => {};
stroopChallenge._stroopChallengeUntil = performance.now() + 10000;
const challengeRolls = [0, 0.3];
stroopChallenge.rng = () => challengeRolls.shift() ?? 0.3;
stroopChallenge._spawnStroop();
assert.equal(stroopChallenge.currentShape.isCongruent, false, 'Stroop challenge trials must remain all-incongruent');

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  const game = new GameEngine();
  game.mode = 'stroop';
  game.practice = true;
  game._lang = lang;
  game._assignCorners();
  game._scheduleSpawn = () => {};
  const samples = new ModeMastery({ data: {} });
  startStroopGame(samples);
  for (const [inkIndex, ink] of CONFIG.STROOP_COLORS_4.entries()) {
    for (const [wordIndex, word] of CONFIG.STROOP_COLORS_4.entries()) {
      const congruent = inkIndex === wordIndex;
      const rolls = [inkIndex / 4, congruent ? 0 : .99, wordIndex / 4];
      game.rng = () => rolls.shift();
      game._spawnStroop();
      const trial = game.currentShape;
      const pad = game.cornerMap[trial.direction];
      assert.equal(trial.display, word[`name_${lang}`]);
      assert.equal(trial.inkColor, ink.hex);
      assert.equal(trial.isCongruent, congruent);
      assert.equal(trial.colorblindPattern, pad.colorblindPattern);
      for (const enabled of [false, true]) {
        app.colorblind = enabled;
        assert.equal(enabled ? pad.colorblind : pad.color, ink.hex);
        assert.ok(getGameplayCornerLabel(trial.direction, pad).endsWith(`: ${ink[`name_${lang}`]}`));
        const label = getGameplayStimulusLabel(trial, 'stroop', enabled);
        assert.equal(label, lang === 'de' ? `Wort ${trial.display}, Schriftfarbe ${ink.name_de}` : `Word ${trial.display}, ink color ${ink.name_en}`);
      }
      trackStroopAnswer(samples, { correct: true, reaction: 300, item: trial }, game);
    }
  }
  assert.equal(samples.get('stroop', '_congCorrect'), 4);
  assert.equal(samples.get('stroop', '_incongCorrect'), 12);
}
app.colorblind = false;
setLanguage('de');

const focusAttempts = new GameEngine();
focusAttempts.mode = 'fokus';
focusAttempts.total = 10;
focusAttempts.correct = 2;
focusAttempts.rng = () => 0;
focusAttempts._assignCorners();
focusAttempts._scheduleSpawn = () => {};
focusAttempts._spawnFokus();
assert.equal(focusAttempts.currentShape.flankers.length, 2, 'Fokus mistakes must not increase distraction');
focusAttempts.correct = 10;
focusAttempts._spawnFokus();
assert.equal(focusAttempts.currentShape.flankers.length, 4, 'Fokus distraction must increase with correct answers');

const competitionFocus = new GameEngine();
competitionFocus.mode = 'fokus';
competitionFocus.playType = 'competition';
competitionFocus.competitionLevel = 3;
competitionFocus.correct = 2;
competitionFocus.rng = () => 0;
competitionFocus._assignCorners();
competitionFocus._scheduleSpawn = () => {};
competitionFocus._spawnFokus();
assert.equal(competitionFocus.currentShape.flankers.length, 4, 'Competition difficulty offsets must still affect Fokus distraction');

const snapshot = new GameEngine();
snapshot.running = true;
snapshot.practice = true;
snapshot.currentShape = { direction: 'ul', display: 'Hund', category: 'tier' };
snapshot.lastSpawnTime = performance.now() - 2000;
snapshot._scheduleSpawn = () => {};
const answer = snapshot.handleSwipe('ul', performance.now());
assert.equal(answer.item.display, 'Hund');
assert.equal(answer.item.category, 'tier');
assert.equal(snapshot.currentShape, null, 'Answered item must be cleared after snapshotting');

const staleGesture = new GameEngine();
staleGesture.running = true;
staleGesture.practice = true;
staleGesture._scheduleSpawn = () => {};
staleGesture.currentShape = { direction: 'ul' };
staleGesture._emitSpawn();
const oldStimulusId = staleGesture.currentShape.stimulusId;
staleGesture.currentShape = { direction: 'dr' };
staleGesture._emitSpawn();
staleGesture.lastSpawnTime = performance.now() - 100;
assert.equal(
  staleGesture.handleSwipe('ul', performance.now(), oldStimulusId),
  null,
  'A gesture started on an old stimulus must not score or miss the new stimulus'
);
assert.equal(staleGesture.total, 0);
assert.equal(staleGesture.currentShape.direction, 'dr');
const currentStimulusId = staleGesture.currentShape.stimulusId;
assert.equal(staleGesture.handleSwipe('dr', performance.now(), currentStimulusId)?.correct, true);

const invalidTimestamp = new GameEngine();
invalidTimestamp.running = true;
invalidTimestamp.practice = true;
invalidTimestamp.currentShape = { direction: 'ul', stimulusId: 1 };
assert.equal(invalidTimestamp.handleSwipe('ul', Number.NaN, 1), null);
assert.equal(invalidTimestamp.total, 0, 'Invalid input timestamps must not mutate game state');

const memoReveal = new GameEngine();
memoReveal.running = true;
memoReveal.mode = 'memo';
memoReveal.practice = false;
memoReveal._memoPhase = 'playing';
memoReveal._memoCorrectSinceReveal = CONFIG.MEMO_REVEAL_EVERY - 1;
memoReveal.currentShape = { direction: 'ul', stimulusId: 1 };
memoReveal.lastSpawnTime = performance.now() - 1000;
const memoSchedules = [];
memoReveal._scheduleSpawn = delay => memoSchedules.push(delay);
memoReveal.handleSwipe('ul', performance.now(), 1);
assert.equal(memoReveal._memoPhase, 'reveal');
assert.equal(memoSchedules.length, 0, 'Memo must not spawn while corners are revealed');
clearTimeout(memoReveal._memoPreviewTimeout);

const smoothSpeed = new GameEngine();
smoothSpeed.mode = 'klassik';
smoothSpeed.correct = 10;
smoothSpeed.spawnInterval = CONFIG.SPAWN_INTERVAL_START;
smoothSpeed._recentWindow = Array.from({ length: 10 }, () => ({ correct: true, reaction: 100 }));
smoothSpeed._adjustDifficulty();
assert.equal(
  smoothSpeed.spawnInterval,
  CONFIG.SPAWN_INTERVAL_START,
  'Adaptive difficulty must not compound the normal correct-answer speed curve'
);

const equationBounds = new GameEngine();
equationBounds.rng = () => 0.999999;
const maxAddition = equationBounds._generateEquation({ ops: ['+'], min: 10, max: 50 });
assert.equal(maxAddition.equation, '50 + 50', 'Math max must be an upper bound, not a range width');

assert.equal(CONFIG.WISSEN_BANK.length, 100);
for (const [de, en, expected] of [
  [/Kontinente.*Eurasien.*Amerika/, /continents.*Eurasia.*Americas/, '7'],
  [/Herzkammern.*Ventrikel/, /ventricles/, '2'],
  [/erste Nachricht.*ARPANET/, /first message.*ARPANET/, '1969'],
]) {
  const entry = CONFIG.WISSEN_BANK.find(q => de.test(q.q_de) && en.test(q.q_en));
  assert.deepEqual(entry?.a.filter(answer => answer.ok), [{ de: expected, en: expected, ok: 1 }]);
}
for (const lang of ['de', 'en']) {
  const quiz = new GameEngine();
  quiz.mode = 'wissen';
  quiz._lang = lang;
  quiz.correct = CONFIG.WISSEN_TIERS.at(-1).threshold;
  quiz._assignCorners();
  const unseen = new Map(CONFIG.WISSEN_BANK.map(entry => [entry[`q_${lang}`], entry]));
  for (let i = 0; i < CONFIG.WISSEN_BANK.length; i++) {
    quiz._spawnWissen();
    const { display, direction } = quiz.currentShape;
    const entry = unseen.get(display);
    assert.ok(entry, `Repeated or untranslated ${lang} question: ${display}`);
    unseen.delete(display);
    const correct = entry.a.filter(answer => answer.ok);
    assert.equal(correct.length, 1, display);
    assert.equal(quiz.cornerMap[direction].display, correct[0][lang], display);
    const options = Object.values(quiz.cornerMap).map(corner => corner.display);
    assert.ok(options.every(option => typeof option === 'string' && option.trim()), display);
    assert.equal(new Set(options).size, 4, display);
    assert.deepEqual(options.sort(), entry.a.map(answer => answer[lang]).sort(), display);
  }
  quiz.stop();
}

for (const mode of ['mathe', 'chaos']) {
  const engines = [new GameEngine(), new GameEngine()];
  const ranks = new Map();
  const choicesByEquation = new Map();
  const operationErrors = new Set();
  for (const engine of engines) {
    engine.start(mode, 'blitz', { daily: true, dailyConfig: { mode, playType: 'blitz', seed: 75432 } });
    engine._chaosRule = 'math';
    engine._scheduleSpawn = () => {};
  }
  for (let turn = 0; turn < 2048; turn++) {
    const [round, replay] = engines.map(engine => {
      engine.correct = turn % 120; // exercise every math phase
      if (mode === 'chaos') engine._spawnChaos();
      else engine._spawnMath();
      const { display, direction } = engine.currentShape;
      const options = engine.directions.map(d => engine.cornerMap[d].display);
      assert.equal(engine.cornerMap[direction].display, String(engine.cornerMap[direction].value));
      return { display, options, chosen: engine.cornerMap[direction].value, direction };
    });
    assert.deepEqual(round, replay, `${mode}: identical seed must replay equation, options and target`);
    const [left, op, right] = round.display.split(' ');
    const a = Number(left), b = Number(right);
    const result = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[op];
    assert.equal(round.chosen, result, round.display);
    const values = round.options.map(Number);
    if (!choicesByEquation.has(round.display)) choicesByEquation.set(round.display, new Set());
    choicesByEquation.get(round.display).add([...values].sort((x, y) => x - y).join(','));
    assert.equal(new Set(values).size, 4, round.display);
    assert.ok(values.every(n => Number.isInteger(n) && n > 0) && values.includes(result));
    if (!ranks.has(result)) ranks.set(result, new Set());
    ranks.get(result).add(values.filter(n => n < result).length);
    // These mistakes need the operands; counting slips alone cannot produce them.
    const mistake = { '+': Math.abs(a - b), '−': a + b, '×': result + b, '÷': b }[op];
    if (Math.abs(mistake - result) > 4 && values.includes(mistake)) operationErrors.add(op);
  }
  for (let n = 2; n <= 10; n++) {
    assert.equal(ranks.get(n)?.size, Math.min(n, 4), `${mode}: vary every feasible rank for result ${n}`);
  }
  assert.ok([...choicesByEquation.values()].some(sets => sets.size >= 3),
    `${mode}: vary the choices even for the same equation`);
  assert.deepEqual(operationErrors, new Set(mode === 'chaos' ? ['+', '−'] : ['+', '−', '×', '÷']));
  for (const engine of engines) engine.stop();
}

const exactPerfect = new GameEngine();
exactPerfect.correct = 999;
exactPerfect.total = 1000;
assert.equal(exactPerfect._buildStats().isPerfectRound, false, 'Rounded 99.9% accuracy is not perfect');

assert.ok(CONFIG.CORNER_SHUFFLE_WARNING_MS <= 400, 'Corner shuffle cue must remain rhythm-safe');

const inputElement = { querySelectorAll: () => [], querySelector: () => null };
const input = new SwipeHandler(inputElement);
let gestureToken = 1;
input.onGestureStart = () => gestureToken++;
input._start({ touches: [{ clientX: 10, clientY: 10 }] });
assert.equal(input._gestureStimulusId, 1);
input._start({ touches: [{ clientX: 20, clientY: 20 }] });
assert.equal(input._gestureStimulusId, 1, 'A second finger must not replace the active gesture target');
input._cancel();
assert.equal(input._isTouch, false, 'Cancelled touches must not disable later mouse input');
input._hitRects = [{dir:'ul',rect:{left:0,right:60,top:0,bottom:60}},
  {dir:'ur',rect:{left:75,right:135,top:0,bottom:60}}];
assert.equal(input._hitTestCorner(77,30),'ur','Inside the right key must beat padding of the left');
assert.equal(input._hitTestCorner(71,30),'ur','Between close keys the nearest edge wins');
input._start({touches:[{identifier:7,clientX:30,clientY:30}]});
input._end({changedTouches:[{identifier:8,clientX:110,clientY:30}]});
assert.equal(input._active,true,'Lifting a second finger must not submit an answer for the first');
input._cancel();
const drops = [];
input.onCornerTap = () => assert.fail('A held press is not an answer');
input.onSwipe = (dir, _time, token) => drops.push([dir,token]);
for (const x of [100,71,10]) {
  input._start({clientX:10,clientY:30});
  input._st -= CONFIG.SWIPE_MAX_TIME + 1;
  input._end({clientX:x,clientY:30});
}
assert.deepEqual(drops,[['ur',3]],'Only dropping inside the key submits the originally touched task; padding and long holds do not');
const pauseButton = { closest() { return this; }, matches() { return false; } };
input._start({target:pauseButton,touches:[{identifier:1,clientX:10,clientY:30}]});
assert.equal(input._active,false,'A press on Pause must not become an arcade answer');
input._start({button:2,clientX:10,clientY:30});
assert.equal(input._active,false,'Secondary mouse clicks are not game inputs');
const outsideFinger = {identifier:4,clientX:250,clientY:180}, arenaFinger = {identifier:5,clientX:30,clientY:30};
input._start({touches:[outsideFinger,arenaFinger],changedTouches:[arenaFinger]});
assert.equal(input._finger,5,'Track the finger that started inside the arena');
input.onCornerTap = dir => assert.equal(dir,'ul');
input._end({changedTouches:[arenaFinger]});
input._start({clientX:30,clientY:30,sourceCapabilities:{firesTouchEvents:true}});
assert.equal(input._active,false,'Compatibility mouse events must not answer the same tap twice');
input._start({clientX:30,clientY:30,sourceCapabilities:{firesTouchEvents:false}});
assert.equal(input._active,true,'A real mouse can be used immediately after touch');
const classes = new Set();
const rightKey = { dataset:{dir:'ur'}, classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)} };
inputElement.querySelector = selector => selector.includes('"ur"') ? rightKey : null;
input._move({clientX:104,clientY:30});
assert.ok(classes.has('drag-over'), 'Dragging over the actual key previews the drop');
input._onMouseLeave();
assert.equal(input._active,false);
assert.equal(classes.size,0,'Leaving the mouse surface cancels the gesture and its preview');

const interrupted = new SwipeHandler(inputElement);
interrupted._start({touches:[arenaFinger]});
interrupted._onResize();
interrupted._end({changedTouches:[arenaFinger]});
interrupted._start({clientX:30,clientY:30});
assert.equal(interrupted._active,false,'A synthetic mouse press after a cancelled tap cannot restart it without sourceCapabilities');

input.mode = 'ultra';
assert.equal(input._classify(100, -47), 'ene', 'Ultra ENE must match its visible right-edge slot');
assert.equal(input._classify(47, -100), 'ur', 'Ultra upper-right must match its visible inner slot');
assert.equal(input._classify(-100, 47), 'wsw', 'Ultra WSW must match its visible left-edge slot');
assert.equal(input._classify(-47, 100), 'dl', 'Ultra lower-left must match its visible inner slot');
const vectorAt = degrees => {
  const radians = degrees * Math.PI / 180;
  return [Math.cos(radians), -Math.sin(radians)];
};
assert.equal(input._classify(...vectorAt(0)), 'right', 'Ultra sector centers must be accepted');
assert.equal(input._classify(...vectorAt(30)), 'ene', 'Ultra intermediate sector centers must be accepted');
assert.equal(input._classify(...vectorAt(15)), null, 'Ultra dead zones must lie on sector boundaries');

input.mode = 'expert';
assert.equal(input._classify(...vectorAt(0)), 'right', 'Expert sector centers must be accepted');
assert.equal(input._classify(...vectorAt(45)), 'ur', 'Expert diagonal sector centers must be accepted');
assert.equal(input._classify(...vectorAt(22.5)), null, 'Expert dead zones must lie on sector boundaries');

const chaosCorner = { type: 'chaos', shape: 'circle', size: 'small' };
const chaosKey = getCornerRenderKey(chaosCorner, '#f00', true);
assert.notEqual(
  chaosKey,
  getCornerRenderKey({ ...chaosCorner, shape: 'square' }, '#f00', true),
  'Chaos corner shape changes must invalidate the render cache'
);
assert.notEqual(
  chaosKey,
  getCornerRenderKey({ ...chaosCorner, type: 'stroop' }, '#f00', true),
  'Corner type changes must invalidate the render cache'
);

const rushAnswer = new GameEngine();
rushAnswer.running = true;
rushAnswer.practice = true;
rushAnswer.inRush = true;
rushAnswer.currentShape = { direction: 'ur', stimulusId: 1 };
rushAnswer.lastSpawnTime = performance.now() - 100;
let rushAnswerSchedules = 0;
rushAnswer._scheduleSpawn = () => { rushAnswerSchedules++; };
rushAnswer.handleSwipe('ur', performance.now(), 1);
assert.equal(rushAnswerSchedules, 1, 'Rush answers must promptly replace their single spawn deadline');

const sequenzCallbacks = new GameEngine();
sequenzCallbacks.running = true;
sequenzCallbacks.mode = 'sequenz';
sequenzCallbacks._seqPhase = 'go';
sequenzCallbacks._seqPattern = ['ur'];
sequenzCallbacks._seqInputIndex = 0;
sequenzCallbacks.lastSpawnTime = performance.now() - 100;
let sequenzResults = 0;
let genericResults = 0;
sequenzCallbacks.onSequenzResult = () => { sequenzResults++; };
sequenzCallbacks.onResult = () => { genericResults++; };
sequenzCallbacks.handleSequenzInput('ur');
assert.equal(sequenzResults, 1);
assert.equal(genericResults, 0, 'Completed sequences must not emit duplicate generic feedback');
sequenzCallbacks.stop();

const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
const scheduledSequenzCallbacks = [];
const cancelledSequenzTimeouts = new Set();
globalThis.setTimeout = callback => {
  scheduledSequenzCallbacks.push(callback);
  return scheduledSequenzCallbacks.length;
};
globalThis.clearTimeout = id => { cancelledSequenzTimeouts.add(id); };
try {
  const stoppedSequenz = new GameEngine();
  stoppedSequenz.start('sequenz', 'blitz');
  const initialRoundTimeout = stoppedSequenz._seqStartTimeout;
  stoppedSequenz.stop();
  assert.equal(cancelledSequenzTimeouts.has(initialRoundTimeout), true,
    'Stopping must dispose the queued initial Sequenz round timer');
  scheduledSequenzCallbacks.at(-1)();
  assert.equal(stoppedSequenz._seqRound, 0, 'Stopping must cancel a queued Sequenz round');

  const completedSequenz = new GameEngine();
  completedSequenz.running = true;
  completedSequenz.mode = 'sequenz';
  completedSequenz._seqPhase = 'go';
  completedSequenz._seqPattern = ['ul'];
  completedSequenz.lastSpawnTime = performance.now() - 100;
  completedSequenz.handleSequenzInput('ul');
  const nextRoundTimeout = completedSequenz._seqStartTimeout;
  completedSequenz.stop();
  assert.equal(cancelledSequenzTimeouts.has(nextRoundTimeout), true,
    'Stopping must dispose the queued next-round Sequenz timer');
  scheduledSequenzCallbacks.at(-1)();
  assert.equal(completedSequenz._seqRound, 1, 'Stopping must cancel a queued next Sequenz round');
} finally {
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
}

const continued = new GameEngine();
continued.running = false;
continued.feverActive = true;
continued.inRush = true;
continued._shuffleInProgress = true;
continued._startTimer = () => {};
continued._startElapsedTimer = () => {};
continued._scheduleSpawn = () => {};
assert.equal(continued.continueGame(), true);
assert.equal(continued.feverActive, false);
assert.equal(continued.inRush, false);
assert.equal(continued._shuffleInProgress, false);
continued.stop();

const pausedShuffle = new GameEngine();
pausedShuffle.running = true;
pausedShuffle.mode = 'beginner';
pausedShuffle._assignCorners();
let shuffledAfterResume = 0;
pausedShuffle.onCornerShuffle = () => { shuffledAfterResume++; };
pausedShuffle._triggerCornerShuffle();
pausedShuffle.pause();
pausedShuffle._scheduleSpawn = () => {};
pausedShuffle.resume();
assert.equal(pausedShuffle._shuffleInProgress, false);
assert.equal(shuffledAfterResume, 1, 'A paused corner switch must complete exactly once after resume');
pausedShuffle.stop();

const pausedMemo = new GameEngine();
pausedMemo.running = true;
pausedMemo.mode = 'memo';
pausedMemo._memoPhase = 'playing';
pausedMemo.currentShape = { direction: 'ul', stimulusId: 1 };
pausedMemo.lastSpawnTime = performance.now() - 100;
let memoReveals = 0;
pausedMemo.onMemoReveal = () => { memoReveals++; };
pausedMemo.pause();
pausedMemo._scheduleSpawn = () => {};
pausedMemo.resume();
assert.equal(memoReveals, 0, 'Pausing normal Memo play must not reveal corners');
assert.equal(pausedMemo.currentShape.direction, 'ul', 'Memo pause must preserve the active stimulus');
pausedMemo.stop();

const terminalMiss = new GameEngine();
terminalMiss.running = true;
terminalMiss.mode = 'beginner';
terminalMiss.playType = 'endless';
terminalMiss.endlessLives = 1;
terminalMiss.endlessTotalMisses = CONFIG.ENDLESS_MAX_MISSES - 1;
terminalMiss.currentShape = { direction: 'ul', stimulusId: 1 };
terminalMiss.lastSpawnTime = performance.now() - terminalMiss._minAnswerWindow - 100;
terminalMiss._scheduleSpawn = () => {};
let terminalSpawns = 0;
terminalMiss.onSpawn = () => { terminalSpawns++; };
terminalMiss._spawn();
assert.equal(terminalMiss.running, false);
assert.equal(terminalSpawns, 0, 'No stimulus may spawn after the final endless life is lost');

const bonusCap = new GameEngine();
bonusCap.timer = 30;
bonusCap._timerTarget = 30;
bonusCap._timerWallStart = Date.now();
bonusCap._timerPausedAccum = 0;
assert.equal(bonusCap._awardTimerBonus(5), 5);
assert.equal(bonusCap._awardTimerBonus(5), 3);
assert.equal(bonusCap._awardTimerBonus(5), 0);

const auth = {
  isGuest: true,
  user: { id: 'guest' },
  async cloudLoad() { return null; },
  async cloudSave() {}
};
const saves = new SaveService(auth);
await saves.load();
saves.data.totalXP = 111;
await saves.save();
assert.ok(storage.has('scs_save:guest'));

auth.isGuest = false;
auth.user = { id: 'account-a' };
await saves.load();
assert.equal(saves.data.totalXP, 0, 'Account A must not inherit guest progress');
saves.data.totalXP = 222;
await saves.save();

auth.user = { id: 'account-b' };
await saves.load();
assert.equal(saves.data.totalXP, 0, 'Account B must not inherit account A progress');
saves.data.totalXP = 333;
assert.equal(await saves.save(), true);

auth.user = { id: 'account-a' };
await saves.load();
assert.equal(saves.data.totalXP, 222, 'Account A progress must be restored by UID');
auth.user = { id: 'account-b' };
assert.equal(await saves.save(), false, 'A stale in-memory save must not cross account boundaries');

storage.clear();
storage.set('scs_save', JSON.stringify({ totalXP: 77 }));
auth.isGuest = true;
auth.user = { id: 'guest' };
const migrated = new SaveService(auth);
await migrated.load();
assert.equal(migrated.data.totalXP, 77);
assert.ok(storage.has('scs_save:guest'));
assert.equal(storage.has('scs_save'), false, 'Legacy save must migrate only once');

await migrated.addScore({ mode: 'klassik', playType: 'blitz', score: 500, streak: 2, accuracy: 80, avgReaction: 400, xp: 0 });
await migrated.addScore({ mode: 'klassik', playType: 'classic', score: 900, streak: 3, accuracy: 85, avgReaction: 450, xp: 0 });
assert.equal(migrated.getPB('klassik', 'blitz'), 500);
assert.equal(migrated.getPB('klassik', 'classic'), 900);
assert.equal(migrated.getPB('klassik'), 900, 'All-time PB should remain available for overview UI');
const gamesBeforeMix = migrated.getGamesPlayed();
await migrated.addScore(mixStats);
assert.equal((await migrated.addScore(mixStats)).duplicate, true);
assert.equal(migrated.getGamesPlayed(), gamesBeforeMix + 1);
assert.equal(migrated.getPB('mix', 'blitz'), mixStats.score);
assert.equal(migrated.getScores('mix').length, 1);
assert.equal(migrated.getPB('klassik', 'blitz'), 500);
assert.equal(migrated.getPB('beginner', 'blitz'), 0);

const overnight = { isDaily: true, dailyKey: '2021-01-02', playType: 'blitz', mode: 'mathe',
  score: 230, elapsed: 40, correct: 7, total: 8, streak: 3, roundId: 'overnight-daily' };
await migrated.addScore(overnight);
assert.equal(migrated.getPB('mathe', 'daily_2021-01-02'), 230);
assert.equal(migrated.hasDailyToday(), false, 'Finishing after UTC midnight leaves the new challenge available');
assert.equal((await migrated.claimDailyReward(overnight)).fire, 1);
assert.equal(await migrated.claimDailyReward(overnight), null, 'The same challenge pays out only once');

migrated.data.competitionLevel = 0;
migrated.data.competitionStars = [];
migrated.data.ultraUnlockedViaCompetition = false;
assert.equal(await migrated.completeCompetitionLevel(2, 3), false, 'Future stages cannot award stars');
assert.deepEqual(migrated.data.competitionStars, []);
assert.equal(await migrated.completeCompetitionLevel(0, 0), false, 'A failed stage must not advance Competition');
assert.equal(migrated.data.competitionLevel, 0);
for (let level = 0; level < CONFIG.COMPETITION_LEVELS; level++) {
  const unlocked = await migrated.completeCompetitionLevel(level, 1);
  assert.equal(unlocked, level === CONFIG.COMPETITION_LEVELS - 1, 'Ultra must unlock only after all ten stages');
}
assert.equal(migrated.data.competitionLevel, CONFIG.COMPETITION_LEVELS);
assert.equal(migrated.data.competitionStars.length, CONFIG.COMPETITION_LEVELS);

console.log('Game logic regression tests passed.');
