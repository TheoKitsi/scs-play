// Coordinates in the 420 × 560 garden. Piece IDs follow the fixed planting
// order within a bed; campaign saves and shared links use the explicit bed ID.
export const mint = 'mint', amber = 'amber', violet = 'violet';
const bud = color => (x, y) => ({ kind: 'crystal', x, y, color });
export const mintBud = bud(mint), amberBud = bud(amber), violetBud = bud(violet);
const ring = color => (x, y) => ({ kind: 'paint', x, y, color });
export const mintRing = ring(mint), amberRing = ring(amber), violetRing = ring(violet);
export const risingMirror = (x, y) => ({ kind: 'mirror', x, y, slope: '/' });
export const fallingMirror = (x, y) => ({ kind: 'mirror', x, y, slope: '\\' });
export const relay = (x, y) => ({ kind: 'switch', x, y });
export const wall = (x, y, width, height) => ({ x, y, width, height });
export const gate = (x, y, width, height) => ({ kind: 'gate', x, y, width, height });

export function bed(id, de, par, colors, nodes, walls = [], gates = []) {
  // The permanent slugs read as sentence-case English titles. Display copy
  // may later override a title without changing the saved ID.
  const en = id[0].toUpperCase() + id.slice(1).replaceAll('-', ' ');
  return {
    id, name: [de, en], par, shots: par + 2, colors, walls,
    nodes: nodes.map((node, i) => ({ id: `n${i + 1}`, ...node })),
    gates: gates.map((barrier, i) => ({ id: `gate${i + 1}`, ...barrier })),
  };
}

export function visit(zone, family, beds) {
  return beds.map(level => ({ ...level, zone, family }));
}
