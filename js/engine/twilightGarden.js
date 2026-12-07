function gradient(ctx, x, y, endX, endY, stops) {
  const fill = ctx.createLinearGradient(x, y, endX, endY);
  for (const [offset, color] of stops) fill.addColorStop(offset, color);
  return fill;
}

// Canvas fallback for a missing local landscape plate. Broad landforms and
// atmospheric depth leave the playable outlines and ray as the sharpest edges.
export function paintTwilight(ctx, zone) {
  const [zenith, horizon, far, near] = [
    ['#414a68', '#ceb395', '#647f83', '#244649'],
    ['#363f60', '#9daec0', '#6b8296', '#293f54'],
    ['#594b58', '#d2b696', '#97877c', '#574c50'],
  ][zone];
  ctx.fillStyle = gradient(ctx, 0, 0, 24, 560, [[0, zenith], [.36, horizon], [1, far]]);
  ctx.fillRect(0, 0, 420, 560);
  const [sunX, sunY, radius] = [[345, 66, 32], [86, 94, 27], [294, 72, 38]][zone];
  const disc = ctx.createRadialGradient(sunX - 10, sunY - 12, 0, sunX, sunY, radius);
  disc.addColorStop(0, '#fff3d4');
  disc.addColorStop(1, horizon);
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(sunX, sunY, radius, 0, Math.PI * 2); ctx.fill();

  const relief = [.87, 1.38, .68][zone];
  for (const [x, y, width, rise, bright, dark] of [
    [315, 191, 212, 58, horizon, far], [17, 200, 175, 54, horizon, far],
    [364, 288, 246, 78, far, near], [-26, 317, 254, 93, far, near],
    [340, 474, 230, 129, far, near],
  ]) {
    ctx.save(); ctx.translate(x, y); ctx.scale(width, rise * relief);
    const slope = ctx.createRadialGradient(-.36, -.95, .06, -.23, -.83, 1.74);
    slope.addColorStop(0, bright); slope.addColorStop(.85, dark);
    ctx.fillStyle = slope;
    ctx.fill(new Path2D('M-5 12 C-2 2 -.65 -1 -.18 -1 C.46 -1 1.35 .8 5 12Z'));
    ctx.restore();
  }
  if (zone !== 0) {
    ctx.fillStyle = gradient(ctx, 17, 18, 403, 530, [[0, '#d7e5df28'], [1, '#1c293248']]);
    ctx.beginPath(); ctx.roundRect(17, 18, 386, 512, 38); ctx.fill();
  }
}

// Each crocus has one stem and a continuous glazed fold on each petal.
// Both the silhouette and material open only on earned restoration.
export function paintFlower(ctx, open) {
  ctx.save();
  ctx.translate(36, 41);
  ctx.fillStyle = '#79998a';
  ctx.fill(new Path2D('M-7 37 C0 24 -3 13 1 -2 L4 -1 C0 11 4 25 -4 37Z'));
  for (const [x, y, angle] of [[-2, 29, -.83], [0, 22, .85]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = gradient(ctx, -5, 0, 6, -8, [[0, '#345d57'], [.53, '#92b2a1'], [1, '#638777']]);
    ctx.fill(new Path2D('M0 1 Q-9 -6 -2 -23 Q8 -13 0 1Z'));
    ctx.restore();
  }
  ctx.translate(2, 1);
  for (const i of [-2, 2, -1, 1, 0]) {
    ctx.save(); ctx.rotate(i * (open ? .57 : .13) + .13);
    ctx.scale(1, 1 + .055 * Math.abs(i));
    ctx.fillStyle = gradient(ctx, -8, -8, 7, -15, open
      ? [[0, '#a86969'], [.38, '#e8a995'], [.72, '#ffe0ad'], [1, '#f4c597']]
      : [[0, '#625a71'], [.42, '#937a89'], [.8, '#bda399'], [1, '#a38a93']]);
    ctx.fill(new Path2D('M0 1 C-8 -2 -11 -17 -2 -24 C6 -22 10 -7 0 1Z'));
    ctx.restore();
  }
  if (open) {
    ctx.fillStyle = '#ffe39d';
    ctx.beginPath(); ctx.ellipse(1, -3, 4, 3, -.25, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.restore();
}
