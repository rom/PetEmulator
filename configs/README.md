# Configuration example

`petemulator.json` lists every option with its default value (it is the
output of `petemulator -print-config` with production paths). JSON has
no comments: run `petemulator -h` for the meaning of each key, its
command line flag and its `PETEMULATOR_*` environment variable. Keys may be left
out; unknown keys are an error. Check a file with

    petemulator -config configs/petemulator.json -check-config

`scripts/install.sh` copies it to `/etc/petemulator/config.json`.

`petemulator.example.env` lists the same options as `PETEMULATOR_*`
environment variables (all commented out, showing the defaults). The systemd
unit reads `/etc/petemulator/petemulator.env` if it exists. Precedence:
command line flags > environment > JSON file > built-in defaults.
