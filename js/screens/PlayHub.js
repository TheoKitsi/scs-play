import { getLanguage, t } from '../i18n.js';
import { showScreen, $ } from '../helpers/dom.js';
import { roundDuration } from '../game/roundRules.js';
import { CONFIG } from '../config.js';
import { arenaWorld } from '../renderers/arenaWorld.js';
import { lastArcade } from '../helpers/lastPlay.js';
import { PRISM_LEVELS } from '../game/prism/levels.js';
import { prismProgress, prismResumeIndex } from '../services/PrismProgress.js';
import app from '../appState.js';
import { playDock } from '../renderers/playDock.js';
import { generateAchievements } from '../achievements/AchievementSystem.js';

// Only wake at the four local boundaries, while the menu is visible.
let horizonTimer;
function refreshHorizon() {
  clearTimeout(horizonTimer);
  if (app.currentScreen !== 'hub' || document.hidden) return;
  const chosen = app.save.getSetting('coastTime');
  if (['morning', 'day', 'dusk', 'night'].includes(chosen)) {
    $('#hub').dataset.light = chosen;
    return;
  }
  const now = new Date();
  const next = new Date(now);
  const [hour, phase] = [[6,'night'], [10,'morning'], [17,'day'], [21,'dusk'], [30,'night']]
    .find(([hour]) => now.getHours() < hour);
  $('#hub').dataset.light = phase;
  next.setHours(hour, 0, 0, 0);
  horizonTimer = setTimeout(refreshHorizon, next - now);
}
window.addEventListener('scs:screenchange', refreshHorizon);
document.addEventListener('visibilitychange', refreshHorizon);

function gameChoice(action, title, detail, garden = '') {
  const picture = garden || arenaWorld(action).room;
  return `<button type="button" class="hub-game-choice${garden ? ' hub-resume' : ''}" data-action="${action}">
    <img class="choice-scene" alt="" src="${picture}" width="80" height="50">
    <span><strong>${title}</strong><small>${detail}</small></span>
    ${garden ? `<b class="hub-duration" role="img" aria-label="${getLanguage() === 'de' ? 'Ohne Zeitlimit' : 'No time limit'}">∞</b>` :
      `<b class="hub-duration">${roundDuration(action,'blitz')} s</b>`}
  </button>`;
}

export function showPlayHub(section, act, focusAction) {
  const de = getLanguage() === 'de', say = (d,e) => de ? d : e;
  const {save} = app, progress = prismProgress(save.data), last = lastArcade(save);
  const total = PRISM_LEVELS.length;
  const complete = progress.completed === total;
  const savedIndex = prismResumeIndex(save, progress);
  const levelIndex = savedIndex ?? progress.unlocked;
  const level = PRISM_LEVELS[levelIndex];
  const gardenArt = `img/scenery/${['seed','mirrors','palace'][level.zone]}.webp`;
  const levelLabel = `${t('level')} ${levelIndex + 1} · ${level.name[de ? 0 : 1]}`;
  const collection = section === 'collection';
  const awards = collection ? generateAchievements() : [];
  const earned = new Set(save.getAchievements());
  const earnedCount = awards.filter(award => earned.has(award.id)).length;
  const gardenName = say('Lichtgarten','Light garden');
  const gardenStart = say('Erstes Rätsel spielen','Play the first puzzle');
  const gardenMap = say('Weltenkarte öffnen','Open the world map');
  const gardenContinue = say('Versuch fortsetzen','Resume attempt');
  const collectionMap = progress.completed > 0 && savedIndex === null;
  const gardenFinished = complete && savedIndex === null;
  let gardenAction = 'garden';
  if (gardenFinished) {
    gardenAction = 'map';
  } else if (savedIndex !== null || progress.completed > 0) {
    gardenAction = 'resume';
  }
  const heading = collection
    ? `<div><span class="hub-kicker">SCS PLAY</span><h1>${say('Sammlung','Collection')}</h1></div>`
    : `<div class="hub-wordmark"><h1>SCS <em>Play</em></h1>
      <span aria-hidden="true">${t('app_sub')}</span></div>`;
  const icon = id => `<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#icon-${id}"/></svg>`;
  const archiveLink = (action, name, info, glyph) =>
    `<button type="button" class="hub-entry" data-action="${action}">${icon(glyph)}<span><strong>${name}</strong><small>${info}</small></span><span class="hub-next" aria-hidden="true">↗</span></button>`;
  const root = $('#hub');
  root.dataset.section = section;
  root.style.setProperty('--garden-scene', `url("${new URL(gardenArt, document.baseURI).href}")`);
  root.innerHTML = `<div class="coast-wind" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="hub-shell"><div class="hub-scroll">${collection ? '' : '<div class="hub-intro">'}<header>${heading}
    <button class="hub-settings" type="button" data-action="settings" aria-label="${t('settings')}">${icon('sliders')}<span>${t('settings')}</span></button></header>
    ${collection ? `<button type="button" class="hub-record" data-action="${collectionMap ? 'map' : 'garden'}">
      <span class="hub-kicker">${gardenName}</span>
      ${progress.completed ? `<span class="hub-count"><strong>${progress.completed}</strong><span> / ${total}</span></span>
        <span>${say('Gartenrätsel gelöst','garden puzzles solved')}</span>
        <span class="hub-meter" aria-hidden="true"><i class="earned" style="width:${100 * progress.completed / total}%"></i></span>
        <small>${progress.stars} / ${total * 3} ${say('Sterne','stars')}</small>` :
        `<strong class="hub-first-star">${say('Dein erster Stern','Your first star')}</strong>
        <span class="hub-record-note">${say('Löse ein Gartenrätsel, um hier deine Sterne zu sammeln.','Solve a garden puzzle to start collecting stars here.')}</span>`}
      <span class="hub-record-action">${savedIndex !== null ? `${gardenContinue}: ${levelLabel}` : collectionMap ? gardenMap : gardenStart} →</span></button>
      <div class="hub-index">
      ${archiveLink('records',say('Bestleistungen','Personal bests'),save.getGamesPlayed() ? say('Nach Modus und Spielart','By mode and play type') : say('Mit einer Arcade-Runde beginnen','Start with an arcade round'),'chart')}
      ${archiveLink('awards',t('achievements_short'),earnedCount ? `${earnedCount} / ${awards.length}` : say('Erste Ziele entdecken','Explore your first goals'),'trophy')}
      ${archiveLink('insights',t('engagement_report_title'),say('Spielrhythmus und Verlauf','Sessions and recent activity'),'chart')}
      ${archiveLink('looks',say('Aussehen','Appearance'),say('Designs und Ausrüstung','Themes and equipment'),'eye')}</div>` :
    `<section class="hub-game-list" aria-labelledby="hubGameHeading">
      <h2 id="hubGameHeading">${t('hub_game_selection')}</h2>
      ${gameChoice('klassik', t('hub_color_blitz'), t('task_klassik'))}
      ${gameChoice('beginner', t('mode_beginner'), t('task_beginner'))}
      ${gameChoice('mix', t('mode_mix'), t('task_mix'))}
      ${gameChoice(gardenAction, gardenName, gardenFinished ? t('hub_campaign_complete') : levelLabel, gardenArt)}
    </section>
    <button type="button" class="hub-catalog" data-action="catalog" aria-haspopup="dialog" aria-controls="modePicker">
      ${t('all_modes')} (${CONFIG.MODE_ORDER.length}) <span aria-hidden="true">→</span>
    </button></div>
     <div class="hub-secondary">
      ${last ? archiveLink('replay', `${t('hub_replay')}: ${t('mode_'+last.mode)}`, t('play_'+last.type), 'play') : ''}
       <div class="hub-caption"><h2>${t('hub_more_modes')}</h2></div>
      <div class="hub-shelf">${['memo','mathe'].map(mode => `<button type="button" class="hub-row" data-action="${mode}">
        <img class="hub-cover" alt="" src="${arenaWorld(mode).room}" width="512" height="384">
        <span class="hub-mode"><strong>${t('mode_'+mode)}</strong><small>${t('task_'+mode)}</small></span>
        <span class="hub-duration">${roundDuration(mode, 'blitz')} s</span></button>`).join('')}</div>
      ${archiveLink('today',say('Heute · freiwillig','Today · optional'),`${t('daily_challenge_short')} ${say('oder','or')} ${t('wheel_title')}`,'clock')}</div>`}
    </div>${playDock(section)}</div>`;
  root.onclick = event => {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    act(button.dataset.action, last);
  };
  showScreen('hub', app);
  if (focusAction) requestAnimationFrame(() => {
    if (app.currentScreen !== 'hub') return;
    const opener = root.querySelector(`[data-action="${focusAction}"]`);
    const garden = ['garden','resume','map'].includes(focusAction) ? root.querySelector('.hub-resume,.hub-record') : null;
    (opener || garden)?.focus();
  });
  app.audio.setMusicMode('menu'); app.audio.startMusic();
}
