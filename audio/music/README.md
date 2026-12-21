# SCS Play score

`npm run music:generate` renders six original 32-bar stereo loops and updates
`tracks.json`. Both the MP3 renderer and the Web Audio fallback use the notes,
tempos and instrument partials in `js/musicScore.js`.

| Track | BPM | Use |
|---|---:|---|
| menu | 76 | Seaside refrain on keys, plucked offbeats and a slow pad |
| blitz | 116 | Sorting and reflex rounds; arpeggios over a syncopated bass |
| classic | 88 | Half-density lead for deliberate play and practice |
| endless | 80 | Sparse alternating notes for memory and endurance rounds |
| competition | 126 | Plucked lead with a wood accent between the main beats |
| garden | 64 | Slow glass melody and a sustained two-part harmony |

Music and effects have separate volume controls. A memory watch phase ducks
the accompaniment; a committed arcade flow phase can add offbeat wood strikes.
Neither soundtrack clock controls input, scoring or the game timer.
