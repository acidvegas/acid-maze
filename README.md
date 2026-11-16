# ACID MAZE

A retro maze chase arcade game for the browser. Eat every dot, grab a power pill to turn the tables, and stay away from the Static Gang. It looks and sounds like an early 80s cabinet *(low resolution pixels, CRT glow, chiptune effects)* but the hero, the chasers, the mazes, the bonus items and every sound are original.

Every score on the leaderboard is verified: the browser records the input of every tick, and the server replays that log through the exact same simulation code before it stores anything.

## The cast

Our hero is **BYTE**, a little cube critter with a box jaw and an antenna.

The Static Gang:

| Name  | Personality   | How it hunts                                                     |
|-------|---------------|------------------------------------------------------------------|
| RAZOR | the hunter    | heads straight for BYTE, and speeds up as the maze empties       |
| VEX   | the cutter    | aims four tiles ahead of where BYTE is going                     |
| MURK  | the pincer    | moves to the opposite side of BYTE from the nearest other chaser |
| FIZZ  | the prankster | wanders to random spots, then pounces when BYTE gets close       |

They take turns between scatter and chase phases, and a power pill makes them vulnerable for a while *(less time on later levels)*.

## Modes

Each mode has its own leaderboard, all time and today.

- **Classic**: one maze, the standard rules and difficulty curve.
- **Maze Pack**: four hand built mazes that rotate every level.
- **Shifting**: wall gates slide open and shut on a timer *(they flash before they move)*.
- **Procedural**: a new symmetric maze generated from the run seed every level, always fully connected and never a dead end.
- **Mayhem**: power-ups and new chaser types join the gang.
- **Darkness**: you only see a small light around BYTE, the gang glows faintly.
- **Daily**: one seed per day, the same for everyone, with a random mix of twists.
- **Custom**: stack the twists you want *(pack or procedural mazes, shifting, mayhem, darkness)*.

Mayhem power-ups: speed boots, freeze, dot magnet, phase *(walk through walls)*, decoy, shield, bomb, double points and teleport.

Mayhem chasers: SHARD *(splits in two when eaten)*, WARP *(teleports near you)*, PHAZE *(walks through walls)*, ECHO *(copies your moves)*, DOZER *(sleeps until you walk past)*, LURK *(ambushes far ahead and sprints when close)* and MUNCH *(eats your dots and steals score)*.

Also in the game: tunnels, bonus items *(chip, battery, floppy, cassette, joystick, gem, rocket, key)*, an extra life at 10,000, faster levels, three intermissions, attract mode with the cast introduction, a demo and the high score tables, and arcade style 3 letter initials.

## Controls

| Action       | Keys                                                  |
|--------------|-------------------------------------------------------|
| Move         | arrows or WASD *(turns are buffered, so press early)* |
| Coin / start | C, Enter or Space                                     |
| Pause        | P                                                     |
| Sound        | M                                                     |
| CRT effect   | V *(curvature has its own button)*                    |

On a phone you can swipe on the screen or use the on screen d-pad and buttons.

## How it works

- `static/core.js` is the whole game simulation. It runs on a fixed 60 Hz tick, uses integer fixed point math and a seeded PRNG, and never touches `Date` or `Math.random`, so the same seed and inputs always give the same game.
- The browser loads the core plus `font.js` *(hand drawn bitmap font)*, `render.js` *(224x288 canvas with a WebGL CRT pass)*, `audio.js` *(Web Audio synth)*, `input.js` and `main.js`.
- `POST /api/run` returns a server chosen seed and a single use run id. When the game ends the browser posts the run length encoded input log to `/api/run/<id>/submit`. The server replays it with QuickJS *(`replay.js`, run as a subprocess with time and memory limits)* and stores the score the replay produced. Unknown ids, reused ids, oversized logs, logs that stop before game over, and logs longer than the time since the run started are all refused.
- Scores live in SQLite at `data/maze.db`.

## Setup

You need Python 3.12+ and QuickJS *(`qjs`, the Debian/Ubuntu package is `quickjs`)*.

```sh
python3 -m venv venv
venv/bin/pip install -r requirements.txt
./run.sh
```

`run.sh` (re)starts gunicorn detached on `127.0.0.1:20004`, writing its log to `data/server.log`. Set `MAZE_HOST` and `MAZE_PORT` to bind somewhere else. For a quick local run, `venv/bin/python app.py` serves on `127.0.0.1:20004`.

## Tests

```sh
qjs --std tests/test_core.js
venv/bin/python -m unittest discover -s tests -v
```

The core test validates every maze *(symmetric, connected, no dead ends)*, 60 procedural mazes, and checks that every mode is deterministic. The API tests replay a run recorded in the browser and expect the same score, and check that tampered, reused, unknown, incomplete and oversized submissions are handled.

## License

ISC, see [LICENSE](LICENSE).
