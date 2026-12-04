# Router Panel

A modern dashboard for the Huawei OptiXstar **EG8041X6-10** fiber router (192.168.18.1),
replacing its dated web pages. Runs on the Orange Pi at **http://192.168.18.28:8095**.

- **Overview**: live download/upload, fiber signal, internet connection, router load, firmware.
- **Devices**: who's connected, on which band, signal and link speed.
- **Wi‑Fi**: channel, width and power per band; WPS on/off; change the Wi‑Fi password.
- **Network**: DNS handed to devices, UPnP, port forwards (read only), router admin password, restart.

## How it works

The router has no API. Its pages embed data as JavaScript (`new stWlanWifi("…", …)`), and
changes go through `set.cgi?<prefix>=<TR-098 path>` with an `x.X_HW_Token` from the page.
`server.py` signs in like the browser does (base64 password + token from
`/asp/GetRandCount.asp`), parses those objects into JSON, and sends the same `set.cgi`
requests as the stock pages. Every change is read back to confirm it.

The router allows one admin session at a time. The panel signs out of the router after
2 minutes with nobody viewing, so the stock page at 192.168.18.1 still works.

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
Width values: 0 up to 40, 1 = 20, 2 = 40, 3 up to 80, 4 up to 160 MHz.
Mapped from firmware V5R023C00S216; an ISP firmware update could change these pages.

## Install (once, on the Pi)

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

Updates afterwards: `./deploy.sh` from this folder on the computer.

Test the router readers without the web server: `ROUTER_PANEL_CONFIG=cfg.json python3 server.py --check`.
