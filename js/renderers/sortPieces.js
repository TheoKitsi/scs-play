import { COLORBLIND_MARKS, COLORBLIND_PATTERNS } from '../config.js';

// The digit identifies the pigment, even on a shape trial in Mix.
export function sortPattern(mode, colorIndex) {
  if (mode !== 'klassik' && mode !== 'mix') return null;
  return COLORBLIND_PATTERNS[colorIndex] ?? null;
}

export function previewPrint(mode, colorIndex, colorblind = true) {
  const pattern = sortPattern(mode, colorIndex);
  return pattern ? `<small class="preview-print" aria-hidden="true"${colorblind ? '' : ' data-forced-only'}>${COLORBLIND_MARKS[pattern]}</small>` : '';
}
