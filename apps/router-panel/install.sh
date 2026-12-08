#!/bin/sh
# First-time install of Router Panel on the Orange Pi. Run on the Pi from this folder:
#   sudo ./install.sh
# Then set passwords:
#   sudoedit /etc/router-panel.json            (fill in router_password)
#   python3 /opt/router-panel/server.py --set-password
set -eu
APP_USER=${APP_USER:-fritz}
rm -rf /opt/router-panel/static
install -d -o "$APP_USER" -g "$APP_USER" /opt/router-panel /opt/router-panel/static
install -m 644 -o "$APP_USER" -g "$APP_USER" server.py /opt/router-panel/server.py
cp -r static/. /opt/router-panel/static/
chown -R "$APP_USER:$APP_USER" /opt/router-panel
# The config holds the router password: readable only by the app user.
[ -f /etc/router-panel.json ] || install -m 600 -o "$APP_USER" -g "$APP_USER" config.example.json /etc/router-panel.json
install -m 644 router-panel.service /etc/systemd/system/router-panel.service

RULE="$APP_USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart router-panel, /usr/bin/systemctl restart router-panel.service"
echo "$RULE" > /etc/sudoers.d/router-panel.tmp
chmod 440 /etc/sudoers.d/router-panel.tmp
visudo -cf /etc/sudoers.d/router-panel.tmp >/dev/null && mv /etc/sudoers.d/router-panel.tmp /etc/sudoers.d/router-panel

# LAN only; Tailscale is already allowed in full.
/usr/sbin/ufw allow from 192.168.18.0/24 to any port 8095 proto tcp comment "router-panel" >/dev/null

systemctl daemon-reload
systemctl enable router-panel >/dev/null 2>&1
systemctl restart router-panel
sleep 2
systemctl --no-pager --lines=3 status router-panel
