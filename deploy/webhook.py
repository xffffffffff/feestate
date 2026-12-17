#!/usr/bin/env python3
"""site-kit webhook: release a site when Gitea says its branch moved.

One process per host, run by systemd as the deploy user (see deploy/webhook.sh).
It listens only on this host's Tailscale address, so the request travels inside
WireGuard, and it accepts a push only when all of these hold:

  * the peer address is listed in `allow_from` (the Gitea host's Tailscale IP);
  * the body is signed with the shared secret (X-Gitea-Signature, HMAC-SHA256);
  * the repository and branch match a `site` line in the config.

Nothing from the request reaches a shell or the command line: a matching push
only wakes the worker of that site, which runs `<site dir>/deploy/update.sh`,
and update.sh fetches and verifies the code itself. Pushes that arrive while a
release is running are merged into one more run afterwards.

Config (default /etc/site-kit/webhook.conf), one setting per line:

  listen      tailscale | <Tailscale IPv4 or IPv6>
  port        9878
  allow_from  100.121.107.99            (one or more, space separated)
  secret_file /etc/site-kit/webhook.secret
  site        <owner/repo> <branch> <absolute site dir>   (repeatable)

Python 3.7+, standard library only.
"""

import hashlib
import hmac
import http.server
import ipaddress
import json
import os
import socket
import subprocess
import sys
import threading
import time
from collections import OrderedDict

CONFIG = os.environ.get("SITE_KIT_WEBHOOK_CONFIG", "/etc/site-kit/webhook.conf")
TEST_MODE = os.environ.get("SITE_TEST_MODE") == "1"
PATH = "/hooks/gitea"
MAX_BODY = 1024 * 1024
TAILNET = (ipaddress.ip_network("100.64.0.0/10"), ipaddress.ip_network("fd7a:115c:a1e0::/48"))
ZERO_SHA = "0" * 40
IP_FREEBIND = 15  # Linux: bind before tailscale0 has its address.


def log(msg):
    sys.stderr.write("%s %s\n" % (time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), msg))
    sys.stderr.flush()


def fail(msg):
    log("config: " + msg)
    sys.exit(2)


def in_tailnet(addr):
    ip = ipaddress.ip_address(addr)
    if TEST_MODE and ip.is_loopback:
        return True
    return any(ip in net for net in TAILNET)


def tailscale_address():
    try:
        out = subprocess.run(["tailscale", "ip", "-4"], stdout=subprocess.PIPE,
                             stderr=subprocess.DEVNULL, timeout=10, check=True)
    except (OSError, subprocess.SubprocessError):
        return None
    lines = out.stdout.decode().split()
    return lines[0] if lines else None


def load_config(path):
    conf = {"listen": None, "port": 9878, "allow_from": set(), "secret_file": None, "sites": []}
    try:
        with open(path, encoding="utf-8") as fh:
            lines = fh.readlines()
    except OSError as e:
        fail("cannot read %s: %s" % (path, e))
    for n, raw in enumerate(lines, 1):
        words = raw.split("#", 1)[0].split()
        if not words:
            continue
        key, args = words[0], words[1:]
        if key == "listen" and len(args) == 1:
            conf["listen"] = args[0]
        elif key == "port" and len(args) == 1 and args[0].isdigit() and 0 < int(args[0]) < 65536:
            conf["port"] = int(args[0])
        elif key == "allow_from" and args:
            for a in args:
                try:
                    if not in_tailnet(a):
                        fail("line %d: allow_from %s is not a Tailscale address" % (n, a))
                except ValueError:
                    fail("line %d: allow_from %s is not an IP address" % (n, a))
                conf["allow_from"].add(str(ipaddress.ip_address(a)))
        elif key == "secret_file" and len(args) == 1 and os.path.isabs(args[0]):
            conf["secret_file"] = args[0]
        elif key == "site" and len(args) == 3 and os.path.isabs(args[2]) and "/" in args[0]:
            conf["sites"].append({"repo": args[0].lower(), "branch": args[1], "dir": os.path.normpath(args[2])})
        else:
            fail("line %d not understood: %s" % (n, raw.strip()))
    if not conf["listen"]:
        fail("missing: listen")
    if not conf["allow_from"]:
        fail("missing: allow_from (the Gitea host's Tailscale address)")
    if not conf["secret_file"]:
        fail("missing: secret_file")
    try:
        with open(conf["secret_file"], "rb") as fh:
            conf["secret"] = fh.read().strip()
    except OSError as e:
        fail("cannot read secret_file: %s" % e)
    if len(conf["secret"]) < 32:
        fail("the secret must be at least 32 characters")
    if not conf["sites"]:
        fail("no site lines")
    for s in conf["sites"]:
        if not os.access(os.path.join(s["dir"], "deploy", "update.sh"), os.X_OK):
            fail("%s has no executable deploy/update.sh" % s["dir"])
    return conf


def resolve_listen(conf):
    listen = conf["listen"]
    if listen == "tailscale":
        listen = None
        for _ in range(30):  # tailscaled may still be starting at boot
            listen = tailscale_address()
            if listen:
                break
            time.sleep(2)
        if not listen:
            fail("`tailscale ip -4` gave no address; is Tailscale up?")
    try:
        ok = in_tailnet(listen)
    except ValueError:
        fail("listen %s is not an IP address" % listen)
    if not ok:
        fail("listen %s is not a Tailscale address; refusing to listen elsewhere" % listen)
    return listen


class Site:
    """Runs update.sh for one site, at most one at a time, merging queued pushes."""

    def __init__(self, conf):
        self.__dict__.update(conf)
        self.cond = threading.Condition()
        self.pending = None
        threading.Thread(target=self.loop, daemon=True).start()

    def wake(self, after):
        with self.cond:
            self.pending = after
            self.cond.notify()

    def loop(self):
        while True:
            with self.cond:
                while self.pending is None:
                    self.cond.wait()
                after, self.pending = self.pending, None
            self.release(after)

    def release(self, after):
        state = os.path.join(self.dir, ".deploy")
        os.makedirs(state, mode=0o700, exist_ok=True)
        out_path = os.path.join(state, "webhook-last.log")
        for attempt in range(1, 4):
            log("%s: releasing %s (attempt %d)" % (self.dir, after[:12], attempt))
            with open(out_path, "wb") as out:
                rc = subprocess.call([os.path.join(self.dir, "deploy", "update.sh")], cwd=self.dir,
                                     stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT)
            if rc == 0:
                log("%s: released (output in %s)" % (self.dir, out_path))
                return
            with open(out_path, "rb") as fh:
                busy = b"another deploy is running" in fh.read()
            if not busy:
                break
            time.sleep(0 if TEST_MODE else 30)  # someone else is releasing; try again shortly
        log("%s: update.sh exited %d, see %s" % (self.dir, rc, out_path))


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "site-kit-webhook"
    sys_version = ""
    timeout = 15

    def log_message(self, fmt, *args):
        log("%s %s" % (self.client_address[0], fmt % args))

    def reply(self, code, text):
        body = (text + "\n").encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.reply(405, "POST only")

    def do_POST(self):
        srv = self.server
        peer = str(ipaddress.ip_address(self.client_address[0].split("%")[0]))
        if peer.startswith("::ffff:"):
            peer = peer[7:]
        if peer not in srv.conf["allow_from"]:
            return self.reply(403, "forbidden")
        if self.path.split("?", 1)[0] != PATH:
            return self.reply(404, "not found")
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            return self.reply(411, "length required")
        if length < 0 or length > MAX_BODY:
            return self.reply(413, "too large")
        body = self.rfile.read(length)
        if len(body) != length:
            return self.reply(400, "short body")

        want = hmac.new(srv.conf["secret"], body, hashlib.sha256).hexdigest()
        got = (self.headers.get("X-Gitea-Signature") or "").strip().lower()
        if not got:
            got = (self.headers.get("X-Hub-Signature-256") or "").strip().lower()
            got = got[7:] if got.startswith("sha256=") else ""
        if not got or not hmac.compare_digest(want, got):
            return self.reply(401, "bad signature")

        delivery = self.headers.get("X-Gitea-Delivery", "")
        with srv.lock:
            if delivery and delivery in srv.seen:
                return self.reply(200, "duplicate delivery ignored")
            if delivery:
                srv.seen[delivery] = True
                while len(srv.seen) > 500:
                    srv.seen.popitem(last=False)

        event = self.headers.get("X-Gitea-Event", "")
        if event != "push":
            return self.reply(200, "ignored event %s" % (event or "-"))
        try:
            data = json.loads(body.decode("utf-8"))
            repo = str(data["repository"]["full_name"]).lower()
            ref = str(data["ref"])
            after = str(data.get("after") or "")
        except (ValueError, KeyError, TypeError):
            return self.reply(400, "not a push payload")
        if after == ZERO_SHA:
            return self.reply(200, "branch deleted, ignored")
        woke = []
        for site in srv.sites:
            if site.repo == repo and ref == "refs/heads/" + site.branch:
                site.wake(after)
                woke.append(site.dir)
        if not woke:
            return self.reply(200, "no site follows %s %s" % (repo, ref))
        log("push %s %s %s -> %s" % (repo, ref, after[:12], ", ".join(woke)))
        self.reply(202, "queued: " + ", ".join(woke))


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 16

    def __init__(self, conf, address):
        self.conf = conf
        self.sites = [Site(s) for s in conf["sites"]]
        self.lock = threading.Lock()
        self.seen = OrderedDict()
        self.address_family = socket.AF_INET6 if ":" in address else socket.AF_INET
        super().__init__((address, conf["port"]), Handler, bind_and_activate=False)
        if sys.platform.startswith("linux"):
            try:
                self.socket.setsockopt(socket.IPPROTO_IP, IP_FREEBIND, 1)
            except OSError:
                pass
        self.server_bind()
        self.server_activate()


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--check":
        conf = load_config(sys.argv[2])
        print("ok: %d site(s), listen %s:%d" % (len(conf["sites"]), conf["listen"], conf["port"]))
        return
    if os.getuid() == 0 and not TEST_MODE:
        fail("run as the deploy user, not root")
    conf = load_config(CONFIG)
    address = resolve_listen(conf)
    srv = Server(conf, address)
    host = "[%s]" % address if ":" in address else address
    log("listening on http://%s:%d%s for %s" % (host, conf["port"], PATH, ", ".join(sorted(conf["allow_from"]))))
    for s in srv.sites:
        log("  %s %s -> %s" % (s.repo, s.branch, s.dir))
    srv.serve_forever()


if __name__ == "__main__":
    main()
