// Each instrument has a static identity, independent of the current answer.
const WORLDS = {
  klassik: {family:'sort', room:'optics', metal:'#deae79', icon:'M5 5h14v14H5Z'},
  beginner: {family:'sort', room:'archive', metal:'#baa3da', icon:'m3 17 6-12 6 12ZM15 9h6v6'},
  mix: {family:'sort', room:'calculus', metal:'#c5b88a', icon:'M2 5h9v9H2zM9 20l6-12 7 12Z'},
  expert: {family:'sort', room:'optics', metal:'#9ec9da', icon:'m17 6-3 8-8 3 3-8Z'},
  mathe: {family:'think', room:'calculus', metal:'#8bcfba', icon:'M3 9h10M8 4v10m7-3h6m-6 5h6'},
  wissen: {family:'think', room:'archive', metal:'#e4bc79', icon:'M2 5q6-2 10 2 4-4 10-2v13q-6-2-10 2-4-4-10-2Zm10 2v13'},
  memo: {family:'memory', room:'archive', metal:'#db9cb3', icon:'M7 4h13v14H7zM4 7v14h13'},
  sequenz: {family:'memory', room:'archive', metal:'#9cb9ef', icon:'M2 14h4V8h4v10h4V5h4v9h4'},
  stroop: {family:'reflex', room:'optics', metal:'#d8a6c5', icon:'M3 17 8 5l5 12M5 13h6m3-7h7m-3.5 0v11'},
  fokus: {family:'reflex', room:'calculus', metal:'#9fd2c4', icon:'M3 5v14m4-7h13m-5-5 5 5-5 5'},
  chaos: {family:'reflex', room:'optics', metal:'#e8a385', icon:'M2 6h5l10 12h5m-4-4 4 4-4 4M2 18h5l3-4m4-5 3-3h5m-4-4 4 4-4 4'},
};
const ALIASES = {ultra:'expert', algebra:'mathe', worte:'wissen', hauptstaedte:'wissen'};

export function arenaWorld(mode) {
  const id = Object.hasOwn(WORLDS, mode) ? mode : Object.hasOwn(ALIASES, mode) ? ALIASES[mode] : 'klassik';
  const {family, room, metal} = WORLDS[id];
  return {id, family, metal, deck:id === 'mix' ? 'beginner' : id, room:`img/scenery/${room}.webp`};
}

export function instrumentMark(world) {
  return `<svg class="instrument-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${WORLDS[world.id].icon}"/></svg>`;
}
