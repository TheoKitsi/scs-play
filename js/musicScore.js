// Beyond the Horizon. Eight eighth notes per bar, four variations on a
// seaside refrain. The packaged recordings and live fallback share the score.
export const tempi = {menu:76, blitz:116, classic:88, endless:80, competition:126, garden:64};
export const bars = 32;
export const voices = {
  wood:  {attack:.003, partials:[[1,1,.15],[2.72,.34,.037],[4.12,.15,.018]]},
  key:   {attack:.007, partials:[[1,1,.43],[2,.25,.19],[3.02,.16,.09]]},
  bass:  {attack:.016, partials:[[1,1,.45],[2,.4,.21],[3,.12,.1]]},
  glass: {attack:.045, partials:[[1,1,1.08],[2.01,.22,.59],[3,.13,.32]]},
  pluck: {attack:.004, partials:[[1,1,.31],[2,.36,.15],[3,.24,.14],[4.01,.08,.08]]},
  pad:   {attack:.13, partials:[[1,.75,.93],[1.003,.32,.71],[2,.13,.66]]},
};
// Bass and three upper voices: Fmaj7, G6, Em7, Am7, Dm9, G7, Cmaj7, C7.
const chords = [
  [41,57,60,64], [43,55,59,64], [40,55,59,62], [45,55,60,64],
  [38,53,60,64], [43,53,59,62], [36,55,59,64], [48,55,58,64],
];
const refrain = [
  [69,0,72,0,76,0,74,72], [71,0,0,67,0,69,71,0],
  [67,0,71,0,74,0,76,0], [72,0,0,0,69,0,67,0],
  [65,0,69,0,72,0,76,74], [71,0,67,0,69,0,71,0],
  [72,0,0,0,67,0,64,0], [0,0,67,0,70,0,67,0],
];
const bridge = [
  [76,0,0,72,0,69,0,67], [74,0,0,71,0,67,0,0],
  [71,0,74,76,0,0,79,0], [76,0,0,72,0,0,69,0],
  [74,0,0,72,69,0,65,0], [67,0,69,0,71,0,74,0],
  [76,0,0,0,72,0,0,0], [70,0,0,0,0,0,0,0],
];
const arpeggio = [1,2,3,2,1,3,2,3];

export function scoreStep(mode, step, sound) {
  const bar = Math.floor(step / 8) % bars, slot = step % 8;
  const phrase = Math.floor(bar / 8), measure = bar % 8;
  const chord = chords[measure], root = chord[0];
  const fast = mode === 'blitz' || mode === 'competition';
  const garden = mode === 'garden', menu = mode === 'menu';
  const lead = (phrase === 2 ? bridge : refrain)[measure][slot];
  if (!slot) sound('bass',root, fast ? .16 : .115,0);
  if (mode === 'endless') {
    if (slot === 2 || slot === 6) sound('key', chord[slot === 2 ? 2 : 3],.09,.12);
    if (phrase % 2 && slot === 4) sound('glass',chord[1]+12,.055,-.18);
    return;
  }
  if (!fast && (slot === 0 || slot === 2)) sound('pad',chord[slot ? 3 : 1],.064,.21);
  if (garden) {
    if (lead && slot % 4 === 0) sound('glass',lead,.086,-.14);
    if (slot === 5) sound('pluck',chord[2],.067,.24);
    return;
  }
  if (lead && !(phrase === 1 && measure < 4) && (mode !== 'classic' || slot % 2 === 0)) {
    sound(mode === 'competition' ? 'pluck' : 'key',lead,fast ? .12 : .105,-.12);
  }
  if (slot % 2 || (fast && phrase > 0)) {
    sound('pluck',chord[arpeggio[slot]],fast ? .07 : .055, .27);
  }
  if (menu) {
    if (phrase && slot === 4) sound('wood',55,.058,.12);
    if (measure % 2 && slot === 6) sound('glass',chord[3]+12,.04,.22);
    return;
  }
  if (slot === 0 || slot === 4) sound('wood',slot ? 55 : 47,fast ? .12 : .075,0);
  if (slot === 3 || (fast && slot === 6)) sound('bass',root + (slot === 3 ? 7 : 12),.095,0);
  if (mode === 'competition' && slot % 4 === 2) sound('wood',69,.085,-.22);
}
