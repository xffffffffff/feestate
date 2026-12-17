#!/usr/bin/env bash
# One-time install of this site on a host that already runs other sites behind nginx.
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
CERT_CHANGED=0
CERT_FILE=""
KEY_FILE=""

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --check) [ "$MODE" != refresh ] || die "$E_PREREQ" "choose --check or --refresh-nginx"; MODE="check" ;;
    --refresh-nginx) [ "$MODE" != check ] || die "$E_PREREQ" "choose --check or --refresh-nginx"; MODE="refresh" ;;
    --cert-file) CERT_FILE="${2:-}"; [ -n "$CERT_FILE" ] || die "$E_PREREQ" "--cert-file needs a path"; shift ;;
    --key-file) KEY_FILE="${2:-}"; [ -n "$KEY_FILE" ] || die "$E_PREREQ" "--key-file needs a path"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "$E_PREREQ" "unknown option: $1 (try --help)" ;;
  esac
  shift
done
if { [ -n "$CERT_FILE" ] && [ -z "$KEY_FILE" ]; } || { [ -z "$CERT_FILE" ] && [ -n "$KEY_FILE" ]; }; then
  die "$E_PREREQ" "--cert-file and --key-file must be given together"
fi

TEMPLATE="$LIB_DIR/nginx/site.conf.template"
if [ "$SITE_TEST_MODE" = "1" ] && [ -n "${SITE_NGINX_TEMPLATE:-}" ]; then
  TEMPLATE="$SITE_NGINX_TEMPLATE"
fi
load_settings
[ -z "$HUB_LAN_ADDRESS" ] ||
  die "$E_PREREQ" "LAN mode needs no host nginx or certificate. Run ./deploy/update.sh instead."
CRT="$CERT_DIR/origin.pem"
KEY="$CERT_DIR/origin.key"
CLOUDFLARE_IPS="$LIB_DIR/nginx/cloudflare-ips.txt"
REAL_IP=""
AOP_CA=""

validate_aop_ca() {
  [ -n "$AOP_CA" ] || return 0
  have openssl || die "$E_PREREQ" "openssl is not installed"
  [ -f "$AOP_CA" ] && [ -r "$AOP_CA" ] || die "$E_CERT" "SITE_AOP_CA is not a readable file: $AOP_CA"
  openssl x509 -in "$AOP_CA" -noout >/dev/null 2>&1 || die "$E_CERT" "SITE_AOP_CA is not a parseable certificate: $AOP_CA"
}

# ---------- cleanup: temp files, terminal echo ----------
TMP_FILES=()
TTY_SAVED=""
track_tmp() { TMP_FILES+=("$1"); }
cleanup() {
  local f
  if [ -n "$TTY_SAVED" ]; then stty "$TTY_SAVED" </dev/tty 2>/dev/null || true; TTY_SAVED=""; fi
  for f in "${TMP_FILES[@]+"${TMP_FILES[@]}"}"; do rm -rf "$f" 2>/dev/null || true; done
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

nginx_config_paths() {
  local build
  build="$("$NGINX_BIN" -V 2>&1 || true)"
  NGINX_PREFIX="$(awk '{for (i=1;i<=NF;i++) if ($i ~ /^--prefix=/) print substr($i,10)}' <<<"$build")"
  NGINX_PREFIX="${NGINX_PREFIX:-/usr/local/nginx}"
  DEFAULT_CONF="$(awk '{for (i=1;i<=NF;i++) if ($i ~ /^--conf-path=/) print substr($i,13)}' <<<"$build")"
  DEFAULT_CONF="${DEFAULT_CONF:-/etc/nginx/nginx.conf}"
  ACTIVE_CONF="${NGINX_CONF_ARG:-$DEFAULT_CONF}"
  [[ "$ACTIVE_CONF" = /* ]] || ACTIVE_CONF="$NGINX_PREFIX/$ACTIVE_CONF"
}

# nginx flattens its original argv into the master title. Parse options as data.
master_config() {
  local title="$1" conf="$DEFAULT_CONF" prefix="$NGINX_PREFIX"
  local -a args
  read -r -a args <<<"${title#nginx: master process }"
  [ -n "${args[0]:-}" ] || return 1
  set -- "${args[@]}"
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -c|-p) [ "$#" -ge 2 ] || return 1
        if [ "$1" = -c ]; then conf="$2"; else prefix="$2"; fi; shift ;;
      -c*) conf="${1#-c}" ;;
      -p*) prefix="${1#-p}" ;;
    esac
    shift
  done
  [[ "$conf" = /* ]] || conf="${prefix%/}/$conf"
  [[ "$conf" = /* ]] || return 1
  printf '%s\n' "$conf"
}

detect_nginx_master() {
  local sockets port listeners owners name pid title conf
  if ! sockets="$("${SS_BIN:-ss}" -ltnpH 2>/dev/null)"; then
    note "could not determine which process owns :443 (ss unavailable)"
    return 0
  fi
  for port in 443 80; do
    listeners="$(awk -v port="$port" '$4 ~ (":" port "$")' <<<"$sockets")"
    [ -z "$listeners" ] || break
    note "nothing listens on :$port"
  done
  [ -n "$listeners" ] || return 0

  owners="$(awk '{
    while (match($0, /\("[^"]+",pid=[0-9]+/)) {
      owner=substr($0,RSTART+2,RLENGTH-2); sub(/",pid=/,"\t",owner); print owner
      $0=substr($0,RSTART+RLENGTH)
    }
  }' <<<"$listeners" | sort -u)"
  while IFS=$'\t' read -r name pid; do
    [ -n "$pid" ] || continue
    title="$(tr '\0' ' ' 2>/dev/null <"$PROC_ROOT/$pid/cmdline")" || title=""
    case "$title" in
      'nginx: master process '*)
        conf="$(master_config "$title")" || continue
        if [[ "$conf" != "$ACTIVE_CONF" && ! "$conf" -ef "$ACTIVE_CONF" ]]; then
          die "$E_PREREQ" "nginx master $pid on :$port uses $conf; set SITE_NGINX_CONF=$conf in $REPO_DIR/.env and run again"
        fi
        MASTER_PID="$pid"; MASTER_CONF="$conf"; MASTER_PORT="$port"
        ;;
      'nginx: worker process'*) ;;
      *)
        if [ "$name" != nginx ]; then
          die "$E_PREREQ" "$name (pid $pid) owns :$port. This setup only adds to the nginx that owns port $port."
        fi
        ;;
    esac
  done <<<"$owners"
  if [ -n "$MASTER_PID" ]; then
    ok "nginx master $MASTER_PID on :$MASTER_PORT uses $MASTER_CONF"
  else
    note "could not determine which process owns :443 (master on :$port unavailable)"
  fi
}

our_config_in_dump() {
  grep -Fxq -e "# configuration file $CONF:" -e "# configuration file ${LINK:-$CONF}:" <<<"$1"
}

include_hint() {
  note "Inside http { } of $ACTIVE_CONF, the line for this site is:"
  note "    include ${LINK:-$CONF};"
}

require_site_include() {
  local dump
  dump="$(nginx_dump)" || die "$E_NGINX" "could not verify $ACTIVE_CONF with nginx -T; nginx was not reloaded"
  if ! our_config_in_dump "$dump"; then
    err "$ACTIVE_CONF does not include $CONF. The site file is in place; nginx was not reloaded."
    include_hint
    note "Add the include, then run sudo $LIB_DIR/install.sh again"
    exit "$E_NGINX"
  fi
}

preflight() {
  step "Preflight (read-only)"

  if [ "$SITE_TEST_MODE" != "1" ] && [ "$(id -u)" -ne 0 ]; then
    die "$E_PREREQ" "run as root: sudo $0"
  fi

  local tool
  for tool in openssl git "$CURL_BIN"; do
    if have "$tool"; then ok "$tool found"; else fatal "$E_PREREQ" "$tool is not installed"; fi
  done

  # nginx: must already be there and already be healthy
  nginx_config_paths
  detect_nginx_master
  if [ -n "$SITE_NGINX_CONF" ] && { [ ! -f "$SITE_NGINX_CONF" ] || [ ! -r "$SITE_NGINX_CONF" ]; }; then
    die "$E_PREREQ" "SITE_NGINX_CONF is not a readable file: $SITE_NGINX_CONF"
  fi
  if ! have "$NGINX_BIN"; then
    fatal "$E_PREREQ" "nginx not found. This setup expects the existing sites to be served by host nginx; it will not install one."
  elif ! nginx_test; then
    fatal "$E_PREREQ" "nginx -t fails BEFORE any change. Fix the existing configuration first; nothing was touched."
    nginx_test_verbose
  else
    ok "nginx -t passes (baseline)"
    DUMP="$(nginx_dump)" || die "$E_PREREQ" "could not inspect $ACTIVE_CONF with nginx -T"
    detect_nginx_layout "$DUMP"
    case "$LAYOUT" in
      debian) ok "nginx layout: sites-available + sites-enabled" ;;
      confd)  ok "nginx layout: conf.d" ;;
      *)      fatal "$E_PREREQ" "could not find an include of sites-enabled/ or conf.d/ under $NGINX_ROOT" ;;
    esac
    CONF="$(conf_path "$LAYOUT")"
    LINK="$(conf_link "$LAYOUT")"
    if [[ "$CONF" -ef "$ACTIVE_CONF" ]]; then
      die "$E_CONFLICT" "the managed site file would overwrite the nginx main config: $ACTIVE_CONF"
    fi
    if [ "$MODE" = check ] && [[ "$LAYOUT_FROM_DIR" = 1 || -e "$CONF" || -e "$LINK" ]] &&
       ! our_config_in_dump "$DUMP"; then
      warn "nginx -T does not list this site. If it is still missing after install writes the file:"
      include_hint
      note "Only add that line after install has written the file. Including a missing file breaks nginx -t."
    fi

    local conflicts
    conflicts="$(nginx_conflicts "$DUMP")"
    check_nginx_paths
    check_cert_directory "$DUMP"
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
    check_private_paths HEAD
    ok "repository: $REPO_DIR"
  else
    fatal "$E_PREREQ" "$REPO_DIR is not a git checkout. Clone the repository there first."
  fi

  # Deploy user: owns the checkout, runs git and docker. Never root.
  DEPLOY_USER="${SITE_DEPLOY_USER:-$(file_owner "$REPO_DIR")}"
  if [ "$SITE_TEST_MODE" = "1" ]; then
    ok "deploy user: $DEPLOY_USER (test mode)"
  elif [ "$DEPLOY_USER" = "root" ]; then
    fatal "$E_PREREQ" "$REPO_DIR is owned by root. Give it to a deploy user: chown -R <user>: $REPO_DIR (or set SITE_DEPLOY_USER)."
  elif ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    fatal "$E_PREREQ" "deploy user \"$DEPLOY_USER\" does not exist"
  elif ! id -nG "$DEPLOY_USER" | tr ' ' '\n' | grep -Fxq docker; then
    fatal "$E_PREREQ" "deploy user \"$DEPLOY_USER\" is not in the docker group. Run: usermod -aG docker $DEPLOY_USER  (docker group access is root-equivalent; grant it to this user only)"
  else
    ok "deploy user: $DEPLOY_USER (in docker group)"
  fi

  # Port: loopback only, and it has to be free unless our own container holds it.
  if [ "$rc" = 0 ]; then
    check_image_ownership
    check_docker_ownership
    check_ports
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
    warn "STRIPE_SECRET_KEY or RESEND_API_KEY is set while SITE_REAL_IP is not 1: buyers behind the same Cloudflare edge share API rate limits. Set SITE_REAL_IP=1 in .env and run sudo ./deploy/install.sh --refresh-nginx."
  fi
  if [ "$MODE" != "refresh" ]; then
    check_resources || fatal "$E_PREREQ" "not enough memory or disk to build on this host"
  fi

  # SELinux: print the command, never run it.
  if have getenforce && [ "$(getenforce 2>/dev/null)" = "Enforcing" ]; then
    if have getsebool && getsebool httpd_can_network_connect 2>/dev/null | grep -q ' on$'; then
      ok "SELinux: httpd_can_network_connect is on"
    else
      warn "SELinux is enforcing and nginx may not be allowed to connect to $SITE_WEB_BIND:$SITE_PORT."
      note "if the site answers 502, run this yourself:  setsebool -P httpd_can_network_connect 1"
    fi
  fi

  if [ "$MODE" = check ]; then
    if [ -n "$CERT_FILE" ]; then
      cert_check "$CERT_FILE" "$KEY_FILE" && print_cert_warnings || fatal "$E_CERT" "$CERT_ERROR"
    elif [ -f "$CRT" ] || [ -f "$KEY" ]; then
      cert_check "$CRT" "$KEY" && print_cert_warnings || fatal "$E_CERT" "$CERT_ERROR"
    else
      note "no origin certificate yet; install will prompt for one"
      cert_hostname_hint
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
  local out="$1" dump f name code
  dump="$(nginx_dump | other_configs)"
  {
    printf 'confighash %s\n' "$(printf '%s\n' "$dump" | sha256_stdin)"
    printf '%s\n' "$dump" | awk '/^# configuration file /{sub(/^# configuration file /,""); sub(/:$/,""); print}' | sort -u |
      while IFS= read -r f; do
        [ -e "$f" ] && printf 'mtime %s %s\n' "$f" "$(file_mtime "$f")"
      done
    if [ -n "$MASTER_PID" ]; then
      if nginx_master_alive; then printf 'masterpid %s\n' "$MASTER_PID"; else echo 'masterpid missing'; fi
    elif [ "$SITE_TEST_MODE" != "1" ]; then
      for f in /run/nginx.pid /var/run/nginx.pid; do
        if [ -r "$f" ]; then printf 'masterpid %s\n' "$(cat "$f")"; break; fi
      done
    fi
    if [ "$SITE_TEST_MODE" != "1" ]; then
      # Every other concrete server_name: status code and served certificate, asked locally.
      server_names <<<"$dump" | cut -f3 |
        awk '/^[[:alnum:]][[:alnum:].-]*$/ && $0 != "localhost"' | sort -u |
        while IFS= read -r name; do
          [ -n "$name" ] || continue
          code="$("$CURL_BIN" -sk -m 8 --noproxy '*' -o /dev/null -w '%{http_code}' --resolve "$name:443:127.0.0.1" "https://$name/" 2>/dev/null || true)"
          read_served_fingerprint "$name"
          printf 'site %s %s %s\n' "$name" "${code:-none}" "$SERVED_FP"
        done
    fi
  } >"$out"
}

# ---------- 2. certificate ----------
PASTE_FD_OPEN=0
cert_hostname_hint() {
  local parent
  if [ "$SITE_WWW" = 1 ]; then
    note "Hostnames: $DOMAIN and *.$DOMAIN"
  elif parent="$(cert_wildcard_parent "$DOMAIN")"; then
    note "Hostnames: $parent and *.$parent"
  else
    note "Hostnames: $DOMAIN"
  fi
}

open_paste_source() {
  [ "$PASTE_FD_OPEN" = "1" ] && return 0
  if [ -n "$SITE_PASTE_SRC" ]; then
    [ "$SITE_TEST_MODE" = "1" ] || die "$E_PREREQ" "SITE_PASTE_SRC is a test hook; use --cert-file/--key-file instead"
    exec 3<"$SITE_PASTE_SRC"
  elif [ -t 0 ] && [ -r /dev/tty ]; then
    exec 3</dev/tty
  else
    err "No certificate is installed and there is no terminal to paste one into."
    cert_hostname_hint
    note "Do one of these, then run install.sh again:"
    note "  1. put the files in place yourself: $CRT (0644) and $KEY (0600, root)"
    note "  2. pass them: install.sh --cert-file /path/origin.pem --key-file /path/origin.key"
    note "  3. run install.sh from an interactive terminal and paste when asked"
    exit "$E_CERT"
  fi
  PASTE_FD_OPEN=1
}
paste_interactive() { [ -z "$SITE_PASTE_SRC" ]; }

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
  if [ "$SITE_TEST_MODE" != "1" ]; then chown root:root "$tmpc" "$tmpk"; fi
  mv -f "$tmpc" "$CRT"
  mv -f "$tmpk" "$KEY"
  CERT_CHANGED=1
  ok "certificate installed: sha256 $(cert_fingerprint "$CRT"), expires $(cert_enddate "$CRT")"
}

make_cert_dir() {
  mkdir -p "$CERT_DIR"
  chmod 755 "$CERT_DIR"
  if [ "$SITE_TEST_MODE" != "1" ]; then chown root:root "$CERT_DIR"; fi
}

paste_certificate() {
  open_paste_source
  make_cert_dir
  if paste_interactive; then
    info ""
    info "  A Cloudflare Origin certificate is needed for $DOMAIN."
    info "  Cloudflare dashboard -> SSL/TLS -> Origin Server -> Create Certificate"
    cert_hostname_hint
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
      if [ -t 0 ] && [ -z "$SITE_PASTE_SRC" ]; then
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
      -e "s|__SLUG__|$SITE_SLUG|g" \
      -e "s|__DOMAIN__|$DOMAIN|g" \
      -e "s|__CERT__|$CRT|g" \
      -e "s|__KEY__|$KEY|g" \
      -e "s|__PORT__|$SITE_PORT|g" \
      -e "s|__API_PORT__|$SITE_API_PORT|g" \
      "$TEMPLATE" | awk -v real_ip="$REAL_IP" -v ranges="$CLOUDFLARE_IPS" -v aop="$AOP_CA" \
        -v www="$SITE_WWW" -v www_name="$WWW_DOMAIN" '
        /__WWW_REDIRECT_BEGIN__/ { skip = (www == 0); next }
        /__WWW_REDIRECT_END__/ { skip = 0; next }
        skip { next }
        { sub(/__WWW_NAME__/, www == 1 ? " " www_name : "") }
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
  tmp="$(mktemp "$(dirname "$CONF")/.${SITE_SLUG}.XXXXXX")"; track_tmp "$tmp"
  render_conf "$tmp"

  if [ -f "$CONF" ] && cmp -s "$tmp" "$CONF" && { [ -z "$LINK" ] || [ -e "$LINK" ]; }; then
    rm -f "$tmp"
    require_site_include
    if [ "$CERT_CHANGED" = 1 ]; then
      nginx_test && nginx_reload || die "$E_NGINX" "could not activate the replacement certificate"
      ok "reloaded the replacement certificate"
    elif served_checks_enabled && read_served_fingerprint "$DOMAIN" && [ "$SERVED_FP" != "$(cert_fingerprint "$CRT")" ]; then
      note "The file is up to date, but nginx serves a different certificate for $DOMAIN. Reloading $ACTIVE_CONF."
      nginx_test && nginx_reload || die "$E_NGINX" "could not activate $CONF"
    else
      ok "$CONF is already up to date — nginx not reloaded"
    fi
    record_template
    return 0
  fi

  if [ -f "$CONF" ]; then
    backup="$(mktemp "$(dirname "$CONF")/.${SITE_SLUG}.bak.XXXXXX")"; track_tmp "$backup"
    cp -p "$CONF" "$backup"
  fi
  chmod 644 "$tmp"
  mv -f "$tmp" "$CONF"
  if [ -n "$LINK" ] && [ ! -e "$LINK" ]; then ln -s "$CONF" "$LINK"; created_link=1; fi

  if nginx_test; then
    require_site_include
    if nginx_reload; then
      ok "wrote $CONF and reloaded nginx (reload, not restart)"
    else
      die "$E_NGINX" "nginx -t passed but reload failed for $ACTIVE_CONF; check the nginx master"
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
  if [ "$SITE_TEST_MODE" != "1" ]; then chown -R "$DEPLOY_USER": "$REPO_DIR/.deploy" 2>/dev/null || true; fi
}

# ---------- 4. first release ----------
first_release() {
  step "First release (as $DEPLOY_USER)"
  if [ "$SITE_TEST_MODE" = "1" ] || [ "$(id -un)" = "$DEPLOY_USER" ]; then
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
verify_served_certificate() {
  local want
  want="$(cert_fingerprint "$CRT")"
  read_served_fingerprint "$DOMAIN"
  if [ "$SERVED_FP" != "$want" ] && [ "$SITE_TEST_MODE" != 1 ]; then
    # HUP returns before the new workers necessarily accept their first connection.
    sleep 1
    read_served_fingerprint "$DOMAIN"
  fi
  if [ "$SERVED_FP" != "$want" ]; then
    err "the served certificate is not ours for $DOMAIN on 127.0.0.1:443 (sha256: $SERVED_FP)"
    if [ -n "$SERVED_CERT" ]; then
      note "$(openssl x509 -noout -subject <<<"$SERVED_CERT")"
      note "SANs: $(cert_alt_names /dev/stdin <<<"$SERVED_CERT")"
    else
      note "served certificate subject and SANs unavailable"
    fi
    if [ -n "$MASTER_PID" ]; then note "nginx master $MASTER_PID on :$MASTER_PORT uses $MASTER_CONF"; fi
    include_hint
    exit "$E_FAIL"
  fi
  ok "nginx serves the installed certificate for $DOMAIN"
}

verify_end_to_end() {
  step "End-to-end check through nginx"
  if ! served_checks_enabled; then note "skipped in test mode"; return 0; fi
  verify_served_certificate
  local code expected=200 url body=/dev/null
  if [ -n "$AOP_CA" ]; then expected=400; fi
  for url in "https://$DOMAIN/" "https://$DOMAIN/api/health"; do
    if [[ "$url" = */api/health ]]; then body="$SNAP_DIR/health"; fi
    code="$("$CURL_BIN" -sk -m 10 --noproxy '*' -o "$body" -w '%{http_code}' --resolve "$DOMAIN:443:127.0.0.1" "$url")" || code=""
    if [ "$code" != "$expected" ]; then
      err "$url answered ${code:-nothing} locally (expected $expected)"
      if [ "$code" = 502 ]; then
        note "502 with SELinux enforcing usually means: setsebool -P httpd_can_network_connect 1"
        note "logs: /var/log/nginx/${SITE_SLUG}.error.log   and   docker logs $CONTAINER"
      fi
      exit "$E_FAIL"
    fi
    ok "$url -> $code (asked locally)"
  done
  if [ -n "$AOP_CA" ]; then
    ok "origin requires a client certificate; verify HTTPS through Cloudflare"
  elif ! grep -Fq '"ok":true' "$body"; then
    die "$E_FAIL" "https://$DOMAIN/api/health returned 200 without the expected health response (\"ok\":true)"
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
REAL_IP="$SITE_REAL_IP"
AOP_CA="$SITE_AOP_CA"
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
  if served_checks_enabled; then verify_served_certificate; fi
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
if [ "$SITE_WWW" = 1 ]; then
  info "    1. DNS: A record $DOMAIN -> this server (proxied); CNAME www -> $DOMAIN (proxied)"
else
  info "    1. DNS: A record $DOMAIN -> this server (proxied)"
fi
info "    2. Set SSL/TLS mode to Full (strict). Flexible causes an endless 301 loop because port 80 redirects to HTTPS."
info "    3. curl -I https://$DOMAIN/   should answer 200 with a cf-ray header"
info "  Releases from now on:  $LIB_DIR/update.sh   (as $DEPLOY_USER, not root)"
