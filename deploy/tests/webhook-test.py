#!/usr/bin/env python3
"""Tests for deploy/webhook.py. No Tailscale or systemd needed: SITE_TEST_MODE=1 lets
the receiver treat loopback as the tailnet, and update.sh is a stub that records calls.

    python3 deploy/tests/webhook-test.py
"""

import hashlib
import hmac
import http.client
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROGRAM = os.path.join(SRC, "webhook.py")
SECRET = "a" * 64
PASS = FAIL = 0


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print("  \033[32mpass\033[0m %s" % name)
    else:
        FAIL += 1
        print("  \033[31mFAIL\033[0m %s %s" % (name, detail))


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def make_site(root, name, script):
    site = os.path.join(root, name)
    os.makedirs(os.path.join(site, "deploy"))
    stub = os.path.join(site, "deploy", "update.sh")
    with open(stub, "w") as fh:
        fh.write("#!/bin/sh\n" + script)
    os.chmod(stub, 0o755)
    return site


def write_conf(root, lines):
    with open(os.path.join(root, "secret"), "w") as fh:
        fh.write(SECRET + "\n")
    path = os.path.join(root, "webhook.conf")
    with open(path, "w") as fh:
        fh.write("secret_file %s\n" % os.path.join(root, "secret"))
        fh.write("\n".join(lines) + "\n")
    return path


def start(conf):
    env = dict(os.environ, SITE_TEST_MODE="1", SITE_KIT_WEBHOOK_CONFIG=conf)
    log = open(conf + ".log", "wb")
    proc = subprocess.Popen([sys.executable, PROGRAM], env=env, stdout=log, stderr=log)
    return proc


def wait_listening(port, proc):
    for _ in range(50):
        if proc.poll() is not None:
            return False
        try:
            socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
            return True
        except OSError:
            time.sleep(0.1)
    return False


def post(port, body, event="push", sign=True, path="/hooks/gitea", delivery=None, method="POST", secret=SECRET):
    raw = json.dumps(body).encode() if not isinstance(body, bytes) else body
    headers = {"Content-Type": "application/json", "X-Gitea-Event": event}
    if sign:
        headers["X-Gitea-Signature"] = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    if delivery:
        headers["X-Gitea-Delivery"] = delivery
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    c.request(method, path, body=raw if method == "POST" else None, headers=headers)
    r = c.getresponse()
    text = r.read().decode()
    c.close()
    return r.status, text


def push(repo="Owner/Site", ref="refs/heads/main", after="b" * 40):
    return {"ref": ref, "after": after, "repository": {"full_name": repo}}


def wait_for(fn, seconds=5):
    end = time.time() + seconds
    while time.time() < end:
        if fn():
            return True
        time.sleep(0.05)
    return fn()


def lines(path):
    try:
        with open(path) as fh:
            return fh.read().splitlines()
    except OSError:
        return []


def main():
    root = os.path.realpath(tempfile.mkdtemp())
    calls = os.path.join(root, "calls")
    busy_flag = os.path.join(root, "busy-once")
    site = make_site(root, "site", (
        'echo "$PWD" >>"%s"\n'
        'if [ -f "%s" ]; then rm -f "%s"; echo "another deploy is running"; exit 1; fi\n'
        '[ -f "%s/slow" ] && sleep 1\n'
        'echo released\n') % (calls, busy_flag, busy_flag, root))
    other = make_site(root, "other", 'echo other >>"%s"\n' % calls)
    port = free_port()
    conf = write_conf(root, [
        "listen 127.0.0.1", "port %d" % port, "allow_from 127.0.0.1",
        "site owner/site main %s" % site,
        "site owner/other release %s" % other,
    ])
    proc = start(conf)
    try:
        check("starts and listens", wait_listening(port, proc), open(conf + ".log").read())

        status, _ = post(port, push(), method="GET")
        check("GET refused", status == 405, status)
        status, _ = post(port, push(), path="/other")
        check("unknown path 404", status == 404, status)
        status, _ = post(port, push(), sign=False)
        check("unsigned push refused", status == 401, status)
        status, _ = post(port, push(), secret="b" * 64)
        check("wrong secret refused", status == 401, status)
        check("refused pushes ran nothing", lines(calls) == [], lines(calls))

        status, text = post(port, {"zen": "hi"}, event="ping")
        check("signed non-push event ignored", status == 200 and "ignored" in text, text)
        status, text = post(port, push(ref="refs/heads/dev"))
        check("other branch ignored", status == 200 and "no site" in text, text)
        status, text = post(port, push(repo="evil/site"))
        check("other repository ignored", status == 200 and "no site" in text, text)
        status, text = post(port, push(after="0" * 40))
        check("branch delete ignored", status == 200 and "deleted" in text, text)
        status, _ = post(port, b"{not json")
        check("signed garbage is 400", status == 400, status)

        status, text = post(port, push(), delivery="d-1")
        check("matching push queued", status == 202 and site in text, text)
        check("update.sh ran in the site dir", wait_for(lambda: lines(calls) == [site]), lines(calls))
        check("release output kept", wait_for(lambda: "released" in "".join(
            lines(os.path.join(site, ".deploy", "webhook-last.log")))))
        status, text = post(port, push(), delivery="d-1")
        check("replayed delivery ignored", status == 200 and "duplicate" in text, text)
        time.sleep(0.3)
        check("replay ran nothing", lines(calls) == [site], lines(calls))

        status, text = post(port, push(repo="OWNER/OTHER", ref="refs/heads/release"))
        check("repository match ignores case", status == 202, text)
        check("only the other site ran", wait_for(lambda: lines(calls)[-1:] == ["other"]), lines(calls))

        # Several pushes during one slow release collapse into a single follow-up run.
        del_calls = lambda: open(calls, "w").close()
        del_calls()
        open(os.path.join(root, "slow"), "w").close()
        for i in range(4):
            post(port, push(after=str(i) * 40))
        time.sleep(3)
        check("pushes during a release are merged", len(lines(calls)) == 2, lines(calls))
        os.remove(os.path.join(root, "slow"))

        del_calls()
        open(busy_flag, "w").close()
        post(port, push(after="c" * 40))
        check("retries when another deploy holds the lock", wait_for(lambda: len(lines(calls)) == 2), lines(calls))
    finally:
        proc.terminate()
        proc.wait()

    # Peer not in allow_from.
    port = free_port()
    conf2 = write_conf(root, ["listen 127.0.0.1", "port %d" % port,
                              "allow_from 100.121.107.99", "site owner/site main %s" % site])
    proc = start(conf2)
    try:
        wait_listening(port, proc)
        status, _ = post(port, push())
        check("peer outside allow_from refused", status == 403, status)
    finally:
        proc.terminate()
        proc.wait()

    # Refuses to listen anywhere but the tailnet.
    for listen in ("0.0.0.0", "192.168.100.198", "::"):
        conf3 = write_conf(root, ["listen %s" % listen, "port %d" % free_port(),
                                  "allow_from 127.0.0.1", "site owner/site main %s" % site])
        proc = start(conf3)
        rc = proc.wait(timeout=10)
        check("refuses to listen on %s" % listen, rc == 2, rc)

    for bad, why in ((["listen 127.0.0.1", "site owner/site main %s" % site], "missing allow_from"),
                     (["listen 127.0.0.1", "allow_from 8.8.8.8", "site owner/site main %s" % site], "public allow_from"),
                     (["listen 127.0.0.1", "allow_from 127.0.0.1"], "no sites"),
                     (["listen 127.0.0.1", "allow_from 127.0.0.1", "site owner/x main %s/none" % root], "missing site")):
        conf4 = write_conf(root, bad)
        rc = start(conf4).wait(timeout=10)
        check("config refused: %s" % why, rc == 2, rc)

    with open(os.path.join(root, "secret"), "w") as fh:
        fh.write("short\n")
    conf5 = os.path.join(root, "webhook.conf")
    with open(conf5, "w") as fh:
        fh.write("secret_file %s/secret\nlisten 127.0.0.1\nallow_from 127.0.0.1\nsite owner/site main %s\n" % (root, site))
    check("short secret refused", start(conf5).wait(timeout=10) == 2)

    print("\npassed: %d   failed: %d" % (PASS, FAIL))
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
