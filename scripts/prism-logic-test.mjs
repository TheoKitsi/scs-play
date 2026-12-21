import assert from 'node:assert/strict';
import { linkedCrystals, PrismSimulation, tracePulse } from '../js/game/prism/PrismSimulation.js';
import { PRISM_LEVELS } from '../js/game/prism/levels.js';
import { BRIEFINGS } from '../js/game/prism/briefings.js';
import { openPrismAttempt, prismProgress, prismResumeIndex, savePrismWin, selectPrismAttempt } from '../js/services/PrismProgress.js';
import { PRISM_SOLUTIONS } from './lib/prism-solutions.mjs';
import { prismChallengeUrl } from '../js/helpers/prismLink.js';
import { prismIsland } from '../js/renderers/prismIsland.js';

function resolve(sim) { for (let i = 0; i < 1200 && sim.phase === 'flying'; i++) sim.step(1 / 120); }
const legacyIds = [
  'first-light', 'resonance', 'two-frequencies', 'around-the-ruins', 'right-turn', 'other-side',
  'golden-hour', 'prism-garden', 'open-the-sky', 'the-sun-engine', 'light-weaver', 'world-awake',
  'split-chord', 'borrowed-light', 'countermelody', 'echo-well', 'relay-duet', 'three-voices',
];
assert.deepEqual(PRISM_LEVELS.slice(0, 18).map(l => l.id), legacyIds, 'Original saves, fixtures and challenge links retain their order');
assert.equal(PRISM_LEVELS.length, 180);
assert.equal(PRISM_SOLUTIONS.length, 180);
assert.equal(new Set(PRISM_LEVELS.map(l => l.id)).size, 180);
assert.deepEqual([0, 1, 2].map(z => PRISM_LEVELS.filter(l => l.zone === z).length), [60, 60, 60]);
for (const language of [0, 1]) assert.equal(new Set(PRISM_LEVELS.map(l => l.name[language])).size, 180);
for (const zone of [0, 1, 2]) {
  const levels = {}, views = new Set();
  const visibleArt = () => prismIsland({levels}, zone).replace(/ data-restored="\d+"/g, '');
  views.add(visibleArt());
  for (const level of PRISM_LEVELS.filter(l => l.zone === zone)) {
    levels[level.id] = { stars: 1, bestShots: level.shots };
    const art = visibleArt();
    views.add(art);
    levels[level.id] = { stars: 3, bestShots: level.par };
    assert.equal(visibleArt(), art, 'A better replay does not grow another plant');
  }
  assert.equal(views.size, 61, `Zone ${zone}: each victory changes the drawn island, even after the legacy six`);
}

// Ignore names, IDs, colours, array ordering and horizontal handedness: an
// otherwise identical arrangement isn't another garden.
function geometry(level, flip) {
  const pieces = level.nodes.map(n => [n.kind, flip ? 420 - n.x : n.x, n.y,
    n.kind === 'mirror' ? (n.slope === '/') !== flip : null]);
  for (const [kind, rects] of [['wall', level.walls], ['gate', level.gates]]) {
    for (const r of rects) pieces.push([kind, flip ? 420 - r.x - r.width : r.x, r.y, r.width, r.height]);
  }
  return JSON.stringify(pieces.sort());
}
const signatures = new Set(PRISM_LEVELS.map(l => [geometry(l, true), geometry(l, false)].sort()[0]));
assert.equal(signatures.size, 180);
const campaignPars = [18, 72, 126].map(start =>
  PRISM_LEVELS.slice(start, start + 54).reduce((sum, level) => sum + level.par, 0));
assert.ok(campaignPars[0] < campaignPars[1] && campaignPars[1] < campaignPars[2], 'Later gardens require longer solutions on average');

// Even after every gate opens, one pulse can light at most one connected
// component. The only extra mandatory shot in the new beds is a remote key:
// all other pieces are behind its shutter and outside the key's entire cone.
function minimumGardenShots(level) {
  const remaining = new Set(level.nodes.filter(n => n.kind === 'crystal'));
  let groups = 0;
  while (remaining.size) {
    groups++;
    const stack = [remaining.values().next().value];
    while (stack.length) {
      const current = stack.pop();
      if (!remaining.delete(current)) continue;
      for (const other of remaining) if (linkedCrystals(current, other, level, level.walls)) stack.push(other);
    }
  }
  if (groups === level.par) return groups;
  const [shutter] = level.gates, key = level.nodes.find(n => n.kind === 'switch');
  assert.ok(key && shutter && key.y - 20 > shutter.y + shutter.height, `${level.id}: isolated key below shutter`);
  const origin = level.launch;
  const angle = n => Math.atan2(n.x - origin.x, origin.y - n.y);
  const spread = (n, r) => Math.asin(r / Math.hypot(n.x - origin.x, n.y - origin.y));
  assert.ok(origin.x > shutter.x && origin.x < shutter.x + shutter.width);
  for (const n of level.nodes.filter(n => n !== key)) {
    const reach = n.kind === 'mirror' ? 42 : n.kind === 'paint' ? 23 : 20;
    assert.ok(n.x - reach >= shutter.x && n.x + reach <= shutter.x + shutter.width && n.y + reach < shutter.y,
      `${level.id}: shutter blocks every approach to ${n.id}`);
    const radius = n.kind === 'mirror' ? Math.hypot(reach, reach) : reach;
    assert.ok(Math.abs(angle(n) - angle(key)) > spread(n, radius) + spread(key, 20),
      `${level.id}: no ray that hits the key can reach ${n.id} in the same flight`);
  }
  return groups + 1;
}

const data = { totalXP: 2500, fire: 81, achievements: ['old-award'], scores_klassik: [{ score: 5123 }] };
const original = JSON.stringify(data);
const save = { data, async withBatch(fn) { const before = structuredClone(this.data); try { await fn(); if (this.fail) throw new Error('Storage full'); } catch (e) { this.data = before; throw e; } } };
assert.equal(prismProgress(data).unlocked, 0);
assert.equal(prismChallengeUrl('first-light', 'http://127.0.0.1:3000/game/?private=hidden#old'), 'http://127.0.0.1:3000/game/?prism=first-light');
assert.equal(prismChallengeUrl('light-weaver', 'https://localhost/index.html', true), 'https://theokitsi.github.io/scs-play/?prism=light-weaver');
assert.equal(JSON.stringify(data), original, 'Reading progress never changes the old save');

for (const [index, level] of PRISM_LEVELS.entries()) {
  assert.match(level.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  for (const text of [level.name, BRIEFINGS[level.id]?.objective, BRIEFINGS[level.id]?.tip]) {
    assert.ok(Array.isArray(text) && text.length === 2 && text.every(s => typeof s === 'string' && s.trim()), `${level.id}: DE/EN copy`);
  }
  assert.equal(new Set([...level.nodes, ...level.gates].map(n => n.id)).size, level.nodes.length + level.gates.length, level.id);
  const sim = new PrismSimulation(level), signals = [];
  const before = JSON.stringify(sim.snapshot());
  const aim = PRISM_SOLUTIONS[index][0];
  assert.deepEqual(tracePulse(sim, aim), tracePulse(sim, aim), 'Deterministic previews');
  assert.equal(JSON.stringify(sim.snapshot()), before, 'Preview cannot spend shots/reveal progress');
  assert.equal(sim.fire({ x: NaN, y: 0 }), false);
  assert.equal(sim.fire({ x: 210, y: 530 }), false);
  for (const action of PRISM_SOLUTIONS[index]) {
    assert.ok(action.x >= 26 && action.x <= 394 && action.y >= 26 && action.y <= 485, `${level.id}: legal pointer/restore target`);
    assert.ok(level.nodes.some(n => n.x === action.x && n.y === action.y), `${level.id}: aim reachable from the target picker`);
    if (action.color) assert.equal(sim.selectColor(action.color), true);
    assert.equal(sim.fire(action), true, `${level.id}: launch`);
    assert.equal(sim.fire(action), false, 'Duplicate launch never spends twice');
    assert.equal(sim.selectColor('amber'), false, 'Cannot retune a pulse in flight');
    for (let frame = 0; frame < 1200 && sim.phase === 'flying'; frame++) signals.push(...sim.step(1 / 120));
  }
  assert.equal(sim.phase, 'won', `${level.id} has a real authored solution: ${JSON.stringify(sim.snapshot())}`);
  assert.equal(sim.shots, level.par, `${level.id}: par matches solution`);
  assert.equal(sim.stars, 3);
  if (index === 0) {
    assert.equal(sim.earnedBloom, false, 'A straight opening shot leaves a precision goal');
    const precise = new PrismSimulation(level);
    const path = tracePulse(precise,level.nodes[2]);
    assert.ok(path.bloomAt > 0);
    assert.equal(precise.bloomLit,false);
    precise.fire(level.nodes[2]);
    precise.step(path.bloomAt / 2);
    assert.equal(precise.bloomLit,false,'Only the traversed path collects a blossom');
    resolve(precise);
    assert.equal(precise.earnedBloom,true);
    assert.equal(await savePrismWin(save,precise),true);
  } else {
    assert.equal(sim.earnedBloom,true,`${level.id}: blossom reachable using named targets at par`);
    assert.equal(signals.filter(e => e.kind === 'bloom').length,1);
  }
  assert.equal(sim.undo(), false, 'Settled success is immutable');
  assert.equal(await savePrismWin(save, sim), true);
  const first = JSON.stringify(save.data);
  assert.equal(await savePrismWin(save, sim), true);
  assert.equal(JSON.stringify(save.data), first, 'Repeated settlement is idempotent');
  assert.equal(new Set(signals.filter(e => e.kind === 'activate').map(e => e.id)).size, level.nodes.filter(n => n.kind === 'crystal').length);
  if (index >= legacyIds.length) {
    assert.equal(minimumGardenShots(level), level.par, `${level.id}: par reaches the geometric lower bound`);
    for (const piece of level.nodes) assert.ok(signals.some(e => e.id === piece.id), `${level.id}: ${piece.id} participates in the solution`);
    if (level.gates.length) {
      const latched = new PrismSimulation({ ...level, nodes: level.nodes.filter(n => n.kind !== 'switch') });
      for (const action of PRISM_SOLUTIONS[index]) {
        if (action.color) latched.selectColor(action.color);
        assert.ok(latched.fire(action)); resolve(latched);
      }
      assert.notEqual(latched.phase, 'won', `${level.id}: the closed gate actually interrupts the solution`);
    }
  }
  // Both touch rounding and a slightly imprecise tap must leave a viable route.
  for (const dx of [-2,0,2]) for (const dy of [-2,0,2]) {
    const touch = new PrismSimulation(level);
    for (const action of index === 0 ? [level.nodes[2]] : PRISM_SOLUTIONS[index]) {
      if (action.color) touch.selectColor(action.color);
      assert.ok(touch.fire({x: action.x + dx, y: action.y + dy})); resolve(touch);
    }
    assert.equal(touch.stars, 3, `${level.id}: touch tolerance ${dx},${dy}`);
    assert.equal(touch.earnedBloom,true,`${level.id}: blossom tolerance ${dx},${dy}`);
  }
  for (const extra of [1, 2]) {
    const retry = new PrismSimulation(level);
    const missAim = [{x: 30, y: 460}, {x: 390, y: 460}].find(p => tracePulse(retry, p).events.every(e => e.kind === 'miss'));
    assert.ok(missAim, `${level.id}: clear miss lane`);
    for (let i = 0; i < extra; i++) { assert.ok(retry.fire(missAim)); resolve(retry); }
    for (const action of PRISM_SOLUTIONS[index]) {
      if (action.color) retry.selectColor(action.color);
      assert.ok(retry.fire(action)); resolve(retry);
    }
    assert.equal(retry.stars, 3 - extra, `${level.id}: shot budget and star thresholds`);
    assert.equal(retry.earnedBloom,false);
  }
  console.log(`PASS ${String(index + 1).padStart(2, '0')} ${level.id}: ${sim.shots} pulse(s), 3 stars`);
}
assert.equal(prismProgress(save.data).completed, PRISM_LEVELS.length);
assert.equal(prismProgress(save.data).stars, PRISM_LEVELS.length * 3);
assert.equal(prismProgress(save.data).blooms.length, PRISM_LEVELS.length, 'Replays keep earlier blossoms');
const { prism: _prism, ...legacy } = save.data;
assert.equal(JSON.stringify(legacy), original, 'Arcade progress, currency and awards survive unchanged');

const miss = new PrismSimulation(PRISM_LEVELS[0]);
miss.fire({ x: 30, y: 450 }); resolve(miss);
assert.equal(miss.phase, 'ready');
assert.equal(miss.undo(), true); assert.equal(miss.shots, 0);
assert.equal(miss.undo(), false);
for (let i = 0; i < 3; i++) { assert.equal(miss.fire({ x: 30, y: 450 }), true); resolve(miss); }
assert.equal(miss.phase, 'lost'); assert.equal(miss.stars, 0); assert.equal(miss.fire({ x: 210, y: 170 }), false);
assert.equal(miss.undo(), true); assert.equal(miss.shots, 2); assert.equal(miss.phase, 'ready');

const switching = new PrismSimulation(PRISM_LEVELS[8]);
assert.equal(tracePulse(switching, { x: 210, y: 145 }).events.at(-1).surface, 'gate', 'A stopped pulse explains the actual obstacle');
switching.fire({ x: 210, y: 145 }); resolve(switching);
assert.equal(switching.nodes.some(n => n.active), false, 'A closed gate blocks energy');
switching.undo(); switching.fire({ x: 115, y: 338 }); resolve(switching);
assert.ok(switching.gates.every(g => g.open));
switching.undo(); assert.ok(switching.gates.every(g => !g.open), 'Undo restores switches and barriers');

// The closed willow latch covers the entire three-bud cluster, not just
// the centres reachable from the picker. Project each hitbox's bounding
// square onto the near edge of the shutter as seen from the launcher.
const willow = PRISM_LEVELS[38], [shutter] = willow.gates;
assert.equal(willow.id, 'willow-latch');
const loneBud = willow.nodes.find(n => n.id === 'n5');
for (const bud of willow.nodes.filter(n => n.kind === 'crystal' && n !== loneBud)) {
  assert.equal(linkedCrystals(bud, loneBud, willow, willow.walls), false);
  for (const y of [bud.y - 20, bud.y + 20]) {
    const fraction = (shutter.y + shutter.height - willow.launch.y) / (y - willow.launch.y);
    assert.ok(fraction > 0 && fraction < 1);
    for (const x of [bud.x - 20, bud.x + 20]) {
      const crossing = willow.launch.x + fraction * (x - willow.launch.x);
      assert.ok(crossing > shutter.x && crossing < shutter.x + shutter.width, 'No grazing shot can bypass the willow latch');
    }
  }
}

// Restore only authored, reproducible ready positions. No stored booleans,
// star count, timing, coordinates of objects or undo snapshots are trusted.
for (const [i, level] of PRISM_LEVELS.entries()) {
  const sim = new PrismSimulation(level);
  sim.fire({ x: 30, y: 450 });
  assert.equal(sim.checkpoint(), null);
  resolve(sim);
  for (const action of PRISM_SOLUTIONS[i].slice(0, -1)) {
    if (action.color) sim.selectColor(action.color);
    sim.fire(action); resolve(sim);
  }
  const record = JSON.parse(JSON.stringify(sim.checkpoint()));
  const restored = PrismSimulation.restore(level, record);
  assert.deepEqual(restored.snapshot(), sim.snapshot(), level.id);
  assert.deepEqual(restored.aim, sim.aim);
  while (sim.undo()) {
    assert.ok(restored.undo());
    assert.deepEqual(restored.snapshot(), sim.snapshot());
    assert.deepEqual(restored.aim, sim.aim);
  }
  assert.equal(restored.undo(), false);
  assert.equal(restored.bloomLit, false, 'Undo restores the unlit blossom');
}
const firstLevel = PRISM_LEVELS[0];
const valid = new PrismSimulation(firstLevel).checkpoint();
for (const invalid of [null, 8, [], {...valid, version: 2}, {...valid, level: 'resonance'},
  {...valid, color: 'violet'}, {...valid, aim: {x: 210, y: Infinity}}, {...valid, moves: [null]},
  {...valid, moves: [{ color: 'mint', aim: {x: -299, y: 200} }]},
  {...valid, moves: Array(50).fill({ color: 'mint', aim: {x: 30, y: 450} })},
  {...valid, moves: [{ color: 'mint', aim: {x: 210, y: 170} }]}]) {
  assert.equal(PrismSimulation.restore(firstLevel, invalid), null);
}

const oldCampaign = { ...data, prism: { version: 1, levels: Object.fromEntries(PRISM_LEVELS.slice(0, 12).map(l =>
  [l.id, { stars: 2, bestShots: l.par + 1 }])) } };
const oldBytes = JSON.stringify(oldCampaign);
assert.equal(prismProgress(oldCampaign).unlocked, 12, 'A completed older chapter opens the first return visit');
assert.equal(prismProgress(oldCampaign).stars, 24);
const fullLegacy = {prism: {version: 1, levels: Object.fromEntries(legacyIds.map((id, i) =>
  [id, {stars: 3, bestShots: PRISM_LEVELS[i].par}]))}};
const migrated = prismProgress(fullLegacy);
assert.deepEqual(migrated.levels, fullLegacy.prism.levels);
assert.equal(migrated.completed, 18);
assert.equal(migrated.stars, 54);
assert.deepEqual(migrated.blooms, [], 'Legacy scores are retained independently of the new collection');
assert.equal(PRISM_LEVELS[migrated.unlocked].id, 'dew-ladder', 'The completed original campaign opens garden 19');
const disk = new Map(), guest = { isGuest: true };
globalThis.localStorage = {
  getItem: key => disk.get(key) ?? null,
  setItem: (key, value) => disk.set(key, value),
  removeItem: key => disk.delete(key),
};
const tab = openPrismAttempt(guest, firstLevel), other = openPrismAttempt(guest, firstLevel);
assert.ok(tab.write(valid));
assert.equal(other.write({...valid, aim:{x:50,y:100}}), false);
assert.deepEqual(openPrismAttempt(guest, firstLevel).record, valid);
assert.equal(openPrismAttempt({user:{id:'another-player'}}, firstLevel).record, null);
assert.equal(openPrismAttempt(guest, PRISM_LEVELS[1]).record, null);
const campaign = {auth:guest, data:oldCampaign};
selectPrismAttempt(guest, firstLevel);
assert.equal(prismResumeIndex(campaign), 0);
const replay = new PrismSimulation(PRISM_LEVELS[1]);
selectPrismAttempt(guest, replay.level);
assert.equal(prismResumeIndex(campaign), 0, 'Merely viewing a pristine puzzle has no resumable turn');
const replayTab = openPrismAttempt(guest, replay.level);
replay.fire({x:30,y:450}); resolve(replay);
assert.ok(replayTab.write(replay.checkpoint()));
assert.equal(prismResumeIndex(campaign), 1);
assert.equal(prismResumeIndex({ ...campaign, auth:{user:{id:'somebody-else'}} }), null);
assert.equal(prismResumeIndex({auth:guest,data:{}}), 0, 'A saved pointer never unlocks a puzzle');
assert.ok(tab.write({...valid, aim:{x:50,y:100}}));
assert.equal(prismResumeIndex(campaign), 1, 'An older tab checkpoint cannot become the last selection');
assert.ok(tab.write(valid));
assert.ok(replayTab.write(null));
assert.equal(prismResumeIndex(campaign), 0, 'Closing a replay exposes the preceding open turn');
localStorage.setItem = () => { throw Error('full'); };
assert.equal(tab.write({...valid, aim:{x:33,y:88}}), false);
assert.deepEqual(openPrismAttempt(guest, firstLevel).record, valid);
assert.ok(tab.write(null));
assert.equal(openPrismAttempt(guest, firstLevel).record, null);
const key = 'scs_prism_turn:guest:first-light';
for (const corrupt of ['{','a'.repeat(2049),JSON.stringify({ version:99, stars:3 })]) {
  disk.set(key, corrupt);
  assert.equal(PrismSimulation.restore(firstLevel, openPrismAttempt(guest, firstLevel).record), null);
}
assert.equal(JSON.stringify(oldCampaign), oldBytes);
delete globalThis.localStorage;

const mismatched = new PrismSimulation(PRISM_LEVELS[2]);
mismatched.fire({ x: 290, y: 180 }); resolve(mismatched);
assert.ok(mismatched.nodes.every(n => !n.active), 'Mismatched colours cannot activate crystals');
assert.equal(mismatched.selectColor('invalid'), false);

// The first tap teaches firing. Later puzzles demand an actual choice.
for (const [index, level] of PRISM_LEVELS.entries()) {
  const idleAim = new PrismSimulation(level);
  idleAim.fire({ x: 210, y: 120 }); resolve(idleAim);
  assert.equal(idleAim.phase === 'won', index === 0, `${level.id}: default aim`);
}
const loom = new PrismSimulation(PRISM_LEVELS[10]);
const path = tracePulse(loom, PRISM_SOLUTIONS[10][0]);
assert.deepEqual(path.events.map(e => e.kind), ['reflect', 'switch', 'reflect', 'paint', 'activate', 'activate']);
loom.selectColor('violet'); loom.fire({ x: 230, y: 169 }); resolve(loom);
assert.equal(loom.nodes.filter(n => n.kind === 'crystal' && n.active).length, 1, 'Direct path works, closed gate interrupts the chain');
loom.fire({ x: 265, y: 388 }); resolve(loom);
loom.fire({ x: 282, y: 83 }); resolve(loom);
assert.equal(loom.stars, 1, 'The three-step route completes without needing the trick shot');

const finale = PRISM_LEVELS.at(-1), finalePath = tracePulse(new PrismSimulation(finale), PRISM_SOLUTIONS.at(-1)[0]);
assert.deepEqual(finalePath.events.map(e => e.kind), ['reflect', 'paint', 'switch', 'activate', 'activate']);
// Even after the gate opens, no straight ray from the launcher can dye and hit
// either member of this gold pair: each ring is on the other side of the
// launcher or entirely above the pair. This also covers arbitrary drag angles.
const sunsetPair = finale.nodes.filter(n => ['n3', 'n4'].includes(n.id));
assert.equal(sunsetPair.length, 2);
for (const crystal of sunsetPair) {
  assert.ok(crystal.color === 'amber' && !finale.colors.includes(crystal.color));
  assert.ok(crystal.x + 20 < finale.launch.x);
  for (const ring of finale.nodes.filter(n => n.kind === 'paint' && n.color === crystal.color)) {
    assert.ok(ring.x - 23 > finale.launch.x || ring.y + 23 < crystal.y - 20);
  }
  for (const other of finale.nodes.filter(n => n.kind === 'crystal' && !sunsetPair.includes(n))) {
    assert.equal(linkedCrystals(crystal, other, finale, finale.walls), false);
  }
}

const corrupt = prismProgress({ prism: { version: 1, levels: { 'first-light': { stars: 999, bestShots: -1 }, 'world-awake': { stars: 2, bestShots: 3 }, invented: { stars: 3, bestShots: 1 } } } });
assert.equal(corrupt.unlocked, 0); assert.equal(corrupt.completed, 1);
const locked = new PrismSimulation(PRISM_LEVELS[11]);
for (const action of PRISM_SOLUTIONS[11]) { locked.fire(action); resolve(locked); }
assert.equal(await savePrismWin({ data: {} }, locked), false, 'Free-play cannot unlock campaign levels');

save.fail = true;
const beforeFailure = JSON.stringify(save.data);
assert.equal(await savePrismWin(save, miss), false, 'Non-winning results are ineligible');
const won = new PrismSimulation(PRISM_LEVELS[0]); won.fire({ x: 210, y: 170 }); resolve(won);
await assert.rejects(() => savePrismWin(save, won), /Storage full/);
assert.equal(JSON.stringify(save.data), beforeFailure, 'Failed persistence rolls back the result transaction');
console.log('PASS preview purity, collision rules, undo/failure, migration, replay and storage rollback');
