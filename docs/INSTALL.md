# Installation and configuration

This document covers building, running, configuring and deploying the
PetEmulator server. Gameplay and controls are described in
[USAGE.md](USAGE.md), the architecture in [DESIGN.md](DESIGN.md) and the
hardening in [SECURITY.md](SECURITY.md).

## Requirements

- Linux (amd64 or arm64) for the hardened server. It also builds and runs on
  other systems, without the in-process sandbox.
- Go 1.24 or newer and `make` to build. No cgo (`CGO_ENABLED=0` is forced
  by the Makefile because the sandbox needs `syscall.AllThreadsSyscall`); the
  only dependency is `golang.org/x/sys`.
- Optional: `node` (JavaScript syntax check in `make lint`), `shellcheck`,
  `openssl` (self-signed certificates), `certbot` (Let's Encrypt),
  `selinux-policy-devel` (SELinux module).
- Players need a browser with WebGL 2: any current desktop, phone or tablet
  browser, or a TV/console browser for 4K screens.

## Build

```bash
make build                 # -> bin/petemulator, a static binary
```

The version shown by `petemulator -version` and `/api/config` comes from
`git describe` (override with `make build VERSION=1.2.3`). The browser
client in `web/static` is embedded into the binary, so the binary is the
only file a server needs.

Other targets:

| Target | What it does |
|---|---|
| `make run PORT=9000` | build and serve `web/static` from disk (no rebuild after client edits) on port 9000, debug logging, scores in `./data`; extra flags with `ARGS="-default-pet frog"` |
| `make test` | `go test ./...` (config, scores, HTTP API and headers, TLS, sandbox in a child process) |
| `make vet` | `go vet` for linux/amd64, linux/arm64 and darwin/arm64 |
| `make fmt` | `gofmt -s -w` |
| `make lint` | vet, gofmt check, `node --check` of every client `.js`/`.mjs` file, shellcheck |
| `make certs` | self-signed certificate for localhost in `./certs` |
| `make dist` | release tarball in `dist/` (binary, configs, deploy, scripts, docs) |
| `make install` / `make uninstall` | `scripts/install.sh` / `scripts/uninstall.sh` with sudo |
| `make clean` | remove the binary and tarballs |

## Run

```bash
./bin/petemulator -port 8080 -data-dir ./data
```

Open <http://localhost:8080/>. Stop with Ctrl+C (graceful shutdown).

```bash
./bin/petemulator -h               # every option, its JSON key, env variable and default
./bin/petemulator -version
./bin/petemulator -config my.json -check-config   # validate and exit (status 0 = OK)
./bin/petemulator -config my.json -print-config   # effective configuration as JSON
```

### Changing the network port

Any of these (later ones win):

```bash
# 1. configuration file
echo '{"port": 9000}' > my.json && ./bin/petemulator -config my.json
# 2. environment variable
PETEMULATOR_PORT=9000 ./bin/petemulator
# 3. command line flag
./bin/petemulator -port 9000
```

`-listen 127.0.0.1` restricts the server to the local machine (e.g. behind
a reverse proxy), `-listen ::` listens on IPv6 and IPv4. With the systemd
service, change `"port"` in `/etc/petemulator/config.json` and rerun
`sudo scripts/install.sh`, which rewrites the drop-in that allows binding
exactly the configured ports (`SocketBindAllow=`) and grants
`CAP_NET_BIND_SERVICE` only when a port is below 1024.

## Configuration

Sources, from lowest to highest precedence:

1. built-in defaults,
2. a JSON file given with `-config FILE` (or `PETEMULATOR_CONFIG`),
3. environment variables `PETEMULATOR_<FLAG_NAME_IN_UPPER_SNAKE_CASE>`,
4. command line flags.

Every option has the same name in all three: flag `-tls-cert`, JSON key
`tlsCert`, environment variable `PETEMULATOR_TLS_CERT`. Validation is strict:
unknown JSON keys, trailing data, wrong types (reported with line numbers),
out-of-range values and unparsable environment variables are errors, and all
problems are reported at once. Boolean flags are set with `-music` or
`-music=false`; environment variables and JSON accept `true`/`false` (also
`1/0`, `yes/no`, `on/off` in the environment). Durations are Go durations
(`"15s"`, `"2m"`) or a number of seconds. Lists are comma separated (JSON:
an array or a comma separated string).

Examples: [`configs/petemulator.json`](../configs/petemulator.json) lists
every key with its default (production paths);
[`configs/petemulator.example.env`](../configs/petemulator.example.env) lists
every environment variable.

### Reference

### Network

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-listen` | `listen` | `PETEMULATOR_LISTEN` | `0.0.0.0` | IP address to listen on (0.0.0.0 = all IPv4, :: = all) |
| `-port` | `port` | `PETEMULATOR_PORT` | `8080` | TCP port of the game (HTTPS when tls-cert and tls-key are set) |
| `-data-dir` | `dataDir` | `PETEMULATOR_DATA_DIR` | `./data` | directory for persistent state (scores.json); created with mode 0700 |
| `-static-dir` | `staticDir` | `PETEMULATOR_STATIC_DIR` | `(empty)` | serve the browser client from this directory instead of the embedded copy (development) |

### TLS

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-tls-cert` | `tlsCert` | `PETEMULATOR_TLS_CERT` | `(empty)` | certificate chain file (PEM); setting it and tls-key enables HTTPS; reloaded on SIGHUP and when it changes |
| `-tls-key` | `tlsKey` | `PETEMULATOR_TLS_KEY` | `(empty)` | private key file (PEM) |
| `-tls-min-version` | `tlsMinVersion` | `PETEMULATOR_TLS_MIN_VERSION` | `1.2` | minimum TLS version: 1.2 or 1.3 |
| `-http-redirect-port` | `httpRedirectPort` | `PETEMULATOR_HTTP_REDIRECT_PORT` | `0` | plain HTTP port that redirects to HTTPS and answers ACME challenges (0 = off) |
| `-acme-webroot` | `acmeWebroot` | `PETEMULATOR_ACME_WEBROOT` | `(empty)` | serve /.well-known/acme-challenge/ from this directory on the redirect port |
| `-hsts` | `hsts` | `PETEMULATOR_HSTS` | `true` | send Strict-Transport-Security when TLS is enabled |

### Reverse proxies and embedding

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-trusted-proxies` | `trustedProxies` | `PETEMULATOR_TRUSTED_PROXIES` | `(empty)` | comma separated CIDRs whose X-Forwarded-For / X-Real-IP headers are trusted |
| `-frame-ancestors` | `frameAncestors` | `PETEMULATOR_FRAME_ANCESTORS` | `'self'` | CSP frame-ancestors sources allowed to embed the game (space separated) |

### Logging

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-log-level` | `logLevel` | `PETEMULATOR_LOG_LEVEL` | `info` | debug, info, warn or error |
| `-log-format` | `logFormat` | `PETEMULATOR_LOG_FORMAT` | `text` | text or json |
| `-access-log` | `accessLog` | `PETEMULATOR_ACCESS_LOG` | `false` | log every HTTP request (level info) |

### High scores

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-scores-per-table` | `scoresPerTable` | `PETEMULATOR_SCORES_PER_TABLE` | `10` | entries kept per difficulty table (the "top N") |
| `-score-rate-limit` | `scoreRateLimit` | `PETEMULATOR_SCORE_RATE_LIMIT` | `6` | score submissions per minute per client IP (0 = unlimited) |
| `-allow-score-submit` | `allowScoreSubmit` | `PETEMULATOR_ALLOW_SCORE_SUBMIT` | `true` | accept new high scores (false = read-only tables) |

### Game defaults (sent to the client)

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-title` | `title` | `PETEMULATOR_TITLE` | `PetEmulator` | game title shown by the client |
| `-default-difficulty` | `defaultDifficulty` | `PETEMULATOR_DEFAULT_DIFFICULTY` | `normal` | preselected difficulty: super-easy, easy, normal, hard, super-hard, insane |
| `-default-pet` | `defaultPet` | `PETEMULATOR_DEFAULT_PET` | `goat` | preselected pet: goat, sheep, cat, kitten, dog, puppy, frog |
| `-default-camera` | `defaultCamera` | `PETEMULATOR_DEFAULT_CAMERA` | `follow` | initial camera: follow (third person) or fpv (first person) |
| `-default-language` | `defaultLanguage` | `PETEMULATOR_DEFAULT_LANGUAGE` | `auto` | client language: auto (from the browser), en (English) or sv (Swedish) |
| `-start-level-unlocked` | `startLevelUnlocked` | `PETEMULATOR_START_LEVEL_UNLOCKED` | `1` | levels 1..N are unlocked for new players, 1-40 (40 = demo mode) |
| `-music` | `music` | `PETEMULATOR_MUSIC` | `true` | music enabled by default |
| `-sfx` | `sfx` | `PETEMULATOR_SFX` | `true` | sound effects enabled by default |

### HTTP limits

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-read-timeout` | `readTimeout` | `PETEMULATOR_READ_TIMEOUT` | `30s` | maximum time to read a whole request (0 = none) |
| `-read-header-timeout` | `readHeaderTimeout` | `PETEMULATOR_READ_HEADER_TIMEOUT` | `10s` | maximum time to read the request headers |
| `-write-timeout` | `writeTimeout` | `PETEMULATOR_WRITE_TIMEOUT` | `1m0s` | maximum time to write a response (0 = none) |
| `-idle-timeout` | `idleTimeout` | `PETEMULATOR_IDLE_TIMEOUT` | `2m0s` | keep-alive idle timeout |
| `-shutdown-timeout` | `shutdownTimeout` | `PETEMULATOR_SHUTDOWN_TIMEOUT` | `10s` | grace period for open requests on SIGTERM/SIGINT |
| `-max-request-body` | `maxRequestBody` | `PETEMULATOR_MAX_REQUEST_BODY` | `4096` | maximum request body size in bytes (score submissions) |
| `-max-header-bytes` | `maxHeaderBytes` | `PETEMULATOR_MAX_HEADER_BYTES` | `16384` | maximum size of the request headers |
| `-gzip` | `gzip` | `PETEMULATOR_GZIP` | `true` | gzip compress text assets of the client |

### Sandbox and privileges

| Flag | JSON key | Environment variable | Default | Description |
|---|---|---|---|---|
| `-sandbox` | `sandbox` | `PETEMULATOR_SANDBOX` | `true` | master switch: false disables landlock, seccomp, no-new-privs and drop-capabilities |
| `-landlock` | `landlock` | `PETEMULATOR_LANDLOCK` | `true` | restrict file system access and TCP ports with Landlock (Linux >= 5.13) |
| `-seccomp` | `seccomp` | `PETEMULATOR_SECCOMP` | `true` | install a seccomp-bpf filter denying dangerous system calls |
| `-no-new-privs` | `noNewPrivs` | `PETEMULATOR_NO_NEW_PRIVS` | `true` | set PR_SET_NO_NEW_PRIVS (implied by landlock and seccomp) |
| `-drop-capabilities` | `dropCapabilities` | `PETEMULATOR_DROP_CAPABILITIES` | `true` | drop all Linux capabilities after binding the ports |
| `-sandbox-strict` | `sandboxStrict` | `PETEMULATOR_SANDBOX_STRICT` | `false` | exit when a sandbox mechanism cannot be applied (default: warn and continue) |
| `-user` | `user` | `PETEMULATOR_USER` | `(empty)` | when started as root: switch to this user after binding the ports |
| `-group` | `group` | `PETEMULATOR_GROUP` | `(empty)` | group for user (default: the user's primary group) |
| `-allow-root` | `allowRoot` | `PETEMULATOR_ALLOW_ROOT` | `false` | allow running as root without user (not recommended) |

Command line only: `-config FILE`, `-version`, `-print-config`,
`-check-config`, `-h`/`-help`.

Notes:

- **HTTPS** is on when both `tls-cert` and `tls-key` are set; setting only
  one is an error. `http-redirect-port` needs HTTPS, and `acme-webroot`
  needs the redirect port.
- **`start-level-unlocked`** is the highest level a new player can pick in
  the level select (1 = start at the beginning, 40 = demo mode with every
  level open). Progress the player earns is kept by the browser.
- **`scores-per-table`** is the size of each difficulty's table (the "top
  10" by default). `GET /api/scores?difficulty=all` returns all tables
  merged.
- **`frame-ancestors`** decides who may embed the game in a frame. The
  arcade launcher rewrites it for its own origin, so it needs no change
  there; to embed the game in your own page use e.g.
  `-frame-ancestors "'self' https://portal.example.com"`.
- **`trusted-proxies`**: only when the direct peer is in one of these
  networks are `X-Forwarded-For` / `X-Real-IP` used to find the client
  address for the score rate limit and the logs.

## HTTP API

| Method and path | Description |
|---|---|
| `GET /healthz` | `ok` (liveness probe) |
| `GET /api/config` | `{"title","version","defaultDifficulty","difficulties","pets","defaultPet","defaultCamera","defaultLanguage","languages","music","sfx","levels","unlockedLevel","scoresPerTable","scoreSubmit","maxNameLength"}` |
| `GET /api/scores?difficulty=<id>` | `{"difficulty","scores":[{"name","score","level","pet","difficulty","xp","date"}]}`, best first, at most `scores-per-table` entries |
| `GET /api/scores?difficulty=all` (or no parameter) | every table merged and sorted in `scores`, plus `"tables": {"<difficulty>": [...]}` |
| `POST /api/scores` | body `{"name","score","level","pet","difficulty","xp","durationSec"}` (JSON, same origin); answer `{"accepted","rank","difficulty","scores"}` where `rank` is the 1-based place in that difficulty's table (0 = not placed) |

Errors are JSON `{"error": "..."}` with status 400 (invalid or implausible
submission), 403 (cross-origin or submission disabled), 405, 413 (body too
large), 415 (not JSON) or 429 (rate limit, with `Retry-After`).

## Install as a hardened system service

```bash
make build
sudo scripts/install.sh
```

The installer:

1. creates the system user and group `petemulator` (no login, no home);
2. installs the binary to `/usr/local/bin/petemulator`, the configuration to
   `/etc/petemulator/config.json` and `/etc/petemulator/petemulator.env`
   (both kept if they exist), and the state directory `/var/lib/petemulator`
   (0700);
3. validates the configuration as the service user;
4. installs `deploy/systemd/petemulator.service` and the certificate reload
   units, plus a drop-in that allows binding only the configured ports and
   removes all capabilities when every port is ≥ 1024;
5. builds and loads the SELinux module (`deploy/selinux`, when SELinux is
   enabled and `selinux-policy-devel` is installed) or loads the AppArmor
   profile (`deploy/apparmor`, when AppArmor is active);
6. enables and starts the service.

Options: `-b BIN` (another binary), `-c` (also `setcap
cap_net_bind_service` on the binary, for running it on a low port outside
systemd), `-M` (no SELinux/AppArmor), `-n` (do not start).

```bash
systemctl status petemulator
journalctl -u petemulator -f
systemd-analyze security petemulator.service
sudo systemctl reload petemulator     # re-read the TLS certificate (SIGHUP)
```

Remove it with `sudo scripts/uninstall.sh` (keeps configuration, scores and
user) or `sudo scripts/uninstall.sh --purge` (removes them too).

## HTTPS

### Self-signed (LAN, testing)

```bash
scripts/gen-selfsigned.sh -o ./certs                       # localhost, host FQDN, 127.0.0.1, ::1
sudo scripts/gen-selfsigned.sh -o /etc/petemulator/tls game.lan 192.168.1.20
```

The script creates (and reuses) a small local CA plus a server certificate
whose subject alternative names are the given host names and IP addresses
(EC P-256 by default, `-k rsa` for RSA 3072, `-D days`, `-f` for a new CA).
Import `ca.pem` on the players' devices to avoid browser warnings. Then:

```bash
./bin/petemulator -tls-cert certs/fullchain.pem -tls-key certs/privkey.pem -port 8443
```

or in the configuration file:

```json
{ "port": 8443,
  "tlsCert": "/etc/petemulator/tls/fullchain.pem",
  "tlsKey": "/etc/petemulator/tls/privkey.pem" }
```

### Let's Encrypt

```bash
sudo scripts/letsencrypt.sh -d game.example.com -m admin@example.com        # webroot mode
sudo scripts/letsencrypt.sh -S -d game.example.com -m admin@example.com     # standalone mode
```

- **Webroot mode** (default, `-w /var/lib/petemulator-acme`): the running
  game answers the HTTP-01 challenge itself on its redirect port. Configure
  `"httpRedirectPort": 80, "acmeWebroot": "/var/lib/petemulator-acme"`
  (see `deploy/systemd/petemulator-port443.conf.example` for serving 443 and
  80 directly).
- **Standalone mode** (`-S`): certbot listens on port 80 itself; use it for
  the very first certificate, while nothing else uses port 80.
- `-s` uses the staging CA; `-r` only (re)installs the deploy hook.

The deploy hook (`/etc/letsencrypt/renewal-hooks/deploy/petemulator.sh`)
copies each renewed certificate atomically into `/etc/petemulator/tls`
(key readable by group `petemulator` only) and runs
`systemctl reload petemulator`, which sends SIGHUP: the server swaps the
certificate without dropping connections. Renewals run from certbot's own
timer; the server additionally notices changed files within seconds, and
`petemulator-certs-reload.path` reloads immediately when they change.

### Behind a reverse proxy

[`deploy/nginx/petemulator.conf`](../deploy/nginx/petemulator.conf) is an
example with TLS at nginx. Run the game with
`-listen 127.0.0.1 -trusted-proxies 127.0.0.1/32,::1/128` so it is only
reachable through the proxy and the rate limiter sees real client
addresses. Keep the `Host` header (`proxy_set_header Host $host`): the
same-origin check of score submissions compares `Origin` against it.

## In the arcade launcher

PetEmulator integrates with
[arcadelauncher](https://github.com/rom/arcadelauncher); see
[`deploy/arcadelauncher/README.md`](../deploy/arcadelauncher/README.md).
In short: append
[`deploy/arcadelauncher/catalog-entry.json`](../deploy/arcadelauncher/catalog-entry.json)
to the `games` array of the launcher's configuration, add a cover image
`petemulator.jpg` to its `web/img/covers/`, and run the launcher's
`make games`. The launcher builds this repository with `make build`,
starts `petemulator -listen {address} -port {port} -data-dir {data}
-trusted-proxies 127.0.0.1/32,::1/128` on a loopback port inside its own
sandbox, health-checks `/healthz`, shows the scores from
`/api/scores?difficulty=all` in its hall of fame, frames the game on its
own origin, and returns to the arcade when the player holds Esc.
