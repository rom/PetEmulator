# Security and hardening

PetEmulator is a game, but its server is an internet-facing web service, so
it is built to be boring for an attacker: one small static Go binary with no
shell-outs, no database, no outgoing connections, no templates and no
user-controlled file paths, wrapped in several independent confinement
layers. Each layer assumes the ones before it have failed.

## Threat model

**Assets**: the host the server runs on, the high score tables, the players'
browsers, and the service's availability.

**Attackers**: anonymous internet clients (the game has no accounts), web
pages a player visits at the same time, and cheating players who edit the
client or replay requests.

**Out of scope**: a cheating player who submits a *plausible* but fake score
cannot be stopped by a server that does not simulate the game; plausibility
checks only bound the damage. Root on the host, and the launcher process that
supervises the game in arcade mode, are trusted.

| Asset | Threat | Mitigations |
|---|---|---|
| Host | Remote code execution through a bug in the server or Go runtime | seccomp (no `execve`, `ptrace`, `mount`, `bpf`, module loading, namespaces…), Landlock (file system and TCP ports), no capabilities, `no_new_privs`, unprivileged user, systemd sandbox, SELinux/AppArmor |
| Host | Path traversal, reading secrets | Files are only served from the embedded client (or `-static-dir`); paths are cleaned, hidden (`.`) segments and directories are refused, no listings; Landlock hides everything else anyway |
| Score tables | Fake, abusive or flooding submissions | Same-origin check, JSON only, body size limit, per-IP token bucket (forwarding headers trusted only from configured proxies), plausibility rules, name sanitising, top-N cap, server-set date |
| Score tables | Corruption on crash or disk full | Atomic write (temp file, fsync, rename, directory fsync), file mode 0600 in a 0700 directory; a corrupt file stops the start instead of being overwritten |
| Players | XSS through player names | Names are stripped of control/format characters on the server; the client inserts player text as text, never as HTML; strict CSP without `unsafe-inline`/`unsafe-eval`, so even an injection could not run script |
| Players | Clickjacking, data leaks to third parties | CSP `frame-ancestors` (`'self'` by default; the arcade launcher's origin when it rewrites it), `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `connect-src 'self'` |
| Players | Misuse of device APIs | `Permissions-Policy` allows only gamepad, fullscreen and autoplay for the game itself and denies camera, microphone, geolocation, payment, USB, serial, HID, MIDI, Bluetooth, sensors and display capture |
| Players | Downgrade / eavesdropping | TLS 1.2+ with AEAD suites only, X25519MLKEM768 first, HSTS, HTTP→HTTPS redirect |
| Availability | Slow clients, floods, memory exhaustion | Read-header/read/write/idle timeouts, header and body limits, rate limits with bounded state, `LimitNOFILE`, `TasksMax`, `MemoryMax`, `CPUQuota` |

## Layers inside the process (`internal/sandbox`)

The server binds its listening sockets first (while it may still hold
`CAP_NET_BIND_SERVICE` or be root), opens the score file, then applies, in
this order:

1. **Privilege drop**: when started as root with `-user` (and `-group`):
   `setgroups`, `setgid`, `setuid` on all threads. Running as root without
   a target user is refused unless `-allow-root`.
2. **No core dumps, no ptrace attach**: `RLIMIT_CORE=0`,
   `PR_SET_DUMPABLE=0`.
3. **`PR_SET_NO_NEW_PRIVS`** on every thread: no set-uid or file-capability
   escalation, and a prerequisite for unprivileged Landlock and seccomp.
4. **Landlock** (the best ABI the kernel offers, up to v7): read-only access
   to `-static-dir`, the certificate files and their directories and the
   ACME webroot; read-write access to `-data-dir`; nothing else. With ABI ≥ 4
   TCP `bind` is limited to the server's own ports and TCP `connect` is
   denied entirely (the server never connects anywhere). ABI ≥ 6 scopes
   abstract Unix sockets and ABI ≥ 7 scopes signals. Go listens with MPTCP
   by default, which Landlock does not mediate on all kernels, so the
   seccomp filter makes MPTCP sockets fail and Go falls back to plain TCP.
5. **Capabilities**: effective, permitted, inheritable, ambient and (when
   allowed) bounding sets are cleared on every thread. The only capability
   ever needed, `CAP_NET_BIND_SERVICE` for ports below 1024, was used in the
   bind before.
6. **seccomp-bpf**: an architecture-checked filter (amd64, arm64),
   synchronised to all threads (`SECCOMP_FILTER_FLAG_TSYNC`). `execve`/
   `execveat`, `ptrace`, `process_vm_*`, `kcmp`, `pidfd_getfd`, `mount` and
   the new mount API, `pivot_root`, `chroot`, `unshare`, `setns`, `kexec_*`,
   module loading, `reboot`, `bpf`, `perf_event_open`, `userfaultfd`,
   `keyctl`/`add_key`/`request_key`, `io_uring_*`, `open_by_handle_at`,
   `fanotify_init`, `quotactl`, `acct`, `swapon`/`swapoff`, `syslog`, NUMA
   memory policy calls, clock and host name setting, the set-uid family and
   further `landlock_*` calls fail with `EPERM`; a system call of a foreign
   architecture kills the process.

Every mechanism can be switched off on its own (`-landlock=false`,
`-seccomp=false`, `-no-new-privs=false`, `-drop-capabilities=false`) or all
at once (`-sandbox=false`, development only). The startup log line `sandbox`
lists what is active (`landlockABI`, `capsDropped`, `seccomp`, …).

**Running inside the arcade launcher.** The launcher confines each game
process itself before starting it (Landlock, seccomp, rlimits). The game's
own sandbox is then applied on top: Landlock and seccomp layers stack, and a
step the outer sandbox forbids (for example `capset`, or a Landlock ABI the
outer filter hides) is logged as a warning and skipped, never fatal. This is
the default (tolerant) mode.

**Standalone.** `-sandbox-strict` turns every "could not apply" warning
into a fatal error, so a server that is meant to be fully confined never
runs half-confined by accident. Use it for standalone deployments on
kernels ≥ 5.13 (Landlock), not under the launcher.

## systemd (`deploy/systemd/petemulator.service`)

The unit confines the service from the outside, independent of the
in-process sandbox:

- **Identity**: dedicated system user `petemulator`, `UMask=0077`,
  `StateDirectory=`/`ConfigurationDirectory=` managed by systemd.
- **Privileges**: `NoNewPrivileges=yes`, `SecureBits=noroot-locked`,
  `CapabilityBoundingSet=` / `AmbientCapabilities=` empty (the installer's
  drop-in) unless a port below 1024 is configured, in which case only
  `CAP_NET_BIND_SERVICE`, which the server drops after binding.
- **File system**: `ProtectSystem=strict`, `ProtectHome=yes`,
  `PrivateTmp=yes`, `PrivateDevices=yes`, `DevicePolicy=closed`,
  `ProtectProc=invisible`, `ProcSubset=pid`, `ReadWritePaths=` only for the
  state directory, `InaccessiblePaths=` for `/root`, `/boot`, `/media`, …,
  `NoExecPaths=/` with `ExecPaths=` only for the server binary.
- **Kernel**: `ProtectKernelTunables`, `ProtectKernelModules`,
  `ProtectKernelLogs`, `ProtectControlGroups`, `ProtectClock`,
  `ProtectHostname`, `LockPersonality`, `MemoryDenyWriteExecute`,
  `RestrictRealtime`, `RestrictSUIDSGID`, `RemoveIPC`, `PrivateIPC`,
  `KeyringMode=private`.
- **Network**: `RestrictNamespaces=yes`,
  `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`,
  `SocketBindDeny=any` plus `SocketBindAllow=` for exactly the configured
  ports (drop-in written by `scripts/install.sh`), optional
  `IPAddressDeny=`/`IPAddressAllow=` to restrict who may connect.
- **System calls**: `SystemCallArchitectures=native`,
  `SystemCallFilter=@system-service` minus `@privileged @resources @mount
  @debug @cpu-emulation @obsolete @raw-io @reboot @swap @module @clock`,
  re-allowing only the calls the built-in sandbox uses to confine itself
  further (`prctl`, `capset`, `seccomp`, `landlock_*`).
- **Resources**: `LimitNOFILE=8192`, `LimitCORE=0`, `TasksMax=256`,
  `MemoryHigh=384M`, `MemoryMax=512M`, `CPUQuota=200%`.

Check the result with `systemd-analyze security petemulator.service`.

## Mandatory access control

- **SELinux** (`deploy/selinux`): a type-enforcement module with its own
  domain `petemulator_t` and types for the executable, configuration,
  state, certificates and the port. The domain may bind only its port type
  (or the HTTP port types), read its configuration and certificates and
  write its state directory; no execution of other programs, no outgoing
  connections. Build and load with `deploy/selinux/build.sh [PORT...]`
  (needs `selinux-policy-devel`); the installer does this automatically
  when SELinux is enabled.
- **AppArmor** (`deploy/apparmor/usr.local.bin.petemulator`): read the
  binary, configuration and certificates, read/write the state directory,
  inet stream sockets only, no execution of other programs, no ptrace, no
  mounts. The installer loads it when AppArmor is active.

## HTTP security headers

Every response carries:

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors <frame-ancestors>` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `gamepad=(self), fullscreen=(self), autoplay=(self)`, everything else `()` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `Strict-Transport-Security` | `max-age=31536000` (with TLS, unless `-hsts=false`) |

Deliberately **absent**: `X-Frame-Options` and
`Cross-Origin-Opener-Policy`. The arcade launcher shows the game in an
iframe on another origin; framing is controlled by CSP `frame-ancestors`
alone (which the launcher rewrites to its own origin).

Other HTTP measures: only `GET`, `HEAD` and `POST` are accepted (405
otherwise); MIME types come from a built-in table (JavaScript is always
`text/javascript`), `index.html` is `no-cache`, API answers are
`no-store`; dot-files and directories are never served; panics in handlers
are recovered and logged.

## Input validation of score submissions

`POST /api/scores` must

- come from the same origin (`Origin` host equals `Host`, `Sec-Fetch-Site`
  not `cross-site`/`same-site`; requests without these headers, e.g. curl,
  are allowed because a web page cannot forge their absence);
- be `Content-Type: application/json`, at most `max-request-body` bytes
  (4 KiB), one JSON object with no trailing data;
- pass the per-client-IP token bucket (`score-rate-limit` per minute,
  default 6; client IP from `X-Forwarded-For`/`X-Real-IP` only when the
  direct peer is in `trusted-proxies`, read right to left so a client
  cannot forge its way past the limiter; at most 100 000 tracked clients);
- have a name of 1–16 visible characters after sanitising: control,
  format (bidi overrides, zero-width), private-use and unassigned
  characters and leading combining marks are removed, white space runs
  collapse, the result is trimmed and cut to 16 characters;
- name a known `pet` and `difficulty`, a `level` of 1–40, an integer
  `score` of 0 to `level × 60 000`, an `xp` of 0–100 000 000, and a
  `durationSec` of at least `level × 5` seconds (and at most 100 hours).

The date is set by the server. Rejected submissions are logged with the
client IP and the reason.

## TLS

TLS 1.2 minimum (`-tls-min-version 1.3` selectable), ECDHE AEAD cipher
suites only, X25519MLKEM768 hybrid key exchange preferred, HTTP/2. The
certificate is reloaded on SIGHUP (`systemctl reload petemulator`) and when
the files change on disk, without dropping connections; a broken new
certificate keeps the old one active. The optional plain-HTTP listener
(`-http-redirect-port`) only redirects to HTTPS (validating the `Host`
header) and serves ACME HTTP-01 tokens (single path segment of base64url
characters) from `-acme-webroot`. The certificate scripts make the private
key readable by root and the `petemulator` group only.

## Reporting

Please report security problems privately to the repository owner rather
than in a public issue.
