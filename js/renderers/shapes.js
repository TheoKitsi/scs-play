// All sizes use the same silhouette and lighting, including the small
// preview pieces. The middle of the face retains its literal task colour.
const FACES = {
  circle: '<circle cx="50" cy="47" r="43"/>',
  square: '<rect x="7" y="4" width="86" height="86" rx="13"/>',
  triangle: '<path d="M47 6Q50 0 53 6L94 84Q97 90 90 90H10Q3 90 6 84Z"/>',
  star: '<path d="M50 3 63 31 94 36 71 58 76 89 50 75 24 89 29 58 6 36 37 31Z"/>',
  diamond: '<path d="M50 3 94 47 50 91 6 47Z"/>',
  hexagon: '<path d="M50 3 89 25 89 69 50 91 11 69 11 25Z"/>',
  pentagon: '<path d="M50 3 94 35 77 87 23 87 6 35Z"/>',
  cross: '<path d="M34 4H66V31H93V63H66V90H34V63H7V31H34Z"/>',
  heart: '<path d="M50 87C39 78 7 55 7 31 7 6 37 0 50 21 63 0 93 6 93 31 93 55 61 78 50 87Z"/>',
  crescent: '<path d="M69 6A44 44 0 1 0 69 88C33 78 33 16 69 6Z"/>',
  arrow: '<path d="M6 33H49V4L94 47 49 90V61H6Z"/>',
  bolt: '<path d="M58 3 18 55H45L37 91 82 37H55Z"/>',
};

let paintId = 0;

export function shapeSVG(shape, color, size = 48, bonus = null) {
  const face = Object.hasOwn(FACES, shape) ? FACES[shape] : '';
  const light = `shape-light-${++paintId}`;
  return `<svg class="material-shape" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" focusable="false"${bonus ? ` data-bonus="${bonus}"` : ''} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="${light}" cx=".17" cy=".05" r="1.05">
        <stop stop-color="#fff" stop-opacity=".44"/>
        <stop offset=".31" stop-color="#fff" stop-opacity="0"/>
        <stop offset=".84" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".26"/>
      </radialGradient>
    </defs>
    <g transform="translate(0 5)" fill="${color}">${face}</g>
    <g transform="translate(0 5)" fill="#000" opacity=".38">${face}</g>
    <g data-material-face="" fill="${color}">${face}</g>
    <g data-shape-light="" fill="url(#${light})" stroke="url(#${light})" stroke-width="1.6" stroke-linejoin="round">${face}</g>
  </svg>`;
}
