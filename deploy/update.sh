#!/usr/bin/env bash
# Release the latest commit (or a given ref) of feestate.com. Run as the deploy user, not root.
#
#   ./deploy/update.sh                   fetch, fast-forward, build, switch, smoke test
#   ./deploy/update.sh --ref <sha|tag>   release a specific commit
#   ./deploy/update.sh --rollback        go back to the previous release
#   ./deploy/update.sh --no-build        use an image that was loaded with `docker load`
#   ./deploy/update.sh --discard-local   throw away local edits in the server checkout first
#   ./deploy/update.sh --force           rebuild and redeploy even if already up to date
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

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --ref) REF="${2:-}"; [ -n "$REF" ] || die "$E_FAIL" "--ref needs a commit or tag"; shift ;;
    --rollback) ROLLBACK=1 ;;
    --discard-local) DISCARD=1 ;;
    --no-build) NOBUILD=1 ;;
    --force) FORCE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) die "$E_FAIL" "unknown option: $1 (try --help)" ;;
  esac
  shift
done

STATE_DIR="$REPO_DIR/.deploy"
STATE="$STATE_DIR/state"
LOG="$STATE_DIR/deploy.log"

git_()    { git -C "$REPO_DIR" "$@"; }
compose() { (cd "$REPO_DIR" && "$DOCKER_BIN" compose "$@"); }
state_get() { [ -f "$STATE" ] && sed -n "s/^$1=//p" "$STATE" | tail -n 1 || true; }
log_line() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$LOG"; }
short()   { git_ rev-parse --short=12 "$1"; }
image_exists() { "$DOCKER_BIN" image inspect "$1:$2" >/dev/null 2>&1; }
running_tag() {
  local img
  img="$("$DOCKER_BIN" inspect -f '{{.Config.Image}}' "$CONTAINER" 2>/dev/null || true)"
  [ -n "$img" ] || return 0
  [ "$("$DOCKER_BIN" inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" = "true" ] || return 0
  printf '%s' "${img##*:}"
}

test_banner
if [ "$FEESTATE_TEST_MODE" != "1" ] && [ "$(id -u)" -eq 0 ]; then
  die "$E_PREREQ" "do not run update.sh as root. Run it as the deploy user that owns $REPO_DIR."
fi
have git || die "$E_PREREQ" "git is not installed"
have "$CURL_BIN" || die "$E_PREREQ" "curl is not installed"
docker_ok || die "$E_PREREQ" "docker, the compose v2 plugin or the docker daemon is not available to this user"
load_settings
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
cleanup() { if [ -n "$LOCK_DIR" ]; then rmdir "$LOCK_DIR" 2>/dev/null || true; fi; }
trap cleanup EXIT
trap 'cleanup; exit 130' INT TERM

# ---------- where are we, where are we going ----------
step "Checking the repository"
if [ -n "$(git_ status --porcelain)" ]; then
  if [ "$DISCARD" = "1" ]; then
    warn "discarding local changes in $REPO_DIR (--discard-local)"
    git_ reset --hard --quiet
    git_ clean -fd --quiet
  else
    git_ status --short | sed 's/^/        /' >&2
    die "$E_FAIL" "the server checkout has local changes. Code is not edited on the server: commit locally and push, or re-run with --discard-local."
  fi
fi

OLD_HEAD="$(git_ rev-parse HEAD)"
OLD_TAG="$(running_tag)"
OLD_API_TAG="$("$DOCKER_BIN" inspect -f '{{.Config.Image}}' "$API_CONTAINER" 2>/dev/null || true)"
OLD_API_TAG="${OLD_API_TAG##*:}"

if [ "$ROLLBACK" = "1" ]; then
  REF="$(state_get prev_sha)"
  [ -n "$REF" ] || die "$E_FAIL" "no previous release recorded in $STATE"
  NOBUILD=1
  info "  rolling back to $(short "$REF")"
else
  git_ fetch --quiet --prune origin || die "$E_FAIL" "git fetch failed (network, or the deploy key)"
fi

if [ -n "$REF" ]; then
  TARGET="$(git_ rev-parse --verify --quiet "$REF^{commit}")" || die "$E_FAIL" "unknown ref: $REF"
else
  TARGET="$(git_ rev-parse --verify --quiet "origin/$FEESTATE_BRANCH^{commit}")" || die "$E_FAIL" "origin/$FEESTATE_BRANCH not found"
fi
TAG="$(short "$TARGET")"

if [ "$OLD_HEAD" = "$TARGET" ] && [ "$OLD_TAG" = "$TAG" ] && [ "$OLD_API_TAG" = "$TAG" ] && [ "$FORCE" = "0" ]; then
  ok "already up to date: $TAG is running. Nothing to do."
  exit 0
fi
info "  running: ${OLD_TAG:-nothing}   ->   target: $TAG"

# ---------- warnings that do not block a release ----------
if [ -r "$CERT_DIR/origin.pem" ]; then
  if ! openssl x509 -in "$CERT_DIR/origin.pem" -noout -checkend 2592000 >/dev/null 2>&1; then
    warn "the origin certificate expires within 30 days ($(cert_enddate "$CERT_DIR/origin.pem")). Create a new one in Cloudflare and run: sudo ./deploy/install.sh"
  fi
fi
restore_git() { git_ reset --hard --quiet "$OLD_HEAD" || true; }

# ---------- move the checkout ----------
if [ "$OLD_HEAD" != "$TARGET" ]; then
  if [ -n "$REF" ]; then
    git_ reset --hard --quiet "$TARGET"
  else
    git_ merge --ff-only --quiet "origin/$FEESTATE_BRANCH" ||
      die "$E_FAIL" "cannot fast-forward to origin/$FEESTATE_BRANCH: the server checkout has diverged. Inspect it, or use --ref."
  fi
fi

if [ -f "$STATE_DIR/nginx-template.sha256" ] &&
   [ "$(cat "$STATE_DIR/nginx-template.sha256")" != "$(sha256_of "$LIB_DIR/nginx/feestate.conf.template")" ]; then
  warn "the host nginx template changed in this release. After this deploy run: sudo ./deploy/install.sh --refresh-nginx"
fi

# ---------- build (the running container is not touched) ----------
export FEESTATE_TAG="$TAG"
if image_exists "$IMAGE" "$TAG" && image_exists "$API_IMAGE" "$TAG" && [ "$FORCE" = "0" ]; then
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
  BUILD_PREFIX="nice -n 19"
  if have ionice; then BUILD_PREFIX="$BUILD_PREFIX ionice -c3"; fi
  # shellcheck disable=SC2086
  if ! (cd "$REPO_DIR" && $BUILD_PREFIX "$DOCKER_BIN" compose build); then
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
  if [ -n "$OLD_TAG" ] && image_exists "$IMAGE" "$OLD_TAG" && image_exists "$API_IMAGE" "$OLD_TAG"; then
    warn "putting the previous release back: $OLD_TAG"
    FEESTATE_TAG="$OLD_TAG" compose up -d --no-build >/dev/null 2>&1 || err "could not restart $OLD_TAG — check: docker ps -a"
  else
    warn "there is no previous release to go back to; stopping the new container"
    compose down >/dev/null 2>&1 || true
  fi
  restore_git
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
    [ "$FEESTATE_TEST_MODE" = "1" ] || sleep 2
  done
  return 1
}

smoke() {
  local file="$1" port="$2" path want got failed=0
  while read -r path want _; do
    case "$path" in ''|'#'*) continue ;; esac
    got="$("$CURL_BIN" -s -m 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port$path" 2>/dev/null || true)"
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
compose up -d --no-build >/dev/null 2>&1 || rollback_release "docker compose up failed for $TAG"
wait_healthy "$CONTAINER" || rollback_release "the web container did not become healthy within 60 seconds"
wait_healthy "$API_CONTAINER" || rollback_release "the API container did not become healthy within 60 seconds"
ok "both containers are healthy"

step "Smoke test"
smoke "$LIB_DIR/smoke.txt" "$FEESTATE_PORT" || rollback_release "web smoke test failed for $TAG"
smoke "$LIB_DIR/smoke-api.txt" "$FEESTATE_API_PORT" || rollback_release "API smoke test failed for $TAG"
ok "smoke test passed"

# ---------- record, tidy ----------
"$DOCKER_BIN" tag "$IMAGE:$TAG" "$IMAGE:latest" >/dev/null 2>&1 || warn "could not move the latest tag"
"$DOCKER_BIN" tag "$API_IMAGE:$TAG" "$API_IMAGE:latest" >/dev/null 2>&1 || warn "could not move the API latest tag"
{
  printf 'current_sha=%s\n' "$TARGET"
  printf 'current_tag=%s\n' "$TAG"
  printf 'prev_sha=%s\n' "$OLD_HEAD"
  printf 'prev_tag=%s\n' "$OLD_TAG"
  printf 'deployed_at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
} >"$STATE.tmp"
mv -f "$STATE.tmp" "$STATE"
log_line "deployed tag=$TAG previous=${OLD_TAG:-none}"

# Remove our own old images only (label-filtered). Never a global prune.
for image in "$IMAGE" "$API_IMAGE"; do
  kept=0
  "$DOCKER_BIN" images "$image" --filter "label=$LABEL" --format '{{.Tag}}' 2>/dev/null |
    while IFS= read -r t; do
      case "$t" in ''|latest|'<none>') continue ;; esac
      kept=$((kept + 1))
      if [ "$kept" -gt "$FEESTATE_KEEP_IMAGES" ] && [ "$t" != "$TAG" ] && [ "$t" != "$OLD_TAG" ]; then
        "$DOCKER_BIN" rmi "$image:$t" >/dev/null 2>&1 && note "removed old image $image:$t"
      fi
    done || true
done

step "Released $TAG"
info "  previous: ${OLD_TAG:-none}    undo with: $LIB_DIR/update.sh --rollback"
