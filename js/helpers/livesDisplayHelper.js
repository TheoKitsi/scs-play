import app from '../appState.js';
import { setText } from './dom.js';

export function updateLivesDisplay() {
  setText('#homeLivesCount', app.save.getLives());
}
