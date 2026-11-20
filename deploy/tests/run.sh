#!/usr/bin/env bash
# Tests for deploy/*.sh that need no Docker daemon and no real nginx.
# nginx, docker, curl and ss are replaced by small stubs; git and openssl are real.
# Covers the script logic of T1–T7 (deploy/README.md). It does NOT replace running
# T1, T2, T6–T9 on the real server: request-level nginx behaviour is not exercised here.
#
#   ./deploy/tests/run.sh
set -uo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
W="$(mktemp -d)"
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

# ---------- stubs ----------
mkdir -p "$W/bin" "$W/docker"
cat >"$W/bin/nginx" <<'EOF'
#!/usr/bin/env bash
# Fake nginx: -t fails when a config contains "feestate_broken" or the tree is marked broken.
root=""; action=""
while [ $# -gt 0 ]; do
  case "$1" in
    -c) root="$(dirname "$2")"; shift ;;
    -t) action="t" ;;
    -T) action="T" ;;
    -s) action="s"; shift ;;
  esac
  shift
done
files="$root/nginx.conf"
for f in "$root"/conf.d/*.conf "$root"/sites-enabled/*; do [ -e "$f" ] && files="$files $f"; done
bad() { [ -e "$root/.baseline_broken" ] || grep -qs feestate_broken $files; }
case "$action" in
  t) if bad; then echo "nginx: [emerg] unknown directive" >&2; exit 1; fi; echo "syntax is ok" >&2 ;;
  T) bad && exit 1; for f in $files; do echo "# configuration file $f:"; cat "$f"; done ;;
  s) echo reload >>"$root/.reloads" ;;
esac
EOF
cat >"$W/bin/docker" <<'EOF'
#!/usr/bin/env bash
# Fake docker: remembers images and the running tag in $STUB_DOCKER.
S="$STUB_DOCKER"; mkdir -p "$S/images"
echo "$*" >>"$S/calls"
args="$*"
case "$1" in
  info) exit 0 ;;
  ps) if [ -f "$S/running" ]; then case "$args" in *feestate-api*) echo feestate-api ;; *) echo feestate-web ;; esac; fi; exit 0 ;;
  tag) touch "$S/images/${3//:/_}"; exit 0 ;;
  rmi) rm -f "$S/images/${2//:/_}"; exit 0 ;;
  images) for f in "$S/images/${2}_"*; do [ -e "$f" ] && echo "${f##*_}"; done; exit 0 ;;
  image) [ -e "$S/images/${3//:/_}" ] ;;
  inspect)
    [ -f "$S/running" ] || exit 1
    case "$args" in
      *Config.Image*) case "$args" in *feestate-api*) echo "feestate-api:$(cat "$S/running")" ;; *) echo "feestate-web:$(cat "$S/running")" ;; esac ;;
      *State.Running*) echo true ;;
      *Health.Status*) if [ -e "$S/unhealthy" ] || { [ -e "$S/api_unhealthy" ] && [[ "$args" = *feestate-api* ]]; }; then echo unhealthy; else echo healthy; fi ;;
    esac ;;
  compose)
    case "$2" in
      version) exit 0 ;;
      build) [ -e "$S/fail_build" ] && exit 1; echo x >>"$S/builds"; touch "$S/images/feestate-web_$FEESTATE_TAG" "$S/images/feestate-api_$FEESTATE_TAG"; touch "$S/volume" ;;
      up) echo "$FEESTATE_TAG" >"$S/running"; touch "$S/volume" ;;
      down) rm -f "$S/running" ;;
    esac ;;
  volume) [ "$2" = rm ] && rm -f "$S/volume" ;;
esac
EOF
cat >"$W/bin/curl" <<'EOF'
#!/usr/bin/env bash
# Fake curl for smoke tests: answers what smoke.txt expects, unless told to fail.
url="${!#}"; path="/${url#http://*/}"
if [ -e "$STUB_DOCKER/fail_smoke" ] && [ "$path" = "/il/" ]; then printf 500; exit 0; fi
if [ -e "$STUB_DOCKER/api_fail_smoke" ] && [ "$path" = "/api/health" ]; then printf 500; exit 0; fi
code="$(awk -v p="$path" '$1 == p { print $2 }' "$STUB_SMOKE" "$STUB_SMOKE_API")"
printf '%s' "${code:-404}"
EOF
cat >"$W/bin/ss" <<'EOF'
#!/usr/bin/env bash
[ -n "${STUB_SS_BUSY:-}" ] && echo "LISTEN 0 511 127.0.0.1:$STUB_SS_BUSY 0.0.0.0:*"
exit 0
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
mkcert good 365 "DNS:feestate.com,DNS:*.feestate.com"
mkcert wildcard 365 "DNS:*.feestate.com"
mkcert soon 10 "DNS:feestate.com,DNS:*.feestate.com"
mkcert nowww 365 "DNS:feestate.com"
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
subjectAltName=DNS:feestate.com,DNS:*.feestate.com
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

# ---------- a git origin and a "server" checkout ----------
git init -q --bare "$W/origin.git"
git clone -q "$W/origin.git" "$W/dev" 2>/dev/null
mkdir -p "$W/dev/deploy"
cp -R "$SRC/deploy/lib.sh" "$SRC/deploy/install.sh" "$SRC/deploy/update.sh" "$SRC/deploy/uninstall.sh" "$SRC/deploy/smoke.txt" "$SRC/deploy/smoke-api.txt" "$SRC/deploy/nginx" "$W/dev/deploy/"
cp "$SRC/docker-compose.yml" "$W/dev/"
printf '.deploy/\n.env\n' >"$W/dev/.gitignore"
gitdev() { git -C "$W/dev" -c user.name=test -c user.email=test@example.invalid "$@"; }
gitdev add -A && gitdev commit -q -m "first" && gitdev branch -M main && gitdev push -q origin main 2>/dev/null
git clone -q -b main "$W/origin.git" "$W/server" 2>/dev/null
REPO="$W/server"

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
reloads() { [ -f "$W/nginx/.reloads" ] && wc -l <"$W/nginx/.reloads" | tr -d ' ' || echo 0; }
tree_hash() { (cd "$W/nginx" && find . -type f ! -name '.reloads' -exec shasum {} + | sort | shasum | cut -d' ' -f1); }

run() { # run <script> [args...]   (stdin: /dev/null unless caller redirects)
  local script="$1"; shift
  env PATH="$W/bin:$PATH" FEESTATE_TEST_MODE=1 NGINX_ROOT="$W/nginx" CERT_DIR="$W/cert/feestate.com" \
      NGINX_BIN="$W/bin/nginx" DOCKER_BIN="$W/bin/docker" CURL_BIN="$W/bin/curl" SS_BIN="$W/bin/ss" \
      STUB_DOCKER="$W/docker" STUB_SMOKE="$REPO/deploy/smoke.txt" STUB_SMOKE_API="$REPO/deploy/smoke-api.txt" \
      "$REPO/deploy/$script" "$@" </dev/null 2>&1
}
head_tag() { git -C "$REPO" rev-parse --short=12 HEAD; }

echo "T0  --check is read-only"
reset_all; before="$(tree_hash)"
out="$(run install.sh --check)"; rc=$?
expect_rc "--check passes on a clean host" 0 "$rc" "$out"
check "--check changed nothing" [ "$before" = "$(tree_hash)" ]
check "--check wrote no certificate" [ ! -e "$W/cert" ]

echo "T1  fresh install, certificate pasted"
reset_all
out="$(FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "install" 0 "$rc" "$out"
check "nginx config written" [ -f "$W/nginx/conf.d/feestate.com.conf" ]
check "config has no unrendered placeholder" bash -c "! grep -q '__' '$W/nginx/conf.d/feestate.com.conf'"
check "no IPv6 listener when the host has none" bash -c "! grep -q '\[::\]' '$W/nginx/conf.d/feestate.com.conf'"
check "proxies to loopback:18080" grep -q 'proxy_pass http://127.0.0.1:18080;' "$W/nginx/conf.d/feestate.com.conf"
check "API proxies to loopback:18081" grep -q 'proxy_pass http://127.0.0.1:18081;' "$W/nginx/conf.d/feestate.com.conf"
check "API location precedes root location" bash -c "[ \"\$(grep -n 'location /api/' '$W/nginx/conf.d/feestate.com.conf' | cut -d: -f1)\" -lt \"\$(grep -n 'location / {' '$W/nginx/conf.d/feestate.com.conf' | cut -d: -f1)\" ]"
check "no default_server / http2 in our config" bash -c "! grep -v '^#' '$W/nginx/conf.d/feestate.com.conf' | grep -Eq 'default_server|http2|ssl_protocols'"
check "private key is 0600" bash -c "[ \"\$(stat -c '%a' '$W/cert/feestate.com/origin.key' 2>/dev/null || stat -f '%Lp' '$W/cert/feestate.com/origin.key')\" = 600 ]"
check "nginx reloaded exactly once" [ "$(reloads)" = "1" ]
check "container runs the HEAD image" [ "$(cat "$W/docker/running" 2>/dev/null)" = "$(head_tag)" ]
check "state file written" grep -q "current_tag=$(head_tag)" "$REPO/.deploy/state"
check "private key never printed" bash -c "! printf '%s' \"\$1\" | grep -q 'PRIVATE KEY'" _ "$out"
check "other site's config untouched" grep -q 'server_name other.example' "$W/nginx/conf.d/other.conf"

echo "T1b  optional origin settings stay off by default"
conf="$W/nginx/conf.d/feestate.com.conf"
sed -e "s|$W/cert/feestate.com/origin.pem|__CERT__|g" \
    -e "s|$W/cert/feestate.com/origin.key|__KEY__|g" \
    "$conf" >"$W/rendered-normalized.conf"
check "default config is byte-for-byte the old render" cmp -s "$W/rendered-normalized.conf" "$SRC/deploy/tests/fixtures/feestate.conf.confd.baseline"
check "real-IP directives absent by default" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$conf'"
check "AOP directives absent by default" bash -c "! grep -Eq 'ssl_client_certificate|ssl_verify_client' '$conf'"

echo "T1c  real client IP is opt-in and server-local"
printf 'FEESTATE_REAL_IP=1\n' >"$REPO/.env"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "real-IP refresh" 0 "$rc" "$out"
check "all Cloudflare CIDRs appear in each of our three servers" [ "$(grep -c '^[[:space:]]*set_real_ip_from ' "$conf")" = "$(($(grep -cv '^#' "$REPO/deploy/nginx/cloudflare-ips.txt") * 3))" ]
check "CF-Connecting-IP appears in each of our three servers" [ "$(grep -c 'real_ip_header CF-Connecting-IP;' "$conf")" = "3" ]
check "other site's config has no real-IP directives" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$W/nginx/conf.d/other.conf'"
check "shared nginx.conf has no real-IP directives" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$W/nginx/nginx.conf'"
check "IPv6 trust range is retained without an IPv6 listener" grep -q 'set_real_ip_from 2400:cb00::/32;' "$conf"
printf 'FEESTATE_REAL_IP=0\n' >"$REPO/.env"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "real-IP disabled again" 0 "$rc" "$out"
check "real-IP directives removed" bash -c "! grep -Eq 'set_real_ip_from|real_ip_header' '$conf'"

echo "T1d  Authenticated Origin Pulls is opt-in"
printf 'FEESTATE_AOP_CA=%s\n' "$W/certs/good.pem" >"$REPO/.env"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "valid AOP CA refresh" 0 "$rc" "$out"
check "both TLS servers require client certificates" [ "$(grep -c "ssl_client_certificate $W/certs/good.pem;" "$conf")" = "2" ]
check "both TLS servers enable client verification" [ "$(grep -c 'ssl_verify_client on;' "$conf")" = "2" ]
check "HTTP server has no AOP directives" [ "$(sed -n '1,/^}/p' "$conf" | grep -Ec 'ssl_client_certificate|ssl_verify_client' || true)" = "0" ]
check "other site's config has no AOP directives" bash -c "! grep -Eq 'ssl_client_certificate|ssl_verify_client' '$W/nginx/conf.d/other.conf'"
before="$(tree_hash)"; reload_before="$(reloads)"
printf 'FEESTATE_AOP_CA=%s\n' "$W/certs/missing.pem" >"$REPO/.env"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "missing AOP CA" 3 "$rc" "$out"
check "missing AOP CA changes no nginx file" [ "$before" = "$(tree_hash)" ]
check "missing AOP CA does not reload" [ "$reload_before" = "$(reloads)" ]
printf 'not a certificate\n' >"$W/certs/garbage.pem"
printf 'FEESTATE_AOP_CA=%s\n' "$W/certs/garbage.pem" >"$REPO/.env"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "garbage AOP CA" 3 "$rc" "$out"
check "garbage AOP CA changes no nginx file" [ "$before" = "$(tree_hash)" ]
check "garbage AOP CA does not reload" [ "$reload_before" = "$(reloads)" ]
rm -f "$REPO/.env"
out="$(run install.sh --refresh-nginx)"; rc=$?
expect_rc "AOP disabled again" 0 "$rc" "$out"
check "AOP directives removed" bash -c "! grep -Eq 'ssl_client_certificate|ssl_verify_client' '$conf'"

echo "T2  second run is idempotent"
reload_before="$(reloads)"
out="$(run install.sh)"; rc=$?
expect_rc "re-run" 0 "$rc" "$out"
check "no second reload" [ "$(reloads)" = "$reload_before" ]
check "no rebuild" [ "$(wc -l <"$W/docker/builds" | tr -d ' ')" = "1" ]
check "certificate kept (no backup made)" bash -c "! ls '$W/cert/feestate.com' | grep -q bak"

echo "T2b Debian layout with IPv6"
reset_all debian
out="$(FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "install on sites-available layout" 0 "$rc" "$out"
check "symlink in sites-enabled" [ -L "$W/nginx/sites-enabled/feestate.com.conf" ]
check "IPv6 listeners added" grep -q 'listen \[::\]:443 ssl;' "$W/nginx/sites-available/feestate.com.conf"
check "inherited http-level directive reported" bash -c "printf '%s' \"\$1\" | grep -q 'X-Global'" _ "$out"

echo "T3  certificate problems"
t3() { # name paste-file want-rc
  reset_all
  out="$(FEESTATE_PASTE_SRC="$W/certs/$2" run install.sh)"; rc=$?
  expect_rc "$1" "$3" "$rc" "$out"
  if [ "$3" != "0" ]; then
    check "$1: nothing left in the cert dir" bash -c "[ ! -d '$W/cert/feestate.com' ] || [ -z \"\$(ls -A '$W/cert/feestate.com')\" ]"
    check "$1: no nginx config written" [ ! -e "$W/nginx/conf.d/feestate.com.conf" ]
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
printf 'server {\n    listen 443 ssl;\n    server_name old.example feestate.com;\n}\n' >"$W/nginx/conf.d/legacy.conf"
before="$(tree_hash)"
out="$(FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "server_name already in use" 4 "$rc" "$out"
check "conflict location reported" bash -c "printf '%s' \"\$1\" | grep -q 'legacy.conf:3'" _ "$out"
check "nothing changed" [ "$before" = "$(tree_hash)" ]
reset_all; before="$(tree_hash)"
out="$(STUB_SS_BUSY=18080 FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "port taken by something else" 4 "$rc" "$out"
check "nothing changed" [ "$before" = "$(tree_hash)" ]
reset_all; before="$(tree_hash)"
out="$(STUB_SS_BUSY=18081 FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "API port taken by something else" 4 "$rc" "$out"
check "API port conflict changes nothing" [ "$before" = "$(tree_hash)" ]
reset_all
printf 'STRIPE_SECRET_KEY=sk_fake\n' >"$REPO/.env"; chmod 644 "$REPO/.env"
out="$(run install.sh --check)"; rc=$?
expect_rc "readable secret .env refused" 2 "$rc" "$out"
check "permission fix shown" bash -c "printf '%s' \"\$1\" | grep -q 'chmod 600'" _ "$out"
chmod 600 "$REPO/.env"
out="$(run install.sh --check)"; rc=$?
expect_rc "missing Resend warning is nonfatal" 0 "$rc" "$out"
check "missing Resend warning shown" bash -c "printf '%s' \"\$1\" | grep -q 'buyers will not be able to restore purchases on another device'" _ "$out"
check "Cloudflare rate-limit warning shown" bash -c "printf '%s' \"\$1\" | grep -q 'buyers behind the same Cloudflare edge share API rate limits'" _ "$out"
printf 'STRIPE_SECRET_KEY=sk_fake\nRESEND_API_KEY=re_fake\nFEESTATE_REAL_IP=1\n' >"$REPO/.env"
out="$(run install.sh --check)"; rc=$?
expect_rc "real IP configured with payment secrets" 0 "$rc" "$out"
check "Cloudflare rate-limit warning cleared" bash -c "! printf '%s' \"\$1\" | grep -q 'buyers behind the same Cloudflare edge share API rate limits'" _ "$out"
rm -f "$REPO/.env"
reset_all; touch "$W/nginx/.baseline_broken"
out="$(FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "nginx baseline already broken" 2 "$rc" "$out"

echo "T5  our config breaks nginx -t"
reset_all
sed 's/proxy_read_timeout 30s;/feestate_broken;/' "$REPO/deploy/nginx/feestate.conf.template" >"$W/broken.template"
out="$(FEESTATE_NGINX_TEMPLATE="$W/broken.template" FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh)"; rc=$?
expect_rc "broken template" 5 "$rc" "$out"
check "our config removed again" [ ! -e "$W/nginx/conf.d/feestate.com.conf" ]
check "nginx -t passes afterwards" "$W/bin/nginx" -c "$W/nginx/nginx.conf" -t
check "nginx never reloaded" [ "$(reloads)" = "0" ]
check "no container started" [ ! -e "$W/docker/running" ]

echo "T6  routine release"
reset_all
FEESTATE_PASTE_SRC="$W/certs/paste-good" run install.sh >/dev/null; first="$(head_tag)"
out="$(run update.sh)"; rc=$?
expect_rc "no new commit" 0 "$rc" "$out"
check "nothing rebuilt" [ "$(wc -l <"$W/docker/builds" | tr -d ' ')" = "1" ]
echo "change" >"$W/dev/file.txt"; gitdev add -A; gitdev commit -q -m "second"; gitdev push -q origin main 2>/dev/null
out="$(run update.sh)"; rc=$?
expect_rc "new commit released" 0 "$rc" "$out"
second="$(head_tag)"
check "HEAD moved" [ "$first" != "$second" ]
check "new image is running" [ "$(cat "$W/docker/running")" = "$second" ]
check "both images built at the same tag" bash -c "[ -f '$W/docker/images/feestate-web_$second' ] && [ -f '$W/docker/images/feestate-api_$second' ]"
check "state records the previous release" grep -q "prev_tag=$first" "$REPO/.deploy/state"
check "update.sh did not touch nginx" [ "$(reloads)" = "1" ]

echo "T7  failures leave the old release serving"
echo "bad" >"$W/dev/file.txt"; gitdev add -A; gitdev commit -q -m "third"; gitdev push -q origin main 2>/dev/null
touch "$W/docker/fail_build"
out="$(run update.sh)"; rc=$?
expect_rc "build failure" 1 "$rc" "$out"
check "old image still running" [ "$(cat "$W/docker/running")" = "$second" ]
check "checkout put back" [ "$(head_tag)" = "$second" ]
rm -f "$W/docker/fail_build"; touch "$W/docker/fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "smoke failure" 1 "$rc" "$out"
check "rolled back to the old image" [ "$(cat "$W/docker/running")" = "$second" ]
check "checkout put back" [ "$(head_tag)" = "$second" ]
rm -f "$W/docker/fail_smoke"; touch "$W/docker/unhealthy"
out="$(run update.sh)"; rc=$?
expect_rc "unhealthy container" 1 "$rc" "$out"
check "rolled back to the old image" [ "$(cat "$W/docker/running")" = "$second" ]
rm -f "$W/docker/unhealthy"
touch "$W/docker/api_unhealthy"
out="$(run update.sh)"; rc=$?
expect_rc "unhealthy API container" 1 "$rc" "$out"
check "API health failure rolled both back" [ "$(cat "$W/docker/running")" = "$second" ]
rm -f "$W/docker/api_unhealthy"
touch "$W/docker/api_fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "API smoke failure" 1 "$rc" "$out"
check "API smoke failure rolled both back" [ "$(cat "$W/docker/running")" = "$second" ]
rm -f "$W/docker/api_fail_smoke"
out="$(run update.sh)"; rc=$?
expect_rc "third commit released once healthy" 0 "$rc" "$out"
third="$(head_tag)"
out="$(run update.sh --rollback)"; rc=$?
expect_rc "--rollback" 0 "$rc" "$out"
check "previous image is running" [ "$(cat "$W/docker/running")" = "$second" ]
check "checkout matches the running release" [ "$(head_tag)" = "$second" ]
echo "local edit" >>"$REPO/docker-compose.yml"
out="$(run update.sh)"; rc=$?
expect_rc "dirty checkout refused" 1 "$rc" "$out"
out="$(run update.sh --discard-local)"; rc=$?
expect_rc "--discard-local releases the latest again" 0 "$rc" "$out"
check "latest image is running" [ "$(cat "$W/docker/running")" = "$third" ]
mkdir -p "$REPO/.deploy/lock.d"
out="$(run update.sh --force)"; rc=$?
if command -v flock >/dev/null 2>&1; then pass "lock test skipped (flock present)"; else expect_rc "concurrent deploy refused" 1 "$rc" "$out"; fi
rmdir "$REPO/.deploy/lock.d" 2>/dev/null

echo "T9  uninstall removes only our files"
out="$(run uninstall.sh --yes)"; rc=$?
expect_rc "uninstall" 0 "$rc" "$out"
check "our nginx config removed" [ ! -e "$W/nginx/conf.d/feestate.com.conf" ]
check "other site still there" [ -f "$W/nginx/conf.d/other.conf" ]
check "nginx -t passes" "$W/bin/nginx" -c "$W/nginx/nginx.conf" -t
check "container stopped" [ ! -e "$W/docker/running" ]
check "SQLite volume kept by default" [ -e "$W/docker/volume" ]
check "certificate kept by default" [ -f "$W/cert/feestate.com/origin.pem" ]
out="$(run uninstall.sh --yes --purge-cert)"; rc=$?
check "--purge-cert removes the certificate" [ ! -e "$W/cert/feestate.com" ]
out="$(run uninstall.sh --yes --purge-data)"; rc=$?
expect_rc "--purge-data" 0 "$rc" "$out"
check "--purge-data removes SQLite volume" [ ! -e "$W/docker/volume" ]

echo
echo "passed: $PASS   failed: $FAIL"
[ "$FAIL" -eq 0 ]
