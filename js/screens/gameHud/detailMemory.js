import { CONFIG } from '../../config.js';
import { getLanguage, t } from '../../i18n.js';

const views = new WeakMap();

export function sequenceDirectionOption(save) {
  const label = document.createElement('label');
  label.className = 'sequence-direction-option';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = !!save.getSetting('sequenzDirections');
  input.onchange = () => save.rememberSetting('sequenzDirections', input.checked);
  label.append(input, getLanguage() === 'de' ? 'Richtungen beim Zeigen ansagen' : 'Announce directions during playback');
  return label;
}

export function sequencePauseRule(game) {
  const de = getLanguage() === 'de';
  if (!game.practice) {
    if (game._seqPhase !== 'idle' || game._seqReplayPending) {
      return de ? 'Beim Fortsetzen wird dieselbe Folge von Anfang an gezeigt.' : 'Resuming replays the same sequence from the start.';
    }
    return de ? 'Die nächste Folge beginnt nach dem Fortsetzen.' : 'The next sequence starts when you resume.';
  }
  if (game._seqPhase === 'go') {
    const n = game._seqInputIndex + 1;
    return de ? `Nach dem Fortsetzen gibst du Schritt ${n} ein.` : `Resume to enter step ${n}.`;
  }
  return de ? 'Nach dem Fortsetzen zeigst du die Richtungen weiter in deinem Tempo an.'
    : 'Resume to keep viewing directions at your own pace.';
}

function mount(host, game) {
  const panel = host.ownerDocument.createElement('div');
  panel.className = 'memory-readout';
  panel.innerHTML = '<strong id="deckInstruction" aria-live="polite" aria-atomic="true"></strong><span id="memoryProgressNote"></span><button type="button" class="memory-action" hidden></button>';
  host.replaceChildren(panel);
  const [title, note, action] = panel.children;
  action.onclick = () => {
    if (game.isMemoMode) game.coverMemoPractice();
    else game.advanceSequenzPractice();
    if (action.hidden) host.closest('#game').querySelector('.corner-shape[data-dir="ul"]')?.focus({ preventScroll: true });
  };
  host.closest('#game').querySelector('#centerPlatform')?.setAttribute('aria-describedby', 'deckInstruction memoryProgressNote');
  const view = { panel, title, note, action };
  views.set(host, view);
  return view;
}

export function updateMemory(root, game, phase, lang, announceDirections = false) {
  const mode = game.mode;
  if (mode !== 'memo' && mode !== 'sequenz') return;
  const host = root.querySelector('#modeDetail');
  if (!host) return;
  let view = views.get(host);
  if (view?.panel.parentNode !== host) view = mount(host, game);

  const de = lang === 'de';
  const memo = mode === 'memo';
  const total = memo ? CONFIG.MEMO_REVEAL_EVERY : game._seqPattern?.length || 0;
  const n = Math.min(total, Math.max(0, (memo ? game._memoCorrectSinceReveal : game._seqInputIndex) || 0));
  const state = phase === 'watch' ? 'watch' : memo ? 'recall' : game._seqRetry ? 'retry'
    : total > 0 && n === total ? 'complete' : phase === 'ready' ? 'ready' : 'recall';
  let title, note, action = '';
  if (memo) {
    title = state === 'watch' ? (de ? 'Merk dir die Plätze.' : 'Remember the positions.')
      : (de ? 'Wo war das Symbol?' : 'Where was the symbol?');
    const remaining = total - n;
    note = state === 'watch' ? '' : de ? `${remaining} Treffer bis zum Aufdecken`
      : `${remaining} ${remaining === 1 ? 'hit' : 'hits'} to reveal`;
    if (game.practice && state === 'watch') action = de ? 'Jetzt verdecken' : 'Cover now';
  } else if (state === 'retry') {
    const reason = game._seqRetry === 'timeout' ? (de ? 'Zeit vorbei' : 'Time ran out') : (de ? 'Falsches Feld' : 'Wrong pad');
    title = `${de ? 'Schritt' : 'Step'} ${n + 1}: ${reason}.`;
    if (game.endlessLives > 0) title += de ? ' Gleiche Folge noch einmal.' : ' Retry the same sequence.';
    note = '';
  } else if (state === 'watch') {
    const index = game._seqWatchIndex;
    title = game._seqReplayPending ? (de ? 'Merk dir dieselbe Folge.' : 'Remember the same sequence.')
      : (de ? 'Merk dir die Lichtfolge.' : 'Watch the lights in order.');
    // Exactly one already-shown direction. Never render history or read ahead.
    if (!game.paused && (game.practice || announceDirections) && index >= 0) {
      title = `${de ? 'Schritt' : 'Step'} ${index + 1}/${total}: ${t(`direction_${game._seqPattern[index]}`)}`;
    }
    if (game.practice) {
      if (index < 0) action = de ? 'Erste Richtung zeigen' : 'Show first direction';
      else if (index + 1 < total) action = de ? 'Nächste Richtung' : 'Next direction';
      else action = de ? 'Jetzt nachspielen' : 'Play it back now';
    }
    note = '';
  } else if (state === 'recall') {
    title = de ? 'Spiel die Folge nach.' : 'Play the sequence back.';
    if (game.practice && n > 0) title = de ? `Richtig. Weiter mit Schritt ${n + 1}.` : `Correct. Enter step ${n + 1}.`;
    note = `${n} / ${total} ${de ? 'richtig' : 'correct'}`;
  } else if (state === 'complete') {
    title = de ? 'Folge geschafft' : 'Sequence complete';
    note = `${total} / ${total} ${de ? 'richtig' : 'correct'}`;
  } else {
    title = de ? 'Gleich geht’s los' : 'Get ready';
    note = '';
  }
  if (view.panel.dataset.mode !== mode) view.panel.dataset.mode = mode;
  if (view.panel.dataset.state !== state) view.panel.dataset.state = state;
  if (view.title.textContent !== title) view.title.textContent = title;
  if (view.note.textContent !== note) view.note.textContent = note;
  if (view.action.textContent !== action) view.action.textContent = action;
  if (view.action.hidden !== !action) view.action.hidden = !action;
}
