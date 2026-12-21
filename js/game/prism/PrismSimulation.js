/* Render-independent ray collisions and a fixed-step flight simulation.
   No DOM, random values, wall clock, storage, or engine timers. */
const EPS = 0.03;
const SPEED = 600;
const BOUNDS = { left: 25, right: 395, top: 25, bottom: 536 };
const cross = (a, b) => a.x * b.y - a.y * b.x;
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const point = (a, d, t) => ({ x: a.x + d.x * t, y: a.y + d.y * t });

// Keep the collectible clear of raised beds, shutters and the launcher. In
// crowded gardens use another lane. It never participates in collisions.
const bloomLanes = new Map([
  ['first-light',2], ['prism-garden',3], ['turnpike',3], ['slant-window',2],
  ['cuttings',3], ['silver-shutter',4], ['trestle-arch',8], ['bramble-bow',4],
  ['weir-crest',7], ['reed-filter',4], ['spool-hall',9],
]);
function placeBloom(state) {
  const {level} = state;
  const start = level.launch, node = level.nodes[bloomLanes.get(level.id) ?? 0];
  if (!node) return null;
  function space({x,y}) {
    return Math.min(Math.hypot(x-start.x,y-start.y)-46,
      level.zone === 0 ? Math.hypot(x-327,y-119)-57 : Infinity,
      ...level.nodes.map(n => Math.hypot(n.x-x,n.y-y) - (n.kind === 'mirror' ? 64 : 38)),
      ...[...level.walls,...level.gates].map(w =>
        Math.hypot(Math.max(w.x-x,0,x-w.x-w.width),Math.max(w.y-y,0,y-w.y-w.height)) - 22));
  }
  function clearest(a,b) {
    const vector = sub(b,a);
    let best = -Infinity, position;
    for (const t of [.6,.5,.7,.4,.3]) {
      const p = point(a,vector,t), clearance = space(p);
      if (clearance > best) { best = clearance; position = p; }
    }
    return position;
  }
  // Place the flower beyond a mirror where possible so it marks a destination
  // without pointing out which angle to use at the launcher.
  if (node.kind === 'mirror') {
    const reflected = tracePulse(state,node)?.segments[1];
    if (reflected) {
      const p = clearest(reflected.start,reflected.end);
      if (space(p) > 0) return p;
    }
  }
  return clearest(start,node);
}

// Project onto finite, traversed segments. A wall in front of the flower
// blocks collection and a reflected path can earn it on the return trip.
function bloomTime(segments, bloom) {
  if (!bloom) return null;
  for (const segment of segments) {
    const v = sub(segment.end,segment.start), d = sub(bloom,segment.start);
    const t = Math.max(0, Math.min(1, (v.x*d.x+v.y*d.y)/(segment.length**2)));
    if (Math.hypot(v.x*t-d.x, v.y*t-d.y) <= 11) return (segment.distance+t*segment.length)/SPEED;
  }
  return null;
}

function raySegment(origin, direction, a, b) {
  const v = sub(b, a), delta = sub(a, origin), den = cross(direction, v);
  if (Math.abs(den) < 1e-8) return Infinity;
  const t = cross(delta, v) / den, u = cross(delta, direction) / den;
  return t > EPS && u >= 0 && u <= 1 ? t : Infinity;
}

function rayCircle(origin, direction, node, radius) {
  const delta = sub(origin, node);
  const b = delta.x * direction.x + delta.y * direction.y;
  const c = delta.x * delta.x + delta.y * delta.y - radius * radius;
  const det = b * b - c;
  if (det < 0) return Infinity;
  const t = -b - Math.sqrt(det);
  return t > EPS ? t : Infinity;
}

function rectEdges(rect) {
  const { x, y, width: w, height: h } = rect;
  return [[{ x, y }, { x: x + w, y }], [{ x: x + w, y }, { x: x + w, y: y + h }],
    [{ x: x + w, y: y + h }, { x, y: y + h }], [{ x, y: y + h }, { x, y }]];
}

function obstructed(a, b, barriers) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  return barriers.some(rect => rectEdges(rect).some(([p, q]) => raySegment(a, d, p, q) < length - EPS));
}

// The etched links and the live wave must agree when masonry or a gate cuts a chain.
export function linkedCrystals(a, b, level, barriers) {
  return a.color === b.color && Math.hypot(b.x - a.x, b.y - a.y) <= level.chainRadius && !obstructed(a, b, barriers);
}

function chainFrom(first, state, gatesOpen) {
  const found = [{ node: first, depth: 0 }], visited = new Set([first.id]);
  const barriers = [...state.level.walls, ...state.gates.filter(g => !g.open && !gatesOpen)];
  for (let i = 0; i < found.length; i++) {
    const { node, depth } = found[i];
    for (const next of state.nodes) {
      if (next.kind !== 'crystal' || next.active || visited.has(next.id) || next.color !== first.color) continue;
      if (linkedCrystals(node, next, state.level, barriers)) {
        visited.add(next.id);
        found.push({ node: next, depth: depth + 1, from: node.id });
      }
    }
  }
  return found;
}

/** Read-only full trajectory. Preview and live flight use identical geometry. */
export function tracePulse(state, aim, color = state.color) {
  const start = state.level.launch;
  const length = Math.hypot(aim.x - start.x, aim.y - start.y);
  if (!Number.isFinite(length) || length < 12 || aim.y >= start.y - 8) return null;
  let direction = { x: (aim.x - start.x) / length, y: (aim.y - start.y) / length };
  let origin = { ...start }, distance = 0, gatesOpen = false, previous = null;
  const segments = [], events = [], passed = new Set();
  const bounds = rectEdges({ x: BOUNDS.left, y: BOUNDS.top, width: BOUNDS.right - BOUNDS.left, height: BOUNDS.bottom - BOUNDS.top });
  for (let iteration = 0; iteration < 18 && distance < 2400; iteration++) {
    let hit = { t: Infinity, kind: 'edge' };
    const candidate = (t, kind, node) => { if (t < hit.t) hit = { t, kind, node }; };
    for (const [a, b] of bounds) candidate(raySegment(origin, direction, a, b), 'edge');
    for (const rect of [...state.level.walls, ...state.gates.filter(g => !g.open && !gatesOpen)]) {
      for (const [a, b] of rectEdges(rect)) candidate(raySegment(origin, direction, a, b), 'wall', rect);
    }
    for (const node of state.nodes) {
      if (node.active || node.id === previous || passed.has(node.id)) continue;
      if (node.kind === 'mirror') {
        const sign = node.slope === '/' ? -1 : 1;
        candidate(raySegment(origin, direction, { x: node.x - 42, y: node.y - 42 * sign }, { x: node.x + 42, y: node.y + 42 * sign }), 'mirror', node);
      } else candidate(rayCircle(origin, direction, node, node.kind === 'paint' ? 23 : 20), node.kind, node);
    }
    if (!Number.isFinite(hit.t)) break;
    const end = point(origin, direction, hit.t);
    segments.push({ start: { ...origin }, end, color, distance, length: hit.t });
    distance += hit.t;
    const at = distance / SPEED;
    if (hit.kind === 'mirror') {
      const sign = hit.node.slope === '/' ? -1 : 1;
      direction = { x: sign * direction.y, y: sign * direction.x };
      events.push({ kind: 'reflect', id: hit.node.id, x: end.x, y: end.y, at, color });
      previous = hit.node.id;
    } else if (hit.kind === 'paint') {
      color = hit.node.color;
      passed.add(hit.node.id);
      events.push({ kind: 'paint', id: hit.node.id, x: end.x, y: end.y, at, color });
    } else if (hit.kind === 'switch') {
      passed.add(hit.node.id);
      gatesOpen = true;
      events.push({ kind: 'switch', id: hit.node.id, x: hit.node.x, y: hit.node.y, at, color });
    } else {
      if (hit.kind === 'crystal' && hit.node.color === color) {
        for (const { node, depth, from } of chainFrom(hit.node, state, gatesOpen)) {
          events.push({ kind: 'activate', id: node.id, x: node.x, y: node.y, at: at + depth * 0.1, color, depth, from });
        }
      } else events.push({ kind: hit.kind === 'crystal' ? 'mismatch' : 'miss',
        id: hit.node?.id,
        surface: hit.node?.kind === 'gate' ? 'gate' : hit.kind,
        x: end.x, y: end.y, at, color });
      break;
    }
    origin = point(end, direction, EPS * 2);
  }
  const duration = Math.max(distance / SPEED, ...events.map(event => event.at)) + 0.18;
  return { segments, events: events.sort((a, b) => a.at - b.at), duration,
    bloomAt:state.bloomLit ? null : bloomTime(segments,state.bloom) };
}

export class PrismSimulation {
  constructor(level) {
    this.level = level;
    this.bloomLit = false;
    this.nodes = level.nodes.map(node => ({ ...node, active: false }));
    this.gates = level.gates.map(g => ({ ...g, open: false }));
    this.color = level.colors[0];
    this.bloom = placeBloom(this);
    this.aim = { x: 210, y: 120 };
    this.shots = 0;
    this.phase = 'ready';
    this.flight = null;
    this.history = [];
  }

  selectColor(color) {
    if (this.phase !== 'ready' || !this.level.colors.includes(color)) return false;
    this.color = color;
    return true;
  }

  fire(aim) {
    if (this.phase !== 'ready' || this.shots >= this.level.shots) return false;
    const path = tracePulse(this, aim);
    if (!path) return false;
    this.aim = { x: aim.x, y: aim.y };
    this.history.push({ nodes: this.nodes.map(n => ({ ...n })), gates: this.gates.map(g => ({ ...g })), shots: this.shots, color: this.color, aim: this.aim, bloomLit:this.bloomLit });
    this.shots++;
    this.phase = 'flying';
    this.flight = { ...path, elapsed: 0, nextEvent: 0 };
    return true;
  }

  step(seconds) {
    if (this.phase !== 'flying' || !Number.isFinite(seconds) || seconds <= 0) return [];
    const f = this.flight, emitted = [];
    f.elapsed += seconds;
    if (!this.bloomLit && f.bloomAt !== null && f.elapsed >= f.bloomAt) {
      this.bloomLit = true;
      emitted.push({kind:'bloom', ...this.bloom, at:f.bloomAt});
    }
    while (f.nextEvent < f.events.length && f.events[f.nextEvent].at <= f.elapsed) {
      const event = f.events[f.nextEvent++];
      const node = this.nodes.find(n => n.id === event.id);
      if (event.kind === 'activate' && node) node.active = true;
      if (event.kind === 'switch' && node) {
        node.active = true;
        this.gates.forEach(g => { g.open = true; });
      }
      emitted.push(event);
    }
    if (f.elapsed >= f.duration) {
      this.phase = this.nodes.filter(n => n.kind === 'crystal').every(n => n.active) ? 'won'
        : this.shots >= this.level.shots ? 'lost' : 'ready';
      emitted.push({ kind: 'settled', phase: this.phase });
    }
    return emitted;
  }

  undo() {
    if (this.phase === 'flying' || this.phase === 'won' || !this.history.length) return false;
    Object.assign(this, this.history.pop());
    this.phase = 'ready';
    this.flight = null;
    return true;
  }

  get stars() { return this.phase === 'won' ? Math.max(1, 3 - Math.max(0, this.shots - this.level.par)) : 0; }
  get earnedBloom() { return this.bloomLit && this.stars === 3; }

  // Only ready positions are resumable. An interrupted pulse returns to its
  // pre-shot position, including its full undo stack, without spending a shot.
  checkpoint() {
    if (this.phase !== 'ready') return null;
    return { version: 1, level: this.level.id, color: this.color, aim: this.aim,
      moves: this.history.map(({ aim, color }) => ({ aim, color })) };
  }

  static restore(level, record) {
    const legalAim = p => Number.isFinite(p?.x) && p.x >= 26 && p.x <= 394 &&
      Number.isFinite(p.y) && p.y >= 26 && p.y <= 485;
    if (record?.version !== 1 || record.level !== level.id || !legalAim(record.aim) ||
        !level.colors.includes(record.color) || !Array.isArray(record.moves) || record.moves.length >= level.shots) return null;
    const sim = new PrismSimulation(level);
    for (const move of record.moves) {
      if (!legalAim(move?.aim) || !sim.selectColor(move.color) || !sim.fire(move.aim)) return null;
      sim.step(sim.flight.duration);
      if (sim.phase !== 'ready') return null;
    }
    sim.aim = { x: record.aim.x, y: record.aim.y };
    sim.selectColor(record.color);
    return sim;
  }

  snapshot() {
    return { level: this.level.id, phase: this.phase, color: this.color, shots: this.shots, stars: this.stars, bloomLit:this.bloomLit,
      nodes: this.nodes.map(n => ({ ...n })), gates: this.gates.map(g => ({ ...g })), canUndo: this.history.length > 0 && this.phase !== 'flying' && this.phase !== 'won' };
  }
}
