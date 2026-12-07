/* ═══════════════════════════════════════
   SCS Play — App Orchestrator
   Wires all modules, binds events, boots.
   ═══════════════════════════════════════ */
import { haptic } from './helpers/haptics.js';
import { CONFIG, DEBUG }    from './config.js';
import { t }                from './i18n.js';
import { $, $$, showScreen } from './helpers/dom.js';
import { closeModal }        from './helpers/modal.js';
import { appDialog } from './helpers/appDialog.js';
import { initPerfMode }     from './helpers/perfMode.js';
import { getUnlockLevel }   from './helpers/modeUnlockHelper.js';
import { bindQaHooks, checkOrientation, initBackButton, initErrorBoundary,
         initGestureNavInset, initOfflineIndicator, initOrientationListeners,
         initPwaInstallPrompt, initVisibilityPause, initWakeLock }
                            from './helpers/systemIntegration.js';
import { AudioManager }     from './audio.js';
import { AuthService }      from './auth.js';
import { SaveService }      from './save.js';
import { GameEngine }       from './game/GameEngine.js';
import { shareScore }       from './services/ShareService.js';
import { bindMicroFeedback } from './helpers/microFeedback.js';
import { ModeMastery }      from './game/ModeMastery.js';
import app                  from './appState.js';

/* ─── Screens ─── */
import { applyLoadedSave, boot } from './screens/BootScreen.js';
import { bindAuth }         from './screens/AuthScreen.js';
import { showHome, openModePicker, focusDailyActions, updateModeSelector, updatePlayTypeSelector }
                            from './screens/HomeScreen.js';
import { showStatusToast }  from './services/EffectsService.js';
import { showTutorial, tutorialNext, tutorialPrev, tutorialFinish }
                            from './screens/TutorialScreen.js';
import { showResults, showContinuePrompt, doContinue, declineContinue,
         wasLastGameGood }
                            from './screens/ResultsScreen.js';
import { bindWheel, updateWheelCard }
                            from './screens/WheelScreen.js';

/* ═══════ Perf-mode + a11y baseline (must run before screens render) ═══════ */
initPerfMode();

/* ═══════ Instantiate core services ═══════ */
app.audio = new AudioManager();
app.auth  = new AuthService();
app.save  = new SaveService(app.auth);
app.game  = new GameEngine();
app.mastery = new ModeMastery(app.save);
bindQaHooks();
initWakeLock();
initPwaInstallPrompt();

/* ═══════ Stat tooltips ═══════ */
function _showTooltip(i18nKey, el) {
  showStatusToast(t(i18nKey));
  app.audio.tap();
  if (el) { el.classList.add('stat-tapped'); setTimeout(() => el.classList.remove('stat-tapped'), 300); }
}

function bindStatTooltips() {
  $$('.stat-clickable').forEach(el => {
    el.addEventListener('click', () => { const key = el.dataset.tooltip; if (key) _showTooltip(key, el); });
  });
  $('#xpSection')?.addEventListener('click', () => _showTooltip('tooltip_level'));
  $('#homeLivesBadge')?.addEventListener('click', event => appDialog({
    returnFocus: event.currentTarget,
    title: t('reserve_lives'), message: t('reserve_lives_help'),
    balance: { label: t('lives_balance'), value: `${app.save.getLives()} / ${CONFIG.LIVES_MAX}` },
  }));
}

/* ═══════ Navigation wrappers ═══════ */
let trialReturnMode = null;
let quickSelection = null;
let hubSection = 'play', catalog = new URL(location.href).searchParams.get('view') === 'arcade';
let hubTicket = 0;
let hubOpener = null, profileFromSettings = false;
let catalogOpener = null;
const profileEntry = { avatarSelect: '#btnAvatar', engagementReport: '#btnEngagementReport' };
async function openShelf(load, render, title) {
  const from = app.currentScreen, ticket = ++hubTicket;
  try {
    const screen = await load();
    if (app.currentScreen === from && ticket === hubTicket) render(screen);
  } catch {
    if (app.currentScreen === from && ticket === hubTicket) await appDialog({title:t(title),message:t('error_network')});
  }
}
const showAchievements = () => openShelf(()=>import('./screens/AchievementsScreen.js'),m=>m.showAchievements(),'achievements_short');
const showLeaderboard = () => openShelf(()=>import('./screens/LeaderboardScreen.js'),m=>m.showLeaderboard(),'leaderboard');
function currentDockTab() {
  if (app.currentScreen === 'hub') return hubSection;
  return app.currentScreen === 'prism' && $('#prism').dataset.pwView === 'map' ? 'worlds' : null;
}

// Only a committed dock selection adds an entry. showScreen can then reuse
// that entry, including when a browser Back/Forward restores the same tab.
function pushDockTab(tab) {
  const origin = currentDockTab();
  if (!origin || origin === tab) return;
  const state = { ...history.state };
  if (state.scsTab !== origin) {
    state.scsTab = origin;
    state.scsTabParent = null;
  }
  if (origin === 'worlds' || tab === 'worlds') state.scsWorldMenu = catalog ? 'arcade' : hubSection;
  history.replaceState(state, '', location.href);
  history.pushState({ ...state, scsScreen: tab === 'worlds' ? 'prism' : 'hub',
    scsTab: tab, scsTabParent: origin }, '', location.href);
}

const goHub = async (section = 'play', focusAction = null, dockSelection = false) => {
  const ticket = ++hubTicket, from = app.currentScreen;
  let screen;
  try {
    screen = await import('./screens/PlayHub.js');
  } catch {
    if (ticket !== hubTicket || from !== app.currentScreen) return;
    if (from === 'boot' || from === 'auth') {
      catalog = true; hubSection = section;
      showHome();
    }
    const retry = await appDialog({ title: t('home'), message: t('error_network'),
      confirmLabel: t('retry'), cancelLabel: t('dialog_cancel') });
    if (retry && ticket === hubTicket) {
      // Browsers memoize failed module fetches for the life of the document.
      // Start a fresh document at the requested destination on explicit retry.
      const url = new URL(location.href);
      url.searchParams.delete('prism');
      url.searchParams.set('view', section);
      if (url.href === location.href) location.reload();
      else location.assign(url.href);
    }
    return;
  }
  if (ticket !== hubTicket || from !== app.currentScreen) return;
  if (dockSelection) pushDockTab(section);
  if (history.state?.scsScreen !== 'hub' || history.state?.scsTab !== section) {
    history.replaceState({ ...history.state, scsTab: section, scsTabParent: null }, '', location.href);
  }
  catalog = false; hubSection = section; hubOpener = null;
  screen.showPlayHub(section, (action, last) => {
    hubOpener = action;
    if (action === 'catalog' || action === 'today') {
      catalog = true; catalogOpener = null; showHome();
      if (action === 'catalog') openModePicker(() => goHub(section, action));
      else requestAnimationFrame(() => { if (app.currentScreen === 'home') focusDailyActions(); });
    }
    else if (action === 'worlds') navPrism(null, false, true);
    else if (action === 'garden' || action === 'resume') navPrism(null, true);
    else if (action === 'map') navPrism();
    else if (action === 'play' || action === 'collection') {
      if (action !== section) goHub(action, action, true);
    }
    else if (action === 'records') showLeaderboard();
    else if (action === 'awards') showAchievements();
    else if (action === 'insights') openShelf(() => import('./screens/EngagementReportScreen.js'),
      m => m.showEngagementReport(() => goHub('play')), 'engagement_report_title');
    else if (action === 'looks') navShowStore();
    else if (action === 'settings') navSettings();
    else navStartGame(false, false, null, action === 'replay' ? last : {mode:action,type:'blitz'});
  }, focusAction);
};
const navShowHome  = () => {
  const opener = profileEntry[app.currentScreen];
  if (opener && profileFromSettings) {
    showScreen('settings', app);
    requestAnimationFrame(() => { if (app.currentScreen === 'settings') $(opener)?.focus(); });
    return;
  }
  if (quickSelection) {
    Object.assign(app, quickSelection); quickSelection = null;
    delete $('#game').dataset.quickColors;
    delete $('#game').dataset.hubRound;
  }
  if (trialReturnMode) { app.selectedMode = trialReturnMode; trialReturnMode = null; }
  if (!catalog) return goHub(hubSection, hubOpener);
  showHome();
  requestAnimationFrame(() => {
    if (app.currentScreen !== 'home' || !catalogOpener) return;
    if (catalogOpener === 'btnDaily' && $('#btnDaily').disabled) focusDailyActions();
    else document.getElementById(catalogOpener)?.focus();
  });
};
const navShowAuth  = () => showScreen('auth', app);
let settingsScreen;
function navSettings(fromPause = false) {
  const open = () => {
    if (fromPause && !$('#pauseOverlay').classList.contains('active')) return;
    if (fromPause) closeModal($('#pauseOverlay'), { restoreFocus: false });
    settingsScreen.showSettings(fromPause, navShowHome, reopenPausedGame);
  };
  if (settingsScreen) {
    ++hubTicket;
    return open();
  }
  return openShelf(() => import('./screens/SettingsScreen.js'), screen => {
    screen.bindSettings(navShowHome);
    settingsScreen = screen;
    open();
  }, 'settings');
}
let shopBound = false;
const navShowStore = () => openShelf(()=>import('./screens/StoreScreen.js'),screen=>{
  if (!shopBound) {screen.bindShopTabs();shopBound=true}
  screen.showStore(navShowHome);
},'store');
const navActivateHome = async () => {
  await app.save.load();
  applyLoadedSave();
  await openEntry();
};

function openEntry() {
  const params = new URL(location.href).searchParams;
  const view = params.get('view');
  if (view === 'arcade') {
    catalog = true;
    return showHome();
  }
  if (params.get('prism')) return navPrism(params.get('prism'), true);
  if (view === 'garden') return navPrism(null, true);
  return goHub(view === 'collection' ? 'collection' : 'play');
}

const navShowResults        = (stats, cc) => showResults(stats, cc);
const navShowContinuePrompt = (stats) => showContinuePrompt(stats);
const navShowTutorial       = () => showTutorial();

let gameScreenPromise;
const loadGameScreen = () => gameScreenPromise ||= import('./screens/GameScreen.js').then(async screen => {
  await screen.prepareArenaEngine();
  return screen;
}).catch(error=>{ gameScreenPromise=null; throw error; });

function loadingNotice(label) {
  const status=document.createElement('div');
  status.className='launch-notice'; status.setAttribute('role','status');
  const timer=setTimeout(()=>{status.textContent=label;document.body.appendChild(status)},400);
  const stop=()=>{clearTimeout(timer);status.remove();window.removeEventListener('scs:screenchange',stop)};
  window.addEventListener('scs:screenchange',stop);
  return stop;
}

let prismLoading = false;
const navPrism = async (challengeId = null, play = false, dockSelection = false) => {
  const from = app.currentScreen;
  if (prismLoading || !['home', 'hub', 'boot', 'auth'].includes(from)) return;
  prismLoading = true;
  const ticket = ++hubTicket;
  const entry = from === 'hub' ? $(`#hub [data-action="${hubOpener}"]`) : from === 'home' ? $(play ? '#btnPrismPlay' : '#btnPrism') : null;
  entry?.setAttribute('aria-busy', 'true');
  const hideNotice=loadingNotice(t('enter_garden'));
  try {
    const { openPrism } = await import('./screens/PrismScreen.js');
    if (app.currentScreen === from && ticket === hubTicket) {
      if (dockSelection) pushDockTab('worlds');
      openPrism({ onHome: navShowHome, onHub: section => goHub(section, section, true),
        onQuickColors: () => navStartGame(), challengeId, play });
    }
  } catch {
    if (app.currentScreen === from && ticket === hubTicket) {
      if (from === 'boot' || from === 'auth') navShowHome();
      await appDialog({ title: 'Prism Worlds', message: t('prism_load_error') });
    }
  } finally {
    prismLoading = false; hideNotice(); entry?.removeAttribute('aria-busy');
  }
};

let gameLoading = false;
const navStartGame = async (practice = false, daily = false, trialMode = null, choice = null) => {
  const from = app.currentScreen;
  if (gameLoading || !['home', 'hub', 'results', 'prism', 'leaderboard'].includes(from)) return;
  if ((from === 'hub' || from === 'leaderboard') && (!choice || !app.save.isModeUnlocked(choice.mode) ||
      !['blitz','classic','endless','competition'].includes(choice.type) || (choice.type === 'competition' && !app.save.isCompetitionUnlocked()) ||
      (choice.mode === 'sequenz' && choice.type !== 'endless') || (choice.mode === 'mix' && choice.type !== 'blitz'))) return;
  gameLoading = true;
  const ticket = ++hubTicket;
  let cancelled = false;
  const cancelOnNavigation = ({ detail }) => { if (detail.id !== from) cancelled = true; };
  const cancelOnBrowse = () => { cancelled = true; };
  const modeAtStart = app.selectedMode, typeAtStart = app.selectedPlayType;
  const entry = from === 'hub' ? $(`#hub [data-action="${hubOpener}"]`) : $(from === 'leaderboard' ? '#btnLbPlayNow' : from === 'prism' ? '#pwQuickColors' : from === 'home' ? '#btnPlay' : practice ? '#btnPracticeResult' : '#btnOneMore');
  entry?.setAttribute('aria-busy', 'true');
  const hideNotice=loadingNotice(t('enter_arcade'));
  window.addEventListener('scs:screenchange', cancelOnNavigation);
  if (from === 'home') window.addEventListener('scs:home-explore', cancelOnBrowse);
  try {
    const gameScreen = await loadGameScreen();
    if (from === 'home' && (app.selectedMode !== modeAtStart || app.selectedPlayType !== typeAtStart)) return;
    if (!cancelled && ticket === hubTicket && app.currentScreen === from && !app.gameStarting) {
      if (from === 'prism' || from === 'hub' || from === 'leaderboard') {
        if (from === 'leaderboard' && !entry?.isConnected) return;
        if (from === 'prism' && (!entry?.isConnected || $('#pwDialog.active'))) return;
        quickSelection = { selectedMode: app.selectedMode, selectedPlayType: app.selectedPlayType };
        app.selectedMode = choice?.mode || 'klassik'; app.selectedPlayType = choice?.type || 'blitz';
        $('#game').dataset.hubRound = app.selectedMode;
        if (app.selectedMode === 'klassik') $('#game').dataset.quickColors = '';
      }
      if (trialMode) {
        if (!practice || !$('#heroSlider .hero-slide[data-pos="current"] [data-trial="' + CSS.escape(trialMode) + '"]')) return;
        trialReturnMode = app.selectedMode;
        app.selectedMode = trialMode;
      }
      gameScreen.startGame(practice, daily, navShowTutorial, navShowResults, navShowHome, navShowContinuePrompt);
    }
  } catch {
    if (!cancelled && ticket === hubTicket) await appDialog({ title: 'Prism Arcade', message: t('game_load_error') });
  } finally {
    window.removeEventListener('scs:screenchange', cancelOnNavigation);
    window.removeEventListener('scs:home-explore', cancelOnBrowse);
    hideNotice();
    entry?.removeAttribute('aria-busy');
    gameLoading = false;
  }
};

const navTutorialFinish = async () => {
  const gameScreen = await loadGameScreen();
  tutorialFinish(done => gameScreen.doCountdown(done, () => gameScreen.quitGame(navShowHome)), (practice, daily) => {
    gameScreen.beginGame(practice, daily, navShowResults, navShowHome, navShowContinuePrompt);
  });
};

const withGameScreen = (action) => loadGameScreen().then(action);
const pauseLoadedGame = () => gameScreenPromise?.then(m => m.pauseGame());
const quitLoadedGame = () => gameScreenPromise?.then(m => m.quitGame(navShowHome));
const reopenPausedGame = () => {
  showScreen('game', app);
  withGameScreen(m => m.reopenPauseMenu());
};

function backFromDock(event) {
  const current = currentDockTab();
  const state = history.state;
  const fromCatalog = app.currentScreen === 'home' && state?.scsWorldMenu === 'arcade';
  if (event && (current || fromCatalog) && state?.scsScreen === 'prism' && state.scsTab === 'worlds') {
    catalog = state.scsWorldMenu === 'arcade';
    hubSection = state.scsWorldMenu === 'collection' ? 'collection' : 'play';
    hubOpener = 'worlds';
    navPrism();
    return true;
  }
  if (!current) return false;
  if (event && state?.scsScreen === 'hub' && ['play', 'collection'].includes(state.scsTab)) {
    goHub(state.scsTab, state.scsTab);
    return true;
  }
  if (!event && state?.scsTab === current && state.scsTabParent) {
    history.back();
    return true;
  }
  if (current === 'collection') {
    goHub('play', 'play');
    return true;
  }
  return false;
}

/* ═══════ Bind all events ═══════ */
function bindEvents() {
  const { save, audio } = app;

  bindAuth(navActivateHome);
  window.addEventListener('scs:play-record-mode', ({detail}) => {
    if (app.currentScreen === 'leaderboard') navStartGame(false,false,null,detail);
  });
  bindStatTooltips();
  bindMicroFeedback();

  /* ─ Mode selector ─ */
  $$('.mode-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (!save.isModeUnlocked(mode)) {
        const reqLevel = getUnlockLevel(mode);
        showStatusToast(t('mode_locked_toast', { n: reqLevel }));
        return;
      }
      app.selectedMode = mode;
      save.rememberSetting('gameMode', mode);
      updateModeSelector();
      audio.tap();
    });
  });

  /* ─ Play type selector ─ */
  $$('.play-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const play = btn.dataset.play;
      if (app.selectedMode === 'mix' && play !== 'blitz') {
        showStatusToast(t('mix_blitz_only'));
        return;
      }
      if (play === 'competition' && !save.isCompetitionUnlocked()) {
        showStatusToast(t('play_competition_locked'));
        return;
      }
      /* Sequenz forces endless — block non-endless selection */
      if (app.selectedMode === 'sequenz' && play !== 'endless') {
        showStatusToast(t('sequenz_endless_only'));
        return;
      }
      app.selectedPlayType = play;
      save.rememberSetting('playType', play);
      updatePlayTypeSelector();
      audio.tap();
    });
  });

  /* ─ Primary actions ─ */
  $('#home').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) catalogOpener = button.id || 'btnPlay';
  }, true);
  $('#catalogHub').onclick = () => goHub(hubSection, hubOpener);
  $('#btnPrism')?.addEventListener('click', () => navPrism());
  $('#btnPrismPlay')?.addEventListener('click', () => navPrism(null, true));
  $('#heroSlider')?.addEventListener('click', event => {
    const button = event.target.closest('[data-trial]');
    if (button) navStartGame(true, false, button.dataset.trial);
  });
  $('#btnPlay')?.addEventListener('click',         () => navStartGame(false, false));
  $('#btnDaily')?.addEventListener('click',        () => { if (!save.hasDailyToday()) navStartGame(false, true); });
  $('#btnLeaderboard')?.addEventListener('click',  () => showLeaderboard());
  $('#btnAchievements')?.addEventListener('click', () => showAchievements());
  $('#btnSettings')?.addEventListener('click',     () => navSettings());
  $('#btnStore')?.addEventListener('click',        () => navShowStore());
  $('#btnLogout')?.addEventListener('click',       async () => {
    await app.save.save();
    await app.auth.signOut();
    await app.save.load();
    applyLoadedSave();
    navShowAuth();
  });
  $('#btnInstallPWA')?.addEventListener('click',   () => app.promptInstall());
  window.addEventListener('scs:screenchange', ({ detail: { id, prevScreen } }) => {
    if (profileEntry[id]) {
      profileFromSettings = prevScreen === 'settings';
      $(`#${id} .btn-back-bottom`).textContent = profileFromSettings ? `← ${t('settings')}` : t('nav_back_home');
    }
  });
  $('#btnEngagementReport')?.addEventListener('click', () =>
    openShelf(() => import('./screens/EngagementReportScreen.js'), screen => {
      if (app.game?.paused) {
        screen.showEngagementReport(reopenPausedGame, t('nav_back_game'));
      } else screen.showEngagementReport(() => goHub('play'));
    }, 'engagement_report_title'));

  /* ─ Avatar ─ */
  let avatarSaveBound = false;
  const openAvatar = () => openShelf(() => import('./screens/AvatarScreen.js'), avatarScreen => {
    if (!avatarSaveBound) {
      avatarScreen.bindAvatarSave(navShowHome);
      avatarSaveBound = true;
    }
    avatarScreen.showAvatarSelect();
  }, 'avatar_title');
  $('#btnAvatar')?.addEventListener('click', openAvatar);
  $('#homeAvatar')?.addEventListener('click', openAvatar);

  /* ─ Tutorial ─ */
  $('#btnTutorialNext')?.addEventListener('click', () => tutorialNext(navTutorialFinish));
  $('#btnTutorialPrev')?.addEventListener('click', () => tutorialPrev());
  $('#btnTutorialSkip')?.addEventListener('click', () => navTutorialFinish());

  /* ─ Results & navigation ─ */
  $('#btnHome')?.addEventListener('click',    () => { app.engagement?.trackPostGameAction('home', wasLastGameGood()); navShowHome(); });
  $('#btnOneMore')?.addEventListener('click', () => { app.engagement?.trackPostGameAction('retry', wasLastGameGood()); navStartGame(false, false); });
  $('#btnShare')?.addEventListener('click', event => { app.engagement?.trackPostGameAction('share', wasLastGameGood()); shareScore(app.lastResultStats, showStatusToast, event.currentTarget); });
  $('#btnPracticeResult')?.addEventListener('click', () => {
    const stats = app.lastResultStats;
    if (!stats || app.currentScreen !== 'results' || app.continueStats || !save.isModeUnlocked(stats.mode)) return;
    app.selectedMode = stats.mode;
    navStartGame(true, false);
  });

  /* ─ Game controls ─ */
  $('#btnStopPractice')?.addEventListener('click', () => withGameScreen(m => m.stopPractice(navShowHome)));
  $('#btnPause')?.addEventListener('click',        (e) => { e.stopPropagation(); withGameScreen(m => m.pauseGame()); });
  $('#btnResume')?.addEventListener('click',        () => withGameScreen(m => m.resumeGame()));
  $('#btnPauseRestart')?.addEventListener('click',  () => withGameScreen(m => m.restartGame(navShowTutorial, navShowResults, navShowHome, navShowContinuePrompt)));
  $('#btnPauseSettings')?.addEventListener('click', () => navSettings(true));
  $('#btnPauseQuit')?.addEventListener('click', () => withGameScreen(m => m.quitGame(navShowHome)));

  /* ─ Continue prompt ─ */
  $('#btnResContinueUse')?.addEventListener('click', () => doContinue(cancel => withGameScreen(m => m.resumeContinuedGame(cancel))));
  $('#btnResContinueNo')?.addEventListener('click',  () => declineContinue());
  /* ─ Shop tabs ─ */
  bindWheel();
  window.addEventListener('scs:show-home', navShowHome);
  window.addEventListener('scs:update-wheel-card', updateWheelCard);

  /* ─ Back button fallback ─ */
  $$('.btn-back').forEach(btn => {
    if (!btn.dataset.backBound) {
      btn.dataset.backBound = '1';
      btn.addEventListener('click', () => {
        if (!btn._customBack) navShowHome();
      });
    }
  });

  /* ─ Bottom back buttons (phone-friendly) ─ */
  $$('.btn-back-bottom').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!btn._customBack) navShowHome();
    });
  });

  initOrientationListeners(pauseLoadedGame);
}

/* ═══════ Init ═══════ */
document.addEventListener('DOMContentLoaded', () => {
  // Reload creates a new dialog stack; history must not carry an open sheet
  // into the new root screen (including a reload on the arcade deep link).
  if (history.state?.scsPicker) {
    const state = { ...history.state };
    delete state.scsPicker;
    history.replaceState(state, '', location.href);
  }
  document.querySelectorAll('svg.ui-icon').forEach(icon => {
    if (!icon.hasAttribute('aria-label')) icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
  });
  initGestureNavInset();
  initErrorBoundary(DEBUG);
  /* global-haptics-bound */
  document.addEventListener('click', (e) => {
    const tapTarget = e.target.closest('button, .btn, .mode-card, .play-type-btn, input[type="checkbox"], select, .footer-item, .item-card, .avatar-option');
    /* Gameplay targets own their precisely timed answer feedback. A generic
       menu buzz here would immediately overwrite perfect/bonus impacts. */
    if (tapTarget && !tapTarget.matches('.corner-shape,#centerPlatform')) haptic('tap', app.save);
  });
  bindEvents();
  import('./helpers/pageNavigation.js').then(m => m.installPageNavigation()).catch(() => {});
  boot(openEntry, navShowAuth);
  initOfflineIndicator();
  initVisibilityPause(pauseLoadedGame);
  initBackButton({ pauseGame: pauseLoadedGame, quitGame: quitLoadedGame, showHome: navShowHome,
    backFromSettings: () => settingsScreen?.backFromSettings(), backFromDock });
  checkOrientation();
});
