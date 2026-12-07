import { CONFIG } from '../../config.js';
import { getLanguage, t } from '../../i18n.js';

// The cue and receipt name the same action, independently of any live item.
const guides = {
  klassik: ['Finde dieselbe Farbe.', 'Match the color.', 'Farben zugeordnet', 'Colors matched'],
  beginner: ['Finde denselben Umriss.', 'Match the outline.', 'Umrisse erkannt', 'Outlines matched'],
  mix: ['Erst Farbe, dann Form.', 'First color, then shape.', 'Nach Regel zugeordnet', 'Matched by rule'],
  expert: ['Finde die Form im Ring.', 'Match the shape on the ring.', 'Formen auf dem Ring gefunden', 'Shapes found on the ring'],
  mathe: ['Wähle das Ergebnis.', 'Pick the result.', 'Rechnungen gelöst', 'Equations solved'],
  wissen: ['Wähle die Antwort.', 'Pick the answer.', 'Fragen richtig beantwortet', 'Questions answered correctly'],
  memo: ['Merk dir die Kartenplätze.', 'Remember the card positions.', 'Karten wiedergefunden', 'Cards located'],
  sequenz: ['Spiel die Lichtfolge nach.', 'Repeat the light sequence.', 'Schritte nachgespielt', 'Steps repeated correctly'],
  stroop: ['Wähle die Schriftfarbe.', 'Pick the ink color.', 'Schriftfarben erkannt', 'Ink colors identified'],
  fokus: ['Folge dem mittleren Pfeil.', 'Follow the middle arrow.', 'Pfeilrichtungen erkannt', 'Arrow directions identified'],
  chaos: ['Welche Regel gilt diesmal?', 'Which rule is in play this time?', 'Regeln richtig angewandt', 'Rules applied correctly'],
};
export function roundGuide(mode) {
  const lang = getLanguage();
  return guides[mode]?.[lang === 'de' ? 0 : 1] || CONFIG.RULE_LABELS[lang]?.[mode] || '';
}

export function roundReceipt(stats) {
  const action = guides[stats.mode]?.[getLanguage() === 'de' ? 2 : 3];
  return action ? `${action}: ${stats.correct} / ${stats.total}` : t('result_round_help', stats);
}

// A single ephemeral receipt, including a continuation. No question history.
let misses = null;
export function beginMissReceipt(id) { misses = { id, picks: 0, late: 0 }; }
export function noteMiss(id, late) {
  if (misses?.id === id) misses[late ? 'late' : 'picks']++;
}
export function missReceipt(id) {
  return misses?.id === id && (misses.picks || misses.late) ? misses : null;
}

export function clockFact(game) {
  const de = getLanguage() === 'de';
  if (game.practice) return [t('practice_mode'), '∞'];
  if (game.playType === 'endless') return [de ? 'Rundenleben' : 'Round lives', game.endlessLives];
  return [de ? 'Restzeit' : 'Time left', `${Math.max(0, game.timer)} s`];
}
