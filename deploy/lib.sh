# shellcheck shell=bash
# Scripts that source this file read its constants, settings and certificate errors.
# shellcheck disable=SC2034
# Shared helpers for deploy/install.sh, update.sh and uninstall.sh. Source it; do not run it.
# Kept compatible with bash 3.2 so the logic can be tested on macOS as well as on the server.
# Never use `set -x` in these scripts: a private key passes through shell variables.

# ---------- exit codes (deploy/README.md) ----------
readonly E_FAIL=1      # build, smoke test, dirty work tree; a failed release is rolled back
readonly E_PREREQ=2    # missing docker/nginx/git/openssl, not root, broken nginx baseline, low memory/disk
readonly E_CERT=3      # certificate missing with no way to ask, or three failed attempts
readonly E_CONFLICT=4  # server_name already used elsewhere, port taken
readonly E_NGINX=5     # nginx -t failed with our config (config removed, baseline re-checked)

readonly DOMAIN="feestate.com"
readonly WWW_DOMAIN="www.feestate.com"
readonly CONF_NAME="feestate.com.conf"
readonly LABEL="com.feestate.managed=true"
readonly CONTAINER="feestate-web"
readonly IMAGE="feestate-web"
readonly API_CONTAINER="feestate-api"
readonly API_IMAGE="feestate-api"

# ---------- test hooks (never set these in production) ----------
FEESTATE_TEST_MODE="${FEESTATE_TEST_MODE:-0}"
NGINX_ROOT="${NGINX_ROOT:-/etc/nginx}"
CERT_DIR="${CERT_DIR:-/etc/nginx/ssl/$DOMAIN}"
NGINX_BIN="${NGINX_BIN:-nginx}"
DOCKER_BIN="${DOCKER_BIN:-docker}"
CURL_BIN="${CURL_BIN:-curl}"
FEESTATE_PASTE_SRC="${FEESTATE_PASTE_SRC:-}"

LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$LIB_DIR/.." && pwd)"

# ---------- output ----------
if [ -t 2 ]; then
  C_RED=$'\033[31m'; C_YEL=$'\033[33m'; C_GRN=$'\033[32m'; C_DIM=$'\033[2m'; C_OFF=$'\033[0m'
else
  C_RED=''; C_YEL=''; C_GRN=''; C_DIM=''; C_OFF=''
fi
info() { printf '%s\n' "$*" >&2; }
step() { printf '\n%s==> %s%s\n' "$C_GRN" "$*" "$C_OFF" >&2; }
ok()   { printf '  %sok%s    %s\n' "$C_GRN" "$C_OFF" "$*" >&2; }
warn() { printf '  %swarn%s  %s\n' "$C_YEL" "$C_OFF" "$*" >&2; }
err()  { printf '  %serror%s %s\n' "$C_RED" "$C_OFF" "$*" >&2; }
note() { printf '  %s%s%s\n' "$C_DIM" "$*" "$C_OFF" >&2; }
die()  { local code="$1"; shift; err "$*"; exit "$code"; }

test_banner() {
  [ "$FEESTATE_TEST_MODE" = "1" ] || return 0
  info "############################################################"
  info "#  FEESTATE_TEST_MODE=1 — test run, not a real deployment  #"
  info "#  NGINX_ROOT=$NGINX_ROOT"
  info "#  CERT_DIR=$CERT_DIR"
  info "############################################################"
}

have() { command -v "$1" >/dev/null 2>&1; }

# ---------- .env (parsed, never sourced: it is data, not code) ----------
FEESTATE_PORT_DEFAULT=18080
FEESTATE_API_PORT_DEFAULT=18081
env_get() {
  # env_get KEY DEFAULT — process environment wins, then .env, then the default
  local key="$1" def="${2:-}" val=""
  eval "val=\${$key:-}"
  if [ -z "$val" ] && [ -f "$REPO_DIR/.env" ]; then
    val="$(sed -n "s/^[[:space:]]*${key}[[:space:]]*=[[:space:]]*//p" "$REPO_DIR/.env" | tail -n 1 | sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/")"
  fi
  printf '%s' "${val:-$def}"
}

load_settings() {
  FEESTATE_PORT="$(env_get FEESTATE_PORT "$FEESTATE_PORT_DEFAULT")"
  FEESTATE_API_PORT="$(env_get FEESTATE_API_PORT "$FEESTATE_API_PORT_DEFAULT")"
  FEESTATE_BRANCH="$(env_get FEESTATE_BRANCH main)"
  FEESTATE_KEEP_IMAGES="$(env_get FEESTATE_KEEP_IMAGES 3)"
  case "$FEESTATE_PORT" in
    ''|*[!0-9]*) die "$E_PREREQ" "FEESTATE_PORT must be a number, got \"$FEESTATE_PORT\"" ;;
  esac
  case "$FEESTATE_API_PORT" in
    ''|*[!0-9]*) die "$E_PREREQ" "FEESTATE_API_PORT must be a number, got \"$FEESTATE_API_PORT\"" ;;
  esac
  [ "$FEESTATE_PORT" != "$FEESTATE_API_PORT" ] || die "$E_CONFLICT" "web and API ports must differ"
  case "$FEESTATE_KEEP_IMAGES" in
    ''|*[!0-9]*) FEESTATE_KEEP_IMAGES=3 ;;
  esac
  export FEESTATE_PORT FEESTATE_API_PORT
}

# ---------- nginx ----------
nginx_cmd() {
  # Real nginx only needs -c when the tree is somewhere else (tests).
  if [ "$NGINX_ROOT" != "/etc/nginx" ]; then
    "$NGINX_BIN" -c "$NGINX_ROOT/nginx.conf" "$@"
  else
    "$NGINX_BIN" "$@"
  fi
}
nginx_test()   { nginx_cmd -t >/dev/null 2>&1; }
nginx_test_verbose() { nginx_cmd -t 2>&1 | sed 's/^/        /' >&2 || true; }
nginx_dump()   { nginx_cmd -T 2>/dev/null; }
nginx_reload() {
  if [ "$FEESTATE_TEST_MODE" != "1" ] && have systemctl && systemctl is-active --quiet nginx 2>/dev/null; then
    systemctl reload nginx
  else
    nginx_cmd -s reload >/dev/null 2>&1
  fi
}

# debian: sites-available + sites-enabled symlink; confd: conf.d/*.conf
nginx_layout() {
  local dump="$1"
  if printf '%s\n' "$dump" | grep -Eq "include[[:space:]]+[^;]*sites-enabled/" && [ -d "$NGINX_ROOT/sites-available" ]; then
    echo debian
  elif printf '%s\n' "$dump" | grep -Eq "include[[:space:]]+[^;]*conf\.d/" && [ -d "$NGINX_ROOT/conf.d" ]; then
    echo confd
  else
    echo unknown
  fi
}
conf_path() {
  case "$1" in
    debian) echo "$NGINX_ROOT/sites-available/$CONF_NAME" ;;
    confd)  echo "$NGINX_ROOT/conf.d/$CONF_NAME" ;;
  esac
}
conf_link() {
  case "$1" in
    debian) echo "$NGINX_ROOT/sites-enabled/$CONF_NAME" ;;
    *)      echo "" ;;
  esac
}

# Print "file:line: text" for every server_name line naming our domain in a file that is not ours.
nginx_conflicts() {
  local dump="$1"
  printf '%s\n' "$dump" | awk -v own="$CONF_NAME" '
    /^# configuration file / {
      file = $4; sub(/:$/, "", file); line = 0
      mine = (index(file, own) > 0)
      next
    }
    { line++ }
    !mine && /^[[:space:]]*server_name[[:space:]]/ {
      text = $0; gsub(/;/, " ", text)
      n = split(text, w, /[[:space:]]+/)
      for (i = 1; i <= n; i++) {
        if (w[i] == "feestate.com" || w[i] == "www.feestate.com" || w[i] == "*.feestate.com" || w[i] == ".feestate.com") {
          gsub(/^[[:space:]]+/, "", $0)
          printf "%s:%d: %s\n", file, line, $0
          break
        }
      }
    }'
}

# http-level directives that every server block inherits. Informational (install.sh --check).
nginx_inherited_directives() {
  local dump="$1"
  printf '%s\n' "$dump" | awk -v own="$CONF_NAME" '
    /^# configuration file / {
      file = $4; sub(/:$/, "", file); depth = 0
      main = (file ~ /nginx\.conf$/); mine = (index(file, own) > 0)
      next
    }
    mine { next }
    {
      line = $0; sub(/#.*/, "", line)
      level = main ? 1 : 0     # included files are spliced in at http level
      if (depth == level && line ~ /^[[:space:]]*(ssl_verify_client|ssl_client_certificate|add_header|limit_req|limit_conn|allow|deny|auth_basic|satisfy|client_max_body_size|proxy_set_header|more_set_headers)[[:space:]]/) {
        gsub(/^[[:space:]]+/, "", line)
        printf "%s: %s\n", file, line
      }
      opens = gsub(/\{/, "{", line); closes = gsub(/\}/, "}", line)
      depth += opens - closes
    }'
}

has_ipv6_443() { printf '%s\n' "$1" | grep -Eq '^[[:space:]]*listen[[:space:]]+\[::\]:443'; }

# ---------- certificates ----------
CERT_WARNINGS=""
CERT_ERROR=""

cert_fingerprint() { openssl x509 -in "$1" -noout -fingerprint -sha256 2>/dev/null | sed 's/^.*=//'; }
cert_enddate()     { openssl x509 -in "$1" -noout -enddate 2>/dev/null | sed 's/^notAfter=//'; }
cert_sans() {
  # One name per line. Parsed from -text so it works on old OpenSSL and LibreSSL too.
  openssl x509 -in "$1" -noout -text 2>/dev/null |
    awk '/X509v3 Subject Alternative Name/ { getline; print; exit }' |
    tr ',' '\n' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | sed -n 's/^DNS://p'
}

# cert_check CRT KEY -> 0 usable (warnings in CERT_WARNINGS), 1 rejected (reason in CERT_ERROR)
cert_check() {
  local crt="$1" key="$2" sans a b
  CERT_WARNINGS=""; CERT_ERROR=""

  if [ ! -s "$crt" ] || ! openssl x509 -in "$crt" -noout >/dev/null 2>&1; then
    CERT_ERROR="the certificate could not be read as PEM"; return 1
  fi
  if [ ! -s "$key" ]; then
    CERT_ERROR="the private key is empty"; return 1
  fi
  if grep -q 'ENCRYPTED' "$key"; then
    CERT_ERROR="the private key is passphrase-protected; nginx cannot load it unattended"; return 1
  fi
  if ! openssl pkey -in "$key" -noout -passin pass: >/dev/null 2>&1; then
    CERT_ERROR="the private key could not be read as PEM"; return 1
  fi
  a="$(openssl x509 -in "$crt" -noout -pubkey 2>/dev/null | openssl sha256 2>/dev/null)"
  b="$(openssl pkey -in "$key" -pubout -passin pass: 2>/dev/null | openssl sha256 2>/dev/null)"
  if [ -z "$a" ] || [ "$a" != "$b" ]; then
    CERT_ERROR="the certificate and the private key are not a pair"; return 1
  fi
  sans="$(cert_sans "$crt")"
  if ! printf '%s\n' "$sans" | grep -Fxq "$DOMAIN"; then
    CERT_ERROR="the certificate does not cover $DOMAIN (a wildcard *.$DOMAIN alone does not cover the bare domain)"; return 1
  fi
  if ! openssl x509 -in "$crt" -noout -checkend 0 >/dev/null 2>&1; then
    CERT_ERROR="the certificate has expired ($(cert_enddate "$crt"))"; return 1
  fi

  if ! printf '%s\n' "$sans" | grep -Fxq "$WWW_DOMAIN" && ! printf '%s\n' "$sans" | grep -Fxq "*.$DOMAIN"; then
    CERT_WARNINGS="${CERT_WARNINGS}does not cover $WWW_DOMAIN: Cloudflare will answer 526 for www. Reissue with *.$DOMAIN, or do not create the www record.|"
  fi
  if ! openssl x509 -in "$crt" -noout -checkend 2592000 >/dev/null 2>&1; then
    CERT_WARNINGS="${CERT_WARNINGS}expires within 30 days ($(cert_enddate "$crt")). Create a new Origin certificate soon.|"
  fi
  if ! openssl x509 -in "$crt" -noout -issuer 2>/dev/null | grep -qi 'cloudflare'; then
    CERT_WARNINGS="${CERT_WARNINGS}not issued by Cloudflare. That is fine only if Cloudflare trusts it under Full (strict).|"
  fi
  return 0
}

print_cert_warnings() {
  local rest="$CERT_WARNINGS" one
  while [ -n "$rest" ]; do
    one="${rest%%|*}"; rest="${rest#*|}"
    [ -n "$one" ] && warn "certificate $one"
  done
  return 0
}

cert_summary() {
  local crt="$1"
  note "subject:     $(openssl x509 -in "$crt" -noout -subject 2>/dev/null | sed 's/^subject=[[:space:]]*//')"
  note "issuer:      $(openssl x509 -in "$crt" -noout -issuer 2>/dev/null | sed 's/^issuer=[[:space:]]*//')"
  note "expires:     $(cert_enddate "$crt")"
  note "names:       $(cert_sans "$crt" | tr '\n' ' ')"
  note "sha256:      $(cert_fingerprint "$crt")"
}

# ---------- misc ----------
sha256_of() {
  if have sha256sum; then sha256sum "$1" | awk '{print $1}'; else shasum -a 256 "$1" | awk '{print $1}'; fi
}
sha256_stdin() {
  if have sha256sum; then sha256sum | awk '{print $1}'; else shasum -a 256 | awk '{print $1}'; fi
}
file_owner() { stat -c '%U' "$1" 2>/dev/null || stat -f '%Su' "$1"; }
file_mtime() { stat -c '%Y' "$1" 2>/dev/null || stat -f '%m' "$1"; }

port_listeners() {
  # Lines describing listeners on TCP port $1; empty when the port is free.
  local port="$1"
  if [ -n "${SS_BIN:-}" ]; then "$SS_BIN" -ltn 2>/dev/null | grep -E "[:.]${port}[[:space:]]" || true
  elif have ss; then ss -ltn 2>/dev/null | grep -E "[:.]${port}[[:space:]]" || true
  elif have netstat; then netstat -an 2>/dev/null | grep -i listen | grep -E "[:.]${port}[[:space:]]" || true
  fi
}

mem_available_kb() {
  [ -r /proc/meminfo ] || { echo ""; return 0; }
  awk '/^MemAvailable:/ { print $2 }' /proc/meminfo
}
disk_available_kb() { df -Pk "$1" 2>/dev/null | awk 'NR == 2 { print $4 }'; }

# check_resources -> 0 ok, 1 too low (messages printed). Skipped where /proc/meminfo is absent.
readonly MIN_MEM_KB=1572864    # 1.5 GB MemAvailable — tune after the first real build
readonly MIN_DISK_KB=3145728   # 3 GB free
check_resources() {
  local mem disk rc=0
  if [ "${FEESTATE_SKIP_RESOURCE_CHECK:-0}" = "1" ]; then
    warn "resource check skipped (FEESTATE_SKIP_RESOURCE_CHECK=1)"; return 0
  fi
  mem="$(mem_available_kb)"
  if [ -n "$mem" ]; then
    if [ "$mem" -lt "$MIN_MEM_KB" ]; then
      err "only $((mem / 1024)) MB of memory available; a build wants at least $((MIN_MEM_KB / 1024)) MB"
      note "build locally instead: docker save $IMAGE:<sha> | ssh <host> docker load, then update.sh --no-build --ref <sha>"
      rc=1
    else
      ok "memory available: $((mem / 1024)) MB"
    fi
  else
    note "memory check skipped (/proc/meminfo not available)"
  fi
  disk="$(disk_available_kb "$REPO_DIR")"
  if [ -n "$disk" ]; then
    if [ "$disk" -lt "$MIN_DISK_KB" ]; then
      err "only $((disk / 1024)) MB of disk free under $REPO_DIR; a build wants at least $((MIN_DISK_KB / 1024)) MB"
      rc=1
    else
      ok "disk free: $((disk / 1024)) MB"
    fi
  fi
  return $rc
}

docker_ok() {
  have "$DOCKER_BIN" || return 1
  "$DOCKER_BIN" compose version >/dev/null 2>&1 || return 2
  "$DOCKER_BIN" info >/dev/null 2>&1 || return 3
  return 0
}
