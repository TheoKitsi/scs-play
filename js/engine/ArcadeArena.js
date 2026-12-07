import Phaser from 'phaser';
import { arenaWorld } from '../renderers/arenaWorld.js';
import { destroyArenaGame, renderSurface } from './renderSurface.js';
import { createStudioMaterial, preloadStudioMaterial } from './studioMaterial.js';

/* Hybrid engine stage: Phaser draws reading surfaces, memory cards, earned
   energy and sequence flashes. The DOM owns task faces, contact feedback and
   stationary input rectangles. No question, answer or RNG data is accepted. */
const palette = { floor: 0x142939, mint: 0x9befcc, gold: 0xffd58c };
const STEPS = { calm: 0, flow: 1, charged: 2, surge: 3, fever: 4 };
// Static instrument finishes only. No question, covered symbol or next answer.
// Only reading surfaces and memory cards need a body behind the content.
const STATIONS = {
  mathe: { keyRadius: 7, faceRadius: 11, keyDepth: 7, faceDepth: 9, finish: 'slate', roughness: .72, metallic: .04 },
  wissen: { keyRadius: 12, faceRadius: 22, keyDepth: 8, faceDepth: 10, finish: 'slate', roughness: .72, metallic: .04 },
  memo: { keyRadius: 10, faceRadius: 19, keyDepth: 12, faceDepth: 12, finish: 'satin', roughness: .48, metallic: .18 },
};
function bevelTint(floor, rim) {
  const channel = shift => Math.round(((floor >> shift) & 255) * .84 + ((rim >> shift) & 255) * .16);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
const deckTint = (floor, liftBy) => {
  const lift = shift => Math.min(255, ((floor >> shift) & 255) + liftBy);
  return (lift(16) << 16) | (lift(8) << 8) | lift(0);
};

function themePalette(root) {
  // Read once at mount, not in an answer/frame callback. Themes affect neutral
  // architecture only; exact task palettes and success colours stay intact.
  const surface = getComputedStyle(root).getPropertyValue('--surface').trim();
  return { ...palette, floor: /^#[\da-f]{6}$/i.test(surface) ? Number.parseInt(surface.slice(1), 16) : palette.floor };
}

class ArcadeScene extends Phaser.Scene {
  constructor(owner) { super('arcade-world'); this.owner = owner; this.clock = 0; this.lastFlash = null; this.acceptedHits = 0; }

  preload() {
    if (STATIONS[this.owner.world.id]) preloadStudioMaterial(this);
  }

  create() {
    this.energy = this.add.graphics().setDepth(1);
    this.response = this.add.graphics();
    if (STATIONS[this.owner.world.id]) this.solid = createStudioMaterial(this, ready => {
      if (ready) this.owner.root.dataset.arenaSolid = 'mesh-ggx';
      else delete this.owner.root.dataset.arenaSolid;
    });
    this.owner.boot(this);
  }

  redraw() {
    const { geometry: geo, world, energy, phase, palette } = this.owner;
    if (!geo || !this.energy) return;
    const { center: c, targets, width } = geo;
    if (this.solid) {
      if (this.solidGeometry !== geo) {
        const { keyRadius, faceRadius, keyDepth, faceDepth, finish, roughness, metallic } = STATIONS[world.id];
        const station = (t, radius, depth, color) => ({
          kind: 'station', x: t.x, y: t.y, w: t.w, h: t.h,
          r: Math.min(t.w / 2, t.h / 2, radius), z: depth, color, finish, roughness, metallic,
        });
        this.solid.setObjects([
          ...targets.map(t => station(t, keyRadius, keyDepth, deckTint(palette.floor, 28))),
          station(c, faceRadius, faceDepth, this.owner.deckColor),
        ]);
        this.solidGeometry = geo;
      }
      this.solid.setEnabled(this.owner.tier === 'high');
      this.solid.setLight(geo.width * .2, geo.height * .2, 220, 1.5);
    }
    this.energy.clear();
    const level = STEPS[energy];
    if (level) {
      const span = level * 10;
      this.energy.fillStyle(phase === 'fever' ? palette.gold : palette.mint, .85);
      for (const x of [6, width - 9]) this.energy.fillRoundedRect(x, c.y - span / 2, 3, span, 1.5);
    }
  }

  hit(direction) {
    const t = this.owner.geometry?.targets.find(t => t.dir === direction);
    if (!t || !this.owner.live) return;
    this.acceptedHits++;
  }

  update(_time, delta) {
    if (!this.owner.live) return;
    this.clock += Math.min(delta, 75) / 1000;
    if (!this.lastFlash) return;
    const g = this.response.clear();
    const flash = this.lastFlash;
    if (this.clock >= flash.until) this.lastFlash = null;
    else {
      const { x, y, w, h } = flash.target;
      g.lineStyle(3, 0xe8fff2, 0.9);
      g.strokeRoundedRect(x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16, 15);
    }
  }
}

export function createArcadeArena(root, mode, onContextLost, depthEnabled = false) {
  const layer = document.createElement('div');
  layer.className = 'arcade-engine-layer'; layer.setAttribute('aria-hidden', 'true');
  root.prepend(layer);
  let scene = null, game = null, destroyed = false, resizeFrame = 0;
  let startupTimer = null;
  let renderedFrames = 0;
  let directions = [], energy = 'calm', phase = 'calm', live = false, geometry = null;
  let depthFrame = 0, depthX = 0, depthY = 0;
  const listeners = new AbortController();
  const world = arenaWorld(mode);
  const palette = themePalette(root);
  const metal = Number.parseInt(world.metal.slice(1), 16);
  // An equipped theme owns the enamel wash; its mode can still be recognised
  // from the metal fittings and the silhouette of the receiver.
  const themed = [...document.body.classList].some(name => name.startsWith('theme-') && name !== 'theme-default');
  const enamel = deckTint(palette.floor, 16);
  const owner = {
    root, world, live, energy, phase, geometry, tier: document.body.dataset.perfMode || 'high',
    palette, deckColor: themed ? enamel : bevelTint(enamel, metal),
    reduced: document.body.hasAttribute('data-reduced-motion'),
    boot(value) {
      if (destroyed) return;
      clearTimeout(startupTimer); startupTimer = null;
      scene = value; root.dataset.arcadeEngine = 'ready';
      root.dataset.arenaMaterial = owner.world.id;
      measure();
      scene.redraw();
      if (!live || document.hidden) game.loop.sleep();
    },
  };

  // The arcade simulation owns its own timers. Static architecture needs no
  // continuous engine loop; wake only for a changed scene or bounded feedback.
  function requestRender() {
    if (destroyed || !scene || !live || document.hidden || game.loop.running) return;
    game.loop.resetDelta();
    game.loop.wake();
  }

  function measure() {
    resizeFrame = 0;
    if (destroyed || !root.classList.contains('active')) return;
    const box = root.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const rect = el => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, w: r.width, h: r.height };
    };
    const center = root.querySelector('#centerPlatform');
    if (!center) return;
    geometry = { width: box.width, height: box.height, center: rect(center), targets: directions.flatMap(dir => {
      const el = root.querySelector(`.corner-shape[data-dir="${dir}"]`);
      return el?.offsetParent ? [{ dir, ...rect(el) }] : [];
    }) };
    owner.geometry = geometry;
    const size = renderSurface(box.width, box.height, owner.tier, devicePixelRatio);
    if (game?.isBooted && (game.scale.width !== size.width || game.scale.height !== size.height)) game.scale.resize(size.width, size.height);
    scene?.cameras.main.setViewport(0, 0, size.width, size.height).setOrigin(0, 0).setZoom(size.zoom);
    scene?.redraw();
    requestRender();
  }

  function scheduleMeasure() {
    resetDepth();
    if (!resizeFrame && !destroyed) resizeFrame = requestAnimationFrame(measure);
  }

  function activity(value) {
    if (destroyed) return;
    live = Boolean(value) && !document.hidden && root.classList.contains('active'); owner.live = live;
    if (!scene) return;
    if (live) { requestRender(); scheduleMeasure(); }
    else { resetDepth(); scene.lastFlash = null; scene.response.clear(); game.loop.sleep(); }
  }

  function policy() {
    if (destroyed) return;
    resetDepth();
    owner.tier = document.body.dataset.perfMode || 'high';
    owner.reduced = document.body.hasAttribute('data-reduced-motion');
    if (owner.tier !== 'high') scene?.solid?.setEnabled(false);
    scene?.response.clear();
    if (game?.isBooted) game.loop.setFPSLimit(owner.tier === 'low' ? 30 : 60);
    scheduleMeasure();
    requestRender();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true; listeners.abort(); observer.disconnect();
    clearTimeout(startupTimer); startupTimer = null;
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resetDepth();
    scene?.response.clear();
    destroyArenaGame(game);
    live = false; owner.live = false; scene = game = null;
    layer.remove(); delete root.dataset.arcadeEngine; delete root.dataset.arenaMaterial;
    delete root.dataset.arenaSolid;
  }

  const observer = new ResizeObserver(scheduleMeasure); observer.observe(root);
  function resetDepth() {
    if (depthFrame) cancelAnimationFrame(depthFrame);
    depthFrame = 0;
    if (scene && (scene.energy.x || scene.energy.y)) {
      layer.style.removeProperty('--field-x');
      layer.style.removeProperty('--field-y');
      scene.energy.setPosition(0, 0);
      scene.solid?.setLight((geometry?.width || 0) * .2, (geometry?.height || 0) * .2, 220, 1.5);
      requestRender();
    }
  }
  root.addEventListener('pointermove', event => {
    if (!depthEnabled || !live || owner.reduced || owner.tier !== 'high' || event.isPrimary === false || !geometry) return;
    depthX = Math.max(-4, Math.min(4, (event.clientX / geometry.width * 2 - 1) * 4));
    depthY = Math.max(-3, Math.min(3, (event.clientY / geometry.height * 2 - 1) * 3));
    if (!depthFrame) depthFrame = requestAnimationFrame(() => {
      depthFrame = 0;
      if (scene && live) {
        layer.style.setProperty('--field-x', `${depthX}px`);
        layer.style.setProperty('--field-y', `${depthY}px`);
        scene.energy.setPosition(depthX, depthY);
        scene.solid?.setLight(geometry.width * .3 + depthX * 30, geometry.height * .25 + depthY * 30, 140, 1.2);
        requestRender();
      }
    });
  }, { signal: listeners.signal, passive: true });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) root.addEventListener(type, resetDepth, { signal: listeners.signal, passive: true });
  window.addEventListener('scs:arenadepth', ({ detail }) => { depthEnabled = detail.enabled; resetDepth(); }, { signal: listeners.signal });
  for (const type of ['resize', 'orientationchange']) window.addEventListener(type, scheduleMeasure, { signal: listeners.signal, passive: true });
  for (const type of ['scs:motionpreference', 'scs:perftier']) window.addEventListener(type, policy, { signal: listeners.signal });
  window.addEventListener('scs:screenchange', ({ detail }) => {
    if (detail.id !== 'game') activity(false);
    if (['home', 'hub', 'auth', 'prism', 'results'].includes(detail.id)) destroy();
  }, { signal: listeners.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) activity(false); }, { signal: listeners.signal });
  const box = root.getBoundingClientRect();
  const size = renderSurface(box.width || innerWidth, box.height || innerHeight, owner.tier, devicePixelRatio);
  try {
    root.dataset.arcadeEngine = 'loading';
    // A failed asynchronous GPU boot must also release observers/listeners and
    // leave the fully playable DOM/SVG fallback, not a permanent loading layer.
    startupTimer = setTimeout(destroy, 10000);
    game = new Phaser.Game({ type: Phaser.AUTO, parent: layer, width: size.width, height: size.height,
      transparent: true, banner: false, render: { antialias: true, powerPreference: 'low-power' },
      input: { mouse: false, touch: false, keyboard: false, gamepad: false }, audio: { noAudio: true },
      fps: { target: 60, limit: owner.tier === 'low' ? 30 : 60, smoothStep: false }, scene: [new ArcadeScene(owner)],
      callbacks: { postBoot: instance => {
        instance.events.on(Phaser.Core.Events.POST_RENDER, () => {
          renderedFrames++;
          if (!destroyed && scene && (!live || !scene.lastFlash)) instance.loop.sleep();
        });
        instance.canvas.addEventListener('webglcontextlost', event => {
          event.preventDefault(); activity(false); onContextLost?.(); queueMicrotask(destroy);
        }, { signal: listeners.signal });
      } },
    });
  } catch { destroy(); }

  return {
    setTargets(value) {
      if (directions.length === value.length && directions.every((dir, index) => dir === value[index])) return;
      directions = [...value]; scheduleMeasure();
    },
    setEnergy(value) { if (energy !== value) { energy = value; owner.energy = value; scene?.redraw(); requestRender(); } },
    setPhase(value) { if (phase !== value) { phase = value; owner.phase = value; scene?.redraw(); requestRender(); } },
    setActive: activity,
    clearFeedback() {
      if (scene?.lastFlash) {
        scene.lastFlash = null; scene.response.clear(); requestRender();
      }
    },
    hit(direction) { scene?.hit(direction); },
    flash(direction, duration) {
      const target = geometry?.targets.find(t => t.dir === direction);
      if (scene && target && live) { scene.lastFlash = { target, until: scene.clock + duration / 1000 }; requestRender(); }
    },
    snapshot() { return { mode, backend: game?.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas', ready: Boolean(scene) && !destroyed,
      live, phase, energy, targets: geometry?.targets.length || 0, hits: scene?.acceptedHits || 0, effects: Number(Boolean(scene?.lastFlash)),
      pixels: game?.canvas ? game.canvas.width * game.canvas.height : 0, loopRunning: Boolean(game?.loop.running),
      renderedFrames,
      tier: owner.tier, reduced: owner.reduced, fpsLimit: game?.loop.fpsLimit || 0,
      material: Boolean(scene),
      solid: scene?.solid?.snapshot() || null,
      materialFile: null,
      palette: { ...owner.palette },
      depth: { x: scene?.energy.x || 0, y: scene?.energy.y || 0 }, flash: scene?.lastFlash?.target.dir || null }; },
    destroy,
  };
}
