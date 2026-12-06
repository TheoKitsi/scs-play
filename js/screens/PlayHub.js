import { getLanguage, t } from '../i18n.js';
import { showScreen, $ } from '../helpers/dom.js';
import { roundDuration } from '../game/roundRules.js';
import { arenaWorld } from '../renderers/arenaWorld.js';
import { lastArcade } from '../helpers/lastPlay.js';
import { PRISM_LEVELS } from '../game/prism/levels.js';
import { prismProgress, prismResumeIndex } from '../services/PrismProgress.js';
import app from '../appState.js';
import { playDock } from '../renderers/playDock.js';
import { generateAchievements } from '../achievements/AchievementSystem.js';

export function showPlayHub(section, act, focusAction) {
  const de = getLanguage() === 'de', say = (d,e) => de ? d : e;
  const {save} = app, progress = prismProgress(save.data), last = lastArcade(save);
  const total = PRISM_LEVELS.length;
  const complete = progress.completed === total;
  const savedIndex = prismResumeIndex(save, progress);
  const levelIndex = savedIndex ?? progress.unlocked;
  const level = PRISM_LEVELS[levelIndex];
  const collection = section === 'collection';
  const awards = collection ? generateAchievements() : [];
  const earned = new Set(save.getAchievements());
  const earnedCount = awards.filter(award => earned.has(award.id)).length;
  const gardenName = say('Lichtgarten','Light garden');
  const gardenStart = say('Erstes Rätsel spielen','Play the first puzzle');
  const gardenMap = say('Weltenkarte öffnen','Open the world map');
  const gardenContinue = say('Versuch fortsetzen','Resume attempt');
  const collectionMap = progress.completed > 0 && savedIndex === null;
  let action = 'resume';
  let eyebrow = `${gardenName} · ${say('Rätsel','Puzzle')} ${levelIndex + 1} / ${total}`;
  let headline = level.name[de ? 0 : 1];
  let command = progress.completed ? say('Nächstes Rätsel spielen','Play the next puzzle') : gardenStart;
  if (last) {
    eyebrow = say('Arcade · Neue Runde','Arcade · Play again');
    headline = t(`mode_${last.mode}`);
    command = `${t(`play_${last.type}`)} · ${t('play')}`;
  } else if (savedIndex !== null) {
    command = gardenContinue;
  } else if (complete) {
    action = 'map';
    eyebrow = `${gardenName} · ${say('Vollendet','Complete')}`;
    headline = say('Alles erblüht','In full bloom');
    command = gardenMap;
  }
  const title = collection ? say('Sammlung','Collection') : say('Spielen','Play');
  const icon = id => `<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#icon-${id}"/></svg>`;
  const list = ['klassik','memo','mathe'];
  const archiveLink = (action, name, info, glyph) =>
    `<button type="button" class="hub-entry" data-action="${action}">${icon(glyph)}<span><strong>${name}</strong><small>${info}</small></span><span class="hub-next" aria-hidden="true">↗</span></button>`;
  const root = $('#hub');
  root.innerHTML = `<div class="hub-shell"><div class="hub-scroll"><header><div><span class="hub-kicker">SCS PLAY</span><h1>${title}</h1></div>
    <button class="hub-settings" type="button" data-action="settings">${icon('sliders')}${t('settings')}</button></header>
    ${collection ? `<button type="button" class="hub-record" data-action="${collectionMap ? 'map' : 'garden'}">
      <span class="hub-kicker">${gardenName}</span>
      ${progress.completed ? `<span class="hub-count"><strong>${progress.completed}</strong><span> / ${total}</span></span>
        <span>${say('Gartenrätsel gelöst','garden puzzles solved')}</span>
        <span class="hub-meter" aria-hidden="true"><i class="earned" style="width:${100 * progress.completed / total}%"></i></span>
        <small>${progress.stars} / ${total * 3} ${say('Sterne','stars')}</small>` :
        `<strong class="hub-first-star">${say('Dein erster Stern','Your first star')}</strong>
        <span class="hub-record-note">${say('Löse ein Gartenrätsel, um hier deine Sterne zu sammeln.','Solve a garden puzzle to start collecting stars here.')}</span>`}
      <span class="hub-record-action">${savedIndex !== null ? `${gardenContinue}: ${level.name[de ? 0 : 1]}` : collectionMap ? gardenMap : gardenStart} →</span></button>
      <div class="hub-index">
      ${archiveLink('records',say('Bestleistungen','Personal bests'),save.getGamesPlayed() ? say('Nach Modus und Spielart','By mode and play type') : say('Mit einer Arcade-Runde beginnen','Start with an arcade round'),'chart')}
      ${archiveLink('awards',t('achievements_short'),earnedCount ? `${earnedCount} / ${awards.length}` : say('Erste Ziele entdecken','Explore your first goals'),'trophy')}
      ${archiveLink('insights',t('engagement_report_title'),say('Spielrhythmus und Verlauf','Sessions and recent activity'),'chart')}
      ${archiveLink('looks',say('Aussehen','Appearance'),say('Designs und Ausrüstung','Themes and equipment'),'eye')}</div>` :
    `<button type="button" class="hub-resume" data-scene="${last?'arcade':'valley'}" data-action="${action}">
      <span class="hub-kicker">${eyebrow}</span><strong>${headline}</strong>
      <span class="hub-playline"><i aria-hidden="true">${icon('play')}</i>${command}</span></button>
       <div class="hub-caption"><h2>Arcade</h2>
      <button type="button" data-action="catalog" aria-haspopup="dialog" aria-controls="modePicker">${t('all_modes')} →</button></div>
      <div class="hub-shelf">${list.map(mode => `<button type="button" class="hub-row" data-action="${mode}">
        <img class="hub-cover" alt="" src="${arenaWorld(mode).room}" width="512" height="384">
        <img class="hub-object" alt="" width="160" height="84" src="img/scenery/quick-${mode}.svg">
        <span class="hub-mode"><strong>${t('mode_'+mode)}</strong><small>${t('task_'+mode)}</small></span>
        <span class="hub-duration">${roundDuration(mode, 'blitz')} s</span></button>`).join('')}</div>
      ${archiveLink('today',say('Heute · freiwillig','Today · optional'),`${t('daily_challenge_short')} ${say('oder','or')} ${t('wheel_title')}`,'clock')}`}
    </div>${playDock(section)}</div>`;
  if (!collection && last) {
    const roomUrl = new URL(arenaWorld(last.mode).room, document.baseURI);
    root.querySelector('.hub-resume').style.setProperty('--hub-scene', `url("${roomUrl.href}")`);
  }
  root.onclick = event => {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    act(button.dataset.action, last);
  };
  showScreen('hub', app);
  if (focusAction) requestAnimationFrame(() => {
    if (app.currentScreen === 'hub') root.querySelector(`[data-action="${focusAction}"]`)?.focus();
  });
  app.audio.setMusicMode('menu'); app.audio.startMusic();
}
