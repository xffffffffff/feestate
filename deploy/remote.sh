#!/usr/bin/env bash
# Protocol 2. Install once per deploy user. Only update.sh runs from a checkout.
set -Eeuo pipefail
export LC_ALL=C
opt_root=/opt
host_dir=/etc/ssh
bin="$HOME/.local/bin"
parser="$bin/site-kit-dotenv.awk"

reject() {
  printf 'site-kit-remote: %s\n' "$2" >&2
  exit "$1"
}

deploy_uid="$(id -u)"
[ "$deploy_uid" != 0 ] || reject 64 'run as the deploy user, not root'

install_remote() {
  local destination="$bin/site-kit-remote" key="" restrictions file tmp host
  local key_pattern='^ssh-ed25519 [A-Za-z0-9+/]{68}={0,2} site-kit-hub$'
  # This absolute path is also a shell command. No ASCII metacharacters.
  local home_pattern=$'^/[A-Za-z0-9_./+@\200-\377-]+$'
  [[ "$HOME" =~ $home_pattern ]] || reject 64 'unsupported home path for the forced command'
  if [ "$#" -ne 0 ]; then
    [ "$#" -eq 2 ] && [ "$1" = --hub-key ] && [[ "$2" =~ $key_pattern ]] ||
      reject 64 'expected: --install --hub-key <hub ed25519 public key>'
    key="$2"
  fi
  umask 077
  mkdir -p -- "$bin"
  install -m 0600 -- "$(dirname "${BASH_SOURCE[0]}")/dotenv.awk" "$parser"
  install -m 0700 -- "${BASH_SOURCE[0]}" "$destination"
  restrictions="command=\"$destination\",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-user-rc"
  if [ -z "$key" ]; then
    printf '%s <public key placeholder> site-kit-hub\n' "$restrictions"
    return
  fi
  file="$HOME/.ssh/authorized_keys"
  mkdir -p -- "$HOME/.ssh"
  chmod 0700 "$HOME/.ssh"
  [ ! -L "$file" ] && { [ ! -e "$file" ] || [ -f "$file" ]; } || reject 1 'invalid authorized_keys'
  [ -e "$file" ] || : >"$file"
  tmp="$(mktemp "$file.XXXXXX")"
  trap 'rm -f -- "$tmp"' EXIT
  # Keep the original bytes, including whitespace, CRLF and an unterminated
  # final line. Only an append needs a separator after that last line.
  awk -v replacement="$restrictions $key" -v final_lf="$(tail -c 1 "$file" | wc -l)" '
    {
      if (pending) print last
      pending = 0
      raw = $0
      sub(/\r$/, "")
      if ($0 !~ /^[ \t]*#/ && $NF == "site-kit-hub") {
        if (!found++) print replacement
      } else {
        pending = 1
        last = raw
      }
    }
    END {
      if (pending) printf "%s%s", last, (found && !final_lf ? "" : "\n")
      if (!found) print replacement
    }' "$file" >"$tmp"
  chmod 0600 "$tmp"
  mv -f -- "$tmp" "$file"
  trap - EXIT
  for host in "$host_dir"/ssh_host_*_key.pub; do
    [ -f "$host" ] && [ -r "$host" ] || continue
    ssh-keygen -l -E sha256 -f "$host" || continue
  done
  printf 'installed: protocol 2\n'
}

if [ "${1:-}" = --install ]; then
  shift
  install_remote "$@"
  exit 0
fi

pattern='^([a-z0-9][a-z0-9-]{0,39}) (update|rollback|status|rebuild|config-status|set-env|set-file google)$'
slug=""
if [ "$#" -eq 0 ] && [ "${SSH_ORIGINAL_COMMAND-}" = hello ]; then
  action=hello
elif [ "$#" -eq 0 ] && [[ "${SSH_ORIGINAL_COMMAND-}" =~ $pattern ]]; then
  slug="${BASH_REMATCH[1]}"
  action="${BASH_REMATCH[2]}"
else
  reject 64 'expected: hello or <slug> update|rollback|status|rebuild|config-status|set-env|set-file google'
fi

env_get() { awk -v get="$1" -f "$parser" "$2" 2>/dev/null; }

# Registry entries have priority over /opt, including on a single-site request.
seen=" "
directory=""
consider() {
  local name="$1" dir="$2" configured
  [ -z "$slug" ] || [ "$slug" = "$name" ] || return 0
  [[ "$name" =~ ^[a-z0-9][a-z0-9-]{0,39}$ && "$seen" != *" $name "* ]] || return 0
  [[ "$dir" = /* && "$dir" != *[[:cntrl:]]* ]] || return 0
  [ -d "$dir" ] && [ -O "$dir" ] && [ -f "$dir/.env" ] && [ -O "$dir/.env" ] &&
    [ -f "$dir/deploy/update.sh" ] && [ -O "$dir/deploy/update.sh" ] &&
    [ -x "$dir/deploy/update.sh" ] || return 0
  configured="$(env_get SITE_SLUG "$dir/.env")" && [ "$configured" = "$name" ] || return 0
  if [ "$action" = hello ]; then
    printf 'site: %s %s\n' "$name" "$dir"
    seen+="$name "
  else
    directory="$dir"
  fi
}

registry="$HOME/.config/site-kit/sites"
if [ -e "$registry" ]; then
  [ -f "$registry" ] && [ -r "$registry" ] || reject 65 'cannot read the site registry'
fi
if [ "$action" = hello ]; then printf 'protocol: 2\n'; fi
if [ -f "$registry" ]; then
  while read -r mapped_slug mapped_directory || [ -n "${mapped_slug:-}" ]; do
    case "$mapped_slug" in ''|'#'*) continue ;; esac
    consider "$mapped_slug" "$mapped_directory"
    [ -z "$directory" ] || break
  done <"$registry"
fi
if [ "$action" = hello ]; then
  for folder in "$opt_root"/*; do consider "${folder##*/}" "$folder"; done
  exit 0
fi
if [ -z "$directory" ]; then consider "$slug" "$opt_root/$slug"; fi
[ -n "$directory" ] && cd -- "$directory" 2>/dev/null || reject 65 'site checkout is missing or invalid'

case "$action" in
  update) exec ./deploy/update.sh ;;
  rollback) exec ./deploy/update.sh --rollback ;;
  rebuild|set-env|'set-file google')
    [ -f deploy/PROTOCOL ] && awk 'NR == 1 && /^[0-9]+$/ && $0+0 >= 2 {ok=1}
      END {exit !(ok && NR == 1)}' deploy/PROTOCOL 2>/dev/null || reject 65 site_outdated
    role="$(env_get SITE_KIT_ROLE .env)" || reject 65 'invalid .env'
    [ "$role" != hub ] || reject 65 hub_self
    if [ "$action" = rebuild ]; then exec ./deploy/update.sh --rebuild; fi ;;
esac

# Both status and Python's API recreation must override the site's Compose env file.
export SITE_SLUG="$slug" SITE_WEB_BIND=127.0.0.1
release_tag() {
  local tag=""
  if [ -f .deploy/state ]; then
    tag="$(sed -n "s/^$1=//p" .deploy/state 2>/dev/null | tail -n 1)" || tag=""
  fi
  if [[ "$tag" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]]; then
    printf '%s' "$tag"
  else
    printf 'none'
  fi
}

compose() { docker compose -p "$slug" --env-file .env -f docker-compose.yml "$@"; }

if [ "$action" = status ]; then
  head_sha="$(git rev-parse --short=12 HEAD 2>/dev/null || true)"
  [[ "$head_sha" =~ ^[a-f0-9]{4,64}$ ]] || head_sha=unavailable
  printf 'slug: %s\nhead: %s\nrelease: %s\nprevious_release: %s\n' \
    "$slug" "$head_sha" "$(release_tag current_tag)" "$(release_tag prev_tag)"

  states="$(compose ps --all --format '{{.Service}} {{.State}}' web api 2>/dev/null)" || states=""
  for service in web api; do
    state="$(awk -v service="$service" '$1 == service && $2 ~ /^[a-z]+$/ {print $2; exit}' <<<"$states")"
    printf '%s: %s\n' "$service" "${state:-unavailable}"
  done

  mountpoint="$(docker volume inspect --format '{{.Mountpoint}}' "$slug-data" 2>/dev/null)" || mountpoint=""
  free=""
  if [[ "$mountpoint" = /* ]]; then
    free="$(df -Pk "$mountpoint" 2>/dev/null | awk 'NR == 2 {print $4}')" || free=""
  fi
  # Docker's storage path is often private to root. Stat the same filesystem inside the API container.
  if [ -z "$free" ]; then
    free="$(compose exec -T api df -Pk /data 2>/dev/null | awk 'NR == 2 { print $4 }')" || free=""
  fi
  [[ "$free" =~ ^[0-9]+$ ]] || free=unavailable
  printf 'data_free_kb: %s\n' "$free"

  if [[ "$mountpoint" = /* ]] && [ -r "$mountpoint/backups" ] && [ -x "$mountpoint/backups" ]; then
    backups="$(find "$mountpoint/backups" -mindepth 1 -maxdepth 1 -type d 2>/dev/null)" || backups=""
  else
    backups="$(compose exec -T api find /data/backups -mindepth 1 -maxdepth 1 -type d 2>/dev/null)" || backups=""
  fi
  newest="$(sed -n 's|.*/\([0-9]\{8\}T[0-9]\{6\}Z\)$|\1|p' <<<"$backups" | sort | tail -n 1)"
  if [ -n "$newest" ]; then
    printf 'newest_backup: %s\n' "$newest"
  fi
  exit 0
fi

# Keep the program and the SSH payload on separate descriptors. Isolated Python
# never imports a module from the checkout, PYTHONPATH or the user site directory.
command -v python3 >/dev/null || reject 65 'install Python 3 for configuration commands'
umask 077
exec python3 -I -S -X utf8 - "$action" "$parser" "$deploy_uid" 3<&0 <<'PY'
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from urllib.parse import urlsplit

action, parser, uid = sys.argv[1:]
slug = os.environ["SITE_SLUG"]
env_file = Path(".env")
deploy = Path(".deploy")
google_path = "GA4_CREDENTIALS_HOST_PATH"
base_url = "AI_CITATIONS_OPENAI_BASE_URL"
limit = 65536

address = r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
site_url = r"https://[A-Za-z0-9.-]+(?::[0-9]+)?/[A-Za-z0-9._~/-]*"
model = r"[A-Za-z0-9._:/-]{1,100}"
secret = r".{12,}"
formats = {
    "STRIPE_SECRET_KEY": r"(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,247}",
    "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY": r"pk_(?:live|test)_[A-Za-z0-9]{10,247}",
    "STRIPE_WEBHOOK_SECRET": r"whsec_[A-Za-z0-9+/=_-]{10,200}",
    "STRIPE_PAYMENT_METHOD_CONFIGURATION": r"pmc_[A-Za-z0-9]+",
    "GA4_PROPERTY_ID": r"[0-9]{6,12}",
    "GSC_SITE_URL": site_url + r"|sc-domain:[a-z0-9.-]+",
    "BING_WEBMASTER_API_KEY": secret,
    "BING_SITE_URL": site_url,
    "INDEXNOW_KEY": r"[A-Za-z0-9-]{8,128}",
    "RESEND_API_KEY": secret,
    "MAIL_FROM": address + r"|[A-Za-z0-9 ._-]{0,60}<" + address + ">",
    "MONITOR_ALERT_EMAIL": address,
    "TURNSTILE_SECRET_KEY": secret,
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY": r"[A-Za-z0-9_-]{8,100}",
    "NEXT_PUBLIC_GTM_ID": r"GTM-[A-Z0-9]{4,12}",
    "NEXT_PUBLIC_CF_ANALYTICS_TOKEN": r"[A-Za-z0-9_-]{16,100}",
    "PERPLEXITY_API_KEY": secret,
    "OPENAI_API_KEY": secret,
    "GEMINI_API_KEY": secret,
    "AI_CITATIONS_PERPLEXITY_MODEL": model,
    "AI_CITATIONS_OPENAI_MODEL": model,
    "AI_CITATIONS_GEMINI_MODEL": model,
    base_url: r"https://[^ ?#\\]+",
}
secrets = {k for k, rule in formats.items() if rule == secret}
secrets.update(("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"))


def refuse(code, reason):
    print("site-kit-remote: " + reason, file=sys.stderr)
    sys.exit(code)


# Neither Compose diagnostics nor parser errors are safe to forward to a job.
def run(*args, capture=False, **kwargs):
    return subprocess.run(args, check=True, stdin=None if "input" in kwargs else subprocess.DEVNULL,
                          stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL, **kwargs).stdout


def parse(data):
    parsed = run("awk", "-v", "parsed=1", "-f", parser, input=data, capture=True)
    return dict(line.split("=", 1) for line in parsed.decode("utf-8", "surrogateescape").split("\n") if line)


def release():
    try:
        state = (deploy / "state").read_text().splitlines()
    except (OSError, UnicodeError):
        return ""
    tags = [s.partition("=")[2] for s in state if s.startswith("current_tag=")]
    return tags[-1] if tags and re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}", tags[-1]) else ""


def regular_file(path):
    # Unlike Path.is_file(), keep access errors distinct from missing paths.
    try:
        return stat.S_ISREG(os.stat(path).st_mode)
    except (FileNotFoundError, NotADirectoryError):
        return False


def file_or_hidden(path):
    # A file behind a folder the deploy user cannot enter may well exist.
    try:
        return regular_file(path)
    except OSError:
        return True


def same_file(a, b):
    try:
        return Path(a).resolve() == Path(b).resolve()
    except (OSError, RuntimeError):
        return False


def foreign(target):
    """True when a configured Google file sits where the deploy user cannot manage it.

    Typical case: /etc/<slug>/ga4.json from a manual setup, in a root-owned folder.
    A missing parent or other odd paths are left to the safety checks."""
    if not target.is_absolute():
        return False
    try:
        info = os.stat(target.parent)
    except PermissionError:
        return True
    except OSError:
        return False
    if not stat.S_ISDIR(info.st_mode):
        return False
    if info.st_uid != os.getuid() or not os.access(target.parent, os.W_OK | os.X_OK):
        return True
    try:
        own = os.lstat(target)
    except FileNotFoundError:
        return False
    except OSError:
        return True
    return stat.S_ISREG(own.st_mode) and own.st_uid != os.getuid()


def google_status(path):
    if not path or path == "/dev/null" or not os.path.isabs(path):
        return "absent"
    try:
        if not regular_file(path):
            return "absent"
        email = json.loads(Path(path).read_bytes())["client_email"]
    except (OSError, ValueError, KeyError, TypeError, RecursionError):
        return "unreadable"
    if not isinstance(email, str) or not re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+", email):
        return "unreadable"
    return "present client_email=" + email


def env_changed_at(mtime):
    fmt = "%Y-%m-%dT%H:%M:%SZ"
    for option, value in (("-d", "@" + mtime), ("-r", mtime)):
        try:
            return run("date", "-u", option, value, "+" + fmt, capture=True).decode().strip()
        except (OSError, subprocess.CalledProcessError):
            continue
    return time.strftime(fmt, time.gmtime(int(mtime)))


def frontend_stale(raw):
    try:
        public = run("awk", "-v", "canonical=1", "-f", parser, input=raw, capture=True)
        ordered = sorted(public.split(b"\n")[:-1], key=lambda line: line.partition(b"=")[0])
        active = deploy / "public-env.sha256"
        if not regular_file(active):
            return "yes" if ordered else "no"
        digest = hashlib.sha256(b"".join(line + b"\n" for line in ordered)).hexdigest()
        return "yes" if active.read_bytes().strip() != digest.encode() else "no"
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def config_status(env, raw, mtime):
    for key in formats:
        value = env.get(key)
        if not value:
            print("env:", key, "absent" if value is None else "empty")
        else:
            if key in secrets:
                value = "…" + (value[-4:] if len(value) >= 12 else "")
            print("env:", key, "set", re.sub(r"[\x00-\x1f\x7f]", "", value))
    print("google:", google_status(env.get(google_path)))
    print("license_signing_secret:", "set" if env.get("LICENSE_SIGNING_SECRET") else "absent")
    print("env_changed_at:", env_changed_at(mtime))
    print("frontend_stale:", frontend_stale(raw))
    print("release:", release() or "none")
    print("role:", "hub" if env.get("SITE_KIT_ROLE") == "hub" else "site")


def valid_base(value):
    try:
        url = urlsplit(value)
        # Accessing .port also checks that the port is numeric and in range.
        return (url.hostname and not re.search(r"[@<>^|]", url.netloc)
                and (url.port is None or 0 <= url.port <= 65535))
    except ValueError:
        return False


def env_change(payload, old):
    lines = payload.split(b"\n")
    if lines[-1] == b"":
        lines.pop()
    if not 2 <= len(lines) <= 41 or lines[0] != b"site-kit-env 1":
        refuse(66, "expected site-kit-env 1 and 1-40 assignments")
    patch = {}
    for line in lines[1:]:
        name, sep, data = line.partition(b"=")
        if not sep or not re.fullmatch(rb"[A-Za-z_][A-Za-z0-9_]*", name):
            refuse(66, "expected KEY=value")
        key = name.decode()
        if key not in formats:
            refuse(66, "key not allowed")
        if key in patch:
            refuse(66, "duplicate key: " + key)
        if len(data) > 4096:
            refuse(66, key + " exceeds 4096 bytes")
        if data != data.strip(b" ") or re.search(rb"[^ -~]|['\\$`]", data):
            refuse(66, key + " contains forbidden characters or spaces")
        value = data.decode()
        if value and (not re.fullmatch(formats[key], value) or (key == base_url and not valid_base(value))):
            refuse(66, "invalid format: " + key)
        patch[key] = value

    new = {**old, **patch}
    sk, pk = new.get("STRIPE_SECRET_KEY"), new.get("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY")
    if sk and pk:
        mode = sk.partition("_")[2].partition("_")[0]
        if mode not in ("live", "test") or not pk.startswith("pk_" + mode + "_"):
            refuse(66, "STRIPE_SECRET_KEY and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY modes must match")
    if new.get("RESEND_API_KEY") and not new.get("MAIL_FROM"):
        refuse(66, "RESEND_API_KEY requires MAIL_FROM")
    if (old.get(base_url, "") != new.get(base_url, "") and "OPENAI_API_KEY" not in patch
            and (old.get("OPENAI_API_KEY") or new.get("OPENAI_API_KEY"))):
        refuse(66, "AI_CITATIONS_OPENAI_BASE_URL change requires OPENAI_API_KEY")
    return {key: v for key, v in patch.items() if v != old.get(key, "")}


def google_change(payload, env):
    if payload:
        try:
            doc = json.loads(payload.decode("utf-8"))
            valid = (b"\0" not in payload and isinstance(doc, dict) and doc.get("type") == "service_account"
                     and re.search(rb'"type"\s*:\s*"service_account"', payload)
                     and "client_email" in doc and "private_key" in doc)
        except (ValueError, RecursionError):
            valid = False
        if not valid:
            refuse(66, "expected Google service_account JSON with client_email and private_key")
    relative = Path(".config") / "site-kit" / slug / "ga4.json"
    default = Path.home().resolve() / relative
    configured = env.get(google_path)
    target = Path(configured) if configured and configured != "/dev/null" else default
    # A symlink above HOME is fine. Do not follow links in the managed tree.
    if target == Path.home() / relative:
        target = default
    try:
        checkout = Path.cwd().resolve()
        # Checks that need no access to the file come first, so a path the
        # deploy user cannot manage is still refused when it is unsafe.
        if not target.is_absolute() or re.search(r"['\\$\r\n]", str(target)):
            refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
        resolved = target.resolve()
        if resolved == checkout or checkout in resolved.parents:
            refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
        try:
            link = target.is_symlink()
        except PermissionError:
            link = False  # Behind a folder the deploy user cannot enter: handled below.
        if link:
            refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
    except (OSError, RuntimeError):
        refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
    if target != default and foreign(target):
        if not payload:
            # Disconnect: point Compose at /dev/null and leave the manual file alone.
            return ({google_path: "/dev/null"} if configured != "/dev/null" else {}), None, default
        # Keep the manual file and move to the managed one, which this user owns.
        target = default
    if payload and uid != "1000":
        # The API runs as UID 1000. For any other deploy user the file gets an
        # ACL entry for UID 1000, so it only ever lives in the managed folder
        # (0700): no account on the host can reach it there.
        target = default
        if not shutil.which("setfacl"):
            refuse(65, "install the acl package so the API can read the Google file")
    try:
        managed = (default.parent, default.parents[1], default.parents[2])
        if (target.is_symlink()
                or any(p.is_symlink() for p in managed if p in target.parents)
                or (target != default and not target.parent.is_dir())
                or (target.exists() and not target.is_file())):
            refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
        resolved = target.resolve()
        if resolved == checkout or checkout in resolved.parents:
            refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
    except (OSError, RuntimeError):
        refuse(65, "unsafe GA4_CREDENTIALS_HOST_PATH")
    desired = str(target) if payload else "/dev/null"
    patch = {google_path: desired} if desired != configured else {}
    # A manually configured file is never deleted on disconnect.
    return patch, target if payload or target == default else None, default


@contextmanager
def deploy_lock():
    if shutil.which("flock"):
        with (deploy / "lock").open("a") as lock:
            fd = lock.fileno()
            try:
                run("flock", "-n", str(fd), pass_fds=(fd,))
            except subprocess.CalledProcessError:
                refuse(1, "another deploy is running")
            yield
    else:
        lock = deploy / "lock.d"
        try:
            lock.mkdir()
        except FileExistsError:
            refuse(1, "another deploy is running")
        try:
            yield
        finally:
            lock.rmdir()


def backup_env(raw):
    folder = deploy / "env-backups"
    if folder.is_symlink():
        refuse(65, "unsafe env backup folder")
    folder.mkdir(exist_ok=True)
    folder.chmod(0o700)
    # Jobs in a chain may arrive in the same second. Never overwrite a snapshot.
    while True:
        name = folder / time.strftime("%Y%m%dT%H%M%SZ.env", time.gmtime())
        try:
            with name.open("xb") as backup:
                backup.write(raw)
            break
        except FileExistsError:
            time.sleep(0.1)
    backups = sorted(p for p in folder.iterdir() if re.fullmatch(r"[0-9]{8}T[0-9]{6}Z\.env", p.name))
    for path in backups[:-10]:
        path.unlink()
    return name


def edited(raw, patch):
    lines = raw.split(b"\n")
    if lines[-1] == b"":
        lines.pop()
    pending = {k: (k + "=" + ("'" + v + "'" if v else "")).encode() for k, v in patch.items()}
    for i, line in enumerate(lines):
        match = re.match(rb"^[ \t]*([A-Za-z_][A-Za-z0-9_]*)[ \t]*=", line)
        if match and match[1].decode() in pending:
            lines[i] = pending.pop(match[1].decode())
    if pending:
        lines.append(b"# set by site-kit hub")
        lines.extend(pending.values())
    return b"\n".join(lines) + b"\n"


def write_atomic(path, data, mode, expected=None, reader=None):
    fd, name = tempfile.mkstemp(dir=path.parent, prefix="." + path.name + ".")
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            os.fchmod(fd, mode)
        if reader is not None:
            # --set replaces the whole access ACL, so entries inherited from a
            # folder's default ACL cannot be unmasked by the new mask.
            run("setfacl", "--set", "u::r,g::-,o::-,u:" + reader + ":r,m::r", name)
        # Check the entire candidate with the installed parser before publishing.
        if expected is not None and parse(Path(name).read_bytes()) != expected:
            raise ValueError()
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def recreate(tag):
    run("docker", "compose", "-p", slug, "--env-file", ".env", "-f", "docker-compose.yml",
        "up", "-d", "--no-build", "--force-recreate", "api", env={**os.environ, "SITE_TAG": tag})


def check_google_read():
    script = ('JSON.parse(require("fs").readFileSync('
              'process.env.GA4_CREDENTIALS_FILE || "/run/secrets/ga4.json", "utf8"))')
    try:
        run("docker", "exec", slug + "-api", "node", "-e", script)
    except (OSError, subprocess.CalledProcessError):
        print("site-kit-remote: the API cannot read the new Google file", file=sys.stderr)
        raise RuntimeError()


def check_api(port):
    if not re.fullmatch(r"[1-9][0-9]{0,4}", port) or int(port) > 65535:
        raise ValueError()
    for _ in range(30):
        try:
            status = run("docker", "inspect", "-f", "{{.State.Health.Status}}", slug + "-api", capture=True)
        except subprocess.CalledProcessError:
            status = b""
        if status.strip() == b"healthy":
            break
        if status.strip() == b"unhealthy":
            raise RuntimeError()
        time.sleep(2)
    else:
        raise RuntimeError()
    for line in Path("deploy/smoke-api.txt").read_text().splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        path, want = line.split()[:2]
        if not path.startswith("/") or not re.fullmatch("[0-9]{3}", want):
            raise ValueError()
        code = run("curl", "-q", "-s", "-g", "-m", "10", "-o", "/dev/null", "-w", "%{http_code}",
                   "http://127.0.0.1:" + port + path, capture=True)
        if code != want.encode():
            raise RuntimeError()


def apply_change(old, raw, tag, patch, payload, target, default):
    google = action == "set-file google"
    license_key = "LICENSE_SIGNING_SECRET"
    result = {**old, **patch}
    generate = (not google and not result.get(license_key)
                and (result.get("STRIPE_SECRET_KEY") or result.get("RESEND_API_KEY")))
    backup = backup_env(raw) if patch or generate else None
    if generate:
        value = run("openssl", "rand", "-hex", "32", capture=True).strip()
        if not re.fullmatch(b"[0-9a-f]{64}", value):
            raise ValueError()
        patch[license_key] = value.decode()
    restart = google or any(not key.startswith("NEXT_PUBLIC_") for key in patch)
    rebuild = any(key.startswith("NEXT_PUBLIC_") or key == "INDEXNOW_KEY" for key in patch)
    old_path = old.get(google_path)
    missing_mount = google and old_path and old_path != "/dev/null" and not file_or_hidden(old_path)
    saved = None
    moved = written = env_changed = api_touched = False
    if target is not None:
        if target == default and payload:
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            target.parent.chmod(0o700)
        if target.is_file():
            saved = target.with_name(target.name + ".bak")
            if saved.is_symlink() or (saved.exists() and not saved.is_file()):
                refuse(65, "unsafe Google backup path")
    try:
        # On disconnect, point Compose at /dev/null before moving the old inode.
        if google and not payload and patch:
            write_atomic(env_file, edited(raw, patch), 0o600, {**old, **patch})
            env_changed = True
        if saved:
            os.replace(target, saved)
            moved = True
        if google and payload:
            write_atomic(target, payload, 0o400, reader=None if uid == "1000" else "1000")
            written = True
        if patch and (not google or payload):
            write_atomic(env_file, edited(raw, patch), 0o600, {**old, **patch})
            env_changed = True
        if restart:
            # A failed Compose invocation can already have replaced the container.
            api_touched = True
            recreate(tag)
            check_api(old.get("SITE_API_PORT", ""))
            if google and payload:
                check_google_read()
        if saved:
            saved.unlink()
    except Exception:
        # Restore the old bind source before restoring a path to it. Never let
        # Docker create a directory for a missing, previously configured file.
        if moved:
            os.replace(saved, target)
        mounted_changed = ((moved or written) and old_path and old_path != "/dev/null"
                           and target is not None and same_file(old_path, target))
        if missing_mount and (env_changed or api_touched or mounted_changed):
            # Even the original mount was missing. Restoring that path would
            # make Compose create a root-owned directory on the retry.
            if not backup:
                backup_env(raw)
            write_atomic(env_file, edited(raw, {google_path: "/dev/null"}), 0o600)
        elif env_changed:
            write_atomic(env_file, backup.read_bytes(), 0o600)
        if written and not moved:
            target.unlink()
        restored = env_changed or moved or written
        if api_touched or mounted_changed:
            try:
                recreate(tag)
                restored = True
            except (OSError, subprocess.CalledProcessError):
                print("site-kit-remote: could not recreate restored api", file=sys.stderr)
        if restored:
            print("restored: yes")
        refuse(1, "configuration change failed")
    if generate:
        print("generated:", license_key)
    for key in patch:
        if key != license_key:
            print("changed:", key)
    if google:
        print("changed: google" if payload else "removed: google")
    print("restarted:", "api" if restart else "no")
    print("rebuild_needed:", "yes" if rebuild else "no")


def main():
    try:
        with env_file.open("rb") as stream:
            raw = stream.read()
            mtime = str(int(os.fstat(stream.fileno()).st_mtime))
        old = parse(raw)
    except (OSError, ValueError, subprocess.CalledProcessError):
        refuse(65, "invalid .env")
    if action == "config-status":
        config_status(old, raw, mtime)
        return
    if old.get("SITE_KIT_ROLE") == "hub":
        refuse(65, "hub_self")
    with os.fdopen(3, "rb") as stream:
        payload = stream.read(limit + 1)
    if len(payload) > limit:
        refuse(66, "input exceeds 64 KiB")
    target = default = None
    if action == "set-env":
        patch = env_change(payload, old)
    else:
        patch, target, default = google_change(payload, old)
    tag = release()
    if not tag:
        refuse(65, "missing current_tag")
    try:
        run("docker", "image", "inspect", slug + "-api:" + tag)
    except (OSError, subprocess.CalledProcessError):
        refuse(65, "missing local API image")
    with deploy_lock():
        # A deploy may have finished while stdin was in flight.
        if raw != env_file.read_bytes() or tag != release():
            refuse(1, "configuration or release changed, retry")
        apply_change(old, raw, tag, patch, payload, target, default)


def interrupted(*_):
    raise InterruptedError()


for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
    signal.signal(sig, interrupted)
try:
    main()
except Exception:
    # Exception text may contain paths, JSON fragments or a setting. Never log it.
    refuse(1, "configuration operation failed")
PY
