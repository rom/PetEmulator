# PetEmulator

**Be the pet. Cause the chaos.**

PetEmulator is a quirky 3D browser game. You pick one of seven animals and
play through 40 levels of missions, quizzes, chases and bosses, in a cartoon
world where everything can be knocked over and the physics are a bit silly.
A small, hardened Go server delivers the game, and you play it in any modern
browser: phone, tablet, desktop or 4K TV.

![Title screen](docs/screenshot-title.jpg)
![In game](docs/screenshot-game.jpg)

## Highlights

* **Seven pets, seven play styles**: Gary the Goat (headbutts and tin cans),
  Shirley the Sheep (wool-ball rolling, floaty jumps), Mr. Whiskers the Cat
  (heists and high places), Pickles the Kitten (weaponised cuteness),
  Sir Barksalot the Dog (fetch and MEGA BARK), Biscuit the Puppy (zoomies)
  and Sir Hops-a-Lot the Frog (huge hops and a very long tongue). Each pet
  has its own stats, attack, special ability, food, friends, home and
  mission texts.
* **40 levels in four worlds**: Maple Cul-de-sac, Old McRonald's Farm,
  Big Bark City and the Wacky Carnival & Space Port. The missions include
  finding food, a friend, shelter and a home, begging a kid for *pet candy*,
  escaping animal control, running from an angry neighbour, delivering items
  between NPCs, pushing things into places, causing chaos combos and taking
  quizzes from Professor Quizzleworth.
* **Bosses** on levels 10, 20 and 30, and the **Vacuum Overlord**
  megaboss on level 40.
* **Silly mutators**: Low Gravity Tuesday, raining fish, cows from above,
  Butter Day, Explosive Melons, Disco Inferno, giant and tiny pets, and more.
* **Progression**: every level you win raises XP, stamina and strength.
* **Six difficulties**: Super Easy, Easy, Normal, Hard, Super Hard and
  Insane, each with its own **top 10** list on the server.
* **Two cameras**: a third-person follow camera and a first-person (FPV)
  snout view. Press `V` to switch.
* **Generated music** for every level, plus synthesized sound effects. There
  are no audio files to download.
* **Settings**: key remapping, colour themes, fur tints, UI scale, graphics
  quality, FOV, sensitivity, invert-Y, volume, camera shake, minimap, FPS counter and a high-contrast theme.
* **English and Swedish**, picked from the browser's language or chosen with
  the flags in the top right corner of every menu or in Settings. The i18n system makes adding languages easy.
* **Responsive** layout and controls for touch, mouse, keyboard and gamepad.
* **Hardened server**: Landlock, seccomp, dropped capabilities, a privilege
  drop, a strict CSP, a systemd sandbox, an SELinux policy and an AppArmor
  profile.
* Works on its own or inside
  [arcadelauncher](https://github.com/rom/arcadelauncher).

## Quick start

Requires Go 1.24 or newer.

```bash
make build
```

```bash
./bin/petemulator -port 8080
```

Then open <http://localhost:8080/>. `./bin/petemulator -h` lists every
option. Options can also come from a JSON config file (`-config`) or from
`PETEMULATOR_*` environment variables.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/USAGE.md](docs/USAGE.md) | How to play: controls, pets, missions, bosses, scoring, settings |
| [docs/INSTALL.md](docs/INSTALL.md) | Building, configuration reference, HTTPS, system service install, HTTP API |
| [docs/DESIGN.md](docs/DESIGN.md) | Design and architecture of the server and client |
| [docs/SECURITY.md](docs/SECURITY.md) | Hardening: sandbox, systemd, SELinux, AppArmor, HTTP headers |
| [deploy/arcadelauncher/README.md](deploy/arcadelauncher/README.md) | Running in the arcade launcher |
| [configs/README.md](configs/README.md) | Example configuration files |

## Repository layout

```
cmd/petemulator/       server entry point
internal/config/       flags, env and JSON config, validation
internal/server/       HTTP(S) server, API, static files, rate limits
internal/scores/       top-10 tables per difficulty (atomic JSON file)
internal/sandbox/      Landlock, seccomp, capabilities, privilege drop
web/static/            the browser game (embedded into the binary)
scripts/               certificates (self-signed, Let's Encrypt), install
deploy/                systemd, SELinux, AppArmor, nginx, arcade launcher
configs/               example configuration
docs/                  documentation
```

## Licence notes

The game client includes an unmodified copy of [three.js](https://threejs.org/)
(MIT licence, see `web/static/vendor/three.LICENSE`). The game makes all of
its textures, models, music and sound effects in code at runtime.
