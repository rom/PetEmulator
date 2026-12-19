# Running PetEmulator in the Arcade launcher

[`arcadelauncher`](https://github.com/rom/arcadelauncher) starts, supervises
and sandboxes browser games and serves each one on its own origin.
PetEmulator is built to run as one of its managed games, and equally well
on its own.

## Add the game

1. Append the object in [`catalog-entry.json`](catalog-entry.json) to the
   `games` array of the launcher's `configs/arcade.json` (or
   `/etc/arcade/config.json` on an installed launcher).
2. Copy the cover image [`petemulator.jpg`](petemulator.jpg) (960×600) into
   the launcher's `web/img/covers/`, or change `cover`.
3. Build and install the game binary with the launcher's tooling:

   ```sh
   make games            # in the launcher: clones this repository, runs
                         # "make build" and installs bin/petemulator
   ```

   or by hand: `make build` here, then copy `bin/petemulator` to
   `<gamesDir>/petemulator/petemulator`.
4. Check and restart the launcher:

   ```sh
   arcade -config configs/arcade.json -check-config
   systemctl restart arcade      # installed launcher
   ```

## How the launcher runs the game

The launcher starts the server as

    petemulator -listen {address} -port {port} -data-dir {data} \
        -trusted-proxies 127.0.0.1/32,::1/128

on a loopback port, waits for `GET /healthz` to answer `ok`, and proxies the
game's public origin to it (keeping the public `Host` header, which the
game's same-origin check for score submissions compares against, and adding
`X-Forwarded-For`, which the game trusts only from loopback because of
`-trusted-proxies`, so the per-IP score rate limit sees the real player).

* **High scores**: the launcher's hall of fame polls
  `GET /api/scores?difficulty=all`. That answer holds every difficulty's
  top-N table merged into `scores[]` (`name`, `score`, `date` RFC 3339,
  `difficulty` shown as detail, plus `pet`, `level`, `xp`) and, per table,
  `tables.<difficulty>[]`. The launcher's bridge script notices
  `POST /api/scores` from the game page and reports the round as over
  (`gameover {score, accepted}`).
* **Framing**: the launcher rewrites the game's CSP `frame-ancestors` to its
  own origin. The game deliberately sends no `X-Frame-Options` and no
  `Cross-Origin-Opener-Policy`, so it can be framed. Every other CSP
  directive stays; `script-src 'self'` allows the launcher's
  `/__arcade/bridge.js`, which is served from the game's own origin.
* **Starting**: the client loads `/api/config` and shows the pet selection;
  nothing needs a user gesture except audio, which starts on the first key
  press or click (a launcher keypress counts).
* **Exiting**: holding Esc (or Select+Start on a gamepad) is caught by the
  launcher's bridge and returns to the arcade. A short Esc tap still reaches
  the game and pauses it. When it runs in a frame, the client can also offer
  "Exit to arcade" in its menus: it posts
  `{source: "arcade-bridge", type: "exit", game: "petemulator"}` to
  `window.parent`, the same message the bridge sends after a long Esc
  (the launcher accepts it because it comes from the game frame's origin).
  Standalone (not framed) the item is hidden.
* **Sandbox**: the launcher confines the game process (Landlock, seccomp,
  rlimits) before it starts. The game then applies its own sandbox on top;
  mechanisms the outer sandbox forbids (for example `capset`) are logged as
  warnings and skipped, never fatal. Pass `-sandbox-strict` only outside the
  launcher.
* **Gamepad**: `nativeGamepad: true` because the client reads the Gamepad
  API itself; the `keys` map is used by the launcher's virtual buttons
  (touch/keyboard remapping): A = Space (jump), B = J (attack),
  X = Q (special), Y = E (talk/use), Start = Enter, Select = Escape.
* **Options**: anything from `petemulator -h` can be appended to `args`,
  e.g. `"-default-difficulty", "hard"`, `"-default-pet", "frog"`,
  `"-start-level-unlocked", "40"` (demo mode: every level unlocked),
  `"-default-language", "sv"` (Swedish for players who haven't picked a
  language; the default `auto` follows the browser) or
  `"-music=false"`.
