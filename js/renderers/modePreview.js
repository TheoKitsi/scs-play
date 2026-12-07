import { CONFIG, targetPalette } from '../config.js';
import { t } from '../i18n.js';
import { previewPrint } from './sortPieces.js';
import { shapeSVG } from './shapes.js';
import { arenaWorld } from './arenaWorld.js';
import { directionIcon } from './icons.js';
import { MATERIAL_ASSETS } from '../engine/materialAssets.js';

function pieceLayout(mode, colors, colorblind) {
  const shapes = mode === 'expert' ? CONFIG.SHAPES_EXPERT : CONFIG.SHAPES_BEGINNER;
  const tile = (i, shape = shapes[i]) => shapeSVG(mode === 'klassik' ? 'square' : shape, colors[i], 48) + previewPrint(mode, i, colorblind);
  const tiles = shapes.map((_, i) => `<span class="preview-object preview-object--${i + 1}">${tile(i)}</span>`).join('');
  if (!['klassik', 'beginner', 'mix'].includes(mode)) return tiles;
  // In Mix the colour matches the star but the silhouette matches the circle.
  // In Formen the neutral stimulus demonstrates a shape-only decision.
  const sample = mode === 'beginner' ? shapeSVG(shapes[2], '#E5E7EB') : tile(3, shapes[0]);
  const rule = mode === 'mix' ? `<b class="preview-sort-rule">${t('chaos_rule_color')}</b>` : '';
  return `${tiles}<span class="preview-sample">${sample}</span>${rule}`;
}

/** Static scene used by both mode selection surfaces. */
export function modePreview(mode, colorblind = false, defer = false) {
  const world = arenaWorld(mode);
  mode = world.id;
  const colors = targetPalette(mode)[colorblind ? 'colorblind' : 'normal'];
  const labels = {
    mathe: '<span class="preview-equation">2 × 4<span>= ?</span></span>',
    wissen: '<span class="preview-question">?<span>···</span></span>',
    memo: '<span class="preview-recall">?</span>',
    sequenz: '<span class="preview-sequence"><i>1</i><i>2</i><i>3</i></span>',
    stroop: `<span class="preview-ink" style="color:${colors[1]}">Aa</span>`,
    fokus: `<span class="preview-arrows">${directionIcon('←')}<b>${directionIcon('→')}</b>${directionIcon('←')}</span>`,
  };
  const content = labels[mode] || pieceLayout(mode, colors, colorblind);
  return `<span class="mode-preview mode-preview--${mode}" data-world-family="${world.family}" aria-hidden="true">
    <span class="mode-material"><img ${defer ? 'data-src' : 'src'}="${MATERIAL_ASSETS.decks[world.deck]}" alt="" loading="lazy" decoding="async" width="768" height="1024"></span>${content}
  </span>`;
}
