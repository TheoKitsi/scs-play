/* Authored solution inputs. Test data only; not copied into the shipped game. */
import { PRISM_LEVELS } from '../../js/game/prism/levels.js';
import { GARDEN_SOLUTIONS } from './prism-solutions/gardens.mjs';

export const PRISM_SOLUTIONS = [
  [{ x: 210, y: 170 }],
  [{ x: 255, y: 328 }],
  [{ x: 112, y: 180 }, { x: 290, y: 180, color: 'amber' }],
  [{ x: 100, y: 150 }],
  [{ x: 170, y: 308 }],
  [{ x: 255, y: 328 }],
  [{ x: 177, y: 343 }],
  [{ x: 90, y: 168 }, { x: 320, y: 215 }],
  [{ x: 115, y: 338 }, { x: 210, y: 145 }],
  [{ x: 310, y: 350 }, { x: 210, y: 150 }],
  [{ x: 158, y: 352 }],
  [{ x: 95, y: 390 }, { x: 210, y: 330 }, { x: 60, y: 155 }],
  [{ x:115,y:302 }, { x:165,y:148,color:'amber' }, { x:257,y:148 }],
  [{ x:263,y:336 }, { x:120,y:205,color:'amber' }],
  [{ x:155,y:330 }, { x:265,y:330,color:'violet' }],
  [{ x:174,y:328 }, { x:110,y:367 }],
  [{ x:163,y:352,color:'amber' }, { x:303,y:177,color:'mint' }],
  [{ x:205,y:338 }, { x:124,y:350 }, { x:267,y:326,color:'amber' }],
  ...PRISM_LEVELS.slice(18).map(level => GARDEN_SOLUTIONS[level.id]),
];
