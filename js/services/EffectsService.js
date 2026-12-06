import { CONFIG } from '../config.js';

// Menu notices need neither a gameplay renderer nor a particle manager.
export function showStatusToast(text) {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    container.setAttribute('role', 'status');
    document.body.append(container);
    window.addEventListener('scs:screenchange', () => container.replaceChildren());
  }
  const notice = document.createElement('div');
  notice.className = 'achievement-toast';
  notice.classList.toggle('reduced', document.body.hasAttribute('data-reduced-motion'));
  notice.style.setProperty('--toast-dur', `${CONFIG.TOAST_DURATION}ms`);
  notice.style.animationDuration = `${CONFIG.TOAST_DURATION}ms`;
  const label = document.createElement('span');
  label.className = 'toast-text';
  label.textContent = text;
  notice.append(label);
  while (container.childElementCount >= 3) container.firstElementChild.remove();
  container.append(notice);
  const timer = setTimeout(() => notice.remove(), CONFIG.TOAST_DURATION);
  notice.addEventListener('click', () => { clearTimeout(timer); notice.remove(); }, { once: true });
}
