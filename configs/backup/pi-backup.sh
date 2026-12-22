#!/bin/sh
# Nightly backup of AdGuard Home and key system config.
set -eu
DEST=/var/backups/pi
KEEP_DAYS=14
STAMP=$(date +%F)
mkdir -p "$DEST"
tar -czf "$DEST/pi-$STAMP.tar.gz" \
  --exclude='opt/adguardhome/work/data/querylog*' \
  --exclude='opt/adguardhome/work/data/filters' \
  -C / opt/adguardhome \
  etc/sysctl.d/99-tailscale.conf etc/ssh/sshd_config.d \
  $(cd / && ls -d etc/fail2ban/jail.local etc/fail2ban/jail.d 2>/dev/null)
chown -R fritz:fritz "$DEST"; chmod 700 "$DEST"; chmod 600 "$DEST"/*.tar.gz
find "$DEST" -name 'pi-*.tar.gz' -mtime +$KEEP_DAYS -delete
