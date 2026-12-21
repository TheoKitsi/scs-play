// The canvas is shared across levels. Bind one owner per scene, and use the
// visible board rectangle so page changes and GPU density don't shift the ray.
export function bindPrismGesture(canvas, scene) {
  const listeners = new AbortController();
  const options = {signal:listeners.signal};
  const sim = scene.simulation;
  const launch = sim.level.launch;
  let drag = null;
  function point(event) {
    const r = drag.bounds;
    return {x:(event.clientX - r.left) * 420 / r.width, y:(event.clientY - r.top) * 560 / r.height};
  }
  function clear(restore) {
    if (!drag) return;
    const {id, saved} = drag;
    drag = null;
    delete canvas.dataset.aiming;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    if (restore && sim.aim !== saved) scene.setAim(saved);
  }
  const cancel = () => clear(true);
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag || scene.frozen || sim.phase !== 'ready') return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {id:event.pointerId, bounds, saved:sim.aim, moved:false};
    drag.start = point(event);
    drag.thumb = Math.hypot(drag.start.x-launch.x, drag.start.y-launch.y) < 45;
    if (!drag.thumb && drag.start.y < launch.y - 8) scene.setAim(drag.start);
  }, options);

  function track(event) {
    if (event.pointerId !== drag?.id) return;
    if (event.type === 'pointermove' && !(event.buttons & 1)) return cancel();
    const p = point(event);
    const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    const far = Math.hypot(dx,dy) >= Math.max(14, 12 * 420 / drag.bounds.width);
    drag.moved ||= far;
    const inside = p.x >= 0 && p.x <= 420 && p.y >= 0 && p.y <= 560;
    const valid = inside && (drag.thumb ? dy < -4 :
      p.y < launch.y - 8 && Math.hypot(p.x-launch.x, p.y-launch.y) > 24);
    const release = event.type === 'pointerup';
    const fire = far && valid && (!release || event.button === 0);
    if (fire) {
      // Short strokes from the emitter use relative movement, so the exact
      // spot under the thumb doesn't offset the aim. Include the up sample.
      const k = Math.min(180 / Math.max(1,-dy), 176 / Math.max(1,Math.abs(dx)));
      scene.setAim(drag.thumb ? {x:launch.x+dx*k, y:launch.y+dy*k} : p);
    } else if (drag.moved && sim.aim !== drag.saved) {
      scene.setAim(drag.saved);
    }
    if (!release) {
      if (drag.moved) canvas.dataset.aiming = fire ? 'ready' : 'cancel';
      return;
    }
    clear(!inside || (!fire && drag.moved));
    if (fire) scene.fire();
  }
  canvas.addEventListener('pointermove', track, options);
  canvas.addEventListener('pointerup', track, options);
  for (const type of ['lostpointercapture','pointercancel']) {
    canvas.addEventListener(type, event => { if (drag?.id === event.pointerId) cancel(); }, options);
  }
  window.addEventListener('blur', cancel, options);
  window.addEventListener('resize', cancel, options);
  return {
    get active() { return drag !== null; },
    cancel,
    dispose() { listeners.abort(); clear(false); },
  };
}
