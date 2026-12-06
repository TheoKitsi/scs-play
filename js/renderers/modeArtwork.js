import { arenaWorld } from './arenaWorld.js';

/* Between tasks, show the setting without displaying a playable example. */
export function modeArtwork(mode) {
  return `<img class="arcade-room-art" src="${arenaWorld(mode).room}" alt="" decoding="async">`;
}
