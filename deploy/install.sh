#!/usr/bin/env bash
# One-time install of feestate.com on a host that already runs other sites behind nginx.
#
#   sudo ./deploy/install.sh --check            read-only preflight; changes nothing
#   sudo ./deploy/install.sh                    full install (asks for the Cloudflare Origin certificate if missing)
#   sudo ./deploy/install.sh --cert-file origin.pem --key-file origin.key
#   sudo ./deploy/install.sh --refresh-nginx    re-render the nginx config after a template change
#
# Hard rule: existing sites are not touched. This script only ADDS one nginx config file
# (plus a symlink on Debian layouts) and one certificate directory, only RELOADS nginx,
# and never installs or restarts Docker, edits nginx.conf, changes the firewall or SELinux.
# Safe to run again. Exit codes: see deploy/README.md.

set -Eeuo pipefail
# shellcheck source=deploy/lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

MODE="install"
CERT_FILE=""
KEY_FILE=""

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --check) MODE="check" ;;
    --refresh-nginx) MODE="refresh" ;;
    --cert-file) CERT_FILE="${2:-}"; shift ;;
    --key-file) KEY_FILE="${2:-}"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "$E_PREREQ" "unknown option: $1 (try --help)" ;;
  esac
  shift
done
if { [ -n "$CERT_FILE" ] && [ -z "$KEY_FILE" ]; } || { [ -z "$CERT_FILE" ] && [ -n "$KEY_FILE" ]; }; then
  die "$E_PREREQ" "--cert-file and --key-file must be given together"
fi

TEMPLATE="$LIB_DIR/nginx/feestate.conf.template"
if [ "$FEESTATE_TEST_MODE" = "1" ] && [ -n "${FEESTATE_NGINX_TEMPLATE:-}" ]; then
  TEMPLATE="$FEESTATE_NGINX_TEMPLATE"
fi
CRT="$CERT_DIR/origin.pem"
KEY="$CERT_DIR/origin.key"
CLOUDFLARE_IPS="$LIB_DIR/nginx/cloudflare-ips.txt"
REAL_IP=""
AOP_CA=""

validate_aop_ca() {
  [ -n "$AOP_CA" ] || return 0
  have openssl || die "$E_PREREQ" "openssl is not installed"
  case "$AOP_CA" in
    /*) ;;
    *) die "$E_CERT" "FEESTATE_AOP_CA must be an absolute path" ;;
  esac
  # Keep the value a single nginx argument; reject config metacharacters.
  if ! printf '%s\n' "$AOP_CA" | LC_ALL=C grep -Eq '^/[A-Za-z0-9_./+~-]+$'; then
    die "$E_CERT" "FEESTATE_AOP_CA contains characters that cannot be rendered safely in nginx"
  fi
  [ -f "$AOP_CA" ] && [ -r "$AOP_CA" ] || die "$E_CERT" "FEESTATE_AOP_CA is not a readable file: $AOP_CA"
  openssl x509 -in "$AOP_CA" -noout >/dev/null 2>&1 || die "$E_CERT" "FEESTATE_AOP_CA is not a parseable certificate: $AOP_CA"
}

# ---------- cleanup: temp files, terminal echo ----------
TMP_FILES=""
TTY_SAVED=""
track_tmp() { TMP_FILES="$TMP_FILES $1"; }
cleanup() {
  local f
  if [ -n "$TTY_SAVED" ]; then stty "$TTY_SAVED" </dev/tty 2>/dev/null || true; TTY_SAVED=""; fi
  for f in $TMP_FILES; do rm -rf "$f" 2>/dev/null || true; done
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT TERM

# ---------- 1. preflight (read-only) ----------
FATAL=0
fatal() { local code="$1"; shift; err "$*"; [ "$FATAL" -ne 0 ] || FATAL="$code"; }

DUMP=""
LAYOUT="unknown"
CONF=""
LINK=""
DEPLOY_USER=""

preflight() {
  step "Preflight (read-only)"

  if [ "$FEESTATE_TEST_MODE" != "1" ] && [ "$(id -u)" -ne 0 ]; then
    die "$E_PREREQ" "run as root: sudo $0"
  fi

  local tool
  for tool in openssl git "$CURL_BIN"; do
    if have "$tool"; then ok "$tool found"; else fatal "$E_PREREQ" "$tool is not installed"; fi
  done

  # nginx: must already be there and already be healthy
  if ! have "$NGINX_BIN"; then
    fatal "$E_PREREQ" "nginx not found. This setup expects the existing sites to be served by host nginx; it will not install one."
  elif ! nginx_test; then
    fatal "$E_PREREQ" "nginx -t fails BEFORE any change. Fix the existing configuration first; nothing was touched."
    nginx_test_verbose
  else
    ok "nginx -t passes (baseline)"
    DUMP="$(nginx_dump)"
    LAYOUT="$(nginx_layout "$DUMP")"
    case "$LAYOUT" in
      debian) ok "nginx layout: sites-available + sites-enabled" ;;
      confd)  ok "nginx layout: conf.d" ;;
      *)      fatal "$E_PREREQ" "could not find an include of sites-enabled/ or conf.d/ under $NGINX_ROOT" ;;
    esac
    CONF="$(conf_path "$LAYOUT")"
    LINK="$(conf_link "$LAYOUT")"

    local conflicts
    conflicts="$(nginx_conflicts "$DUMP")"
    if [ -n "$conflicts" ]; then
      fatal "$E_CONFLICT" "server_name $DOMAIN is already used by another config; not overriding it:"
      printf '%s\n' "$conflicts" | sed 's/^/        /' >&2
    else
      ok "no other config claims $DOMAIN"
    fi

    if has_ipv6_443 "$DUMP"; then
      ok "existing sites listen on [::]:443 — IPv6 listeners will be added"
    else
      note "no existing listen [::]:443 — IPv6 listeners will not be added"
    fi

    local inherited
    inherited="$(nginx_inherited_directives "$DUMP")"
    if [ -n "$inherited" ]; then
      warn "http-level directives that our server blocks will inherit — check these are fine for $DOMAIN:"
      printf '%s\n' "$inherited" | sed 's/^/        /' >&2
    fi
  fi

  # Docker: must already be installed and running. Installing it rewrites iptables chains.
  local rc=0
  docker_ok || rc=$?
  case "$rc" in
    0) ok "docker, compose v2 and the daemon are available" ;;
    1) fatal "$E_PREREQ" "docker is not installed. Not installing it for you: it changes iptables and can affect the sites already on this host. Install Docker Engine + the compose plugin, then re-run." ;;
    2) fatal "$E_PREREQ" "'docker compose' (v2 plugin) is missing. Install docker-compose-plugin, then re-run." ;;
    3) fatal "$E_PREREQ" "the docker daemon is not reachable. Start it yourself (this script does not restart Docker)." ;;
  esac

  if git -C "$REPO_DIR" rev-parse --git-dir >/dev/null 2>&1; then
    ok "repository: $REPO_DIR"
  else
    fatal "$E_PREREQ" "$REPO_DIR is not a git checkout. Clone the repository there first."
  fi

  # Deploy user: owns the checkout, runs git and docker. Never root.
  DEPLOY_USER="${FEESTATE_DEPLOY_USER:-$(file_owner "$REPO_DIR")}"
  if [ "$FEESTATE_TEST_MODE" = "1" ]; then
    ok "deploy user: $DEPLOY_USER (test mode)"
  elif [ "$DEPLOY_USER" = "root" ]; then
    fatal "$E_PREREQ" "$REPO_DIR is owned by root. Give it to a deploy user: chown -R <user>: $REPO_DIR (or set FEESTATE_DEPLOY_USER)."
  elif ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    fatal "$E_PREREQ" "deploy user \"$DEPLOY_USER\" does not exist"
  elif ! id -nG "$DEPLOY_USER" | tr ' ' '\n' | grep -Fxq docker; then
    fatal "$E_PREREQ" "deploy user \"$DEPLOY_USER\" is not in the docker group. Run: usermod -aG docker $DEPLOY_USER  (docker group access is root-equivalent; grant it to this user only)"
  else
    ok "deploy user: $DEPLOY_USER (in docker group)"
  fi

  # Port: loopback only, and it has to be free unless our own container holds it.
  local listeners ours=""
  listeners="$(port_listeners "$FEESTATE_PORT")"
  if [ -n "$listeners" ]; then
    ours="$("$DOCKER_BIN" ps --filter "name=^${CONTAINER}\$" --format '{{.Names}}' 2>/dev/null || true)"
    if [ "$ours" = "$CONTAINER" ]; then
      ok "port $FEESTATE_PORT is held by our own container"
    else
      fatal "$E_CONFLICT" "port $FEESTATE_PORT is already in use by something else. Set FEESTATE_PORT in $REPO_DIR/.env to a free port."
      printf '%s\n' "$listeners" | sed 's/^/        /' >&2
    fi
  else
    ok "port $FEESTATE_PORT is free"
  fi

  listeners="$(port_listeners "$FEESTATE_API_PORT")"
  if [ -n "$listeners" ]; then
    ours="$("$DOCKER_BIN" ps --filter "name=^${API_CONTAINER}\$" --format '{{.Names}}' 2>/dev/null || true)"
    if [ "$ours" = "$API_CONTAINER" ]; then
      ok "port $FEESTATE_API_PORT is held by our own API container"
    else
      fatal "$E_CONFLICT" "port $FEESTATE_API_PORT is already in use by something else. Set FEESTATE_API_PORT in $REPO_DIR/.env to a free port."
      printf '%s\n' "$listeners" | sed 's/^/        /' >&2
    fi
  else
    ok "port $FEESTATE_API_PORT is free"
  fi

  local missing="" secret
  for secret in STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET LICENSE_SIGNING_SECRET; do
    [ -n "$(env_get "$secret" '')" ] || missing="$missing $secret"
  done
  [ -z "$missing" ] || warn "missing payments settings:$missing — payments will be off or incomplete until configured; an API with STRIPE_SECRET_KEY also requires LICENSE_SIGNING_SECRET"
  if [ -n "$(env_get STRIPE_SECRET_KEY '')" ] && [ -z "$(env_get RESEND_API_KEY '')" ]; then
    warn "RESEND_API_KEY is missing: buyers will not be able to restore purchases on another device."
  fi
  if { [ -n "$(env_get STRIPE_SECRET_KEY '')" ] || [ -n "$(env_get RESEND_API_KEY '')" ]; } && [ "$REAL_IP" != "1" ]; then
    warn "STRIPE_SECRET_KEY or RESEND_API_KEY is set while FEESTATE_REAL_IP is not 1: buyers behind the same Cloudflare edge share API rate limits. Set FEESTATE_REAL_IP=1 in .env and run sudo ./deploy/install.sh --refresh-nginx."
  fi
  if [ -f "$REPO_DIR/.env" ] && grep -Eq '^[[:space:]]*(STRIPE_SECRET_KEY|RESEND_API_KEY)[[:space:]]*=' "$REPO_DIR/.env"; then
    local mode
    mode="$(stat -c '%a' "$REPO_DIR/.env" 2>/dev/null || stat -f '%Lp' "$REPO_DIR/.env")"
    if [ $((8#$mode & 044)) -ne 0 ]; then
      fatal "$E_PREREQ" "$REPO_DIR/.env contains payment secrets and is group/world readable. Run: chmod 600 $REPO_DIR/.env"
    fi
  fi

  if [ "$MODE" != "refresh" ]; then
    check_resources || fatal "$E_PREREQ" "not enough memory or disk to build on this host"
  fi

  # SELinux: print the command, never run it.
  if have getenforce && [ "$(getenforce 2>/dev/null)" = "Enforcing" ]; then
    if have getsebool && getsebool httpd_can_network_connect 2>/dev/null | grep -q ' on$'; then
      ok "SELinux: httpd_can_network_connect is on"
    else
      warn "SELinux is enforcing and nginx may not be allowed to connect to 127.0.0.1:$FEESTATE_PORT."
      note "if the site answers 502, run this yourself:  setsebool -P httpd_can_network_connect 1"
    fi
  fi

  if [ "$FATAL" -ne 0 ]; then
    info ""
    err "Preflight failed (exit $FATAL). Nothing was changed."
    exit "$FATAL"
  fi
  ok "preflight passed"
}

# ---------- snapshot of everything that is not ours (acceptance test T8) ----------
snapshot() {
  local out="$1" dump f name code fp
  dump="$(nginx_dump)"
  {
    printf 'confighash %s\n' "$(printf '%s\n' "$dump" | awk -v own="$CONF_NAME" '/^# configuration file /{mine=(index($0,own)>0)} !mine' | sha256_stdin)"
    printf '%s\n' "$dump" | awk '/^# configuration file /{f=$4; sub(/:$/,"",f); print f}' | grep -v "$CONF_NAME" | sort -u |
      while IFS= read -r f; do
        [ -e "$f" ] && printf 'mtime %s %s\n' "$f" "$(file_mtime "$f")"
      done
    if [ "$FEESTATE_TEST_MODE" != "1" ]; then
      for f in /run/nginx.pid /var/run/nginx.pid; do
        if [ -r "$f" ]; then printf 'masterpid %s\n' "$(cat "$f")"; break; fi
      done
      # Every other concrete server_name: status code and served certificate, asked locally.
      printf '%s\n' "$dump" | awk -v own="$CONF_NAME" '
        /^# configuration file /{mine=(index($0,own)>0); next}
        !mine && /^[[:space:]]*server_name[[:space:]]/ { gsub(/;/," "); for (i=2;i<=NF;i++) print $i }' |
        grep -Ev '^(_|localhost|~.*|\*.*|\..*|.*\*)$' | sort -u |
        while IFS= read -r name; do
          [ -n "$name" ] || continue
          code="$("$CURL_BIN" -sk -m 8 -o /dev/null -w '%{http_code}' --resolve "$name:443:127.0.0.1" "https://$name/" 2>/dev/null || true)"
          fp="$(echo | openssl s_client -connect 127.0.0.1:443 -servername "$name" 2>/dev/null | openssl x509 -noout -fingerprint -sha256 2>/dev/null | sed 's/^.*=//' || true)"
          printf 'site %s %s %s\n' "$name" "${code:-none}" "${fp:-none}"
        done
    fi
  } >"$out"
}

# ---------- 2. certificate ----------
PASTE_FD_OPEN=0
open_paste_source() {
  [ "$PASTE_FD_OPEN" = "1" ] && return 0
  if [ -n "$FEESTATE_PASTE_SRC" ]; then
    [ "$FEESTATE_TEST_MODE" = "1" ] || die "$E_PREREQ" "FEESTATE_PASTE_SRC is a test hook; use --cert-file/--key-file instead"
    exec 3<"$FEESTATE_PASTE_SRC"
  elif [ -t 0 ] && [ -r /dev/tty ]; then
    exec 3</dev/tty
  else
    err "No certificate is installed and there is no terminal to paste one into."
    note "Do one of these, then run install.sh again:"
    note "  1. put the files in place yourself: $CRT (0644) and $KEY (0600, root)"
    note "  2. pass them: install.sh --cert-file /path/origin.pem --key-file /path/origin.key"
    note "  3. run install.sh from an interactive terminal and paste when asked"
    exit "$E_CERT"
  fi
  PASTE_FD_OPEN=1
}
paste_interactive() { [ -z "$FEESTATE_PASTE_SRC" ]; }

# read_cert_block OUT -> 0 on a complete CERTIFICATE block, 1 otherwise
read_cert_block() {
  local out="$1" line in_block=0 junk=0
  : >"$out"
  while IFS= read -r line <&3 || [ -n "$line" ]; do
    line="${line%$'\r'}"
    if [ "$in_block" = "0" ]; then
      case "$line" in
        "-----BEGIN CERTIFICATE-----") in_block=1; printf '%s\n' "$line" >>"$out" ;;
        *"PRIVATE KEY-----")
          # The key was pasted first. Drain it so the next prompt starts clean, then fail.
          while IFS= read -r line <&3; do case "$line" in "-----END"*) break ;; esac; done
          return 1 ;;
        *)
          [ -z "${line// /}" ] || junk=$((junk + 1))
          [ "$junk" -lt 200 ] || return 1 ;;
      esac
    else
      printf '%s\n' "$line" >>"$out"
      [ "$line" = "-----END CERTIFICATE-----" ] && return 0
    fi
    line=""
  done
  return 1
}

# read_key_block OUT CHAIN -> 0 on a complete PRIVATE KEY block. Extra CERTIFICATE blocks
# pasted before the key (an intermediate chain) are appended to CHAIN.
read_key_block() {
  local out="$1" chain="$2" line state="scan" junk=0
  : >"$out"
  while IFS= read -r line <&3 || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$state" in
      scan)
        if [[ "$line" =~ ^-----BEGIN\ ((RSA|EC|ENCRYPTED)\ )?PRIVATE\ KEY-----$ ]]; then
          state="key"; printf '%s\n' "$line" >>"$out"
        elif [ "$line" = "-----BEGIN CERTIFICATE-----" ]; then
          state="chain"; printf '%s\n' "$line" >>"$chain"
        else
          [ -z "${line// /}" ] || junk=$((junk + 1))
          [ "$junk" -lt 200 ] || return 1
        fi ;;
      chain)
        printf '%s\n' "$line" >>"$chain"
        [ "$line" = "-----END CERTIFICATE-----" ] && state="scan" ;;
      key)
        printf '%s\n' "$line" >>"$out"
        if [[ "$line" =~ ^-----END\ ((RSA|EC|ENCRYPTED)\ )?PRIVATE\ KEY-----$ ]]; then return 0; fi ;;
    esac
    line=""
  done
  return 1
}

install_cert_pair() {
  # install_cert_pair TMP_CRT TMP_KEY — both already validated, both inside CERT_DIR
  local tmpc="$1" tmpk="$2" ts
  ts="$(date +%Y%m%d%H%M%S)"
  if [ -e "$CRT" ]; then mv -f "$CRT" "$CRT.bak.$ts"; fi
  if [ -e "$KEY" ]; then mv -f "$KEY" "$KEY.bak.$ts"; chmod 600 "$KEY.bak.$ts"; fi
  chmod 644 "$tmpc"
  chmod 600 "$tmpk"
  if [ "$FEESTATE_TEST_MODE" != "1" ]; then chown root:root "$tmpc" "$tmpk"; fi
  mv -f "$tmpc" "$CRT"
  mv -f "$tmpk" "$KEY"
  ok "certificate installed: sha256 $(cert_fingerprint "$CRT"), expires $(cert_enddate "$CRT")"
}

make_cert_dir() {
  mkdir -p "$CERT_DIR"
  chmod 755 "$CERT_DIR"
  if [ "$FEESTATE_TEST_MODE" != "1" ]; then chown root:root "$CERT_DIR"; fi
}

paste_certificate() {
  open_paste_source
  make_cert_dir
  if paste_interactive; then
    info ""
    info "  A Cloudflare Origin certificate is needed for $DOMAIN."
    info "  Cloudflare dashboard -> SSL/TLS -> Origin Server -> Create Certificate"
    info "  Hostnames: $DOMAIN and *.$DOMAIN"
    info "  The private key is shown once. It is not echoed here and is never logged."
  fi

  local attempt tmpc tmpk old_umask
  old_umask="$(umask)"
  for attempt in 1 2 3; do
    umask 077
    tmpc="$(mktemp "$CERT_DIR/.origin.pem.XXXXXX")"; track_tmp "$tmpc"
    tmpk="$(mktemp "$CERT_DIR/.origin.key.XXXXXX")"; track_tmp "$tmpk"
    umask "$old_umask"

    paste_interactive && info "" && info "  [1/2] Paste the ORIGIN CERTIFICATE (ends itself at -----END CERTIFICATE-----):"
    if ! read_cert_block "$tmpc"; then
      err "attempt $attempt/3: that was not a PEM certificate"
      rm -f "$tmpc" "$tmpk"; continue
    fi

    if paste_interactive; then
      info "  [2/2] Paste the PRIVATE KEY (input hidden; ends itself at -----END PRIVATE KEY-----):"
      TTY_SAVED="$(stty -g </dev/tty 2>/dev/null || true)"
      stty -echo </dev/tty 2>/dev/null || true
    fi
    local key_rc=0
    read_key_block "$tmpk" "$tmpc" || key_rc=$?
    if [ -n "$TTY_SAVED" ]; then stty "$TTY_SAVED" </dev/tty 2>/dev/null || true; TTY_SAVED=""; info ""; fi
    if [ "$key_rc" -ne 0 ]; then
      err "attempt $attempt/3: that was not a PEM private key"
      rm -f "$tmpc" "$tmpk"; continue
    fi

    if cert_check "$tmpc" "$tmpk"; then
      print_cert_warnings
      install_cert_pair "$tmpc" "$tmpk"
      return 0
    fi
    err "attempt $attempt/3: $CERT_ERROR"
    rm -f "$tmpc" "$tmpk"
  done
  die "$E_CERT" "no usable certificate after 3 attempts. Nothing was written to $CERT_DIR."
}

install_cert_from_files() {
  [ -r "$CERT_FILE" ] || die "$E_CERT" "cannot read --cert-file $CERT_FILE"
  [ -r "$KEY_FILE" ] || die "$E_CERT" "cannot read --key-file $KEY_FILE"
  make_cert_dir
  local tmpc tmpk old_umask
  old_umask="$(umask)"; umask 077
  tmpc="$(mktemp "$CERT_DIR/.origin.pem.XXXXXX")"; track_tmp "$tmpc"
  tmpk="$(mktemp "$CERT_DIR/.origin.key.XXXXXX")"; track_tmp "$tmpk"
  umask "$old_umask"
  tr -d '\r' <"$CERT_FILE" >"$tmpc"
  tr -d '\r' <"$KEY_FILE" >"$tmpk"
  if ! cert_check "$tmpc" "$tmpk"; then
    rm -f "$tmpc" "$tmpk"
    die "$E_CERT" "the supplied certificate was rejected: $CERT_ERROR"
  fi
  print_cert_warnings
  install_cert_pair "$tmpc" "$tmpk"
}

ensure_certificate() {
  step "Certificate"
  if [ -n "$CERT_FILE" ]; then install_cert_from_files; return 0; fi

  if [ -f "$CRT" ] && [ -f "$KEY" ]; then
    if cert_check "$CRT" "$KEY"; then
      ok "existing certificate is usable"
      cert_summary "$CRT"
      print_cert_warnings
      if [ -t 0 ] && [ -z "$FEESTATE_PASTE_SRC" ]; then
        local answer=""
        read -r -p "  Keep this certificate? [Y/n] " answer || answer=""
        case "$answer" in n|N|no|NO) paste_certificate ;; esac
      fi
      return 0
    fi
    warn "the certificate in $CERT_DIR cannot be used: $CERT_ERROR"
  else
    note "no certificate in $CERT_DIR yet"
  fi
  paste_certificate
}

# ---------- 3. nginx config ----------
render_conf() {
  local out="$1" l80="" l443=""
  if has_ipv6_443 "$DUMP"; then l80="listen [::]:80;"; l443="listen [::]:443 ssl;"; fi
  sed -e "s|__LISTEN6_80__|$l80|g" \
      -e "s|__LISTEN6_443__|$l443|g" \
      -e "s|__CERT__|$CRT|g" \
      -e "s|__KEY__|$KEY|g" \
      -e "s|__PORT__|$FEESTATE_PORT|g" \
      -e "s|__API_PORT__|$FEESTATE_API_PORT|g" \
      "$TEMPLATE" | awk -v real_ip="$REAL_IP" -v ranges="$CLOUDFLARE_IPS" -v aop="$AOP_CA" '
        /__REAL_IP__/ {
          sub(/__REAL_IP__/, "")
          print
          if (real_ip == "1") {
            while ((getline cidr < ranges) > 0) {
              if (cidr !~ /^[[:space:]]*(#|$)/) print "    set_real_ip_from " cidr ";"
            }
            close(ranges)
            print "    real_ip_header CF-Connecting-IP;"
          }
          next
        }
        /__AOP__/ {
          sub(/__AOP__/, "")
          print
          if (aop != "") {
            print "    ssl_client_certificate " aop ";"
            print "    ssl_verify_client on;"
          }
          next
        }
        { print }
      ' >"$out"
}

install_nginx_conf() {
  step "nginx config"
  [ -f "$CRT" ] && [ -f "$KEY" ] || die "$E_CERT" "no certificate in $CERT_DIR; run install.sh without --refresh-nginx first"

  local tmp backup="" created_link=0
  tmp="$(mktemp "$(dirname "$CONF")/.feestate.XXXXXX")"; track_tmp "$tmp"
  render_conf "$tmp"

  if [ -f "$CONF" ] && cmp -s "$tmp" "$CONF" && { [ -z "$LINK" ] || [ -e "$LINK" ]; }; then
    rm -f "$tmp"
    ok "$CONF is already up to date — nginx not reloaded"
    record_template
    return 0
  fi

  if [ -f "$CONF" ]; then
    backup="$(mktemp "$(dirname "$CONF")/.feestate.bak.XXXXXX")"; track_tmp "$backup"
    cp -p "$CONF" "$backup"
  fi
  chmod 644 "$tmp"
  mv -f "$tmp" "$CONF"
  if [ -n "$LINK" ] && [ ! -e "$LINK" ]; then ln -s "$CONF" "$LINK"; created_link=1; fi

  if nginx_test; then
    if nginx_reload; then
      ok "wrote $CONF and reloaded nginx (reload, not restart)"
    else
      die "$E_NGINX" "nginx -t passed but the reload command failed; check: systemctl status nginx"
    fi
    record_template
    return 0
  fi

  err "nginx -t fails with our config. Taking it back out."
  nginx_test_verbose
  if [ -n "$backup" ]; then mv -f "$backup" "$CONF"; else rm -f "$CONF"; fi
  if [ "$created_link" = "1" ]; then rm -f "$LINK"; fi
  if nginx_test; then
    err "our config was removed and nginx -t passes again. nginx was not reloaded; other sites are unaffected."
  else
    err "nginx -t STILL fails after removing our config. We changed nothing else — check the nginx configuration by hand."
  fi
  exit "$E_NGINX"
}

record_template() {
  # update.sh compares this to warn when the template changed since the last render.
  mkdir -p "$REPO_DIR/.deploy"
  sha256_of "$TEMPLATE" >"$REPO_DIR/.deploy/nginx-template.sha256"
  if [ "$FEESTATE_TEST_MODE" != "1" ]; then chown -R "$DEPLOY_USER": "$REPO_DIR/.deploy" 2>/dev/null || true; fi
}

# ---------- 4. first release ----------
first_release() {
  step "First release (as $DEPLOY_USER)"
  if [ "$FEESTATE_TEST_MODE" = "1" ] || [ "$(id -un)" = "$DEPLOY_USER" ]; then
    "$LIB_DIR/update.sh"
  elif have sudo; then
    sudo -u "$DEPLOY_USER" -H "$LIB_DIR/update.sh"
  elif have runuser; then
    runuser -u "$DEPLOY_USER" -- "$LIB_DIR/update.sh"
  else
    die "$E_PREREQ" "need sudo or runuser to run update.sh as $DEPLOY_USER"
  fi
}

# ---------- 5. end-to-end check through host nginx ----------
verify_end_to_end() {
  step "End-to-end check through nginx"
  if [ "$FEESTATE_TEST_MODE" = "1" ]; then note "skipped in test mode"; return 0; fi
  local code served want
  code="$("$CURL_BIN" -sk -m 10 -o /dev/null -w '%{http_code}' --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/il/" || true)"
  if [ "$code" = "200" ]; then
    ok "https://$DOMAIN/il/ -> 200 (asked locally)"
  else
    err "https://$DOMAIN/il/ answered ${code:-nothing} locally (expected 200)"
    note "502 with SELinux enforcing usually means: setsebool -P httpd_can_network_connect 1"
    note "logs: /var/log/nginx/feestate.error.log   and   docker logs $CONTAINER"
    exit "$E_FAIL"
  fi
  served="$(echo | openssl s_client -connect 127.0.0.1:443 -servername "$DOMAIN" 2>/dev/null | openssl x509 -noout -fingerprint -sha256 2>/dev/null | sed 's/^.*=//' || true)"
  want="$(cert_fingerprint "$CRT")"
  if [ -n "$served" ] && [ "$served" = "$want" ]; then
    ok "nginx serves the installed certificate for $DOMAIN"
  else
    warn "nginx is not serving the installed certificate for $DOMAIN (served: ${served:-none})"
  fi
}

compare_snapshots() {
  step "Other sites: before vs after"
  if diff "$1" "$2" >/dev/null 2>&1; then
    ok "identical: config of other sites, their file timestamps, nginx master PID, status codes and certificates"
    return 0
  fi
  err "SOMETHING OUTSIDE OUR FILES LOOKS DIFFERENT. Review this before going further:"
  diff "$1" "$2" | sed 's/^/        /' >&2 || true
  note "a changed status code on a dynamic site can be unrelated; a changed config hash, mtime or master PID is not"
}

# ---------- main ----------
test_banner
load_settings
REAL_IP="$(env_get FEESTATE_REAL_IP 0)"
AOP_CA="$(env_get FEESTATE_AOP_CA '')"
validate_aop_ca
if [ "$REAL_IP" = "1" ] && [ ! -r "$CLOUDFLARE_IPS" ]; then
  die "$E_PREREQ" "Cloudflare IP ranges are missing: $CLOUDFLARE_IPS"
fi
preflight

if [ "$MODE" = "check" ]; then
  info ""
  ok "--check only: nothing was changed. Run without --check to install."
  exit 0
fi

SNAP_DIR="$(mktemp -d)"; track_tmp "$SNAP_DIR"
snapshot "$SNAP_DIR/before"

if [ "$MODE" = "refresh" ]; then
  install_nginx_conf
  snapshot "$SNAP_DIR/after"
  compare_snapshots "$SNAP_DIR/before" "$SNAP_DIR/after"
  exit 0
fi

ensure_certificate
install_nginx_conf
first_release
verify_end_to_end
snapshot "$SNAP_DIR/after"
compare_snapshots "$SNAP_DIR/before" "$SNAP_DIR/after"

step "Installed"
info "  Next (Cloudflare, by hand — deploy/README.md):"
info "    1. DNS: A record $DOMAIN -> this server (proxied); CNAME www -> $DOMAIN (proxied)"
info "    2. SSL/TLS mode: Full (strict) — only now that the origin certificate is in place"
info "    3. curl -I https://$DOMAIN/il/   should answer 200 with a cf-ray header"
info "  Releases from now on:  $LIB_DIR/update.sh   (as $DEPLOY_USER, not root)"
