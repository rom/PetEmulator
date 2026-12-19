#!/usr/bin/env bash
# Removes the PetEmulator service installed by scripts/install.sh.
#
# Usage: sudo scripts/uninstall.sh [--purge]
#   --purge   also delete /etc/petemulator (configuration, TLS files),
#             /var/lib/petemulator (high scores), the ACME webroot
#             /var/lib/petemulator-acme, the certbot deploy hook and the
#             system user and group "petemulator"
#
# Without --purge the configuration, the high scores and the user are kept,
# so a later install.sh picks up where you left off.
set -euo pipefail

name=petemulator
etc=/etc/$name
state=/var/lib/$name
dropin=/etc/systemd/system/$name.service.d
units=("$name.service" "$name-certs-reload.path" "$name-certs-reload.service")

usage() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; }
die() { echo "error: $*" >&2; exit 1; }

purge=0
for a in "$@"; do
  case "$a" in
    --purge) purge=1 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
done
[ "$(id -u)" -eq 0 ] || die "run as root (sudo)"

if command -v systemctl >/dev/null; then
  systemctl disable --now "$name.service" "$name-certs-reload.path" 2>/dev/null || true
  for u in "${units[@]}"; do rm -f "/etc/systemd/system/$u"; done
  rm -f "$dropin/ports.conf"
  rmdir "$dropin" 2>/dev/null || true
  systemctl daemon-reload
fi
rm -f "/usr/local/bin/$name"

if command -v semodule >/dev/null && semodule -l 2>/dev/null | grep -qx "$name"; then
  semodule -r "$name" || true
  echo "SELinux module removed"
fi
if [ -f "/etc/apparmor.d/usr.local.bin.$name" ]; then
  apparmor_parser -R "/etc/apparmor.d/usr.local.bin.$name" 2>/dev/null || true
  rm -f "/etc/apparmor.d/usr.local.bin.$name"
  echo "AppArmor profile removed"
fi

if [ "$purge" -eq 1 ]; then
  rm -rf "$etc" "$state" "/var/lib/$name-acme" "/var/lib/private/$name"
  rm -f "/etc/letsencrypt/renewal-hooks/deploy/$name.sh"
  if id "$name" >/dev/null 2>&1; then userdel "$name" || true; fi
  if getent group "$name" >/dev/null 2>&1; then groupdel "$name" 2>/dev/null || true; fi
  echo "Uninstalled and purged (configuration, scores, user)."
  echo "Let's Encrypt certificates in /etc/letsencrypt were left alone (certbot delete --cert-name ...)."
else
  echo "Uninstalled. Configuration ($etc), scores ($state) and the user $name were kept (use --purge to remove them)."
fi
