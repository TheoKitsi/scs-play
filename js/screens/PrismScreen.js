import { createPrismArena } from '../engine/PrismScene.js';
import { PRISM_LEVELS, PRISM_COLORS } from '../game/prism/levels.js';
import { BRIEFINGS } from '../game/prism/briefings.js';
import { PrismSimulation } from '../game/prism/PrismSimulation.js';
import { openPrismAttempt, prismProgress, prismResumeIndex, savePrismWin, selectPrismAttempt } from '../services/PrismProgress.js';
import { prismIsland, prismRegions } from '../renderers/prismIsland.js';
import { getLanguage } from '../i18n.js';
import { $, escHTML, showScreen } from '../helpers/dom.js';
import { openModal, closeModal } from '../helpers/modal.js';
import { appDialog } from '../helpers/appDialog.js';
import { haptic, cancelHaptics } from '../helpers/haptics.js';
import { prismChallengeUrl } from '../helpers/prismLink.js';
import { setGameplayPerformanceActive } from '../helpers/perfMode.js';
import { isAppInactive, setGameFullscreen } from '../helpers/systemIntegration.js';
import app from '../appState.js';
import { CONFIG } from '../config.js';
import { rememberPlay } from '../helpers/lastPlay.js';
import { playDock } from '../renderers/playDock.js';
import { tryNativeShare } from '../services/ShareService.js';

const copy = {
  de: {
    keptBest: 'Deine Bestleistung bleibt gespeichert: {n}/3 Sterne.',
    garden: 'Lichtgarten', gesture: 'Zieh durch die Blüte zum Kristall und lass los. Oder: Ziel wählen → Impuls auslösen.', quick: 'Farben-Blitz', menu: 'Menü', firstBloom: 'Die Mondblüte ist offen.', firstSaved: 'Im nächsten Garten wartet ein Spiegel.',
    blooms: 'Sternblüten', aligned: 'Blüte im Strahl', lit: 'Blüte getroffen', collected: 'Sternblüte gesammelt',
    bonus: 'Für die Sternblüte: Triff die Blüte und hol drei Sterne im selben Versuch.',
    guide: 'Leuchtende Ringe zeigen, welche Kristalle erwachen. Zum Abbrechen zurück zum Startpunkt ziehen.',
    home: 'Arcade & Menü', map: 'Weltkarte', gardens: 'DIE SCHWEBENDEN GÄRTEN', chapter: 'Kapitel', chooseChapter: 'Kapitel wählen', current: 'Jetzt spielbar', solved: 'Gelöst', sealed: 'Gesperrt',
    adventure: 'Dein Licht verändert die Welt.', intro: 'Lenke Energie durch vergessene Gärten. Wecke Kristalle, verbinde Wege und bring die Inseln zum Blühen.',
    play: 'Abenteuer starten', continue: 'Abenteuer fortsetzen', replay: 'Noch einmal spielen', restored: 'Rätsel gelöst', stars: 'Sterne',
    zones: ['Der erste Funke', 'Spiegelgärten', 'Das Sonnenwerk'], level: 'Level', locked: 'Gesperrt · schließe zuerst das vorherige Level ab',
    pulses: 'Impulse übrig', crystals: 'Kristalle', goal: 'Wecke alle Kristalle.', parOne: 'Drei Sterne mit einem Impuls', par: 'Drei Sterne mit höchstens {n} Impulsen',
    fire: 'Impuls auslösen', left: '5° nach links zielen', right: '5° nach rechts zielen', undo: 'Rückgängig', restart: 'Neustart', pause: 'Pause', resume: 'Weiterspielen',
    controls: 'Steuerung', pick: 'Ziel wählen', controlHelp: 'Tippen zielt; Ziehen und Loslassen schießt. Alternativ: ein benanntes Ziel wählen oder links/rechts zielen und mit der Impulstaste schießen.',
    continued: 'Letzten spielbaren Zug geladen.', inProgress: 'Versuch fortsetzen', turnError: 'Dieser Zug konnte nicht auf dem Gerät gesichert werden.',
    target: 'Zielen auf', mirror: 'Spiegel', paint: 'Farbring', switch: 'Schalter', crystal: 'Kristall',
    aimValue: 'Zielwinkel: {degrees} Grad', efficiency: 'Eingesetzte Impulse: {n} · Drei-Sterne-Ziel: {par}', starHelp: 'Drei Sterne für eine Lösung im Zielwert. Jeder Abschluss öffnet das nächste Rätsel. Rückgängig und Neustart sind kostenlos.',
    ready: 'Du hast Zeit. Finde deinen Weg.', launch: 'Energie unterwegs …', chain: 'Kettenreaktion · {n} Kristalle erwacht', firstHit: 'Ein Kristall ist erwacht.', energyReady: 'Nächster Impuls: {energy}.',
    mismatch: 'Anderes Symbol! Wähle die passende Energie oder nutze einen Farbring.', reflect: 'Licht umgelenkt', paintHit: 'Energie umgestimmt', switchHit: 'Lichtschranke geöffnet', miss: 'Neuer Weg? Du kannst den Impuls rückgängig machen.',
    won: 'Du bringst die Welt zum Leuchten.', lost: 'Ein neuer Weg wartet.', lostHelp: 'Kein Zeitdruck, keine verlorenen Leben. Probiere eine andere Richtung oder nimm den letzten Impuls zurück.',
    next: 'Nächstes Level', toMap: 'Zur Weltkarte', saving: 'Fortschritt wird gespeichert …', saved: 'Auf diesem Gerät gespeichert. Wiederholungen verbessern deine Sterne, ohne doppelte Belohnungen.',
    saveError: 'Speichern nicht möglich. Dein Ergebnis bleibt geöffnet. Prüfe den freien Speicher und versuche es erneut.', retrySave: 'Speichern wiederholen',
    complete: 'Die Gärten leben!', completeHelp: 'Du hast alle Rätsel abgeschlossen. Auf der Weltkarte kannst du Lösungen verbessern und Lieblingslevel teilen.',
    sound: 'Sound', soundOff: 'Sound aus', preferenceError: 'Die Einstellung konnte nicht dauerhaft gespeichert werden. Prüfe den freien Gerätespeicher.', share: 'Rätsel teilen', shareTitle: 'Schaffst du diese Kettenreaktion?', shareText: 'Spiele „{name}“ in SCS: Prism Worlds – kostenlos im Browser.',
    challenge: 'GETEILTES RÄTSEL', challengeHelp: 'Freies Rätsel: kein Kampagnenfortschritt und keine Änderung deiner Freischaltungen.',
    unavailable: 'Dieses geteilte Rätsel ist in dieser Version nicht verfügbar.',
    loading: 'Die Gärten werden aufgebaut …', graphicsError: 'Die Grafik konnte nicht gestartet werden. Du kannst es erneut versuchen oder zum Arcade-Menü zurückkehren.',
    context: 'Die Grafik wurde unterbrochen. Lade den Garten erneut. Gespeicherte Züge und Sterne bleiben erhalten.', angle: 'Zielwinkel',
    blooming: 'Der Garten erwacht.', skipReveal: 'Ergebnis anzeigen', hint: 'Tipp zum Lichtweg', improve: 'Mit weniger Impulsen versuchen',
    hitGate: 'Die Schranke hält das Licht auf. Ein Schalter öffnet sie.', hitWall: 'Der Impuls trifft auf Stein. Suche einen Weg um die Mauer.',
    trail: 'Impulsweg', edge: 'Rand', wall: 'Stein', gate: 'Schranke', wrong: 'Symbol passt nicht',
    opened: 'Die Schranke bleibt offen. Ziele mit dem nächsten Impuls neu.',
    offMirror: 'Der Strahl verfehlt nach dem Spiegel sein Ziel. Ändere den Auftreffwinkel.',
    offRing: 'Der Impuls hat jetzt {energy}. Richte die Bahn hinter dem Ring neu aus.',
    chooseSymbol: 'Der Kristall braucht {energy}. Wähle das passende Symbol.',
    ringSymbol: 'Der Kristall braucht {energy}. Stimme deinen Impuls mit dem Farbring um.',
    more: 'Noch nicht erwacht: {groups}.', positionsX: ['links', 'mittig', 'rechts'], positionsY: ['oben', 'auf halber Höhe', 'unten'],
    region: 'Region', forecast: 'Erster Kontakt', awake: 'Erwacht', asleep: 'Schläft', latched: 'Geschlossen', unlatched: 'Offen',
    fieldHelp: 'Die gestrichelte Linie zeigt deine Richtung. Die durchgezogene Spur zeigt den letzten Impuls. ✓ bedeutet erwacht.',
    routeHelp: 'Jedes gelöste Rätsel öffnet das nächste. Über die Kapitel kannst du frühere Gärten wieder besuchen.', mirrorSlash: 'steigt nach rechts', mirrorBack: 'fällt nach rechts',
  },
  en: {
    keptBest: 'Your best result is still saved: {n}/3 stars.',
    garden: 'Light garden', gesture: 'Drag through the flower towards a crystal and release. Or: Choose a target → Launch pulse.', quick: 'Colour blitz', menu: 'Menu', firstBloom: 'The moonflower opens.', firstSaved: 'A mirror awaits in the next garden.',
    blooms: 'Star blossoms', aligned: 'Blossom in path', lit: 'Blossom hit', collected: 'Star blossom collected',
    bonus: 'To collect a star blossom, hit the flower and earn three stars in the same attempt.',
    guide: 'Glowing rings show which crystals will awaken. Drag back to your starting point to cancel.',
    home: 'Arcade & menu', map: 'World map', gardens: 'THE FLOATING GARDENS', chapter: 'Chapter', chooseChapter: 'Choose a chapter', current: 'Ready to play', solved: 'Solved', sealed: 'Locked',
    adventure: 'Your light changes the world.', intro: 'Guide energy through forgotten gardens. Awaken crystals, connect paths and bring the islands into bloom.',
    play: 'Start adventure', continue: 'Continue adventure', replay: 'Play again', restored: 'Puzzles solved', stars: 'Stars',
    zones: ['The first spark', 'Mirror gardens', 'The sun engine'], level: 'Level', locked: 'Locked · complete the previous level first',
    pulses: 'Pulses left', crystals: 'Crystals', goal: 'Awaken every crystal.', parOne: 'Three stars with one pulse', par: 'Three stars with at most {n} pulses',
    fire: 'Launch pulse', left: 'Aim 5° left', right: 'Aim 5° right', undo: 'Undo', restart: 'Restart', pause: 'Pause', resume: 'Keep playing',
    controls: 'Controls', pick: 'Choose a target', controlHelp: 'Tap to aim; drag and release to fire. Or choose a named target or aim left/right, then use the launch button.',
    continued: 'Last playable turn restored.', inProgress: 'Resume attempt', turnError: 'This turn could not be saved on this device.',
    target: 'Aim at', mirror: 'Mirror', paint: 'Colour ring', switch: 'Switch', crystal: 'Crystal',
    aimValue: 'Aim angle: {degrees} degrees', efficiency: 'Pulses used: {n} · Three-star target: {par}', starHelp: 'Earn three stars by meeting the pulse target. Every completion opens the next puzzle. Undo and restart are free.',
    ready: 'Take your time. Find your path.', launch: 'Energy in flight …', chain: 'Chain reaction · {n} crystals awake', firstHit: 'One crystal awakened.', energyReady: 'Next pulse: {energy}.',
    mismatch: 'Different symbol! Choose matching energy or pass through a colour ring.', reflect: 'Light redirected', paintHit: 'Energy retuned', switchHit: 'Light barrier opened', miss: 'Another path? You can undo this pulse.',
    won: 'You make the world shine.', lost: 'Another path awaits.', lostHelp: 'No rush and no lost lives. Try another direction or undo your last pulse.',
    next: 'Next level', toMap: 'World map', saving: 'Saving progress …', saved: 'Saved on this device. Replays improve your stars without duplicate rewards.',
    saveError: 'Unable to save. Your result stays open. Check available storage and try again.', retrySave: 'Try saving again',
    complete: 'The gardens are alive!', completeHelp: 'You have completed every puzzle. Improve your solutions and share favourite levels from the world map.',
    sound: 'Sound', soundOff: 'Sound off', preferenceError: 'Unable to persist this preference. Check available device storage.', share: 'Share puzzle', shareTitle: 'Can you solve this chain reaction?', shareText: 'Play “{name}” in SCS: Prism Worlds — free in your browser.',
    challenge: 'SHARED PUZZLE', challengeHelp: 'Free-play puzzle: no campaign progress and no change to your unlocks.',
    unavailable: 'This shared puzzle is unavailable in this version.',
    loading: 'Growing the gardens …', graphicsError: 'Unable to start the graphics. Try again or return to the arcade menu.',
    context: 'Graphics were interrupted. Reload the garden. Saved turns and stars are kept.', angle: 'Aim angle',
    blooming: 'The garden awakens.', skipReveal: 'Show result', hint: 'Light-path hint', improve: 'Try with fewer pulses',
    hitGate: 'The barrier stops the light. A switch opens it.', hitWall: 'The pulse hit stone. Look for a way around the wall.',
    trail: 'Pulse path', edge: 'Edge', wall: 'Stone', gate: 'Barrier', wrong: 'Symbol mismatch',
    opened: 'The barrier stays open. Aim your next pulse through the gap.',
    offMirror: 'The reflected beam missed. Change where the pulse meets the mirror.',
    offRing: 'The pulse took on {energy}. Adjust the path beyond the ring.',
    chooseSymbol: 'This crystal needs {energy}. Select the matching symbol.',
    ringSymbol: 'This crystal needs {energy}. Retune your pulse with the colour ring.',
    more: 'Still asleep: {groups}.', positionsX: ['left', 'centre', 'right'], positionsY: ['upper', 'middle', 'lower'],
    region: 'Region', forecast: 'First contact', awake: 'Awake', asleep: 'Asleep', latched: 'Closed', unlatched: 'Open',
    fieldHelp: 'Dashes show where you aim. A solid trace shows your last pulse. ✓ means awake.',
    routeHelp: 'Each solved puzzle opens the next. Choose a chapter to revisit earlier gardens.', mirrorSlash: 'rises to the right', mirrorBack: 'falls to the right',
  },
};

const langIndex = () => getLanguage() === 'de' ? 0 : 1;
const tr = (key, params = {}) => Object.entries(params).reduce((s, [key, val]) => s.replaceAll(`{${key}}`, String(val)), copy[getLanguage()]?.[key] || copy.en[key] || key);
const title = level => level.name[langIndex()];
const energyName = color => PRISM_COLORS[color][getLanguage()] || PRISM_COLORS[color].en;
const zoneName = zone => (copy[getLanguage()] || copy.en).zones[zone];
const folio = index => String(index + 1).padStart(2, '0');
const total = PRISM_LEVELS.length;
const regionSizes = [0,1,2].map(zone => PRISM_LEVELS.filter(level => level.zone === zone).length);
const chapterSize = 18;
const chapterOf = index => Math.floor(index / chapterSize);
const chapters = [];
for (const [index, level] of PRISM_LEVELS.entries()) {
  if (index % chapterSize === 0) chapters.push([]);
  const visits = chapters.at(-1);
  if (level.zone !== visits.at(-1)?.zone) visits.push({ zone: level.zone, indices: [] });
  visits.at(-1).indices.push(index);
}
const nodeMark = n => n.kind === 'mirror' ? (n.slope === '/' ? '╱' : '╲') : n.kind === 'paint' ? '◎' : n.kind === 'switch' ? 'ϟ' : PRISM_COLORS[n.color].symbol;
const lock = '<svg class="pw-lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2m-8 0h10v7H3z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
function targetLabel(node, targets) {
  const words = copy[getLanguage()] || copy.en;
  const x = words.positionsX[Math.min(2, Math.floor(node.x / 140))];
  const y = words.positionsY[Math.min(2, Math.floor(node.y / (560 / 3)))];
  const number = targets.filter(n => n.kind === node.kind).indexOf(node) + 1;
  const property = node.color ? energyName(node.color) : node.kind === 'mirror' ? tr(node.slope === '/' ? 'mirrorSlash' : 'mirrorBack') : '';
  return `${tr(node.kind)} ${number} · ${y}, ${x}${property ? ` · ${property}` : ''}`;
}
const glyph = id => `<svg class="pw-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><use href="#icon-${id}"/></svg>`;
const pulseCells = (max, remaining) => Array.from({ length: max }, (_, i) => `<i${i < remaining ? ' class="charged"' : ''}></i>`).join('');
const policy = () => ({ tier: document.body.dataset.perfMode || 'high', reduced: document.body.hasAttribute('data-reduced-motion'), maxImpacts: document.body.dataset.perfMode === 'low' ? 4 : 12 });
let cleanup = null;

export function openPrism({ onHome, onHub, onQuickColors, challengeId = null, play = false }) {
  cleanup?.();
  const root = $('#prism');
  let arena = null, view = 'map', generation = 0, levelIndex = 0, paused = false, settled = false, challenge = false;
  let startupTimer = null, contextFailed = false;
  let contacts = [];
  let attempt = null;
  let returnToLevel = false;
  const listeners = new AbortController();
  const on = (el, type, handler) => el.addEventListener(type, handler, { signal: listeners.signal });
  function closePanel() {
    const panel = root.querySelector('.pw-panel[open]');
    if (!panel) return false;
    panel.open = false;
    panel.querySelector('summary').focus({preventScroll:true});
    return true;
  }
  const startGardenMusic = () => {
    if (!paused && !isAppInactive() && navigator.userActivation?.hasBeenActive !== false) app.audio.startMusic();
  };
  root.addEventListener('pointerup', startGardenMusic, { once: true, signal: listeners.signal });
  root.addEventListener('keydown', startGardenMusic, { once: true, signal: listeners.signal });
  const modal = () => $('#pwDialog');
  const closeDialog = (restoreFocus = false) => { if (modal()) closeModal(modal(), { restoreFocus }); };
  function checkpoint() {
    arena?.scene.gesture?.cancel();
    const sim = arena?.scene.simulation;
    if (!attempt || sim?.phase !== 'ready' || sim.level !== PRISM_LEVELS[levelIndex]) return;
    const pristine = !sim.shots && sim.color === sim.level.colors[0] && sim.aim.x === 210 && sim.aim.y === 120;
    $('#pwTurnError').hidden = attempt.write(pristine ? null : sim.checkpoint());
  }
  const releaseArena = (keepRenderer = false) => {
    checkpoint();
    attempt = null;
    clearTimeout(startupTimer); startupTimer = null;
    closeDialog(); generation++;
    setGameplayPerformanceActive(false);
    cancelHaptics(); app.releaseWakeLock?.();
    if (!keepRenderer) {
      arena?.destroy(); arena = null;
    }
    delete root.dataset.pwFinishing;
    paused = false;
  };
  // The hub reads the current attempt before screenchange disposes the arena.
  function leave() {
    checkpoint();
    onHome();
  }
  const soundButton = () => `<button type="button" class="pw-icon-button" id="pwSound" aria-pressed="${app.save.getSetting('sound')}">${tr(app.save.getSetting('sound') ? 'sound' : 'soundOff')}</button>`;

  function shell(body) {
    setGameFullscreen(view === 'game');
    root.dataset.pwView = view;
    if (view === 'game') root.dataset.pwRegion = PRISM_LEVELS[levelIndex].zone;
    else delete root.dataset.pwRegion;
    root.innerHTML = `<div class="pw-shell">
      <header class="pw-header"><button type="button" class="pw-icon-button" id="pwBack" aria-label="${tr(view === 'map' ? 'home' : 'map')}">←</button>
         ${view === 'map' ? `<div class="pw-brand"><span class="pw-eyebrow">PRISM WORLDS</span><h1>${tr('garden')}</h1></div>` :
           `<div class="pw-level-heading"><p class="pw-eyebrow">${challenge ? tr('challenge') : `${tr('level')} ${folio(levelIndex)} / ${total}`}</p><h1>${escHTML(title(PRISM_LEVELS[levelIndex]))}</h1></div>`}
         <button type="button" class="pw-icon-button" id="pwMenu" aria-label="${tr('menu')}">${view === 'map' ? tr('menu') : glyph('garden-home')}</button>
        ${view === 'map' ? soundButton() : `<button type="button" class="pw-icon-button" id="pwPause" aria-label="${tr('pause')}">${glyph('pause')}</button>`}
       </header>${body}</div>${view === 'map' ? playDock('worlds') : ''}`;
    root.scrollTop = 0;
    const heading = root.querySelector('h1');
    if ($('#pwLinkNotice')) heading.setAttribute('aria-describedby', 'pwLinkNotice');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }

  function showMap(unavailable = false) {
    releaseArena(); view = 'map'; settled = false; challenge = false;
    app.audio.setMusicMode('menu'); app.audio.startMusic();
    const progress = prismProgress(app.save.data);
    const next = progress.unlocked;
    const complete = progress.completed === total;
    const savedIndex = prismResumeIndex(app.save, progress);
    const resume = savedIndex ?? (complete ? 0 : next);
    const regions = prismRegions(progress);
    const initialChapter = chapterOf(returnToLevel ? levelIndex : resume);
    shell(`${unavailable === true ? `<p class="pw-status" id="pwLinkNotice" role="status">${tr('unavailable')}</p>` : ''}<div class="pw-map-view">
      <section class="pw-world-art" aria-label="${tr('map')}"><div class="pw-atlas">${prismIsland(progress, null, true)}
        <nav class="pw-map-pins" aria-label="${tr('map')}">${regions.map((count, i) => `<button type="button" data-pw-pin="${i}" aria-label="${tr('region')} ${i + 1}: ${zoneName(i)}. ${tr('restored')}: ${count}/${regionSizes[i]}" aria-controls="pwChapterLevels" ${!complete && i === PRISM_LEVELS[next].zone ? 'aria-current="step"' : ''}>${count === regionSizes[i] ? '✓ ' : ''}${folio(i)}</button>`).join('')}</nav></div>
        <div class="pw-world-caption"><span>${tr('restored')} <strong>${progress.completed}/${total}</strong></span><span>✦ <strong>${progress.stars}/${total * 3}</strong> ${tr('stars')}</span>
          <span class="pw-blossom" id="pwBloomCount">✿ ${tr('blooms')} <strong>${progress.blooms.length}/${total}</strong></span></div>
      </section>
      <section class="pw-journey"><p class="pw-eyebrow">${tr('gardens')}</p><h2>${tr(complete ? 'complete' : 'adventure')}</h2>
        <button type="button" class="pw-primary" id="pwContinue"><b>${tr(savedIndex !== null ? 'inProgress' : complete ? 'replay' : progress.completed ? 'continue' : 'play')}<small>${tr('level')} ${folio(resume)} · ${escHTML(title(PRISM_LEVELS[resume]))}</small></b><span aria-hidden="true">↗</span></button>
        <p class="pw-intro">${tr(complete ? 'completeHelp' : 'routeHelp')}</p>
        <label class="pw-chapter-picker">${tr('chooseChapter')}<select id="pwChapter" aria-controls="pwChapterLevels">${chapters.map((_, i) => {
          const first = i * chapterSize, last = Math.min(first + chapterSize, total) - 1;
          const state = complete || last < next ? 'solved' : first > next ? 'sealed' : 'current';
          return `<option value="${i}">${tr('chapter')} ${folio(i)} · ${folio(first)}–${folio(last)} · ${tr(state)}</option>`;
        }).join('')}</select></label>
        <div class="pw-level-zones" id="pwChapterLevels"></div>
        <p class="pw-map-note">${total} ${getLanguage() === 'de' ? 'Rätsel · kein Zeitlimit · offline spielbar' : 'puzzles · no time limit · playable offline'}</p>
        <p class="pw-map-note">${tr('starHelp')} ${tr('bonus')}</p>
      </section></div>`);
    $('#pwContinue').onclick = () => loadLevel(resume);
    const picker = $('#pwChapter');
    function levelCard(index) {
      const level = PRISM_LEVELS[index], name = escHTML(title(level));
      const result = progress.levels[level.id], unlocked = index <= next;
      const current = index === next && !result;
      const ongoing = unlocked && PrismSimulation.restore(level, openPrismAttempt(app.save.auth, level).record);
      const state = result ? `${tr('solved')} · ${result.stars}/3 ${tr('stars')}` : tr(unlocked ? 'current' : 'locked');
      const collected = progress.blooms.includes(level.id);
      const label = ongoing ? tr('inProgress') : current ? tr('current') : '';
      const mark = result ? '✦'.repeat(result.stars) + '·'.repeat(3 - result.stars) : unlocked ? '→' : lock;
      return `<button type="button" class="pw-level${result ? ' pw-level--done' : ''}${current ? ' pw-level--next' : ''}"
        data-pw-level="${index}" ${unlocked ? '' : 'disabled'} ${current ? 'aria-current="step"' : ''}
        aria-label="${tr('level')} ${index + 1}: ${name}. ${state}${collected ? `. ${tr('collected')}` : ''}${ongoing ? `. ${label}` : ''}">
        <span class="pw-level-number">${folio(index)}</span><span class="pw-level-name">${name}${collected ? '<span class="pw-blossom" aria-hidden="true"> ✿</span>' : ''}${label ? `<small>${label}</small>` : ''}</span>
        <span class="pw-level-stars" aria-hidden="true">${mark}</span></button>`;
    }
    function renderChapter(chapter) {
      picker.value = String(chapter);
      const seen = new Set();
      $('#pwChapterLevels').innerHTML = chapters[chapter].map(({zone, indices}) => {
        const returning = seen.has(zone);
        seen.add(zone);
        return `<section class="pw-level-zone" data-pw-zone="${zone}" id="pwZone${indices[0]}">
          <div class="pw-region-heading${returning ? ' pw-return' : ''}">${returning ? '' : prismIsland(progress, zone)}
            <div><h3 tabindex="-1"><span>${tr('region')} ${zone + 1}</span> ${zoneName(zone)}</h3>
            <p>${tr('level')} ${folio(indices[0])}–${folio(indices.at(-1))} · ${tr('restored')} <strong>${regions[zone]}/${regionSizes[zone]}</strong></p></div></div>
          <div class="pw-level-grid">${indices.map(levelCard).join('')}</div></section>`;
      }).join('');
    }
    renderChapter(initialChapter);
    picker.onchange = () => renderChapter(Number(picker.value));
    for (const pin of root.querySelectorAll('[data-pw-pin]')) {
      pin.onclick = () => {
        const zone = Number(pin.dataset.pwPin), chapter = Number(picker.value);
        const local = chapters[chapter].filter(visit => visit.zone === zone);
        const visit = local.find(v => v.indices.at(-1) >= resume) || local.at(-1)
          || chapters.slice(chapter + 1).flat().find(v => v.zone === zone)
          || chapters.slice(0, chapter).flat().findLast(v => v.zone === zone);
        const index = visit.indices[0];
        if (chapterOf(index) !== chapter) renderChapter(chapterOf(index));
        const region = $(`#pwZone${index}`);
        region.scrollIntoView({ block: 'start', behavior: 'instant' });
        region.querySelector('h3').focus({ preventScroll: true });
      };
    }
    if (returnToLevel) {
      const card = root.querySelector(`[data-pw-level="${levelIndex}"]`);
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'center', behavior: 'instant' });
      returnToLevel = false;
    }
  }

  function makeDialog(heading, message, buttons, { dismiss, mode = 'error', progress } = {}) {
    closeDialog();
    modal()?.remove();
    const el = document.createElement('div');
    el.id = 'pwDialog'; el.className = 'pw-dialog'; el.setAttribute('aria-labelledby', 'pwDialogTitle');
    el.dataset.sheet = mode;
    el.setAttribute('aria-describedby', 'pwDialogMessage');
    const level = PRISM_LEVELS[levelIndex];
    el.innerHTML = `<section class="pw-dialog-card"><div class="pw-dialog-scroll"><span class="pw-eyebrow">${zoneName(level.zone)} · ${tr('level')} ${folio(levelIndex)}</span><h2 id="pwDialogTitle">${heading}</h2>
      ${mode === 'won' ? `<div class="pw-result-art">${resultArt(level.zone, progress)}</div>` : ''}
      ${mode === 'pause' || mode === 'lost' ? `<div class="pw-ledger"><strong>${escHTML(title(level))}</strong><span>${tr('crystals')} <b>${$('#pwCrystals').textContent}</b></span><span>${tr('pulses')} <b>${$('#pwPulses').textContent}</b></span></div>` : ''}
      <p id="pwDialogMessage" role="status">${message}</p><div class="pw-dialog-actions"></div></div><div class="pw-dialog-footer"></div></section>`;
    if (mode === 'lost' && contacts.length) {
      const trail = $('#pwTrail').cloneNode(true);
      trail.removeAttribute('id'); trail.querySelector('ol').removeAttribute('id');
      el.querySelector('#pwDialogMessage').before(trail);
    }
    for (const [id, label, action, primary] of buttons) {
      const button = document.createElement('button');
      button.id = id; button.type = 'button'; button.className = primary ? 'pw-primary' : 'pw-secondary'; button.textContent = label; button.onclick = action;
      el.querySelector(primary ? '.pw-dialog-footer' : '.pw-dialog-actions').appendChild(button);
    }
    root.querySelector('.pw-shell').appendChild(el);
    openModal(el, { initialFocus: '.pw-dialog-footer button:not(:disabled)', onDismiss: dismiss || showMap });
  }

  function pause() {
    if (!arena || paused || settled || view !== 'game') return;
    closePanel();
    checkpoint(); paused = true; arena.scene.setPaused(true);
    setGameplayPerformanceActive(false); cancelHaptics(); app.audio.stopMusic(); app.releaseWakeLock?.();
    makeDialog(tr('pause'), escHTML(BRIEFINGS[PRISM_LEVELS[levelIndex].id].objective[langIndex()]), [
      ['pwResume', tr('resume'), resume, true], ['pwPauseRestart', tr('restart'), restart], ['pwPauseMap', tr('toMap'), showMap],
    ], { dismiss: resume, mode: 'pause' });
  }

  function resume() {
    if (isAppInactive() || contextFailed) return;
    closeDialog(true); paused = false;
    arena?.scene.setPaused(false); setGameplayPerformanceActive(true);
    if (arena?.scene.objects) update(arena.scene.simulation.snapshot());
    app.audio.startMusic(); app.requestWakeLock?.();
  }

  function resultArt(zone, progress = prismProgress(app.save.data)) {
    const count = prismRegions(progress)[zone];
    return prismIsland(progress, zone) + (challenge ? '' : `<span class="pw-art-count">${tr('region')}&nbsp;${zone + 1} <strong>${count}/${regionSizes[zone]} ${tr('restored')}</strong></span>`);
  }

  function undoPulse() {
    if (!arena) return;
    arena.scene.undo();
    resetTrail();
    $('#pwStatus').textContent = BRIEFINGS[PRISM_LEVELS[levelIndex].id].objective[langIndex()];
  }

  async function finish(state) {
    if (settled) return;
    settled = true;
    setGameplayPerformanceActive(false); app.releaseWakeLock?.();
    const token = generation, sim = arena.scene.simulation;
    if (state.phase === 'lost') {
      arena.scene.settle();
      const retry = () => {
        closeDialog(); settled = false; arena.scene.setPaused(false); undoPulse(); $('#pwFire').focus({ preventScroll: true });
        app.requestWakeLock?.(); setGameplayPerformanceActive(true);
      };
      const lastMessage = $('#pwStatus').textContent;
      makeDialog(tr('lost'), `${lastMessage === tr('miss') ? '' : escHTML(lastMessage) + ' '}${tr('lostHelp')}`, [
        ['pwResultUndo', tr('undo'), retry, true],
        ['pwResultRestart', tr('restart'), restart], ['pwResultMap', tr('toMap'), showMap],
      ], { dismiss: retry, mode: 'lost' });
      return;
    }
    // Commit the genuine win immediately. Presentation neither delays storage
    // nor alters simulation time, rewards or eligibility. Catch before awaiting
    // the reveal so a rejected write can never become an unhandled rejection.
    const winningAttempt = attempt;
    const saveWin = () => savePrismWin(app.save, sim).then(saved => {
      if (saved) winningAttempt?.write(null);
      return Boolean(saved);
    }, () => false);
    const priorProgress = prismProgress(app.save.data);
    const saving = challenge ? Promise.resolve(true) : saveWin();
    root.dataset.pwFinishing = '';
    $('#pwStatus').textContent = tr('blooming');
    $('#pwSkipReveal').hidden = false;
    const presented = await arena.scene.presentCompletion();
    if (!presented || token !== generation) return;
    delete root.dataset.pwFinishing;
    $('#pwSkipReveal').hidden = true;
    const last = levelIndex === total - 1;
    makeDialog(tr(levelIndex === 0 ? 'firstBloom' : last && !challenge ? 'complete' : 'won'), challenge ? tr('challengeHelp') : tr('saving'), [
      ['pwNext', tr(challenge || last ? 'toMap' : 'next'), () => challenge || last ? showMap() : loadLevel(levelIndex + 1), true],
      ['pwResultReplay', tr(state.stars < 3 ? 'improve' : 'replay'), restart], ['pwShare', tr('share'), share],
    ], { mode: 'won', progress: priorProgress });
    const stars = document.createElement('div'); stars.className = 'pw-earned-stars'; stars.setAttribute('role', 'img'); stars.setAttribute('aria-label', `${state.stars}/3 ${tr('stars')}`);
    stars.textContent = '✦'.repeat(state.stars) + '·'.repeat(3 - state.stars);
    $('#pwDialogTitle').after(stars);
    const efficiency = document.createElement('p');
    efficiency.className = 'pw-efficiency';
    efficiency.textContent = tr('efficiency', { n: state.shots, par: sim.level.par });
    stars.after(efficiency);
    const next = $('#pwNext'); next.disabled = !challenge;
    if (!challenge && levelIndex < PRISM_LEVELS.length - 1) {
      const destination = document.createElement('small');
      const upcoming = PRISM_LEVELS[levelIndex + 1];
      destination.textContent = `${upcoming.zone !== sim.level.zone ? zoneName(upcoming.zone) + ' · ' : ''}${folio(levelIndex + 1)} · ${title(upcoming)}`;
      next.append(destination);
    }
    if (challenge) return;
    const persist = async (pending = null) => {
      $('#pwRetrySave')?.remove();
      const saved = await (pending || saveWin());
      if (token !== generation || !next.isConnected || contextFailed) return;
      if (saved) {
        delete modal().dataset.save;
        const progress = prismProgress(app.save.data);
        const best = progress.levels[sim.level.id];
        $('#pwDialogMessage').textContent = best && (best.stars > state.stars || best.bestShots < state.shots)
          ? tr('keptBest', { n: best.stars })
          : tr(levelIndex === 0 && !priorProgress.levels[sim.level.id] ? 'firstSaved' : 'saved');
        if (sim.earnedBloom) {
          const flower = document.createElement('span');
          flower.className = 'pw-blossom';
          flower.textContent = `✿ ${tr('collected')} · ${progress.blooms.length}/${total}`;
          efficiency.append(flower);
        } else if (!progress.blooms.includes(sim.level.id)) {
          $('#pwDialogMessage').append(` ${tr('bonus')}`);
        }
        $('.pw-result-art').innerHTML = resultArt(sim.level.zone);
        next.disabled = false;
        if (!modal().inert && (document.activeElement === modal() || document.activeElement === document.body)) next.focus({ preventScroll: true });
      } else {
        modal().dataset.save = 'error';
        $('#pwDialogMessage').textContent = tr('saveError');
        const button = document.createElement('button'); button.type = 'button'; button.id = 'pwRetrySave'; button.className = 'pw-secondary'; button.textContent = tr('retrySave'); button.onclick = () => persist();
        button.setAttribute('aria-describedby', 'pwDialogMessage');
        $('.pw-dialog-footer').prepend(button);
        $('#pwDialogMessage').scrollIntoView({ block: 'nearest', behavior: 'instant' });
        button.focus({preventScroll:true});
      }
    };
    await persist(saving);
  }

  function update(state) {
    if (view !== 'game') return;
    const sim = arena?.scene.simulation;
    if (!sim) return;
    const count = state.nodes.filter(n => n.kind === 'crystal'), active = count.filter(n => n.active).length;
    const remaining = sim.level.shots - state.shots;
    if ($('#pwPulses').textContent !== String(remaining)) {
      $('#pwPulses').textContent = String(remaining);
      $('#pwCharge').innerHTML = pulseCells(sim.level.shots, remaining);
    }
    $('#pwCrystals').textContent = `${active}/${count.length}`;
    const seals = $('#pwCrystalSeals').children;
    count.forEach((node, i) => { seals[i].dataset.awake = String(node.active); });
    $('#pwFire').disabled = state.phase !== 'ready' || paused;
    $('#pwTargetFire').disabled = $('#pwFire').disabled;
    if (sim.level.colors.length > 1) {
      $('#pwFire span').textContent = PRISM_COLORS[state.color].symbol;
      $('#pwFire').setAttribute('aria-label', `${tr('fire')}: ${energyName(state.color)}`);
    }
    // Keep focus on Undo when its last move is consumed. Disabling a focused
    // native button sends focus to body, where Enter is the launch shortcut.
    $('#pwUndo').setAttribute('aria-disabled', String(!state.canUndo || paused));
    for (const button of root.querySelectorAll('[data-pw-color]')) {
      button.disabled = state.phase !== 'ready'; button.setAttribute('aria-pressed', String(button.dataset.pwColor === state.color));
    }
    $('#pwAimControls').disabled = state.phase !== 'ready';
    for (const button of root.querySelectorAll('[data-pw-target]')) {
      const node = state.nodes.find(n => n.id === button.dataset.pwTarget);
      button.disabled = state.phase !== 'ready' || Boolean(node?.active);
      const label = button.querySelector('small');
      if (label) label.textContent = tr(node.kind === 'switch' ? node.active ? 'unlatched' : 'latched' : node.active ? 'awake' : 'asleep');
    }
    if (state.gates.length) $('#pwGateState').textContent = `${tr('gate')} · ${tr(state.gates.every(g => g.open) ? 'unlatched' : 'latched')}`;
    if (state.phase === 'ready') checkpoint();
    if (state.phase === 'won' || state.phase === 'lost') finish(state);
  }

  function resetTrail() {
    contacts = [];
    $('#pwTrail').hidden = true;
    $('#pwTrailList').replaceChildren();
  }

  function recordContact(event, sim) {
    const { kind, color, surface } = event;
    const node = sim.nodes.find(n => n.id === event.id);
    const mark = { reflect: node?.slope === '/' ? '╱' : '╲', paint: '◎', switch: 'ϟ', activate: PRISM_COLORS[color]?.symbol, mismatch: '≠', miss: '×' }[kind];
    if (!mark) return;
    const name = { reflect: 'mirror', paint: 'paint', switch: 'switch', activate: 'crystal', mismatch: 'wrong', miss: surface === 'wall' || surface === 'gate' ? surface : 'edge' }[kind];
    const list = $('#pwTrailList');
    const group = contacts.at(-1);
    let chip;
    if (kind === 'activate' && group?.kind === kind && group.color === color) {
      group.count++;
      chip = list.lastElementChild;
    } else {
      contacts.push({ kind, color, count: 1 });
      chip = document.createElement('li');
      chip.style.setProperty('--energy', PRISM_COLORS[color]?.css || 'var(--pw-text)');
      list.append(chip);
    }
    const n = contacts.at(-1).count;
    const label = `${tr(name)}${kind === 'paint' || kind === 'activate' ? ` · ${energyName(color)}` : ''}${n > 1 ? ` ×${n}` : ''}`;
    chip.setAttribute('aria-label', label); chip.title = label;
    chip.textContent = `${mark} ${tr(name)}${n > 1 ? ` ×${n}` : ''}`;
    $('#pwTrail').hidden = false;
  }

  function signal(event) {
    if (view !== 'game' || paused) return;
    const el = $('#pwStatus'), sim = arena.scene.simulation;
    if (event.kind === 'launch') resetTrail();
    recordContact(event, sim);
    const messages = { launch: 'launch', reflect: 'reflect', paint: 'paintHit', switch: 'switchHit', mismatch: 'mismatch', miss: 'miss' };
    const message = event.kind === 'miss' && event.surface === 'gate' ? 'hitGate'
      : event.kind === 'miss' && event.surface === 'wall' ? 'hitWall' : messages[event.kind];
    if (message) el.textContent = tr(message);
    if (event.kind === 'miss' && event.surface === 'edge') {
      const prior = contacts.at(-2);
      if (contacts.some(c => c.kind === 'switch')) el.textContent = tr('opened');
      else if (prior?.kind === 'reflect') el.textContent = tr('offMirror');
      else if (prior?.kind === 'paint') el.textContent = tr('offRing', { energy: energyName(prior.color) });
    }
    if (event.kind === 'mismatch') {
      const hit = sim.nodes.find(n => n.id === event.id);
      if (hit) el.textContent = tr(sim.level.colors.includes(hit.color) ? 'chooseSymbol' : 'ringSymbol', { energy: energyName(hit.color) });
    }
    if (event.kind === 'settled' && event.phase === 'ready' && contacts.at(-1)?.kind === 'activate') {
      const asleep = sim.nodes.filter(n => n.kind === 'crystal' && !n.active);
      const groups = [...new Set(asleep.map(n => n.color))].map(color => `${asleep.filter(n => n.color === color).length} × ${energyName(color)}`);
      el.textContent = tr('more', { groups: groups.join(', ') });
    }
    app.audio.prismContact(event);
    if (event.kind === 'bloom') $('#pwBloom').textContent = `✿ ✓ ${tr('lit')}`;
    if (event.kind === 'activate') {
      const n = contacts.at(-1).count;
      el.textContent = n === 1 ? tr('firstHit') : tr('chain', { n });
      if (!event.depth) haptic('correct', app.save);
    }
  }

  function restart() {
    const slot = attempt;
    attempt = null; // releaseArena must not write the position just discarded.
    loadLevel(levelIndex, challenge, slot);
  }

  function loadLevel(index, freePlay = false, restartedSlot = null) {
    if (!Number.isInteger(index) || !PRISM_LEVELS[index] || (!freePlay && index > prismProgress(app.save.data).unlocked)) return;
    const previousStage = arena?.scene.onRendered && !contextFailed ? $('#pwArena') : null;
    releaseArena(Boolean(previousStage)); levelIndex = index; challenge = freePlay; view = 'game'; settled = false;
    if (!freePlay) rememberPlay(app.save, 'garden');
    contextFailed = false;
    const level = PRISM_LEVELS[index], token = generation;
    if (!freePlay && !restartedSlot) selectPrismAttempt(app.save.auth, level);
    attempt = freePlay ? null : restartedSlot || openPrismAttempt(app.save.auth, level);
    const cleared = !restartedSlot || restartedSlot.write(null);
    const restored = !restartedSlot && PrismSimulation.restore(level, attempt?.record);
    const briefing = BRIEFINGS[level.id];
    // Board reading order stays fixed when crystals awaken or the gate opens.
    const targets = [...level.nodes].sort((a, b) => a.y - b.y || a.x - b.x);
    let sighted = null, forecastKey = null;
    contacts = [];
    const panelHeader = key => `<header><strong>${tr(key)}</strong><button type="button" class="pw-icon-button" data-pw-close aria-label="${getLanguage()==='de' ? 'Schließen' : 'Close'}">${glyph('close')}</button></header>`;
    shell(`<div class="pw-play-view">
      <div class="pw-play-layout">
        <div class="pw-stats">
          <div><span class="pw-access">${tr('crystals')}</span><span id="pwCrystalSeals" aria-hidden="true">${level.nodes.filter(n => n.kind === 'crystal').map(n => `<i data-energy="${n.color}" style="--energy:${PRISM_COLORS[n.color].css}"></i>`).join('')}</span><strong id="pwCrystals">0</strong></div>
          <output id="pwAimReadout" class="pw-aim-readout" aria-label="${tr('aimValue', { degrees: 0 })}" aria-live="off">0°</output>
          <div><span class="pw-access">${tr('pulses')}</span><span class="pw-charge" id="pwCharge" aria-hidden="true">${pulseCells(level.shots, level.shots)}</span><strong id="pwPulses">${level.shots}</strong></div>
        </div>
        <div class="pw-stage"><div class="pw-arena" id="pwArena"><p class="pw-loading">${tr('loading')}</p><button type="button" id="pwSkipReveal" class="pw-reveal-skip" hidden>${tr('skipReveal')} <span aria-hidden="true">→</span></button></div></div>
        <section class="pw-console" aria-label="${tr('controls')}">
         <div class="pw-tools">
         <button type="button" class="pw-text-button" id="pwUndo" aria-label="${tr('undo')}" title="${tr('undo')}" aria-disabled="true">${glyph('garden-undo')}</button>
         <div class="pw-colors" ${level.colors.length === 1 ? 'hidden' : ''} aria-label="${getLanguage() === 'de' ? 'Energie wählen' : 'Choose energy'}">${level.colors.map(color => `<button type="button" data-pw-color="${color}" style="--energy:${PRISM_COLORS[color].css}" aria-pressed="${color === level.colors[0]}" aria-label="${energyName(color)}"><span aria-hidden="true">${PRISM_COLORS[color].symbol}</span></button>`).join('')}</div>
         <details class="pw-panel pw-targets" name="pw-panel"><summary aria-label="${tr('pick')}" title="${tr('pick')}">${glyph('garden-target')}</summary>
          <div class="pw-flyout">${panelHeader('pick')}
         <div class="pw-sighting"><span>${tr('forecast')}</span><output id="pwForecast" aria-live="off"></output>${level.gates.length ? '<strong id="pwGateState"></strong>' : ''}</div>
         <div class="pw-target-picker" role="group" aria-label="${tr('target')}">${targets.map(n => `<button type="button" class="pw-secondary" data-pw-target="${n.id}" aria-pressed="false"><span class="pw-node-mark" aria-hidden="true" style="--energy:${PRISM_COLORS[n.color]?.css || '#f3eddc'}">${nodeMark(n)}</span><span>${escHTML(targetLabel(n, targets))}${['switch','crystal'].includes(n.kind) ? '<small></small>' : ''}</span></button>`).join('')}</div>
         <div class="pw-help-tools"><button type="button" id="pwTargetFire" class="pw-primary">${tr('fire')}</button></div></div></details>
         <details class="pw-panel pw-info" name="pw-panel"><summary aria-label="${tr('controls')}" title="${tr('controls')}">?</summary>
          <div class="pw-flyout">${panelHeader('controls')}
          <p>${escHTML(briefing.objective[langIndex()])}</p>
         <div id="pwTrail" class="pw-trail" hidden><span>${tr('trail')}</span><ol id="pwTrailList" aria-label="${tr('trail')}"></ol></div>
         <div class="pw-goal"><span>${tr(level.par === 1 ? 'parOne' : 'par', { n: level.par })}</span>
           <span id="pwBloom" class="pw-blossom"></span></div>
         <details class="pw-help pw-hint"><summary>${tr('hint')}</summary><p class="pw-tip">${escHTML(briefing.tip[langIndex()])}</p></details>
         <p>${tr('controlHelp')}</p><p>${tr('fieldHelp')} ${tr('guide')}</p>${soundButton()}
        <button type="button" class="pw-quick" id="pwQuickColors"><span aria-hidden="true">⚡</span> ${tr('quick')} <small>Arcade · ${CONFIG.DURATION_BLITZ} s</small> →</button>
        ${freePlay ? `<p class="pw-map-note">${tr('challengeHelp')}</p>` : ''}
          </div></details>
         <button type="button" class="pw-text-button" id="pwRestart" aria-label="${tr('restart')}" title="${tr('restart')}">${glyph('refresh')}</button>
         </div>
         <fieldset id="pwAimControls" class="pw-aim-controls" aria-label="${tr('angle')}"><button type="button" id="pwLeft" class="pw-secondary" aria-label="${tr('left')}">‹</button><button type="button" id="pwFire" class="pw-primary" aria-label="${tr('fire')}"><span aria-hidden="true">${PRISM_COLORS[level.colors[0]].symbol}</span>${getLanguage()==='de' ? 'Impuls' : 'Launch'}</button><button type="button" id="pwRight" class="pw-secondary" aria-label="${tr('right')}">›</button></fieldset>
         <p id="pwStatus" class="pw-access" role="status" aria-live="polite">${restored ? tr('continued') : index === 0 ? tr('gesture') : escHTML(briefing.objective[langIndex()])}</p>
         <p id="pwTurnError" role="status" ${cleared ? 'hidden' : ''}>${tr('turnError')}</p>
      </section></div></div>`);
    try {
      startupTimer = setTimeout(() => {
        if (token !== generation) return;
        releaseArena();
        makeDialog('Prism Worlds', tr('graphicsError'), [['pwGraphicsRetry', tr('restart'), () => loadLevel(index, freePlay), true], ['pwGraphicsBack', tr('home'), leave]]);
      }, 10000);
      const callbacks = {
        beforeShot: checkpoint,
        gardenRestored: Boolean(prismProgress(app.save.data).levels['first-light']),
        ready: () => {
          if (token !== generation) return;
          clearTimeout(startupTimer); startupTimer = null;
          $('#pwArena .pw-loading')?.remove();
          if (isAppInactive()) pause();
        },
        state: state => { if (token === generation) update(state); },
        aim: (point, first, aligned, chain, lit) => {
          if (token !== generation) return;
          const degrees = Math.round(Math.atan2(point.x - level.launch.x, level.launch.y - point.y) * 180 / Math.PI);
          const readout = $('#pwAimReadout');
          readout.textContent = `${degrees > 0 ? '+' : ''}${degrees}°`;
          readout.setAttribute('aria-label', tr('aimValue', { degrees }));
          const node = level.nodes.find(n => n.x === point.x && n.y === point.y);
          if (sighted !== node) {
            if (sighted) root.querySelector(`[data-pw-target="${sighted.id}"]`).setAttribute('aria-pressed', 'false');
            if (node) root.querySelector(`[data-pw-target="${node.id}"]`).setAttribute('aria-pressed', 'true');
            sighted = node;
          }
          const key = `${first?.id || first?.surface}:${aligned}:${chain}:${lit}`;
          if (forecastKey !== key) {
            const hit = level.nodes.find(n => n.id === first?.id);
            const label = hit ? targetLabel(hit, targets) : first ? tr(['gate','wall'].includes(first.surface) ? first.surface : 'edge') : '—';
            const flower = lit ? `✓ ${tr('lit')}` : aligned ? tr('aligned') : tr('bonus');
            $('#pwBloom').textContent = `✿ ${flower}`;
            $('#pwForecast').textContent = label + (chain ? ` · ${tr('crystals')}: ${chain}` : '') + (aligned ? ` · ✿ ${flower}` : '');
            forecastKey = key;
          }
        },
        signal: event => { if (token === generation) signal(event); },
        contextLost: event => {
          if (token !== generation) return;
          event.preventDefault(); checkpoint(); contextFailed = true; paused = true;
          arena?.scene.endCompletion(false);
          delete root.dataset.pwFinishing;
          $('#pwSkipReveal').hidden = true;
          arena?.scene.setPaused(true);
          setGameplayPerformanceActive(false); app.releaseWakeLock?.(); cancelHaptics();
          makeDialog('Prism Worlds', tr('context'), [['pwGraphicsRestart', tr('resume'), () => loadLevel(index, freePlay), true], ['pwGraphicsMap', tr('toMap'), showMap]], { dismiss: showMap });
        },
      };
      if (previousStage) {
        const placeholder = $('#pwArena');
        previousStage.replaceChildren(arena.game.canvas, ...placeholder.children);
        placeholder.replaceWith(previousStage);
        arena.changeLevel(level, callbacks, policy(), restored);
      } else {
        arena = createPrismArena($('#pwArena'), level, callbacks, policy(), restored);
      }
      app.audio.setMusicMode('garden'); startGardenMusic();
      app.requestWakeLock?.(); setGameplayPerformanceActive(true);
    } catch {
      releaseArena();
      makeDialog('Prism Worlds', tr('graphicsError'), [['pwGraphicsRetry', tr('restart'), () => loadLevel(index, freePlay), true], ['pwGraphicsBack', tr('home'), leave]]);
    }
    $('#pwFire').onclick = $('#pwTargetFire').onclick = () => {
      closePanel();
      arena?.scene.fire();
    };
    $('#pwLeft').onclick = () => arena?.scene.rotateAim(-5);
    $('#pwRight').onclick = () => arena?.scene.rotateAim(5);
    $('#pwUndo').onclick = event => {
      if (event.currentTarget.getAttribute('aria-disabled') === 'false') undoPulse();
      else event.stopPropagation();
    };
    $('#pwRestart').onclick = restart;
    $('#pwPause').onclick = pause;
    $('#pwSkipReveal').onclick = () => arena?.scene.endCompletion(true);
  }

  async function share() {
    const level = PRISM_LEVELS[levelIndex];
    const url = prismChallengeUrl(level.id, location.href, Boolean(window.Capacitor?.isNativePlatform?.()));
    const text = tr('shareText', { name: title(level) });
    const payload = { title: tr('shareTitle'), text, url };
    if (await tryNativeShare(payload)) return;
    if (navigator.share) {
      try { await navigator.share(payload); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    await appDialog({ returnFocus: $('#pwShare'), title: tr('share'), message: text, copyText: url });
  }

  on(root, 'click', event => {
    const target = event.target.closest('button');
    if (!target || target.disabled) return;
    if (target.hasAttribute('data-pw-close')) return closePanel();
    if (view === 'map' && ['play','collection'].includes(target.dataset.action)) onHub(target.dataset.action);
    if (target.id === 'pwMenu') leave();
    if (target.id === 'pwQuickColors') onQuickColors();
    if (target.id === 'pwBack') view === 'map' ? leave() : showMap();
    if (target.id === 'pwSound') {
      const sound = !app.save.getSetting('sound');
      app.save.setSetting('sound', sound).catch(() => appDialog({ title: 'Prism Worlds', message: tr('preferenceError') }));
      app.audio.toggle(sound); target.setAttribute('aria-pressed', String(sound)); target.textContent = tr(sound ? 'sound' : 'soundOff');
    }
    if (target.dataset.pwLevel != null) {
      returnToLevel = true;
      loadLevel(Number(target.dataset.pwLevel));
    }
    if (target.dataset.pwColor && arena?.scene.selectColor(target.dataset.pwColor)) {
      $('#pwStatus').textContent = tr('energyReady', { energy: energyName(target.dataset.pwColor) });
    }
    if (target.dataset.pwTarget) {
      const node = arena?.scene.simulation.nodes.find(n => n.id === target.dataset.pwTarget);
      if (node) arena.scene.setAim(node);
    }
  });
  on(document, 'keydown', event => {
    if (app.currentScreen === 'prism' && root.hasAttribute('data-pw-finishing') && event.key === 'Escape') {
      event.preventDefault(); arena?.scene.endCompletion(true); return;
    }
    if (app.currentScreen !== 'prism' || !arena || paused || settled) return;
    if (event.key === 'Escape') { event.preventDefault(); if (!closePanel()) pause(); return; }
    if (event.target.closest('details,button,input,select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); arena.scene.rotateAim(event.key === 'ArrowLeft' ? -5 : 5); }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) arena.scene.fire();
    }
  });
  const suspend = () => { arena?.scene.endCompletion(true); pause(); };
  on(document, 'visibilitychange', () => { if (document.hidden) suspend(); });
  on(window, 'scs:native-pause', suspend);
  on(window, 'pagehide', checkpoint);
  on(window, 'scs:motionpreference', () => arena?.scene.setPolicy(policy()));
  on(window, 'scs:perftier', () => arena?.scene.setPolicy(policy()));
  on(window, 'resize', () => { if (window.innerHeight < 400 && view === 'game') pause(); });
  on(window, 'scs:screenchange', ({ detail }) => { if (detail.id !== 'prism') cleanup?.(); });

  cleanup = () => {
    listeners.abort(); releaseArena();
    root.innerHTML = ''; app.prismNavigation = null; cleanup = null;
    delete root.dataset.pwView;
    delete root.dataset.pwRegion;
  };
  app.prismNavigation = {
    back: () => { if (view === 'map') leave(); else if (!paused && !settled) { if (!closePanel()) pause(); } else showMap(); },
    rendererState: () => arena?.scene.solid ? { ...arena.scene.solid.snapshot(), loopRunning: Boolean(arena.game.loop.running), tier: arena.scene.policy.tier } : null,
  };
  showScreen('prism', app);
  const requested = PRISM_LEVELS.findIndex(level => level.id === challengeId);
  if (requested >= 0) loadLevel(requested, true);
  else if (challengeId !== null) showMap(true);
  else if (play) {
    const progress = prismProgress(app.save.data);
    loadLevel(prismResumeIndex(app.save, progress) ?? (progress.completed === total ? 0 : progress.unlocked));
  } else showMap();
}
