import { CONFIG } from '../../config.js';
import { t } from '../../i18n.js';

const ruleCues = {
  de: { color: 'Farbe zuordnen', shape: 'Form zuordnen', size: 'Größe vergleichen', math: 'Ergebnis finden', stroop: 'Schriftfarbe wählen' },
  en: { color: 'Match the color', shape: 'Match the shape', size: 'Match the size', math: 'Find the result', stroop: 'Match the ink' },
};

export function ruleCue(rule, lang) {
  return (ruleCues[lang] || ruleCues.en)[rule];
}

// Keep the current engine rule visible even during the gap between stimuli.
export function updateFocus(root, game, phase, lang) {
  if (!root || (game?.mode !== 'chaos' && game?.mode !== 'mix' && !root.hasAttribute('data-focus-rule'))) return;
  const label = root.querySelector('#modeRuleLabel');
  const rule = game?.mode === 'mix' ? game.mixRule : game?.mode === 'chaos' && (game._chaosRule || game.currentShape?.chaosRule);
  const text = ruleCue(rule, lang);
  if (game?.mode === 'mix' && game.currentShape?.stimulusId && label) {
    const length = CONFIG.MIX_RULE_BLOCK;
    const beat = 1 + (game.currentShape.stimulusId - 1) % length;
    const next = rule === 'color' ? 'shape' : 'color';
    const count = `${beat}/${length}`;
    const cue = beat === length ? `${count} → ${t('chaos_rule_' + next)}` : count;
    if (label.dataset.beat !== cue) label.dataset.beat = cue;
  } else if (game?.mode !== 'mix' && label?.hasAttribute('data-beat')) {
    label.removeAttribute('data-beat');
  }
  if (!label || !text) {
    if (label?.dataset.focusCue && label.textContent === label.dataset.focusCue) label.textContent = '';
    if (label?.dataset.focusCue) delete label.dataset.focusCue;
    root.removeAttribute('data-focus-rule');
    return;
  }
  if (label.textContent !== text) label.textContent = text;
  if (label.dataset.focusCue !== text) label.dataset.focusCue = text;
  if (root.dataset.focusRule !== rule) root.dataset.focusRule = rule;
}
