/* ═══════════════════════════════════════
   SCS Play — Home Screen
   Mode picker, play type, hero card,
   daily challenge, XP bar, avatar.
   ═══════════════════════════════════════ */
import { CONFIG }           from '../config.js';
import { t, getLanguage }    from '../i18n.js';
import { $, $$, setText, showScreen } from '../helpers/dom.js';
import { getUnlockLevel }   from '../helpers/modeUnlockHelper.js';
import { updateAvatarDisplay } from '../helpers/avatarDisplayHelper.js';
import { applyTheme }       from '../services/ThemeService.js';
import { updateXPBar }      from '../helpers/xpBarHelper.js';
import { checkOnboardingHints } from '../helpers/onboardingHints.js';
import { roundDuration, challengeDay } from '../game/roundRules.js';
import { getOrSeedQuests, countCompleted as questsCompleted } from '../services/DailyQuestService.js';
import { DAILY_REWARD } from '../services/ProgressionService.js';
import { modePreview } from '../renderers/modePreview.js';
import { arenaWorld } from '../renderers/arenaWorld.js';
import { modeArtwork } from '../renderers/modeArtwork.js';
import { icon } from '../renderers/icons.js';
import { prismProgress, prismResumeIndex } from '../services/PrismProgress.js';
import { prismIsland } from '../renderers/prismIsland.js';
import { PRISM_LEVELS } from '../game/prism/levels.js';
import { openModal, closeModal } from '../helpers/modal.js';
import app                   from '../appState.js';

/* ═══════ Hero Carousel State ═══════ */
let carouselIdx = 0;            // current index into MODE_ORDER
let carouselTouchX = null;      // touch start X for swipe
let carouselAnimating = false;  // prevent double-swipe
const SWIPE_THRESHOLD = 40;     // px minimum for swipe

/* ═══════ Daily Countdown Timer ═══════ */
let dailyTimer = null;

function getTimeUntilMidnight() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setUTCHours(24, 0, 0, 0);
  return midnight - now;
}

function formatCountdown(ms) {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
}

function getOrCreateTimerEl() {
  let el = $('#dailyTimer');
  if (!el) {
    const right = document.querySelector('.daily-right');
    if (!right) return null;
    el = document.createElement('span');
    el.className = 'daily-timer';
    el.id = 'dailyTimer';
    right.appendChild(el);
  }
  return el;
}

function startDailyCountdown(played) {
  stopDailyCountdown();
  const timerEl = getOrCreateTimerEl();
  if (!timerEl) return;
  const day = challengeDay();
  const updateTimer = () => {
    if (day !== challengeDay()) {
      updateDailyCard();
      window.dispatchEvent(new Event('scs:update-wheel-card'));
      return;
    }
    const ms = getTimeUntilMidnight();
    timerEl.textContent = played ? `⏱ ${formatCountdown(ms)}` : '';
    dailyTimer = setTimeout(updateTimer, played ? Math.min(ms, 1000) : ms);
  };
  updateTimer();
}

function stopDailyCountdown() {
  clearTimeout(dailyTimer);
  dailyTimer = null;
}

/* Register on app so showScreen() can stop it without circular imports */
app._stopDailyCountdown = stopDailyCountdown;

/* ═══════ Personalized Greeting ═══════ */
function getGreeting() {
  const h = new Date().getHours();
  if (h < 6) return t('greeting_night');
  if (h < 12) return t('greeting_morning');
  if (h < 18) return t('greeting_afternoon');
  return t('greeting_evening');
}

/* ═══════ Hero card ═══════ */
const MODE_DESC_KEYS = {
  klassik: 'mode_klassik_desc', beginner: 'mode_beginner_desc',
  expert: 'mode_expert_desc', ultra: 'mode_ultra_desc',
  mathe: 'mode_mathe_desc', worte: 'mode_worte_desc', memo: 'mode_memo_desc',
  sequenz: 'mode_sequenz_desc',
  stroop: 'mode_stroop_desc', fokus: 'mode_fokus_desc', chaos: 'mode_chaos_desc',
  hauptstaedte: 'mode_hauptstaedte_desc', algebra: 'mode_algebra_desc',
  wissen: 'mode_wissen_desc'
};

const MODE_AURA = {
  klassik:  'rgba(255,71,87,0.25)',
  beginner: 'rgba(55,66,250,0.25)',
  expert:   'rgba(83,82,237,0.25)',
  ultra:    'rgba(123,104,238,0.25)',
  mathe:    'rgba(255,179,71,0.28)',
  worte:    'rgba(46,213,115,0.25)',
  memo:     'rgba(56,189,248,0.25)',
  sequenz:  'rgba(167,139,250,0.25)',
  stroop:   'rgba(239,68,68,0.28)',
  fokus:    'rgba(139,92,246,0.25)',
  chaos:    'rgba(249,115,22,0.28)',
  hauptstaedte: 'rgba(56,189,248,0.25)',
  algebra:  'rgba(251,191,36,0.25)',
  wissen:   'rgba(251,191,36,0.22)',
};

const MODE_SKILL_KEYS = {
  klassik: 'skill_reaction', beginner: 'skill_reaction',
  expert: 'skill_reaction', ultra: 'skill_reaction',
  mathe: 'skill_thinking', algebra: 'skill_thinking', worte: 'skill_thinking',
  hauptstaedte: 'skill_knowledge', wissen: 'skill_knowledge',
  memo: 'skill_memory', sequenz: 'skill_memory',
  stroop: 'skill_focus', fokus: 'skill_focus', chaos: 'skill_focus',
};

/* ═══════ Carousel Engine ═══════ */

/** Share the same material scene between the hero and the full catalog. */
function getModeSVG(mode, defer = false) {
  return modePreview(mode, app.colorblind, defer);
}

const MODE_GROUPS = [
  { key: 'section_sort', modes: ['klassik', 'beginner', 'expert'] },
  { key: 'section_brain', modes: ['mathe', 'wissen'] },
  { key: 'section_merken', modes: ['memo', 'sequenz'] },
  { key: 'section_reflex', modes: ['stroop', 'fokus', 'chaos'] },
];

export function openModePicker(onCancel) {
  const grid = $('#modePickerGrid');
  if (!grid) return;
  $('#heroSlider').removeAttribute('data-paging');
  window.dispatchEvent(new Event('scs:home-explore'));
  const selected = CONFIG.MODE_ORDER[carouselIdx];
  grid.innerHTML = MODE_GROUPS.map(group => `<section class="mode-picker-group" aria-labelledby="picker-${group.key}">
    <h3 id="picker-${group.key}">${t(group.key)} <span>${String(group.modes.length).padStart(2,'0')}</span></h3><div class="mode-picker-grid">${group.modes.map(mode => {
      const unlocked = app.save.isModeUnlocked(mode);
      return `<button type="button" class="mode-choice${unlocked ? '' : ' mode-choice--locked'}" data-mode-choice="${mode}" aria-pressed="${mode === selected}">
        <span class="catalog-cover" data-family="${arenaWorld(mode).family}">${modeArtwork(mode)}${getModeSVG(mode)}</span>
        <span class="mode-choice-name">${t(`mode_${mode}`)}</span>
        <span class="mode-choice-task">${t(`task_${mode}`)}</span>
        <span class="mode-choice-meta">${unlocked ? t(`world_${arenaWorld(mode).id}`) : `${icon('lock')}${t('mode_locked', { n: getUnlockLevel(mode) })}`}</span>
        ${unlocked ? '' : `<span class="catalog-trial-note">${t('trial_start')}</span>`}
      </button>`;
    }).join('')}</div></section>`).join('');
  // From the hub the detail screen already owns a history entry. From the
  // carousel the sheet needs its own, so browser Back cannot leave the app.
  const picker = $('#modePicker');
  const detailState = { ...history.state };
  const pickerEntry = performance.timeOrigin + performance.now();
  history[onCancel ? 'replaceState' : 'pushState']({ ...detailState, scsPicker: pickerEntry }, '', location.href);
  let choice = null, closing = false;
  const dismiss = () => {
    if (history.state?.scsPicker === pickerEntry) {
      if (!closing) { closing = true; history.back(); }
      return;
    }
    closeModal(picker, { restoreFocus: !choice && !onCancel });
    if (!choice) { onCancel?.(); return; }
    const target = app.save.isModeUnlocked(choice) ? $('#btnPlay') : $('#heroSlider [data-pos="current"] [data-trial]');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'});
  };
  $('#btnCloseModes').onclick = dismiss;
  picker.onclick = event => {
    if (closing) return;
    const mode = event.target.closest('[data-mode-choice]')?.dataset.modeChoice;
    if (CONFIG.MODE_ORDER.includes(mode)) {
      choice = mode;
      carouselIdx = CONFIG.MODE_ORDER.indexOf(mode);
      positionSlides();
      updateBackdropAura();
      updateHeroStats();
      updatePlayTypeSelector();
      if (onCancel) history.replaceState(detailState, '', location.href);
      dismiss();
    } else if (event.target === picker) dismiss();
  };
  openModal(picker, {
    returnFocus: $('#btnAllModes'),
    initialFocus: '[aria-pressed="true"]',
    onDismiss: dismiss,
  });
}

/** Build a single hero slide element */
function buildSlide(mode) {
  const { save } = app;
  const unlocked = save.isModeUnlocked(mode);
  const slide = document.createElement('div');
  slide.className = 'hero-slide';
  slide.dataset.mode = mode;
  slide.dataset.pos = 'hidden';

  if (unlocked) {
    const pb = save.getPB(mode);
    const lv = save.getModeLevel ? save.getModeLevel(mode) : 0;
    const lvName = save.getModeLevelName ? save.getModeLevelName(mode, getLanguage()) : '';
    const aura = MODE_AURA[mode] || 'rgba(124,58,237,0.5)';
    const lvProgress = save.getModeLevelProgress ? save.getModeLevelProgress(mode) : 0;
    const lvPct = Math.round(Math.min(1, Math.max(0, lvProgress)) * 100);
    const modeName = t(`mode_${mode}`);
    slide.innerHTML = `
      <span class="hero-slide-kicker">${t(`world_${arenaWorld(mode).id}`)}</span>
      <div class="hero-slide-visual" style="--slide-aura:${aura}">${getModeSVG(mode, true)}</div>
      <span class="hero-slide-name">${modeName}</span>
      <span class="hero-slide-desc">${t(MODE_DESC_KEYS[mode] || 'mode_klassik_desc')}</span>
      <div class="hero-slide-personal">
        <span class="hero-slide-personal-label">${pb > 0 ? t('mode_record_all') : t('hero_next_step')}</span>
        <strong>${pb > 0 ? pb.toLocaleString(getLanguage()) : t('hero_first_record')}</strong>
      </div>
      <div class="hero-slide-badges" aria-label="${t('hero_progress')}">
        ${lv > 0 ? `<span class="hero-slide-badge hero-slide-badge--level">Lv.${lv} ${lvName}</span>` : ''}
        ${(() => {
          if (app.mastery) {
            const tierInfo = app.mastery.getMasteryTier(mode);
            if (tierInfo.name && tierInfo.tier > 0) {
              return `<span class="hero-slide-badge hero-slide-badge--mastery">${tierInfo.name}</span>`;
            }
          }
          return '';
        })()}
      </div>
      ${lv > 0 ? `<div class="hero-slide-level-bar" role="progressbar" aria-label="${t('hero_progress')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lvPct}"><div class="hero-slide-level-fill" style="width:${lvPct}%"></div></div>` : ''}`;
  } else {
    const unlockLv = getUnlockLevel(mode);
    const skillName = t(MODE_SKILL_KEYS[mode] || 'skill_reaction');
    slide.innerHTML = `
      <div class="hero-slide-locked">
        <span class="hero-slide-kicker">${skillName}</span>
        <div class="hero-slide-visual">${getModeSVG(mode, true)}</div>
        <span class="hero-slide-name">${t(`mode_${mode}`)}</span>
        <span class="hero-slide-desc">${t(`task_${mode}`)}</span>
        <span class="hero-slide-lock-label">${icon('lock')}${t('mode_locked', { n: unlockLv })}</span>
        <button type="button" class="btn-mode-browser" data-trial="${mode}">${t('trial_start')}</button>
      </div>`;
  }
  return slide;
}

/** Render all slides and position them */
function renderCarousel() {
  const slider = $('#heroSlider');
  if (!slider) return;

  const modes = CONFIG.MODE_ORDER;
  const total = modes.length;

  // Rebuild slides
  slider.innerHTML = '';
  modes.forEach((mode, i) => {
    const slide = buildSlide(mode);
    slider.appendChild(slide);
  });

  positionSlides();
  updateBackdropAura();
}

/** Position slides relative to carouselIdx (infinite wrapping) */
function positionSlides() {
  const slider = $('#heroSlider');
  if (!slider) return;
  const slides = slider.querySelectorAll('.hero-slide');
  const total = slides.length;
  if (total === 0) return;

  slides.forEach((slide, i) => {
    const diff = ((i - carouselIdx) % total + total) % total;
    let position;
    if (diff === 0) {
      position = 'current';
    } else if (diff === total - 1) {
      position = 'prev';
    } else if (diff === 1) {
      position = 'next';
    } else {
      position = 'hidden';
    }
    slide.dataset.pos = position;
    const inactive = position !== 'current';
    slide.inert = inactive;
    slide.setAttribute('aria-hidden', String(inactive));
    // Do not decode ten full-size materials for the single visible preview.
    const image = !inactive && slide.querySelector('.mode-material img[data-src]');
    if (image) { image.src = image.dataset.src; delete image.dataset.src; }
  });

  // Update selected mode
  const currentMode = CONFIG.MODE_ORDER[carouselIdx];
  const world = arenaWorld(currentMode);
  const home = $('#home');
  home.dataset.worldFamily = world.family;
  home.style.setProperty('--room', `url("${new URL(world.room, document.baseURI).href}")`);
  setText('#modePosition', `${String(carouselIdx + 1).padStart(2, '0')} / ${total}`);
  const currentSlide = slides[carouselIdx];
  const status = $('#heroCarouselStatus');
  if (status && currentSlide) {
    const name = currentSlide.querySelector('.hero-slide-name')?.textContent?.trim() || currentMode;
    status.textContent = `${name}, ${carouselIdx + 1} / ${total}`;
  }
  updatePlayCTA(currentMode);
  if (currentMode && app.save.isModeUnlocked(currentMode)) {
    if (app.selectedMode !== currentMode) {
      app.selectedMode = currentMode;
      app.save.rememberSetting('gameMode', currentMode);
    }
  }
}

/** Keep the primary action aligned with the visible slide, not the last selected mode. */
function updatePlayCTA(currentMode) {
  const btn = $('#btnPlay');
  if (!btn || !currentMode) return;

  const unlocked = app.save.isModeUnlocked(currentMode);
  $('#homePlayCommand').hidden = !unlocked;
  const label = $('#arcadePlayLabel');
  btn.disabled = !unlocked;
  btn.setAttribute('aria-disabled', String(!unlocked));

  if (unlocked) {
    if (label) label.textContent = ['blitz','classic'].includes(app.selectedPlayType)
      ? t('arcade_blitz_start', { mode: t(`mode_${currentMode}`), n: roundDuration(currentMode, app.selectedPlayType) }) : t('play');
    btn.removeAttribute('aria-label');
    btn.removeAttribute('title');
    return;
  }

  const lockedLabel = t('unlockable_locked');
  const requirement = t('mode_locked', { n: getUnlockLevel(currentMode) });
  if (label) label.textContent = lockedLabel;
  btn.setAttribute('aria-label', `${lockedLabel}: ${requirement}`);
  btn.title = requirement;
}

/** Navigate carousel: direction = -1 (prev) or +1 (next) */
function navigateCarousel(direction) {
  if (carouselAnimating) return;
  carouselAnimating = true;
  const slider = $('#heroSlider');
  slider.setAttribute('data-paging', '');
  const total = CONFIG.MODE_ORDER.length;
  carouselIdx = ((carouselIdx + direction) % total + total) % total;
  positionSlides();
  updateBackdropAura();
  updateHeroStats();
  updatePlayTypeSelector();
  setTimeout(() => {
    slider.removeAttribute('data-paging');
    carouselAnimating = false;
  }, 360);
  checkOnboardingHints();
}

/** Update backdrop aura color for current mode */
function updateBackdropAura() {
  const currentMode = CONFIG.MODE_ORDER[carouselIdx];
  const heroBackdrop = $('#heroBackdrop');
  if (heroBackdrop) {
    const aura = MODE_AURA[currentMode] || 'rgba(124,58,237,0.35)';
    heroBackdrop.style.setProperty('--hero-aura', aura);
  }
}

/** Init carousel event listeners (called once) */
let carouselInitialized = false;
function initCarouselListeners() {
  if (carouselInitialized) return;
  carouselInitialized = true;

  // Arrow nav
  const prevBtn = $('#heroNavPrev');
  const nextBtn = $('#heroNavNext');
  const bar = $('#home .mode-browser-bar');
  const position = bar.querySelector('.mode-position');
  const paging = document.createElement('div');
  paging.className = 'catalog-paging';
  $('#heroSlider').after(paging);
  paging.append(prevBtn, position, nextBtn);
  const today = document.createElement('button');
  today.type = 'button';
  today.className = 'btn-mode-browser';
  today.id = 'catalogToday';
  today.setAttribute('aria-controls','catalogDailyHeading');
  bar.append(today);
  const heading = document.createElement('h2');
  heading.id = 'catalogDailyHeading';
  heading.tabIndex = -1;
  const actions = $('#home .today-actions');
  actions.before(heading);
  actions.after($('#home .prism-entry-row'));
  today.onclick = focusDailyActions;
  if (prevBtn) prevBtn.addEventListener('click', () => navigateCarousel(-1));
  if (nextBtn) nextBtn.addEventListener('click', () => navigateCarousel(1));
  $('#btnAllModes')?.addEventListener('click', () => openModePicker());
  window.addEventListener('scs:screenchange', ({ detail }) => {
    if (detail?.id !== 'home' && $('#modePicker')?.classList.contains('active')) {
      closeModal($('#modePicker'), { restoreFocus: false });
    }
  });

  // Touch/swipe on slider
  const slider = $('#heroSlider');
  if (slider) {
    slider.addEventListener('touchstart', (e) => {
      carouselTouchX = e.touches[0].clientX;
    }, { passive: true });

    slider.addEventListener('touchend', (e) => {
      if (carouselTouchX === null) return;
      const dx = e.changedTouches[0].clientX - carouselTouchX;
      carouselTouchX = null;
      if (Math.abs(dx) > SWIPE_THRESHOLD) {
        navigateCarousel(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

  }

}

/* ═══════ Hero stats spotlight ═══════ */
function updateHeroStats() {
  const { save } = app;
  const pb     = save.getPB(app.selectedMode, app.selectedPlayType);
  const streak = save.getDailyLoginStreak ? save.getDailyLoginStreak() : (save.data?.loginStreak || 0);
  const games  = save.getGamesPlayed ? save.getGamesPlayed() : (save.data?.gamesPlayed || 0);
  const pbEl     = $('#hstPB');
  const streakEl = $('#hstStreak');
  const gamesEl  = $('#hstGames');
  if (pbEl)     pbEl.textContent     = pb     > 0 ? pb.toLocaleString()     : '—';
  if (streakEl) streakEl.textContent = streak > 0 ? streak                  : '—';
  if (gamesEl)  gamesEl.textContent  = games  > 0 ? games.toLocaleString()  : '—';
}

/* ═══════ Mode selector ═══════ */
export function updateModeSelector() {
  /* Sync carousel index to current selectedMode */
  const modeIdx = CONFIG.MODE_ORDER.indexOf(app.selectedMode);
  if (modeIdx !== -1) carouselIdx = modeIdx;

  initCarouselListeners();
  renderCarousel();
  updateHeroStats();
}

/* ═══════ Play type selector ═══════ */
export function updatePlayTypeSelector() {
  const { save } = app;
  const isSequenz = app.selectedMode === 'sequenz';
  const competitionUnlocked = save.isCompetitionUnlocked();
  const completedStages = Math.min(save.data.competitionLevel || 0, CONFIG.COMPETITION_LEVELS);
  const competitionStars = (save.data.competitionStars || [])
    .slice(0, CONFIG.COMPETITION_LEVELS)
    .reduce((sum, stars) => sum + (stars || 0), 0);
  setText('#compBadge', `${completedStages}/${CONFIG.COMPETITION_LEVELS} ★${competitionStars}`);
  /* Sequenz forces endless — auto-select and disable others */
  if (isSequenz && app.selectedPlayType !== 'endless') {
    app.selectedPlayType = 'endless';
  }
  if (!competitionUnlocked && app.selectedPlayType === 'competition') {
    app.selectedPlayType = 'blitz';
  }
  $$('.play-type-btn').forEach(btn => {
    const play = btn.dataset.play;
    const shouldHide = (isSequenz && play !== 'endless') || (play === 'competition' && !competitionUnlocked);
    btn.hidden = shouldHide;
    btn.setAttribute('aria-hidden', shouldHide ? 'true' : 'false');
    btn.classList.toggle('selected', play === app.selectedPlayType);
    btn.setAttribute('aria-pressed', String(play === app.selectedPlayType));
    if (play === 'competition') {
      btn.classList.toggle('locked', !competitionUnlocked);
    }
    /* Sequenz: grey out non-endless play types */
    if (isSequenz && play !== 'endless') {
      btn.classList.add('locked');
      btn.title = t('sequenz_endless_only');
    } else if (!isSequenz && play !== 'competition') {
      btn.classList.remove('locked');
      btn.title = '';
    }
    /* Blitz warning removed — was inconsistent */
    btn.classList.remove('blitz-warn');
  });
  updatePlayCTA(CONFIG.MODE_ORDER[carouselIdx]);
}

/* ═══════ Daily login check ═══════ */
async function checkDailyLogin() {
  const { save } = app;
  try {
    const result = await save.claimDailyLogin();
    if (!result) return;
    const livesEl = $('#homeLivesCount');
    if (livesEl) livesEl.textContent = save.getLives();
    const fireEl = $('#homeFireCount');
    if (fireEl) fireEl.textContent = save.getFireBalance();
    updateHeroStats();
  } catch { /* ignore */ }
}

/* ═══════ v60 Welle 4: Daily Quests panel ═══════ */
function renderDailyQuestsPanel() {
  const root = $('#dailyQuestsPanel');
  if (!root) return;
  const { save } = app;
  const quests = getOrSeedQuests(save);
  const list = $('#dqList');
  const head = $('#dqHeadCount');
  if (head) head.textContent = `${questsCompleted(save)}/${quests.length}`;
  if (!list) return;
  list.innerHTML = quests.map(q => {
    const done = q.progress >= q.target;
    const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
    const labelKey = q.labelKey;
    const labelTxt = t(labelKey, { n: q.target });
    return `<li class="dq-item${done ? ' dq-done' : ''}" data-id="${q.id}">
      <div class="dq-text">
        <span class="dq-label">${labelTxt}</span>
        <span class="dq-reward">+${q.rewardXP} XP · +${q.rewardFire} 🔥</span>
      </div>
      <div class="dq-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
        <div class="dq-progress-fill" style="transform:scaleX(${pct/100})"></div>
      </div>
      <span class="dq-count">${Math.min(q.progress, q.target)}/${q.target}</span>
    </li>`;
  }).join('');
}

/* ═══════ Show home ═══════ */
export function showHome() {
  const { save, auth, audio } = app;
  showScreen('home', app);
  updateXPBar();
  updateModeSelector();
  updatePlayTypeSelector();
  updateHeroStats();
  applyTheme(save.getActiveTheme());
  const prism = prismProgress(save.data);
  const savedIndex = prismResumeIndex(save, prism);
  const level = PRISM_LEVELS[savedIndex ?? prism.unlocked];
  const prismArt = $('#prismEntryArt');
  if (prismArt) prismArt.innerHTML = prismIsland(prism, level.zone);
  const entry = $('#prismEntryProgress');
  if (entry) {
    // Dynamic earned progress must not be overwritten by a later i18n pass.
    entry.removeAttribute('data-i18n');
    const total = PRISM_LEVELS.length;
    const key = savedIndex !== null ? 'prism_entry_resume' : prism.completed === total ? 'prism_entry_complete'
      : prism.completed ? 'prism_entry_continue' : 'prism_entry_note';
    const params = { n: (savedIndex ?? prism.unlocked) + 1, name:level.name[getLanguage() === 'de' ? 0 : 1],
      done:prism.completed, total, stars:prism.stars, maxStars:total * 3 };
    entry.textContent = t(key, params) + (prism.completed ? ` · ${t('prism_entry_progress', params)}` : '');
  }
  $('#btnPrismPlay')?.setAttribute('aria-label', `Prism Worlds. ${entry?.textContent || t('prism_entry_note')}`);
  document.body.classList.add('ad-free');

  if (typeof audio.setMusicMode === 'function') audio.setMusicMode('menu');
  audio.startMusic();

  if (auth.isGuest) {
    setText('#userInfo', t('guest_short'));
  } else {
    setText('#userInfo', auth.user?.name || auth.user?.email || '');
  }

  /* Personalized greeting */
  const greetEl = $('#homeGreeting');
  if (greetEl) greetEl.textContent = getGreeting();

  setText('#dqTitle', t('dq_title'));
  setText('#spTitle', t('sp_title'));

  /* Update lives & fire display in home header */
  const livesEl = $('#homeLivesCount');
  if (livesEl) livesEl.textContent = save.getLives();

  const fireEl = $('#homeFireCount');
  if (fireEl) fireEl.textContent = save.getFireBalance();

  setText('#catalogToday', `${t('today_label')} ↓`);
  setText('#catalogDailyHeading', `${t('today_label')} · ${getLanguage() === 'de' ? 'freiwillig' : 'optional'}`);
  updateDailyCard();

  updateAvatarDisplay();
  checkDailyLogin();
  window.dispatchEvent(new Event('scs:update-wheel-card'));
  try { renderDailyQuestsPanel(); } catch (e) { console.warn('quests render failed', e); }
  setText('#weekendBadge', '');
  const rate = save.getDailyXPInfo ? save.getDailyXPInfo().rate : 1;
  setText('#xpRateHint', rate < 1 ? t('xp_rate_info', { n: Math.round(rate * 100) }) : '');
}

export function focusDailyActions() {
  const heading = $('#catalogDailyHeading');
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:'start'});
}

function updateDailyCard() {
  const { save } = app;
  const dailyCard = $('#dailyCard');
  const dailyBtn = $('#btnDaily');
  const dailyReward = $('#dailyReward');
  const hasDailyPlayed = save.hasDailyToday();
  if (dailyCard) {
    const title = $('.daily-title', dailyCard);
    title.removeAttribute('data-i18n');
    title.textContent = t('daily_challenge_short');
    let topic = $('.daily-topic', dailyCard);
    if (!topic) {
      topic = document.createElement('small');
      topic.className = 'daily-topic';
      title.before(topic);
    }
    const daily = app.game.constructor.dailyConfig();
    dailyCard.style.setProperty('--daily-room', `url("${new URL(arenaWorld(daily.mode).room, document.baseURI).href}")`);
    topic.textContent = `${t(`mode_${daily.mode}`)} · ${t(`play_${daily.playType}`)}`;
    for (const el of [dailyBtn, dailyReward]) el?.removeAttribute('data-i18n');
    if (dailyBtn) dailyBtn.disabled = hasDailyPlayed;
    if (hasDailyPlayed) {
      dailyCard.classList.add('daily-done');
      if (dailyBtn) dailyBtn.textContent = t('daily_done');
      if (dailyReward) dailyReward.textContent = `${t('score')}: ${save.getDailyScore().toLocaleString(getLanguage())}`;
    } else {
      dailyCard.classList.remove('daily-done');
      if (dailyBtn) dailyBtn.textContent = t('play');
      if (dailyReward) {
        dailyReward.textContent = t('daily_reward_lean', { xp: DAILY_REWARD.xp, fire: DAILY_REWARD.fire });
      }
    }
    startDailyCountdown(hasDailyPlayed);
  }
}
