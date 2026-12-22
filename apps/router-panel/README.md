<div align="center">

# 📶 The Home Network

**A front page for my fiber router.**<br>
My own dashboard for the Huawei OptiXstar EG8041X6-10, running on the Orange Pi at port 8095.

![Python](https://img.shields.io/badge/Python-stdlib_only-3776AB?style=flat-square&logo=python&logoColor=white)
![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-painted_world-990000?style=flat-square&logo=webgl&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-3D_router-000000?style=flat-square&logo=threedotjs&logoColor=white)

![The Home Network: the town at night](../../assets/screenshots/router-panel-night.png)

</div>

The router has no API and a dated web UI. This panel signs in the way the router's own pages do,
turns what they show into one painted anime world you fly through (or plain, calm pages, if you prefer), and keeps watch while nobody is looking.
Nothing on the router changes unless you press a button, and every change is read back to confirm it.

| Page | What's on it |
|---|---|
| **Overview** | The town at night, brighter with more traffic: live download and upload, a 3D router with live LEDs, fiber signal, top apps from AdGuard, and hourly speed tests |
| **Devices** | Lights on a radar table, closer when the signal is stronger: who's connected, on which band, signal, link speed and maker |
| **Wi‑Fi** | Two dishes, one per band: channel, width, power, WPS and password per band, plus nearby networks |
| **Security** | A vault door with a bolt per check, red when one is open: a score, plain-language checks with fixes, and a watch for new devices |
| **Ad blocking** | A robot with a shield that goes dark when paused: what AdGuard blocked in the last 24 hours, a pause that ends by itself, and "Why isn't this site working?" with an Allow button |
| **Homelab** | The Orange Pi as a giant robot in its hangar: live health, services, history and visitors, with sound, from [Pi Health](../pi-health/README.md) |
| **Settings** | DNS for devices, UPnP, port forwards, admin password, theme, season, restart |

Every page is a set of places. Press one along the bottom, use the arrow keys, `1` to `9`, the wheel or a
swipe, or `/` to find anything. Sound and motion can be switched off, and reduced motion is respected.

**Two themes.** *Anime* is the painted world. *Normal* is the same pages as cream or dark cards with a menu
down the side. Switch with **Normal theme** at the top of the anime one, **Anime theme** in the menu of the
normal one, or in Settings. Each device remembers its own choice, and only downloads the theme it uses.
The code is in `web/src/hangar` and `web/src/plain`; `web/src/main.js` picks one.

<sub>Screenshots use demo data: real readings, with network and device names changed.</sub>

## 🔒 Security

| | |
|:-:|:-:|
| ![Security tab](../../assets/screenshots/router-panel-security.png) | ![Phone](../../assets/screenshots/router-panel-phone.png) |

The checks are adapted from [Bastion](https://github.com/0xCodez/bastion) (MIT). Bastion runs on a
laptop and has to guess; this panel is signed in to the router, so it reads the real settings, and it
lives on the always-on Pi, so it can keep watching.

It checks TR‑069, UPnP, port forwards, Telnet/SSH/FTP on the router, plain-HTTP admin, the factory
password, WPS, Wi‑Fi encryption, the firewall, devices you haven't checked, devices that skip
AdGuard, whether AdGuard's lookups leave the house encrypted, and whether anything is reachable from
the internet (the router's address against the public one Cloudflare sees, which exposes CGNAT).
**The watch** re-runs them every 15 minutes and logs new devices, any port that opens or closes, and
any check that gets worse or gets fixed, optionally to your phone through [ntfy](https://ntfy.sh).

WPS, UPnP, DNS and radio changes can be **undone** for 30 minutes from the bar at the top of the
page. Passwords can't, because the router won't read them back.

### Ask Claude

Overview has a place called **Ask**. Claude gets a plain-text snapshot of the checks, Wi‑Fi,
nearby channels, devices, top apps and speed tests (no passwords, MAC addresses or serial number)
and answers in the page. It can't change anything.

Claude Code doesn't run on the Pi's 32-bit ARM, so answers come from `claude-bridge/bridge.py` on
any computer signed in to Claude Code with your own plan. The bridge connects **out** to the panel
and long-polls for questions, so nothing connects in to that computer. Each answer runs
`claude -p` with no tools, no MCP servers, no settings or hooks, in an empty folder, with nothing saved.
When the bridge computer is asleep, the box offers **Open in Claude** instead: the question and the
snapshot are pre-filled in claude.ai.

```sh
# on the computer signed in to Claude Code (token = claude_bridge_token on the Pi)
./claude-bridge/install.sh <token>     # installs a systemd user service
```

<details>
<summary>How each check is read</summary>

| Check | Source |
|---|---|
| TR-069 (ISP remote management) | `stCWMP` on `tr069.asp`, plus a probe of port 7547. A note, not a fault: the ISP uses it to provision the line |
| UPnP and the ports apps opened | `upnp.asp` (`enblMainUpnp`, `stUpnpPortMapping`) |
| Port forwards | `portmappingnew.asp`; a note behind CGNAT, a warning with a public address |
| Telnet / SSH / FTP | TCP probes of ports 23, 22 and 21 from the Pi |
| Plain-HTTP admin | TCP probes of ports 80 and 443 |
| Factory password | `IsDefaultPwd` on `accountadmin.asp` |
| WPS, encryption, `_nomap` | the Wi‑Fi readers |
| Firewall and attack filters | `firewalllevel.asp`, `stDos` on `Dos.asp` |
| Unchecked devices | the router's device list against the ones you marked as yours |
| Devices skipping AdGuard | online devices with no lookups in AdGuard's query log for an hour |

The score starts at 100 and loses points per finding by severity, as Bastion's does. Each watch run
signs in for a few seconds, then signs out straight away if nobody has the panel open.

</details>

## 🚀 Speed

![Internet speed](../../assets/screenshots/router-panel-speed.png)

Every hour the Pi tests against Cloudflare's public speed endpoints: ping and jitter from 11 small
requests, then 6 seconds each of download and upload over 3 connections. Speed, on Overview, shows the latest
result against the week's average, a 24h/7d/30d line, and **download by hour of day**, which shows
whether evenings really are slower.

> [!NOTE]
> The Orange Pi PC's port is 100 Mbps, so download and upload top out near 94 Mbps even on a faster
> plan. Ping and jitter aren't affected. One test moves about 130 MB (about 3 GB a day).

## 📡 Nearby networks and device makers

![Nearby networks](../../assets/screenshots/router-panel-nearby.png)

The **router** scans, not the device viewing the page, using its own read-only "query neighbours"
call. Each channel is scored by the networks on it, weighted by signal; on 2.4 GHz, overlapping
channels count too. A quieter channel is suggested only when it's clearly better, and switching uses
the same confirm-and-apply as the channel picker.

Device makers come from the IEEE's public MAC prefix list, downloaded once and refreshed every 90
days. Phones on a private address have no maker, by design.

## 🛠️ Install

```sh
# on the computer: build, then copy this folder to the Pi
cd web && npm ci && npm run build      # or inside `distrobox enter dev`
rsync -a --exclude web/node_modules ../router-panel fritz@192.168.18.28:~/
# on the Pi
cd ~/router-panel && sudo ./install.sh
sudoedit /etc/router-panel.json                       # set router_password
python3 /opt/router-panel/server.py --set-password    # panel sign-in password
sudo systemctl restart router-panel
```

Updates afterwards: `./deploy.sh` from this folder. It builds the UI (in the `dev` distrobox if npm
isn't on the host), copies it and `server.py` to the Pi, and restarts the service. To test the router
readers and checks without the web server: `ROUTER_PANEL_CONFIG=cfg.json python3 server.py --check`.

<details>
<summary>Configuration</summary>

`/etc/router-panel.json`, mode 600 because it holds the router password. See
[`config.example.json`](config.example.json).

| Key | Default | |
|---|---|---|
| `port`, `bind` | `8095`, `0.0.0.0` | where the panel listens |
| `router_url` | `http://192.168.18.1` | |
| `router_user`, `router_password` | `superadmin`, empty | the router's admin account |
| `panel_password_hash` | empty | set with `server.py --set-password` |
| `idle_release_seconds` | `120` | sign out of the router after this long unviewed |
| `homelab_url` | `http://127.0.0.1:8090` | Pi Health's API |
| `adguard_ip` | `192.168.18.28` | the DNS devices should use |
| `watch_minutes` | `15` | security watch, `0` = off |
| `adguard_url` | `http://127.0.0.1:3000` | AdGuard's own API, for the Ad blocking page |
| `adguard_user`, `adguard_password` | empty | AdGuard's sign-in; the page stays off without it |
| `speedtest_minutes` | `60` | speed tests, `0` = off |
| `ntfy_url` | empty | e.g. `https://ntfy.sh/<secret-topic>` for push alerts |
| `claude_bridge_token` | empty | shared secret for `claude-bridge/`; empty = claude.ai hand-off only |

State lives in `/var/lib/router-panel/`: `sessions.json` (panel sign-ins), `watch.json` (your
devices and the watch log), `speed.json` (a month of tests) and `oui.csv` (the maker list).

The service runs as `fritz` with `ProtectSystem=strict`, `NoNewPrivileges` and a 50 MB memory cap
(it peaks around 25 MB). UFW allows port 8095 from the LAN only.

</details>

<details>
<summary>What leaves the network</summary>

| Destination | When | What |
|---|---|---|
| speed.cloudflare.com | each speed test | test traffic only |
| standards-oui.ieee.org | once, then every 90 days | the public maker list |
| your ntfy topic | only if `ntfy_url` is set | the watch's event titles and details |
| 1.1.1.1/cdn-cgi/trace | every 10 minutes while in use | a request that returns your public address |
| Claude, through the bridge computer | only when you ask | the question and the network snapshot |

Everything else stays on the LAN: the router, Pi Health on the same Pi, AdGuard's query log
read through `docker exec`, and AdGuard's API on the Pi for the Ad blocking page.

</details>

<details>
<summary>How it talks to the router</summary>

The router's pages embed their data as JavaScript (`new stWlanWifi("…", …)`), and changes go through
`set.cgi?<prefix>=<TR-098 path>` with an `x.X_HW_Token` taken from the page. `server.py` signs in like
the browser (base64 password plus a token from `/asp/GetRandCount.asp`), parses those objects into
JSON, and sends the same requests as the stock pages.

| Change | Request |
|---|---|
| Channel/width/power | `set.cgi?c1=…WLANConfigAction&x=<wlan>.X_HW_AdvanceConf&y=<wlan>` with `y.Channel`, `y.AutoChannelEnable`, `y.X_HW_HT20`, `y.TransmitPower` |
| WPS | `set.cgi?z=<wlan>.WPS` with `z.Enable` |
| Wi‑Fi password | `set.cgi?y=<wlan>&k=<wlan>.PreSharedKey.1&c2=…WLANConfigAction` with `k.PreSharedKey` |
| DNS for devices | `set.cgi?z=…LANHostConfigManagement` with `z.X_HW_DNSList` |
| UPnP | `set.cgi?x=…X_HW_MainUPnP&y=…X_HW_SlvUPnP` with `x.Enable`, `y.Enable` |
| Admin password | `setajax.cgi?x=…X_HW_WebUserInfo.2` with `x.OldPassword`, `x.Password` |
| Restart | `set.cgi?x=…X_HW_DEBUG.SMP.DM.ResetBoard` |
| Nearby networks (read) | `POST /html/amp/wlaninfo/getneighbourAPinfo.asp` |

`<wlan>` is `InternetGatewayDevice.LANDevice.1.WLANConfiguration.1` (2.4 GHz) or `.5` (5 GHz).
Width values: 0 = up to 40, 1 = 20, 2 = 40, 3 = up to 80, 4 = up to 160 MHz.
Mapped from firmware V5R023C00S216; an ISP firmware update could change these pages.

**One admin session at a time.** The panel signs out after 2 minutes with nobody viewing, so the
stock page still works. If the router drops its session (someone signed in elsewhere), the dead
session gets HTTP 403, and the panel signs in again instead of reporting the router as down. On
`systemctl stop`/`restart` it signs out before exiting, or the router would refuse the next sign-in
for a minute or two.

</details>

<details>
<summary>API</summary>

Everything except `/api/me` and `/api/login` needs the panel session cookie; POSTs refuse
cross-origin requests.

| GET | |
|---|---|
| `/api/me` | signed in? first-run setup needed? |
| `/api/overview` | system, fiber, WAN, live traffic, per-band rates |
| `/api/devices` | devices with band, signal and maker |
| `/api/wifi`, `/api/network` | Wi‑Fi and LAN settings |
| `/api/apps` | top apps from AdGuard's query log |
| `/api/blocking` | blocking on, off or paused, and the last 24 hours |
| `/api/blocking/check?site=` | is a site blocked, and by which list |
| `/api/blocking/recent` | sites just blocked for the device asking |
| `/api/security` | checks, score and watch log (`?fresh` re-runs) |
| `/api/neighbours` | nearby networks and channel advice (`?fresh` re-scans) |
| `/api/speed` | speed test history |
| `/api/homelab/state`, `/api/homelab/history` | Pi Health, read-only |

| POST | |
|---|---|
| `/api/login`, `/api/logout` | panel session |
| `/api/wifi/radio`, `/api/wifi/wps`, `/api/wifi/password` | Wi‑Fi changes |
| `/api/upnp`, `/api/dns`, `/api/admin-password`, `/api/reboot` | router changes |
| `/api/blocking/pause` | `{"minutes": 5, 30 or 60}`, `0` turns blocking back on |
| `/api/blocking/allow` | `{"site", "allow"}`: adds or removes AdGuard's `@@||site^$important` rule |
| `/api/security/known` | mark devices as yours |
| `/api/speed/run` | run a speed test now |

</details>

## 🙏 Credits

[Bastion](https://github.com/0xCodez/bastion) (MIT) for the security checks and the speed test method,
the [IEEE OUI registry](https://standards-oui.ieee.org/) for maker names, and Cloudflare's public
speed endpoints.
