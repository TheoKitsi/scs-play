/* Static architecture, never stimulus data. Shared by the stage and previews. */
const WORLDS = {
  klassik: { family: 'sort', path: 'M8 32V22H18M82 22H92V32M8 68V78H18M82 78H92V68M12 38V62M88 38V62M20 14H36M64 14H80M20 86H36M64 86H80' },
  beginner: { family: 'sort', path: 'M18 12H82L94 24V76L82 88H18L6 76V24ZM24 19H76M24 81H76M13 30V70M87 30V70' },
  expert: { family: 'sort', path: 'M50 7V13M50 87V93M7 50H13M87 50H93M20 20L25 25M75 75L80 80M20 80L25 75M75 25L80 20M33 10L35 16M65 84L67 90M10 33L16 35M84 65L90 67M10 67L16 65M84 35L90 33M33 90L35 84M65 16L67 10' },
  mathe: { family: 'think', path: 'M8 18V82H92M8 25H12M8 35H14M8 45H12M8 55H14M8 65H12M8 75H14M20 78V82M30 76V82M40 78V82M50 76V82M60 78V82M70 76V82M80 78V82M90 76V82M20 20H88V70' },
  wissen: { family: 'think', path: 'M10 25L46 18V78L10 85ZM54 18L90 25V85L54 78ZM17 32L38 28M17 42L38 38M17 52L32 49M62 28L83 32M62 38L83 42M68 49L83 52M46 18L50 21L54 18M46 78L50 81L54 78' },
  memo: { family: 'memory', path: 'M10 32L22 18H78L90 32M10 68L22 82H78L90 68M17 36L27 25H73L83 36M17 64L27 75H73L83 64M24 40L32 32H68L76 40M24 60L32 68H68L76 60' },
  sequenz: { family: 'memory', path: 'M24 15H40M60 15H76M24 85H40M60 85H76M15 24V40M15 60V76M85 24V40M85 60V76M17 17H21V21H17ZM79 17H83V21H79ZM17 79H21V83H17ZM79 79H83V83H79Z' },
  stroop: { family: 'reflex', path: 'M12 22H40M12 28H34M60 22H88M66 28H88M12 72H34M12 78H40M66 72H88M60 78H88M10 38L18 42M10 48L18 52M10 58L18 62M82 38L90 42M82 48L90 52M82 58L90 62' },
  fokus: { family: 'reflex', path: 'M20 12H12V20M80 12H88V20M12 80V88H20M80 88H88V80M34 17A36 36 0 0 1 66 17M83 34A36 36 0 0 1 83 66M66 83A36 36 0 0 1 34 83M17 66A36 36 0 0 1 17 34' },
  chaos: { family: 'reflex', path: 'M12 32V18H34L40 24H60L66 18H88V32M12 68V82H34L40 76H60L66 82H88V68M8 40L18 34V46L8 52ZM82 54L92 48V60L82 66ZM30 12L36 18M64 82L70 88M70 12L64 18M36 82L30 88' },
};
const ALIASES = { ultra: 'expert', algebra: 'mathe', worte: 'wissen', hauptstaedte: 'wissen' };
// Permanent maker's marks, never generated from the current task. They are
// also the coloured inlay on the real instrument, independent of answer ink.
const INLAYS = {
  klassik: ['#deae79', 'M4 17 10 5l7 12ZM2 12h5m8-1 7-3m-6 6 6 1m-5 2 4 3'],
  beginner: ['#baa3da', 'M3 15 8 5l5 10ZM12 17l5-8 5 8-5 4Z'],
  expert: ['#9ec9da', 'M12 2v3m10 7h-3m-7 10v-3M2 12h3m12-5-3 7-7 3 3-7Zm-7 3 4 4'],
  mathe: ['#8bcfba', 'M3 6h18M3 12h18M3 18h18M6 4v4m3-4v4m6 2v4m3-4v4M7 16v4m3-4v4'],
  wissen: ['#e4bc79', 'M2 5q6-2 10 2 4-4 10-2v13q-6-2-10 2-4-4-10-2Zm10 2v13M5 9l4 1m6 0 4-1'],
  memo: ['#db9cb3', 'M7 4h13v14H7zM4 7v14h13m-4-14 3 4-3 4-3-4Z'],
  sequenz: ['#9cb9ef', 'M2 14h4V8h4v10h4V5h4v9h4M3 21h18'],
  stroop: ['#d8a6c5', 'M3 17 8 5l5 12M5 13h6m3-7h7m-3.5 0v11M3 21h18'],
  fokus: ['#9fd2c4', 'M3 9V4h5m8 0h5v5m0 7v5h-5m-8 0H3v-5m3-4h12m-5-5 5 5-5 5'],
  chaos: ['#e8a385', 'M2 6h5l10 12h5m-4-4 4 4-4 4M2 18h5l3-4m4-5 3-3h5m-4-4 4 4-4 4'],
};
const ROOMS = {
  klassik:'arcade-optics.svg', beginner:'sunhall.webp', expert:'arcade-orbit.svg',
  mathe:'arcade-register.svg', wissen:'archive.webp', memo:'arcade-recall.svg',
  sequenz:'arcade-recall.svg', stroop:'arcade-optics.svg', fokus:'arcade-orbit.svg', chaos:'moonhall.webp',
};
// Opaque architectural relief, drawn once. No stimulus/target data is accepted.
const DECKS = {
  klassik: 'M4 12H96V88H4ZM8 16V84H92V16Z',
  beginner: 'M14 4H86L98 16V84L86 96H14L2 84V16ZM17 9L7 19V81L17 91H83L93 81V19L83 9Z',
  expert: 'M28 3H72L97 28V72L72 97H28L3 72V28ZM30 9L9 30V70L30 91H70L91 70V30L70 9Z',
  mathe: 'M2 8H98V92H2ZM6 15V88H94V15Z',
  wissen: 'M2 10Q27 4 48 12L50 15L52 12Q73 4 98 10V91Q74 85 52 93H48Q26 85 2 91ZM7 16V85Q27 80 46 87V18Q27 10 7 16ZM54 18V87Q73 80 93 85V16Q73 10 54 18Z',
  memo: 'M8 3H92V32H8ZM12 7V28H88V7ZM8 68H92V97H8ZM12 72V93H88V72Z',
  sequenz: 'M3 3H31V31H3ZM8 8V26H26V8ZM69 3H97V31H69ZM74 8V26H92V8ZM3 69H31V97H3ZM8 74V92H26V74ZM69 69H97V97H69ZM74 74V92H92V74Z',
  stroop: 'M2 10H98V18H2ZM2 82H98V90H2ZM2 30H6V70H2ZM94 30H98V70H94Z',
  fokus: 'M50 2A48 48 0 1 0 50 98A48 48 0 1 0 50 2ZM50 7A43 43 0 1 1 50 93A43 43 0 1 1 50 7Z',
  chaos: 'M2 8H36L42 14H62L68 8H98V27H93V14H71L65 20H39L33 14H7V27H2ZM2 73H7V86H29L35 80H61L67 86H93V73H98V92H64L58 86H38L32 92H2Z',
};

export function arenaWorld(mode) {
  const id = Object.hasOwn(WORLDS, mode) ? mode : Object.hasOwn(ALIASES, mode) ? ALIASES[mode] : 'klassik';
  return { id, ...WORLDS[id], metal: INLAYS[id][0], room: `img/scenery/${ROOMS[id]}` };
}

export function instrumentMark(world) {
  return `<svg class="instrument-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${INLAYS[world.id][1]}"/></svg>`;
}

export function arenaBlueprint(mode) {
  const world = arenaWorld(mode);
  return `<svg class="arena-blueprint" data-world="${world.id}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="world-engraving" d="${world.path}"/><path class="world-deck" fill-rule="evenodd" d="${DECKS[world.id]}"/></svg>`;
}
