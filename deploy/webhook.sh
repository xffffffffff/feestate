#!/usr/bin/env bash
# Auto-release this site when its branch is pushed to Gitea. One webhook service per host,
# listening only on the host's Tailscale address; each site on the host adds itself once.
#
#   sudo ./deploy/webhook.sh --install --allow-from <Gitea host's Tailscale IP>
#                            [--port 9878] [--repo owner/name]
#        install or update the service and register this site (run again in each site)
#   sudo ./deploy/webhook.sh --remove        stop releasing this site from webhooks
#   sudo ./deploy/webhook.sh --status        service state, sites, last release output
#   sudo ./deploy/webhook.sh --show-secret   print the secret to paste into Gitea
#   sudo ./deploy/webhook.sh --uninstall     remove the service and its config
#
# The secret, config and service live in /etc/site-kit/ and /etc/systemd/system/.
# The service runs as the deploy user that owns this checkout and only ever runs
# <site>/deploy/update.sh, which fetches from the site's own git remote.

set -Eeuo pipefail
export LC_ALL=C

SITE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
LIB_DIR="$SITE_DIR/deploy"
ETC="${SITE_KIT_WEBHOOK_ETC:-/etc/site-kit}"
CONF="$ETC/webhook.conf"
SECRET="$ETC/webhook.secret"
PROGRAM_DIR=/usr/local/lib/site-kit
PROGRAM="$PROGRAM_DIR/webhook.py"
UNIT=/etc/systemd/system/site-kit-webhook.service
SERVICE=site-kit-webhook
PATH_SUFFIX=/hooks/gitea

die()  { printf '\033[31merror:\033[0m %s\n' "$2" >&2; exit "$1"; }
ok()   { printf '\033[32mok\033[0m %s\n' "$*"; }
note() { printf '   %s\n' "$*"; }
usage() { sed -n '2,15p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

ACTION=""; ALLOW=""; PORT=""; REPO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --install|--remove|--status|--show-secret|--uninstall) ACTION="${1#--}" ;;
    --allow-from) ALLOW="${2:-}"; shift ;;
    --port) PORT="${2:-}"; shift ;;
    --repo) REPO="${2:-}"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die 64 "unknown option: $1 (try --help)" ;;
  esac
  shift
done
[ -n "$ACTION" ] || { usage; exit 64; }
[ "$(id -u)" = 0 ] || die 64 "run with sudo: it writes $ETC and a systemd unit"
command -v systemctl >/dev/null || die 65 "systemd is required"

owner="$(stat -c %U "$SITE_DIR")"
group="$(id -gn "$owner")"
[ "$owner" != root ] || die 64 "$SITE_DIR is owned by root; it should belong to the deploy user"
as_owner() { sudo -H -u "$owner" -- "$@"; }

unit_user() { [ -f "$UNIT" ] && sed -n 's/^User=//p' "$UNIT" || true; }

write_conf() { # stdin -> $CONF, atomically, readable by the service user only
  local tmp
  tmp="$(mktemp "$CONF.XXXXXX")"
  cat >"$tmp"
  chown "root:$group" "$tmp"; chmod 0640 "$tmp"
  mv -f "$tmp" "$CONF"
}

restart_service() {
  systemctl daemon-reload
  systemctl enable --quiet "$SERVICE"
  systemctl restart "$SERVICE"
  sleep 2
  systemctl is-active --quiet "$SERVICE" ||
    { journalctl -u "$SERVICE" -n 20 --no-pager >&2 || true; die 1 "$SERVICE did not start"; }
}

listen_address() {
  local listen
  listen="$(awk '$1 == "listen" {print $2}' "$CONF")"
  [ "$listen" = tailscale ] && listen="$(tailscale ip -4 2>/dev/null | head -n1)"
  printf '%s' "$listen"
}

case "$ACTION" in
install)
  command -v python3 >/dev/null || die 65 "install python3 (3.7 or later)"
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 7))' || die 65 "python3 must be 3.7 or later"
  command -v tailscale >/dev/null || die 65 "tailscale is not installed"
  tailscale ip -4 >/dev/null 2>&1 || die 65 "tailscale is not up: run sudo tailscale up"
  [ -x "$LIB_DIR/update.sh" ] && [ -r "$LIB_DIR/webhook.py" ] || die 65 "$LIB_DIR is missing update.sh or webhook.py"
  [ -r "$SITE_DIR/.env" ] || die 65 "$SITE_DIR/.env is missing"
  current="$(unit_user)"
  [ -z "$current" ] || [ "$current" = "$owner" ] ||
    die 64 "the webhook already runs as $current; this checkout belongs to $owner. One deploy user per host."

  branch="$(awk -v get=SITE_BRANCH -f "$LIB_DIR/dotenv.awk" "$SITE_DIR/.env")"
  [ -n "$branch" ] || die 65 "SITE_BRANCH is not set in $SITE_DIR/.env"
  if [ -z "$REPO" ]; then
    url="$(as_owner git -C "$SITE_DIR" remote get-url origin 2>/dev/null)" || die 65 "this checkout has no origin remote"
    REPO="$(printf '%s\n' "$url" | sed -e 's#/*$##' -e 's#\.git$##' | awk -F'[/:]' '{print $(NF-1) "/" $NF}')"
  fi
  [[ "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || die 64 "cannot tell the repository from origin; pass --repo owner/name"
  if [ -n "$ALLOW" ]; then
    for a in $ALLOW; do
      [[ "$a" =~ ^100\.[0-9.]+$|^fd7a:115c:a1e0: ]] || die 64 "--allow-from $a is not a Tailscale address"
    done
  fi
  if [ -n "$PORT" ]; then
    [[ "$PORT" =~ ^[0-9]+$ ]] && [ "$PORT" -gt 0 ] && [ "$PORT" -lt 65536 ] || die 64 "invalid --port"
  fi

  install -d -m 0755 "$ETC" "$PROGRAM_DIR"
  install -m 0755 "$LIB_DIR/webhook.py" "$PROGRAM"
  if [ ! -s "$SECRET" ]; then
    (umask 077; openssl rand -hex 32 >"$SECRET")
    ok "generated a new secret in $SECRET"
  fi
  chown "root:$group" "$SECRET"; chmod 0640 "$SECRET"

  if [ ! -f "$CONF" ]; then
    [ -n "$ALLOW" ] || die 64 "first install needs --allow-from <the Gitea host's Tailscale IP>"
    write_conf <<EOF
# site-kit webhook. Edit with sudo, then: sudo systemctl restart $SERVICE
listen tailscale
port ${PORT:-9878}
allow_from $ALLOW
secret_file $SECRET
EOF
  fi
  {
    awk -v dir="$SITE_DIR" -v allow="$ALLOW" -v port="$PORT" '
      $1 == "site" && $4 == dir {next}
      $1 == "allow_from" && allow != "" {print "allow_from " allow; next}
      $1 == "port" && port != "" {print "port " port; next}
      {print}' "$CONF"
    printf 'site %s %s %s\n' "$REPO" "$branch" "$SITE_DIR"
  } | write_conf
  as_owner python3 "$PROGRAM" --check "$CONF" >/dev/null || die 1 "the config did not pass the check; see above"

  cat >"$UNIT" <<EOF
[Unit]
Description=site-kit webhook (Gitea push -> deploy/update.sh), Tailscale only
Wants=network-online.target tailscaled.service
After=network-online.target tailscaled.service

[Service]
User=$owner
Environment=SITE_KIT_WEBHOOK_CONFIG=$CONF
ExecStart=/usr/bin/env python3 $PROGRAM
Restart=always
RestartSec=10
NoNewPrivileges=yes
ProtectSystem=full
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
EOF
  restart_service
  addr="$(listen_address)"; port="$(awk '$1 == "port" {print $2}' "$CONF")"
  ok "$SERVICE is running as $owner"
  ok "this site follows $REPO branch $branch"
  echo
  note "In Gitea: $REPO -> Settings -> Webhooks -> Add webhook -> Gitea"
  note "  Target URL:    http://$addr:$port$PATH_SUFFIX"
  note "  HTTP method:   POST, content type application/json"
  note "  Secret:        sudo $LIB_DIR/webhook.sh --show-secret"
  note "  Trigger on:    Push events, branch filter: $branch"
  note "Then press Test Delivery; check with: sudo $LIB_DIR/webhook.sh --status"
  ;;

remove)
  [ -f "$CONF" ] || die 65 "no webhook config at $CONF"
  awk -v dir="$SITE_DIR" '!($1 == "site" && $4 == dir)' "$CONF" | write_conf
  if awk '$1 == "site" {found=1} END {exit !found}' "$CONF"; then
    restart_service
    ok "removed $SITE_DIR; other sites keep their webhook"
  else
    systemctl disable --now --quiet "$SERVICE" || true
    ok "removed $SITE_DIR; no sites left, so $SERVICE is stopped (config kept)"
  fi
  ;;

status)
  systemctl --no-pager status "$SERVICE" 2>&1 | sed -n '1,4p' || true
  if [ -f "$CONF" ]; then
    echo; note "listen $(listen_address):$(awk '$1 == "port" {print $2}' "$CONF")$PATH_SUFFIX"
    grep -E '^(allow_from|site) ' "$CONF" | sed 's/^/   /'
  fi
  echo; journalctl -u "$SERVICE" -n 15 --no-pager 2>/dev/null || true
  if [ -r "$SITE_DIR/.deploy/webhook-last.log" ]; then
    echo; note "last release output for this site ($SITE_DIR/.deploy/webhook-last.log):"
    tail -n 15 "$SITE_DIR/.deploy/webhook-last.log" | sed 's/^/   /'
  fi
  ;;

show-secret)
  [ -r "$SECRET" ] || die 65 "no secret yet; run --install first"
  cat "$SECRET"
  ;;

uninstall)
  systemctl disable --now --quiet "$SERVICE" 2>/dev/null || true
  rm -f "$UNIT" "$PROGRAM" "$CONF" "$SECRET"
  rmdir "$PROGRAM_DIR" "$ETC" 2>/dev/null || true
  systemctl daemon-reload
  ok "removed $SERVICE, its config and secret. Delete the webhooks in Gitea too."
  ;;
esac
