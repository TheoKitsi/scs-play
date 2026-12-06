/* Authored, deterministic puzzles. Coordinates belong to the simulation, not
   the device. Solutions are test fixtures in scripts, never shipped hints. */
import { LOWER_GARDENS } from './gardens/lower.js';
import { TERRACE_GARDENS } from './gardens/terraces.js';
import { UPPER_GARDENS } from './gardens/upper.js';

const crystal = (id, x, y, color = 'mint') => ({ id, kind: 'crystal', x, y, color });
const mirror = (id, x, y, slope = '/') => ({ id, kind: 'mirror', x, y, slope });
const paint = (id, x, y, color) => ({ id, kind: 'paint', x, y, color });
const relay = (id, x, y) => ({ id, kind: 'switch', x, y });
const gate = (id, x, y, width, height) => ({ id, kind: 'gate', x, y, width, height });

export const PRISM_COLORS = Object.freeze({
  mint: { hex: 0x78efc0, css: '#78efc0', symbol: '◆', de: 'Mint · Raute', en: 'Mint · diamond' },
  amber: { hex: 0xffcc76, css: '#ffcc76', symbol: '●', de: 'Gold · Kreis', en: 'Gold · circle' },
  violet: { hex: 0xc2a2ff, css: '#c2a2ff', symbol: '▲', de: 'Violett · Dreieck', en: 'Violet · triangle' },
});

export const PRISM_LEVELS = Object.freeze([
  { id: 'first-light', name: ['Erstes Licht', 'First light'], zone: 0, par: 1, shots: 3, colors: ['mint'],
    nodes: [crystal('a', 210, 170), crystal('b', 145, 112), crystal('c', 76, 76)] },
  { id: 'resonance', name: ['Hinter dem Stein', 'Beyond the stone'], zone: 0, par: 1, shots: 3, colors: ['mint'],
    walls: [{ x: 103, y: 396, width: 78, height: 20 }],
    nodes: [mirror('m', 255, 328, '\\'), crystal('a', 123, 361)] },
  { id: 'two-frequencies', name: ['Zwei Frequenzen', 'Two frequencies'], zone: 0, par: 2, shots: 4, colors: ['mint', 'amber'],
    nodes: [crystal('a', 112, 180), crystal('b', 165, 110), crystal('c', 290, 180, 'amber'), crystal('d', 300, 270, 'amber')] },
  { id: 'around-the-ruins', name: ['An den Ruinen vorbei', 'Around the ruins'], zone: 0, par: 1, shots: 3, colors: ['mint'],
    walls: [{ x: 178, y: 246, width: 64, height: 28 }],
    nodes: [crystal('a', 100, 150), crystal('b', 170, 80)] },
  { id: 'right-turn', name: ['Lichtkurve', 'A turn of light'], zone: 1, par: 1, shots: 3, colors: ['mint'],
    walls: [{ x: 259, y: 367, width: 73, height: 16 }],
    nodes: [mirror('m', 170, 308), crystal('a', 295, 333), crystal('b', 315, 238)] },
  { id: 'other-side', name: ['Die andere Seite', 'The other side'], zone: 1, par: 1, shots: 3, colors: ['mint'],
    walls: [{ x: 97, y: 400, width: 72, height: 16 }],
    nodes: [mirror('m', 255, 328, '\\'), crystal('a', 123, 361), crystal('b', 102, 264)] },
  { id: 'golden-hour', name: ['Goldene Stunde', 'Golden hour'], zone: 1, par: 1, shots: 3, colors: ['mint'],
    nodes: [paint('p', 177, 343, 'amber'), crystal('a', 144, 178, 'amber'), crystal('b', 76, 146, 'amber'), crystal('c', 167, 90, 'amber')] },
  { id: 'prism-garden', name: ['Prismengarten', 'Prism garden'], zone: 1, par: 2, shots: 4, colors: ['mint'],
    nodes: [paint('p', 150, 338, 'violet'), crystal('a', 90, 168, 'violet'), crystal('b', 150, 104, 'violet'), crystal('c', 320, 215), crystal('d', 300, 128)] },
  { id: 'open-the-sky', name: ['Öffne den Himmel', 'Open the sky'], zone: 2, par: 2, shots: 4, colors: ['mint'],
    gates: [gate('g', 40, 250, 340, 16)],
    nodes: [relay('s', 115, 338), crystal('a', 210, 145), crystal('b', 286, 135)] },
  { id: 'the-sun-engine', name: ['Das Sonnenwerk', 'The sun engine'], zone: 2, par: 2, shots: 4, colors: ['mint'],
    gates: [gate('g', 40, 240, 340, 16)],
    nodes: [relay('s', 310, 350), paint('p', 210, 320, 'amber'), crystal('a', 210, 150, 'amber'), crystal('b', 135, 130, 'amber'), crystal('c', 285, 130, 'amber')] },
  { id: 'light-weaver', name: ['Lichtweber', 'Light weaver'], zone: 2, par: 1, shots: 3, colors: ['mint', 'violet'],
    gates: [gate('g', 238, 124, 65, 12)],
    nodes: [mirror('m', 158, 352), relay('s', 265, 388), mirror('n', 308, 402), paint('p', 266, 276, 'violet'), crystal('a', 230, 169, 'violet'), crystal('b', 282, 83, 'violet')] },
  { id: 'world-awake', name: ['Eine Welt erwacht', 'A world awake'], zone: 2, par: 3, shots: 5, colors: ['mint'],
    gates: [gate('g', 40, 220, 340, 16)],
    nodes: [relay('s', 95, 390), mirror('m', 210, 330), mirror('n', 335, 330), paint('p', 335, 257, 'amber'), crystal('a', 335, 128, 'amber'), crystal('b', 285, 68, 'amber'), crystal('c', 60, 155), crystal('d', 100, 80)] },
  { id: 'split-chord', name: ['Geteilter Akkord', 'Split chord'], zone: 0, par: 3, shots: 5, colors: ['mint','amber'],
    walls: [{x:202,y:105,width:16,height:94}],
    nodes: [crystal('a',165,148,'amber'),crystal('b',257,148,'amber'),crystal('c',115,302),crystal('d',75,220)] },
  { id: 'borrowed-light', name: ['Geliehenes Licht', 'Borrowed light'], zone: 0, par: 2, shots: 4, colors: ['mint','amber'],
    nodes: [paint('p',263,336,'violet'),crystal('a',316,164,'violet'),crystal('b',345,83,'violet'),crystal('c',120,205,'amber'),crystal('d',72,123,'amber')] },
  { id: 'countermelody', name: ['Gegenstimme', 'Countermelody'], zone: 1, par: 2, shots: 4, colors: ['mint','violet'],
    walls: [{x:275,y:418,width:47,height:14},{x:98,y:418,width:47,height:14}],
    nodes: [mirror('m',155,330),crystal('a',83,386,'violet'),mirror('n',265,330,'\\'),crystal('b',337,386)] },
  { id: 'echo-well', name: ['Echobrunnen', 'Echo well'], zone: 1, par: 2, shots: 4, colors: ['mint'],
    nodes: [mirror('m',174,328),paint('p',230,339,'amber'),crystal('a',299,353,'amber'),crystal('b',335,257,'amber'),paint('q',110,367,'violet'),crystal('c',42,271,'violet')] },
  { id: 'relay-duet', name: ['Staffelduett', 'Relay duet'], zone: 2, par: 2, shots: 4, colors: ['mint','amber'],
    gates: [gate('g',45,249,330,16)],
    nodes: [relay('s',163,352),crystal('a',116,196,'amber'),crystal('b',63,123,'amber'),crystal('c',303,177),crystal('d',355,99)] },
  { id: 'three-voices', name: ['Das Abendkonzert', 'Evening concert'], zone: 2, par: 3, shots: 5, colors: ['mint','amber'],
    gates: [gate('g',50,274,320,14)],
    nodes: [relay('s',205,338),crystal('a',200,168),paint('p',124,350,'violet'),crystal('b',38,192,'violet'),mirror('m',267,326,'\\'),crystal('c',162,359,'amber')] },
  ...LOWER_GARDENS, ...TERRACE_GARDENS, ...UPPER_GARDENS,
].map(level => Object.freeze({ launch: { x: 210, y: 508 }, chainRadius: 116, walls: [], gates: [], ...level })));
