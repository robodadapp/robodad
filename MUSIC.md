# Music in RoboDad: where every track comes from

Keep this file up to date whenever a track is added, so there is always a record of the right to use it.

## Made in the app (no files, no licences)

Everything in `static/radio.js` is synthesised live in the browser with the Web Audio API. No recordings and no samples are used.

| Track | Where it plays | Source |
|---|---|---|
| RoboDad Radio stations | Chill > Radio | Original, except Canon in D (Pachelbel, public-domain composition, our own rendition) |
| `chess-*` loops | Chess, one per dad | Original |
| `chess-gamer` | Chess vs Gamer Dad | Original drift-phonk beat, reworked: opens on bass and the cowbell hook, then a 16-bar loop with a drop, a breakdown with snare roll and riser, and a second drop. Every sound is an oscillator or noise: no samples, no vocal chops |
| `chess-gamer-b` | Chess vs Gamer Dad (alternates with `chess-gamer` game to game) | The first drift-phonk loop, kept as a second track. Its pre-drop riser is now a rising noise sweep. Original, no samples |
| `chess-grandpa` | Chess vs Robo-Grandpa | "In the Hall of the Mountain King", Edvard Grieg (1843-1907), composed 1875. The composition is in the public domain. The 8-bit arrangement is RoboDad's own and no one else's recording, MIDI file or arrangement was used |
| `tiles-*` loops | Tile Talk, one per dad (Bookworm Dad plays `boss`, "Final Chapter") | Original, except the two below |
| `tiles-professor` | Tile Talk vs Professor Dad | Prelude in C major, BWV 846, J. S. Bach (1685-1750), published 1722. Public-domain composition, bars 1 to 19, our own harpsichord rendition with a pedal bass, phrasing and a slowing last two bars |
| `tiles-grandpa` | Tile Talk vs Robo-Grandpa | "The Entertainer", Scott Joplin (1868-1917), published 1902. Public-domain composition, first strain, our own rendition with a gramophone effect |
| `motion-*` loops | Motion games, one per mechanic: `motion-sort` (Sort It!, "Conveyor Belt"), `motion-lanes` (Analogy Lanes, "Sunset Highway"), `motion-warp` (Time Warp and Tense Dash, "Clockwork Nebula"), `motion-blast` (Word Blaster, Maths Meteors, Phrase Meteors, "Meteor Shower"). Each adds or drops layers with `RoboRadio.setEnergy`, which follows your streak; on your last heart the loop speeds up | Original |
| `brain-*` loops | Brain Teasers with Dad: `brain-hands` (Hands-on games and Dad's Safe, "Tinker Time"), `brain-puzzle` (puzzles, the daily and Puzzle Run, "Thinking Cap"), `brain-blitz` (Blackout Blitz, "Beat the Clock", speeds up in the last 10 seconds). Quiet; never replace a Radio station you're already playing | Original |
| Victory jingles | End of a won game | Original |

## Sound effects

`static/sfx.js` (RoboSfx) makes every game sound live with Web Audio: no files, no samples, no licences. 46 sounds (the Hands-on games keep their own set in brain.js, which this switch also mutes), several with 2 to 4 variants and a small random pitch shift so repeats differ. One shared channel with a limiter. Answers and pickups climb a pentatonic scale with the streak. Muted state is saved under `robodad.sfx`; the switch is in Looks and dads.

## LATERLAND (formerly DAD QUEST) room themes and Vocab Duel loops

`static/quest.js` has eight original 32-step room themes (Home, Kitchen, Living Room, Garage, Backyard, Road Trip, Mall Arcade, Attic), each with its own key, scale and drum feel; the drums drop out for 8 steps every fourth loop. Players can still pick the mixtapes. `static/radio.js` has six hidden Vocab Duel loops, `duel-modern`, `duel-skater`, `duel-gamer`, `duel-bookworm`, `duel-professor` and `duel-grandpa`, played at a low volume under a timer. The Lost Cartridge stingers (`huntOpen`, `huntWrong`, `huntSolve`, `huntFinale`) are in `static/sfx.js`. All original, no samples.

## Downloaded tracks

None yet. For each one added, record: track title, author, page link, licence (CC0 or public domain preferred), date downloaded, and a saved screenshot of the licence on the track page.

Rules: no non-commercial (NC) or no-derivatives (ND) licences, no tracks with vocal samples, and no vintage recordings.
