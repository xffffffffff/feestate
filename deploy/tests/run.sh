#!/usr/bin/env bash
# Tests for deploy/*.sh that need no Docker daemon and no real nginx.
# nginx, docker, curl and ss are replaced by small stubs; git and openssl are real.
# Covers the script logic of T1–T7 (deploy/README.md). It does NOT replace running
# T1, T2, T6–T9 on the real server: request-level nginx behaviour is not exercised here.
#
#   ./deploy/tests/run.sh
set -uo pipefail
export LC_ALL=C

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
W="$(mktemp -d)" || exit 2
# Use the physical fixture root even on hosts where TMPDIR is a symlink.
W="$(cd "$W" && pwd -P)" || exit 2
trap 'rm -rf "$W"' EXIT
PASS=0; FAIL=0
pass() { PASS=$((PASS + 1)); printf '  \033[32mpass\033[0m %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf '  \033[31mFAIL\033[0m %s\n' "$1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/         /' | tail -n 25; }
expect_rc() { # name want got output
  if [ "$3" = "$2" ]; then pass "$1 (exit $3)"; else fail "$1: exit $3, expected $2" "${4:-}"; fi
}
check() { # name condition...
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then pass "$name"; else fail "$name"; fi
}
omits() { ! grep -Fq -- "$1"; }

# ---------- stubs ----------
mkdir -p "$W/bin" "$W/docker"
cat >"$W/bin/nginx" <<'EOF'
#!/usr/bin/env bash
# Fake nginx: -t fails when a config contains "demo_broken" or the tree is marked broken.
config="$NGINX_ROOT/nginx.conf"; action=""
while [ $# -gt 0 ]; do
  case "$1" in
    -V) echo "configure arguments: --prefix=$NGINX_ROOT --conf-path=$NGINX_ROOT/nginx.conf" >&2; exit 0 ;;
    -c) config="$2"; shift ;;
    -t) action="t" ;;
    -T) action="T" ;;
    -s) action="s"; shift ;;
  esac
  shift
done
root="$(dirname "$config")"
files=("$config")
for ((i=0; i<${#files[@]}; i++)); do
  f="${files[i]}"
  [ -f "$f" ] || exit 1
  while IFS= read -r pattern; do
    [[ "$pattern" = /* ]] || pattern="$root/$pattern"
    case "$pattern" in
      *'*'*|*'?'*|*'['*) ;;
      *) [ -f "$pattern" ] || exit 1 ;;
    esac
    while IFS= read -r path; do
      for known in "${files[@]}"; do [ "$known" != "$path" ] || continue 2; done
      files+=("$path")
    done < <(compgen -G "$pattern" | sort)
  done < <(sed 's/#.*//' "$f" | awk 'BEGIN {RS=";"} /(^|[[:space:]{}])include[[:space:]]/ {
    sub(/^(.|\n)*include[[:space:]]+/, ""); sub(/[[:space:]]+$/, ""); print
  }')
done
bad() {
  if [ -e "$root/.baseline_broken" ]; then cat "$root/.baseline_broken" >&2; return 0; fi
  awk '/demo_broken/ {
    sub(/^[[:space:]]+/, ""); sub(/;.*/, "")
    printf "nginx: [emerg] unknown directive \"%s\" in %s:%d\n", $0, FILENAME, FNR
    broken=1; exit
  } END {exit !broken}' "${files[@]}" >&2
}
case "$action" in
  t) if bad; then echo "nginx: configuration file $config test failed" >&2; exit 1; fi; echo "syntax is ok" >&2 ;;
  T) bad && exit 1; for f in "${files[@]}"; do echo "# configuration file $f:"; cat "$f"; done ;;
  s) [ -z "${STUB_RELOAD_FAIL:-}" ] || exit 1
     echo reload >>"$root/.reloads"
     if [ -n "${STUB_EXIT_PID:-}" ]; then rm -f "$PROC_ROOT/$STUB_EXIT_PID/cmdline"; fi
     if [ -n "${STUB_FP_AFTER_RELOAD:-}" ]; then echo "$STUB_FP_AFTER_RELOAD" >"$STUB_SERVED_FP_FILE"; fi ;;
esac
EOF
cat >"$W/bin/docker" <<'EOF'
#!/usr/bin/env bash
# Fake docker: remembers images, the running tag and the API's release in $STUB_DOCKER.
S="$STUB_DOCKER"; mkdir -p "$S/images"
web="$SITE_SLUG-web"; api="$SITE_SLUG-api"
owner="$S/$SITE_SLUG.owner"
running="$S/$SITE_SLUG.running"
api_running="$S/$SITE_SLUG.api-running"
echo "$*" >>"$S/calls"
args="$*"
case "$1" in
  info) exit 0 ;;
  ps) [ ! -f "$owner" ] || printf '%s\n' "$web" "$api"; exit 0 ;;
  port)
    case "$2:$3" in
      "$web:8080/tcp") [ -f "$running" ] && cat "$S/$SITE_SLUG.web-port" ;;
      "$api:8787/tcp") [ -f "$api_running" ] && echo "${STUB_API_BIND:-127.0.0.1}:$SITE_API_PORT" ;;
      *) exit 1 ;;
    esac ;;
  tag) touch "$S/images/${3//:/_}"; exit 0 ;;
  rmi) rm -f "$S/images/${2//:/_}"; exit 0 ;;
  images) for f in "$S/images/${2}_"*; do [ -e "$f" ] && echo "${f##*_}"; done; exit 0 ;;
  image)
    ref="${!#}"
    [ -e "$S/images/${ref//:/_}" ] || exit 1
    if [ "$3" = -f ]; then echo true; fi ;;
  inspect)
    case "${!#}" in "$web") tagfile="$running" ;; "$api") tagfile="$api_running" ;; *) exit 1 ;; esac
    [ -f "$tagfile" ] || exit 1
    case "$args" in
      *working_dir*) cat "$owner" ;;
      *Config.Image*) echo "${!#}:$(cat "$tagfile")" ;;
      *State.Running*) echo true ;;
      *Health.Status*) if [ -e "$S/unhealthy" ] || { [ -e "$S/api_unhealthy" ] && [ "${!#}" = "$api" ]; }; then echo unhealthy; else echo healthy; fi ;;
    esac ;;
  compose)
    shift
    [ "$1" != version ] || exit 0
    [ "$1 $2 $3 $4 $5 $6" = "-p $SITE_SLUG --env-file .env -f docker-compose.yml" ] || exit 1
    shift 6
    echo "$1 ${SITE_WEB_BIND:-}" >>"$S/$SITE_SLUG.compose-bind"
    case "$1" in
      build)
        echo "${SITE_WEB_BIND:-}" >"$S/$SITE_SLUG.build-bind"
        [ ! -e "$SITE_WEB_CONTEXT/nested/.env.local" ] && [ ! -e "$SITE_WEB_CONTEXT/ignored.secret" ] || exit 1
        [ -f "$SITE_WEB_CONTEXT/Dockerfile" ] && [ -f "$SITE_WEB_CONTEXT/.dockerignore" ] || exit 1
        [ ! -e "$SITE_WEB_CONTEXT/.env" ] && [ ! -e "$SITE_WEB_CONTEXT/server" ] || exit 1
        [ "$(tail -n 1 "$SITE_WEB_CONTEXT/.dockerignore")" = '!.env.production' ] || exit 1
        cp "$SITE_WEB_CONTEXT/.env.production" "$S/$SITE_SLUG.public" || exit 1
        if [ -n "${STUB_INDEX_FILE:-}" ]; then
          cp "$SITE_WEB_CONTEXT/public/$STUB_INDEX_FILE.txt" "$S/index-file" || exit 1
        fi
        if [ -n "${STUB_BUILD_SOURCE:-}" ]; then
          grep -Fxq "$STUB_BUILD_SOURCE" "$SITE_WEB_CONTEXT/file.txt" || exit 1
          grep -Fxq "$STUB_BUILD_SOURCE" server/version || exit 1
        fi
        [ -e "$S/fail_build" ] && exit 1
        echo x >>"$S/builds"
        touch "$S/images/${web}_$SITE_TAG" "$S/images/${api}_$SITE_TAG" ;;
      up)
        [ -n "${SITE_TAG:-}" ] || exit 1
        shift
        services="" force=no
        for arg in "$@"; do
          case "$arg" in
            --force-recreate) force=yes ;;
            -d|--no-build) ;;
            web|api) services="$services $arg" ;;
            *) exit 1 ;;
          esac
        done
        services="${services:- web api}"
        for service in $services; do [ -f "$S/images/${SITE_SLUG}-${service}_$SITE_TAG" ] || exit 1; done
        echo "$SITE_TAG force=$force$services" >>"$S/up"
        if [ -e "$S/fail_up_once" ]; then
          rm -f "$S/fail_up_once"
          cat .env >&2  # Even an exceptionally noisy Compose failure must be contained.
          exit 1
        fi
        if [[ "$services" = *" web"* ]]; then
          echo "$SITE_TAG" >"$running"
          echo "${SITE_WEB_BIND:-}:$SITE_PORT" >"$S/$SITE_SLUG.web-port"
        fi
        if [[ "$services" = *" api"* ]]; then
          echo "$SITE_TAG" >"$api_running"
          if grep -Fxq '      SITE_RELEASE: ${SITE_TAG:-}' docker-compose.yml; then
            echo "$SITE_TAG" >"$S/$SITE_SLUG.api-release"
          fi
        fi
        echo "$SITE_SLUG|$PWD" >"$owner"; touch "$S/$SITE_SLUG-data" ;;
      ps)
        [ "$*" = "ps --all --format {{.Service}} {{.State}} web api" ] || exit 1
        [ ! -f "$running" ] || echo 'web running'
        [ ! -f "$api_running" ] || echo 'api running' ;;
      exec)
        case "$*" in
          'exec -T api df -Pk /data') printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\nfixture 800 300 500 38%% /data\n' ;;
          'exec -T api find /data/backups -mindepth 1 -maxdepth 1 -type d')
            [ -n "${STUB_API_BACKUP:-}" ] || exit 1
            printf '/data/backups/%s\n' "$STUB_API_BACKUP" ;;
          *) exit 1 ;;
        esac ;;
      down) rm -f "$running" "$api_running" "$S/$SITE_SLUG.api-release" "$owner" ;;
      *) exit 1 ;;
    esac ;;
  volume)
    case "$2" in
      inspect)
        [ -e "$S/${!#}" ] || exit 1
        if [ "${3:-}" = --format ] && [ "${4:-}" = '{{.Mountpoint}}' ]; then
          printf '%s\n' "${STUB_DATA_MOUNTPOINT:-$S/volume}"
        else
          echo "$SITE_SLUG"
        fi ;;
      rm) [ "$3" = "$SITE_SLUG-data" ] && rm -f "$S/$3" ;;
    esac ;;
  exec)
    # Only the Google read check runs plain docker exec. It fails when the API cannot read.
    [ "$2" = "$api" ] && [ -f "$api_running" ] && [ "$3 $4" = "node -e" ] || exit 1
    [ ! -e "$S/api_cannot_read" ] ;;
  *) exit 1 ;;
esac
EOF
cat >"$W/bin/curl" <<'EOF'
#!/usr/bin/env bash
# Fake curl for smoke tests: answers what smoke.txt expects, unless told to fail.
url="${!#}"; hostpath="${url#*://}"; path="/${hostpath#*/}"
if [[ "$url" = https://* ]]; then
  host="${hostpath%%/*}"; output=""; resolve=""
  while [ "$#" -gt 1 ]; do
    case "$1" in
      -o) output="$2"; shift ;;
      --resolve) resolve="$2"; shift ;;
    esac
    shift
  done
  [ "$resolve" = "$host:443:127.0.0.1" ] || exit 1
  if [ "$path" = /api/health ]; then
    healthy='{"ok":true}'
    printf '%s' "${STUB_HEALTH_BODY-$healthy}" >"$output"
    printf '%s' "${STUB_HTTPS_HEALTH_CODE:-200}"
  else
    printf '%s' "${STUB_HTTPS_ROOT_CODE:-200}"
  fi
  exit 0
fi
echo "$url" >>"$STUB_DOCKER/smoke-urls"
if [ -e "$STUB_DOCKER/fail_smoke" ] && [ "$path" = "/" ]; then printf 500; exit 0; fi
if [ -e "$STUB_DOCKER/api_fail_smoke" ] && [ "$path" = "/api/health" ]; then printf 500; exit 0; fi
code="$(awk -v p="$path" '$1 == p { print $2 }' "$STUB_SMOKE" "$STUB_SMOKE_API")"
printf '%s' "${code:-404}"
EOF
cat >"$W/bin/ss" <<'EOF'
#!/usr/bin/env bash
case "$1" in
  -ltnpH|-ltnp)
    [ -z "${STUB_SS_PROC_FAIL:-}" ] || exit 1
    [ -z "${STUB_SS_LISTENERS:-}" ] || printf '%s\n' "$STUB_SS_LISTENERS" ;;
esac
[ -n "${STUB_SS_BUSY:-}" ] && echo "LISTEN 0 511 ${STUB_SS_BIND:-127.0.0.1}:$STUB_SS_BUSY 0.0.0.0:*"
[ -n "${STUB_SS_EXTRA:-}" ] && echo "LISTEN 0 511 $STUB_SS_EXTRA 0.0.0.0:*"
exit 0
EOF
cat >"$W/bin/signal" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$STUB_DOCKER/signals"
EOF
chmod +x "$W/bin/"*

# ---------- certificates ----------
mkcert() { # name days san [keyfile]
  local name="$1" days="$2" san="$3" key="${4:-$W/certs/$1.key}"
  [ -f "$key" ] || openssl genrsa -out "$key" 2048 >/dev/null 2>&1
  cat >"$W/certs/$name.cnf" <<EOF
[req]
distinguished_name=dn
x509_extensions=v3
prompt=no
[dn]
O=CloudFlare, Inc.
CN=CloudFlare Origin Certificate
[v3]
subjectAltName=$san
EOF
  openssl req -new -x509 -key "$key" -days "$days" -config "$W/certs/$name.cnf" -out "$W/certs/$name.pem" >/dev/null 2>&1
}
mkdir -p "$W/certs"
mkcert good 365 "DNS:demo.example,DNS:*.demo.example"
mkcert wildcard 365 "DNS:*.demo.example"
mkcert soon 10 "DNS:demo.example,DNS:*.demo.example"
mkcert nowww 365 "DNS:demo.example"
mkcert parent 365 "DNS:*.windx.co.uk"
mkcert broad 365 "DNS:*.co.uk"
mkcert www_parent 365 "DNS:*.windx.co.uk,DNS:*.centre.windx.co.uk"
mkcert exact_host 365 "DNS:centre.windx.co.uk"
# An already-expired certificate needs explicit dates, which only `openssl ca` accepts everywhere.
mkexpired() {
  local d="$W/certs/ca"
  mkdir -p "$d/new"; : >"$d/index.txt"; echo 01 >"$d/serial"
  openssl genrsa -out "$W/certs/expired.key" 2048 >/dev/null 2>&1
  cat >"$d/ca.cnf" <<EOF
[ca]
default_ca=x
[x]
database=$d/index.txt
new_certs_dir=$d/new
serial=$d/serial
default_md=sha256
policy=pol
[pol]
organizationName=optional
commonName=supplied
[req]
distinguished_name=dn
prompt=no
[dn]
O=CloudFlare, Inc.
CN=CloudFlare Origin Certificate
[v3]
subjectAltName=DNS:demo.example,DNS:*.demo.example
EOF
  openssl req -new -key "$W/certs/expired.key" -config "$d/ca.cnf" -out "$d/expired.csr" >/dev/null 2>&1
  openssl ca -selfsign -batch -notext -config "$d/ca.cnf" -keyfile "$W/certs/expired.key" -in "$d/expired.csr" \
    -startdate 20200101000000Z -enddate 20200201000000Z -extensions v3 -out "$W/certs/expired.pem" >/dev/null 2>&1
}
mkexpired
openssl genrsa -out "$W/certs/other.key" 2048 >/dev/null 2>&1
openssl rsa -in "$W/certs/good.key" -aes256 -passout pass:secret -out "$W/certs/encrypted.key" >/dev/null 2>&1
cat "$W/certs/good.pem" "$W/certs/good.key" >"$W/certs/paste-good"
cat "$W/certs/good.pem" "$W/certs/other.key" >"$W/certs/paste-mismatch"
cat "$W/certs/wildcard.pem" "$W/certs/wildcard.key" >"$W/certs/paste-wildcard"
cat "$W/certs/soon.pem" "$W/certs/soon.key" >"$W/certs/paste-soon"
cat "$W/certs/nowww.pem" "$W/certs/nowww.key" >"$W/certs/paste-nowww"
cat "$W/certs/expired.pem" "$W/certs/expired.key" >"$W/certs/paste-expired"
cat "$W/certs/good.pem" "$W/certs/encrypted.key" >"$W/certs/paste-encrypted"
sed 's/$/\r/' "$W/certs/paste-good" | tr -d '\000' >"$W/certs/paste-crlf"
printf '\r\n' | cat - "$W/certs/paste-crlf" >"$W/certs/paste-crlf2" && mv "$W/certs/paste-crlf2" "$W/certs/paste-crlf"
printf 'hello\nthis is not a certificate\n-----BEGIN NONSENSE-----\nabc\n' >"$W/certs/paste-garbage"
cat "$W/certs/good.key" "$W/certs/good.pem" >"$W/certs/paste-keyfirst"
if openssl x509 -in "$W/certs/expired.pem" -noout -checkend 0 >/dev/null 2>&1; then echo "fixture problem: could not create an expired certificate" >&2; exit 2; fi

# Optional fixture-only VCS for environments where invoking Git is prohibited.
if [ "${SITE_TEST_STUB_VCS:-0}" = 1 ]; then
  mkdir -p "$W/vcs-bin"
  cp "$SRC/deploy/tests/vcs-stub.py" "$W/vcs-bin/git"
  chmod +x "$W/vcs-bin/git"
  export SITE_VCS_FIXTURES="$W"
  export PATH="$W/vcs-bin:$PATH"
fi

# ---------- a git origin and a "server" checkout ----------
git init -q --bare "$W/origin.git"
git clone -q "$W/origin.git" "$W/dev" 2>/dev/null
mkdir -p "$W/dev/deploy"
cp -R "$SRC/deploy/lib.sh" "$SRC/deploy/install.sh" "$SRC/deploy/update.sh" "$SRC/deploy/uninstall.sh" "$SRC/deploy/smoke.txt" "$SRC/deploy/smoke-api.txt" "$SRC/deploy/nginx" "$W/dev/deploy/"
cp "$SRC/deploy/build.sh" "$SRC/deploy/dotenv.awk" "$SRC/deploy/PROTOCOL" "$W/dev/deploy/"
cp "$SRC/deploy/templates/"{docker-compose.yml,Dockerfile,.dockerignore} "$W/dev/"
mkdir "$W/dev/server" "$W/dev/nested"
echo 'PRIVATE_VALUE=tracked-dotenv-canary' >"$W/dev/nested/.env.local"
cp "$SRC/deploy/templates/server.Dockerfile" "$W/dev/server/Dockerfile"
printf '.env.production\nignored.secret\n' >"$W/dev/.gitignore"
gitdev() { git -C "$W/dev" -c user.name=test -c user.email=test@example.invalid "$@"; }
gitdev add -A && gitdev commit -q -m "first" && gitdev branch -M main && gitdev push -q origin main 2>/dev/null
git clone -q -b main "$W/origin.git" "$W/server" 2>/dev/null
REPO="$W/server"

# Replace optional settings while keeping the required identity in the shared .env.
write_env() {
  local extra
  extra="$(cat)"
  {
    printf 'SITE_SLUG=%s\nSITE_DOMAIN=%s\nSITE_DIR=%s\n' "${slug:-demo}" "${domain:-demo.example}" "$REPO"
    printf 'SITE_PORT=%s\nSITE_API_PORT=%s\nSITE_BRANCH=main\nSITE_KEEP_IMAGES=3\n' "${web_port:-18080}" "${api_port:-18081}"
    if ! printf '%s\n' "$extra" | grep -q '^SITE_REAL_IP='; then echo SITE_REAL_IP=0; fi
    printf '%s\n' "$extra"
  } >"$REPO/.env"
  chmod 600 "$REPO/.env"
}
write_env </dev/null

new_tree() { # layout: confd | debian
  rm -rf "$W/nginx"; mkdir -p "$W/nginx/conf.d"
  if [ "$1" = "debian" ]; then
    mkdir -p "$W/nginx/sites-available" "$W/nginx/sites-enabled"
    printf 'events {}\nhttp {\n    add_header X-Global "1";\n    include %s/sites-enabled/*;\n}\n' "$W/nginx" >"$W/nginx/nginx.conf"
    printf 'server {\n    listen 443 ssl default_server;\n    listen [::]:443 ssl default_server;\n    server_name other.example;\n}\n' >"$W/nginx/sites-available/other"
    ln -s "$W/nginx/sites-available/other" "$W/nginx/sites-enabled/other"
  else
    printf 'events {}\nhttp {\n    include %s/conf.d/*.conf;\n}\n' "$W/nginx" >"$W/nginx/nginx.conf"
    printf 'server {\n    listen 443 ssl default_server;\n    server_name other.example;\n}\n' >"$W/nginx/conf.d/other.conf"
  fi
}
reset_all() { new_tree "${1:-confd}"; rm -rf "$W/cert" "$W/docker" "$REPO/.deploy"; mkdir -p "$W/docker"; }
reloads() { local file="${1:-$W/nginx}/.reloads"; [ -f "$file" ] && wc -l <"$file" | tr -d ' ' || echo 0; }
tree_hash() { (cd "${1:-$W/nginx}" && find . -type f ! -name '.reloads' -exec shasum {} + | sort | shasum | cut -d' ' -f1); }

run() { # run <script> [args...]   (stdin: /dev/null unless caller redirects)
  local script="$1"; shift
  env PATH="$W/bin:$PATH" SITE_TEST_MODE=1 SITE_TEST_ROOT="$W" NGINX_ROOT="$W/nginx" CERT_DIR="$W/cert/${domain:-demo.example}" \
      NGINX_BIN="$W/bin/nginx" DOCKER_BIN="$W/bin/docker" CURL_BIN="$W/bin/curl" SS_BIN="$W/bin/ss" \
      PROC_ROOT="$W/proc" KILL_BIN="$W/bin/signal" \
      STUB_DOCKER="$W/docker" STUB_SMOKE="$REPO/deploy/smoke.txt" STUB_SMOKE_API="$REPO/deploy/smoke-api.txt" \
      "$REPO/deploy/$script" "$@" </dev/null 2>&1
}
head_tag() { git -C "$REPO" rev-parse --short=12 HEAD; }

echo "Hub LAN settings, port ownership and release smoke tests"
reset_all
write_env <<<"HUB_LAN_ADDRESS=192.168.1.5"
before="$(tree_hash "$W")"
out="$(run update.sh)"; rc=$?
expect_rc "LAN mode requires a hub" 2 "$rc" "$out"
check "role error names the required setting" grep -Fq 'SITE_KIT_ROLE=hub' <<<"$out"
check "refusing LAN on a site changes nothing" test "$before" = "$(tree_hash "$W")"
for address in 8.8.8.8 127.0.0.1 192.168.01.5 192.168.1 10.1.2.256 172.15.0.1 172.32.0.1 10.0.0.1. ::ffff:10.0.0.1; do
  printf 'SITE_KIT_ROLE=hub\nHUB_LAN_ADDRESS=%s\n' "$address" | write_env
  out="$(run update.sh)"; rc=$?
  expect_rc "invalid HUB_LAN_ADDRESS $address" 2 "$rc" "$out"
done
check "invalid addresses never reach Docker" test ! -e "$W/docker/calls"
check "invalid addresses write no release state" test ! -e "$REPO/.deploy"
for address in 10.0.0.1 172.16.0.1 172.31.255.255 192.168.1.5; do
  printf 'SITE_KIT_ROLE=hub\nHUB_LAN_ADDRESS="%s"\nSITE_WEB_BIND=0.0.0.0\n' "$address" | write_env
  out="$(run install.sh)"; rc=$?
  expect_rc "install refuses LAN mode on $address" 2 "$rc" "$out"
  check "LAN install explains how to release" grep -Fq 'LAN mode needs no host nginx or certificate. Run ./deploy/update.sh instead.' <<<"$out"
done
check "LAN install never starts preflight" test ! -e "$W/docker/calls"
out="$(run update.sh)"; rc=$?
expect_rc "LAN hub releases without host nginx setup" 0 "$rc" "$out"
check "build receives the validated web bind" grep -Fxq '192.168.1.5' "$W/docker/demo.build-bind"
check "compose up receives the validated web bind" grep -Fxq '192.168.1.5:18080' "$W/docker/demo.web-port"
check "web smoke uses LAN" grep -Fxq 'http://192.168.1.5:18080/' "$W/docker/smoke-urls"
check "API smoke stays on loopback" grep -Fxq 'http://127.0.0.1:18081/api/health' "$W/docker/smoke-urls"
out="$(STUB_SS_BIND=192.168.1.5 STUB_SS_BUSY=18080 run update.sh)"; rc=$?
expect_rc "accept the running hub's LAN web port" 0 "$rc" "$out"
check "unchanged mapping keeps the fast path" grep -Fq 'Nothing to do' <<<"$out"
out="$(STUB_SS_BUSY=18081 run update.sh)"; rc=$?
expect_rc "accept the running hub's loopback API port" 0 "$rc" "$out"
out="$(STUB_API_BIND=10.0.0.1 STUB_SS_BIND=10.0.0.1 STUB_SS_BUSY=18081 run update.sh)"; rc=$?
expect_rc "accept the API container's port at a previous address" 0 "$rc" "$out"

old_bind=192.168.1.5
cp "$REPO/.deploy/state" "$W/state-before-rebind"
for bind in 127.0.0.1 192.168.1.5 192.168.1.6; do
  if [ "$bind" = 127.0.0.1 ]; then
    write_env <<<"SITE_KIT_ROLE=hub"
  else
    printf 'SITE_KIT_ROLE=hub\nHUB_LAN_ADDRESS=%s\n' "$bind" | write_env
  fi
  : >"$W/docker/up"; : >"$W/docker/smoke-urls"
  out="$(STUB_SS_BIND="$old_bind" STUB_SS_BUSY=18080 run update.sh)"; rc=$?
  expect_rc "move running hub from $old_bind to $bind without a new commit" 0 "$rc" "$out"
  check "address change reported" grep -Fq 'web address changed' <<<"$out"
  check "recreate both containers at the running tag" test "$(cat "$W/docker/up")" = "$(head_tag) force=yes web api"
  check "publish the new web address" grep -Fxq "$bind:18080" "$W/docker/demo.web-port"
  check "smoke the new web address" grep -Fxq "http://$bind:18080/" "$W/docker/smoke-urls"
  check "smoke API on loopback after moving web" grep -Fxq 'http://127.0.0.1:18081/api/health' "$W/docker/smoke-urls"
  old_bind="$bind"
done
check "address changes reuse the images" test "$(wc -l <"$W/docker/builds")" -eq 1
check "address changes preserve release and rollback state" cmp "$W/state-before-rebind" "$REPO/.deploy/state"
write_env <<<"SITE_KIT_ROLE=hub"
out="$(STUB_SS_BIND=192.168.1.6 STUB_SS_BUSY=18080 STUB_SS_EXTRA=127.0.0.1:18080 run update.sh)"; rc=$?
expect_rc "the old web bind cannot hide another listener on the destination" 4 "$rc" "$out"
web_port=18082 write_env <<<"SITE_KIT_ROLE=hub"
out="$(STUB_SS_BUSY=18082 run update.sh)"; rc=$?
expect_rc "another process owns the requested web port" 4 "$rc" "$out"
check "port conflict leaves the running hub alone" grep -Fxq '192.168.1.6:18080' "$W/docker/demo.web-port"
reset_all
write_env <<<"SITE_WEB_BIND=0.0.0.0"
out="$(SITE_WEB_BIND=10.1.1.1 run update.sh)"; rc=$?
expect_rc "release a site with an untrusted bind setting" 0 "$rc" "$out"
check "site ignores both .env and inherited SITE_WEB_BIND" grep -Fxq '127.0.0.1:18080' "$W/docker/demo.web-port"
check "site smoke stays on loopback" grep -Fxq 'http://127.0.0.1:18080/' "$W/docker/smoke-urls"
write_env </dev/null

echo "T0  --check is read-only"
reset_all; before="$(tree_hash)"
out="$(run install.sh --check)"; rc=$?
expect_rc "--check passes on a clean host" 0 "$rc" "$out"
check "clean conf.d glob needs no warning" omits 'does not list this site' <<<"$out"
check "clean conf.d glob needs no include hint" omits "include $W/nginx/conf.d/demo.conf;" <<<"$out"
check "--check changed nothing" [ "$before" = "$(tree_hash)" ]
check "--check wrote no certificate" [ ! -e "$W/cert" ]

echo "T1  fresh install, certificate pasted"
reset_all
out="$(SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "install" 0 "$rc" "$out"
check "nginx config written" [ -f "$W/nginx/conf.d/demo.conf" ]
check "config has no unrendered placeholder" bash -c "! grep -q '__' '$W/nginx/conf.d/demo.conf'"
check "no IPv6 listener when the host has none" bash -c "! grep -q '\[::\]' '$W/nginx/conf.d/demo.conf'"
check "proxies to loopback:18080" grep -q 'proxy_pass http://127.0.0.1:18080;' "$W/nginx/conf.d/demo.conf"
check "API proxies to loopback:18081" grep -q 'proxy_pass http://127.0.0.1:18081;' "$W/nginx/conf.d/demo.conf"
check "API location precedes root location" bash -c "[ \"\$(grep -n 'location /api/' '$W/nginx/conf.d/demo.conf' | cut -d: -f1)\" -lt \"\$(grep -n 'location / {' '$W/nginx/conf.d/demo.conf' | cut -d: -f1)\" ]"
check "no default_server / http2 in our config" bash -c "! grep -v '^#' '$W/nginx/conf.d/demo.conf' | grep -Eq 'default_server|http2|ssl_protocols'"
check "private key is 0600" bash -c "[ \"\$(stat -c '%a' '$W/cert/demo.example/origin.key' 2>/dev/null || stat -f '%Lp' '$W/cert/demo.example/origin.key')\" = 600 ]"
check "nginx reloaded exactly once" [ "$(reloads)" = "1" ]
check "container runs the HEAD image" [ "$(cat "$W/docker/demo.running" 2>/dev/null)" = "$(head_tag)" ]
check "initial API release matches the image tag" [ "$(cat "$W/docker/demo.api-release" 2>/dev/null)" = "$(head_tag)" ]
check "state file written" grep -q "current_tag=$(head_tag)" "$REPO/.deploy/state"
check "private key never printed" bash -c "! printf '%s' \"\$1\" | grep -q 'PRIVATE KEY'" _ "$out"
check "other site's config untouched" grep -q 'server_name other.example' "$W/nginx/conf.d/other.conf"

echo "T1b  optional origin settings stay off by default"
conf="$W/nginx/conf.d/demo.conf"
sed -e "s|$W/cert/demo.example/origin.pem|__CERT__|g" \
    -e "s|$W/cert/demo.example/origin.key|__KEY__|g" \
    "$conf" >"$W/rendered-normalized.conf"
check "default config is byte-for-byte the old render" cmp -s "$W/rendered-normalized.conf" "$SRC/deploy/tests/fixtures/site.conf.confd.baseline"
check "real-IP directives absent by default" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$conf'"
check "AOP directives absent by default" bash -c "! grep -Eq 'ssl_client_certificate|ssl_verify_client' '$conf'"

echo "T1c  real client IP is opt-in and server-local"
printf 'SITE_REAL_IP=1\n' | write_env
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "real-IP refresh" 0 "$rc" "$out"
check "all Cloudflare CIDRs appear in each of our three servers" [ "$(grep -c '^[[:space:]]*set_real_ip_from ' "$conf")" = "$(($(grep -cv '^#' "$REPO/deploy/nginx/cloudflare-ips.txt") * 3))" ]
check "CF-Connecting-IP appears in each of our three servers" [ "$(grep -c 'real_ip_header CF-Connecting-IP;' "$conf")" = "3" ]
check "other site's config has no real-IP directives" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$W/nginx/conf.d/other.conf'"
check "shared nginx.conf has no real-IP directives" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$W/nginx/nginx.conf'"
check "IPv6 trust range is retained without an IPv6 listener" grep -q 'set_real_ip_from 2400:cb00::/32;' "$conf"
printf 'SITE_REAL_IP=0\n' | write_env
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "real-IP disabled again" 0 "$rc" "$out"
check "real-IP directives removed" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$conf'"

echo "T1d  Authenticated Origin Pulls is opt-in"
printf 'SITE_AOP_CA=%s\n' "$W/certs/good.pem" | write_env
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "valid AOP CA refresh" 0 "$rc" "$out"
check "both TLS servers require client certificates" [ "$(grep -c "ssl_client_certificate $W/certs/good.pem;" "$conf")" = "2" ]
check "both TLS servers enable client verification" [ "$(grep -c 'ssl_verify_client on;' "$conf")" = "2" ]
check "HTTP server has no AOP directives" [ "$(sed -n '1,/^}/p' "$conf" | grep -Ec 'ssl_client_certificate|ssl_verify_client' || true)" = "0" ]
check "other site's config has no AOP directives" bash -c "! grep -Eq 'ssl_client_certificate|ssl_verify_client' '$W/nginx/conf.d/other.conf'"
before="$(tree_hash)"; reload_before="$(reloads)"
printf 'SITE_AOP_CA=%s\n' "$W/certs/missing.pem" | write_env
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "missing AOP CA" 3 "$rc" "$out"
check "missing AOP CA changes no nginx file" [ "$before" = "$(tree_hash)" ]
check "missing AOP CA does not reload" [ "$reload_before" = "$(reloads)" ]
printf 'not a certificate\n' >"$W/certs/garbage.pem"
printf 'SITE_AOP_CA=%s\n' "$W/certs/garbage.pem" | write_env
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "garbage AOP CA" 3 "$rc" "$out"
check "garbage AOP CA changes no nginx file" [ "$before" = "$(tree_hash)" ]
check "garbage AOP CA does not reload" [ "$reload_before" = "$(reloads)" ]
write_env </dev/null
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "AOP disabled again" 0 "$rc" "$out"
check "AOP directives removed" bash -c "! grep -Eq 'ssl_client_certificate|ssl_verify_client' '$conf'"

echo "T2  second run is idempotent"
reload_before="$(reloads)"
out="$(run install.sh)"; rc=$?
expect_rc "re-run" 0 "$rc" "$out"
check "no second reload" [ "$(reloads)" = "$reload_before" ]
check "no rebuild" [ "$(wc -l <"$W/docker/builds" | tr -d ' ')" = "1" ]
check "certificate kept (no backup made)" bash -c "! ls '$W/cert/demo.example' | grep -q bak"

echo "T2b Debian layout with IPv6"
reset_all debian
out="$(run install.sh --check)"; rc=$?
expect_rc "clean Debian preflight" 0 "$rc" "$out"
check "clean Debian glob needs no warning" omits 'does not list this site' <<<"$out"
check "clean Debian glob needs no include hint" omits "include $W/nginx/sites-enabled/demo.conf;" <<<"$out"
out="$(SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "install on sites-available layout" 0 "$rc" "$out"
check "symlink in sites-enabled" [ -L "$W/nginx/sites-enabled/demo.conf" ]
check "IPv6 listeners added" grep -q 'listen \[::\]:443 ssl;' "$W/nginx/sites-available/demo.conf"
check "inherited http-level directive reported" bash -c "printf '%s' \"\$1\" | grep -q 'X-Global'" _ "$out"
printf 'events {}\nhttp { include %s/sites-enabled/other; }\n' "$W/nginx" >"$W/nginx/nginx.conf"
out="$(run install.sh --check)"; rc=$?
expect_rc "existing Debian site excluded by the include pattern" 0 "$rc" "$out"
check "excluded site file triggers warning" grep -Fq 'does not list this site' <<<"$out"
check "excluded site file gets its exact include hint" grep -Fq "include $W/nginx/sites-enabled/demo.conf;" <<<"$out"

echo "T3  certificate problems"
t3() { # name paste-file want-rc
  reset_all
  out="$(SITE_PASTE_SRC="$W/certs/$2" run install.sh)"; rc=$?
  expect_rc "$1" "$3" "$rc" "$out"
  if [ "$3" != "0" ]; then
    check "$1: nothing left in the cert dir" bash -c "[ ! -d '$W/cert/demo.example' ] || [ -z \"\$(ls -A '$W/cert/demo.example')\" ]"
    check "$1: no nginx config written" [ ! -e "$W/nginx/conf.d/demo.conf" ]
  fi
}
t3 "key does not match" paste-mismatch 3
t3 "wildcard only, bare domain not covered" paste-wildcard 3
t3 "expired" paste-expired 3
t3 "garbage input" paste-garbage 3
t3 "passphrase-protected key" paste-encrypted 3
t3 "key pasted before the certificate" paste-keyfirst 3
t3 "CRLF line endings accepted" paste-crlf 0
t3 "expires within 30 days: warning only" paste-soon 0
check "30-day warning shown" bash -c "printf '%s' \"\$1\" | grep -q 'expires within 30 days'" _ "$out"
t3 "www not covered: warning only" paste-nowww 0
check "www warning shown" bash -c "printf '%s' \"\$1\" | grep -q '526'" _ "$out"
reset_all
out="$(run install.sh)"; rc=$?
expect_rc "no terminal and no certificate" 3 "$rc" "$out"
reset_all
out="$(run install.sh --cert-file "$W/certs/good.pem" --key-file "$W/certs/good.key")"; rc=$?
expect_rc "--cert-file/--key-file" 0 "$rc" "$out"
reset_all
out="$(run install.sh --cert-file "$W/certs/good.pem" --key-file "$W/certs/other.key")"; rc=$?
expect_rc "--cert-file with the wrong key" 3 "$rc" "$out"

echo "T4  conflicts"
reset_all
printf 'server {\n    listen 443 ssl;\n    server_name old.example demo.example;\n}\n' >"$W/nginx/conf.d/legacy.conf"
before="$(tree_hash)"
out="$(SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "server_name already in use" 4 "$rc" "$out"
check "conflict location reported" bash -c "printf '%s' \"\$1\" | grep -q 'legacy.conf:3'" _ "$out"
check "nothing changed" [ "$before" = "$(tree_hash)" ]
reset_all; before="$(tree_hash)"
out="$(STUB_SS_BUSY=18080 SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "port taken by something else" 4 "$rc" "$out"
check "nothing changed" [ "$before" = "$(tree_hash)" ]
reset_all; before="$(tree_hash)"
out="$(STUB_SS_BUSY=18081 SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "API port taken by something else" 4 "$rc" "$out"
check "API port conflict changes nothing" [ "$before" = "$(tree_hash)" ]
reset_all
printf 'STRIPE_SECRET_KEY=sk_fake\n' | write_env; chmod 644 "$REPO/.env"
out="$(run install.sh --check)"; rc=$?
expect_rc "readable secret .env refused" 2 "$rc" "$out"
check "permission fix shown" bash -c "printf '%s' \"\$1\" | grep -q 'chmod 600'" _ "$out"
chmod 600 "$REPO/.env"
out="$(run install.sh --check)"; rc=$?
expect_rc "missing Resend warning is nonfatal" 0 "$rc" "$out"
check "missing Resend warning shown" bash -c "printf '%s' \"\$1\" | grep -q 'buyers will not be able to restore purchases on another device'" _ "$out"
check "Cloudflare rate-limit warning shown" bash -c "printf '%s' \"\$1\" | grep -q 'buyers behind the same Cloudflare edge share API rate limits'" _ "$out"
printf 'STRIPE_SECRET_KEY=sk_fake\nRESEND_API_KEY=re_fake\nSITE_REAL_IP=1\n' | write_env
out="$(run install.sh --check)"; rc=$?
expect_rc "real IP configured with payment secrets" 0 "$rc" "$out"
check "Cloudflare rate-limit warning cleared" bash -c "! printf '%s' \"\$1\" | grep -q 'buyers behind the same Cloudflare edge share API rate limits'" _ "$out"
write_env </dev/null
reset_all
cert_error="nginx: [emerg] cannot load certificate \"$W/cert/demo.example/origin.pem\": PEM_read_bio_X509_AUX() failed"
printf '%s\n' "$cert_error" \
  "nginx: [emerg] cannot load certificate \"$W/cert/demo.example-other/tenant-cert-canary.pem\"" >"$W/nginx/.baseline_broken"
out="$(SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "nginx baseline already broken" 2 "$rc" "$out"
check "our certificate error is shown without a file:line" grep -Fq "$cert_error" <<<"$out"
check "unlocated error for a sibling certificate directory is private" omits 'tenant-cert-canary' <<<"$out"
reset_all
printf 'demo_broken_tenant_canary;\n' >"$W/nginx/conf.d/other.conf"
out="$(run install.sh --check)"; rc=$?
expect_rc "another tenant's broken directive fails preflight" 2 "$rc" "$out"
check "only the foreign source location is printed" grep -Fxq "        $W/nginx/conf.d/other.conf:1" <<<"$out"
check "foreign directive text is private" omits 'demo_broken_tenant_canary' <<<"$out"
printf -v rerun ' %q' "$W/bin/nginx" -t -c "$W/nginx/nginx.conf"
check "nginx error gives the full rerun command" grep -Fq "sudo$rerun" <<<"$out"
check "unlocated nginx summary is omitted" omits 'test failed' <<<"$out"

echo "T5  our config breaks nginx -t"
reset_all
sed 's/proxy_read_timeout 30s;/demo_broken;/' "$REPO/deploy/nginx/site.conf.template" >"$W/broken.template"
out="$(SITE_NGINX_TEMPLATE="$W/broken.template" SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "broken template" 5 "$rc" "$out"
check "rendered config error shows the full reason and location" grep -Fq "nginx: [emerg] unknown directive \"demo_broken\" in $W/nginx/conf.d/demo.conf:" <<<"$out"
check "our config removed again" [ ! -e "$W/nginx/conf.d/demo.conf" ]
check "nginx -t passes afterwards" "$W/bin/nginx" -c "$W/nginx/nginx.conf" -t
check "nginx never reloaded" [ "$(reloads)" = "0" ]
check "no container started" [ ! -e "$W/docker/demo.running" ]

echo "T6  routine release"
reset_all
SITE_PASTE_SRC="$W/certs/paste-good" run install.sh >/dev/null; first="$(head_tag)"
out="$(run update.sh)"; rc=$?
expect_rc "no new commit" 0 "$rc" "$out"
check "nothing rebuilt" [ "$(wc -l <"$W/docker/builds" | tr -d ' ')" = "1" ]
echo "change" >"$W/dev/file.txt"; gitdev add -A; gitdev commit -q -m "second"; gitdev push -q origin main 2>/dev/null
out="$(run update.sh)"; rc=$?
expect_rc "new commit released" 0 "$rc" "$out"
second="$(head_tag)"
check "HEAD moved" [ "$first" != "$second" ]
check "new image is running" [ "$(cat "$W/docker/demo.running")" = "$second" ]
check "updated API release matches the new tag" [ "$(cat "$W/docker/demo.api-release" 2>/dev/null)" = "$second" ]
check "both images built at the same tag" bash -c "[ -f '$W/docker/images/demo-web_$second' ] && [ -f '$W/docker/images/demo-api_$second' ]"
check "state records the previous release" grep -q "prev_tag=$first" "$REPO/.deploy/state"
check "update.sh did not touch nginx" [ "$(reloads)" = "1" ]

echo "T7  failures leave the old release serving"
echo "bad" >"$W/dev/file.txt"; gitdev add -A; gitdev commit -q -m "third"; gitdev push -q origin main 2>/dev/null
touch "$W/docker/fail_build"
out="$(run update.sh)"; rc=$?
expect_rc "build failure" 1 "$rc" "$out"
check "old image still running" [ "$(cat "$W/docker/demo.running")" = "$second" ]
check "checkout put back" [ "$(head_tag)" = "$second" ]
rm -f "$W/docker/fail_build"; touch "$W/docker/fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "smoke failure" 1 "$rc" "$out"
check "rolled back to the old image" [ "$(cat "$W/docker/demo.running")" = "$second" ]
check "failed release restores the previous API release tag" [ "$(cat "$W/docker/demo.api-release" 2>/dev/null)" = "$second" ]
check "checkout put back" [ "$(head_tag)" = "$second" ]
rm -f "$W/docker/fail_smoke"; touch "$W/docker/unhealthy"
out="$(run update.sh)"; rc=$?
expect_rc "unhealthy container" 1 "$rc" "$out"
check "rolled back to the old image" [ "$(cat "$W/docker/demo.running")" = "$second" ]
rm -f "$W/docker/unhealthy"
touch "$W/docker/api_unhealthy"
out="$(run update.sh)"; rc=$?
expect_rc "unhealthy API container" 1 "$rc" "$out"
check "API health failure rolled both back" [ "$(cat "$W/docker/demo.running")" = "$second" ]
rm -f "$W/docker/api_unhealthy"
touch "$W/docker/api_fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "API smoke failure" 1 "$rc" "$out"
check "API smoke failure rolled both back" [ "$(cat "$W/docker/demo.running")" = "$second" ]
rm -f "$W/docker/api_fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "third commit released once healthy" 0 "$rc" "$out"
third="$(head_tag)"
out="$(run update.sh --rollback)"; rc=$?
expect_rc "--rollback" 0 "$rc" "$out"
check "previous image is running" [ "$(cat "$W/docker/demo.running")" = "$second" ]
check "manual rollback sets the previous API release tag" [ "$(cat "$W/docker/demo.api-release" 2>/dev/null)" = "$second" ]
check "checkout matches the running release" [ "$(head_tag)" = "$second" ]
echo "local edit" >>"$REPO/docker-compose.yml"
out="$(run update.sh)"; rc=$?
expect_rc "dirty checkout refused" 1 "$rc" "$out"
out="$(run update.sh --discard-local)"; rc=$?
expect_rc "--discard-local releases the latest again" 0 "$rc" "$out"
check "--discard-local preserves untracked site secrets" test -f "$REPO/.env"
check "--discard-local preserves untracked state" test -s "$REPO/.deploy/demo-deploy.log"
check "latest image is running" [ "$(cat "$W/docker/demo.running")" = "$third" ]
mkdir -p "$REPO/.deploy/lock.d"
if command -v flock >/dev/null 2>&1; then
  exec 8>"$REPO/.deploy/lock"; flock -n 8
fi
out="$(run update.sh --force)"; rc=$?
if command -v flock >/dev/null 2>&1; then exec 8>&-; fi
expect_rc "concurrent deploy refused" 1 "$rc" "$out"
rmdir "$REPO/.deploy/lock.d" 2>/dev/null

echo "T8  two sites sharing one host"
primary="$REPO"
git clone -q -b main "$W/origin.git" "$W/another-checkout"
REPO="$W/another-checkout"
slug=maple-2; domain=maple.example.org; web_port=29110; api_port=29111
cat <<'ENV' | write_env
NEXT_PUBLIC_NEW_KEY="public value" # omitted comment
OPENAI_API_KEY='fake-private-sentinel$with#punctuation'
NEXT_PUBLIC_SECOND=https://example.invalid/path
ENV
printf 'PRIVATE=local-production-canary\n' >"$REPO/.env.production"
echo 'untracked-canary' >"$REPO/ignored.secret"
mkcert maple 365 "DNS:$domain,DNS:*.$domain"
demo_hash="$(shasum "$W/nginx/conf.d/demo.conf")"
out="$(run install.sh --cert-file "$W/certs/maple.pem" --key-file "$W/certs/maple.key")"; rc=$?
expect_rc "second site installs on the same host" 0 "$rc" "$out"
other="$W/nginx/conf.d/$slug.conf"
check "snapshot isolates the second site" grep -q 'identical: config of other sites' <<<"$out"
check "second site canonical redirect" grep -Fq "return 301 https://$domain" "$other"
check "second site web port" grep -Fq "127.0.0.1:$web_port;" "$other"
check "second site API port" grep -Fq "127.0.0.1:$api_port;" "$other"
check "second site's access log" grep -Fq "/$slug.access.log;" "$other"
check "second site's release log" test -s "$REPO/.deploy/$slug-deploy.log"
check "second site has its own volume" test -e "$W/docker/$slug-data"
check "both sites running concurrently" test -f "$W/docker/$slug.api-running"
check "first site's running API untouched" test "$(cat "$W/docker/demo.api-running")" = "$third"
check "private runtime values excluded, arbitrary public keys preserved" cmp -s "$W/docker/$slug.public" - <<'PUBLIC'
NEXT_PUBLIC_NEW_KEY="public value"
NEXT_PUBLIC_SECOND=https://example.invalid/path
PUBLIC
check "existing local production file untouched" grep -Fxq 'PRIVATE=local-production-canary' "$REPO/.env.production"
out="$(STUB_SS_BUSY=$web_port run install.sh --check)"; rc=$?
expect_rc "current site's own port is allowed" 0 "$rc" "$out"
touch "$W/docker/api_fail_smoke"
out="$(run update.sh --force)"; rc=$?
expect_rc "failed same-commit rebuild" 1 "$rc" "$out"
check "previous API tag restored" test "$(cat "$W/docker/$slug.api-running")" = "$third"
rm -f "$W/docker/api_fail_smoke"
out="$(run update.sh --force)"; rc=$?
expect_rc "same-commit rebuild succeeds" 0 "$rc" "$out"
check "rebuilt pair uses a fresh tag" test "$(cat "$W/docker/$slug.running")" != "$third"
out="$(run update.sh --rollback)"; rc=$?
expect_rc "same-commit rollback" 0 "$rc" "$out"
check "previous web and API revisions restored" test "$(cat "$W/docker/$slug.running" "$W/docker/$slug.api-running")" = "$(printf '%s\n%s' "$third" "$third")"
out="$(run uninstall.sh --yes --purge-cert --purge-data)"; rc=$?
expect_rc "second site purged" 0 "$rc" "$out"
check "first site's config identical" test "$(shasum "$W/nginx/conf.d/demo.conf")" = "$demo_hash"
check "first site's volume remains" test -e "$W/docker/demo-data"
check "first site's image remains" test -f "$W/docker/images/demo-api_$third"
check "first site's container remains" test -e "$W/docker/demo.running"
check "second site's volume removed" test ! -e "$W/docker/$slug-data"
check "cleanup filtered by this site's managed label" grep -Fq "images $slug-web --filter label=com.$slug.managed=true" "$W/docker/calls"
REPO="$primary"; unset slug domain web_port api_port

echo "T9  uninstall removes only our files"
out="$(run uninstall.sh --yes)"; rc=$?
expect_rc "uninstall" 0 "$rc" "$out"
check "our nginx config removed" [ ! -e "$W/nginx/conf.d/demo.conf" ]
check "other site still there" [ -f "$W/nginx/conf.d/other.conf" ]
check "nginx -t passes" "$W/bin/nginx" -c "$W/nginx/nginx.conf" -t
check "container stopped" [ ! -e "$W/docker/demo.running" ]
check "SQLite volume kept by default" [ -e "$W/docker/demo-data" ]
check "certificate kept by default" [ -f "$W/cert/demo.example/origin.pem" ]
out="$(run uninstall.sh --yes --purge-cert)"; rc=$?
check "--purge-cert removes the certificate" [ ! -e "$W/cert/demo.example" ]
out="$(run uninstall.sh --yes --purge-data)"; rc=$?
expect_rc "--purge-data" 0 "$rc" "$out"
check "--purge-data removes SQLite volume" [ ! -e "$W/docker/demo-data" ]

echo "T10  reject invalid settings and unmanaged paths"
verify_setting() {
  local key="$1" value="$2" want="$3"
  write_env </dev/null
  sed "/^$key=/d" "$REPO/.env" >"$W/edit"
  if [ "$value" != MISSING ]; then printf '%s=%s\n' "$key" "$value" >>"$W/edit"; fi
  cat "$W/edit" >"$REPO/.env"
  out="$(run install.sh --check)"; rc=$?
  expect_rc "$key=$value" "$want" "$rc" "$out"
}
verify_setting SITE_SLUG MISSING 2
verify_setting SITE_SLUG '../other' 2
verify_setting SITE_DOMAIN 'demo..example' 2
verify_setting SITE_DIR / 2
verify_setting SITE_BRANCH 'bad..ref' 2
verify_setting SITE_PORT 65536 2
verify_setting SITE_API_PORT 0 2
verify_setting SITE_PORT 18081 4
verify_setting SITE_KEEP_IMAGES -1 2
verify_setting SITE_REAL_IP yes 2
verify_setting SITE_WWW yes 2
verify_setting SITE_WWW '' 2
verify_setting API_EXTRA_PACKAGES 'openssh-client curl' 2
verify_setting API_EXTRA_PACKAGES 'curl' 2
verify_setting API_EXTRA_PACKAGES 'openssh-client' 0
verify_setting SITE_AOP_CA '../ca.pem' 3
write_env </dev/null
printf "SECRET='first line\nNEXT_PUBLIC_FAKE=private\nlast'\n" >>"$REPO/.env"
out="$(run update.sh)"; rc=$?
expect_rc "multiline private values cannot become public assignments" 2 "$rc" "$out"
write_env </dev/null
echo '# unrelated tenant' >"$W/nginx/conf.d/demo.conf"
out="$(run install.sh --check)"; rc=$?
expect_rc "unmanaged same-name config refused" 4 "$rc" "$out"
out="$(run uninstall.sh --yes)"; rc=$?
expect_rc "uninstall refuses unmanaged config" 4 "$rc" "$out"
check "unmanaged file preserved" grep -Fxq '# unrelated tenant' "$W/nginx/conf.d/demo.conf"
rm "$W/nginx/conf.d/demo.conf"
printf 'server { server_name spare.example\n  www.demo.example; }\n' >"$W/nginx/conf.d/alias.conf"
out="$(run install.sh --check)"; rc=$?
expect_rc "inline and multiline server_name conflict" 4 "$rc" "$out"
printf 'server { ssl_certificate %s/origin.pem; }\n' "$W/cert/demo.example" >"$W/nginx/conf.d/alias.conf"
out="$(run install.sh --check)"; rc=$?
expect_rc "shared certificate directory refused" 4 "$rc" "$out"
rm "$W/nginx/conf.d/alias.conf"
out="$(run install.sh --check --refresh-nginx)"; rc=$?
expect_rc "read-only and write modes cannot be combined" 2 "$rc" "$out"
rm "$REPO/.env"
out="$(run uninstall.sh --yes)"; rc=$?
expect_rc "missing settings stop uninstall" 2 "$rc" "$out"

echo "Compose template wiring"
manifest="$SRC/deploy/templates/docker-compose.yml"
check "project name comes from slug" grep -Fxq 'name: ${SITE_SLUG:?set SITE_SLUG}' "$manifest"
check "web port defaults to loopback" grep -Fxq '      - "${SITE_WEB_BIND:-127.0.0.1}:${SITE_PORT:?set SITE_PORT}:8080"' "$manifest"
check "API port is always loopback" grep -Fxq '      - "127.0.0.1:${SITE_API_PORT:?set SITE_API_PORT}:8787"' "$manifest"
for service in web api; do
  check "$service container follows slug" grep -Fxq "    container_name: \${SITE_SLUG}-$service" "$manifest"
  check "$service release image follows slug and tag" grep -Fxq "    image: \${SITE_SLUG}-$service:\${SITE_TAG:-latest}" "$manifest"
done
check "volume name comes from slug" grep -Fxq '    name: ${SITE_SLUG}-data' "$manifest"
check "both images and containers carry managed label" test "$(grep -Fc '"com.${SITE_SLUG}.managed=true"' "$manifest")" = 4
check "only API declares the runtime env_file" test "$(awk '/^  [[:alnum:]]+:$/{service=$1} /env_file:/{getline; if ($2==".env") print service}' "$manifest")" = 'api:'
check "only API receives SITE_RELEASE from the selected image tag" test "$(awk '/^  [[:alnum:]]+:$/{service=$1} $1=="SITE_RELEASE:" && $2=="${SITE_TAG:-}" {print service}' "$manifest")" = 'api:'
check "the API build gets the optional package setting" grep -Fxq '        API_EXTRA_PACKAGES: ${API_EXTRA_PACKAGES:-}' "$manifest"
for pair in 'KEY hub_ssh_key' 'KNOWN_HOSTS hub_known_hosts'; do
  read -r setting path <<<"$pair"
  check "hub $setting defaults to a read-only null mount" grep -Fxq "      - \${HUB_SSH_${setting}_HOST_PATH:-/dev/null}:/run/secrets/$path:ro" "$manifest"
  check "hub $setting is available at its contract path" grep -Fxq "      HUB_SSH_${setting}_FILE: /run/secrets/$path" "$manifest"
done
check "the API image allows only the optional SSH client" grep -Fq 'openssh-client) set -- "$@" openssh-client' "$SRC/deploy/templates/server.Dockerfile"
check "real checkout dotenvs are excluded even in a direct Docker build" bash -c '! grep -Fxq "!.env.production" "$1" && grep -Fxq "**/.env.*" "$1"' _ "$SRC/deploy/templates/.dockerignore"

echo "Template values and static response policy"
example="$SRC/deploy/templates/.env.example"
for key in SITE_SLUG SITE_DOMAIN SITE_WWW SITE_DIR SITE_BRANCH SITE_PORT SITE_API_PORT SITE_KEEP_IMAGES SITE_TZ SITE_REAL_IP SITE_AOP_CA SITE_NGINX_CONF; do
  check "$key is in the .env template" grep -Eq "^$key=" "$example"
done
check "SITE_NGINX_CONF defaults to the system nginx" grep -Fxq 'SITE_NGINX_CONF=' "$example"
check "hub access is disabled by default" grep -Fxq 'ADMIN_SERVICE_TOKENS=' "$example"
check "public dotenv extraction works for the template" env LC_ALL=C awk -v public_only=1 -f "$SRC/deploy/dotenv.awk" "$example"
frame_conf="$SRC/deploy/nginx/container.conf"
check "pages default to SAMEORIGIN" grep -Eq '^[[:space:]]*default SAMEORIGIN;' "$frame_conf"
check "embedded pages omit the frame header" grep -Fq '~^/embed/ "";' "$frame_conf"
check "page, static, router and caption locations use the same frame policy" test "$(grep -Fc 'add_header X-Frame-Options $frame_options always;' "$frame_conf")" = 4
check "WebVTT captions map to text/vtt" grep -Fq 'types { text/vtt vtt; }' "$frame_conf"
check "WebVTT captions use the configured charset" grep -Eq '^[[:space:]]*charset_types[^;#]*[[:space:]]text/vtt[[:space:];]' "$frame_conf"
check "WebVTT captions are eligible for gzip" grep -Eq '^[[:space:]]*gzip_types[^;#]*[[:space:]]text/vtt[[:space:];]' "$frame_conf"
check "fingerprinted assets keep a one-year cache" grep -Fq 'public, max-age=31536000, immutable' "$frame_conf"
check "API image copies the site's own modules" grep -Fxq 'COPY src/ ./src/' "$SRC/deploy/templates/server.Dockerfile"
check "web smoke checks the home page and a real 404" awk '
  $1 == "/" && $2 == 200 { home++ }
  $1 == "/__nope__" && $2 == 404 { missing++ }
  END { exit !(home == 1 && missing == 1) }
' "$SRC/deploy/smoke.txt"

echo "T11  source-name hygiene (including hidden files and filenames)"
source_name='Fee''State'
credit="<!-- 本模板源自 ${source_name}。 -->"
hygiene() {
  local file
  [ -f "$SRC/deploy/README.md" ] || return 1
  while IFS= read -r -d '' file; do
    case "$file" in "$SRC/deploy/README.md")
      [ "$(grep -Fxc "$credit" "$file")" = 1 ] || return 1
      if grep -Fvx "$credit" "$file" | grep -Fi "$source_name" >/dev/null; then return 1; fi ;;
    *)
      if grep -Fi "$source_name" "$file" >/dev/null; then return 1; fi ;;
    esac
    if printf '%s\n' "${file#"$SRC"/}" | grep -Fi "$source_name" >/dev/null; then return 1; fi
  done < <(find "$SRC/deploy" -type f -print0)
}
check "source name appears only in README credit" hygiene
site_name='drs''check'
check "no file names the site the scripts came back from" bash -c '! grep -rIil -- "$1" "$2"' _ "$site_name" "$SRC/deploy"

echo "T12a  identify the nginx master listening on HTTPS"
reset_all debian
write_env </dev/null
alt="$W/alt/nginx.conf"
mkdir -p "$W/alt/tenant" "$W/proc/7749" "$W/proc/7700"
printf 'events {}\nhttp {\n    add_header X-Tenant /private-route-canary;\n    # include %s/conf.d/*.conf;\n    include %s/tenant/*.conf;\n}\n' "$W/nginx" "$W/alt" >"$alt"
printf 'server { listen 443 ssl; server_name other.example; location /private-route-canary { return 200 ok; } }\n' >"$W/alt/tenant/default.conf"
master_title() { printf 'nginx: master process nginx%s\0' "${1:+ $1}" >"$W/proc/7749/cmdline"; }
master_title "-c $alt"
printf 'nginx: worker process\0' >"$W/proc/7700/cmdline"
nginx_443='LISTEN 0 511 [::]:443 [::]:* users:(("nginx",pid=7700,fd=6),("nginx",pid=7749,fd=6))'
export STUB_SS_LISTENERS="$nginx_443"
before="$(tree_hash)"; alt_before="$(tree_hash "$W/alt")"
out="$(run install.sh --check)"; rc=$?
expect_rc "default tree differs from the listening master's config" 2 "$rc" "$out"
check "names the listening master" grep -Fq '7749 on :443' <<<"$out"
check "gives the exact .env fix" grep -Fq "set SITE_NGINX_CONF=$alt in $REPO/.env and run again" <<<"$out"
check "default config tree preserved" test "$before" = "$(tree_hash)"
check "alternate config tree preserved" test "$alt_before" = "$(tree_hash "$W/alt")"
check "neither tree reloaded" test "$(reloads) $(reloads "$W/alt")" = '0 0'
check "mismatch creates no site link or certificate" bash -c '[ ! -L "$1" ] && [ ! -e "$2" ]' _ "$W/nginx/sites-enabled/demo.conf" "$W/cert"

echo "T12b  compiled default, prefix, symlinks, HTTP fallback and unknown owners"
master_title
out="$(run install.sh --check)"; rc=$?
expect_rc "master without -c uses compiled default" 0 "$rc" "$out"
out="$(STUB_SS_LISTENERS='LISTEN 0 511 *:443 *:* users:(("caddy",pid=8888,fd=6))' run install.sh --check)"; rc=$?
expect_rc "non-nginx listener refused" 2 "$rc" "$out"
check "non-nginx owner named" grep -Fq 'caddy' <<<"$out"
ln -s "$alt" "$W/nginx/master.conf"
master_title '-c master.conf'
printf 'SITE_NGINX_CONF=%s\n' "$alt" | write_env
out="$(run install.sh --check)"; rc=$?
expect_rc "relative -c uses compiled prefix and resolves symlinks" 0 "$rc" "$out"
master_title "-c nginx.conf -p $W/alt"
out="$(STUB_SS_LISTENERS="${nginx_443/:443/:80}" run install.sh --check)"; rc=$?
expect_rc "falls back to HTTP and honors -p" 0 "$rc" "$out"
check "reports detected HTTP master" grep -Fq "7749 on :80 uses $alt" <<<"$out"
out="$(STUB_SS_LISTENERS='LISTEN 0 511 0.0.0.0:443 0.0.0.0:*' run install.sh --check)"; rc=$?
expect_rc "listener without owner metadata is nonfatal" 0 "$rc" "$out"
check "notes unknown owner" grep -Fq 'could not determine which process owns :443' <<<"$out"
out="$(STUB_SS_LISTENERS='LISTEN 0 511 *:443 *:* users:(("nginx",pid=8889,fd=7))' run install.sh --check)"; rc=$?
expect_rc "unreadable proc record is nonfatal" 0 "$rc" "$out"
check "notes unreadable proc record" grep -Fq 'could not determine which process owns :443' <<<"$out"
out="$(STUB_SS_PROC_FAIL=1 run install.sh --check)"; rc=$?
expect_rc "ss process lookup unavailable is nonfatal" 0 "$rc" "$out"
check "notes unavailable ss lookup" grep -Fq 'could not determine which process owns :443' <<<"$out"

echo "T12c  write an inert site file and leave the alternate config to its owner"
master_title "-c $alt"
site_link="$W/nginx/sites-enabled/demo.conf"
include="include $site_link;"
out="$(run install.sh --check)"; rc=$?
expect_rc "missing include in alternate config is a preflight warning" 0 "$rc" "$out"
check "preflight gives exact Debian include" grep -Fq "$include" <<<"$out"
check "preflight explains when to add it" grep -Fq 'after install has written the file' <<<"$out"
check "tenant paths stay private" test "$out" = "${out/private-route-canary/REDACTION_FAILURE}"
out="$(SITE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "install stops before reloading an excluded site" 5 "$rc" "$out"
check "leaves site config and symlink in place" bash -c '[ -s "$1" ] && [ -L "$1" ]' _ "$site_link"
check "install gives exact include" grep -Fq "$include" <<<"$out"
check "install identifies operator-owned file" grep -Fq "http { } of $alt" <<<"$out"
check "install gives exact rerun command" grep -Fq "then run sudo $REPO/deploy/install.sh again" <<<"$out"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "refresh also refuses excluded byte-identical file" 5 "$rc" "$out"
check "neither config reloaded" test "$(reloads) $(reloads "$W/alt")" = '0 0'
check "alternate config and tenant file byte-identical" test "$alt_before" = "$(tree_hash "$W/alt")"

echo "T12d  operator adds the include and the master starts serving the site"
awk -v inc="$include" '/^}/ {print "    " inc} {print}' "$alt" >"$alt.new" && mv "$alt.new" "$alt"
alt_before="$(tree_hash "$W/alt")"
ours="$(openssl x509 -in "$W/certs/good.pem" -noout -fingerprint -sha256 | sed 's/^.*=//')"
foreign="$(openssl x509 -in "$W/certs/nowww.pem" -noout -fingerprint -sha256 | sed 's/^.*=//')"
export STUB_SERVED_FP_FILE="$W/served-fingerprint"
echo "$foreign" >"$STUB_SERVED_FP_FILE"
out="$(STUB_FP_AFTER_RELOAD="$ours" run install.sh)"; rc=$?
expect_rc "rerun picks up operator's include" 0 "$rc" "$out"
check "explains the reload" grep -Fq 'serves a different certificate' <<<"$out"
check "only the alternate master reloaded" test "$(reloads) $(reloads "$W/alt")" = '0 1'
out="$(run install.sh)"; rc=$?
expect_rc "rerun with matching fingerprint" 0 "$rc" "$out"
check "no further reload" test "$(reloads "$W/alt")" = 1
check "operator's config and tenant file preserved" test "$alt_before" = "$(tree_hash "$W/alt")"

echo "T12d refresh  verify the served certificate after applying the config"
echo "$foreign" >"$STUB_SERVED_FP_FILE"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "refresh fails when a reload still serves another certificate" 1 "$rc" "$out"
check "refresh attempted one reload" test "$(reloads "$W/alt")" = 2
check "refresh explains certificate mismatch" grep -Fq 'served certificate is not ours' <<<"$out"
check "refresh diagnostic names the master and config" grep -Fxq "  nginx master 7749 on :443 uses $alt" <<<"$out"
check "refresh diagnostic gives the include" grep -Fq "$include" <<<"$out"
out="$(STUB_FP_AFTER_RELOAD="$ours" STUB_HTTPS_ROOT_CODE=503 run install.sh --refresh-nginx)"; rc=$?
expect_rc "refresh succeeds when reload serves our certificate" 0 "$rc" "$out"
check "refresh confirms the new fingerprint" grep -Fq 'nginx serves the installed certificate' <<<"$out"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "refresh verifies an up-to-date site" 0 "$rc" "$out"
check "up-to-date refresh confirms the fingerprint" grep -Fq 'nginx serves the installed certificate' <<<"$out"
check "up-to-date refresh skips reload" test "$(reloads "$W/alt")" = 3

echo "T12e  verify the served certificate, homepage and API through HTTPS"
echo "$foreign" >"$STUB_SERVED_FP_FILE"
out="$(run install.sh)"; rc=$?
expect_rc "foreign certificate after reload fails install" 1 "$rc" "$out"
check "identifies foreign certificate" grep -Fq 'served certificate is not ours' <<<"$out"
check "mismatch identifies master config" grep -Fq "7749 on :443 uses $alt" <<<"$out"
check "mismatch shows include hint" grep -Fq "$include" <<<"$out"
echo "$ours" >"$STUB_SERVED_FP_FILE"
out="$(STUB_HEALTH_BODY=ok run install.sh)"; rc=$?
expect_rc "default tenant's 200/ok is rejected" 1 "$rc" "$out"
check "identifies incorrect health response" grep -Fq 'without the expected health response' <<<"$out"
out="$(STUB_HTTPS_HEALTH_CODE=503 run install.sh)"; rc=$?
expect_rc "health status is required even with correct body" 1 "$rc" "$out"
out="$(STUB_HTTPS_ROOT_CODE=502 run install.sh)"; rc=$?
expect_rc "homepage status still required" 1 "$rc" "$out"
printf 'SITE_NGINX_CONF=%s\nSITE_AOP_CA=%s\n' "$alt" "$W/certs/good.pem" | write_env
out="$(STUB_HTTPS_ROOT_CODE=400 STUB_HTTPS_HEALTH_CODE=400 STUB_HEALTH_BODY=denied run install.sh)"; rc=$?
expect_rc "AOP accepts local client-certificate refusal" 0 "$rc" "$out"
check "AOP asks for verification through Cloudflare" grep -Fq 'verify HTTPS through Cloudflare' <<<"$out"
echo none >"$STUB_SERVED_FP_FILE"
out="$(STUB_HTTPS_ROOT_CODE=400 STUB_HTTPS_HEALTH_CODE=400 run install.sh)"; rc=$?
expect_rc "AOP still requires the served certificate" 1 "$rc" "$out"

echo "T12f  update warns when another program drops the include"
printf 'SITE_NGINX_CONF=%s\n' "$W/alt/missing" | write_env
echo "$foreign" >"$STUB_SERVED_FP_FILE"
out="$(run update.sh --force)"; rc=$?
expect_rc "certificate drift does not fail a successful release" 0 "$rc" "$out"
check "warns of likely public TLS failure" grep -Fq 'probably failing (Cloudflare 525/526)' <<<"$out"
check "points to root preflight" grep -Fq "sudo $REPO/deploy/install.sh --check" <<<"$out"

echo "T12g  validate the top-level nginx config setting"
verify_setting SITE_NGINX_CONF relative.conf 2
verify_setting SITE_NGINX_CONF '/tmp/has space.conf' 2
verify_setting SITE_NGINX_CONF '/tmp/bad;name.conf' 2
unset STUB_SS_LISTENERS
verify_setting SITE_NGINX_CONF "$W/missing.conf" 2

echo "T12h  reload fallback signals the detected master"
printf 'SITE_NGINX_CONF=%s\n' "$alt" | write_env
echo "$ours" >"$STUB_SERVED_FP_FILE"
out="$(STUB_SS_LISTENERS="$nginx_443" STUB_RELOAD_FAIL=1 run install.sh --refresh-nginx)"; rc=$?
expect_rc "reload falls back to HUP" 0 "$rc" "$out"
check "HUP targets the master and not the worker" grep -Fxq -- '-HUP 7749' "$W/docker/signals"
check "refresh verifies the certificate after rewriting the config" grep -Fq 'nginx serves the installed certificate' <<<"$out"
echo "$foreign" >"$STUB_SERVED_FP_FILE"
out="$(STUB_SS_LISTENERS="$nginx_443" STUB_EXIT_PID=7749 run install.sh --refresh-nginx)"; rc=$?
expect_rc "reload fails when the master disappears" 5 "$rc" "$out"

echo "T12i  alternate config with a conf.d-only layout"
reset_all confd
printf 'events {}\nhttp { include %s/tenant/*.conf; }\n' "$W/alt" >"$alt"
out="$(run install.sh --check)"; rc=$?
expect_rc "missing include with conf.d-only tree" 0 "$rc" "$out"
check "preflight gives exact conf.d include" grep -Fq "include $W/nginx/conf.d/demo.conf;" <<<"$out"

echo "T12j  parse the served leaf even if AOP rejects the handshake"
probe_leaf() (
  SITE_TEST_MODE=0
  . "$REPO/deploy/lib.sh"
  # Feed a captured-style handshake to the real x509 parser without opening a socket.
  timeout() { shift; "$@"; }
  openssl() {
    if [ "$1" = s_client ]; then
      [ "$*" = 's_client -connect 127.0.0.1:443 -servername demo.example' ] || return 1
      cat "$W/certs/nowww.pem"
      return 1
    fi
    command openssl "$@"
  }
  read_served_fingerprint demo.example
  [ "$SERVED_FP" = "$foreign" ] && [ "$(cert_alt_names /dev/stdin <<<"$SERVED_CERT")" = DNS:demo.example ]
)
echo none >"$STUB_SERVED_FP_FILE"
check "production probe ignores the test hook and retains fingerprint and SANs" probe_leaf

echo "T13  single-host sites and wildcard SANs"
unset STUB_SERVED_FP_FILE
domain=centre.windx.co.uk
reset_all
printf 'server { listen 443 ssl; server_name www.centre.windx.co.uk; }\n' >"$W/nginx/conf.d/www-centre.conf"
write_env </dev/null
out="$(run install.sh --check)"; rc=$?
expect_rc "default www name still conflicts" 4 "$rc" "$out"
printf 'SITE_WWW=0\n' | write_env
out="$(run install.sh)"; rc=$?
expect_rc "single-host install prompts when no certificate exists" 3 "$rc" "$out"
check "subdomain certificate hint uses the parent" grep -Fq 'Hostnames: windx.co.uk and *.windx.co.uk' <<<"$out"
out="$(run install.sh --cert-file "$W/certs/parent.pem" --key-file "$W/certs/parent.key")"; rc=$?
expect_rc "parent wildcard covers the subdomain with www disabled" 0 "$rc" "$out"
conf="$W/nginx/conf.d/demo.conf"
check "single-host render has no www name" omits 'www.' <"$conf"
check "single-host render has exactly two server blocks" [ "$(grep -c '^server {' "$conf")" = 2 ]
check "single-host render keeps the HTTP upgrade" grep -Fq 'return 301 https://centre.windx.co.uk$request_uri;' "$conf"
check "single-host DNS help names the A record" grep -Fq 'DNS: A record centre.windx.co.uk' <<<"$out"
check "single-host DNS help omits the www CNAME" omits 'CNAME www' <<<"$out"
check "single-host certificate validation omits the www warning" omits 'does not cover www.' <<<"$out"
out="$(run install.sh --check --cert-file "$W/certs/exact_host.pem" --key-file "$W/certs/exact_host.key")"; rc=$?
expect_rc "single-host validation accepts an exact SAN" 0 "$rc" "$out"
out="$(run install.sh --check --cert-file "$W/certs/broad.pem" --key-file "$W/certs/broad.key")"; rc=$?
expect_rc "wildcard only covers one extra label" 3 "$rc" "$out"
rm "$W/nginx/conf.d/www-centre.conf"
printf 'SITE_WWW=1\n' | write_env
out="$(run install.sh --check --cert-file "$W/certs/www_parent.pem" --key-file "$W/certs/www_parent.key")"; rc=$?
expect_rc "www mode accepts a wildcard for each hostname" 0 "$rc" "$out"
check "neither covered host triggers a www warning" omits 'does not cover www.' <<<"$out"
out="$(run install.sh --check --cert-file "$W/certs/parent.pem" --key-file "$W/certs/parent.key")"; rc=$?
expect_rc "www mode keeps accepting the site cert when only www lacks coverage" 0 "$rc" "$out"
check "www mode warns when its deeper name lacks a matching SAN" grep -Fq 'does not cover www.centre.windx.co.uk' <<<"$out"
domain=windx.co.uk
reset_all
printf 'SITE_WWW=0\n' | write_env
out="$(run install.sh --check --cert-file "$W/certs/broad.pem" --key-file "$W/certs/broad.key")"; rc=$?
expect_rc "co.uk public suffix wildcard cannot cover windx.co.uk" 3 "$rc" "$out"
unset domain

echo "T14  SSH forced command"
mkdir -p "$W/remote-home/.config/site-kit"
cat >"$W/bin/id" <<'EOF'
#!/usr/bin/env bash
if [ "$1" = -u ]; then printf '%s\n' "${STUB_UID:-1000}"; else exec /usr/bin/id "$@"; fi
EOF
chmod +x "$W/bin/id"
remote() {
  local command="$1"; shift
  env HOME="${STUB_HOME:-$W/remote-home}" PATH="$W/bin:$PATH" SSH_ORIGINAL_COMMAND="$command" \
    STUB_SMOKE="$REPO/deploy/smoke.txt" STUB_SMOKE_API="$REPO/deploy/smoke-api.txt" \
    STUB_DOCKER="$W/docker" STUB_REMOTE_CALLS="$W/remote-calls" "$remote_bin" "$@"
}
remote_bin="$SRC/deploy/remote.sh"
out="$(remote '' --install 2>&1)"; rc=$?
expect_rc "install forced command as deploy user" 0 "$rc" "$out"
remote_bin="$W/remote-home/.local/bin/site-kit-remote"
check "authorized_keys line has the exact restrictions" test "$out" = "command=\"$remote_bin\",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-user-rc <public key placeholder> site-kit-hub"
check "dispatcher is installed verbatim" cmp "$SRC/deploy/remote.sh" "$remote_bin"
check "dispatcher mode is 0700" test "$(stat -c '%a' "$remote_bin" 2>/dev/null || stat -f '%Lp' "$remote_bin")" = 700
check "install does not touch authorized_keys" test ! -e "$W/remote-home/.ssh/authorized_keys"
# The fixture dispatcher never looks in the machine's /opt or /etc/ssh.
mkdir -p "$W/opt" "$W/hosts" "$W/installer"
sed -e "s|^opt_root=/opt$|opt_root=\"$W/opt\"|" -e "s|^host_dir=/etc/ssh$|host_dir=\"$W/hosts\"|" \
  "$SRC/deploy/remote.sh" >"$W/installer/remote.sh"
chmod +x "$W/installer/remote.sh"
cp "$SRC/deploy/dotenv.awk" "$W/installer/"
cp "$W/installer/remote.sh" "$remote_bin"
out="$(STUB_UID=0 remote 'demo status' 2>&1)"; rc=$?
expect_rc "root may not dispatch commands" 64 "$rc" "$out"
check "root refusal explains the required user" grep -Fq 'not root' <<<"$out"
out="$(STUB_UID=0 remote '' --install 2>&1)"; rc=$?
expect_rc "root may not install the dispatcher" 64 "$rc" "$out"

for command in '' 'Demo update' '../demo status' 'demo upgrade' 'demo status extra' \
  'demo update;id' 'demo $(id)' 'demo  status' $'demo\tstatus' $'demo status\n' \
  'abcdefghijklmnopqrstuvwxyz0123456789abcde status'; do
  out="$(remote "$command" 2>"$W/remote-stderr")"; rc=$?
  expect_rc "invalid original command $(printf '%q' "$command")" 64 "$rc" "$out"
  check "refusal has empty stdout" test -z "$out"
  check "refusal explains the accepted syntax on stderr" grep -Fq 'expected:' "$W/remote-stderr"
done
out="$(remote 'demo status' --rollback 2>&1)"; rc=$?
expect_rc "forced entry point refuses extra arguments" 64 "$rc" "$out"
out="$(remote 'unmapped-site-kit-fixture status' 2>&1)"; rc=$?
expect_rc "unknown slug has no checkout" 65 "$rc" "$out"

mapped="$W/checkout with spaces"
mkdir -p "$mapped/deploy"
registry="$W/remote-home/.config/site-kit/sites"
printf '# test inventory\nother %s/opt/other\ndemo %s\n' "$W" "$mapped" >"$registry"
cp "$SRC/deploy/dotenv.awk" "$mapped/deploy/"
cat >"$mapped/deploy/update.sh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$PWD|$*|$#" >>"$STUB_REMOTE_CALLS"
exit 7
EOF
chmod +x "$mapped/deploy/update.sh"
printf 'SITE_SLUG=other\n' >"$mapped/.env"
out="$(remote 'demo update' 2>&1)"; rc=$?
expect_rc "mapped checkout with mismatched SITE_SLUG refused" 65 "$rc" "$out"
printf 'SITE_SLUG=demo\ninvalid dotenv\n' >"$mapped/.env"
out="$(remote 'demo update' 2>&1)"; rc=$?
expect_rc "invalid dotenv refused" 65 "$rc" "$out"
test_marker="$W/sourced-dotenv"
printf "SITE_SLUG='demo' # comment\nSITE_SECRET=\$(touch %s)\n" "$test_marker" >"$mapped/.env"
out="$(remote 'demo update' 2>&1)"; rc=$?
expect_rc "update dispatch preserves the script's exit status" 7 "$rc" "$out"
out="$(remote 'demo rollback' 2>&1)"; rc=$?
expect_rc "rollback dispatch preserves the script's exit status" 7 "$rc" "$out"
check "update invoked in the mapped checkout without arguments" grep -Fxq "$mapped||0" "$W/remote-calls"
check "rollback invoked in the mapped checkout with --rollback" grep -Fxq "$mapped|--rollback|1" "$W/remote-calls"
check "dotenv shell syntax was never executed" test ! -e "$test_marker"

printf 'demo %s\n' "$REPO" >"$registry"
printf 'SITE_SECRET=secret-status-canary\n' | write_env
mkdir -p "$REPO/.deploy" "$W/docker/volume/backups/"{20261130T123456Z,20261209T123456Z,unknown}
touch "$W/docker/"{demo-data,demo.running,demo.api-running} "$W/docker/volume/backups/20261210T123456Z"
printf 'current_tag=release-one\nprev_tag=release-zero\n' >"$REPO/.deploy/state"
out="$(remote 'demo status' 2>&1)"; rc=$?
expect_rc "status dispatch" 0 "$rc" "$out"
for line in 'slug: demo' "head: $(head_tag)" 'release: release-one' 'previous_release: release-zero' \
  'web: running' 'api: running' 'newest_backup: 20261209T123456Z'; do
  check "$line reported" grep -Fxq "$line" <<<"$out"
done
check "status reports disk space on the data filesystem" grep -Eq '^data_free_kb: [0-9]+$' <<<"$out"
check "status never prints secrets" omits 'secret-status-canary' <<<"$out"
out="$(STUB_DATA_MOUNTPOINT="$W/missing-volume" STUB_API_BACKUP=20261209T000000Z remote 'demo status' 2>&1)"; rc=$?
expect_rc "status works with a private Docker data path" 0 "$rc" "$out"
check "disk space can be read inside the API container" grep -Fxq 'data_free_kb: 500' <<<"$out"
check "backups can be read inside the API container" grep -Fxq 'newest_backup: 20261209T000000Z' <<<"$out"
out="$(STUB_DATA_MOUNTPOINT="$W/missing-volume" remote 'demo status' 2>&1)"; rc=$?
expect_rc "status succeeds without readable backups" 0 "$rc" "$out"
check "unreadable backups are omitted" omits 'newest_backup' <<<"$out"

echo "T15  protocol 2 install and discovery"
mode_of() { stat -c '%a' "$1" 2>/dev/null || stat -f '%Lp' "$1"; }
inode_of() { stat -c '%i' "$1" 2>/dev/null || stat -f '%i' "$1"; }
home="$W/remote-home"
keys="$home/.ssh/authorized_keys"
parser="$home/.local/bin/site-kit-dotenv.awk"
check "parser installed verbatim" cmp "$parser" "$SRC/deploy/dotenv.awk"
check "parser is 0600" test "$(mode_of "$parser")" = 600
cat >"$W/bin/ssh-keygen" <<'EOF'
#!/usr/bin/env bash
[ "$1 $2 $3 $4" = '-l -E sha256 -f' ] || exit 2
printf '256 SHA256:fixture %s\n' "${5##*/}"
EOF
chmod +x "$W/bin/ssh-keygen"
touch "$W/hosts/"ssh_host_{ed25519,rsa,other}_key.pub
chmod 000 "$W/hosts/ssh_host_other_key.pub"
hub_key="ssh-ed25519 $(printf '%068d' 0) site-kit-hub"
install_key() { remote_bin="$W/installer/remote.sh" remote '' --install --hub-key "$1"; }
for bad in "${hub_key/ed25519/rsa}" "${hub_key/000/00}" "$hub_key extra" "$hub_key"$'\n' 'ssh-ed25519 ? site-kit-hub'; do
  out="$(install_key "$bad" 2>&1)"; rc=$?
  expect_rc "malformed hub key refused" 64 "$rc"
done
check "bad keys do not touch authorized_keys" test ! -e "$keys"
out="$(install_key "$hub_key")"; rc=$?
expect_rc "install with a hub key" 0 "$rc"
forced="command=\"$remote_bin\",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-user-rc $hub_key"
check "creates a restricted entry" test "$(cat "$keys")" = "$forced"
check "prints SHA-256 host fingerprints" grep -Fxq '256 SHA256:fixture ssh_host_ed25519_key.pub' <<<"$out"
check "another host key" grep -Fxq '256 SHA256:fixture ssh_host_rsa_key.pub' <<<"$out"
if [ ! -r "$W/hosts/ssh_host_other_key.pub" ]; then
  check "skips unreadable host keys" omits ssh_host_other <<<"$out"
fi
check "last install line" test "$(tail -n 1 <<<"$out")" = 'installed: protocol 2'
printf '  # old site-kit-hub\r\n\n  unrelated\t key  \n' >"$W/kept"
printf 'key 2  # unrelated\r\nother site-kit-hub-extra' >"$W/end"
{ cat "$W/kept"; printf 'old site-kit-hub  \nextra\tsite-kit-hub\r\n'; cat "$W/end"; } >"$keys"
chmod 755 "$home/.ssh"; chmod 644 "$keys"
install_key "$hub_key" >/dev/null
check "replace first, drop extras, keep comments, CRLF and final bytes" cmp "$keys" <(cat "$W/kept"; echo "$forced"; cat "$W/end")
check "ssh folder and keys restricted" test "$(mode_of "$home/.ssh") $(mode_of "$keys")" = "700 600"
for end in '' '\n'; do
  printf 'keep this%b' "$end" >"$keys"
  install_key "$hub_key" >/dev/null
  install_key "$hub_key" >/dev/null
  check "appends once with exactly one separator" cmp "$keys" <(printf 'keep this\n%s\n' "$forced")
done

for name in demo extra mismatch bad; do
  mkdir -p "$W/opt/$name/deploy"
  cp "$mapped/deploy/update.sh" "$W/opt/$name/deploy/"
  printf 'SITE_SLUG=%s\n' "$name" >"$W/opt/$name/.env"
done
echo invalid >>"$W/opt/bad/.env"
echo SITE_SLUG=another >"$W/opt/mismatch/.env"
printf '\n  # ignored\nmissing %s/missing\ndemo %s\ndemo %s/opt/demo\n' "$W" "$mapped" "$W" >"$registry"
printf 'BEGIN {exit 1}\n' >"$mapped/deploy/dotenv.awk"
echo 'exit 22' >"$mapped/deploy/lib.sh"
out="$(remote hello)"; rc=$?
expect_rc "hello" 0 "$rc"
check "unique usable sites, registry before /opt, ignores checkout parser" test "$out" = "$(printf 'protocol: 2\nsite: demo %s\nsite: extra %s/opt/extra' "$mapped" "$W")"
# Model foreign owners without chown or reading a real foreign file.
cat >"$W/owner.bash" <<'EOF'
function [ {
  if [[ "$1" = -O && "$2" = "$FOREIGN" ]]; then return 1; fi
  builtin [ "$@"
}
EOF
for entry in '' /.env /deploy/update.sh; do
  out="$(BASH_ENV="$W/owner.bash" FOREIGN="$W/opt/extra$entry" remote hello)"
  check "hello ignores foreign checkout component $entry" omits 'site: extra' <<<"$out"
  out="$(BASH_ENV="$W/owner.bash" FOREIGN="$W/opt/extra$entry" remote 'extra status' 2>&1)"; rc=$?
  expect_rc "dispatch refuses foreign checkout component $entry" 65 "$rc"
done
for act in set-env 'set-file google' rebuild; do
  out="$(remote "demo $act" </dev/null 2>&1)"; rc=$?
  expect_rc "old site refuses $act" 65 "$rc"
  check "site_outdated marker" grep -Fq site_outdated <<<"$out"
done
out="$(remote 'demo config-status')"; rc=$?
expect_rc "old site supports config-status without sourcing its library" 0 "$rc"
check "no release on uninitialized site" grep -Fxq 'release: none' <<<"$out"
for version in 1 2bad; do
  printf '%s\n' "$version" >"$mapped/deploy/PROTOCOL"
  out="$(remote 'demo rebuild' 2>&1)"; rc=$?
  expect_rc "old or malformed version $version" 65 "$rc"
done
echo 3 >"$mapped/deploy/PROTOCOL"
out="$(remote 'demo rebuild' 2>&1)"; rc=$?
expect_rc "newer protocol maps rebuild" 7 "$rc"
check "rebuild uses only --rebuild" grep -Fxq "$mapped|--rebuild|1" "$W/remote-calls"
for cmd in 'hello demo' 'demo set-file' 'demo set-file other' 'demo set-env KEY=' 'demo config-status more'; do
  out="$(remote "$cmd" 2>&1)"; rc=$?
  expect_rc "refuse extra command or arguments" 64 "$rc"
done
printf 'demo %s\n' "$REPO" >"$registry"

echo "T16  validate all changes before writing"
canary=VXSecretCanary230071
capture="$W/config-output"
: >"$capture"
request() { # exit code, action, test label. Keep potentially sensitive output out of test failures.
  out="$(remote "demo $2" 2>"$W/config-err")"; rc=$?
  { printf '%s\n' "$out"; cat "$W/config-err"; } >>"$capture"
  expect_rc "$3" "$1" "$rc"
}
change() { printf 'site-kit-env 1\n'; printf '%s\n' "$@"; }
valid() { change GA4_PROPERTY_ID=123456; }
write_env <<EOF
OPENAI_API_KEY=$canary
SITE_KIT_ROLE=hub
EOF
for act in set-env 'set-file google' rebuild; do
  request 65 "$act" "hub_self on $act" </dev/null
  check "hub_self marker" grep -q hub_self "$W/config-err"
done
request 0 config-status "hub may report its own status"
check "reports hub role" grep -Fxq 'role: hub' <<<"$out"
printf 'OPENAI_API_KEY=%s\n' "$canary" | write_env
state="$REPO/.deploy/state"
backups="$REPO/.deploy/env-backups"
image="$W/docker/images/demo-api_release-one"
mv "$state" "$W/state"
request 65 set-env "no state file" < <(valid)
echo current_tag= >"$state"
request 65 set-env "empty current_tag" < <(valid)
mv "$W/state" "$state"
request 65 set-env "no local image" < <(valid)
touch "$image"
printf 'SITE_SLUG=demo\n' >>"$REPO/.env"
request 65 set-env "duplicate key in old dotenv" < <(valid)
printf "OPENAI_API_KEY=%s\nSTRIPE_SECRET_KEY='sk_live_1234567890'\n" "$canary" | write_env
cp "$REPO/.env" "$W/initial"
request 66 set-env "missing protocol header" <<<"GA4_PROPERTY_ID=123456"
request 66 set-env "unknown change version" <<< $'site-kit-env 2\nGA4_PROPERTY_ID=123456'
request 66 set-env "empty list" <<<"site-kit-env 1"
request 66 set-env "missing assignment" < <(change "$canary")
request 66 set-env "duplicate change" < <(change GA4_PROPERTY_ID=123456 GA4_PROPERTY_ID=234567)
request 66 set-env "41 changes" < <(awk 'BEGIN {print "site-kit-env 1"; for (i=1; i<=41; i++) print "GA4_PROPERTY_ID="}')
request 66 set-env "CRLF not allowed" < <(printf 'site-kit-env 1\r\nGA4_PROPERTY_ID=123456\r\n')
request 66 set-env "NUL in input" < <(printf 'site-kit-env 1\nOPENAI_API_KEY=%s\0\n' "$canary")
request 66 set-env "oversized payload" < <(printf '%065537d' 1)
for key in LICENSE_SIGNING_SECRET SITE_SLUG SITE_KIT_ROLE HUB_LAN_ADDRESS SITE_WEB_BIND HUB_SSH_KEY_FILE ADMIN_EMAILS CF_ACCESS_AUD GA4_CREDENTIALS_HOST_PATH GA4_CREDENTIALS_FILE PORT DATA_DIR NEXT_PUBLIC_NEW; do
  request 66 set-env "forbidden key $key" < <(change "$key=$canary")
  check "refusal never echoes an unrecognized name" grep -Fxq 'site-kit-remote: key not allowed' "$W/config-err"
done
request 66 set-env "arbitrary key name stays private" < <(change "$canary=")
check "fixed unknown-key refusal" grep -Fxq 'site-kit-remote: key not allowed' "$W/config-err"
for char in "'" '\' '$' '`' $'\t' $'\177' '密'; do
  request 66 set-env "forbidden character" < <(change "OPENAI_API_KEY=$canary$char")
done
request 66 set-env "leading space" < <(change "OPENAI_API_KEY= $canary")
request 66 set-env "trailing space" < <(change "OPENAI_API_KEY=$canary ")
request 66 set-env "over 4096 bytes" < <(change "OPENAI_API_KEY=$(printf '%04097d' 1)")
while IFS= read -r assignment; do
  request 66 set-env "bad format or cross-check ${assignment%%=*}" < <(change "$assignment")
done <<'INVALID'
STRIPE_SECRET_KEY=sk_prod_1234567890
STRIPE_SECRET_KEY=rk_live_123456789
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=sk_live_1234567890
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_1234567890
STRIPE_WEBHOOK_SECRET=whsec_123456789!
STRIPE_PAYMENT_METHOD_CONFIGURATION=pmc_a-b
GA4_PROPERTY_ID=12345
GA4_PROPERTY_ID=1234567890123
GSC_SITE_URL=sc-domain:EXAMPLE.COM
GSC_SITE_URL=https://example.com/?oops
BING_SITE_URL=http://example.com/
BING_SITE_URL=https://example.com
INDEXNOW_KEY=short
INDEXNOW_KEY=a_bad_key
MAIL_FROM=Joe (Site) <joe@example.org>
MAIL_FROM=joe@example
MONITOR_ALERT_EMAIL=Joe <joe@example.org>
NEXT_PUBLIC_GTM_ID=GTM-1abc
NEXT_PUBLIC_CF_ANALYTICS_TOKEN=123456789012345
NEXT_PUBLIC_TURNSTILE_SITE_KEY=1234567
AI_CITATIONS_OPENAI_BASE_URL=http://example.org
AI_CITATIONS_OPENAI_BASE_URL=https://user:pass@example.org
AI_CITATIONS_OPENAI_BASE_URL=https://example.org/a?b
AI_CITATIONS_OPENAI_BASE_URL=https://example.org/#x
AI_CITATIONS_OPENAI_BASE_URL=https://example.org/a b
AI_CITATIONS_OPENAI_BASE_URL=https://example.org:99999
AI_CITATIONS_OPENAI_BASE_URL=https:///path
AI_CITATIONS_OPENAI_MODEL=two words
AI_CITATIONS_GEMINI_MODEL=?
AI_CITATIONS_PERPLEXITY_MODEL=#
BING_WEBMASTER_API_KEY=short
TURNSTILE_SECRET_KEY=short
RESEND_API_KEY=short
OPENAI_API_KEY=short
GEMINI_API_KEY=short
PERPLEXITY_API_KEY=short
RESEND_API_KEY=123456789012
AI_CITATIONS_OPENAI_BASE_URL=https://example.org/v1
INVALID
request 66 set-env "Resend requires mail in resulting environment" < <(change "RESEND_API_KEY=$canary" MAIL_FROM=)
request 66 set-env "mode mismatch in single input" < <(change STRIPE_SECRET_KEY=rk_test_1234567890 NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_1234567890)
check "all refusals leave .env untouched" cmp "$REPO/.env" "$W/initial"
check "no backups on refusal" test ! -e "$backups"
mkdir "$REPO/.deploy/lock.d"
if command -v flock >/dev/null; then exec 8>"$REPO/.deploy/lock"; flock -n 8; fi
request 1 set-env "held lock stops set-env" < <(valid)
check "lock diagnostic" grep -Fq 'another deploy is running' "$W/config-err"
request 1 'set-file google' "held lock stops file change" </dev/null
if command -v flock >/dev/null; then exec 8>&-; fi
rmdir "$REPO/.deploy/lock.d"

echo "T17  env transactions and status"
: >"$W/docker/up"
: >"$W/docker/demo.compose-bind"
write_env <<'ENV'
SITE_WEB_BIND=bad
# keep first
  MAIL_FROM = old@example.com
# keep middle
    LICENSE_SIGNING_SECRET =
  RESEND_API_KEY  =
NEXT_PUBLIC_GTM_ID=GTM-ABCD
NEXT_PUBLIC_OTHER='hello world'
# keep last
ENV
request 0 config-status "config-status ignores a site's invalid SITE_WEB_BIND"
request 0 status "status with an invalid SITE_WEB_BIND"
check "dispatcher runs Compose status on loopback" grep -Fxq 'ps 127.0.0.1' "$W/docker/demo.compose-bind"
cp "$REPO/.env" "$W/initial"
mkdir -p "$backups"
for n in {0..9}; do touch "$backups/20010101T00000${n}Z.env"; done
request 0 set-env "absent and empty are equivalent" < <(change GA4_PROPERTY_ID= RESEND_API_KEY=)
check "no-op reports no action" test "$out" = $'restarted: no\nrebuild_needed: no'
check "no-op leaves file alone" cmp "$W/initial" "$REPO/.env"
request 0 set-env "set Resend and generate signing secret" < <(change "MAIL_FROM=Demo Store <a+tag@example.org>" "RESEND_API_KEY=$canary")
check "license generated" grep -Fxq 'generated: LICENSE_SIGNING_SECRET' <<<"$out"
check "generation has no duplicate changed line" omits 'changed: LICENSE_SIGNING_SECRET' <<<"$out"
check "reports changed key name" grep -Fxq 'changed: RESEND_API_KEY' <<<"$out"
check "only API recreated at current_tag" test "$(cat "$W/docker/up")" = 'release-one force=yes api'
check "set-env runs Compose on loopback" grep -Fxq 'up 127.0.0.1' "$W/docker/demo.compose-bind"
check "set-env leaves the site's bind setting alone" grep -Fxq 'SITE_WEB_BIND=bad' "$REPO/.env"
check "API-only report" test "$(tail -n 2 <<<"$out")" = $'restarted: api\nrebuild_needed: no'
check "no duplicate key and dotenv parses" awk -f "$parser" "$REPO/.env"
check "edited lines in place with comments and quotes" cmp - <(tail -n 8 "$REPO/.env" | sed "s/^LICENSE_SIGNING_SECRET='[a-f0-9]\\{64\\}'$/LICENSE_OK/") <<EOF
# keep first
MAIL_FROM='Demo Store <a+tag@example.org>'
# keep middle
LICENSE_OK
RESEND_API_KEY='$canary'
NEXT_PUBLIC_GTM_ID=GTM-ABCD
NEXT_PUBLIC_OTHER='hello world'
# keep last
EOF
license_digest="$(grep '^LICENSE_SIGNING_SECRET=' "$REPO/.env" | shasum)"
snapshot="$(find "$backups" -name '*.env' | sort | tail -n 1)"
check "snapshot is original contents" cmp "$snapshot" "$W/initial"
check "exactly 10 snapshots" test "$(find "$backups" -name '*.env' | wc -l)" -eq 10
check "oldest removed" test ! -e "$backups/20010101T000000Z.env"
check "backup and dotenv modes" test "$(mode_of "$backups") $(mode_of "$snapshot") $(mode_of "$REPO/.env")" = '700 600 600'
request 66 set-env "cannot clear required sender" < <(change MAIL_FROM=)
request 0 set-env "public-only change" < <(change NEXT_PUBLIC_GTM_ID=GTM-X123)
check "no new restart" test "$(wc -l <"$W/docker/up")" -eq 1
check "public-only report" test "$out" = $'changed: NEXT_PUBLIC_GTM_ID\nrestarted: no\nrebuild_needed: yes'
request 0 set-env "all other formats and a matching Stripe pair" < <(change \
  "STRIPE_SECRET_KEY=rk_test_$canary" NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_1234567890 \
  "STRIPE_WEBHOOK_SECRET=whsec_+/=_-$canary" STRIPE_PAYMENT_METHOD_CONFIGURATION=pmc_01 \
  GA4_PROPERTY_ID=123456 GSC_SITE_URL=sc-domain:foo.example BING_SITE_URL=https://example.org:443/foo_1-~/ \
  "BING_WEBMASTER_API_KEY=$canary" INDEXNOW_KEY=public-001 MONITOR_ALERT_EMAIL=ops@example.org \
  "TURNSTILE_SECRET_KEY=$canary" NEXT_PUBLIC_TURNSTILE_SITE_KEY=abc_D-00 \
  NEXT_PUBLIC_CF_ANALYTICS_TOKEN=abcdefghijklmn_1 "PERPLEXITY_API_KEY=$canary" \
  "OPENAI_API_KEY=$canary" "GEMINI_API_KEY=$canary" AI_CITATIONS_PERPLEXITY_MODEL=a-1.2 \
  AI_CITATIONS_OPENAI_MODEL=vendor/group:model AI_CITATIONS_GEMINI_MODEL=g_3 \
  AI_CITATIONS_OPENAI_BASE_URL=https://example.org/v1)
check "does not generate a second time" omits generated <<<"$out"
check "license unchanged" test "$(grep '^LICENSE_SIGNING_SECRET=' "$REPO/.env" | shasum)" = "$license_digest"
check "new keys grouped below comment" grep -Fxq '# set by site-kit hub' "$REPO/.env"
check "IndexNow requests restart and rebuild" test "$(tail -n 2 <<<"$out")" = $'restarted: api\nrebuild_needed: yes'
request 0 config-status "config-status reports all fields"
check "all 23 allow-listed env keys" test "$(grep -c '^env: ' <<<"$out")" = 23
for name in STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET RESEND_API_KEY BING_WEBMASTER_API_KEY TURNSTILE_SECRET_KEY PERPLEXITY_API_KEY OPENAI_API_KEY GEMINI_API_KEY; do
  check "$name hidden" grep -Fxq "env: $name set …0071" <<<"$out"
done
for line in 'env: MAIL_FROM set Demo Store <a+tag@example.org>' 'env: INDEXNOW_KEY set public-001' \
  'google: absent' 'license_signing_secret: set' 'frontend_stale: yes' 'role: site' 'release: release-one'; do
  check "$line" grep -Fxq "$line" <<<"$out"
done
check "UTC mtime" grep -Eq '^env_changed_at: [0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' <<<"$out"
request 66 set-env "cannot clear base while key still set" < <(change AI_CITATIONS_OPENAI_BASE_URL=)
request 0 set-env "base change allowed with explicit key removal" < <(change AI_CITATIONS_OPENAI_BASE_URL=https://api.example.org:443/v1 OPENAI_API_KEY=)
check "clear leaves bare assignment" grep -Fxq 'OPENAI_API_KEY=' "$REPO/.env"
cp "$REPO/.env" "$W/initial"
printf '\nparsed && /^GEMINI_API_KEY=.*reject_candidate/ { print $0 > "/dev/stderr"; exit 2 }\n' >>"$parser"
env_inode="$(inode_of "$REPO/.env")"
: >"$W/docker/up"
request 1 set-env "installed parser rejects candidate on second pass" < <(change "GEMINI_API_KEY=reject_candidate_$canary")
check "rejected candidate is never published" cmp "$W/initial" "$REPO/.env"
check "early refusal keeps original inode" test "$(inode_of "$REPO/.env")" = "$env_inode"
check "early refusal never restarts API" test ! -s "$W/docker/up"
check "early refusal reports no restoration" test -z "$out"
cp "$SRC/deploy/dotenv.awk" "$parser"
for failure in api_unhealthy api_fail_smoke fail_up_once; do
  touch "$W/docker/$failure"; : >"$W/docker/up"
  request 1 set-env "restores after $failure" < <(change "GEMINI_API_KEY=changed-$canary")
  check "restoration marker" test "$out" = 'restored: yes'
  check "byte-for-byte restore" cmp "$W/initial" "$REPO/.env"
  check "recreate before and after restoration" test "$(grep -Fxc 'release-one force=yes api' "$W/docker/up")" = 2
  rm -f "$W/docker/$failure"
done
write_env <<'ENV'
OPENAI_API_KEY=12345678901
BING_WEBMASTER_API_KEY=123456789012
MAIL_FROM=
ENV
rm -f "$REPO/.deploy/public-env.sha256"
request 0 config-status "status with legacy short secrets"
for line in 'env: OPENAI_API_KEY set …' 'env: BING_WEBMASTER_API_KEY set …9012' 'env: MAIL_FROM empty' 'env: RESEND_API_KEY absent' 'license_signing_secret: absent' 'frontend_stale: no'; do
  check "$line" grep -Fxq "$line" <<<"$out"
done
request 0 set-env "Stripe alone generates an absent signing secret" < <(change "STRIPE_SECRET_KEY=sk_live_$canary")
check "signing key appended once" test "$(grep -c '^LICENSE_SIGNING_SECRET=' "$REPO/.env")" = 1

echo "T18  Google bind mount transaction"
google="$home/.config/site-kit/demo/ga4.json"
account() {
  printf '{\n"type" :\n"service_account", "client_email":"%s@example.org", "private_key":"%s", "text":"中文"\n}\n' "$1" "$canary"
}
for path in '' /dev/null relative.json "$W/missing.json" "$REPO/.env/ga4.json" "$W"; do
  printf 'GA4_CREDENTIALS_HOST_PATH=%s\n' "$path" | write_env
  request 0 config-status "Google status without a regular credentials file"
  check "Google file absent" grep -Fxq 'google: absent' <<<"$out"
done
printf 'GA4_CREDENTIALS_HOST_PATH=%s/invalid.json\n' "$W" | write_env
printf '{"private_key":"%s"' "$canary" >"$W/invalid.json"
request 0 config-status "malformed Google credentials"
check "malformed Google file unreadable" grep -Fxq 'google: unreadable' <<<"$out"
check "Google status omits the credentials path" omits "$W/invalid.json" <"$capture"
ln -s loop.json "$W/loop.json"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/loop.json\n' "$W" | write_env
request 0 config-status "Google credentials symlink loop"
check "Google stat error distinct from absence" grep -Fxq 'google: unreadable' <<<"$out"
printf 'GA4_CREDENTIALS_HOST_PATH=/dev/null\n' | write_env
cp "$REPO/.env" "$W/initial"
request 66 'set-file google' "wrong account type" <<< '{"type":"bad","private_key":"","client_email":""}'
request 66 'set-file google' "missing private key" <<< '{"type":"service_account","client_email":"a@example.org"}'
request 66 'set-file google' "missing client email" <<< '{"type":"service_account","private_key":"test"}'
request 66 'set-file google' "invalid UTF-8" < <(account first; printf '\377')
request 66 'set-file google' "NUL in JSON" < <(account first; printf '\0')
request 66 'set-file google' "Google input over 64 KiB" < <(account first; printf '%65536s' '')
if PATH="$W/bin:$PATH" command -v setfacl >/dev/null; then
  echo "  skipped: this machine has setfacl, so the missing-ACL refusal cannot be shown"
else
  STUB_UID=502 request 65 'set-file google' "owner other than UID 1000 needs setfacl" < <(account first)
  check "ACL tool refusal" grep -Fxq 'site-kit-remote: install the acl package so the API can read the Google file' "$W/config-err"
fi
# Fixture setfacl: records the call; ACLs themselves are a host feature.
cat >"$W/bin/setfacl" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB_DOCKER/setfacl"
[ ! -e "$STUB_DOCKER/setfacl_fail" ]
STUB
chmod +x "$W/bin/setfacl"
: >"$W/docker/setfacl"
mv "$image" "$W/image"
request 65 'set-file google' "Google requires current image" < <(account first)
mv "$W/image" "$image"
check "no file written before preconditions" test ! -e "$google"
printf '\nparsed && /^GA4_CREDENTIALS_HOST_PATH=.*ga4.json/ { exit 2 }\n' >>"$parser"
env_inode="$(inode_of "$REPO/.env")"
: >"$W/docker/up"
request 1 'set-file google' "candidate rejected after writing an unmounted file" < <(account first)
check "unmounted upload rolled back" test ! -e "$google"
check "file rollback is reported" test "$out" = 'restored: yes'
check "unpublished mount leaves .env inode alone" test "$(inode_of "$REPO/.env")" = "$env_inode"
check "unmounted upload never restarts API" test ! -s "$W/docker/up"
cp "$SRC/deploy/dotenv.awk" "$parser"
touch "$W/docker/api_fail_smoke"
request 1 'set-file google' "bad first upload" < <(account first)
check "failed first upload reports restore" grep -Fxq 'restored: yes' <<<"$out"
check "failed upload keeps /dev/null" cmp "$W/initial" "$REPO/.env"
check "failed upload leaves no file" test ! -e "$google"
rm "$W/docker/api_fail_smoke"
ln -s "$W" "$W/home-parent"
STUB_HOME="$W/home-parent/remote-home" request 0 'set-file google' "create service account under symlinked home parent" < <(account first)
check "default host mount path and exact report" test "$out" = $'changed: GA4_CREDENTIALS_HOST_PATH\nchanged: google\nrestarted: api\nrebuild_needed: no'
check "write host mount" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='$google'" "$REPO/.env"
check "Google file contents" cmp "$google" <(account first)
check "folder 0700 and file 0400" test "$(mode_of "${google%/*}") $(mode_of "$google")" = '700 400'
check "UID 1000 owner needs no ACL" test ! -s "$W/docker/setfacl"
check "API read check after upload" grep -Fq 'exec demo-api node -e' "$W/docker/calls"
request 0 config-status "Google status"
check "only Google email" grep -Fxq 'google: present client_email=first@example.org' <<<"$out"
if [ "$EUID" -eq 0 ]; then
  echo "  skipped: root bypasses mode 000 on the Google credentials file and directory"
else
  chmod 000 "$google"
  request 0 config-status "Google credentials file denies reads"
  chmod 400 "$google"
  check "Google read error distinct from absence" grep -Fxq 'google: unreadable' <<<"$out"
  chmod 000 "${google%/*}"
  request 0 config-status "Google credentials directory denies access"
  chmod 700 "${google%/*}"
  check "inaccessible Google file unreadable" grep -Fxq 'google: unreadable' <<<"$out"
  check "Google access error leaves later fields intact" grep -Fxq 'role: site' <<<"$out"
  check "no credentials path in status" omits "$google" <<<"$out"
  check "no traceback or diagnostics for Google access error" test ! -s "$W/config-err"
fi
inode="$(inode_of "$google")"
env_inode="$(inode_of "$REPO/.env")"
: >"$W/docker/up"
request 0 'set-file google' "replace file without changing .env" < <(account next)
check "new file inode" test "$(inode_of "$google")" != "$inode"
check "same env inode" test "$(inode_of "$REPO/.env")" = "$env_inode"
check "still forces recreation" test "$(cat "$W/docker/up")" = 'release-one force=yes api'
check "successful replacement discards private rollback copy" test ! -e "$google.bak"
touch "$W/docker/api_unhealthy"
request 1 'set-file google' "restore failed replacement" < <(account third)
check "previous file recovered" cmp "$google" <(account next)
request 1 'set-file google' "restore failed removal" </dev/null
check "previous source and mount restored" cmp "$google" <(account next)
check "restored mount points at file" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='$google'" "$REPO/.env"
rm "$W/docker/api_unhealthy"
STUB_UID=502 request 0 'set-file google' "remove managed file without UID 1000" </dev/null
check "removal report" grep -Fxq 'removed: google' <<<"$out"
check "managed file deleted" test ! -e "$google"
check "reset mount" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='/dev/null'" "$REPO/.env"
ln -s "$W/initial" "$google"
request 65 'set-file google' "refuse symlink" < <(account bad)
rm "$google"
rmdir "${google%/*}"
ln -s "$W" "${google%/*}"
request 65 'set-file google' "refuse symlinked managed folder" < <(account bad)
rm "${google%/*}"
ln -s "$REPO/deploy" "$W/checkout-alias"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/checkout-alias/test.json\n' "$W" | write_env
request 65 'set-file google' "refuse symlinked path into checkout" < <(account bad)
printf 'GA4_CREDENTIALS_HOST_PATH=%s/missing-parent/test.json\n' "$W" | write_env
env_inode="$(inode_of "$REPO/.env")"
: >"$W/docker/up"
request 65 'set-file google' "refuse missing custom parent" < <(account bad)
check "exact missing-parent refusal" grep -Fxq 'site-kit-remote: unsafe GA4_CREDENTIALS_HOST_PATH' "$W/config-err"
check "missing parent leaves .env untouched" test "$(inode_of "$REPO/.env")" = "$env_inode"
check "missing parent never recreates the API" test ! -s "$W/docker/up"
check "missing parent remains absent" test ! -e "$W/missing-parent"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/deploy/test.json\n' "$REPO" | write_env
request 65 'set-file google' "refuse checkout path" < <(account bad)
printf 'GA4_CREDENTIALS_HOST_PATH=%s/custom.json\n' "$W" | write_env
touch "$W/docker/api_fail_smoke"
request 1 'set-file google' "disconnect with already missing custom source fails smoke" </dev/null
check "rollback avoids mounting a missing custom source" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='/dev/null'" "$REPO/.env"
rm "$W/docker/api_fail_smoke"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/custom.json\n' "$W" | write_env
request 0 'set-file google' "write to custom outside path" < <(account custom)
request 0 'set-file google' "disconnect custom path" </dev/null
check "custom path not deleted" cmp "$W/custom.json" <(account custom)
printf 'GA4_CREDENTIALS_HOST_PATH=%s/home-parent/custom.json\n' "$W" | write_env
request 0 'set-file google' "custom parent may link outside the checkout" < <(account linked)
check "custom file replaced via resolved parent" cmp "$W/custom.json" <(account linked)

# Deploy users other than UID 1000: the file keeps 0400 and gets an ACL entry for the API.
printf 'GA4_CREDENTIALS_HOST_PATH=/dev/null\n' | write_env
: >"$W/docker/setfacl"
STUB_UID=1001 request 0 'set-file google' "upload as UID 1001" < <(account acl)
check "ACL replaced whole, UID 1000 read only, on the unpublished file" \
  grep -Eq "^--set u::r,g::-,o::-,u:1000:r,m::r ${google%/*}/\.ga4\.json\..+$" "$W/docker/setfacl"
check "UID 1001 upload file" cmp "$google" <(account acl)
touch "$W/docker/setfacl_fail"
STUB_UID=1001 request 1 'set-file google' "ACL failure rolls back" < <(account other)
rm "$W/docker/setfacl_fail"
check "ACL failure keeps the previous file" cmp "$google" <(account acl)
touch "$W/docker/api_cannot_read"
STUB_UID=1001 request 1 'set-file google' "API read failure rolls back" < <(account other)
rm "$W/docker/api_cannot_read"
check "API read failure is named" grep -Fxq 'site-kit-remote: the API cannot read the new Google file' "$W/config-err"
check "API read failure keeps the previous file" cmp "$google" <(account acl)
check "API read failure keeps the mount" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='$google'" "$REPO/.env"
# Deploy users other than UID 1000 keep the file in the managed folder, even when .env names another path.
rm -f "$W/custom.json"
account custom >"$W/custom.json"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/custom.json\n' "$W" | write_env
STUB_UID=1001 request 0 'set-file google' "UID 1001 upload moves a custom path to the managed folder" < <(account managed)
check "UID 1001 upload mounted from the managed folder" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='$google'" "$REPO/.env"
check "UID 1001 upload leaves the custom file alone" cmp "$W/custom.json" <(account custom)

# A manual file in a folder the deploy user cannot write (such as /etc/<slug>): keep it, use the managed file.
mkdir -p "$W/manual"
account manual >"$W/manual/ga4.json"
chmod 400 "$W/manual/ga4.json"
ln -s ../custom.json "$W/manual/link.json"
mkdir -p "$REPO/readonly"
chmod 555 "$W/manual" "$REPO/readonly"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/manual/link.json\n' "$W" | write_env
request 65 'set-file google' "refuse a symlink in a read-only folder" < <(account bad)
printf 'GA4_CREDENTIALS_HOST_PATH=%s/readonly/ga4.json\n' "$REPO" | write_env
request 65 'set-file google' "refuse a read-only folder inside the checkout" < <(account bad)
chmod 755 "$REPO/readonly"
rmdir "$REPO/readonly"
printf 'GA4_CREDENTIALS_HOST_PATH=%s/manual/ga4.json\n' "$W" | write_env
# First move off a manual file, with no managed file yet: a failure deletes the new file and keeps the old mount.
rm -f "$google"
cp "$REPO/.env" "$W/before-move"
touch "$W/docker/api_cannot_read"
request 1 'set-file google' "failed first move off a read-only manual folder" < <(account moved)
rm "$W/docker/api_cannot_read"
check "failed first move deletes the new managed file" test ! -e "$google"
check "failed first move keeps the manual mount" cmp "$W/before-move" "$REPO/.env"
check "failed first move leaves the manual file" cmp "$W/manual/ga4.json" <(account manual)
: >"$W/docker/up"
printf '\n%s\n' 'parsed && /^GA4_CREDENTIALS_HOST_PATH=.*config\/site-kit\/demo/ { exit 2 }' >>"$parser"
request 1 'set-file google' "move rejected before .env changes" < <(account moved)
cp "$SRC/deploy/dotenv.awk" "$parser"
check "rejected move never restarts the API" test ! -s "$W/docker/up"
check "rejected move keeps the manual mount" cmp "$W/before-move" "$REPO/.env"
request 0 'set-file google' "upload moves off a read-only manual folder" < <(account moved)
check "managed file now mounted" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='$google'" "$REPO/.env"
check "managed file has the upload" cmp "$google" <(account moved)
check "manual file untouched" cmp "$W/manual/ga4.json" <(account manual)
printf 'GA4_CREDENTIALS_HOST_PATH=%s/manual/ga4.json\n' "$W" | write_env
request 0 'set-file google' "disconnect a read-only manual folder" </dev/null
check "disconnect points at /dev/null" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='/dev/null'" "$REPO/.env"
check "disconnect keeps the manual file" cmp "$W/manual/ga4.json" <(account manual)
if [ "$EUID" -eq 0 ]; then
  echo "  skipped: root can enter a mode 000 folder"
else
  chmod 000 "$W/manual"
  printf 'GA4_CREDENTIALS_HOST_PATH=%s/manual/ga4.json\n' "$W" | write_env
  request 0 'set-file google' "upload moves off a folder the deploy user cannot enter" < <(account hidden)
  check "hidden manual folder replaced by managed file" grep -Fxq "GA4_CREDENTIALS_HOST_PATH='$google'" "$REPO/.env"
  printf 'GA4_CREDENTIALS_HOST_PATH=%s/manual/ga4.json\n' "$W" | write_env
  cp "$REPO/.env" "$W/before-hidden"
  rm -f "$google"
  touch "$W/docker/api_fail_smoke"
  request 1 'set-file google' "failed move off a hidden folder restores its mount" < <(account hidden2)
  rm "$W/docker/api_fail_smoke"
  check "hidden mount restored, not reset to /dev/null" cmp "$W/before-hidden" "$REPO/.env"
  check "failed move off a hidden folder deletes the new file" test ! -e "$google"
  chmod 555 "$W/manual"
fi
chmod 755 "$W/manual"
check "no canary in either output stream, command log, release log or backup names" omits "$canary" \
  < <(cat "$capture" "$W/docker/calls" "$W/docker/up" "$W/remote-calls"; find "$REPO/.deploy" -name '*.log' -exec cat {} +; find "$backups" -print)

echo "T19  public build inputs, rebuild and rollback"
reset_all
# Log the fixture VCS calls (in stub mode this resolves only to vcs-stub.py).
export STUB_VCS_BIN="$(command -v git)"
cat >"$W/bin/git" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB_DOCKER/vcs"
exec "$STUB_VCS_BIN" "$@"
EOF
chmod +x "$W/bin/git"
printf 'a\n' >"$W/dev/file.txt"; cp "$W/dev/file.txt" "$W/dev/server/version"
gitdev add -A && gitdev commit -q -m "public-a" && gitdev push -q origin main 2>/dev/null
write_env <<'ENV'
NEXT_PUBLIC_Z='the last one' # stripped
NEXT_PUBLIC_EMPTY=
INDEXNOW_KEY=abc-def-012345
NEXT_PUBLIC_A="first"
OPENAI_API_KEY=legacy-secret
ENV
active="$REPO/.deploy/public-env.sha256"
hash_a="$(printf 'INDEXNOW_KEY=abc-def-012345\nNEXT_PUBLIC_A=first\nNEXT_PUBLIC_Z=the last one\n' | shasum -a 256 | awk '{print $1}')"
out="$(STUB_INDEX_FILE=abc-def-012345 run update.sh)"; rc=$?
expect_rc "initial release with IndexNow" 0 "$rc" "$out"
tag_a="$(head_tag)"
sha_a="$(git -C "$REPO" rev-parse HEAD)"
check "public key file in web context" test "$(cat "$W/docker/index-file")" = abc-def-012345
check "public key absent from checkout" test ! -e "$REPO/public/abc-def-012345.txt"
check "hash uses parsed sorted public values" grep -Fxq "$hash_a" "$active"
check "hash per image tag" cmp "$active" "$REPO/.deploy/public-env.$tag_a.sha256"
request 0 config-status "status agrees with build"
check "frontend fresh" grep -Fxq 'frontend_stale: no' <<<"$out"
if [ "$EUID" -eq 0 ]; then
  echo "  skipped: root bypasses mode 000 on the frontend hash and .deploy directory"
else
  active_mode="$(mode_of "$active")"
  chmod 000 "$active"
  request 0 config-status "frontend hash file denies reads"
  chmod "$active_mode" "$active"
  check "frontend freshness unknown after read error" grep -Fxq 'frontend_stale: unknown' <<<"$out"
  deploy_mode="$(mode_of "$REPO/.deploy")"
  chmod 000 "$REPO/.deploy"
  request 0 config-status "frontend hash directory denies access"
  chmod "$deploy_mode" "$REPO/.deploy"
  check "frontend freshness unknown" grep -Fxq 'frontend_stale: unknown' <<<"$out"
  check "frontend access error leaves later fields intact" grep -Fxq 'role: site' <<<"$out"
  check "no traceback or diagnostics for frontend access error" test ! -s "$W/config-err"
fi
request 0 set-env "IndexNow alone changes both services" < <(change INDEXNOW_KEY=changed-1234)
check "API and rebuild flags" test "$out" = $'changed: INDEXNOW_KEY\nrestarted: api\nrebuild_needed: yes'
request 0 config-status "read pending change"
check "pending key file" grep -Fxq 'frontend_stale: yes' <<<"$out"

mkdir -p "$W/dev/public"
echo 'maintained by site' >"$W/dev/public/changed-1234.txt"
printf 'b\n' >"$W/dev/file.txt"; cp "$W/dev/file.txt" "$W/dev/server/version"
gitdev add -A && gitdev commit -q -m "public-b" && gitdev push -q origin main 2>/dev/null
touch "$W/docker/api_fail_smoke"
out="$(STUB_INDEX_FILE=changed-1234 run update.sh)"; rc=$?
expect_rc "bad smoke test for new public values" 1 "$rc" "$out"
check "existing public file never overwritten" grep -Fxq 'maintained by site' "$W/docker/index-file"
check "failed switch retains active hash" grep -Fxq "$hash_a" "$active"
rm "$W/docker/api_fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "switch to B" 0 "$rc" "$out"
sha_b="$(git -C "$REPO" rev-parse HEAD)"
tag_b="$(head_tag)"
check "activate existing tag hash" cmp "$REPO/.deploy/public-env.$tag_b.sha256" "$active"
check "new values now active" test "$(cat "$active")" != "$hash_a"
: >"$W/docker/vcs"
out="$(run update.sh --ref "$sha_b")"; rc=$?
expect_rc "local ref" 0 "$rc" "$out"
check "--ref skips fetch" omits ' fetch ' <"$W/docker/vcs"
cp "$state" "$W/state-b"
sed '/^current_sha=/d' "$W/state-b" >"$state"
out="$(run update.sh --rebuild)"; rc=$?
expect_rc "no current SHA" 1 "$rc"
cp "$W/state-b" "$state"
printf 'NEXT_PUBLIC_GTM_ID=GTM-NEW1\n' >>"$REPO/.env"
: >"$W/docker/vcs"
out="$(run update.sh --rebuild)"; rc=$?
expect_rc "rebuild running commit" 0 "$rc" "$out"
rebuilt="$(cat "$W/docker/demo.running")"
check "unique rebuild tag" grep -Eq "^$tag_b-r[0-9]{14}-[0-9]+$" <<<"$rebuilt"
check "only current_tag moves" cmp "$state" <(sed "s/^current_tag=.*/current_tag=$rebuilt/" "$W/state-b")
check "rebuild changes active hash" test "$(cat "$active")" != "$(cat "$REPO/.deploy/public-env.$tag_b.sha256")"
check "rebuild takes no git fetch, merge or reset" bash -c '! grep -Eq " (fetch|merge|reset) " "$1"' _ "$W/docker/vcs"
request 0 config-status "config-status after rebuild"
check "pending cleared" grep -Fxq 'frontend_stale: no' <<<"$out"
sed 's/^SITE_KEEP_IMAGES=.*/SITE_KEEP_IMAGES=0/' "$REPO/.env" >"$W/edit"
cat "$W/edit" >"$REPO/.env"
out="$(run update.sh --rebuild)"; rc=$?
expect_rc "rebuild again with aggressive image pruning" 0 "$rc" "$out"
check "previous release survives pruning" test -f "$W/docker/images/demo-api_$tag_a"
out="$(run update.sh --rollback)"; rc=$?
expect_rc "rollback after rebuilding twice" 0 "$rc" "$out"
check "rollback reaches previous code" test "$(head_tag)" = "$tag_a"
check "rollback reactivates A's hash" grep -Fxq "$hash_a" "$active"
request 0 config-status "config-status after rollback"
check "frontend pending again" grep -Fxq 'frontend_stale: yes' <<<"$out"
previous_tag="$(sed -n 's/^prev_tag=//p' "$state")"
rm "$REPO/.deploy/public-env.$previous_tag.sha256"
out="$(run update.sh --rollback)"; rc=$?
expect_rc "switch to older images without a known public hash" 0 "$rc" "$out"
check "do not attribute previous images' hash to unknown build" test ! -e "$active"
out="$(run update.sh --rollback)"; rc=$?
expect_rc "return to A with known public values" 0 "$rc" "$out"

# Model a checkout on A and a running release from B.
sed "s/^current_sha=.*/current_sha=$sha_b/" "$state" >"$W/running-b"; cp "$W/running-b" "$state"
: >"$W/docker/vcs"
out="$(STUB_BUILD_SOURCE=b run update.sh --rebuild)"; rc=$?
expect_rc "different HEAD builds both contexts from recorded SHA" 0 "$rc" "$out"
check "no move when release and checkout differ" test "$(git -C "$REPO" rev-parse HEAD)" = "$sha_a"
touch "$W/docker/api_fail_smoke"
out="$(run update.sh --rebuild)"; rc=$?
expect_rc "rebuild failure" 1 "$rc"
check "failure never resets HEAD" omits ' reset ' <"$W/docker/vcs"
rm "$W/docker/api_fail_smoke"
ln -s ../file.txt "$W/dev/public/unsafe-key.txt"
gitdev add -A && gitdev commit -q -m "symlink" && gitdev push -q origin main 2>/dev/null
printf 'INDEXNOW_KEY=unsafe-key\n' | write_env
out="$(run update.sh)"; rc=$?
expect_rc "IndexNow symlink refused" 1 "$rc"
check "reports symlink refusal" grep -Fq 'IndexNow path is a symlink' <<<"$out"

# ---------- webhook receiver (deploy/webhook.py) ----------
if python3 "$SRC/deploy/tests/webhook-test.py" >"$W/webhook-test.out" 2>&1; then
  pass "webhook receiver: $(tail -n 1 "$W/webhook-test.out")"
else
  fail "webhook receiver" "$(cat "$W/webhook-test.out")"
fi

echo
echo "passed: $PASS   failed: $FAIL"
[ "$FAIL" -eq 0 ]
