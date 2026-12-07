// Static supports are painted back-to-front below all live optics and guides.
// The wide opening terraces taper off into the valley; later sockets use the
// same material on compact feet so adjacent puzzle pieces stay distinct.
const materials = [
  { top: ['#b2c5a5', '#79998b', '#396360'], side: ['#799387', '#436766', '#243e49'] },
  { top: ['#b8c5cb', '#849ba7', '#496579'], side: ['#859ca9', '#526b80', '#2d4056'] },
  { top: ['#d4c199', '#ad997c', '#786654'], side: ['#b4a088', '#826a5a', '#493f43'] },
];

function finish(ctx, x, y, endX, endY, colors) {
  const gradient = ctx.createLinearGradient(x, y, endX, endY);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function terrace(ctx, x, y, radius, depth, material) {
  const height = Math.min(20, radius * .23);
  ctx.save();
  ctx.translate(x, y);
  const side = ctx.createLinearGradient(-radius, 0, radius, depth * .3);
  side.addColorStop(0, material.side[1]);
  side.addColorStop(.21, material.side[0]);
  side.addColorStop(.52, material.side[1]);
  side.addColorStop(1, material.side[2]);
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.bezierCurveTo(-radius, height, radius, height, radius, 0);
  ctx.bezierCurveTo(radius * .94, depth * .62, radius * .48, depth, 0, depth);
  ctx.bezierCurveTo(-radius * .55, depth, -radius * .95, depth * .6, -radius, 0);
  ctx.fill();

  ctx.fillStyle = finish(ctx, -radius * .8, -height, radius * .8, height, material.top);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius, height * .78, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.clip();
  ctx.save();
  ctx.scale(1, height / radius);
  const reflection = ctx.createRadialGradient(-radius * .48, -radius * .8, 0, -radius * .48, -radius * .8, radius * 1.2);
  reflection.addColorStop(0, '#fff1cb80'); reflection.addColorStop(1, '#fff1cb00');
  ctx.fillStyle = reflection;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
  ctx.scale(1, .27);
  const shade = ctx.createRadialGradient(2, 0, 2, 2, 0, Math.min(34, radius));
  shade.addColorStop(0, '#142731a0');
  shade.addColorStop(1, '#14273100');
  ctx.fillStyle = shade;
  ctx.fillRect(-35, -35, 72, 70);
  ctx.restore();
}

export function drawGardenTerraces(ctx, level) {
  const material = materials[level.zone];
  if (level.zone === 0) terrace(ctx, 327, 139, 34, 20, material);
  const opening = level.id === 'first-light';
  const beds = level.nodes.filter(n => n.kind === 'crystal').sort((a, b) => a.y - b.y);
  for (const [i, node] of beds.entries()) {
    const radius = opening ? 53 + i * 6 : 32;
    terrace(ctx, node.x - (opening ? 11 : 0), node.y + 22, radius, opening ? 23 + i * 4 : 15, material);
  }
  terrace(ctx, level.launch.x, level.launch.y + 13, level.zone === 0 ? 99 : 48, 28, material);
}
