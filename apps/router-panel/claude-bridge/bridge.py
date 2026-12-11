#!/usr/bin/env python3
"""Claude bridge for The Home Network panel.

The panel runs on a 32-bit Orange Pi, which Claude Code doesn't support. This small script
runs on a computer that is signed in to Claude Code with your own plan (`claude auth login`).
It connects out to the panel, waits for questions, and answers each one with `claude -p`:
no tools, no MCP servers, no settings or hooks, in an empty folder, nothing saved. Claude only
reads the snapshot the panel sends and writes text back.

Nothing connects in to this computer, so no firewall change is needed.

    python3 bridge.py            # config: ~/.config/claude-bridge.json
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

CONFIG = os.path.expanduser(os.environ.get("CLAUDE_BRIDGE_CONFIG", "~/.config/claude-bridge.json"))


def load():
    with open(CONFIG) as f:
        cfg = json.load(f)
    cfg.setdefault("panel", "http://192.168.18.28:8095")
    cfg.setdefault("name", f"Claude on {socket.gethostname()}")
    cfg.setdefault("timeout", 170)
    return cfg


def call(cfg, path, body, timeout):
    req = urllib.request.Request(cfg["panel"].rstrip("/") + path, data=json.dumps(body).encode(), headers={
        "Content-Type": "application/json", "Authorization": f"Bearer {cfg['token']}"})
    return json.loads(urllib.request.urlopen(req, timeout=timeout).read() or b"{}")


def find_claude():
    return shutil.which("claude") or next(
        (p for p in [os.path.expanduser("~/.local/bin/claude"), "/usr/local/bin/claude"] if os.path.exists(p)), None)


def answer(cfg, job):
    exe = find_claude()
    if not exe:
        return None, "Claude Code isn't installed on the bridge computer"
    # Use the claude.ai sign-in, never an API key that happens to be in the environment.
    env = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")}
    cmd = [exe, "-p", "--output-format", "json", "--tools", "", "--strict-mcp-config",
           "--setting-sources", "", "--no-session-persistence", "--system-prompt", job["system"]]
    if cfg.get("model"):
        cmd += ["--model", cfg["model"]]
    with tempfile.TemporaryDirectory(prefix="claude-bridge-") as cwd:
        try:
            r = subprocess.run(cmd, input=job["prompt"], capture_output=True, text=True, cwd=cwd, env=env,
                               timeout=cfg["timeout"])
        except subprocess.TimeoutExpired:
            return None, "Claude took too long"
    try:
        out = json.loads(r.stdout)
    except ValueError:
        return None, (r.stderr or r.stdout or f"claude exited with {r.returncode}").strip()[-300:]
    if out.get("is_error"):
        return None, str(out.get("result") or out.get("subtype") or "error")[:300]
    return out.get("result", ""), None


def main():
    cfg = load()
    if not cfg.get("token"):
        sys.exit(f"Set a token in {CONFIG}")
    print(f"Bridge for {cfg['panel']} as “{cfg['name']}”", flush=True)
    backoff = 5
    while True:
        try:
            job = call(cfg, "/api/claude/poll", {"name": cfg["name"]}, timeout=40).get("job")
            backoff = 5
        except (urllib.error.URLError, OSError, ValueError) as e:
            # The panel is restarting, or this computer just woke up without Wi-Fi yet.
            print(f"panel unreachable: {e}", flush=True)
            time.sleep(backoff)
            backoff = min(backoff * 2, 60)
            continue
        if not job:
            continue
        started = time.time()
        text, err = answer(cfg, job)
        print(f"job {job['id']}: {'error: ' + err if err else 'answered'} in {time.time() - started:.0f}s", flush=True)
        try:
            call(cfg, "/api/claude/result", {"id": job["id"], "answer": text, "error": err}, timeout=15)
        except (urllib.error.URLError, OSError) as e:
            print(f"could not send the answer: {e}", flush=True)


if __name__ == "__main__":
    main()
