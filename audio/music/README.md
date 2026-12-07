# SCS Play score

`npm run music:generate` renders six original 32-bar stereo loops and updates
`tracks.json`. Both the MP3 renderer and the Web Audio fallback use the notes,
tempos and instrument partials in `js/musicScore.js`.

| Track | BPM | Use |
|---|---:|---|
| menu | 76 | E–G–D on plucked keys; occasional wood and glass |
| blitz | 116 | Sorting and reflex rounds; a dry two-beat pulse |
| classic | 88 | Deliberate play and practice |
| endless | 80 | Sparse memory and endurance rounds |
| competition | 126 | An extra wood accent between the main beats |
| garden | 64 | Slow glass notes and space for optical contacts |

Music and effects have separate volume controls. A memory watch phase ducks
the accompaniment; a committed arcade flow phase can add offbeat wood strikes.
Neither soundtrack clock controls input, scoring or the game timer.
