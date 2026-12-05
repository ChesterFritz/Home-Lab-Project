#!/usr/bin/env python3
"""Router Panel — a modern dashboard for the Huawei OptiXstar EG8041X6-10 fiber router.

The router's own web UI is old ASP pages with data embedded as JavaScript
(`new stWlanWifi("...", ...)`). This server logs into the router, reads those
pages, turns them into clean JSON, and makes a small set of changes through the
same `set.cgi` calls the stock UI uses. Every change is read back to confirm it.

Standard library only, so it runs on the Orange Pi's 32-bit ARM Python.

    python3 server.py                      # run (config: /etc/router-panel.json)
    python3 server.py --set-password       # set the panel sign-in password
"""

import base64
import getpass
import hashlib
import hmac
import http.cookiejar
import json
import os
import re
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(HERE, "static")
CONFIG_PATH = os.environ.get("ROUTER_PANEL_CONFIG", "/etc/router-panel.json")
STATE_DIR = os.environ.get("STATE_DIRECTORY", os.path.join(HERE, "state"))
SESSIONS_PATH = os.path.join(STATE_DIR, "sessions.json")

DEFAULTS = {
    "port": 8095,
    "bind": "0.0.0.0",
    "router_url": "http://192.168.18.1",
    "router_user": "superadmin",
    "router_password": "",
    "panel_password_hash": "",
    # Log out of the router after this long without anyone viewing the panel, so the
    # stock router page can still be used (it allows only one admin session).
    "idle_release_seconds": 120,
    # Pi Health (the homelab monitor) runs on the same Pi; its read-only API is shown
    # on the Homelab page.
    "homelab_url": "http://127.0.0.1:8090",
}

WLAN = {"2g": "InternetGatewayDevice.LANDevice.1.WLANConfiguration.1",
        "5g": "InternetGatewayDevice.LANDevice.1.WLANConfiguration.5"}
WLAN_ACTION = "InternetGatewayDevice.X_HW_DEBUG.WLANConfigAction"
LANHOST = "InternetGatewayDevice.LANDevice.1.LANHostConfigManagement"

# X_HW_HT20 values used by this firmware.
WIDTHS = {"0": "Up to 40 MHz", "1": "20 MHz", "2": "40 MHz", "3": "Up to 80 MHz",
          "4": "Up to 160 MHz", "5": "80+80 MHz", "6": "80 MHz"}
WIDTH_CHOICES = {"2g": ["0", "1", "2"], "5g": ["0", "1", "2", "3", "4"]}
CHANNELS = {"2g": list(range(1, 14)),
            "5g": [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128,
                   132, 136, 140]}
POWERS = ["100", "80", "60", "40", "20"]


# ---------------------------------------------------------------- config

def load_config():
    cfg = dict(DEFAULTS)
    try:
        with open(CONFIG_PATH) as f:
            cfg.update(json.load(f))
    except FileNotFoundError:
        pass
    return cfg


def save_config(cfg):
    # Written in place: the systemd sandbox allows this one file, not the /etc folder.
    fd = os.open(CONFIG_PATH, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(cfg, f, indent=2)


CFG = load_config()


def hash_password(pw, salt=None, rounds=200_000):
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), rounds).hex()
    return f"pbkdf2${rounds}${salt}${dk}"


def check_password(pw, stored):
    try:
        _, rounds, salt, dk = stored.split("$")
        return hmac.compare_digest(hash_password(pw, salt, int(rounds)), stored)
    except ValueError:
        return False


# ---------------------------------------------------------------- JS data parsing

_ESC = {"n": "\n", "t": "\t", "r": "\r", "0": "\0", "b": "\b", "f": "\f", "v": "\v"}


def _read_string(s, i):
    """Read a JS string literal starting at s[i] (a quote). Returns (value, next_index)."""
    q = s[i]
    i += 1
    out = []
    while i < len(s):
        c = s[i]
        if c == "\\":
            n = s[i + 1]
            if n == "x":
                out.append(chr(int(s[i + 2:i + 4], 16)))
                i += 4
                continue
            if n == "u":
                out.append(chr(int(s[i + 2:i + 6], 16)))
                i += 6
                continue
            out.append(_ESC.get(n, n))
            i += 2
            continue
        if c == q:
            return "".join(out), i + 1
        out.append(c)
        i += 1
    raise ValueError("unterminated string")


def parse_objects(text, name):
    """Find every `new <name>(arg, ...)` whose args are string/number literals."""
    found = []
    for m in re.finditer(r"new\s+" + re.escape(name) + r"\s*\(", text):
        i = m.end()
        args = []
        try:
            while i < len(text):
                while text[i] in " \t\r\n":
                    i += 1
                c = text[i]
                if c in "\"'":
                    v, i = _read_string(text, i)
                    args.append(v)
                elif c == ")":
                    break
                elif c == ",":
                    i += 1
                    continue
                else:  # bare literal (number, null, expression) — take up to , or )
                    j = i
                    depth = 0
                    while text[j] not in ",)" or depth:
                        depth += text[j] == "("
                        depth -= text[j] == ")" and depth > 0
                        j += 1
                    args.append(text[i:j].strip())
                    i = j
            else:
                continue
        except (IndexError, ValueError):
            continue
        if args:
            found.append(args)
    return found


def js_var(text, name):
    m = re.search(r"var\s+" + re.escape(name) + r"\s*=\s*(['\"])", text)
    if not m:
        return None
    v, _ = _read_string(text, m.start(1))
    return v


def num(v, default=None):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def as_int(v, default=None):
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return default


# ---------------------------------------------------------------- router client

class RouterError(Exception):
    pass


class Router:
    """One logged-in session to the router, shared by all requests."""

    def __init__(self):
        self.lock = threading.RLock()
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.logged_in = False
        self.login_blocked_until = 0
        self.last_error = ""
        self.last_used = 0

    @property
    def base(self):
        return CFG["router_url"].rstrip("/")

    def _raw(self, path, data=None, timeout=15):
        url = self.base + "/" + path.lstrip("/")
        body = None
        if data is not None:
            body = data.encode() if isinstance(data, str) else urllib.parse.urlencode(data).encode()
        req = urllib.request.Request(url, data=body, method="POST" if data is not None else "GET")
        req.add_header("Referer", self.base + "/index.asp")
        with self.opener.open(req, timeout=timeout) as r:
            return r.read().decode("utf-8", "replace").lstrip("﻿")

    def _set_lang_cookie(self):
        c = http.cookiejar.Cookie(0, "Cookie", "body:Language:english:id=-1", None, False,
                                  urlparse(self.base).hostname, False, False, "/", True,
                                  False, None, True, None, None, {})
        self.jar.set_cookie(c)

    def login(self):
        if time.time() < self.login_blocked_until:
            raise RouterError(self.last_error or "Router sign-in paused, retrying shortly")
        if not CFG.get("router_password"):
            raise RouterError("Router password is not set in " + CONFIG_PATH)
        self.jar.clear()
        self._set_lang_cookie()
        token = self._raw("/asp/GetRandCount.asp", "").strip()
        pw = base64.b64encode(CFG["router_password"].encode()).decode()
        self._raw("/login.cgi", {"UserName": CFG["router_user"], "PassWord": pw,
                                 "Language": "english", "x.X_HW_Token": token})
        if not any(c.name == "Cookie" and "sid=" in c.value for c in self.jar):
            # Wrong password or someone else is signed in. Back off so the router
            # doesn't lock the account after repeated failures.
            self.logged_in = False
            self.last_error = "Router refused sign-in (wrong password, or someone is signed in to the router page)"
            self.login_blocked_until = time.time() + 60
            raise RouterError(self.last_error)
        self.logged_in = True
        self.last_error = ""

    def logout(self):
        with self.lock:
            if not self.logged_in:
                return
            try:
                self._raw("/logout.cgi?RequestFile=html/logout.html", "")
            except Exception:
                pass
            self.logged_in = False
            self.jar.clear()

    @staticmethod
    def _looks_logged_out(text):
        return ("txt_Password" in text and "login.cgi" in text) or \
            ("top.location.replace(pageName)" in text and len(text) < 1200)

    def get(self, path, post=False):
        with self.lock:
            self.last_used = time.time()
            for attempt in range(2):
                if not self.logged_in:
                    self.login()
                try:
                    text = self._raw(path, "" if post else None)
                except urllib.error.URLError as e:
                    raise RouterError(f"Router unreachable: {e.reason}")
                if self._looks_logged_out(text):
                    self.logged_in = False
                    continue
                return text
            raise RouterError("Router session expired and sign-in failed")

    def token(self, page):
        text = self.get(page)
        m = re.search(r'id="hwonttoken" value="([0-9a-fA-F]+)"', text) or \
            re.search(r'name="onttoken"[^>]*value="([0-9a-fA-F]+)"', text)
        if not m:
            raise RouterError("Could not get a change token from the router")
        return m.group(1)

    def set(self, query, params, token_page, endpoint="set.cgi"):
        """POST a change exactly as the stock page would."""
        with self.lock:
            tok = self.token(token_page)
            body = dict(params)
            body["x.X_HW_Token"] = tok
            try:
                return self._raw(f"/{endpoint}?{query}", body, timeout=30)
            except urllib.error.URLError as e:
                # Wi-Fi changes restart the radio; the router sometimes drops the reply.
                return f"(no reply: {e.reason})"


ROUTER = Router()


# ---------------------------------------------------------------- readers

class Cache:
    def __init__(self):
        self.data = {}
        self.lock = threading.Lock()

    def get(self, key, ttl, fn):
        now = time.time()
        with self.lock:
            hit = self.data.get(key)
            if hit and now - hit[0] < ttl:
                return hit[1]
        val = fn()
        with self.lock:
            self.data[key] = (time.time(), val)
        return val

    def drop(self, *keys):
        with self.lock:
            for k in keys or list(self.data):
                self.data.pop(k, None)


CACHE = Cache()


def read_system():
    t = ROUTER.get("/html/ssmp/deviceinfo/deviceinfo.asp")
    d = (parse_objects(t, "stDeviceInfo") or [[""] * 11])[0]
    return {
        "model": d[4], "serial": d[1], "hardware": d[2], "firmware": d[3],
        "firmware_date": d[6].strip().split("_")[0], "mac": d[7],
        "cpu": as_int((js_var(t, "cpuUsed") or "").rstrip("%")),
        "memory": as_int((js_var(t, "memUsed") or "").rstrip("%")),
        "uptime": as_int(js_var(t, "dev_uptime")),
        "time": js_var(t, "systemdsttime"),
    }


def read_fiber():
    t = ROUTER.get("/html/amp/opticinfo/opticinfo.asp")
    o = parse_objects(t, "stOpticInfo")
    o = o[0] if o else [""] * 16
    ref = js_var(t, "opticTxRxRef") or ""
    return {
        "status": o[1], "tx_dbm": num(o[2]), "rx_dbm": num(o[3]),
        "voltage_mv": num(o[4]), "temperature_c": num(o[5]), "bias_ma": num(o[6]),
        "link_seconds": as_int(js_var(t, "LinkTime")), "reference": ref,
        "rx_min": -27.0, "rx_max": -8.0,
    }


def read_wan():
    t = ROUTER.get("/html/bbsp/common/wan_list_cache_wan.asp", post=True)
    wans = []
    for w in parse_objects(t, "WanIP"):
        wans.append({
            "domain": w[0], "name": w[8], "status": w[12], "mode": w[14],
            "ip": w[15], "mask": w[16], "gateway": w[17], "nat": w[18] == "1",
            "dns": [x for x in w[20].split(",") if x], "vlan": w[21],
            "service": w[26], "mtu": as_int(w[35]),
        })
    internet = next((w for w in wans if "INTERNET" in w["service"]), wans[0] if wans else None)
    cgnat = False
    if internet and internet["ip"]:
        a = [as_int(x, 0) for x in internet["ip"].split(".")]
        cgnat = a[0] == 10 or (a[0] == 100 and 64 <= a[1] <= 127) or (a[0] == 172 and 16 <= a[1] <= 31) \
            or (a[0] == 192 and a[1] == 168)
    return {"connections": wans, "internet": internet, "cgnat": cgnat}


def read_wan_bytes():
    t = ROUTER.get("/html/bbsp/common/get_wan_list_ipwanstat.asp", post=True)
    wan = (read_wan_cached().get("internet") or {}).get("domain", "")
    for s in parse_objects(t, "WaninfoStats"):
        if wan and s[0].startswith(wan):
            return as_int(s[1], 0), as_int(s[2], 0)
    return None


def read_wan_cached():
    return CACHE.get("wan", 30, read_wan)


def read_devices():
    t = ROUTER.get("/html/bbsp/userdevinfo/getuserdevinfo.asp", post=True)
    a = ROUTER.get("/html/amp/wlaninfo/getassociateddeviceinfo.asp", post=True)
    radio = {}
    for s in parse_objects(a, "stAssociatedDevice"):
        radio[s[1].lower()] = {
            "band": "5g" if s[0].startswith(WLAN["5g"]) else "2g",
            "connected_seconds": as_int(s[2]), "rx_mbps": as_int(s[3]), "tx_mbps": as_int(s[4]),
            "rssi": as_int(s[5]), "noise": as_int(s[6]), "snr": as_int(s[7]),
            "standard": s[9], "streams": s[15] if len(s) > 15 else "",
        }
    devs = {}
    for d in parse_objects(t, "stUserDevInfoPTVDF"):
        name, vendor, ip, mac, status, port, online_for = d[0], d[1], d[2], d[3].lower(), d[4], d[5], d[6]
        if ":" in ip:  # IPv6 rows duplicate the IPv4 device
            if mac in devs:
                devs[mac].setdefault("ipv6", []).append(ip)
            continue
        if mac in devs and devs[mac]["online"] and status != "Online":
            continue
        conn = "5g" if port == "SSID5" else "2g" if port == "SSID1" else "lan" if port.startswith("LAN") else port.lower()
        devs[mac] = {
            "name": "" if name == "--" else name, "hint": "" if vendor == "--" else vendor,
            "ip": ip, "mac": mac, "online": status == "Online" or mac in radio, "connection": conn,
            "port": port, "online_for": online_for, "radio": radio.get(mac),
            "random_mac": int(mac[1], 16) & 2 == 2,
        }
    out = sorted(devs.values(), key=lambda x: (not x["online"], x["connection"], x["name"] or "~", x["ip"]))
    return out


def read_wifi():
    t = ROUTER.get("/html/amp/wlanadv/wlanadvance_com_api.asp")
    basic = ROUTER.get("/html/amp/wlanbasic/WlanBasic.asp?2G")
    rows = {r[0]: r for r in parse_objects(t, "stWlanWifi") if len(r) > 20}
    in_use = {r[0]: r[1] for r in parse_objects(basic, "getChannels")}
    wps = {r[0].rsplit(".WPS", 1)[0]: r for r in parse_objects(basic, "stWpsPin")}
    wlan = {r[0]: r for r in parse_objects(basic, "stWlan")}
    bands = {}
    for band, dom in WLAN.items():
        r = rows.get(dom)
        if not r:
            continue
        w = wlan.get(dom, [])
        bands[band] = {
            "ssid": r[3], "enabled": r[2] == "1", "broadcast": r[4] == "1",
            "standard": r[5], "channel": as_int(r[6]), "auto_channel": r[9] == "1",
            "channel_in_use": as_int(in_use.get(dom)), "power": r[7], "country": r[8],
            "width": r[10], "width_label": WIDTHS.get(r[10], r[10]),
            "pmf": r[13] == "1", "beamforming": r[14] == "1",
            "rssi_kick": as_int(r[17]), "rssi_kick_enabled": r[18] == "1",
            "security": {"11i": "WPA2-PSK", "WPAand11i": "WPA/WPA2-PSK", "None": "Open",
                         "Basic": "WEP"}.get(r[25], r[25]),
            "wps": (wps.get(dom) or ["", "", "", "", "0"])[4] == "1",
            "max_clients": as_int(w[5]) if len(w) > 5 else None,
            "width_choices": [{"value": v, "label": WIDTHS[v]} for v in WIDTH_CHOICES[band]],
            "channel_choices": CHANNELS[band], "power_choices": POWERS,
        }
    return bands


def read_network():
    dhcp = ROUTER.get("/html/bbsp/dhcpservercfg/dhcp2.asp")
    main = (parse_objects(dhcp, "dhcpmainst") or [[]])[0]
    dns = (main[16] if len(main) > 16 else "") or (main[18] if len(main) > 18 else "")
    lan = (parse_objects(dhcp, "stipaddr") or [["", "", "", ""]])[0]
    reserved = [{"ip": r[2], "mac": r[3].lower(), "enabled": r[1] == "1"}
                for r in parse_objects(dhcp, "stDhcp")]
    upnp = ROUTER.get("/html/bbsp/upnp/upnp.asp")
    pm = ROUTER.get("/html/bbsp/portmapping/portmappingnew.asp")
    maps = parse_objects(pm, "stPortMap")
    ports = parse_objects(pm, "stPortMappingPortList")
    forwards = []
    for m in maps:
        for p in ports:
            if p[0].startswith(m[0] + "."):
                forwards.append({"name": m[6] if len(m) > 6 else "", "enabled": m[1] == "1",
                                 "to": m[5] if len(m) > 5 else "", "protocol": p[1],
                                 "internal": p[2].split(":")[0], "external": p[3].split(":")[0]})
    acct = ROUTER.get("/html/ssmp/accoutcfg/accountadmin.asp")
    fw = ROUTER.get("/html/ssmp/fireware/firmware.asp")
    return {
        "lan_ip": lan[2], "lan_mask": lan[3],
        "dhcp_enabled": (main[1] if len(main) > 1 else "") == "1",
        "dhcp_range": [main[2], main[3]] if len(main) > 3 else [],
        "dhcp_lease": as_int(main[4]) if len(main) > 4 else None,
        "dns": [x for x in dns.split(",") if x], "reservations": reserved,
        "upnp": js_var(upnp, "enblMainUpnp") == "1",
        "port_forwards": forwards,
        "admin_default_password": js_var(acct, "IsDefaultPwd") == "1",
        "auto_upgrade": js_var(fw, "AutoUpdateEnable") == "1",
    }


# ---------------------------------------------------------------- homelab (Pi Health)

HOMELAB_RANGES = {"5m", "15m", "1h", "6h", "24h"}


def homelab(path):
    """Read-only pass-through to the Pi Health API."""
    url = CFG["homelab_url"].rstrip("/") + path
    try:
        with urllib.request.urlopen(url, timeout=6) as r:
            return json.loads(r.read())
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise RouterError(f"Homelab monitor unreachable ({e})")


# ---------------------------------------------------------------- top apps (AdGuard DNS)

# The router counts traffic per band and port, not per app, so the apps people use are read
# from the ad-blocking DNS on this Pi: every app looks up its own servers. This ranks apps by
# lookups from home devices in the last hour; it is a sign of use, not megabytes.
APPS = {
    "YouTube": ("youtube.com", "googlevideo.com", "ytimg.com", "youtu.be", "youtube-nocookie.com", "youtubei.googleapis.com"),
    "Netflix": ("netflix.com", "netflix.net", "nflxvideo.net", "nflximg.net", "nflxso.net", "nflxext.com"),
    "TikTok": ("tiktok.com", "tiktokv.com", "tiktokcdn.com", "tiktokcdn-us.com", "byteoversea.com", "ibytedtos.com", "tiktokv.us", "ttwstatic.com"),
    "Facebook": ("facebook.com", "facebook.net", "fbcdn.net", "fb.com", "fbsbx.com"),
    "Messenger": ("messenger.com",),
    "Instagram": ("instagram.com", "cdninstagram.com"),
    "WhatsApp": ("whatsapp.com", "whatsapp.net"),
    "Spotify": ("spotify.com", "scdn.co", "spotifycdn.com", "spotifycdn.net"),
    "Steam": ("steampowered.com", "steamcommunity.com", "steamserver.net", "steamstatic.com", "steamcontent.com", "valvesoftware.com"),
    "Epic Games": ("epicgames.com", "epicgames.dev", "unrealengine.com"),
    "PlayStation": ("playstation.com", "playstation.net", "sonyentertainmentnetwork.com"),
    "Xbox": ("xboxlive.com", "xbox.com"),
    "Roblox": ("roblox.com", "rbxcdn.com"),
    "Mobile Legends": ("mobilelegends.com", "moonton.com", "mlbb.com"),
    "Discord": ("discord.com", "discord.gg", "discordapp.com", "discordapp.net", "discord.media"),
    "Twitch": ("twitch.tv", "ttvnw.net", "jtvnw.net"),
    "X": ("x.com", "twitter.com", "twimg.com"),
    "Reddit": ("reddit.com", "redd.it", "redditmedia.com", "redditstatic.com"),
    "Telegram": ("telegram.org", "t.me"),
    "Viber": ("viber.com",),
    "Snapchat": ("snapchat.com", "sc-cdn.net", "snapkit.com"),
    "Pinterest": ("pinterest.com", "pinimg.com"),
    "Prime Video": ("primevideo.com", "aiv-cdn.net", "aiv-delivery.net"),
    "Disney+": ("disneyplus.com", "dssott.com", "bamgrid.com"),
    "Amazon": ("amazon.com", "media-amazon.com"),
    "Shopee": ("shopee.ph", "shopee.com", "susercontent.com", "shopeemobile.com"),
    "Lazada": ("lazada.com.ph", "lazada.com", "slatic.net"),
    "GCash": ("gcash.com",),
    "Zoom": ("zoom.us", "zoom.com"),
    "Microsoft 365": ("office.com", "office.net", "office365.com", "microsoftonline.com", "cloud.microsoft", "sharepoint.com", "outlook.com", "live.com", "skype.com", "lync.com", "teams.microsoft.com"),
    "Windows": ("windowsupdate.com", "microsoft.com", "msftconnecttest.com", "bing.com", "msn.com"),
    "Apple and iCloud": ("icloud.com", "icloud-content.com", "apple.com", "mzstatic.com", "cdn-apple.com"),
    "Google": ("google.com", "googleapis.com", "gstatic.com", "googleusercontent.com", "ggpht.com", "gvt1.com", "gvt2.com", "google.com.ph"),
    "ChatGPT": ("openai.com", "chatgpt.com", "oaiusercontent.com"),
    "Claude": ("claude.ai", "anthropic.com"),
    "GitHub": ("github.com", "githubusercontent.com", "githubassets.com"),
    "Grammarly": ("grammarly.com", "grammarly.io"),
}
# Longer suffixes first, so "teams.microsoft.com" wins over "microsoft.com".
APP_SUFFIXES = sorted(((d, a) for a, ds in APPS.items() for d in ds), key=lambda x: -len(x[0]))
# Phones and PCs talk to these all day in the background, so they are listed apart.
SYSTEM_APPS = {"Apple and iCloud", "Google", "Windows"}
QUERYLOG = ["docker", "exec", "adguardhome", "tail", "-c", "4000000", "/opt/adguardhome/work/data/querylog.json"]


def app_for(host):
    host = host.lower().rstrip(".")
    for d, a in APP_SUFFIXES:
        if host == d or host.endswith("." + d):
            return a
    return None


def read_apps(window=3600):
    import subprocess
    from datetime import datetime
    try:
        raw = subprocess.run(QUERYLOG, capture_output=True, timeout=8).stdout
    except (OSError, subprocess.TimeoutExpired) as e:
        raise RouterError(f"AdGuard query log unreadable ({e})")
    since = time.time() - window
    count, who = {}, {}
    for line in raw.splitlines()[1:]:  # the first line may be cut in half
        try:
            e = json.loads(line)
        except ValueError:
            continue
        ip = e.get("IP", "")
        if not ip.startswith("192.168.") or ip == "192.168.18.28":  # home devices only, not the Pi itself
            continue
        a = app_for(e.get("QH", ""))
        if not a:
            continue
        try:
            t = datetime.fromisoformat(e["T"][:26].rstrip("Z") + "+00:00").timestamp()
        except (KeyError, ValueError):
            continue
        if t < since:
            continue
        count[a] = count.get(a, 0) + 1
        who.setdefault(a, {}).setdefault(ip, 0)
        who[a][ip] += 1
    names = {}
    try:
        for d in CACHE.get("devices", 8, read_devices):
            hint = "" if re.match(r"(android-dhcp|MSFT|udhcp)", d["hint"]) else d["hint"]
            names[d["ip"]] = (d["name"] or hint).replace("-", " ") or ("Private device" if d["random_mac"] else d["ip"])
    except Exception:
        pass
    ranked = sorted(count.items(), key=lambda x: -x[1])
    total = sum(n for a, n in ranked if a not in SYSTEM_APPS)

    def row(a, n):
        return {"name": a, "lookups": n, "share": round(n / total, 3) if total else 0,
                "devices": [names.get(ip, ip) for ip, _ in sorted(who[a].items(), key=lambda x: -x[1])[:3]]}
    return {"window": window, "total": total,
            "apps": [row(a, n) for a, n in ranked if a not in SYSTEM_APPS][:8],
            "system": [{"name": a, "lookups": n} for a, n in ranked if a in SYSTEM_APPS]}


# ---------------------------------------------------------------- traffic sampler

class Traffic:
    """Samples WAN byte counters while someone is viewing the panel."""

    def __init__(self):
        self.hist = deque(maxlen=180)  # 15 min at 5 s
        self.prev = None
        self.lock = threading.Lock()

    def sample(self):
        b = read_wan_bytes()
        if not b:
            return
        now = time.time()
        with self.lock:
            if self.prev:
                dt = now - self.prev[0]
                up = (b[0] - self.prev[1]) % (1 << 32)  # counters are 32-bit and wrap
                down = (b[1] - self.prev[2]) % (1 << 32)
                if 0 < dt < 60:
                    self.hist.append({"t": int(now), "down": down * 8 / dt, "up": up * 8 / dt})
            self.prev = (now, b[0], b[1])

    def snapshot(self):
        with self.lock:
            return list(self.hist)


TRAFFIC = Traffic()


def read_band_bytes():
    """Bytes the router sent to / received from each band: {band: (down, up)}.
    Wi-Fi comes from the per-SSID counters, cable from the LAN port counters.
    The router counts per band and port only, not per device."""
    out = {}
    e = ROUTER.get("/html/amp/ethinfo/ethinfo.asp")
    down = up = 0
    for s in parse_objects(e, "LANStats"):
        if len(s) >= 11:
            n = [as_int(x, 0) for x in s[1:]]
            down += n[3] * 2**32 + n[2]   # tx to the device = download for it
            up += n[9] * 2**32 + n[8]
    out["lan"] = (down, up)
    w = ROUTER.get("/html/amp/wlaninfo/wlaninfo.asp")   # large page, so sampled less often
    for s in parse_objects(w, "stPacketInfo"):
        for band, prefix in WLAN.items():
            if s[0] == prefix and len(s) >= 4:
                out[band] = (as_int(s[1], 0), as_int(s[3], 0))
    return out


class Bands:
    """Per-band download/upload rates, sampled every 15 s while someone is viewing."""

    def __init__(self):
        self.prev = None
        self.rates = {}
        self.t = 0
        self.lock = threading.Lock()

    def sample(self):
        b = read_band_bytes()
        now = time.time()
        with self.lock:
            if self.prev and 0 < now - self.prev[0] < 90:
                dt = now - self.prev[0]
                rates = {}
                for k, (d, u) in b.items():
                    if k in self.prev[1]:
                        pd, pu = self.prev[1][k]
                        wrap = 2**64 if k == "lan" else 2**32
                        rates[k] = {"down": (d - pd) % wrap * 8 / dt, "up": (u - pu) % wrap * 8 / dt}
                self.rates, self.t = rates, int(now)
            self.prev = (now, b)

    def snapshot(self):
        with self.lock:
            return {"t": self.t, **self.rates} if self.rates and time.time() - self.t < 60 else None


BANDS = Bands()
LAST_VIEW = [0.0]


def background():
    tick = 0
    while True:
        tick += 1
        try:
            idle = time.time() - LAST_VIEW[0]
            if idle < 60:
                TRAFFIC.sample()
                if tick % 3 == 0:
                    BANDS.sample()
            elif ROUTER.logged_in and time.time() - ROUTER.last_used > CFG["idle_release_seconds"]:
                ROUTER.logout()
                with TRAFFIC.lock:
                    TRAFFIC.prev = None
                with BANDS.lock:
                    BANDS.prev = None
        except Exception as e:  # keep sampling through router hiccups
            ROUTER.last_error = str(e)
        time.sleep(5)


# ---------------------------------------------------------------- writes

def _need_band(body):
    band = body.get("band")
    if band not in WLAN:
        raise ValueError("band must be 2g or 5g")
    return band, WLAN[band]


def change_radio(body):
    band, dom = _need_band(body)
    cur = read_wifi()[band]
    channel = int(body.get("channel", cur["channel"] if not cur["auto_channel"] else 0))
    width = str(body.get("width", cur["width"]))
    power = str(body.get("power", cur["power"]))
    if channel != 0 and channel not in CHANNELS[band]:
        raise ValueError("unsupported channel")
    if width not in WIDTH_CHOICES[band]:
        raise ValueError("unsupported width")
    if power not in POWERS:
        raise ValueError("unsupported power")
    q = f"c1={WLAN_ACTION}&x={dom}.X_HW_AdvanceConf&y={dom}&RequestFile=html/amp/wlanadv/WlanAdvance.asp"
    p = {"c1.ActionType": 0, "y.X_HW_HT20": width, "y.TransmitPower": power,
         "y.Channel": channel, "y.AutoChannelEnable": 1 if channel == 0 else 0}
    ROUTER.set(q, p, f"/html/amp/wlanadv/WlanAdvance.asp?{band.upper()}")
    return verify(lambda w: w[band]["width"] == width and w[band]["power"] == power and
                  (w[band]["auto_channel"] if channel == 0 else w[band]["channel"] == channel))


def change_wps(body):
    band, dom = _need_band(body)
    on = 1 if body.get("enabled") else 0
    ROUTER.set(f"z={dom}.WPS&RequestFile=html/amp/wlanbasic/WlanBasic.asp", {"z.Enable": on},
               f"/html/amp/wlanbasic/WlanBasic.asp?{band.upper()}")
    return verify(lambda w: w[band]["wps"] == bool(on))


def change_wifi_password(body):
    band, dom = _need_band(body)
    pw = str(body.get("password", ""))
    if not (8 <= len(pw) <= 63) or not all(32 <= ord(c) < 127 for c in pw):
        raise ValueError("Wi-Fi password must be 8–63 plain characters")
    inst = "1" if band == "2g" else "5"
    q = (f"y={dom}&k={dom}.PreSharedKey.1&c2={WLAN_ACTION}"
         f"&RequestFile=html/amp/wlanbasic/WlanBasic.asp")
    ROUTER.set(q, {"k.PreSharedKey": pw, "c1.ActionType": 0, "c2.ActionType": 1, "c2.SSIDList": inst},
               f"/html/amp/wlanbasic/WlanBasic.asp?{band.upper()}")
    CACHE.drop()
    return {"ok": True, "note": "The router hides Wi-Fi passwords, so this one can't be read back. "
                                "Reconnect a device with the new password to confirm."}


def change_upnp(body):
    on = 1 if body.get("enabled") else 0
    ROUTER.set("x=InternetGatewayDevice.X_HW_MainUPnP&y=InternetGatewayDevice.X_HW_SlvUPnP"
               "&RequestFile=html/bbsp/upnp/upnp.asp", {"x.Enable": on, "y.Enable": on},
               "/html/bbsp/upnp/upnp.asp")
    CACHE.drop("network")
    ok = cached_network(force=True)["upnp"] == bool(on)
    return {"ok": ok}


IPV4 = re.compile(r"^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$")


def change_dns(body):
    servers = [s.strip() for s in body.get("servers", []) if s and s.strip()]
    if not 1 <= len(servers) <= 2 or not all(IPV4.match(s) for s in servers):
        raise ValueError("give one or two IPv4 DNS servers")
    ROUTER.set(f"z={LANHOST}&RequestFile=html/bbsp/dhcpservercfg/dhcp2.asp",
               {"z.X_HW_DNSList": ",".join(servers)}, "/html/bbsp/dhcpservercfg/dhcp2.asp")
    CACHE.drop("network")
    ok = cached_network(force=True)["dns"] == servers
    return {"ok": ok, "note": "Devices pick up new DNS servers when they renew their address "
                              "(reconnect Wi-Fi to apply right away)."}


def change_admin_password(body):
    old, new = str(body.get("old", "")), str(body.get("new", ""))
    if old != CFG["router_password"]:
        raise ValueError("current router password is wrong")
    if len(new) < 8 or not (re.search(r"[A-Za-z]", new) and re.search(r"\d", new)):
        raise ValueError("use at least 8 characters with letters and numbers")
    acct = ROUTER.get("/html/ssmp/accoutcfg/accountadmin.asp")
    users = parse_objects(acct, "stModifyUserInfo")
    dom = next((u[0] for u in users if u[1] == CFG["router_user"]), None)
    if not dom:
        raise RouterError("could not find the admin account on the router")
    with ROUTER.lock:
        tok = ROUTER.token("/html/ssmp/accoutcfg/accountadmin.asp")
        data = "x.OldPassword=" + urllib.parse.quote(old, safe="") + \
               "&x.Password=" + urllib.parse.quote(new, safe="") + "&x.X_HW_Token=" + tok
        reply = ROUTER._raw(f"/setajax.cgi?x={dom}&RequestFile=html/ssmp/accoutcfg/accountadmin.asp", data)
    try:
        result = json.loads(bytes.fromhex(reply.strip()).decode())
    except ValueError:
        try:
            result = json.loads(reply)
        except ValueError:
            result = {"result": -1}
    if result.get("result") not in (0, "0"):
        raise RouterError(f"router rejected the new password ({result})")
    CFG["router_password"] = new
    save_config(CFG)
    ROUTER.logged_in = False
    return {"ok": True}


def reboot(_body):
    ROUTER.set("x=InternetGatewayDevice.X_HW_DEBUG.SMP.DM.ResetBoard&RequestFile=html/ssmp/reboot/reboot.asp",
               {}, "/html/ssmp/reboot/reboot.asp")
    ROUTER.logged_in = False
    CACHE.drop()
    return {"ok": True, "note": "The router is restarting. Internet and Wi-Fi return in about 2–3 minutes."}


def verify(check, tries=6):
    """Wi-Fi changes take a few seconds to apply; re-read until they show up."""
    for _ in range(tries):
        time.sleep(2)
        CACHE.drop("wifi")
        try:
            if check(read_wifi()):
                return {"ok": True}
        except RouterError:
            pass
    return {"ok": False, "note": "The router accepted the request but the new setting didn't show up yet."}


def cached_network(force=False):
    if force:
        CACHE.drop("network")
    return CACHE.get("network", 60, read_network)


ACTIONS = {
    "/api/wifi/radio": change_radio, "/api/wifi/wps": change_wps,
    "/api/wifi/password": change_wifi_password, "/api/upnp": change_upnp,
    "/api/dns": change_dns, "/api/admin-password": change_admin_password,
    "/api/reboot": reboot,
}


# ---------------------------------------------------------------- http

def load_sessions():
    try:
        with open(SESSIONS_PATH) as f:
            return {k: v for k, v in json.load(f).items() if v > time.time()}
    except (FileNotFoundError, ValueError):
        return {}


def save_sessions():
    try:
        os.makedirs(STATE_DIR, exist_ok=True)
        tmp = SESSIONS_PATH + ".tmp"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f:
            json.dump(SESSIONS, f)
        os.replace(tmp, SESSIONS_PATH)
    except OSError as e:
        print(f"could not save sessions: {e}", flush=True)


SESSIONS = load_sessions()  # token -> expiry, kept across restarts
SESSION_DAYS = 30
FAILS = deque(maxlen=50)


def authed(handler):
    c = handler.headers.get("Cookie", "")
    m = re.search(r"rp_session=([A-Za-z0-9_-]+)", c)
    exp = SESSIONS.get(m.group(1)) if m else None
    return bool(exp and exp > time.time())


class Handler(BaseHTTPRequestHandler):
    server_version = "RouterPanel"

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json", headers=None):
        if not isinstance(body, (bytes, bytearray)):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store" if ctype == "application/json" else "public, max-age=300")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 10000:
            raise ValueError("request too large")
        return json.loads(self.rfile.read(n) or b"{}")

    def _static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        full = os.path.realpath(os.path.join(STATIC, rel))
        if not full.startswith(os.path.realpath(STATIC)) or not os.path.isfile(full):
            full = os.path.join(STATIC, "index.html")
        types = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
                 ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
                 ".webmanifest": "application/manifest+json", ".ico": "image/x-icon"}
        try:
            with open(full, "rb") as f:
                data = f.read()
        except FileNotFoundError:
            return self._send(404, b"not built", "text/plain")
        ctype = types.get(os.path.splitext(full)[1], "application/octet-stream")
        if full.endswith("index.html"):
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)
            return
        self._send(200, data, ctype)

    def do_GET(self):
        path = urlparse(self.path).path
        if not path.startswith("/api/"):
            return self._static(path)
        if path == "/api/me":
            return self._send(200, {"signed_in": authed(self),
                                    "setup_needed": not CFG.get("panel_password_hash")})
        if not authed(self):
            return self._send(401, {"error": "sign in"})
        LAST_VIEW[0] = time.time()
        q = urllib.parse.parse_qs(urlparse(self.path).query)
        fresh = "fresh" in q
        try:
            if path == "/api/overview":
                if fresh:
                    CACHE.drop("system", "fiber", "wan")
                out = {
                    "system": CACHE.get("system", 10, read_system),
                    "fiber": CACHE.get("fiber", 10, read_fiber),
                    "wan": read_wan_cached(),
                    "traffic": TRAFFIC.snapshot(),
                    "bands": BANDS.snapshot(),
                }
            elif path == "/api/devices":
                if fresh:
                    CACHE.drop("devices")
                out = {"devices": CACHE.get("devices", 8, read_devices)}
            elif path == "/api/wifi":
                if fresh:
                    CACHE.drop("wifi")
                out = {"bands": CACHE.get("wifi", 15, read_wifi)}
            elif path == "/api/network":
                out = cached_network(force=fresh)
            elif path == "/api/homelab/state":
                return self._send(200, CACHE.get("homelab", 2, lambda: homelab("/api/state")))
            elif path == "/api/homelab/history":
                rng = (q.get("range") or ["15m"])[0]
                rng = rng if rng in HOMELAB_RANGES else "15m"
                return self._send(200, CACHE.get("hl-" + rng, 5, lambda: homelab(f"/api/history?range={rng}")))
            elif path == "/api/apps":
                out = CACHE.get("apps", 60, read_apps)
            elif path == "/api/traffic":
                out = {"traffic": TRAFFIC.snapshot()}
            else:
                return self._send(404, {"error": "not found"})
        except RouterError as e:
            return self._send(502, {"error": str(e)})
        except Exception as e:
            return self._send(500, {"error": f"{type(e).__name__}: {e}"})
        out["router_error"] = ROUTER.last_error
        self._send(200, out)

    def do_POST(self):
        path = urlparse(self.path).path
        # Same-origin check for state changes (blocks cross-site form posts).
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host"):
            return self._send(403, {"error": "cross-origin request refused"})
        try:
            body = self._body()
        except ValueError as e:
            return self._send(400, {"error": str(e)})
        if path == "/api/login":
            recent = [t for t in FAILS if time.time() - t < 300]
            if len(recent) >= 10:
                return self._send(429, {"error": "Too many attempts. Wait a few minutes."})
            stored = CFG.get("panel_password_hash")
            if not stored or not check_password(str(body.get("password", "")), stored):
                FAILS.append(time.time())
                time.sleep(1)
                return self._send(401, {"error": "Wrong password"})
            tok = secrets.token_urlsafe(32)
            SESSIONS[tok] = time.time() + SESSION_DAYS * 86400
            save_sessions()
            return self._send(200, {"ok": True}, headers={
                "Set-Cookie": f"rp_session={tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age={SESSION_DAYS * 86400}"})
        if path == "/api/logout":
            m = re.search(r"rp_session=([A-Za-z0-9_-]+)", self.headers.get("Cookie", ""))
            if m:
                SESSIONS.pop(m.group(1), None)
                save_sessions()
            return self._send(200, {"ok": True}, headers={"Set-Cookie": "rp_session=; Path=/; Max-Age=0"})
        if not authed(self):
            return self._send(401, {"error": "sign in"})
        fn = ACTIONS.get(path)
        if not fn:
            return self._send(404, {"error": "not found"})
        LAST_VIEW[0] = time.time()
        try:
            res = fn(body)
            CACHE.drop("wifi", "devices")
            print(f"change {path} -> {res.get('ok')}", flush=True)
            return self._send(200, res)
        except ValueError as e:
            return self._send(400, {"error": str(e)})
        except RouterError as e:
            return self._send(502, {"error": str(e)})
        except Exception as e:
            return self._send(500, {"error": f"{type(e).__name__}: {e}"})


def main():
    if "--set-password" in sys.argv:
        pw = getpass.getpass("New panel password: ")
        if len(pw) < 6 or pw != getpass.getpass("Again: "):
            sys.exit("Passwords didn't match or are shorter than 6 characters.")
        cfg = load_config()
        cfg["panel_password_hash"] = hash_password(pw)
        save_config(cfg)
        print("Saved. Restart the service: sudo systemctl restart router-panel")
        return
    if "--check" in sys.argv:  # one-shot read test against the router
        for name, fn in [("system", read_system), ("fiber", read_fiber), ("wan", read_wan),
                         ("wifi", read_wifi), ("devices", read_devices), ("network", read_network)]:
            print(f"== {name}")
            print(json.dumps(fn(), indent=1)[:1500])
        ROUTER.logout()
        return
    threading.Thread(target=background, daemon=True).start()
    srv = ThreadingHTTPServer((CFG["bind"], int(CFG["port"])), Handler)
    print(f"Router Panel on http://{CFG['bind']}:{CFG['port']}", flush=True)
    try:
        srv.serve_forever()
    finally:
        ROUTER.logout()


if __name__ == "__main__":
    main()
