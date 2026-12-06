const FOCUSABLE = [
  'button:not([disabled]):not([hidden])',
  'a[href], area[href], iframe',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const stack = [];
const isolated = new Set();

// Only the current dialog owns background isolation. An upper sheet may be
// attached to body while its opener is inside a screen (e.g. sharing a win).
function releaseBackground() {
  for (const el of isolated) el.inert = false;
  isolated.clear();
}

function isolateBackground(element) {
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement?.children || []) {
      if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
        sibling.inert = true;
        isolated.add(sibling);
      }
    }
  }
}

function getFocusable(modal) {
  return [...modal.querySelectorAll(FOCUSABLE)].filter(el => {
    const style = getComputedStyle(el);
    return el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert],[hidden],[aria-hidden="true"]') &&
      el.getClientRects().length > 0 && style.visibility !== 'hidden';
  });
}

function topEntry() {
  return stack[stack.length - 1] || null;
}

function handleKeydown(event) {
  const entry = topEntry();
  if (!entry) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    dismissTopModal('escape');
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = getFocusable(entry.element);
  if (!focusable.length) {
    event.preventDefault();
    entry.element.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !entry.element.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !entry.element.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
}

document.addEventListener('keydown', handleKeydown, true);

export function openModal(element, options = {}) {
  if (!element) return false;
  const existing = stack.find(entry => entry.element === element);
  if (existing) return true;

  // WebKit can activate a button without focusing it.
  const returnFocus = options.returnFocus ?? document.activeElement;
  releaseBackground();
  const previous = topEntry();
  if (previous && !previous.element.contains(element)) {
    previous.element.setAttribute('aria-hidden', 'true');
  }

  const entry = {
    element,
    returnFocus,
    onDismiss: options.onDismiss,
    canDismiss: options.canDismiss,
    addedTabIndex: !element.hasAttribute('tabindex'),
  };
  stack.push(entry);

  element.hidden = false;
  element.inert = false;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-hidden', 'false');
  if (entry.addedTabIndex) element.setAttribute('tabindex', '-1');
  element.classList.add('active');
  isolateBackground(element);

  requestAnimationFrame(() => {
    if (topEntry() !== entry) return;
    const initial = options.initialFocus
      ? element.querySelector(options.initialFocus)
      : getFocusable(element)[0];
    (initial && !initial.matches(':disabled') && !initial.closest('[hidden],[inert]') ? initial : element).focus();
  });
  return true;
}

export function closeModal(element, { restoreFocus = true } = {}) {
  const index = stack.findIndex(entry => entry.element === element);
  if (index < 0) {
    element?.classList.remove('active');
    if (element) {
      element.inert = true;
      element.hidden = true;
      element.setAttribute('aria-hidden', 'true');
    }
    return false;
  }

  const wasTop = index === stack.length - 1;
  const [entry] = stack.splice(index, 1);
  releaseBackground();
  element.classList.remove('active');
  element.inert = true;
  element.hidden = true;
  element.setAttribute('aria-hidden', 'true');
  if (entry.addedTabIndex) element.removeAttribute('tabindex');

  const top = topEntry();
  if (top) {
    top.element.setAttribute('aria-hidden', 'false');
    if (!wasTop && element.contains(top.returnFocus)) top.returnFocus = entry.returnFocus;
    isolateBackground(top.element);
  }
  if (restoreFocus) {
    const focusAtClose = document.activeElement;
    requestAnimationFrame(() => {
      if (!wasTop || topEntry() !== top) return;
      // Another control can receive focus before this frame (e.g. the next
      // sequence step after Resume). Don't redirect its pending keypress.
      if (document.activeElement !== focusAtClose && document.activeElement !== document.body) return;
      if (top) {
        if (top.element.contains(entry.returnFocus) && !entry.returnFocus.matches(':disabled') && !entry.returnFocus.closest('[hidden],[inert]')) entry.returnFocus.focus();
        else (getFocusable(top.element)[0] || top.element).focus();
      } else if (!top && entry.returnFocus?.isConnected) {
        entry.returnFocus.focus();
      }
    });
  }
  return true;
}

export function dismissTopModal(reason = 'dismiss') {
  const entry = topEntry();
  if (!entry) return false;
  if (entry.canDismiss && !entry.canDismiss(reason)) return true;
  if (entry.onDismiss) entry.onDismiss(reason);
  else closeModal(entry.element);
  return true;
}
