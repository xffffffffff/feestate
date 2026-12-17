#!/usr/bin/env bash
# Remove what install.sh added — and nothing else.
#
#   sudo ./deploy/uninstall.sh                 nginx config, container, our images
#   sudo ./deploy/uninstall.sh --purge-cert    ... and the certificate directory
#   sudo ./deploy/uninstall.sh --purge         ... and the checkout itself (asks first)
#   sudo ./deploy/uninstall.sh --purge-data  ... also delete the SQLite volume (separate confirmation)
#   add --yes to skip the ordinary uninstall confirmation
#
# By default the certificate and the checkout are kept.

set -Eeuo pipefail
# shellcheck source=deploy/lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

PURGE_CERT=0
PURGE=0
PURGE_DATA=0
YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --purge-cert) PURGE_CERT=1 ;;
    --purge) PURGE=1 ;;
    --purge-data) PURGE_DATA=1 ;;
    --yes|-y) YES=1 ;;
    -h|--help) sed -n '2,9p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "$E_PREREQ" "unknown option: $1" ;;
  esac
  shift
done

load_settings
test_banner
if [ "$SITE_TEST_MODE" != "1" ] && [ "$(id -u)" -ne 0 ]; then
  die "$E_PREREQ" "run as root: sudo $0"
fi

if [ "$PURGE_DATA" = "1" ]; then
  if [ "$SITE_TEST_MODE" = "1" ]; then
    note "test mode: --purge-data confirmation simulated"
  elif [ -t 0 ]; then
    read -r -p "Delete the $VOLUME SQLite volume permanently? Type DELETE DATA: " answer || answer=""
    [ "$answer" = "DELETE DATA" ] || die "$E_PREREQ" "data purge cancelled"
  else
    die "$E_PREREQ" "--purge-data needs a terminal and separate DELETE DATA confirmation"
  fi
fi
check_nginx_paths
if have "$DOCKER_BIN" && "$DOCKER_BIN" info >/dev/null 2>&1; then check_docker_ownership; fi
if { [ "$PURGE_CERT" = 1 ] || [ "$PURGE" = 1 ]; } && [ -d "$CERT_DIR" ]; then
  dump="$(nginx_dump)" || die "$E_PREREQ" "cannot verify certificate ownership with nginx -T"
  [ -z "$(nginx_conflicts "$dump")" ] || die "$E_CONFLICT" "another nginx site claims $DOMAIN"
  check_cert_directory "$dump"
fi

if [ "$YES" = "0" ]; then
  if [ -t 0 ]; then
    read -r -p "Remove $DOMAIN from this host (other sites are not touched)? [y/N] " answer || answer=""
    case "$answer" in y|Y|yes|YES) ;; *) info "Cancelled."; exit 0 ;; esac
  else
    die "$E_PREREQ" "not a terminal: pass --yes to confirm"
  fi
fi

# ---------- nginx: remove our file, test, reload ----------
step "nginx"
removed=0
for f in "$NGINX_ROOT/sites-enabled/$CONF_NAME" "$NGINX_ROOT/sites-available/$CONF_NAME" "$NGINX_ROOT/conf.d/$CONF_NAME"; do
  if [ -e "$f" ] || [ -L "$f" ]; then rm -f "$f"; ok "removed $f"; removed=1; fi
done
if [ "$removed" = "1" ]; then
  if have "$NGINX_BIN" && nginx_test; then
    nginx_reload && ok "nginx reloaded"
  else
    warn "nginx -t does not pass after removing our config. We removed only our own file; check nginx by hand. Not reloading."
  fi
else
  note "no $SITE_SLUG nginx config found"
fi

# ---------- container and our images ----------
step "docker"
if have "$DOCKER_BIN" && "$DOCKER_BIN" info >/dev/null 2>&1; then
  compose down >/dev/null 2>&1 && ok "both containers stopped and removed" || note "no containers to remove"
  for image in "$IMAGE" "$API_IMAGE"; do
    "$DOCKER_BIN" images "$image" --filter "label=$LABEL" --format '{{.Tag}}' 2>/dev/null |
      while IFS= read -r t; do
        case "$t" in ''|'<none>') continue ;; esac
        "$DOCKER_BIN" rmi "$image:$t" >/dev/null 2>&1 && note "removed image $image:$t"
      done || true
  done
  if [ "$PURGE_DATA" = "1" ]; then
    "$DOCKER_BIN" volume rm "$VOLUME" >/dev/null 2>&1 && ok "removed $VOLUME volume" || warn "could not remove $VOLUME volume"
  else
    note "kept $VOLUME volume (remove with --purge-data)"
  fi
else
  warn "docker is not available; container and images were left as they are"
fi

# ---------- optional: certificate, checkout ----------
if [ "$PURGE_CERT" = "1" ] || [ "$PURGE" = "1" ]; then
  step "certificate"
  case "$CERT_DIR" in
    */"$DOMAIN") rm -rf "$CERT_DIR"; ok "removed $CERT_DIR" ;;
    *) warn "refusing to remove unexpected certificate path: $CERT_DIR" ;;
  esac
else
  note "kept the certificate in $CERT_DIR (remove with --purge-cert)"
fi

if [ "$PURGE" = "1" ]; then
  step "checkout"
  if [ -f "$REPO_DIR/docker-compose.yml" ] && [ -d "$REPO_DIR/.git" ] && [ "$(git -C "$REPO_DIR" rev-parse --show-toplevel 2>/dev/null)" = "$REPO_DIR" ] && grep -Fxq 'name: ${SITE_SLUG:?set SITE_SLUG}' "$REPO_DIR/docker-compose.yml" && [ "$REPO_DIR" != "/" ] && [ "$REPO_DIR" != "$HOME" ]; then
    cd /
    rm -rf "$REPO_DIR"
    ok "removed $REPO_DIR"
  else
    warn "refusing to remove $REPO_DIR: it does not look like the $SITE_SLUG checkout"
  fi
else
  note "kept the checkout in $REPO_DIR (remove with --purge)"
fi

step "Uninstalled"
info "  Cloudflare DNS records and the Origin certificate in the Cloudflare dashboard are yours to remove."
