import { CONFIG } from '../config.js';
import { previewPrint } from './sortPieces.js';
import { shapeSVG } from './shapes.js';

// A sampled Klassik drag, from the centre to the matching lower-left key.
// Widths, active colours, fingertip and particle types follow Effects._drawTrail.
function trailSample(trail, taskColor) {
  const color = trail.id === 'rainbow' ? 'hsl(3,90%,60%)' : trail.color || taskColor;
  const startY = 84, endX = 35, endY = 119;
  const path = `M120 ${startY} Q88 102 ${endX} ${endY}`;
  const flecks = trail.id === 'fire' || trail.id === 'stardust' ? [0,1,2,3,4,5].map(i => {
    const u = (i + 1) / 7;
    const x = endX + (120 - endX) * u, y = endY + (startY - endY) * u - (i % 3) * 2;
    return `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * .4}" fill="${trail.id === 'stardust' ? '#FFE08080' : i % 2 ? '#FF440060' : '#FFD70050'}"/>`;
  }).join('') : '';
  return `<g class="design-trace" style="color:${color}" fill="none" stroke-linecap="round">
    <g class="design-bloom">
      <path d="${path}" stroke="currentColor" stroke-width="${20 + 2 * trail.width}" opacity=".145"/>
      <path d="${path}" stroke="currentColor" stroke-width="${8 + trail.width}" opacity=".31"/>
    </g>
    <path d="${path}" stroke="currentColor" stroke-width="${trail.width}"/>
    <g class="design-flecks">${flecks}</g>
    <circle cx="${endX}" cy="${endY}" r="9" fill="currentColor" opacity=".15"/>
    <circle cx="${endX}" cy="${endY}" r="3.5" fill="currentColor"/><circle cx="${endX}" cy="${endY}" r="1.7" fill="white"/>
  </g>`;
}

/** Static, inert shop scene. Uses the real theme tokens and trail definitions;
 * never applies a theme to the profile, starts a game or allocates a canvas. */
export function designPreview(type, id, themeId = 'default', colorblind = false, trailId = 'default') {
  const theme = type === 'themes' ? id : themeId;
  const safeTheme = CONFIG.THEMES.some(item => item.id === theme) ? theme : 'default';
  const trail = CONFIG.TRAILS.find(item => item.id === (type === 'trails' ? id : trailId)) || CONFIG.TRAILS[0];
  const colors = CONFIG.COLORS[colorblind ? 'colorblind' : 'normal'];
  const print = i => previewPrint('klassik', i, colorblind);
  return `<span class="design-preview theme-${safeTheme}" data-design-type="${type === 'themes' ? 'themes' : 'trails'}" data-preview-trail="${trail.id}" aria-hidden="true">
    ${colors.slice(0, 4).map((color, i) => `<span class="design-slot design-slot--${i}" style="--target-color:${color}">${shapeSVG('square', color, 32)}${print(i)}</span>`).join('')}
    <svg viewBox="0 0 240 156" focusable="false">
      ${trailSample(trail, colors[2])}
    </svg>
    <span class="design-object">${shapeSVG('square', colors[2], 48)}${print(2)}</span>
  </span>`;
}
