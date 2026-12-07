// Eight eighth notes per bar. The menu's E–G–D stamp reappears in the
// sorting ostinato and, in longer notes, across the garden's two-bar phrases.
// Both the packaged recordings and the live fallback read this score.
export const tempi = {menu:76, blitz:116, classic:88, endless:80, competition:126, garden:64};
export const bars = 32;
export const voices = {
  wood:  {attack:.003, partials:[[1,1,.15],[2.72,.34,.037],[4.12,.15,.018]]},
  key:   {attack:.007, partials:[[1,1,.43],[2,.25,.19],[3.02,.16,.09]]},
  bass:  {attack:.016, partials:[[1,1,.45],[2,.4,.21],[3,.12,.1]]},
  glass: {attack:.045, partials:[[1,1,1.08],[2.01,.22,.59],[3,.13,.32]]},
};
const harmonicRoots = [48,48,53,55,45,53,50,55];
const fastLine = [64,0,67,0,62,0,0,0,0,67,0,69,67,0,64,0];
const quietLine = [64,0,0,67,0,0,62,0,0,0,0,0,0,0,0,0];
const replies = [67,69,72,69,64,67,62,64];

export function scoreStep(mode, step, sound) {
  const bar = Math.floor(step / 8) % bars, slot = step % 8;
  const phrase = Math.floor(bar / 4), root = harmonicRoots[phrase];
  const fast = mode === 'blitz' || mode === 'competition';
  const garden = mode === 'garden', menu = mode === 'menu';
  const quiet = mode === 'endless' || garden;
  const line = fast ? fastLine : quietLine;
  const note = line[(garden ? Math.floor(step / 2) : step) % line.length];

  if (note && (!garden || step % 2 === 0) && (!quiet || bar % 4 < 2)) {
    sound(garden ? 'glass' : 'key', note + (phrase === 5 ? 12 : 0), fast ? .13 : .16, -.12);
  }
  if (bar % 4 === 3 && slot === 4) sound(garden ? 'glass' : 'key', replies[phrase], .12, .22);
  if (slot === 0 && (!quiet || bar % 2 === 0)) sound('bass',root, fast ? .19 : .15,0);
  if ((menu || garden) && bar % 2 === 0 && slot === 5) sound('glass',root + 19,.065,.26);
  if (fast || mode === 'classic') {
    if (slot === 0 || slot === 4) sound('wood',slot === 0 ? 52 : 55,.16,0);
    if (fast && slot === 6 && bar % 4 !== 3) sound('wood',62,.075,.22);
    if ((mode === 'competition' || phrase % 2 === 1) && slot === 3) sound('wood',67,.055,-.24);
    if (slot === 6 && bar % 2 === 1) sound('bass',root + 7,.11,0);
  } else if (menu && bar % 2 === 1 && slot === 4) sound('wood',55,.09,.16);
}
