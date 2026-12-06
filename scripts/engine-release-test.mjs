import assert from 'node:assert/strict';

globalThis.location = { hostname: 'localhost' };
Object.defineProperty(globalThis, 'navigator', {
  value: { language: 'de-DE' },
  configurable: true
});

const { GameEngine } = await import('../js/game/GameEngine.js');
const { CONFIG } = await import('../js/config.js');

function prepareWrongAnswer(mode, playType) {
  const engine = new GameEngine();
  engine.running = true;
  engine.ranked = true;
  engine.mode = mode;
  engine.playType = playType;
  engine.currentShape = { direction: 'ul', display: 'release-item', stimulusId: 1 };
  engine.lastSpawnTime = performance.now() - 5000;
  return engine;
}

const timedWrong = prepareWrongAnswer('wissen', 'blitz');
timedWrong.timer = 1;
timedWrong._timerTarget = 1;
timedWrong._timerWallStart = Date.now();
timedWrong._timerPausedAccum = 0;
const timedEvents = [];
timedWrong.onResult = result => timedEvents.push(['result', result]);
timedWrong.onGameOver = () => timedEvents.push(['gameOver']);
const timedResult = timedWrong.handleSwipe('dr', performance.now(), 1);
assert.equal(timedResult.correct, false);
assert.equal(timedResult.expected, 'ul');
assert.equal(timedResult.item.display, 'release-item');
assert.deepEqual(timedEvents.map(([event]) => event), ['result', 'gameOver']);
assert.equal(timedWrong.running, false);

const endlessWrong = prepareWrongAnswer('beginner', 'endless');
endlessWrong.endlessTotalMisses = CONFIG.ENDLESS_MAX_MISSES - 1;
endlessWrong.endlessLives = 1;
let endlessResults = 0;
let endlessSpawns = 0;
endlessWrong.onResult = result => {
  endlessResults++;
  assert.equal(result.expected, 'ul');
  assert.equal(result.item.display, 'release-item');
};
endlessWrong.onSpawn = () => { endlessSpawns++; };
const endlessResult = endlessWrong.handleSwipe('dr', performance.now(), 1);
assert.equal(endlessResult.correct, false);
assert.equal(endlessResults, 1);
assert.equal(endlessSpawns, 0);
assert.equal(endlessWrong.running, false);

const timedAutoMiss = prepareWrongAnswer('beginner', 'blitz');
timedAutoMiss.timer = 1;
timedAutoMiss._timerTarget = 1;
timedAutoMiss._timerWallStart = Date.now();
timedAutoMiss._timerPausedAccum = 0;
const autoMissEvents = [];
timedAutoMiss.onResult = result => autoMissEvents.push(['result', result]);
timedAutoMiss.onGameOver = () => autoMissEvents.push(['gameOver']);
const autoMissResult = timedAutoMiss.autoMiss();
assert.equal(autoMissResult.autoMiss, true);
assert.equal(autoMissResult.expected, 'ul');
assert.equal(autoMissResult.item.display, 'release-item');
assert.deepEqual(autoMissEvents.map(([event]) => event), ['result', 'gameOver']);

const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
try {
  for (const mode of ['beginner', 'mathe', 'stroop']) {
    const callbacks = new Map();
    let nextId = 0;
    globalThis.setTimeout = callback => {
      const id = ++nextId;
      callbacks.set(id, callback);
      return id;
    };
    globalThis.clearTimeout = id => callbacks.delete(id);

    const rush = new GameEngine();
    rush.running = true;
    rush.ranked = true;
    // This is a scored-round Rush scheduler fixture. Isolate combo decay
    // explicitly; practice now intentionally has no unanswered-item deadline.
    rush._startComboDecay = () => {};
    rush.mode = mode;
    rush.rng = () => 0;
    rush._assignCorners();
    rush._triggerRush();
    assert.equal(callbacks.size, 1, `${mode}: Rush must use the single spawn scheduler`);

    for (let item = 1; item <= CONFIG.RUSH_COUNT; item++) {
      const id = rush._spawnTimeout;
      const callback = callbacks.get(id);
      assert.equal(typeof callback, 'function');
      callbacks.delete(id);
      callback();
      assert.equal(rush._rushIndex, item);
      assert.equal(callbacks.size, 1, `${mode}: unanswered Rush item must have exactly one deadline`);
      rush.lastSpawnTime = performance.now() - 100;
      rush.handleSwipe(rush.currentShape.direction, performance.now(), rush.currentShape.stimulusId);
      assert.equal(callbacks.size, 1, `${mode}: answering replaces the deadline, never adds a competing timer`);
      assert.equal(rush.inRush, item < CONFIG.RUSH_COUNT);
    }
    assert.equal(rush.inRush, false);
    assert.equal(callbacks.size, 1, `${mode}: last Rush answer queues exactly one normal successor`);
    rush.stop();
  }
} finally {
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
}

for (const rule of ['color', 'stroop']) {
  const engine = new GameEngine();
  engine.mode = 'chaos';
  engine.practice = true;
  engine.rng = () => 0;
  engine._assignCorners();
  engine._chaosRule = rule;
  engine._scheduleSpawn = () => {};
  engine._spawnChaos();

  for (const corner of Object.values(engine.cornerMap)) {
    assert.equal(corner.colorblind === corner.color, rule === 'stroop', 'Chaos only preserves literal ink on Stroop trials');
    assert.equal(typeof corner.colorblindPattern, 'string');
  }
  assert.equal(engine.currentShape.colorblind === engine.currentShape.color, rule === 'stroop');
  assert.equal(typeof engine.currentShape.colorblindPattern, 'string');
  if (rule === 'stroop') {
    const target = engine.cornerMap[engine.currentShape.direction];
    assert.equal(engine.currentShape.inkColor, target.colorblind);
    assert.equal(engine.currentShape.colorblindPattern, target.colorblindPattern);
  }
}

console.log('Engine release regression tests passed.');
