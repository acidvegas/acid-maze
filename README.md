<h1 align="center">
  <img src=".github/logo.png" alt="ACID MAZE" width="560">
</h1>

<p align="center"><b>A retro maze chase arcade game for the browser.</b></p>

<p align="center">
  <a href="https://maze.supernets.org"><img src="https://img.shields.io/badge/play-maze.supernets.org-ff2fd6?style=for-the-badge&labelColor=1a0626" alt="Play now"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/python-3.12+-3776ab?logo=python&logoColor=white" alt="Python 3.12+">
  <img src="https://img.shields.io/badge/flask-3.1-000000?logo=flask&logoColor=white" alt="Flask 3.1">
  <img src="https://img.shields.io/badge/docker-ready-2496ed?logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/scores-server%20verified-2fe6ff?labelColor=1a0626" alt="Server verified scores">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-ISC-ff2fd6?labelColor=1a0626" alt="ISC License"></a>
</p>

<p align="center">
  <img src=".github/screenshots/classic.png" alt="A classic run in progress" width="860">
</p>

A retro maze chase arcade game for the browser. Eat every dot, grab a power pill to turn the tables, and stay away from the Static Gang. It looks and sounds like an early 80s cabinet *(low resolution pixels, CRT glow, chiptune effects)* but the hero, the chasers, the mazes, the bonus items and every sound are original.

Every score on the leaderboard is verified: the browser records the input of every tick, and the server replays that log through the exact same simulation code before it stores anything.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src=".github/screenshots/title.png" alt="Title screen"></td>
    <td width="50%"><img src=".github/screenshots/select.png" alt="Mode select"></td>
  </tr>
  <tr>
    <td align="center"><i>Title screen and Hall of Fame</i></td>
    <td align="center"><i>Picking one of the eight modes</i></td>
  </tr>
</table>

<p align="center">
  <img src=".github/screenshots/mobile.png" alt="Playing on a phone" width="300"><br>
  <i>Playing on a phone</i>
</p>

## Features

- Eleven modes, each with its own all time and today leaderboard
- Every score is replayed on the server before it is stored, so a tampered run can't get on the board
- Fits any screen with no scrolling: desktop, laptop, tablet, and phones held either way
- Phones get a floating joystick that appears wherever your thumb lands, and coin, start, menu and sound buttons. The CRT shader starts off there *(it is slow on phone GPUs)* and can be turned back on
- MENU or Esc pauses a run, and pressing it again quits back to the title without submitting
- Installs to the home screen as an app
- Optional acid-arcade accounts: signed in players are ranked under their account name and their best scores show on the arcade. Guests still play and enter 3 initials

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
- **Escape**: a labyrinth several screens big that scrolls with BYTE and grows every level. Find the exit while the gang patrols and hunts you when you get close. Reaching the exit scores 1,000 per level plus 20 for every second left on the clock, and dots and pills are scattered along the way.
- **Survival**: the classic maze with endless dots that refill when you clear them. Another chaser from the whole cast joins every 30 seconds up to ten, and everyone speeds up a little each minute. Every second survived is worth 10 points.
- **Hunter**: the roles swap. You play one of the gang and four BYTEs eat the dots and run from you. Catch all four before they clear the maze *(200, 400, 800, 1,600, plus a bonus for speed)*. The BYTEs path find: two gather opposite halves of the maze, one runs for a power pill when you get close to the team, one is bold and feeds right under your nose, and all of them flee toward where you can't cut them off. A power pill turns them all red and they hunt you together, two straight at you and two cutting you off. If they catch you it costs a life and your eyes race back to the house while the BYTEs keep going; back out of the house you're safe from that pill. Each member has its own ability on START: RAZOR is the fastest, VEX dashes 4 tiles ahead, MURK drops a wall block behind it for 5 seconds and FIZZ teleports.
- **Daily**: one seed per day, the same for everyone, with a random mix of twists.
- **Custom**: stack the twists you want *(pack or procedural mazes, shifting, mayhem, darkness, escape)*. Escape replaces the maze and can't be combined with shifting.

Mayhem power-ups: speed boots, freeze, dot magnet, phase *(walk through walls)*, decoy, shield, bomb, double points and teleport.

Mayhem chasers: SHARD *(splits in two when eaten)*, WARP *(teleports near you)*, PHAZE *(walks through walls)*, ECHO *(copies your moves)*, DOZER *(sleeps until you walk past)*, LURK *(ambushes far ahead and sprints when close)* and MUNCH *(eats your dots and steals score)*.

Also in the game: tunnels, bonus items *(chip, battery, floppy, cassette, joystick, gem, rocket, key)*, an extra life at 10,000, faster levels, three intermissions, attract mode with the cast introduction, a demo and the high score tables, and arcade style 3 letter initials.

## Controls

| Action       | Keys                                                  |
|--------------|-------------------------------------------------------|
| Move         | arrows or WASD *(turns are buffered, so press early)* |
| Coin / start | C, Enter or Space *(the gang member's ability in Hunter)* |
| Pause        | P or Esc                                              |
| Quit to menu | Esc or MENU while paused                              |
| Sound        | M                                                     |
| CRT effect   | V *(curvature has its own button)*                    |

On a phone, put your thumb down anywhere and slide to steer: the joystick follows your thumb, so you can roll straight into a new direction. A quick flick works too, and a tap on the screen starts a game.

## How it works

- `static/core.js` is the whole game simulation. It runs on a fixed 60 Hz tick, uses integer fixed point math and a seeded PRNG, and never touches `Date` or `Math.random`, so the same seed and inputs always give the same game.
- The browser loads the core plus `font.js` *(hand drawn bitmap font)*, `render.js` *(224x288 canvas with a WebGL CRT pass)*, `audio.js` *(Web Audio synth)*, `input.js`, `page.js` *(fits the cabinet to the screen, arcade account button)* and `main.js`.
- `POST /api/run` returns a server chosen seed and a single use run id. When the game ends the browser posts the run length encoded input log to `/api/run/<id>/submit`. The server replays it with QuickJS *(`replay.js`, run as a subprocess with time and memory limits)* and stores the score the replay produced. Unknown ids, reused ids, oversized logs, logs that stop before game over, and logs longer than the time since the run started are all refused.
- Scores live in SQLite at `data/maze.db` *(`MAZE_DB`)*. Starting runs and submitting them are limited per address, and runs that never finish are pruned after 4 hours.

## Running with Docker

```sh
./setup.sh
```

This builds the `acidmaze` image *(Alpine with the `quickjs` package for the replay)* and starts a container bound to `127.0.0.1:20022` with the `acidmaze_data` volume mounted at `/data`.

| Variable          | Default        | What it does                                                                                                                                  |
|-------------------|----------------|-----------------------------------------------------------------------------------------------------------------------------------------------|
| `MAZE_BIND`       | `127.0.0.1`    | Address the port is published on                                                                                                              |
| `MAZE_PROXIES`    | `0`            | Number of reverse proxies in front of the app, so the per address limits see the real client. `setup.sh` sets `1` for nginx                   |
| `MAZE_PUBLIC_URL` |                | Main address of the site, e.g. `https://maze.acid.vegas`. Canonical links, share cards, robots.txt and the sitemap use it instead of the host |
| `MAZE_DB`         | `data/maze.db` | Path of the scores database *(`/data/maze.db` in the container)*                                                                              |
| `MAZE_QJS`        | `/usr/bin/qjs` | Path of the QuickJS binary used for the replay                                                                                                |

Don't set `MAZE_PROXIES` when the app is reached directly, since anyone could then fake their address with an `X-Forwarded-For` header.

## acid-arcade-db

Without `ARCADE_URL` the game has no accounts and every score is saved under 3 initials. Setting it connects the game to acid-arcade-db. Players signed in on any acid-arcade site are signed in here too *(the shared `arcade_sso` cookie)*, the page header gets a sign in button and an arcade link, and their runs go on the boards under their account name. Guest runs still go on the same boards with initials, shown in grey and tagged as guests. After each account run the game sends the player's best score in any mode *(the arcade leaderboard number)*, their best in each mode, games played and highest level to their arcade profile. Each account run is also reported as a `run` activity with the score the server replay produced, which earns casino chips *(score / 50 dollars, under the arcade's daily caps)* and counts toward the arcade's daily missions. Renames and deleted accounts are picked up every minute, and deleting an account removes its runs.

| Variable            | Default                   | What it does                                                                                       |
|---------------------|---------------------------|----------------------------------------------------------------------------------------------------|
| `ARCADE_URL`        |                           | Internal acid-arcade-db address, e.g. `http://acid-arcade-db:20021`                                |
| `ARCADE_PUBLIC_URL` | `https://arcade.{domain}` | Public site, for sign in, profile pictures and account settings *(`{domain}` is the player's parent domain)* |
| `ARCADE_GAME`       |                           | This game's slug in acid-arcade-db. `setup.sh` sets it to `maze`                                   |
| `ARCADE_KEY`        |                           | This game's key, needed when acid-arcade-db has `ARCADE_GAME_KEYS` set                             |

```sh
ARCADE_URL=http://acid-arcade-db:20021 ARCADE_KEY=... MAZE_PUBLIC_URL=https://maze.acid.vegas ./setup.sh
```

## Running without Docker

You need Python 3.12+ and QuickJS *(`qjs`, the Debian/Ubuntu and Alpine package is `quickjs`)*.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
./run.sh
```

`run.sh` (re)starts gunicorn detached on `127.0.0.1:20004`, writing its log to `data/server.log`. Set `MAZE_HOST` and `MAZE_PORT` to bind somewhere else. For a quick local run, `.venv/bin/python app.py` serves on `127.0.0.1:20004`.

## Tests

```sh
qjs --std tests/test_core.js
.venv/bin/python -m unittest discover -s tests -v
```

The core test validates every maze *(symmetric, connected, no dead ends)*, 60 procedural mazes, and checks that every mode is deterministic. The API tests replay a run recorded in the browser and expect the same score, and check that tampered, reused, unknown, incomplete and oversized submissions are handled, plus account runs in arcade mode and the rate limit.

## License

ISC, see [LICENSE](LICENSE).

---

###### Mirrors: [SuperNETs](https://git.supernets.org/acidvegas/) • [GitHub](https://github.com/acidvegas/) • [GitLab](https://gitlab.com/acidvegas/) • [Codeberg](https://codeberg.org/acidvegas/)
