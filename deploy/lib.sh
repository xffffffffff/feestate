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
readonly E_NGINX=5     # our config failed nginx -t, was not included, or could not be reloaded

# ---------- test hooks (never set these in production) ----------
SITE_TEST_MODE="${SITE_TEST_MODE:-0}"
NGINX_ROOT="${NGINX_ROOT:-/etc/nginx}"
NGINX_BIN="${NGINX_BIN:-nginx}"
DOCKER_BIN="${DOCKER_BIN:-docker}"
CURL_BIN="${CURL_BIN:-curl}"
SITE_PASTE_SRC="${SITE_PASTE_SRC:-}"
# SS_BIN supplies listener data. Only tests substitute procfs, signals or the TLS probe.
if [ "$SITE_TEST_MODE" = 1 ]; then
  PROC_ROOT="${PROC_ROOT:-/proc}"
  KILL_BIN="${KILL_BIN:-kill}"
  STUB_SERVED_FP_FILE="${STUB_SERVED_FP_FILE:-}"
else
  PROC_ROOT=/proc
  KILL_BIN=kill
  STUB_SERVED_FP_FILE=""
fi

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
  [ "$SITE_TEST_MODE" = "1" ] || return 0
  info "############################################################"
  info "#  SITE_TEST_MODE=1 — test run, not a real deployment  #"
  info "#  NGINX_ROOT=$NGINX_ROOT"
  info "#  CERT_DIR=$CERT_DIR"
  info "############################################################"
}

have() { command -v "$1" >/dev/null 2>&1; }

# ---------- .env (parsed, never sourced: it is data, not code) ----------
env_get() {
  LC_ALL=C awk -v get="$1" -v fallback="${2-}" -f "$LIB_DIR/dotenv.awk" "$REPO_DIR/.env"
}

private_ipv4() {
  local octet='(0|[1-9][0-9]?|1[0-9]{2}|2[0-4][0-9]|25[0-5])'
  [[ "$1" =~ ^$octet(\.$octet){3}$ ]] &&
    [[ "$1" =~ ^(10|172\.(1[6-9]|2[0-9]|3[01])|192\.168)\. ]]
}

load_settings() {
  local LC_ALL=C file="$REPO_DIR/.env" port dns_label mode
  [ -f "$file" ] && [ -r "$file" ] || die "$E_PREREQ" "missing or unreadable $file"
  mode="$(stat -c '%a' "$file" 2>/dev/null || stat -f '%Lp' "$file")"
  [ $((8#$mode & 077)) = 0 ] || die "$E_PREREQ" "restrict the site settings: chmod 600 $file"
  LC_ALL=C awk -f "$LIB_DIR/dotenv.awk" "$file" || die "$E_PREREQ" "invalid .env"
  HUB_LAN_ADDRESS="$(env_get HUB_LAN_ADDRESS)"
  if [ -n "$HUB_LAN_ADDRESS" ]; then
    [ "$(env_get SITE_KIT_ROLE)" = hub ] || die "$E_PREREQ" "HUB_LAN_ADDRESS requires SITE_KIT_ROLE=hub"
    private_ipv4 "$HUB_LAN_ADDRESS" ||
      die "$E_PREREQ" "HUB_LAN_ADDRESS must be a private IPv4 address in 10/8, 172.16/12 or 192.168/16 without leading zeros"
  fi
  # Compose gives the exported value precedence over --env-file, including in build.sh.
  export SITE_WEB_BIND="${HUB_LAN_ADDRESS:-127.0.0.1}"
  SITE_SLUG="$(env_get SITE_SLUG)"
  SITE_DOMAIN="$(env_get SITE_DOMAIN)"
  SITE_WWW="$(env_get SITE_WWW 1)"
  SITE_PORT="$(env_get SITE_PORT)"
  SITE_API_PORT="$(env_get SITE_API_PORT)"
  SITE_KEEP_IMAGES="$(env_get SITE_KEEP_IMAGES)"
  SITE_BRANCH="$(env_get SITE_BRANCH)"
  SITE_DIR="$(env_get SITE_DIR)"
  SITE_DIR="${SITE_DIR:-/opt/$SITE_SLUG}"
  SITE_REAL_IP="$(env_get SITE_REAL_IP)"
  SITE_AOP_CA="$(env_get SITE_AOP_CA)"
  SITE_NGINX_CONF="$(env_get SITE_NGINX_CONF)"
  API_EXTRA_PACKAGES="$(env_get API_EXTRA_PACKAGES)"
  [[ "$SITE_SLUG" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] && [ "${#SITE_SLUG}" -le 63 ] ||
    die "$E_PREREQ" "invalid or missing SITE_SLUG"
  dns_label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
  [[ "$SITE_DOMAIN" =~ ^${dns_label}(\.${dns_label})+$ ]] && [ "${#SITE_DOMAIN}" -le 249 ] ||
    die "$E_PREREQ" "SITE_DOMAIN must be a lowercase DNS hostname"
  [[ "$SITE_WWW" = 0 || "$SITE_WWW" = 1 ]] || die "$E_PREREQ" "SITE_WWW must be 0 or 1"
  case "$API_EXTRA_PACKAGES" in
    ''|openssh-client) ;;
    *) die "$E_PREREQ" "API_EXTRA_PACKAGES must be empty or openssh-client" ;;
  esac
  [[ "$SITE_DIR" = /* ]] && [ "$SITE_DIR" != / ] && [ "$(cd -P -- "$SITE_DIR" 2>/dev/null && pwd -P)" = "$(cd "$REPO_DIR" && pwd -P)" ] ||
    die "$E_PREREQ" "SITE_DIR must be the absolute path of this checkout (default /opt/$SITE_SLUG)"
  [[ "$SITE_BRANCH" =~ ^[a-zA-Z0-9][a-zA-Z0-9._/-]*$ ]] && git check-ref-format "refs/heads/$SITE_BRANCH" ||
    die "$E_PREREQ" "invalid or missing SITE_BRANCH"
  for port in "$SITE_PORT" "$SITE_API_PORT"; do
    [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && [ "$port" -le 65535 ] ||
      die "$E_PREREQ" "SITE_PORT and SITE_API_PORT must be decimal ports from 1 through 65535"
  done
  [ "$SITE_PORT" != "$SITE_API_PORT" ] || die "$E_CONFLICT" "web and API ports must differ"
  [[ "$SITE_KEEP_IMAGES" =~ ^(0|[1-9][0-9]{0,8})$ ]] || die "$E_PREREQ" "invalid or missing SITE_KEEP_IMAGES"
  [[ "$SITE_REAL_IP" = 0 || "$SITE_REAL_IP" = 1 ]] || die "$E_PREREQ" "SITE_REAL_IP must be 0 or 1"

  # Test fixtures may live below a non-ASCII workspace. Validate their nginx
  # paths relative to the simulated host root. Production checks the full path.
  local test_root=""
  if [ "$SITE_TEST_MODE" = 1 ]; then test_root="${SITE_TEST_ROOT:-}"; fi
  if [ -n "$SITE_AOP_CA" ] && ! [[ "${SITE_AOP_CA#"$test_root"}" =~ ^/[A-Za-z0-9_./+~-]+$ ]]; then
    die "$E_CERT" "SITE_AOP_CA must be an absolute path safe for nginx"
  fi
  if [ -n "$SITE_NGINX_CONF" ] && ! [[ "${SITE_NGINX_CONF#"$test_root"}" =~ ^/[A-Za-z0-9_./+~-]+$ ]]; then
    die "$E_PREREQ" "SITE_NGINX_CONF must be an absolute path safe for nginx"
  fi
  NGINX_CONF_ARG="$SITE_NGINX_CONF"
  if [ -z "$NGINX_CONF_ARG" ] && [ "$NGINX_ROOT" != /etc/nginx ]; then
    NGINX_CONF_ARG="$NGINX_ROOT/nginx.conf"
  fi
  DOMAIN="$SITE_DOMAIN"
  WWW_DOMAIN="www.$DOMAIN"
  CONF_NAME="$SITE_SLUG.conf"
  CERT_DIR="${CERT_DIR:-$NGINX_ROOT/ssl/$DOMAIN}"
  LABEL="com.$SITE_SLUG.managed=true"
  CONTAINER="$SITE_SLUG-web"; IMAGE="$CONTAINER"
  API_CONTAINER="$SITE_SLUG-api"; API_IMAGE="$API_CONTAINER"
  VOLUME="$SITE_SLUG-data"
  export SITE_SLUG SITE_PORT SITE_API_PORT API_EXTRA_PACKAGES
}

compose() {
  (cd "$REPO_DIR" && "$DOCKER_BIN" compose -p "$SITE_SLUG" --env-file .env -f docker-compose.yml "$@")
}

state_get() { [ -f "$STATE" ] && sed -n "s/^$1=//p" "$STATE" | tail -n 1 || true; }

# These host-local paths must survive reset/clean even in a new site's first checkout.
check_private_paths() {
  local tracked
  tracked="$(git -C "$REPO_DIR" ls-tree --name-only "$1" -- .env .deploy)" ||
    die "$E_PREREQ" "cannot inspect release $1"
  [ -z "$tracked" ] || die "$E_PREREQ" "release $1 tracks .env or .deploy; keep host settings outside Git"
}
checkout_changes() {
  git -C "$REPO_DIR" status --porcelain -- . ':(exclude).env' ':(exclude).deploy'
}

# Reusing or tagging an image must not take over another site's repository.
check_image_ownership() {
  local image tag managed
  for image in "$IMAGE" "$API_IMAGE"; do
    for tag in latest "${SITE_TAG:-latest}"; do
      if managed="$("$DOCKER_BIN" image inspect -f "{{index .Config.Labels \"com.$SITE_SLUG.managed\"}}" "$image:$tag" 2>/dev/null)"; then
        [ "$managed" = true ] || die "$E_CONFLICT" "image $image:$tag belongs to another site"
      fi
    done
  done
}

check_docker_ownership() {
  local container identity names volume_owner
  names="$("$DOCKER_BIN" ps -a --filter "label=com.docker.compose.project=$SITE_SLUG" --format '{{.Names}}')" ||
    die "$E_PREREQ" "could not list Compose project containers"
  for container in $names; do
    [ "$container" = "$CONTAINER" ] || [ "$container" = "$API_CONTAINER" ] ||
      die "$E_CONFLICT" "Compose project $SITE_SLUG includes another container: $container"
  done
  if volume_owner="$("$DOCKER_BIN" volume inspect -f '{{index .Labels "com.docker.compose.project"}}' "$VOLUME" 2>/dev/null)"; then
    [ "$volume_owner" = "$SITE_SLUG" ] || die "$E_CONFLICT" "volume $VOLUME belongs to another project"
  fi
  for container in "$CONTAINER" "$API_CONTAINER"; do
    if identity="$("$DOCKER_BIN" inspect -f '{{index .Config.Labels "com.docker.compose.project"}}|{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$container" 2>/dev/null)"; then
      [ "$identity" = "$SITE_SLUG|$REPO_DIR" ] || die "$E_CONFLICT" "container $container belongs to another project or checkout"
    fi
  done
}

check_ports() {
  local container port internal listeners published endpoint
  for container in "$CONTAINER" "$API_CONTAINER"; do
    if [ "$container" = "$CONTAINER" ]; then
      port="$SITE_PORT"; internal=8080
    else
      port="$SITE_API_PORT"; internal=8787
    fi
    listeners="$(port_listeners "$port")" || die "$E_PREREQ" "need a working ss or netstat to check host ports"
    [ -n "$listeners" ] || continue
    # Accept the container's old bind, but don't let it mask a second listener on the new address.
    published="$("$DOCKER_BIN" port "$container" "$internal/tcp" 2>/dev/null)" || published=""
    while IFS= read -r endpoint; do
      grep -Fxq "$endpoint" <<<"$published" ||
        die "$E_CONFLICT" "port $port already in use; choose a free host port in .env"
    done <<<"$listeners"
  done
}

# Protect a colliding filename even when the unrelated site has another domain.
check_nginx_paths() {
  local f link="$NGINX_ROOT/sites-enabled/$CONF_NAME" target="$NGINX_ROOT/sites-available/$CONF_NAME"
  for f in "$target" "$NGINX_ROOT/conf.d/$CONF_NAME"; do
    if [ -e "$f" ] || [ -L "$f" ]; then
      [ ! -L "$f" ] && [ -f "$f" ] && [ "$(head -n 1 "$f")" = "# Managed site: $SITE_SLUG $DOMAIN" ] ||
        die "$E_CONFLICT" "nginx path belongs to another site: $f"
    fi
  done
  if [ -e "$link" ] || [ -L "$link" ]; then
    [ -L "$link" ] && [ "$link" -ef "$target" ] || die "$E_CONFLICT" "unexpected nginx link: $link"
  fi
}

# Drop only this site's exact include paths from the nginx -T stream.
other_configs() {
  awk -v conf="$NGINX_ROOT/conf.d/$CONF_NAME" -v link="$NGINX_ROOT/sites-enabled/$CONF_NAME" \
      -v target="$NGINX_ROOT/sites-available/$CONF_NAME" '
    /^# configuration file / {
      file = $0; sub(/^# configuration file /, "", file); sub(/:$/, "", file)
      mine = (file == conf || file == link || file == target)
    }
    !mine'
}

# ---------- nginx ----------
MASTER_PID=""
MASTER_CONF=""
MASTER_PORT=""

nginx_cmd() {
  if [ -n "$NGINX_CONF_ARG" ]; then
    "$NGINX_BIN" -c "$NGINX_CONF_ARG" "$@"
  else
    "$NGINX_BIN" "$@"
  fi
}
nginx_test()   { nginx_cmd -t >/dev/null 2>&1; }
# The baseline can fail before we know the layout. Recognize both managed paths.
nginx_test_verbose() {
  local rerun args=("$NGINX_BIN" -t)
  nginx_cmd -t 2>&1 | awk -v conf="$NGINX_ROOT/conf.d/$CONF_NAME" \
      -v link="$NGINX_ROOT/sites-enabled/$CONF_NAME" -v target="$NGINX_ROOT/sites-available/$CONF_NAME" \
      -v cert="${CERT_DIR%/}" -v ca="$SITE_AOP_CA" '
    function ours(path) {
      return path == conf || path == link || path == target || path == cert ||
             index(path, cert "/") == 1 || (ca != "" && path == ca)
    }
    / in \/.*:[0-9]+$/ {
      location = $0; sub(/^.* in \//, "/", location)
      file = location; sub(/:[0-9]+$/, "", file)
      # An explicit source identifies whose directive arguments are safe to show.
      print "        " (ours(file) ? $0 : location)
      next
    }
    {
      # TLS errors can identify a quoted certificate without any source location.
      rest = $0
      while (match(rest, /"[^"]*"|\047[^\047]*\047|[^[:space:]"\047]+/)) {
        file = substr(rest, RSTART, RLENGTH)
        rest = substr(rest, RSTART + RLENGTH)
        sub(/^["\047]/, "", file); sub(/["\047:]$/, "", file)
        if (ours(file)) { print "        " $0; next }
      }
    }' >&2 || true
  if [ -n "$NGINX_CONF_ARG" ]; then args+=(-c "$NGINX_CONF_ARG"); fi
  printf -v rerun ' %q' "${args[@]}"
  note "For full nginx output, run: sudo$rerun"
}
nginx_dump()   { nginx_cmd -T 2>/dev/null; }
nginx_master_alive() {
  local title
  title="$(tr '\0' ' ' 2>/dev/null <"$PROC_ROOT/$MASTER_PID/cmdline")" && [[ "$title" = 'nginx: master process '* ]]
}
nginx_reload() {
  if [ -z "$SITE_NGINX_CONF" ] && [ "$SITE_TEST_MODE" != 1 ] && have systemctl && systemctl is-active --quiet nginx 2>/dev/null; then
    systemctl reload nginx || return 1
  elif ! nginx_cmd -s reload >/dev/null 2>&1; then
    [ -n "$MASTER_PID" ] && nginx_master_alive || return 1
    note "nginx -s reload failed; sending HUP to nginx master $MASTER_PID on :$MASTER_PORT"
    "$KILL_BIN" -HUP "$MASTER_PID" || return 1
  fi
  [ -z "$MASTER_PID" ] || nginx_master_alive
}

# debian: sites-available + sites-enabled symlink; confd: conf.d/*.conf
detect_nginx_layout() {
  local dump
  dump="$(sed 's/#.*//' <<<"$1")"
  LAYOUT_FROM_DIR=0
  if grep -Eq "include[[:space:]]+[^;]*sites-enabled/" <<<"$dump" && [ -d "$NGINX_ROOT/sites-available" ]; then
    LAYOUT=debian
  elif grep -Eq "include[[:space:]]+[^;]*conf\.d/" <<<"$dump" && [ -d "$NGINX_ROOT/conf.d" ]; then
    LAYOUT=confd
  elif [ -n "$SITE_NGINX_CONF" ] && [ -d "$NGINX_ROOT/sites-available" ] && [ -d "$NGINX_ROOT/sites-enabled" ]; then
    LAYOUT=debian
    LAYOUT_FROM_DIR=1
  elif [ -n "$SITE_NGINX_CONF" ] && [ -d "$NGINX_ROOT/conf.d" ]; then
    LAYOUT=confd
    LAYOUT_FROM_DIR=1
  else
    LAYOUT=unknown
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

# Emit file, starting line and each server_name from a filtered nginx -T dump.
# Directives may span lines or follow "server {" on the same line.
server_names() {
  awk '
    /^# configuration file / {
      file=$0; sub(/^# configuration file /,"",file); sub(/:$/,"",file)
      line=0; collecting=0; next
    }
    {
      line++; sub(/#.*/, "")
      gsub(/[{};]/, " & ")
      for (i=1; i<=NF; i++) {
        if ($i == "server_name") { start=line; collecting=1; continue }
        if ($i ~ /^[{};]$/) { collecting=0; continue }
        if (collecting) {
          name=$i; gsub(/^["\047]|["\047]$/, "", name)
          print file "\t" start "\t" name
        }
      }
    }'
}

nginx_conflicts() {
  other_configs <<<"$1" | server_names | awk -F '\t' -v domain="$DOMAIN" -v www="$SITE_WWW" '
    function matches(name, host, suffix) {
      if (name == host) return 1
      if (substr(name,1,2) == "*.") name=substr(name,2)
      if (substr(name,1,1) == ".") {
        suffix=substr(host,length(host)-length(name)+1)
        return host == substr(name,2) || suffix == name
      }
      return 0
    }
    matches(tolower($3),domain) || (www == 1 && matches(tolower($3),"www." domain)) {
      printf "%s:%d: server_name %s\n", $1, $2, $3
    }'
}

check_cert_directory() {
  [ ! -L "$CERT_DIR" ] || die "$E_CONFLICT" "certificate directory is a symlink: $CERT_DIR"
  if other_configs <<<"$1" | awk -v path="$CERT_DIR/" '{sub(/#.*/, "")} index($0,path) {used=1} END {exit !used}'; then
    die "$E_CONFLICT" "another nginx site references $CERT_DIR"
  fi
}

# http-level directives that every server block inherits. Informational (install.sh --check).
nginx_inherited_directives() {
  local dump="$1"
  printf '%s\n' "$dump" | other_configs | awk '
    /^# configuration file / {
      file = $0; sub(/^# configuration file /, "", file); sub(/:$/, "", file)
      depth = 0; lineno = 0; main = (NR == 1)
      next
    }
    {
      lineno++; line = $0; sub(/#.*/, "", line)
      level = main ? 1 : 0     # included files are spliced in at http level
      if (depth == level && line ~ /^[[:space:]]*(ssl_verify_client|ssl_client_certificate|add_header|limit_req|limit_conn|allow|deny|auth_basic|satisfy|client_max_body_size|proxy_set_header|more_set_headers)[[:space:]]/) {
        gsub(/^[[:space:]]+/, "", line)
        split(line, fields, /[[:space:]]+/)
        # Header names are useful; values and path arguments can be private.
        header = (fields[1] == "add_header" && fields[2] ~ /^[a-zA-Z0-9-]+$/) ? " " fields[2] : ""
        printf "%s:%d: %s%s\n", file, lineno, fields[1], header
      }
      opens = gsub(/\{/, "{", line); closes = gsub(/\}/, "}", line)
      depth += opens - closes
    }'
}

has_ipv6_443() { grep -Eq '^[[:space:]]*listen[[:space:]]+\[::\]:443' <<<"$1"; }

# ---------- certificates ----------
CERT_WARNINGS=""
CERT_ERROR=""

cert_fingerprint() { openssl x509 -in "$1" -noout -fingerprint -sha256 2>/dev/null | sed 's/^.*=//'; }
served_checks_enabled() { [ "$SITE_TEST_MODE" != 1 ] || [ -n "$STUB_SERVED_FP_FILE" ]; }

# Keep the leaf from the same handshake for subject/SAN diagnostics on a mismatch.
read_served_fingerprint() {
  local name="$1" client=(openssl s_client)
  SERVED_CERT=""
  SERVED_FP=""
  if [ "$SITE_TEST_MODE" = 1 ]; then
    if [ -r "$STUB_SERVED_FP_FILE" ]; then SERVED_FP="$(cat "$STUB_SERVED_FP_FILE")"; fi
  else
    if have timeout; then client=(timeout 10 "${client[@]}"); fi
    # AOP can reject the client after presenting the leaf, so retain any parsed cert.
    SERVED_CERT="$("${client[@]}" -connect 127.0.0.1:443 -servername "$name" </dev/null 2>/dev/null |
      openssl x509 -outform PEM 2>/dev/null || true)"
    if [ -n "$SERVED_CERT" ]; then SERVED_FP="$(cert_fingerprint /dev/stdin <<<"$SERVED_CERT")" || SERVED_FP=""; fi
  fi
  SERVED_FP="${SERVED_FP:-none}"
}

cert_enddate()     { openssl x509 -in "$1" -noout -enddate 2>/dev/null | sed 's/^notAfter=//'; }
cert_alt_names() {
  # Parse -text for compatibility with old OpenSSL and LibreSSL.
  openssl x509 -in "$1" -noout -text 2>/dev/null |
    awk '/X509v3 Subject Alternative Name/ { getline; sub(/^[[:space:]]+/, ""); print }'
}
cert_sans() {
  cert_alt_names "$1" |
    tr ',' '\n' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | sed -n 's/^DNS://p'
}

cert_wildcard_parent() {
  local parent="${1#*.}"
  # co.uk is a public suffix, not a parent for the UK sites' Origin certificates.
  [[ "$parent" != "$1" && "$parent" = *.* && "$parent" != co.uk ]] || return 1
  printf '%s\n' "$parent"
}

san_covers() {
  local sans="$1" host="$2" parent
  grep -Fixq -- "$host" <<<"$sans" ||
    { parent="$(cert_wildcard_parent "$host")" && grep -Fixq -- "*.$parent" <<<"$sans"; }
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
  if ! san_covers "$sans" "$DOMAIN"; then
    CERT_ERROR="the certificate does not cover $DOMAIN in its DNS SANs"; return 1
  fi
  if ! openssl x509 -in "$crt" -noout -checkend 0 >/dev/null 2>&1; then
    CERT_ERROR="the certificate has expired ($(cert_enddate "$crt"))"; return 1
  fi

  if [ "$SITE_WWW" = 1 ] && ! san_covers "$sans" "$WWW_DOMAIN"; then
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
  # Local endpoints on TCP port $1. BSD netstat uses host.port instead of host:port.
  local port="$1" output
  if [ -n "${SS_BIN:-}" ] || have ss; then
    output="$("${SS_BIN:-ss}" -ltn)" || return 1
  elif have netstat; then
    output="$(netstat -an)" || return 1
    output="$(awk 'tolower($0) ~ /listen/' <<<"$output")"
  else
    return 1
  fi
  awk -v port="$port" '{
    for (i = 1; i <= NF; i++) if ($i ~ ("[:.]" port "$")) {
      sub("[.]" port "$", ":" port, $i)
      print $i
      break
    }
  }' <<<"$output"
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
  if [ "${SITE_SKIP_RESOURCE_CHECK:-0}" = "1" ]; then
    warn "resource check skipped (SITE_SKIP_RESOURCE_CHECK=1)"; return 0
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
