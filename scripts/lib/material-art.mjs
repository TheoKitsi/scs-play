/* Authored conservatory / precision-instrument artwork. This entire function
   runs in the build-time browser, never in the game. Texture grain, relief,
   directional lighting, leaves and crystal facets are baked into WebP. */
export async function drawMaterialArt({ kind, zone = 0, mode = 'klassik', scene }) {
  const canvas = document.createElement('canvas');
  canvas.width = kind === 'island' ? 7 * 512 : kind === 'crystals' ? 1280 : kind === 'deck' ? 768 : 840;
  canvas.height = kind === 'island' ? 384 : kind === 'crystals' ? 192 : kind === 'deck' ? 1024 : 1120;
  const ctx = canvas.getContext('2d');
  let seed = 1097 + zone * 191;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const path = points => { ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); };
  const poly = (points, fill, stroke = null, line = 1) => { path(points); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); } };
  const ellipse = (x, y, rx, ry, fill) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
  const linear = (x, y, xx, yy, stops) => { const g = ctx.createLinearGradient(x, y, xx, yy); stops.forEach(([at, c]) => g.addColorStop(at, c)); return g; };
  const glow = (x, y, r, color) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  const line = (points, color, width = 1) => { ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };
  const round = (x, y, w, h, r, fill) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); };
  const ring = (x, y, rx, ry, color, width = 1, start = 0, end = Math.PI * 2) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, start, end); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };

  function leaf(x, y, size, angle, tint = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-size * .5, -size * .45, -size * .4, -size, 0, -size * 1.4); ctx.bezierCurveTo(size * .5, -size, size * .5, -size * .3, 0, 0);
    ctx.fillStyle = linear(-size * .4, 0, size * .4, 0, [[0, '#122d2c'], [.48, tint ? '#6d9580' : '#406f61'], [.51, '#244a42'], [1, '#173f3b']]);
    ctx.fill(); line([[0, 0], [0, -size * 1.2]], '#a9cda12b', .5); ctx.restore();
  }
  function plant(x, y, size, index) {
    ellipse(x + 3, y + size * .18, size * 1.2, size * .4, '#020c10a0');
    for (let i = 0; i < 9; i++) leaf(x, y, size * (.5 + random() * .5), (i / 9 * Math.PI * 2) - .7, (index + i) % 4 === 0);
    ellipse(x - 1, y - 1, 2, 2, '#8da886');
  }
  if (kind === 'deck') {
    // Bake a moulded, chamfered slab in neutral values; the live stage tints
    // it once. Its edge and shadow follow the same outline as the mesh frame.
    // Each body has a different bevel width and softbox reflection.
    const profiles = {
      klassik: [9, 28], beginner: [16, 20], expert: [6, 44], mathe: [5, 12],
      wissen: [12, 14], memo: [11, 24], sequenz: [14, 33], stroop: [8, 21],
      fokus: [13, 39], chaos: [10, 25],
    };
    const [bevel, reflection] = profiles[mode] || profiles.klassik;
    const image = ctx.createImageData(canvas.width, canvas.height);
    const distance = (x, y) => {
      const dx = Math.abs(x - 192) - 187, dy = Math.abs(y - 251.5) - 239.5;
      return Math.max(dx, dy, (dx + dy + 20) / Math.SQRT2);
    };
    for (let row = 0; row < canvas.height; row++) {
      for (let col = 0; col < canvas.width; col++) {
        const x = (col + .5) / 2, y = (row + .5) / 2;
        const d = distance(x, y), side = distance(x, y - 6);
        let value = 0, alpha = 1;
        if (d <= 0) {
          const slope = Math.max(0, 1 + d / bevel);
          const nx = distance(x + .5, y) - distance(x - .5, y);
          const ny = distance(x, y + .5) - distance(x, y - .5);
          const incidence = -(nx * .48 + ny * .72);
          const softbox = Math.exp(-(((x - 70) / 166) ** 2 + ((y - 48) / 250) ** 2));
          value = 177 - y * .065 + reflection * softbox + 63 * incidence * slope;
        } else if (side <= 0) {
          value = 86 - 18 * Math.min(1, d / 6);
        } else {
          const shadowDistance = Math.max(0, distance(x - 2, y - 10));
          alpha = .37 * Math.exp(-.03 * shadowDistance ** 2);
        }
        const i = (row * canvas.width + col) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
        image.data[i + 3] = 255 * alpha;
      }
    }
    ctx.putImageData(image, 0, 0);
  } else if (kind === 'island') {
    // Seven transparent frames share a camera and light rig. Each garden
    // has its own stone, landmark and six individual planting pockets.
    const [rim, stoneLight, stoneDark, glaze, petals] = [
      ['#b2c8a9', '#77998a', '#2c4951', '#79ab99', '#edb89e'],
      ['#c5d3d5', '#899eaf', '#31445d', '#a8bed2', '#d2c4ea'],
      ['#e1cba5', '#b39b82', '#57474c', '#d2ad79', '#ffe2a0'],
    ][zone];
    ctx.scale(512 / 640, 384 / 480);

    function plinth(x, y, rx, ry, depth) {
      ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
      ctx.fillStyle = linear(-1, -.4, 1, .6, [[0, stoneDark], [.27, stoneLight], [.57, stoneLight], [1, stoneDark]]);
      const drop = depth / ry;
      ctx.beginPath(); ctx.moveTo(-1, 0);
      ctx.bezierCurveTo(-1, 1.33, 1, 1.33, 1, 0);
      ctx.bezierCurveTo(.98, .83 + drop, .53, 1 + drop, 0, 1 + drop);
      ctx.bezierCurveTo(-.56, 1 + drop, -.98, .83 + drop, -1, 0);
      ctx.fill();
      ellipse(0, 0, 1, 1, linear(-.7, -1, .8, 1, [[0, rim], [.49, stoneLight], [1, glaze]]));
      ctx.restore();
    }

    function gem(x, y, h, active) {
      const radius = h * .28;
      ctx.save(); ctx.translate(x, y); ctx.scale(radius, h);
      const left = active ? '#d9ffdc' : '#b4c6bf', core = active ? '#80dcba' : '#819c9c';
      poly([[0,-1],[-1,-.38],[-.65,-.12],[0,0],[.85,-.22],[1,-.55]], core);
      poly([[0,-1],[-1,-.38],[-.12,-.49]], linear(-1,-.3,0,-1,[[0,core],[1,left]]));
      poly([[-1,-.38],[-.12,-.49],[0,0],[-.65,-.12]], linear(-1,-.4,.15,0,[[0,left],[1,core]]));
      poly([[0,-1],[1,-.55],[.85,-.22],[0,0],[-.12,-.49]], linear(-.25,-.9,1,-.1,[[0,core],[.52,'#46696f'],[1,left]]));
      ctx.restore();
    }

    function arch(state) {
      const opening = state / 6;
      // The glass shutters part and the sheltered prism rises into the light.
      for (const side of [-1, 1]) {
        const x = 310 + side * 88;
        const end = x - side * (66 - 57 * opening);
        poly([[x,138],[end,124],[end,228],[x,238]],
          linear(x,130,end,238,[[0,'#8ba69d'],[.47,'#5b7d79'],[1,'#36545a']]));
      }
      const hoop = new Path2D('M222 237 V147 A88 79 0 0 1 398 147 V237');
      ctx.strokeStyle = linear(219,90,405,235,[[0,'#f1e7c7'],[.29,'#99b1a1'],[.68,'#526e6b'],[1,'#b1bca0']]);
      ctx.lineWidth = 19; ctx.stroke(hoop);
      plinth(310, 238, 50, 16, 10);
      gem(310, 232, 63 + 38 * opening, state > 0);
    }

    function mirrors(state) {
      plinth(320, 232, 156, 25, 16);
      for (const [x, y, slope] of [[218, 228, -1], [402, 223, 1]]) {
        ctx.save(); ctx.translate(x, y); ctx.transform(1, slope * .29, 0, 1, 0, 0);
        round(-29, -127, 65, 127, 8, '#435568');
        round(-32, -132, 62, 128, 8, linear(-32,-115,42,-8,[[0,'#e3e3d6'],[.55,stoneLight],[1,stoneDark]]));
        const reflection = state >= (slope < 0 ? 1 : 3) ? '#f0f5e4' : '#a9bec7';
        round(-27, -127, 52, 118, 5, linear(-20,-112,22,-32,[[0,'#547189'],[.42,'#9fb5bb'],[.53,reflection],[.58,'#b6c8c8'],[1,'#566e86']]));
        ctx.restore();
      }
      gem(316, 255, 54 + state * 4, state > 1);
    }

    function sunEngine(state) {
      plinth(320, 242, 82, 25, 18);
      ctx.save(); ctx.translate(320, 162); ctx.rotate(-.27);
      const bronze = linear(-91,-70,84,80,[[0,'#796653'],[.23,'#f9dfa6'],[.48,'#bb9766'],[.8,'#806653'],[1,'#e0c18f']]);
      ring(2, 4, 79, 80, '#625349', 15);
      ring(0, 0, 79, 80, bronze, 13);
      const orb = ctx.createRadialGradient(-12,-19,1,1,0,43);
      orb.addColorStop(0, state === 6 ? '#fff6cf' : '#edcf99');
      orb.addColorStop(.52, state === 6 ? '#f5cb77' : '#b69b74');
      orb.addColorStop(1, '#716357');
      ellipse(0, 0, 30 + state * 2, 30 + state * 2, orb);
      ring(0, 0, 85, 24, bronze, 7, 0, Math.PI);
      ctx.restore();
    }

    const beds = [[141, 263], [496, 255], [192, 290], [444, 285], [260, 304], [374, 303]];
    for (let state = 0; state <= 6; state++) {
      ctx.save(); ctx.translate(state * 640, 0);
      ctx.save(); ctx.translate(326, 403); ctx.scale(1, .13);
      glow(0, 0, 220, '#08142180'); ctx.restore();
      plinth(320, 252, 235, 78, 55);
      if (zone === 0) arch(state);
      else if (zone === 1) mirrors(state);
      else sunEngine(state);
      for (const [i, [x, y]] of beds.entries()) {
        ellipse(x + 2, y + 2, 20, 6, '#29413f60');
        if (i >= state) {
          ellipse(x, y, 15, 4, stoneDark);
          continue;
        }
        leaf(x, y, 20, -.85, 1); leaf(x, y, 23, .62);
        ctx.save(); ctx.translate(x, y - 2);
        for (const turn of [-.6,.6,0]) {
          ctx.save(); ctx.rotate(turn);
          ellipse(0, -13, 7, 14, linear(-7,-8,7,-20,[[0,stoneDark],[.55,petals],[1,'#f6ead3']]));
          ctx.restore();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  } else if (kind === 'garden') {
    ctx.scale(2, 2);
    const [zenith, light, horizon, distance, basin, shore] = [
      ['#35465c', '#f7d8b7', '#b8a89b', '#728b8a', '#3c6567', '#213f49'],
      ['#303f5c', '#e6e9e2', '#9cacc1', '#667f97', '#485e77', '#2c4056'],
      ['#514451', '#ffe3b5', '#c4aa8e', '#a08a7e', '#7b6a63', '#49434a'],
    ][zone];
    ctx.fillStyle = linear(0, 0, 70, 555, [[0, zenith], [.33, horizon], [.68, distance], [1, shore]]);
    ctx.fillRect(0, 0, 420, 560);
    const sunX = [345, 86, 294][zone], sunY = [66, 94, 72][zone], radius = [32, 27, 38][zone];
    glow(sunX, sunY, radius * 2.8, `${light}55`);
    const disc = ctx.createRadialGradient(sunX - 9, sunY - 12, 1, sunX + 1, sunY + 1, radius);
    disc.addColorStop(0, light); disc.addColorStop(.77, `${light}df`); disc.addColorStop(1, `${light}a0`);
    ellipse(sunX, sunY, radius, radius, disc);
    // Bake a perspective view of real height fields. Across each vertical
    // sightline only the next visible slope is painted. Its surface normal
    // catches the low sun; distant slopes fade toward the sky colour.
    function height(x, z) {
      const ridge = Math.sin(z * .45 + x * .26) + .56 * Math.cos(x * .58 - z * .23);
      if (zone === 2) {
        const dune = Math.sin(z * .77 + x * .27 + .65 * Math.cos(x * .45));
        return .72 * ridge + 1.35 * dune + .23 * Math.cos(2.2 * dune - .55);
      }
      const width = zone === 0 ? 2.4 : 1.65;
      const stream = x - 1.75 * Math.sin(z * .32) - .85 * Math.cos(z * .65);
      const banks = 1 - Math.exp(-((stream / width) ** 2));
      const peak = zone === 0 ? .8 : 1.65;
      return -.42 + banks * (1.7 + peak * ridge + .55 * Math.cos(z * .89 - x * .73));
    }

    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const shadow = rgb(shore), rock = rgb(basin), skyColor = rgb(horizon), crest = rgb(distance);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const focal = canvas.width * .91, horizonY = canvas.height * .325;
    for (let col = 0; col < canvas.width; col++) {
      const slopeX = (col - canvas.width * .5) / focal;
      let bottom = canvas.height;
      for (let z = 2.4; z < 64; z *= 1.0055) {
        const x = slopeX * z;
        const ground = height(x, z);
        const water = zone !== 2 && ground < 0;
        const y = horizonY + focal * (3.3 - (water ? 0 : ground)) / z;
        const top = Math.max(0, Math.ceil(y));
        if (top >= bottom) continue;
        const dx = (height(x + .04, z) - ground) / .04;
        const dz = (height(x, z + .04) - ground) / .04;
        const normalLight = (.60 + .55 * dx + .52 * dz) / Math.hypot(1, dx, dz);
        const sun = Math.max(0, Math.min(1, .32 + .63 * normalLight));
        const air = 1 - Math.exp(-z * .046);
        const glint = Math.exp(-((slopeX - (sunX - 210) / 380) ** 2) * 55);
        const color = rock.map((value, i) => {
          const land = shadow[i] + (crest[i] - shadow[i]) * sun;
          const lake = value + (crest[i] - value) * (.25 + glint * .57);
          return (water ? lake : land) * (1 - air) + skyColor[i] * air;
        });
        for (let row = top; row < bottom; row++) {
          const at = (row * canvas.width + col) * 4;
          image.data[at] = color[0]; image.data[at + 1] = color[1]; image.data[at + 2] = color[2];
        }
        bottom = top;
      }
    }
    ctx.putImageData(image, 0, 0);
    // Keep the terraces and light path clear. Fade the regional skyline into
    // the valley, with detail concentrated along the upper edge of the board.
    const skyline = new Image();
    skyline.src = scene;
    await skyline.decode();
    const inset = document.createElement('canvas');
    inset.width = canvas.width;
    inset.height = Math.round(canvas.width * skyline.height / skyline.width);
    const sky = inset.getContext('2d');
    sky.drawImage(skyline, 0, 0, inset.width, inset.height);
    sky.globalCompositeOperation = 'destination-in';
    const haze = sky.createLinearGradient(0, 0, 0, inset.height);
    haze.addColorStop(0, '#fff');
    haze.addColorStop(.55, '#ffffffcf');
    haze.addColorStop(1, '#ffffff00');
    sky.fillStyle = haze;
    sky.fillRect(0, 0, inset.width, inset.height);
    ctx.drawImage(inset, 0, 0, 420, inset.height / 2);
    ctx.fillStyle = linear(0, 0, 0, 560, [[0,'#13224a44'], [.29,'#14204caa'], [.73,'#151c44bb'], [1,'#0c173ebb']]);
    ctx.fillRect(0, 0, 420, 560);
    if (zone !== 0) {
      // A low translucent optical bench seats the four existing 3D rails.
      round(17, 26, 386, 512, 38, '#17253144');
      round(17, 18, 386, 512, 38, linear(18,18,403,530,[[0,'#dae9e324'],[.48,'#d7e6ea10'],[1,'#1c293252']]));
    }
  } else {
    const colors = [['#78efc0', '#183d3c', '#d6fff0'], ['#ffcc76', '#493b2a', '#fff4cf'], ['#c2a2ff', '#352c51', '#f3e8ff']];
    for (let frame = 0; frame < 8; frame++) {
      ctx.save(); ctx.translate(frame * 160, 0);
      const color = colors[Math.floor(frame / 2) % 3], active = frame % 2 === 1;
      const x = 80, y = 80;
      // One coherent light rig: soft contact shadow, ceramic/bronze cradle,
      // explicit refraction planes, upper-left softbox and narrow rim light.
      ellipse(x + 6, 149, 57, 17, '#00000018'); ellipse(x + 4, 146, 46, 12, '#00000055'); ellipse(x + 2, 143, 35, 9, '#020b13ac');
      if (active) glow(x, 125, 77, `${color[0]}38`);
      ellipse(x, 131, 43, 15, '#142632');
      round(37, 122, 86, 10, 3, linear(37, 120, 123, 136, [[0, '#81948c'], [.3, '#41585a'], [1, '#1a303a']]));
      ellipse(x, 122, 43, 13, linear(50, 109, 110, 132, [[0, '#d3d8b8'], [.5, '#7c968c'], [1, '#364f54']]));
      ellipse(x, 121, 37, 10, '#142d35');
      ring(x, 122, 40, 11, '#e3e7ca55', 1.3, Math.PI, Math.PI * 2);
      if (active) { ring(x, 123, 32, 8, color[0], 1.5); glow(x, 110, 48, `${color[0]}2b`); }
      if (frame >= 6) {
        // Launcher / newly grown fern, sharing this same small atlas.
        if (frame === 6) {
          ring(x, 107, 27, 27, '#e7ead580', 2); ring(x, 107, 22, 22, '#78efc080', 1);
          ellipse(x, 107, 19, 19, '#29454c');
          ring(x, 107, 18, 18, '#b7d3c380', 1);
        } else {
          ctx.clearRect(0, 0, 160, 192);
          plant(80, 145, 45, 1);
          for (const [xx, yy] of [[51, 121], [98, 112], [106, 142]]) {
            for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ellipse(xx + Math.cos(a) * 5, yy + Math.sin(a) * 5, 4, 3, '#d6e8b9'); }
            ellipse(xx, yy, 2.5, 2.5, '#efc57a');
          }
        }
      } else {
        const body = [[x, 29], [x + 27, 62], [x + 23, 100], [x, 122], [x - 24, 101], [x - 29, 64]];
        poly(body, color[1], `${color[0]}99`, .8);
        poly([[x, 29], [x + 27, 62], [x + 5, 74], [x - 29, 64]], linear(x - 25, 25, x + 20, 80, [[0, active ? color[2] : color[0]], [1, color[1]]]));
        poly([[x - 29, 64], [x + 5, 74], [x, 122], [x - 24, 101]], linear(50, 68, 85, 114, [[0, color[0]], [.25, active ? color[2] : color[0]], [1, color[1]]]));
        poly([[x + 5, 74], [x + 27, 62], [x + 23, 100], [x, 122]], linear(82, 78, 110, 102, [[0, active ? color[0] : color[1]], [.45, color[1]], [1, color[0]]]));
        poly([[x, 29], [x - 3, 58], [x + 5, 74], [x - 12, 63]], '#effff74d');
        poly([[x - 17, 78], [x + 10, 69], [x + 8, 96], [x - 6, 106]], `${color[0]}42`);
        line([[x - 29, 64], [x, 29], [x + 27, 62]], `${color[2]}d0`, 1.4);
        line([[x - 24, 101], [x - 29, 64], [x + 5, 74], [x, 122]], `${color[2]}90`, .9);
        line([[x + 5, 74], [x + 27, 62], [x + 23, 100]], `${color[0]}60`, .8);
        // Distinct persistent geometry symbols remain readable in both states.
        ctx.fillStyle = active ? color[2] : color[0];
        if (frame < 2) poly([[80, y - 1], [87, y + 8], [80, y + 17], [73, y + 8]], ctx.fillStyle);
        else if (frame < 4) ellipse(80, y + 8, 7, 7, ctx.fillStyle);
        else poly([[80, y], [88, y + 15], [72, y + 15]], ctx.fillStyle);
        if (active) { glow(77, 79, 19, '#ffffff38'); line([[69, 65], [76, 64]], color[2], 1.2); }
      }
      ctx.restore();
    }
  }
  // The ten full-size arcade decks sit behind the live controls. Keep the
  // literal symbols, answers and measurement marks in their sharp DOM layer.
  return { data: canvas.toDataURL('image/webp', kind === 'deck' ? .92 : .94), width: canvas.width, height: canvas.height };
}
