/* ═══════════════════════════════════════
   SCS Play — Input (Swipe + Tap + Trail)
   Beginner(4) / Expert(8) / Ultra(12) dirs
   Tap-to-corner: tap a corner to answer
   ═══════════════════════════════════════ */
import { CONFIG } from './config.js';

/* ─── Corner hit-test padding (px) for fat-finger tolerance ─── */
const TAP_HIT_PADDING = 22;
const FOCUS_GLYPH = { left: '←', right: '→', up: '↑', down: '↓' };
const OFFSET_DECK_MODES = new Set(['klassik', 'mathe', 'memo', 'wissen']);
const DECK_ANGLE_MARGIN = 2 * Math.PI / 180; // Require a two-degree lead over the next intersected pad.
function fingerIn(list, id) {
  for (let i=0;i<list.length;i++) if (list[i].identifier === id) return list[i];
}

export class SwipeHandler {
  constructor(el, mode = 'beginner') {
    this.el = el;
    this.mode = mode;
    this.onSwipe = null;
    this.onCornerTap = null;   /* (dir, timestamp) — tapped a corner */
    this.onSwipeRejected = null; /* () — swipe fell in dead zone */
    this.onGestureStart = null; /* () => current stimulus id */
    this.onTrailStart = null;
    this.onTrailMove  = null;
    this.onTrailEnd   = null;

    this._sx = 0; this._sy = 0; this._st = 0;
    this._active = false;
    this._bound = false;
    this._isTouch = false;
    this._lastTouchEnd = -Infinity;

    this._onStart = this._start.bind(this);
    this._onMove  = this._move.bind(this);
    this._onEnd   = this._end.bind(this);
    this._onCancel = this._cancel.bind(this);
    this._onMouseLeave = () => { if (!this._isTouch) this._cancel(); };
    this._onKeyDown = this._keyDown.bind(this);
    this._onAccessibleClick = this._accessibleClick.bind(this);
    this._invalidateGeometry = () => { this._hitRects = null; this._previewDrop(null); };
    this._invalidateGeometry();
  }

  setMode(m) { this.mode = m; this.invalidateGeometry(); }

  invalidateGeometry() { this._invalidateGeometry(); }

  /* Read the stationary targets before trail/feedback writes, not at touchend. */
  _cacheGeometry() {
    if (this._hitRects) return;
    this._hitRects = [...this.el.querySelectorAll('.corner-shape')]
      .filter(el => el.offsetParent !== null && (el.hasChildNodes() || el.dataset.value))
      .map(el => ({ dir: el.dataset.dir, rect: el.getBoundingClientRect() }));
    this._deckBelow = false;
    if (OFFSET_DECK_MODES.has(this.mode) && this._hitRects.length === 4) {
      const center = this.el.querySelector('#centerPlatform')?.getBoundingClientRect();
      this._deckBelow = !!center && this._hitRects.every(({ rect }) =>
        rect.top + rect.height / 2 > center.top + center.height / 2);
    }
  }

  bind() {
    if (this._bound) return;
    this.el.addEventListener('touchstart', this._onStart, { passive: true });
    this.el.addEventListener('touchmove',  this._onMove,  { passive: true });
    this.el.addEventListener('touchend',   this._onEnd,   { passive: true });
    this.el.addEventListener('touchcancel', this._onCancel, { passive: true });
    this.el.addEventListener('mousedown',  this._onStart, { passive: true });
    this.el.addEventListener('mousemove',  this._onMove,  { passive: true });
    this.el.addEventListener('mouseup',    this._onEnd,   { passive: true });
    this.el.addEventListener('mouseleave', this._onMouseLeave);
    window.addEventListener('keydown', this._onKeyDown);
    this.el.addEventListener('click', this._onAccessibleClick);
    window.addEventListener('resize', this._invalidateGeometry, { passive: true });
    window.addEventListener('orientationchange', this._invalidateGeometry, { passive: true });
    window.addEventListener('scroll', this._invalidateGeometry, { passive: true, capture: true });
    this.invalidateGeometry();
    this._bound = true;
  }

  unbind() {
    this.el.removeEventListener('touchstart', this._onStart);
    this.el.removeEventListener('touchmove',  this._onMove);
    this.el.removeEventListener('touchend',   this._onEnd);
    this.el.removeEventListener('touchcancel', this._onCancel);
    this.el.removeEventListener('mousedown',  this._onStart);
    this.el.removeEventListener('mousemove',  this._onMove);
    this.el.removeEventListener('mouseup',    this._onEnd);
    this.el.removeEventListener('mouseleave', this._onMouseLeave);
    window.removeEventListener('keydown', this._onKeyDown);
    this.el.removeEventListener('click', this._onAccessibleClick);
    window.removeEventListener('resize', this._invalidateGeometry);
    window.removeEventListener('orientationchange', this._invalidateGeometry);
    window.removeEventListener('scroll', this._invalidateGeometry, true);
    this.invalidateGeometry();
    this._bound = false;
    this._cancel();
  }

  _keyDown(e) {
    if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target;
    if (!(target instanceof Element) || document.querySelector('[aria-modal="true"].active') ||
        (target !== document.body && !this.el.contains(target)) ||
        target.isContentEditable || target.closest('[inert], [role="dialog"], input, select, textarea, a')) return;
    const button = target.closest('button');
    if (button && !button.matches('.corner-shape, #centerPlatform') &&
        !(this.mode === 'fokus' && button.id === 'btnPause')) return;
    const directions = {
      Numpad7: 'ul', Numpad8: 'up', Numpad9: 'ur',
      Numpad4: 'left', Numpad6: 'right',
      Numpad1: 'dl', Numpad2: 'down', Numpad3: 'dr',
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      KeyQ: 'ul', KeyE: 'ur', KeyZ: 'dl', KeyC: 'dr',
      KeyR: 'ene', KeyT: 'nnw', KeyF: 'wsw', KeyV: 'sse'
    };
    let direction = directions[e.code];
    if (!direction) return;
    if (this.mode === 'fokus' && e.code.startsWith('Arrow')) {
      direction = this._focusPad(direction);
      if (!direction) return;
    } else if (this.mode !== 'expert' && this.mode !== 'ultra' && ['up', 'down', 'left', 'right'].includes(direction)) {
      direction = { up: 'ul', right: 'ur', down: 'dr', left: 'dl' }[direction];
    }
    if (this.mode !== 'ultra' && ['ene', 'nnw', 'wsw', 'sse'].includes(direction)) return;
    e.preventDefault();
    const stimulusId = this.onGestureStart ? this.onGestureStart() : undefined;
    if (this.onSwipe) this.onSwipe(direction, performance.now(), stimulusId);
  }

  _accessibleClick(e) {
    if (e.detail !== 0) return;
    const corner = e.target.closest('.corner-shape');
    const stimulusId = this.onGestureStart ? this.onGestureStart() : undefined;
    if (corner && this.onCornerTap) {
      this.onCornerTap(corner.dataset.dir, performance.now(), stimulusId);
    }
  }

  _start(e) {
    if (this._active) return;
    const control = e.target?.closest?.('button, input, select, a, [role="dialog"]');
    if (control && !control.matches('.corner-shape, #centerPlatform')) return;
    if (!e.touches && ((e.button ?? 0) !== 0 || e.sourceCapabilities?.firesTouchEvents ||
        (!e.sourceCapabilities && performance.now() - this._lastTouchEnd < 400))) return;
    this._isTouch = Boolean(e.touches);
    const p = e.changedTouches?.[0] || e.touches?.[0] || e;
    this._finger = p.identifier;
    this._sx = p.clientX;
    this._sy = p.clientY;
    this._st = performance.now();
    this._gestureStimulusId = this.onGestureStart ? this.onGestureStart() : undefined;
    this._active = true;
    this._cacheGeometry();
    if (this.onTrailStart) this.onTrailStart(p.clientX, p.clientY);
  }

  _move(e) {
    if (!this._active) return;
    if (this._isTouch !== Boolean(e.touches)) return;
    const p = e.touches ? fingerIn(e.touches,this._finger) : e;
    if (!p) return;
    const dragging = Math.hypot(p.clientX - this._sx, p.clientY - this._sy) >= CONFIG.SWIPE_MIN_DISTANCE;
    this._previewDrop(dragging ? this._hitTestCorner(p.clientX, p.clientY, 0) : null);
    if (this.onTrailMove) this.onTrailMove(p.clientX, p.clientY);
  }

  _end(e) {
    if (this._isTouch !== Boolean(e.changedTouches)) return;
    if (!this._active) return;
    const p = e.changedTouches ? fingerIn(e.changedTouches,this._finger) : e;
    if (!p) return;
    this._previewDrop(null);
    this._active = false;
    const dx = p.clientX - this._sx;
    const dy = p.clientY - this._sy;
    const dt = performance.now() - this._st;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (e.changedTouches) {
      this._lastTouchEnd = performance.now();
      this._isTouch = false;
    }

    // Dropping on a key is an explicit choice, not a directional flick. Slow
    // drops still carry the original stimulus token; a later task rejects it.
    const tap = dist < CONFIG.SWIPE_MIN_DISTANCE;
    const cornerHit = this.onCornerTap ? this._hitTestCorner(p.clientX, p.clientY, tap ? TAP_HIT_PADDING : 0) : null;
    if (dt > CONFIG.SWIPE_MAX_TIME && (tap || !cornerHit)) {
      if (this.onTrailEnd) this.onTrailEnd();
      return;
    }

    /* ── Velocity gate (v22): reject slow drags even if distance is sufficient ── */
    const velocity = dist / dt; // px/ms
    const minVelocity = CONFIG.SWIPE_MIN_VELOCITY || 0.3; // px/ms

    /* ── Tap gesture (no significant movement) ── */
    if (tap) {
      if (this.onTrailEnd) this.onTrailEnd();
      if (cornerHit) this.onCornerTap(cornerHit, performance.now(), this._gestureStimulusId);
      return;
    }

    /* ── Swipe gesture ── */
    const dir = cornerHit || ((velocity >= minVelocity) ? this._classify(dx, dy) : null);
    if (dir && this.onSwipe) {
      this.onSwipe(dir, performance.now(), this._gestureStimulusId);
    } else {
      if (!dir && this.onSwipeRejected) this.onSwipeRejected();
      if (this.onTrailEnd) this.onTrailEnd();
    }
  }

  _cancel(e) {
    if (!this._active) return;
    if (e?.changedTouches && !fingerIn(e.changedTouches,this._finger)) return;
    this._previewDrop(null);
    this._active = false;
    this._isTouch = false;
    this._gestureStimulusId = undefined;
    if (this.onTrailEnd) this.onTrailEnd();
  }

  // Only the key under the player's finger is marked, never the expected one.
  _previewDrop(dir) {
    if ((this._dropTarget?.dataset.dir ?? null) === dir) return;
    this._dropTarget?.classList.remove('drag-over');
    this._dropTarget = dir ? this.el.querySelector(`.corner-shape[data-dir="${dir}"]`) : null;
    this._dropTarget?.classList.add('drag-over');
  }

  /* ─── Hit-test visible corner shapes ─── */
  _hitTestCorner(x, y, padding = TAP_HIT_PADDING) {
    this._cacheGeometry();
    let nearest = null, best = Infinity;
    for (const { dir, rect: r } of this._hitRects) {
      const dx = Math.max(r.left-x,0,x-r.right), dy = Math.max(r.top-y,0,y-r.bottom);
      if (!dx && !dy) return dir; // An actual button beats another button's padding.
      const dist = dx*dx + dy*dy;
      if (dist <= padding**2 && dist < best) { best = dist; nearest = dir; }
    }
    return nearest;
  }

  _focusPad(direction) {
    return this.el.querySelector(`.corner-shape[data-content="fokus"][data-value="${FOCUS_GLYPH[direction]}"]`)?.dataset.dir;
  }

  _aimAtDeck(dx, dy) {
    let best = Infinity, next = Infinity, choice = null;
    for (const { dir, rect } of this._hitRects) {
      const x = rect.left + rect.width / 2 - this._sx;
      const y = rect.top + rect.height / 2 - this._sy;
      if (Math.abs(x) <= rect.width / 2 && Math.abs(y) <= rect.height / 2) continue;
      const forward = dx * x + dy * y;
      const cross = Math.abs(dx * y - dy * x);
      // The forward ray must reach the rectangle. Both rows can pass this
      // test; compare angles to their centers, independent of flick length.
      if (forward <= 0 || 2 * cross > Math.abs(dx) * rect.height + Math.abs(dy) * rect.width) continue;
      const error = Math.atan2(cross, forward);
      if (error < best) {
        next = best;
        best = error;
        choice = dir;
      } else {
        next = Math.min(next, error);
      }
    }
    return next - best > DECK_ANGLE_MARGIN ? choice : null;
  }

  /* ─── Classify direction from vector ─── */
  _classify(dx, dy) {
    if (this.mode === 'fokus') {
      if (Math.abs(dx) === Math.abs(dy)) return null;
      if (Math.abs(dx) > Math.abs(dy)) return this._focusPad(dx > 0 ? 'right' : 'left');
      return this._focusPad(dy > 0 ? 'down' : 'up');
    }
    if (this._deckBelow) return this._aimAtDeck(dx, dy);
    const angle = Math.atan2(-dy, dx) * (180 / Math.PI);

    if (this.mode === 'ultra') {
      /* 12 directions — 30° sectors; keep a tiny boundary guard */
      const DEAD = 2;
      const norm = (((angle + 15) % 30) + 30) % 30;
      if (norm < DEAD || norm > (30 - DEAD)) return null;
      if (angle >= -15    && angle < 15)     return 'right';
      if (angle >= 15     && angle < 45)     return 'ene';
      if (angle >= 45     && angle < 75)     return 'ur';
      if (angle >= 75     && angle < 105)    return 'up';
      if (angle >= 105    && angle < 135)    return 'nnw';
      if (angle >= 135    && angle < 165)    return 'ul';
      if (angle >= 165    || angle < -165)   return 'left';
      if (angle >= -165   && angle < -135)   return 'wsw';
      if (angle >= -135   && angle < -105)   return 'dl';
      if (angle >= -105   && angle < -75)    return 'down';
      if (angle >= -75    && angle < -45)    return 'sse';
      if (angle >= -45    && angle < -15)    return 'dr';
      return 'right';
    }

    if (this.mode === 'expert') {
      /* 8 directions — 45° sectors; minimal dead zone for reliable input */
      const DEAD = 1;
      const norm = (((angle + 22.5) % 45) + 45) % 45;
      if (norm < DEAD || norm > (45 - DEAD)) return null;
      if (angle >= -22.5  && angle <  22.5)  return 'right';
      if (angle >=  22.5  && angle <  67.5)  return 'ur';
      if (angle >=  67.5  && angle < 112.5)  return 'up';
      if (angle >= 112.5  && angle < 157.5)  return 'ul';
      if (angle >= 157.5  || angle < -157.5) return 'left';
      if (angle >= -157.5 && angle < -112.5) return 'dl';
      if (angle >= -112.5 && angle < -67.5)  return 'down';
      if (angle >= -67.5  && angle < -22.5)  return 'dr';
      return 'right';
    }

    /* Beginner / Klassik / Mathe / Worte / Memo — 4 quadrants; no boundary rejection */
    const DEAD = 0;
    const absAngle = Math.abs(angle);
    if (absAngle < DEAD || absAngle > (180 - DEAD) || Math.abs(absAngle - 90) < DEAD) return null;
    if (angle >= 0   && angle < 90)   return 'ur';
    if (angle >= 90  && angle <= 180) return 'ul';
    if (angle >= -180 && angle < -90) return 'dl';
    if (angle >= -90 && angle < 0)    return 'dr';
    return 'ur';
  }
}
