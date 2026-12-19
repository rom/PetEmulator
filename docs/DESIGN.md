# Design and architecture

PetEmulator has two parts:

* a small **Go server** (`cmd/petemulator`, `internal/…`). It serves the
  client and a tiny JSON API, keeps the top 10 lists, and locks itself down
  with the Linux sandbox mechanisms that are available;
* a **browser client** (`web/static`), written in plain ES modules on top of
  three.js. It runs the whole game: rendering, physics, AI, missions, music
  and UI.

The server is deliberately thin. It does no game simulation, so it scales
to many players on small hardware. Its attack surface is small: four
endpoints, a fixed set of files, and one writable file.

```
 Browser ──HTTPS──▶  petemulator (Go, one static binary)
   │                   ├── /            embedded client files (gzip, ETag, cache)
   │                   ├── /api/config  game defaults (difficulties, pets, levels…)
   │                   ├── /api/scores  GET top 10 · POST a finished run
   │                   └── /healthz     liveness for systemd / arcade launcher
   │                          │
   │                          └── data/scores.json  (atomic write, 0600)
   └── localStorage: settings, per-pet progress
```

## Design goals

1. **Fun first**: quick to start, quick to restart, with lots of visible
   reactions. Everything can be knocked over, NPCs say silly things, and
   the music changes per level.
2. **No asset pipeline**: textures, models, music and sound effects are all
   made in code at runtime. The whole client is about 1 MB of JavaScript
   (most of it three.js), and the repository holds no binary game assets
   (only screenshots and the arcade cover).
3. **Runs anywhere**: from a phone to a 4K TV, with keyboard and mouse,
   touch or a gamepad, alone or inside arcadelauncher.
4. **Secure by default**: a strict CSP and validated input, no cookies, the
   server can't write anything except the score file, and it runs in a
   kernel sandbox.

## Server

| Package | Responsibility |
| --- | --- |
| `cmd/petemulator` | Startup sequence: config → logging → listeners → privilege drop → sandbox → serve; `SIGHUP` reloads TLS certificates, `SIGTERM`/`SIGINT` shut down gracefully |
| `internal/config` | Every option as a flag, a `PETEMULATOR_*` environment variable and a JSON key (precedence: flags > env > file > defaults), with strict validation, `-check-config` and `-print-config` |
| `internal/server` | `net/http` mux, security headers, static file handler (embedded FS or `-static-dir`), gzip cache, the API, per-IP rate limiting, trusted proxies, TLS with hot reload, HTTP→HTTPS redirect |
| `internal/scores` | One top-N table per difficulty in memory, saved to `scores.json` (write to a temp file, `fsync`, rename) |
| `internal/sandbox` | `no_new_privs`, Landlock (read-only static dir and certs, read-write data dir), seccomp-BPF allow-list, dropping all capabilities after binding, switching to an unprivileged user |

### Startup order

1. Parse and validate the configuration. Errors are reported together, and
   the server exits with status 2.
2. Open the listeners while the process may still be privileged (for ports
   below 1024).
3. Load the score file and certificates, then switch user and group if
   `-user` is set. The server refuses to run as root unless you pass
   `-allow-root`.
4. Apply the sandbox. Under arcadelauncher (or any outer sandbox),
   mechanisms the parent already forbids are logged and skipped, unless
   `-sandbox-strict` is set.
5. Serve. `/healthz` returns `ok` as soon as the server is ready.

### API

See [INSTALL.md § HTTP API](INSTALL.md#http-api) for the exact format. In
short:

* `GET /api/config` returns the difficulties, pets, defaults, the number of
  levels, whether music and sound effects are on by default, and the
  demo-mode unlocked level.
* `GET /api/scores?difficulty=<id>|all` returns the top 10 lists.
  arcadelauncher uses `all` for its hall of fame.
* `POST /api/scores` checks a finished run. It must be same-origin JSON, at
  most 4 KiB, with a valid name, difficulty and pet, a level from 1 to 40, a
  plausible score for that level (at most 60 000 per level) and a plausible
  duration (at least 5 s per level), and it is rate limited per IP. The
  answer is the rank and the updated table.

The score check is a plausibility check. A browser game can't prevent a
determined cheater, but the check keeps out typos, junk and casual tampering.

### Security headers

`Content-Security-Policy: default-src 'self'; script-src 'self'; style-src
'self'; img-src 'self' data: blob:; …; frame-ancestors <configured>`, plus
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
`Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, and HSTS
when TLS is on. There is no inline script and no inline
style attribute: the client sets styles only through the CSSOM
(`element.style.x = …`), which CSP allows. `X-Frame-Options` and COOP are
left out on purpose so that arcadelauncher can frame the game. Framing is
controlled by `frame-ancestors`. See [SECURITY.md](SECURITY.md) for the OS
layers (systemd, SELinux, AppArmor).

## Client

```
index.html ── css/style.css (themes, responsive layout)
   └── js/main.js            app controller: boot, screens, run, menus, scores, settings
        ├── js/game.js       renderer, game loop, level flow, scoring, camera
        │    ├── world.js    procedural worlds: sky, terrain, houses, props, landmarks
        │    ├── physics.js  sphere-vs-box physics with a spatial grid
        │    ├── player.js   pet controller: move, jump, sprint, attack, specials, ragdoll
        │    ├── pets.js     pet definitions and procedural, animated pet models
        │    ├── npcs.js     humans: models, behaviour states, speech bubbles
        │    ├── missions.js objective classes and their markers
        │    ├── bosses.js   the four bosses and their attack patterns
        │    ├── fx.js       pooled particles, popups, screen shake
        │    └── ui.js       HUD: hearts, stamina, timer, minimap, objectives, quiz
        ├── js/levels.js     difficulties, mutators, the 40 level generator
        ├── js/quiz.js       quiz questions
        ├── js/audio.js      WebAudio synth: music composer and sound effects
        ├── js/input.js      keyboard, mouse, pointer lock, touch, gamepad → actions
        ├── js/settings.js   settings, key bindings, progress (localStorage)
        ├── js/textures.js   canvas-generated textures
        ├── js/i18n.js       translation lookup, language choice, DOM translation
        ├── js/lang/*.js     text catalogues: en (reference), sv
        └── js/util.js       seeded RNG, maths and DOM helpers
```

### Rendering

* three.js (r170, vendored) with ACES filmic tone mapping, sRGB output,
  a hemisphere light plus a sun with PCF soft shadows that follow the
  player, fog, and a gradient sky shader with sunset variants.
* The look is a chunky low-poly style: models are built from primitives
  (spheres, capsules, boxes, cones), and textures are drawn on canvases
  (grass, asphalt, brick, siding, roof tiles, fur patterns, wool). Grass
  blades are instanced and sway in the vertex shader.
* **Quality presets** (low → ultra) set the pixel ratio, shadow map size,
  shadow on/off, grass density and antialiasing. *Auto* picks a preset from
  the device and then adjusts the render resolution between 55 % and 100 %
  to hold the frame rate.
* On 4K displays the backing store is capped (to about 6.2 megapixels, three quarters
  of native 4K). The CSS UI scales with the viewport (`clamp()` font sizes and
  `--ui-scale`), so text stays readable on a TV.

### Simulation

* The loop runs once per `requestAnimationFrame` with a variable time
  step, capped at 100 ms. After a long hitch (such as a background tab) the
  game slows down for a frame instead of letting objects tunnel through
  walls.
* **Physics** (`physics.js`) is a custom, purposely silly model. The pet,
  NPCs and props are spheres. The world is axis-aligned boxes in a uniform
  grid (8 m cells), with tags such as `bouncy`, `roof` or `car`. Bodies
  sleep, collide with each other in pairs, and report impact speeds. Those
  speeds drive damage, "bonk" sounds, chaos points and explosions (TNT,
  melons). Water zones add buoyancy and drag.
* **NPCs** use a small state machine: wander, idle, chase, flee, follow,
  knocked (ragdoll), stunned and *awww* (charmed by a cute pet). Anger rises
  when the pet causes trouble nearby. An angry neighbour then becomes a
  chaser until they calm down.
* **Bosses** run intro → chase → wind-up → charge → (crash → stunned) /
  tired. Ranged attacks (nets, hay bales, grass clippings, dust) and
  minions come in later phases. The megaboss adds suction in phases 2
  and 3.

### Levels

`levels.js` generates each level from a seed made of the level number and
the pet. The same level is therefore the same layout every time for a given
pet, but different between pets.

* Levels 1–10 take place in the suburb, 11–20 on the farm, 21–30 in the
  city and 31–40 at the carnival. Level 10 × *n* is a boss level.
* Objective types are drawn from weighted lists for each pet (the `FLAVOUR`
  table). The cat gets more heists and high places, the kitten more
  begging, the frog more ponds, and so on. The texts come from the pet's
  own food, friends, shelter and home.
* The number of objectives, enemy count and speed, time limit and
  mutators grow with the level. The difficulty then scales enemy speed,
  damage, time, hearts, boss health, points and XP.

### Progression

Each pet's progress is stored separately: XP, maximum stamina, strength,
wins, the highest unlocked level and the best score. Winning level *n* gives
`(100 + 25n) × xpMult` XP, `4 + ⌊n/8⌋` stamina and `1 + ⌊n/10⌋` strength.
Strength scales the pet's hit power (3 % per point), and stamina sets the
size of the sprint and special-ability pool.

### Audio

`audio.js` builds a mixing graph: a music bus (with a low-pass filter that
muffles the music while paused) and an effects bus, a convolution reverb
send, and a master compressor.

* **Music**: a seeded composer writes a 16-bar song for each level from a
  style (menu, suburb, farm, city, carnival, boss, mega). A style sets the
  scale, tempo, chord progressions, instruments and drum pattern. The
  instruments (plucks, banjo, marimba, whistle, kazoo, calliope, brass,
  choir pads, bass) are synthesized from oscillators, noise and envelopes,
  and notes are scheduled ahead with a look-ahead timer.
* **Sound effects** (about 40) are synthesized on demand: bleats, barks,
  meows, ribbits, boings, bonks, explosions, sad trombones, fanfares and
  more. The pitch varies a little each time so repeats don't sound
  identical.

### Languages (i18n)

All text the player sees lives in language catalogues, `js/lang/en.js` and
`js/lang/sv.js`, never in game code. `js/i18n.js` looks text up by key:

* `t('hud.objective', { i: 1, n: 3 })` returns a string with `{placeholders}`
  filled in. An entry can also be a function of its parameters, for grammar
  that differs between languages (such as plurals).
* `list('npc.idle.kid')` returns a list of lines, for random picks.
* Static HTML is marked with `data-i18n`, `data-i18n-html` (catalogue text
  only, never user input) and `data-i18n-attr="aria-label:key"`. It is
  translated on load and whenever the language changes.
* Data tables (pets, difficulties, mutators, bosses, NPC types) get getter
  properties through `localise()`. Code keeps reading `PETS.goat.name` and
  always gets the current language.

The language is chosen in this order: the player's setting, `?lang=` in the
URL, the server's `-default-language`, then `navigator.languages`, falling back
to English. A key missing in a language falls back to English, then to the key
itself, so a half-finished translation can't break the game.

Levels choose flavour text (jokes, intros, delivery items) **by position** in
the catalogue lists. That is why a level has the same layout and the same
jokes in every language, and why every catalogue must keep the lists the same
length. `scripts/check-i18n.mjs` (run by `make lint`) checks that every
catalogue has the same keys and list lengths as the English one.

Numbers use the language's format (`1,234` in English, `1 234` in Swedish),
and so do dates in the top 10 list.

To add a language: copy `js/lang/en.js` to `js/lang/<code>.js` and
translate it, then import it in `js/i18n.js` and add it to `LANGUAGES`. Add the
code to `config.Languages` in `internal/config/config.go` so that
`-default-language` accepts it, then run `make lint`.

### Input

Gameplay code asks for **actions** (`jump`, `attack`, …), never for keys.
`input.js` maps to those actions from the remappable keyboard and mouse
bindings, the touch stick and buttons, and the standard Gamepad API layout.
Pointer lock is used when the browser offers it, with a drag-to-look
fallback when it doesn't (such as inside some frames).

### UI

All menus are plain DOM screens on top of the canvas, with a back stack.
They work with a mouse, touch, the keyboard (arrows, Enter, Esc) and a
gamepad (d-pad, A, B). The HUD is DOM as well, which keeps text sharp at any
resolution. The minimap is drawn on a small 2D canvas. Themes are CSS custom
property sets selected with `html[data-theme]`.

## arcadelauncher integration

* The launcher starts the binary on a loopback port with its own arguments,
  waits for `/healthz`, and proxies the game's own origin to it.
* No `X-Frame-Options`, a configurable `frame-ancestors`, and tolerant
  sandbox handling let the game run framed and inside the launcher's
  sandbox.
* The client detects that it is framed (`isFramed()`) and shows **Exit to
  arcade**. That button posts
  `{source: 'arcade-bridge', type: 'exit', reason: 'menu', game: 'petemulator'}`
  to the parent window. Holding Esc is handled by the launcher's bridge.
* The hall of fame reads `/api/scores?difficulty=all`. The launcher's bridge
  sees `POST /api/scores` and treats it as the end of a game.
* `deploy/arcadelauncher/catalog-entry.json` and `petemulator.jpg` are ready
  to drop into the launcher.

## Testing

* `make test`: Go unit tests for configuration parsing and validation,
  score tables, the HTTP handlers and headers, and the sandbox helpers.
* `make lint`: `go vet`, `gofmt`, `node --check` on every client module,
  and the i18n catalogue check (`scripts/check-i18n.mjs`).
* The client was also exercised with headless Chromium (Playwright): all 40
  levels for rotating pets, every boss, phone portrait and landscape, and a
  4K viewport, with checks for page errors. Debug helpers are available at
  `?debug` (`window.__petemu`).
