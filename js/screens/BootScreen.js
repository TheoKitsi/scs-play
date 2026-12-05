/* ═══════════════════════════════════════
   SCS Play — Boot Screen
   Animated splash → auth or home.
   ═══════════════════════════════════════ */
import { CONFIG }              from '../config.js';
import { t, setLanguage }      from '../i18n.js';
import { $, $$, setText, localise, showScreen } from '../helpers/dom.js';
import { applyTheme } from '../services/ThemeService.js';
import { EngagementTracker }   from '../helpers/engagementTracker.js';
import app                     from '../appState.js';
import { applyMotionPreference } from '../helpers/perfMode.js';

export function applyLoadedSave() {
  const { save, audio } = app;
  app.colorblind = save.getSetting('colorblind');
  audio.toggle(save.getSetting('sound'));
  audio.toggleMusic(save.getSetting('music'));
  audio.setSfxVolume((save.getSetting('sfxVolume') ?? 80) / 100);
  audio.setMusicVolume((save.getSetting('musicVolume') ?? 70) / 100);
  app.selectedMode = save.getSetting('gameMode') || 'klassik';
  app.selectedPlayType = save.getSetting('playType') || 'blitz';
  if (!CONFIG.MODE_ORDER.includes(app.selectedMode) || !save.isModeUnlocked(app.selectedMode)) app.selectedMode = 'klassik';

  const langSetting = save.getSetting('language') || 'auto';
  if (langSetting === 'auto') {
    const browserLang = (navigator.language || 'de').substring(0, 2);
    setLanguage(browserLang === 'de' ? 'de' : 'en');
  } else {
    setLanguage(langSetting);
  }
  localise(t);
  applyTheme(save.getActiveTheme());
  document.body.classList.add('ad-free');
  applyMotionPreference(save.getSetting('reducedMotion'));
  app.engagement = new EngagementTracker(save);
}

export async function boot(showHome, showAuth, showGarden) {
  const { save, auth, audio } = app;

  showScreen('boot', app);
  $$('[data-brand-scene]').forEach(el => {
    el.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="50 50 412 412"><use href="img/icon-512.svg#brand-mark"/></svg>';
  });
  const progressFill = $('#bootProgressFill');
  const setProgress = (pct) => { if (progressFill) progressFill.style.width = pct + '%'; };

  setText('#bootStatus', t('boot_init'));
  setProgress(10);

  setProgress(20);
  try { await auth.init(); } catch {}
  const arcadeEntry = new URL(location.href).searchParams.get('view') === 'arcade';
  if (!arcadeEntry && !auth.user && !auth.fbReady) {
    try { auth.signInAsGuest(); } catch { /* Local play can still start without persistent storage. */ }
  }
  setText('#bootStatus', t('boot_audio'));
  setProgress(40);

  setText('#bootStatus', t('boot_sync'));
  setProgress(60);
  try { await save.load(); } catch {}
  setProgress(80);

  applyLoadedSave();

  /* Assign random avatar on first run */
  const currentAvatar = save.getAvatar();
  if (!currentAvatar.icon || (currentAvatar.icon === 'circle' && currentAvatar.colorIndex === 0 && !save.data.avatar)) {
    const icons = CONFIG.AVATAR_ICONS;
    const randomIcon = icons[Math.floor(Math.random() * icons.length)];
    const randomCI = Math.floor(Math.random() * CONFIG.AVATAR_COLORS_INDICES.length);
    await save.setAvatar(randomIcon, randomCI);
  }

  setProgress(100);
  setText('#bootStatus', t('boot_ready'));
  if (typeof audio.bootJingle === 'function') audio.bootJingle();

  /* The APK already serves offline assets and updates them as a unit. */
  if ('serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  /* Ready means ready: no decorative minimum wait before the next screen. */
  if (!arcadeEntry && (auth.user || !auth.fbReady)) {
    await showGarden();
  } else if (auth.user) {
    showHome();
  } else {
    showAuth();
  }
}
