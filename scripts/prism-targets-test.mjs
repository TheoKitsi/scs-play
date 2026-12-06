// Find solutions independently of the authored coordinate fixtures. Only the
// named buttons and energy choices that a keyboard or screen reader exposes
// are available. Shots never make a crystal or an opened gate inactive.
import assert from 'node:assert/strict';
import { PRISM_LEVELS } from '../js/game/prism/levels.js';
import { PrismSimulation } from '../js/game/prism/PrismSimulation.js';

function solveWithTargets(level, limit = level.par) {
  const sim = new PrismSimulation(level);
  const visited = new Map();
  function search() {
    if (sim.shots >= limit) return false;
    const active = sim.nodes.filter(node => node.active).map(node => node.id).join(',');
    if (sim.shots >= (visited.get(active) ?? Infinity)) return false;
    visited.set(active, sim.shots);
    for (const target of sim.nodes.filter(node => !node.active)) {
      for (const color of level.colors) {
        sim.selectColor(color);
        const aim = {
          x: Math.max(26, Math.min(394, target.x)),
          y: Math.max(26, Math.min(485, target.y)),
        };
        if (!sim.fire(aim)) continue;
        sim.step(sim.flight.duration);
        if (sim.phase === 'won') return true;
        if (sim.phase === 'ready' && search()) return true;
        sim.undo();
      }
    }
    return false;
  }
  return search();
}

const failures = PRISM_LEVELS.filter(level => !solveWithTargets(level));
assert.deepEqual(failures.map(level => level.id), [], 'Every puzzle has a three-star solution using labelled targets alone');
for (const [id, mechanic] of [['willow-latch','switch'], ['equinox','mirror']]) {
  const level = PRISM_LEVELS.find(l => l.id === id);
  assert.equal(solveWithTargets({...level, nodes: level.nodes.filter(n => n.kind !== mechanic)}, level.shots), false,
    `${id}: even with the full pulse budget the ${mechanic} is needed`);
}
console.log(`PASS: ${PRISM_LEVELS.length} three-star solutions using only named targets and energy buttons; latch and finale reflection required`);
