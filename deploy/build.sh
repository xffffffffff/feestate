#!/usr/bin/env bash
# Build both images. A rebuild may name the running commit as the second argument.
set -Eeuo pipefail
# shellcheck source=deploy/lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"
load_settings
cd "$REPO_DIR"
[ -z "$(checkout_changes)" ] || die "$E_FAIL" "build from a clean checkout"
target="${2:-HEAD}"
check_private_paths "$target"
SITE_TAG="${1:-$(git rev-parse --short=12 HEAD)}"
export SITE_TAG
[[ "$SITE_TAG" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]] || die "$E_PREREQ" "invalid image tag"
docker_ok || die "$E_PREREQ" "Docker Engine and Compose v2 are required"
check_image_ownership
# Archive tracked frontend inputs only. The live checkout and API .env never
# become web build contexts. Ignore any versioned dotenv and generate our own.
stage="$(mktemp -d)"
stage="$(cd "$stage" && pwd -P)"
trap 'rm -rf "$stage"' EXIT
trap 'exit 130' INT TERM
export SITE_WEB_CONTEXT="$stage/web"
mkdir "$SITE_WEB_CONTEXT"
git archive "$target" -- . ':(exclude)server' ':(exclude,glob)**/.env*' | tar -x -C "$SITE_WEB_CONTEXT"
LC_ALL=C awk -v public_only=1 -f "$LIB_DIR/dotenv.awk" .env >"$SITE_WEB_CONTEXT/.env.production"
printf '\n!.env.production\n' >>"$SITE_WEB_CONTEXT/.dockerignore"
index_key="$(env_get INDEXNOW_KEY)"
if [[ "$index_key" =~ ^[A-Za-z0-9-]{8,128}$ ]]; then
  public="$SITE_WEB_CONTEXT/public"
  [ ! -L "$public" ] && [ ! -L "$public/$index_key.txt" ] || die "$E_FAIL" "IndexNow path is a symlink"
  mkdir -p "$public"
  if [ ! -e "$public/$index_key.txt" ]; then
    printf '%s' "$index_key" >"$public/$index_key.txt"
  fi
fi
digest="$(LC_ALL=C awk -v canonical=1 -f "$LIB_DIR/dotenv.awk" .env | LC_ALL=C sort -t '=' -k1,1 | sha256_stdin)"

# Build the matching API too, without moving HEAD or putting .env in either context.
if [ "$target" != HEAD ] && [ "$target" != "$(git rev-parse HEAD)" ]; then
  mkdir "$stage/release"
  git archive "$target" -- server docker-compose.yml | tar -x -C "$stage/release"
  ln -s "$REPO_DIR/.env" "$stage/release/.env"
  cd "$stage/release"
fi
priority=(nice -n 19)
if have ionice; then priority+=(ionice -c3); fi
"${priority[@]}" "$DOCKER_BIN" compose -p "$SITE_SLUG" --env-file .env -f docker-compose.yml build
mkdir -p "$REPO_DIR/.deploy"
hash_file="$REPO_DIR/.deploy/public-env.$SITE_TAG.sha256"
printf '%s\n' "$digest" >"$hash_file.tmp"
mv -f "$hash_file.tmp" "$hash_file"
