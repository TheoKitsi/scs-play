import { PRISM_LEVELS } from '../game/prism/levels.js';
import { MATERIAL_ASSETS } from '../engine/materialAssets.js';

export function prismRegions(progress) {
  return [0, 1, 2].map(zone => PRISM_LEVELS.filter(level => level.zone === zone && progress?.levels?.[level.id]).length);
}

const foliage = ['#96c09e', '#abc6ca', '#c8b687'];
const flower = ['#f2ba9e', '#d2c4ea', '#ffe2a0'];
const ledge = [[162, 312], [470, 315], [227, 329], [409, 331], [287, 342], [352, 342]];

function hangingGarden(zone, count) {
  // Nine growth stages per hanging plant give all 54 later wins their own
  // silhouette. At full restoration the six pendants are all in flower.
  return ledge.map(([x, y], i) => {
    const stage = Math.min(9, Math.max(0, Math.ceil((count - 6 - i) / 6)));
    if (!stage) return '';
    const length = 11 + stage * 6;
    return `<g transform="translate(${x} ${y}) scale(${i % 2 ? -1 : 1} 1)">
      <path d="M-2 0 Q11 20 1 ${length} Q4 28 -4 0Z" fill="#517a69"/>
      <path d="M4 13 Q-13 12 -16 0 Q-1 -1 4 13Z M4 ${length - 4} q1 -17 15 -21 q-1 16 -15 21Z" fill="${foliage[zone]}"/>
      ${stage === 9 ? `<path d="M2 ${length - 8} q-15 -6 -11 6 q3 10 12 13 q14 -6 15 -16 q-4 -8 -16 -3Z" fill="${flower[zone]}"/>` : ''}
    </g>`;
  }).join('');
}

// The small relief fits *inside* the opaque body of every local plate, so
// no fallback edges bleed through the transparent margin when decoding works.
function relief(zone, count) {
  const marks = [
    '<path d="m316 226 18 32 -17 16 -16 -19Z" fill="#b3d6c6"/><path d="m316 226 1 48 17 -16Z" fill="#709e95"/>',
    '<path d="m278 237 29 8v32l-29 -8Zm51 8 29 -8v32l-29 8Z" fill="#b9cddd"/>',
    '<ellipse cx="320" cy="254" rx="28" ry="23" fill="#776653"/><ellipse cx="317" cy="250" rx="23" ry="20" fill="#dfc491"/>',
  ];
  return `<g>
    <path d="M99 254 C109 332 196 378 320 379 C456 379 534 327 541 254Z" fill="#45606a"/>
    <path d="M115 271 Q165 354 312 376 Q174 365 124 302Z" fill="#66817d"/>
    <ellipse cx="320" cy="254" rx="219" ry="71" fill="${foliage[zone]}"/>
    ${marks[zone]}${Array.from({ length: Math.min(count, 6) }, (_, i) =>
      `<ellipse cx="${215 + i * 41}" cy="${292 + Math.sin(i * Math.PI / 5) * 9}" rx="7" ry="5" fill="${flower[zone]}"/>`).join('')}
  </g>`;
}

/** One local seven-frame contact sheet per region, used at every map size. */
export function prismIsland(progress, zone = null, atlas = false) {
  const regions = prismRegions(progress);
  const island = (index, x = 0, y = 0, width = 640, height = 480) => {
    const count = regions[index];
    return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 640 480" overflow="hidden" data-pw-region="${index}" data-restored="${count}">
      ${relief(index, count)}
      <image href="${MATERIAL_ASSETS.islands[index]}" x="${-Math.min(6, count) * 640}" width="4480" height="480"/>
      ${hangingGarden(index, count)}</svg>`;
  };
  if (Number.isInteger(zone) && zone >= 0 && zone <= 2) return `<svg class="pw-islands pw-islands--region" viewBox="0 0 640 480" aria-hidden="true" focusable="false">${island(zone)}</svg>`;
  // On the atlas leave space below each bowl for the three real pin buttons.
  return `<svg class="pw-islands" viewBox="0 0 600 400" aria-hidden="true" focusable="false">
    ${island(1, 143, atlas ? -25 : -5, 325, 244)}
    ${island(0, -34, atlas ? 116 : 134, 350, 263)}
    ${island(2, 283, atlas ? 116 : 134, 350, 263)}
  </svg>`;
}
