# 📶 Router Panel

A dashboard of my own for the Huawei OptiXstar **EG8041X6-10** fiber router, replacing its
dated web pages. It runs on the Orange Pi at **http://192.168.18.28:8095** and watches the network
while nobody is looking.

![Python](https://img.shields.io/badge/Python-stdlib_only-3776AB?style=flat-square&logo=python&logoColor=white)
![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-3D_router-000000?style=flat-square&logo=threedotjs&logoColor=white)

## What it does

| Page | What's on it |
|---|---|
| **Overview** | Live download/upload from the fiber port, a 3D model of the router with live LEDs, traffic per band (5 GHz, 2.4 GHz, cable), fiber signal, top apps from AdGuard's DNS log, Pi health, and **internet speed** history |
| **Devices** | Who's connected, on which band, signal and link speed, and the **maker** of each device |
| **Wi‑Fi** | Channel, width and power per band; WPS; Wi‑Fi password; **nearby networks** and a quieter-channel suggestion |
| **Security** | A score, plain-language checks for open doors into the network, one-tap fixes where the panel can make the change, and a **watch** that logs new devices and settings that change |
| **Homelab** | The Orange Pi in 3D with live temperature and LEDs, from [Pi Health](../pi-health/README.md) |
| **Settings** | DNS handed to devices, UPnP, port forwards (read only), router admin password, restart |

Nothing on the router changes unless you press a button, and every change is read back from
the router to confirm it took.

## 🔒 Security checks

The checks are adapted from [Bastion](https://github.com/0xCodez/bastion) (MIT), a desktop app
that looks for open doors into a home network. Bastion runs on one laptop and has to guess from
what the router answers. This panel is signed in to the router, so it reads the real settings,
and it lives on the always-on Pi, so it can keep watching.

| Check | How it's read |
|---|---|
| TR-069 (ISP remote management) | `stCWMP` on `tr069.asp`, plus a probe of port 7547. Shown as a note, not a fault: the ISP uses it to provision the line |
| UPnP, and the ports apps opened | `upnp.asp` (`enblMainUpnp`, `stUpnpPortMapping`) |
| Port forwards | `portmappingnew.asp`; a note behind CGNAT, a warning with a public address |
| Telnet / SSH / FTP on the router | TCP probes of ports 23, 22 and 21 from the Pi |
| Admin page over plain HTTP | TCP probes of ports 80 and 443 |
| Factory admin password | `IsDefaultPwd` on `accountadmin.asp` |
| WPS, Wi‑Fi encryption, `_nomap` names | the Wi‑Fi readers |
| Firewall and attack filters | `firewalllevel.asp`, `stDos` on `Dos.asp` |
| Devices you haven't checked | the router's device list against the devices you marked as yours |
| Devices skipping AdGuard | online devices with no lookups in AdGuard's query log for an hour |

The score starts at 100 and loses points per finding, weighted by severity, as Bastion does.

**The watch** re-runs the checks every `watch_minutes` (15). It signs in to the router for a few
seconds per run, then signs out straight away if nobody has the panel open. Its first run marks
every current device as yours. After that it logs:

- a device it hasn't seen before,
- a check that gets worse (for example UPnP or WPS switched back on),
- a check that gets fixed.

Set `ntfy_url` to get these on your phone through [ntfy](https://ntfy.sh).

## 🚀 Internet speed

The Pi tests the internet every `speedtest_minutes` (60) against speed.cloudflare.com, the same
public endpoints Bastion and Cloudflare's own speed test use:

1. 11 small requests for **ping** (median) and **jitter**, with Cloudflare's own server time subtracted,
2. 6 seconds of **download**, then 6 seconds of **upload**, over 3 parallel connections (one Python
   TLS connection can't fill the port on the Pi's CPU).

Overview shows the latest result against the 7-day average, a 24h / 7d / 30d line, and
**download by hour of day**, which shows whether evenings really are slower.

> [!NOTE]
> The Orange Pi PC's network port is **100 Mbps**, so download and upload top out near 94 Mbps
> even on a faster plan. Ping and jitter aren't affected, and a dip below that line is real.
> One test moves about 130 MB, so about 3 GB a day at the default schedule.

## 🏷️ Device makers

The first half of a MAC address names its maker. The panel downloads the IEEE's public list
([oui.csv](https://standards-oui.ieee.org/oui/oui.csv), about 4 MB) once, refreshes it every 90 days,
and shows "Made by Apple", or "Espressif device" for an unnamed gadget. Phones on a private
(random) address have no maker, by design, so they're labelled as private.

## 📡 Nearby networks

The **router** does the scan, not the device viewing the page: the panel calls the router's own
"query neighbours" read (`POST /html/amp/wlaninfo/getneighbourAPinfo.asp`), which changes
nothing. The signal strengths are therefore what the router hears where it stands.

Each channel is scored by the networks on it, weighted by signal. On 2.4 GHz, networks up to
four channels away count too, because those channels overlap. A quieter channel is suggested only
when it's clearly better (1, 6 or 11 on 2.4 GHz; 36–48 on 5 GHz unless the band is 80 MHz wide),
and switching goes through the same confirm-and-apply as the channel picker. Results are cached for
5 minutes; **Scan again** asks the router afresh.

## ⚙️ How it talks to the router

The router has no API. Its pages embed their data as JavaScript (`new stWlanWifi("…", …)`), and
changes go through `set.cgi?<prefix>=<TR-098 path>` with an `x.X_HW_Token` taken from the page.
`server.py` signs in like the browser does (base64 password plus a token from
`/asp/GetRandCount.asp`), parses those objects into JSON, and sends the same `set.cgi` requests
as the stock pages.

| Change | Request |
|---|---|
| Channel/width/power | `set.cgi?c1=…WLANConfigAction&x=<wlan>.X_HW_AdvanceConf&y=<wlan>` with `y.Channel`, `y.AutoChannelEnable`, `y.X_HW_HT20`, `y.TransmitPower` |
| WPS | `set.cgi?z=<wlan>.WPS` with `z.Enable` |
| Wi‑Fi password | `set.cgi?y=<wlan>&k=<wlan>.PreSharedKey.1&c2=…WLANConfigAction` with `k.PreSharedKey` |
| DNS for devices | `set.cgi?z=…LANHostConfigManagement` with `z.X_HW_DNSList` |
| UPnP | `set.cgi?x=…X_HW_MainUPnP&y=…X_HW_SlvUPnP` with `x.Enable`, `y.Enable` |
| Admin password | `setajax.cgi?x=…X_HW_WebUserInfo.2` with `x.OldPassword`, `x.Password` |
| Restart | `set.cgi?x=…X_HW_DEBUG.SMP.DM.ResetBoard` |

`<wlan>` is `InternetGatewayDevice.LANDevice.1.WLANConfiguration.1` (2.4 GHz) or `.5` (5 GHz).
Width values: 0 = up to 40, 1 = 20, 2 = 40, 3 = up to 80, 4 = up to 160 MHz.
Mapped from firmware V5R023C00S216; an ISP firmware update could change these pages.

### One admin session at a time

The router allows a single admin sign-in. The panel handles that in three ways:

- it signs out after 2 minutes with nobody viewing, so the stock page at 192.168.18.1 still works;
- if the router drops its session (someone signed in elsewhere), the next request gets HTTP 403
  instead of the login page, and the panel signs in again rather than reporting the router as down;
- on `systemctl stop`/`restart` it catches SIGTERM and signs out before exiting. Otherwise the
  router keeps the dead session open for a minute or two and refuses the next sign-in.

## 🌍 What leaves the network

| Destination | When | What |
|---|---|---|
| speed.cloudflare.com | each speed test | test traffic only |
| standards-oui.ieee.org | once, then every 90 days | a download of the public maker list |
| your ntfy topic | only if `ntfy_url` is set | the watch's event titles and details |

Everything else stays on the LAN: the router at 192.168.18.1, Pi Health on the same Pi, and
AdGuard's query log read through `docker exec`.

## 🔧 Configuration

`/etc/router-panel.json` (mode 600, it holds the router password). See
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
| `watch_minutes` | `15` | security watch interval, `0` = off |
| `speedtest_minutes` | `60` | speed test interval, `0` = off |
| `ntfy_url` | empty | e.g. `https://ntfy.sh/<secret-topic>` for push alerts |

State is kept in `/var/lib/router-panel/` (systemd `StateDirectory`):

| File | |
|---|---|
| `sessions.json` | panel sign-ins (30 days) |
| `watch.json` | devices marked as yours, last check results, the watch log |
| `speed.json` | speed test history (a month) |
| `oui.csv` | the IEEE maker list |

## 🛠️ Install and update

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

Updates afterwards: `./deploy.sh` from this folder on the computer. It builds the UI (in the `dev`
distrobox if npm isn't on the host), copies `static/` and `server.py`, and restarts the service.

Test the router readers, including the security checks, without the web server:

```sh
ROUTER_PANEL_CONFIG=cfg.json python3 server.py --check
```

The service runs as `fritz` with `ProtectSystem=strict`, `NoNewPrivileges` and a 50 MB memory cap
(it peaks around 25 MB). UFW allows port 8095 from the LAN only; Tailscale reaches it from outside.

<details>
<summary><b>API</b></summary>

All routes except `/api/me` and `/api/login` need the panel session cookie. POSTs refuse
cross-origin requests.

| GET | |
|---|---|
| `/api/me` | signed in? first-run setup needed? |
| `/api/overview` | system, fiber, WAN, live traffic, per-band rates |
| `/api/devices` | devices with band, signal and maker |
| `/api/wifi` | both bands' settings |
| `/api/network` | DHCP, DNS, UPnP, port forwards, admin password state |
| `/api/apps` | top apps from AdGuard's query log, last hour |
| `/api/security` | checks, score and the watch log (`?fresh` re-runs) |
| `/api/neighbours` | nearby networks and channel advice (`?fresh` re-scans) |
| `/api/speed` | speed test history and status |
| `/api/homelab/state`, `/api/homelab/history` | Pi Health, passed through read-only |

| POST | |
|---|---|
| `/api/login`, `/api/logout` | panel session |
| `/api/wifi/radio`, `/api/wifi/wps`, `/api/wifi/password` | Wi‑Fi changes |
| `/api/upnp`, `/api/dns`, `/api/admin-password`, `/api/reboot` | router changes |
| `/api/security/known` | mark devices as yours |
| `/api/speed/run` | run a speed test now (not within 2 minutes of the last) |

</details>

## 🙏 Credits

- Security checks and the speed test method: [Bastion](https://github.com/0xCodez/bastion), MIT licence.
- Maker names: the [IEEE OUI registry](https://standards-oui.ieee.org/).
- Speed tests: Cloudflare's public speed endpoints.
