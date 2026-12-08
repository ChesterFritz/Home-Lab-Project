<div align="center">

# 🏠 Homelab

**Self-hosted services and my own apps on one small single-board computer.**<br>
Notes on networking, Linux and infrastructure, written as I learn them.

![Armbian](https://img.shields.io/badge/Armbian-Trixie-FA6400?style=flat-square&logo=linux&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)
![Tailscale](https://img.shields.io/badge/Tailscale-242424?style=flat-square&logo=tailscale&logoColor=white)
![AdGuard](https://img.shields.io/badge/AdGuard_Home-68BC71?style=flat-square&logo=adguard&logoColor=white)
![Last commit](https://img.shields.io/github/last-commit/ChesterFritz/Home-Lab-Project?style=flat-square&color=58a6ff)
[![Links](https://img.shields.io/github/actions/workflow/status/ChesterFritz/Home-Lab-Project/links.yml?style=flat-square&label=links)](.github/workflows/links.yml)

[Apps](#-my-apps) · [Stack](#-stack) · [Rebuild](#-rebuild-from-scratch) · [Why](#-why-i-did-it-this-way) · [Build log](#%EF%B8%8F-build-log) · [What broke](#-things-that-broke)

![The Home Network, my router dashboard](assets/screenshots/router-panel-night.png)

</div>

## ✨ At a glance

- **One board:** an Orange Pi PC (Allwinner H3, 1 GB RAM) running Armbian Trixie (Debian) from a SanDisk High Endurance microSD. [Setup →](configs/orange-pi/README.md)
- **Network-wide ad blocking** with AdGuard Home over encrypted DNS, extended to phones through a Tailscale exit node.
- **Locked down:** UFW default-deny, Fail2ban on SSH, nightly backups pulled off the board.
- **Four apps of my own**, each a single dependency-free Python backend with a Svelte front end.

## 🧩 My apps

| App | What it does | Docs |
|---|---|:-:|
| 📶 **The Home Network** | Dashboard for the fiber router: live traffic, security checks with a 15‑minute watch, hourly speed tests, nearby Wi‑Fi | [→](apps/router-panel/README.md) |
| 🩺 **Pi Health** | Live board health, alerts and an app launcher, with four themes (two of them anime) | [→](apps/pi-health/README.md) |
| 💸 **Pitaka** | My own budgeting app on top of the iPhone Money Manager app's data, with per-user books and a secret theme | [→](apps/money-manager/README.md) |
| 📚 **Highlight Recall** | A ServiceNow CSA study page, served at `recall.local` | [→](apps/highlight-recall/README.md) |

| 📶 The Home Network | 🩺 Pi Health |
|:-:|:-:|
| ![The Home Network security tab](assets/screenshots/router-panel-security.png) | ![Pi Health, Kirino theme](assets/screenshots/pi-health-kirino.png) |
| Security score, plain-language fixes, a watch for new devices | The Kirino theme: manga panels, sakura petals, tsundere wording |

<sub>Router screenshots use demo data: real readings, with network and device names changed.</sub>

## 🧰 Stack

| | Service | What it does | Docs |
|:-:|---|---|:-:|
| 🐳 | **Docker** | Container runtime | [→](configs/docker/README.md) |
| 🛡️ | **AdGuard Home** | Network-wide DNS filtering over DoH, about 83% of junk blocked | [→](configs/adguard/README.md) |
| 🔐 | **Tailscale** | VPN exit node, so phones get the filtering away from home | [→](configs/tailscale/README.md) |
| 📊 | **Uptime Kuma** | Is everything up? Services and containers | [→](configs/uptime-kuma/README.md) |
| 🚫 | **Fail2ban** | SSH brute-force protection | [→](configs/fail2ban/README.md) |
| 🧱 | **UFW** | Host firewall, default-deny inbound | [→](configs/ufw/README.md) |
| 🔀 | **Caddy + Avahi** | Friendly addresses: `pitaka.home` / `pitaka.local` | [→](apps/money-manager/README.md#address-httppitakalocal-and-pitakahome) |
| 📝 | **LibreOffice** | Document conversion | [→](configs/libreoffice/README.md) |
| 💾 | **Backups** | Nightly archive, copied off the board daily | [→](configs/backup/README.md) |

**Next up:** a Dell OptiPlex 3070 · drop the router's backup `1.1.1.1` DNS so `.home` names work everywhere · add Pitaka's books to the nightly backup

## 🔁 Rebuild from scratch

Order matters: later steps assume the earlier ones.

<details>
<summary><b>The 11 steps</b></summary>

1. [Orange Pi setup](configs/orange-pi/README.md): flash, first boot, SSH keys
2. [Docker](configs/docker/README.md): free port 53, install the runtime
3. [AdGuard Home](configs/adguard/README.md): restore a backup or start from [`AdGuardHome.example.yaml`](configs/adguard/AdGuardHome.example.yaml)
4. [Tailscale](configs/tailscale/README.md): exit node and tailnet DNS
5. [Uptime Kuma](configs/uptime-kuma/README.md): monitors for everything above
6. [Fail2ban](configs/fail2ban/README.md): SSH jail
7. [UFW](configs/ufw/README.md): firewall last, once every port in use is known
8. [Backups](configs/backup/README.md): nightly archive and off-board copy
9. [Pi Health](apps/pi-health/README.md): port 8090
10. [Pitaka](apps/money-manager/README.md): `install.sh` on the Pi, `deploy.sh` from the dev machine, then Caddy, the DNS rewrites and mDNS
11. [The Home Network](apps/router-panel/README.md): port 8095, after Pi Health and AdGuard because it reads both

</details>

## 🤔 Why I did it this way

<details>
<summary><b>🌐 Encrypted DNS</b></summary>

AdGuard resolves upstream over DoH (Cloudflare, Quad9, Google), so lookups leaving the network aren't visible to the ISP.
</details>

<details>
<summary><b>📦 Containers where they help</b></summary>

AdGuard runs in Docker with its config in `/opt/adguardhome/`, so recovering from a reflashed SD card is trivial. Tailscale stays on the host, because exit-node routing needs the host's network stack.
</details>

<details>
<summary><b>📊 Monitoring sized to 1 GB of RAM</b></summary>

Grafana, Prometheus and Netdata are too heavy here or solve problems I don't have. Uptime Kuma answers the real question, "is it up?", and my own apps cover the rest.
</details>

<details>
<summary><b>🔒 Zero trust on a flat LAN</b></summary>

Fail2ban bans an IP for an hour after 5 failed SSH attempts in 10 minutes. The network being "private" isn't a control.
</details>

## 🛠️ Build log

<details>
<summary><b>15 phases, from a mislabelled board to a router dashboard</b></summary>

| # | Phase | What happened |
|:-:|---|---|
| 1 | **Setup** | Bought an Orange Pi PC listed as an "Orange Pi One", flashed the vendor's Ubuntu 20.04 (end of life, unstable), identified the real board by inspecting it |
| 2 | **First stack** | AdGuard Home and Tailscale installed natively; DNS filtering worked over VPN on mobile |
| 3 | **OS migration** | Reflashed to Armbian Trixie, freed port 53 from `systemd-resolved`, restored AdGuard's config |
| 4 | **Docker** | Moved AdGuard into a container with persistent volumes; config and blocklists intact |
| 5 | **Hardening** | Upstreams switched to DoH; checked exposure to CVE-2026-31431 |
| 6 | **Monitoring** | Uptime Kuma with the Docker socket for container health |
| 7 | **SSH** | Fail2ban jail; fixed a MagicDNS vs system DNS conflict |
| 8 | **Firewall** | UFW default-deny with LAN-only allows; forwarding kept open for the exit node |
| 9 | **Pi Health** | My own live dashboard with alerts and a launcher, then anime themes |
| 10 | **Money Manager** | Reverse-engineered the iPhone app's PC Manager API and re-hosted it on the Pi |
| 11 | **Pitaka** | A new Svelte UI with accounts and per-user books |
| 12 | **Friendly address** | Caddy on :80, DNS rewrites for `pitaka.home`, then mDNS for `pitaka.local` |
| 13 | **The secret** | A hidden anime theme behind 7 logo taps |
| 14 | **The Home Network** | Mapped the Huawei router's pages and built my own dashboard with a 3D router |
| 15 | **Security and speed** | Ported [Bastion](https://github.com/0xCodez/bastion)'s checks with a 15‑minute watch, plus hourly speed tests and a nearby-Wi‑Fi scan |

</details>

## 💥 Things that broke

<details>
<summary><b>10 problems and how I fixed them</b></summary>

| What happened | Fix |
|---|---|
| Board sold as an "Orange Pi One" | Identified it as an Orange Pi PC and flashed the right Armbian image |
| Vendor Ubuntu 20.04 unstable and end of life | Migrated to Armbian Debian Trixie |
| `systemd-resolved` holding port 53 | Disabled it so AdGuard could bind |
| Tailscale MagicDNS overwriting `/etc/resolv.conf` | `chattr +i` to lock the file |
| `pitaka.home` worked on some devices only | The router's backup DNS `1.1.1.1` knows nothing about `.home`; added `pitaka.local` over mDNS |
| Avahi: "Local name collision" | Published with `avahi-publish -a -R` from a systemd service, Avahi limited to the wired port |
| That service failed on D-Bus under `DynamicUser=` | Run it as a real user |
| AdGuard health check failed after an update | The image has no `nslookup`; checked DNS from outside with a raw UDP query |
| Router dashboard locked out ("Forbidden", then "refused sign-in") | The router allows one admin session; the panel signs in again after a 403 and signs out on shutdown |
| Speed tests stuck near 79 Mbps | One Python TLS connection maxes out a core; three in parallel reach the port's ~94 Mbps ceiling |

</details>

## 📈 Activity

<div align="center">

![Contribution graph](assets/activity-graph.svg)

</div>

---

<div align="center">
<sub>Goal: get hands-on with Linux, networking and self-hosting, and write enough down that future-me can rebuild it all.<br>
Docs were structured with LLM help. Every step reflects work actually done on this hardware, including the parts that broke.</sub>
</div>
