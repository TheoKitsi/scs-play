import { arenaWorld } from '../renderers/arenaWorld.js';
import { arenaEnergy } from './arenaPhase.js';

/* Decoration only. No persistent frame loop or game-engine timers. Optional
   pointer depth coalesces events into one frame and never reads hit geometry. */
let stage = null;
let signal = null;
let scenery = null;
let impulse = null;
let contact = null;
let contactFlight = null;
let confirmationTimer = null;
let listeners = null;
let active = false;
let depthEnabled = false;
let depthListeners = null;
let depthFrame = 0;
let depthX = 0;
let depthY = 0;
let world = arenaWorld('klassik');

function resetDepth() {
  if (depthFrame) cancelAnimationFrame(depthFrame);
  depthFrame = 0;
  depthX = depthY = 0;
  scenery?.style.removeProperty('transform');
}

function pointerDepth(event) {
  if (event.isPrimary === false || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
  depthX = Math.max(-1, Math.min(1, event.clientX / Math.max(1, innerWidth) * 2 - 1)) * 4;
  depthY = Math.max(-1, Math.min(1, event.clientY / Math.max(1, innerHeight) * 2 - 1)) * 3;
  if (!depthFrame) depthFrame = requestAnimationFrame(() => {
    depthFrame = 0;
    if (scenery) scenery.style.transform = `translate3d(${depthX.toFixed(2)}px,${depthY.toFixed(2)}px,0)`;
  });
}

function syncDepth() {
  const enabled = depthEnabled && active && !document.hidden && motionAllowed()
    && document.body.dataset.perfMode === 'high' && stage?.parentElement?.dataset.arcadeEngine !== 'ready';
  if (!enabled) {
    depthListeners?.abort();
    depthListeners = null;
    resetDepth();
  } else if (!depthListeners && stage && scenery) {
    depthListeners = new AbortController();
    const options = { signal: depthListeners.signal, passive: true };
    const field = stage.parentElement;
    field.addEventListener('pointermove', pointerDepth, options);
    for (const type of ['pointerleave', 'pointerup', 'pointercancel']) field.addEventListener(type, resetDepth, options);
    window.addEventListener('resize', resetDepth, options);
  }
}

function motionAllowed() {
  return document.body.dataset.perfMode !== 'low'
    && !document.body.hasAttribute('data-reduced-motion')
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clearConfirmation() {
  clearTimeout(confirmationTimer);
  confirmationTimer = null;
  impulse?.cancel();
  impulse = null;
  contactFlight?.cancel();
  contactFlight = null;
  contact?.remove();
  contact = null;
  stage?.removeAttribute('data-confirmed-direction');
  stage?.removeAttribute('data-impact');
  stage?.classList.remove('resonance-hit');
}

// Capture the visible, already accepted piece before GameScreen recycles the
// centre SVG. The copy is a child of the chosen station (also in DOM fallback).
// Its geometry and solid fills are self-contained: no cloned gradient IDs.
function seatPiece(direction, displacement) {
  const field = stage.parentElement;
  const source = field?.querySelector('#centerShape .material-shape');
  const face = source?.querySelector('[data-material-face]');
  const target = field?.querySelector(`.corner-shape[data-dir="${direction}"]`);
  if (!face || !target) return;

  const copy = source.cloneNode(false);
  copy.removeAttribute('class');
  const surface = face.cloneNode(true);
  surface.removeAttribute('data-material-face');
  copy.append(surface);
  const facets = source.querySelector('[data-cut]');
  if (facets) copy.append(facets.cloneNode(true));

  contact = document.createElement('span');
  contact.className = 'sort-contact';
  contact.setAttribute('aria-hidden', 'true');
  contact.append(copy);
  target.append(contact);
  if (displacement && contact.animate) {
    // Arrive within even the fastest 80 ms successor window. Only the copy
    // moves. With no WAAPI, geometry or motion permission it is already seated.
    contactFlight = contact.animate([
      { transform: `translate(${-displacement.x}px, ${-displacement.y}px) scale(1.34)` },
      { transform: 'scale(.94)', offset: .78 },
      { transform: 'scale(1)' },
    ], { duration: 76, easing: 'cubic-bezier(.15,.55,.3,1)' });
  }
}

function syncActivity() {
  const moving = active && !document.hidden && motionAllowed();
  stage?.toggleAttribute('data-live', moving);
  if (!moving) clearConfirmation();
  syncDepth();
}

function policyChanged() {
  clearConfirmation();
  syncActivity();
}

export const livingArena = {
  configure(mode, depth = false) {
    clearConfirmation();
    resetDepth();
    world = arenaWorld(mode);
    depthEnabled = Boolean(depth);
    const root = document.getElementById('resonanceStage');
    stage = root;
    signal = root?.querySelector('.arena-signal');
    scenery = root?.querySelector('.arena-scenery');
    if (root) {
      root.dataset.world = world.id;
      root.dataset.energy = 'calm';
      root.dataset.phase = 'calm';
      root.parentElement.dataset.arenaMode = world.id;
    }
    syncDepth();
  },

  setDepthEnabled(value) {
    depthEnabled = Boolean(value);
    window.dispatchEvent(new CustomEvent('scs:arenadepth', { detail: { enabled: depthEnabled } }));
    syncDepth();
  },

  setEnergy(streak = 0, fever = false) {
    if (!stage) return;
    const energy = arenaEnergy(world.id, streak, fever);
    if (stage.dataset.energy !== energy) stage.dataset.energy = energy;
  },

  setPhase(phase) {
    if (stage && stage.dataset.phase !== phase) stage.dataset.phase = phase;
  },

  setActive(value) {
    active = Boolean(value);
    if (active && !listeners) {
      stage = document.getElementById('resonanceStage');
      signal = stage?.querySelector('.arena-signal');
      scenery = stage?.querySelector('.arena-scenery');
      if (!stage) return;
      listeners = new AbortController();
      const options = { signal: listeners.signal };
      document.addEventListener('visibilitychange', syncActivity, options);
      window.addEventListener('scs:perftier', policyChanged, options);
      window.addEventListener('scs:motionpreference', policyChanged, options);
    }
    syncActivity();
  },

  /* Coordinates come from the game's existing cached geometry, and are only
     requested on high quality. The impulse is cancelled BEFORE every spawn. */
  confirm(direction, getDisplacement, quality = 'good') {
    clearConfirmation();
    if (!active || !stage || document.hidden || !direction) return;
    stage.dataset.confirmedDirection = direction;
    stage.classList.add('resonance-hit');
    stage.dataset.impact = quality;
    const sort = world.family === 'sort';
    const fallbackSignal = signal?.animate && stage.parentElement?.dataset.arcadeEngine !== 'ready';
    const moving = motionAllowed() && document.body.dataset.perfMode === 'high';
    const point = moving && (sort || fallbackSignal) ? getDisplacement?.() : null;
    const displacement = point && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
    if (sort) seatPiece(direction, displacement);
    if (displacement && fallbackSignal) {
      const angle = Math.atan2(point.y, point.x);
      const animation = signal.animate([
        { transform: `translate3d(0,0,0) rotate(${angle}rad) scaleX(.4)`, opacity: 0 },
        { opacity: .85, offset: .2 },
        { transform: `translate3d(${point.x}px,${point.y}px,0) rotate(${angle}rad) scaleX(1)`, opacity: 0 },
      ], { duration: 70, easing: 'ease-out' });
      impulse = animation;
      animation.onfinish = () => { if (impulse === animation) impulse = null; };
    }
    confirmationTimer = setTimeout(clearConfirmation, 260);
  },

  clearConfirmation,

  reset() {
    active = false;
    syncDepth();
    clearConfirmation();
    stage?.removeAttribute('data-live');
    stage?.removeAttribute('data-energy');
    stage?.removeAttribute('data-world');
    stage?.removeAttribute('data-phase');
    stage?.removeAttribute('data-impact');
    stage?.parentElement?.removeAttribute('data-arena-mode');
    if (scenery) scenery.replaceChildren();
    listeners?.abort();
    listeners = null;
    stage = signal = scenery = null;
  },
};
