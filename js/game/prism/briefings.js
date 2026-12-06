// Only the garden screen needs the bilingual objectives and optional hints.
import { PRISM_LEVELS } from './levels.js';
import { gardenBriefing } from './gardens/briefings.js';

export const BRIEFINGS = {
  ...Object.fromEntries(PRISM_LEVELS.filter(level => level.family).map(level => [level.id, gardenBriefing(level)])),
  'first-light': {
    objective: ['Wecke die drei Knospen mit Mintlicht.', 'Wake the three buds with mint light.'],
    tip: ['Tippe auf den Kristall. Löse dann unten den Impuls aus – oder ziehe zum Zielen und lass los.', 'Tap the crystal, then launch below. Or drag to aim and release.'],
  },
  resonance: {
    objective: ['Erreiche den Kristall im Schutz der Mauer.', 'Reach the crystal sheltered by the wall.'],
    tip: ['Der Stein wirft einen Schatten. Lenke das Licht am Spiegel nach links.', 'The stone casts a shadow. Bounce the light left off the mirror.'],
  },
  'two-frequencies': {
    objective: ['Bringe Rauten und Kreise zum Klingen.', 'Sound both sets of tuning forks: diamonds and circles.'],
    tip: ['Wähle unten das passende Symbol. Mint und Gold bilden getrennte Ketten.', 'Choose the matching symbol below. Mint and gold form separate chains.'],
  },
  'around-the-ruins': {
    objective: ['Wecke das Kristallpaar hinter der Ruine.', 'Wake the crystal pair beyond the ruins.'],
    tip: ['Mauern blockieren Licht – auch Ketten. Suche einen freien Weg links vorbei.', 'Walls block light, including chains. Find a clear route around the left.'],
  },
  'right-turn': {
    objective: ['Lass das Kristallpaar rechts aufleuchten.', 'Light the pair on the right-hand terrace.'],
    tip: ['Peile die Mitte des Spiegels an. Verfolge die gestrichelte Linie über den Knick hinaus.', 'Aim at the centre of the mirror. Follow the dotted line past the bend.'],
  },
  'other-side': {
    objective: ['Schicke Licht auf die linke Terrasse.', 'Bring light to the left-hand terrace.'],
    tip: ['Dieser Spiegel lenkt nach links. Die gestrichelte Vorschau zeigt den ersten Umlenkpunkt.', 'This mirror bends light left. The dotted guide shows the first reflection.'],
  },
  'golden-hour': {
    objective: ['Drei goldene Kristalle warten auf Kreisenergie.', 'Three golden crystals need circle energy.'],
    tip: ['Ein Farbring stimmt deinen Impuls um. Fliege durch den goldenen Ring zu den goldenen Kristallen.', 'A colour ring retunes your pulse. Pass through gold to awaken the golden crystals.'],
  },
  'prism-garden': {
    objective: ['Wecke beide Beete: Dreiecke und Rauten.', 'Wake both beds: triangles and diamonds.'],
    tip: ['Zwei Wege, zwei Ketten. Nur der linke Weg führt durch den violetten Farbring.', 'Two paths, two chains. Only the left path passes through the violet ring.'],
  },
  'open-the-sky': {
    objective: ['Öffne die Schranke und wecke das Paar dahinter.', 'Unlatch the barrier and wake the pair beyond it.'],
    tip: ['Triff zuerst den runden Schalter mit dem Blitz. Er öffnet alle Lichtschranken.', 'Hit the round lightning switch first. It opens every light barrier.'],
  },
  'the-sun-engine': {
    objective: ['Versorge das Sonnenwerk mit Goldlicht.', 'Power the sun engine with golden light.'],
    tip: ['Erst den Schalter rechts, dann durch den goldenen Ring. Plane die Reihenfolge deiner Impulse.', 'Switch on the right first, then through the golden ring. Plan your pulse order.'],
  },
  'light-weaver': {
    objective: ['Verbinde die violetten Kristalle über die Schranke hinweg.', 'Link the violet crystals across the barrier.'],
    tip: ['Der Schalter kann auch im Vorbeiflug auslösen. Schau, was zwischen den beiden Spiegeln liegt.', 'A pulse can trip the switch on its way past. Look between the two mirrors.'],
  },
  'world-awake': {
    objective: ['Erleuchte beide Türme: Mint und Gold.', 'Light both towers: mint and gold.'],
    tip: ['Nutze alles Gelernte: Schalter links, Spiegel in der Mitte, freie Bahn ganz links. Jeder Kristall zählt.', 'Bring it together: switch on the left, mirror in the centre, clear path on the far left. Every crystal counts.'],
  },
  'split-chord': {
    objective: ['Wecke zwei Goldbeete und die Mintrauten.', 'Wake two golden beds and the mint diamonds.'],
    tip: ['Gleichfarbige Kristalle brauchen einen freien Kettenweg. Die Mauer trennt die goldenen Beete.', 'Matching crystals need a clear link. The wall divides the golden beds.'],
  },
  'borrowed-light': {
    objective: ['Stimme einen Gold- und einen Violettakkord an.', 'Strike a gold chord and a violet chord.'],
    tip: ['Der Ring ersetzt die gewählte Farbe. Nur der rechte Lichtweg soll durch ihn führen.', 'The ring replaces your selected colour. Only the right beam should pass through it.'],
  },
  countermelody: {
    objective: ['Spiele zwei Stimmen über Kreuz.', 'Play two crossing voices.'],
    tip: ['Die Mauern schirmen beide Beete ab. Jeder Spiegel führt zur gegenüberliegenden Stimme.', 'The walls shield both beds. Each mirror leads to the opposite voice.'],
  },
  'echo-well': {
    objective: ['Wecke die beiden farbigen Ufer.', 'Wake both coloured banks.'],
    tip: ['Der Goldring sitzt hinter dem Spiegel. Der violette Ring liegt auf einer direkten Bahn.', 'The golden ring is beyond the mirror. The violet ring is on a direct path.'],
  },
  'relay-duet': {
    objective: ['Öffne das Tor im Takt des ersten Treffers.', 'Open the gate on the beat of the first hit.'],
    tip: ['Schalter stoppen den Impuls nicht. Stimme seine Farbe vor dem Abflug auf den Kristall dahinter ab.', 'Switches do not stop a pulse. Before launching, match the colour of the crystal beyond.'],
  },
  'three-voices': {
    objective: ['Bringe Raute, Kreis und Dreieck zum Leuchten.', 'Light the diamond, circle and triangle.'],
    tip: ['Der mittlere Weg öffnet die Bühne. Links stimmt ein Ring um; rechts braucht der Spiegel Goldlicht.', 'The middle path opens the stage. A ring retunes the left beam; the right mirror needs golden light.'],
  },
};
