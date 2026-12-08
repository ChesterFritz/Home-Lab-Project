<div align="center">

# 🏠 Homelab

**Self-hosted services on a single-board computer.**<br>
Notes on networking, Linux, and infrastructure as I learn them.

![Armbian](https://img.shields.io/badge/Armbian-Trixie-FA6400?style=for-the-badge&logo=linux&logoColor=white)
![Debian](https://img.shields.io/badge/Debian-A81D33?style=for-the-badge&logo=debian&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Tailscale](https://img.shields.io/badge/Tailscale-242424?style=for-the-badge&logo=tailscale&logoColor=white)
![AdGuard](https://img.shields.io/badge/AdGuard_Home-68BC71?style=for-the-badge&logo=adguard&logoColor=white)

![Last commit](https://img.shields.io/github/last-commit/ChesterFritz/Home-Lab-Project?style=flat-square&color=58a6ff)
![Repo size](https://img.shields.io/github/repo-size/ChesterFritz/Home-Lab-Project?style=flat-square&color=58a6ff)
![License](https://img.shields.io/github/license/ChesterFritz/Home-Lab-Project?style=flat-square&color=58a6ff)
[![Links](https://img.shields.io/github/actions/workflow/status/ChesterFritz/Home-Lab-Project/links.yml?style=flat-square&label=links)](.github/workflows/links.yml)

</div>

---

## 📈 Activity

<div align="center">

![Contribution graph](assets/activity-graph.svg)

</div>

## 🖥️ Hardware

| Component | Spec |
|---|---|
| **Board** | Orange Pi PC (Allwinner H3) |
| **RAM** | 1 GB DDR3 |
| **OS** | Armbian — Debian Trixie Minimal |
| **Storage** | MicroSD (SanDisk High Endurance) |

📄 [Initial setup notes →](configs/orange-pi/README.md)

## 🧰 Stack

| | Service | Purpose | Runtime | Docs |
|:-:|---|---|:-:|:-:|
| 🐳 | **Docker** | Container runtime | host | [→](configs/docker/README.md) |
| 🛡️ | **AdGuard Home** | Network-wide DNS filtering — ~83% block rate | container | [→](configs/adguard/README.md) |
| 🔐 | **Tailscale** | VPN exit node, extends filtering to mobile | host | [→](configs/tailscale/README.md) |
| 📊 | **Uptime Kuma** | Service + container health | container | [→](configs/uptime-kuma/README.md) |
| 🚫 | **Fail2ban** | SSH brute-force protection | host | [→](configs/fail2ban/README.md) |
| 🧱 | **UFW** | Host firewall, default-deny inbound | host | [→](configs/ufw/README.md) |
| 📝 | **LibreOffice** | Document conversion | host | [→](configs/libreoffice/README.md) |
| 🩺 | **Pi Health** | Live dashboard, alerts, app launcher — plus two anime themes | host | [→](apps/pi-health/README.md) |
| 💸 | **Pitaka** (Money Manager) | My own budgeting web app on top of the iPhone app's data — accounts, separate books, a secret anime theme | host | [→](apps/money-manager/README.md) |
| 📶 | **Router Panel** | My own dashboard for the fiber router: live traffic, a 3D router, security checks with a 15‑min watch, hourly speed tests, nearby Wi‑Fi | host | [→](apps/router-panel/README.md) |
| 🔀 | **Caddy** | Reverse proxy on :80 — `pitaka.home` → :8888, `adguard.home` → :3000 | container | [→](apps/money-manager/README.md#address-httppitakalocal-and-pitakahome) |
| 📡 | **Avahi (mDNS)** | Announces `pitaka.local` so Apple devices find it with zero DNS setup | host | [→](apps/money-manager/README.md#address-httppitakalocal-and-pitakahome) |
| 💾 | **Backups** | Nightly archive, pulled off-board daily | host | [→](configs/backup/README.md) |

> ⏳ **Next up** — Dell OptiPlex 3070 · drop the router's secondary `1.1.1.1` DNS so `.home` names work everywhere · add Pitaka's books to the nightly backup

### 🔁 Rebuild from scratch

Order matters — later steps assume earlier ones are in place.

1. [Orange Pi setup](configs/orange-pi/README.md) — flash, first boot, SSH keys
2. [Docker](configs/docker/README.md) — frees port 53, installs the runtime
3. [AdGuard Home](configs/adguard/README.md) — restore from backup or start from [`AdGuardHome.example.yaml`](configs/adguard/AdGuardHome.example.yaml)
4. [Tailscale](configs/tailscale/README.md) — exit node + tailnet DNS
5. [Uptime Kuma](configs/uptime-kuma/README.md) — monitors for everything above
6. [Fail2ban](configs/fail2ban/README.md) — SSH jail
7. [UFW](configs/ufw/README.md) — firewall last, once you know every port in use
8. [Backups](configs/backup/README.md) — nightly archive + off-board copy
9. [Pi Health](apps/pi-health/README.md) — dashboard on port 8090 (needs its UFW rule)
10. [Pitaka](apps/money-manager/README.md) — `install.sh` on the Pi, then `deploy.sh` from the dev machine; Caddy, the AdGuard DNS rewrites and `pitaka-mdns.service` for the friendly address
11. [Router Panel](apps/router-panel/README.md) — `install.sh` on the Pi, set the router password in `/etc/router-panel.json`, then `deploy.sh` (port 8095, LAN-only UFW rule; reads Pi Health and AdGuard, so it goes after both)

### 🩺 Pi Health

My own live dashboard for the board. It shows CPU, temperature, GPU, estimated power, network, alerts, and one-tap links to every app. It has four themes, because why not. [Details →](apps/pi-health/README.md)

| ☀️ Light | 🌙 Dark |
|:-:|:-:|
| ![Pi Health, Light theme](assets/screenshots/pi-health-light.png) | ![Pi Health, Dark theme](assets/screenshots/pi-health-dark.png) |
| **♡ Kirino** — pink manga panels, sakura petals, tsundere wording | **✦ Kuroneko** — gothic black and purple, drifting feathers |
| ![Pi Health, Kirino theme](assets/screenshots/pi-health-kirino.png) | ![Pi Health, Kuroneko theme](assets/screenshots/pi-health-kuroneko.png) |

### 💸 Pitaka

Started as a way to use the iPhone **Money Manager** app's "PC Manager" page without the phone being awake. I reverse-engineered the phone's web API, rebuilt the backend as one dependency-free Python file on the Pi, then wrote a whole new front end for it. [Details →](apps/money-manager/README.md)

- **Glass UI, desktop-first** — frosted panels over a background that follows the time of day; holds up on iPhone and iPad. A flow diagram of where the month's money went, 12-month trend, spending by category, net worth, per-account balance lines.
- **Motion everywhere it means something** — sheets spring open, buttons ripple where you press, charts draw themselves in.
- **Accounts** — open registration on the LAN; every account gets its **own private book** (separate SQLite file). scrypt passwords, hashed session tokens, a lockout after 5 wrong tries, profile photos.
- **A real address** — `http://pitaka.local` via mDNS, plus `pitaka.home` through AdGuard + Caddy.
- **🤫 A secret** — tap the logo 7 times. In light mode it turns into a black-and-white manga page (ink panels, screentone, ドン! sound effects); in dark mode it goes full **chuunibyou**: a turning magic circle, embers, glitching gold titles, pages renamed *Grimoire* and *Chronicle*, and the mascot becomes the Dark Coin Lord. Tap 7 more times to seal it away.

### 📶 Router Panel

The ISP's Huawei fiber router has no API and a dated web UI, so I wrote my own. A stdlib-only Python backend signs in like the browser, reads the data the router's pages embed as JavaScript, and makes changes through the same `set.cgi` calls the stock pages use, reading each one back to confirm it. [Details →](apps/router-panel/README.md)

- **Front page** — live download/upload from the fiber port beside an interactive 3D model of the router with live LEDs, traffic per band, fiber signal, and top apps ranked from AdGuard's DNS log.
- **Security** — checks adapted from [Bastion](https://github.com/0xCodez/bastion): TR‑069, UPnP, WPS, open shells on the router, plain-HTTP admin, firewall, unknown devices, devices skipping AdGuard. A score, plain-language fixes, one-tap buttons where safe, and a watch every 15 minutes that logs new devices and settings that change.
- **Speed tests** — hourly from the Pi against Cloudflare, with history and an hour-of-day profile to see whether evenings really are slower (capped near 94 Mbps by the Pi's 100 Mbps port).
- **Nearby Wi‑Fi** — the router's own neighbour scan, scored per channel, with a quieter-channel suggestion.
- **Device makers** — named from the IEEE's MAC prefix list, so an unnamed `192.168.18.x` becomes "Amazon device".

<div align="center">

![Status dashboard](assets/status-dashboard.png)

</div>

## 🤔 Why I did it this way

<details open>
<summary><b>🌐 DNS</b></summary>

AdGuard resolves upstream over DoH (Cloudflare, Quad9, Google), so queries leaving the network aren't visible to the ISP.
</details>

<details>
<summary><b>📦 Containers where it helps</b></summary>

AdGuard runs in Docker with config persisted to `/opt/adguardhome/`, which makes recovery after an SD card reflash trivial. Tailscale stays on the host; exit-node routing needs direct access to the host network stack.
</details>

<details>
<summary><b>📊 Monitoring, sized to the hardware</b></summary>

Grafana, Prometheus, and Netdata are all either too heavy for 1 GB of RAM or solving problems I don't have. Uptime Kuma answers the actual question: is it up? It watches AdGuard (HTTP + container), Tailscale, the Pi, DNS, and Speedtest Tracker via the Docker socket.
</details>

<details>
<summary><b>🔒 Zero trust on a flat LAN</b></summary>

Fail2ban bans an IP for an hour after 5 failed SSH attempts in 10 minutes. The network being "private" isn't a control.
</details>

## 🛠️ Build log

| # | Phase | What happened |
|:-:|---|---|
| 1 | **Setup** | Bought an Orange Pi PC listed as an "Orange Pi One." Flashed the vendor Ubuntu 20.04 image (EOL, unstable). Identified the real board by inspecting it physically. |
| 2 | **First stack** | AdGuard Home and Tailscale installed natively. Confirmed DNS filtering worked over VPN on mobile. |
| 3 | **OS migration** | Reflashed to Armbian Trixie. Backed up AdGuard config over `scp`, disabled `systemd-resolved` to free port 53, restored config. |
| 4 | **Docker migration** | Installed Docker CE from the official Debian repo, moved AdGuard into a container with persistent volumes. Config, credentials, and blocklists restored intact. |
| 5 | **Hardening** | Switched upstreams to DoH, verified resolution across all devices, assessed CVE-2026-31431 exposure. |
| 6 | **Monitoring** | Deployed Uptime Kuma, mounted the Docker socket for container health checks. |
| 7 | **SSH hardening** | Fail2ban with an SSH jail. Fixed a Tailscale MagicDNS vs system DNS conflict with `chattr +i` on `resolv.conf`. |
| 8 | **Firewall** | UFW with default-deny inbound and LAN-only allows; forward policy set to ACCEPT so the exit node keeps working. |
| 9 | **Pi Health** | Wrote my own live dashboard with alerts and an app launcher, then gave it anime themes. |
| 10 | **Money Manager** | Reverse-engineered the iPhone app's PC Manager API and re-hosted it on the Pi from a copy of the phone's database. |
| 11 | **Pitaka** | New Svelte UI over the same data: several redesigns, ending on desktop-first glass with motion. Added sign-in, registration and per-user books. |
| 12 | **Friendly address** | Moved AdGuard's admin from :80 to :3000, put a Caddy container on :80, added DNS rewrites for `pitaka.home`, then mDNS (`pitaka.local`) when `.home` proved unreliable. |
| 13 | **The secret** | Hidden anime theme behind 7 logo taps: manga in light mode, chuunibyou in dark mode. |
| 14 | **Router Panel** | Mapped the Huawei router's ASP pages and `set.cgi` calls, built a dashboard with Wi‑Fi, DNS and UPnP controls, then redesigned it as an editorial front page with 3D models of the router and the Pi. |
| 15 | **Security watch** | Ported Bastion's home-network checks to the router panel, reading real router settings instead of guessing from a laptop, and added a 15‑minute watch with a log. |
| 16 | **Speed, makers, neighbours** | Hourly Cloudflare speed tests with history, device makers from the IEEE list, and the router's neighbour scan with channel advice. |

## 💥 Things that broke

| What happened | Fix |
|---|---|
| Board was mislabeled as "Orange Pi One" on Lazada | Identified the real model physically, reflashed correct Armbian image |
| `systemd-resolved` holding port 53 | Disabled it so AdGuard could bind |
| Tailscale MagicDNS overwriting `/etc/resolv.conf` | `chattr +i` to lock the file |
| Vendor Ubuntu 20.04 image unstable + EOL | Migrated to Armbian Debian Trixie |
| `pitaka.home` loaded on some devices but not others | The router hands out `1.1.1.1` as secondary DNS, which knows nothing about `.home`. Added `pitaka.local` over mDNS instead |
| Avahi static host entry: "Local name collision" | Published the name with `avahi-publish -a -R` from a systemd service, and limited Avahi to the wired interface |
| That service failed on a D-Bus error under `DynamicUser=` | Run it as a real user (`User=fritz`) |
| Router Panel: "Router unreachable: Forbidden" | The router allows one admin session; a second sign-in dropped the panel's, and the dead session got HTTP 403 instead of the login page. The panel now signs in again on 401/403 |
| Router Panel: "Router refused sign-in" after every restart | `systemctl restart` sends SIGTERM, Python exited without signing out, and the router kept the dead session for a minute or two. Now SIGTERM exits through the sign-out |
| Speed tests stuck near 79 Mbps | One Python TLS connection maxes out a core on the H3. Three parallel connections reach the 100 Mbps port's ~94 ceiling |
| AdGuard switch health check failed and rolled back | The image has no `nslookup`; checked DNS from outside the container with a raw UDP query instead |

## 🎯 Goals

Get hands-on with Linux, networking, and self-hosted infra. Document enough that future-me can rebuild this from scratch.

---

<div align="center">
<sub>📝 Docs in this repo were structured with LLM assistance. Every step reflects work actually done on this hardware, including the parts that broke.</sub>
</div>
