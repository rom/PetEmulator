package config

import (
	"fmt"
	"io"
	"strings"
	"text/tabwriter"
)

// writeUsage prints a manual page style help text with the options grouped
// by topic, each with its JSON key, environment variable and default.
func writeUsage(w io.Writer) {
	def := Default()
	p := func(format string, a ...any) { fmt.Fprintf(w, format, a...) }

	p(`NAME
    petemulator - PetEmulator game server

SYNOPSIS
    petemulator [-config FILE] [OPTIONS]
    petemulator -version | -print-config | -check-config | -h

DESCRIPTION
    Serves PetEmulator, a quirky 3D browser pet sandbox game (goat, sheep,
    cat, kitten, dog, puppy, frog; 40 levels, bosses every 10 levels), its
    configuration API and persistent per-difficulty top-N score tables.
    The client is embedded in the binary.

    Configuration sources, later ones win: built-in defaults, the JSON file
    given with -config (or $PETEMULATOR_CONFIG), environment variables
    PETEMULATOR_<OPTION>, command line flags. Each option below is listed as
        -flag VALUE      JSON key, environment variable, default

    Boolean flags are set with -flag or -flag=false; environment variables
    and JSON accept true/false. Durations are Go durations ("15s", "2m") or
    seconds. Lists are comma separated (JSON: array or comma separated).

GENERAL
`)
	tw := tabwriter.NewWriter(w, 0, 0, 2, ' ', 0)
	fmt.Fprintf(tw, "    -config FILE\tJSON configuration file (env PETEMULATOR_CONFIG)\n")
	fmt.Fprintf(tw, "    -version\tprint the version and exit\n")
	fmt.Fprintf(tw, "    -print-config\tprint the effective configuration as JSON and exit\n")
	fmt.Fprintf(tw, "    -check-config\tvalidate the configuration and exit (status 0 = valid)\n")
	fmt.Fprintf(tw, "    -h, -help\tshow this text\n")
	_ = tw.Flush()

	for _, g := range groups {
		p("\n%s\n", strings.ToUpper(g))
		for _, o := range options {
			if o.group != g {
				continue
			}
			v := o.value(def)
			arg := " VALUE"
			if bf, ok := v.(interface{ IsBoolFlag() bool }); ok && bf.IsBoolFlag() {
				arg = ""
			}
			dv := v.String()
			if dv == "" {
				dv = `""`
			}
			p("    -%s%s\n", o.name, arg)
			p("        %s\n", o.usage)
			p("        JSON %q, env %s, default %s\n", JSONKey(o.name), EnvName(o.name), dv)
		}
	}

	p(`
API
    GET  /healthz                     liveness probe, "ok"
    GET  /api/config                  client configuration (JSON)
    GET  /api/scores?difficulty=D     high scores; D = all (default) or a difficulty
                                      (all: every table merged, plus "tables")
    POST /api/scores                  submit a score (JSON, same origin only)

SIGNALS
    SIGHUP           reload the TLS certificate and key
    SIGTERM, SIGINT  graceful shutdown (shutdown-timeout)

FILES
    DATA_DIR/scores.json            high score tables (0600)
    /etc/petemulator/config.json   configuration used by the systemd unit

EXAMPLES
    petemulator -port 8080 -data-dir ./data
    petemulator -tls-cert fullchain.pem -tls-key privkey.pem -port 8443 -http-redirect-port 8080
    PETEMULATOR_LOG_LEVEL=debug petemulator -static-dir web/static -sandbox=false
    petemulator -config /etc/petemulator/config.json -check-config
`)
}
