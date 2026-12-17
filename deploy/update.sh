#!/usr/bin/env bash
# Release the latest commit (or a given ref) of this site. Run as the deploy user, not root.
#
#   ./deploy/update.sh                   fetch, fast-forward, build, switch, smoke test
#   ./deploy/update.sh --ref <sha|tag>   release a specific commit
#   ./deploy/update.sh --rollback        go back to the previous release
#   ./deploy/update.sh --no-build        use an image that was loaded with `docker load`
#   ./deploy/update.sh --discard-local   throw away local edits in the server checkout first
#   ./deploy/update.sh --force           rebuild and redeploy even if already up to date
#   ./deploy/update.sh --rebuild         rebuild the running commit, preserving the rollback point
#
# Build first, switch second: a failed build leaves the running container alone, and a
# failed health or smoke check puts the previous image back. This script never touches
# host nginx. Exit codes: see deploy/README.md.

set -Eeuo pipefail
# shellcheck source=deploy/lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

REF=""
ROLLBACK=0
DISCARD=0
NOBUILD=0
FORCE=0
REBUILD=0

usage() { sed -n '2,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --ref) REF="${2:-}"; [ -n "$REF" ] || die "$E_FAIL" "--ref needs a commit or tag"; shift ;;
    --rollback) ROLLBACK=1 ;;
    --discard-local) DISCARD=1 ;;
    --no-build) NOBUILD=1 ;;
    --force) FORCE=1 ;;
    --rebuild) REBUILD=1 ;;
    -h|--help) usage; exit 0 ;;
    *) die "$E_FAIL" "unknown option: $1 (try --help)" ;;
  esac
  shift
done
if [ "$REBUILD" = 1 ]; then
  [ -z "$REF" ] && [ "$ROLLBACK$DISCARD$NOBUILD" = 000 ] ||
    die "$E_FAIL" "--rebuild cannot be combined with --ref, --rollback, --discard-local or --no-build"
  FORCE=1
fi

load_settings
STATE_DIR="$REPO_DIR/.deploy"
STATE="$STATE_DIR/state"
LOG="$STATE_DIR/$SITE_SLUG-deploy.log"

git_()    { git -C "$REPO_DIR" "$@"; }
log_line() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$LOG"; }
short()   { git_ rev-parse --short=12 "$1"; }
image_exists() { "$DOCKER_BIN" image inspect "$1:$2" >/dev/null 2>&1; }
running_tag() {
  local container="$1" img
  img="$("$DOCKER_BIN" inspect -f '{{.Config.Image}}' "$container" 2>/dev/null || true)"
  [ -n "$img" ] || return 0
  [ "$("$DOCKER_BIN" inspect -f '{{.State.Running}}' "$container" 2>/dev/null || true)" = "true" ] || return 0
  printf '%s' "${img##*:}"
}

check_public_certificate() {
  local crt="$CERT_DIR/origin.pem"
  [ -z "$HUB_LAN_ADDRESS" ] || return 0
  [ -r "$crt" ] && served_checks_enabled || return 0
  read_served_fingerprint "$DOMAIN"
  if [ "$SERVED_FP" != "$(cert_fingerprint "$crt")" ]; then
    warn "The public site is probably failing (Cloudflare 525/526). The nginx on :443 is probably no longer including our config; another program may have rewritten its nginx.conf."
    note "Run sudo $LIB_DIR/install.sh --check"
  fi
}

test_banner
if [ "$SITE_TEST_MODE" != "1" ] && [ "$(id -u)" -eq 0 ]; then
  die "$E_PREREQ" "do not run update.sh as root. Run it as the deploy user that owns $REPO_DIR."
fi
have git || die "$E_PREREQ" "git is not installed"
have "$CURL_BIN" || die "$E_PREREQ" "curl is not installed"
docker_ok || die "$E_PREREQ" "docker, the compose v2 plugin or the docker daemon is not available to this user"
check_docker_ownership
check_ports
check_private_paths HEAD
mkdir -p "$STATE_DIR"

# ---------- one deploy at a time ----------
LOCK_DIR=""
if have flock; then
  exec 9>"$STATE_DIR/lock"
  flock -n 9 || die "$E_FAIL" "another deploy is running (lock: $STATE_DIR/lock)"
else
  LOCK_DIR="$STATE_DIR/lock.d"
  mkdir "$LOCK_DIR" 2>/dev/null || die "$E_FAIL" "another deploy is running (lock: $LOCK_DIR; remove it if no deploy is running)"
fi
cleanup() {
  if [ -n "$LOCK_DIR" ]; then rmdir "$LOCK_DIR" 2>/dev/null || true; fi
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT TERM

# ---------- where are we, where are we going ----------
step "Checking the repository"
if [ -n "$(checkout_changes)" ]; then
  if [ "$DISCARD" = "1" ]; then
    warn "discarding local changes in $REPO_DIR (--discard-local)"
    git_ reset --hard --quiet
    git_ clean -fd --quiet -e /.env -e /.deploy/
  else
    checkout_changes | sed 's/^/        /' >&2
    die "$E_FAIL" "the server checkout has local changes. Code is not edited on the server: commit locally and push, or re-run with --discard-local."
  fi
fi

OLD_HEAD="$(git_ rev-parse HEAD)"
OLD_TAG="$(running_tag "$CONTAINER")"
OLD_API_TAG="$(running_tag "$API_CONTAINER")"

if [ "$REBUILD" = 1 ]; then
  REF="$(state_get current_sha)"
  [[ "$REF" =~ ^[a-f0-9]{4,64}$ ]] || die "$E_FAIL" "no running commit recorded in $STATE"
elif [ "$ROLLBACK" = "1" ]; then
  REF="$(state_get prev_sha)"
  [ -n "$REF" ] && [ -n "$(state_get prev_tag)" ] || die "$E_FAIL" "no previous release recorded in $STATE"
  NOBUILD=1
  info "  rolling back to $(short "$REF")"
elif ! [[ "$REF" =~ ^[a-fA-F0-9]{4,64}$ ]] || ! git_ rev-parse --verify --quiet "$REF^{commit}" >/dev/null 2>&1; then
  git_ fetch --quiet --prune origin || die "$E_FAIL" "git fetch failed (network, or the deploy key)"
fi

if [ -n "$REF" ]; then
  TARGET="$(git_ rev-parse --verify --quiet "$REF^{commit}")" || die "$E_FAIL" "unknown ref: $REF"
else
  TARGET="$(git_ rev-parse --verify --quiet "origin/$SITE_BRANCH^{commit}")" || die "$E_FAIL" "origin/$SITE_BRANCH not found"
fi
check_private_paths "$TARGET"
TAG="$(short "$TARGET")"
if [ "$ROLLBACK" = 1 ]; then
  TAG="$(state_get prev_tag)"
  [ -n "$TAG" ] || die "$E_FAIL" "no previous image pair recorded in $STATE"
elif [ "$(state_get current_sha)" = "$TARGET" ] && [ -n "$(state_get current_tag)" ]; then
  TAG="$(state_get current_tag)"
fi

UP_TO_DATE=0
if [ "$OLD_HEAD" = "$TARGET" ] && [ "$OLD_TAG" = "$TAG" ] && [ "$OLD_API_TAG" = "$TAG" ] && [ "$FORCE" = 0 ]; then
  UP_TO_DATE=1
fi
switch_args=(up -d --no-build)
if [ -n "$OLD_TAG" ] && [ "$("$DOCKER_BIN" port "$CONTAINER" 8080/tcp 2>/dev/null || true)" != "$SITE_WEB_BIND:$SITE_PORT" ]; then
  info "  web address changed, publishing $SITE_WEB_BIND:$SITE_PORT"
  switch_args+=(--force-recreate)
  if [ "$UP_TO_DATE" = 1 ]; then NOBUILD=1; fi
elif [ "$UP_TO_DATE" = 1 ]; then
  ok "already up to date: $TAG is running. Nothing to do."
  check_public_certificate
  exit 0
fi
if [ "$REBUILD" = 1 ] || { [ "$FORCE" = 1 ] && [ "$NOBUILD" = 0 ] && image_exists "$IMAGE" "$TAG"; }; then
  # A rebuild of the same commit must not overwrite the pair needed for rollback.
  TAG="$(short "$TARGET")-r$(date -u +%Y%m%d%H%M%S)-$$"
fi
export SITE_TAG="$TAG"
check_image_ownership
info "  running: ${OLD_TAG:-nothing}   ->   target: $TAG"

# ---------- warnings that do not block a release ----------
if [ -z "$HUB_LAN_ADDRESS" ] && [ -r "$CERT_DIR/origin.pem" ]; then
  if ! openssl x509 -in "$CERT_DIR/origin.pem" -noout -checkend 2592000 >/dev/null 2>&1; then
    warn "the origin certificate expires within 30 days ($(cert_enddate "$CERT_DIR/origin.pem")). Create a new one in Cloudflare and run: sudo ./deploy/install.sh"
  fi
fi
restore_git() { [ "$REBUILD" = 1 ] || git_ reset --hard --quiet "$OLD_HEAD" || true; }

# ---------- move the checkout ----------
if [ "$REBUILD" = 0 ] && [ "$OLD_HEAD" != "$TARGET" ]; then
  if [ -n "$REF" ]; then
    git_ reset --hard --quiet "$TARGET"
  else
    git_ merge-base --is-ancestor "$OLD_HEAD" "$TARGET" ||
      die "$E_FAIL" "origin/$SITE_BRANCH cannot fast-forward this checkout; inspect it or use --ref"
    git_ merge --ff-only --quiet "origin/$SITE_BRANCH" ||
      die "$E_FAIL" "cannot fast-forward to origin/$SITE_BRANCH: the server checkout has diverged. Inspect it, or use --ref."
  fi
fi

if [ -z "$HUB_LAN_ADDRESS" ] && [ -f "$STATE_DIR/nginx-template.sha256" ] &&
   [ "$(cat "$STATE_DIR/nginx-template.sha256")" != "$(sha256_of "$LIB_DIR/nginx/site.conf.template")" ]; then
  warn "the host nginx template changed in this release. After this deploy run: sudo ./deploy/install.sh --refresh-nginx"
fi

# ---------- build (the running container is not touched) ----------
if image_exists "$IMAGE" "$TAG" && image_exists "$API_IMAGE" "$TAG" && { [ "$FORCE" = "0" ] || [ "$NOBUILD" = "1" ]; }; then
  ok "images $IMAGE:$TAG and $API_IMAGE:$TAG already exist — not rebuilding"
elif [ "$NOBUILD" = "1" ]; then
  restore_git
  die "$E_FAIL" "both $IMAGE:$TAG and $API_IMAGE:$TAG must be on this host. Load both images first."
else
  step "Building $IMAGE:$TAG (low priority)"
  if ! check_resources; then
    restore_git
    die "$E_PREREQ" "not enough memory or disk to build here; the previous release keeps serving"
  fi
  if ! "$LIB_DIR/build.sh" "$TAG" "$TARGET"; then
    restore_git
    log_line "build-failed target=$TAG running=${OLD_TAG:-none}"
    die "$E_FAIL" "build failed (the rule regression tests run inside the build). The previous release keeps serving."
  fi
  ok "built $IMAGE:$TAG and $API_IMAGE:$TAG"
fi

# ---------- switch, then prove it works ----------
rollback_release() {
  local reason="$1"
  err "$reason"
  restore_git
  if [ -n "$OLD_TAG" ] && image_exists "$IMAGE" "$OLD_TAG" && image_exists "$API_IMAGE" "$OLD_TAG"; then
    warn "putting the previous release back: $OLD_TAG"
    SITE_TAG="$OLD_TAG" compose up -d --no-build >/dev/null 2>&1 || err "could not restart $OLD_TAG — check: docker ps -a"
  else
    warn "there is no previous release to go back to; stopping the new container"
    compose down >/dev/null 2>&1 || true
  fi
  log_line "rolled-back target=$TAG reason=\"$reason\" running=${OLD_TAG:-none}"
  exit "$E_FAIL"
}

wait_healthy() {
  local container="$1" _ status
  for _ in $(seq 1 30); do
    status="$("$DOCKER_BIN" inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null || true)"
    case "$status" in
      healthy) return 0 ;;
      unhealthy) return 1 ;;
    esac
    [ "$SITE_TEST_MODE" = "1" ] || sleep 2
  done
  return 1
}

smoke() {
  local file="$1" bind="$2" port="$3" path want got failed=0
  [ -r "$file" ] || { err "missing smoke checklist: $file"; return 1; }
  while read -r path want _; do
    case "$path" in ''|'#'*) continue ;; esac
    got="$("$CURL_BIN" -s -m 10 -o /dev/null -w '%{http_code}' "http://$bind:$port$path" 2>/dev/null || true)"
    if [ "$got" = "$want" ]; then
      note "$want $path"
    else
      err "smoke: $path answered ${got:-nothing}, expected $want"
      failed=1
    fi
  done <"$file"
  return $failed
}

step "Switching to $TAG"
compose "${switch_args[@]}" >/dev/null 2>&1 || rollback_release "docker compose up failed for $TAG"
wait_healthy "$CONTAINER" || rollback_release "the web container did not become healthy within 60 seconds"
wait_healthy "$API_CONTAINER" || rollback_release "the API container did not become healthy within 60 seconds"
ok "both containers are healthy"

step "Smoke test"
smoke "$LIB_DIR/smoke.txt" "$SITE_WEB_BIND" "$SITE_PORT" || rollback_release "web smoke test failed for $TAG"
smoke "$LIB_DIR/smoke-api.txt" 127.0.0.1 "$SITE_API_PORT" || rollback_release "API smoke test failed for $TAG"
ok "smoke test passed"

# ---------- record, tidy ----------
"$DOCKER_BIN" tag "$IMAGE:$TAG" "$IMAGE:latest" >/dev/null 2>&1 || warn "could not move the latest tag"
"$DOCKER_BIN" tag "$API_IMAGE:$TAG" "$API_IMAGE:latest" >/dev/null 2>&1 || warn "could not move the API latest tag"
if [ "$REBUILD" = 1 ] || { [ "$UP_TO_DATE" = 1 ] && [ "$(state_get current_sha)" = "$TARGET" ]; }; then
  # Rebuilding or moving the same release must preserve its timestamp and rollback pair.
  awk -v tag="$TAG" '/^current_tag=/ {print "current_tag=" tag; found=1; next}
    {print} END {if (!found) print "current_tag=" tag}' "$STATE"
else
  printf 'current_sha=%s\n' "$TARGET"
  printf 'current_tag=%s\n' "$TAG"
  printf 'prev_sha=%s\n' "$OLD_HEAD"
  printf 'prev_tag=%s\n' "$OLD_TAG"
  printf 'deployed_at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
fi >"$STATE.tmp"
mv -f "$STATE.tmp" "$STATE"
if [ -f "$STATE_DIR/public-env.$TAG.sha256" ]; then
  cp "$STATE_DIR/public-env.$TAG.sha256" "$STATE_DIR/public-env.sha256.tmp"
  mv -f "$STATE_DIR/public-env.sha256.tmp" "$STATE_DIR/public-env.sha256"
else
  # An older release or externally loaded images may have no known public values.
  rm -f "$STATE_DIR/public-env.sha256"
fi
previous="$(state_get prev_tag)"
log_line "deployed tag=$TAG previous=${OLD_TAG:-none}"

# Remove our own old images only (label-filtered). Never a global prune.
for image in "$IMAGE" "$API_IMAGE"; do
  kept=0
  "$DOCKER_BIN" images "$image" --filter "label=$LABEL" --format '{{.Tag}}' 2>/dev/null |
    while IFS= read -r t; do
      case "$t" in ''|latest|'<none>') continue ;; esac
      kept=$((kept + 1))
      if [ "$kept" -gt "$SITE_KEEP_IMAGES" ] && [ "$t" != "$TAG" ] && [ "$t" != "$previous" ]; then
        "$DOCKER_BIN" rmi "$image:$t" >/dev/null 2>&1 && note "removed old image $image:$t"
      fi
    done || true
done

step "Released $TAG"
info "  previous: ${previous:-none}    undo with: $LIB_DIR/update.sh --rollback"
check_public_certificate
