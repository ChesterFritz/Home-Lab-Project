#!/bin/sh
# Install the Claude bridge as a user service on a computer signed in to Claude Code.
#   ./install.sh <token> [panel-url]
# The token must match claude_bridge_token in /etc/router-panel.json on the Pi.
set -eu
TOKEN=${1:?usage: ./install.sh <token> [panel-url]}
PANEL=${2:-http://192.168.18.28:8095}
cd "$(dirname "$0")"
DEST="$HOME/.local/share/claude-bridge"
mkdir -p "$DEST" "$HOME/.config/systemd/user"
install -m 755 bridge.py "$DEST/bridge.py"
umask 077
printf '{\n  "panel": "%s",\n  "token": "%s"\n}\n' "$PANEL" "$TOKEN" > "$HOME/.config/claude-bridge.json"
cat > "$HOME/.config/systemd/user/claude-bridge.service" <<EOF
[Unit]
Description=Claude bridge for The Home Network panel
After=network-online.target

[Service]
ExecStart=/usr/bin/python3 $DEST/bridge.py
Environment=PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF
systemctl --user daemon-reload
systemctl --user enable --now claude-bridge.service
sleep 2
systemctl --user --no-pager --lines=3 status claude-bridge.service
