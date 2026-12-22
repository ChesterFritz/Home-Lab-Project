#!/bin/sh
# Nightly backup of AdGuard Home, Pitaka and key system config.
set -eu
DEST=/var/backups/pi
KEEP_DAYS=14
STAMP=$(date +%F)
mkdir -p "$DEST"
umask 077
# Copy Pitaka's databases through SQLite, so a save in progress can't corrupt the copy.
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
python3 - /var/lib/money-manager "$STAGE/var/lib/money-manager" <<'PY'
import glob, os, shutil, sqlite3, sys
src, out = sys.argv[1:]
os.makedirs(out)
for path in [f"{src}/money.sqlite", f"{src}/users.sqlite", *glob.glob(f"{src}/books/*.sqlite")]:
    dest = os.path.join(out, os.path.relpath(path, src))
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    a, b = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=30), sqlite3.connect(dest)
    a.backup(b)
    if b.execute("pragma quick_check").fetchone()[0] != "ok":
        sys.exit(f"{path}: the copy is damaged")
    a.close(); b.close()
if os.path.isdir(f"{src}/avatars"):
    shutil.copytree(f"{src}/avatars", f"{out}/avatars")
PY
chown -R fritz:fritz "$STAGE/var/lib/money-manager"
tar -czf "$DEST/pi-$STAMP.tar.gz" \
  --exclude='opt/adguardhome/work/data/querylog*' \
  --exclude='opt/adguardhome/work/data/filters' \
  -C / opt/adguardhome \
  etc/sysctl.d/99-tailscale.conf etc/ssh/sshd_config.d \
  $(cd / && ls -d etc/fail2ban/jail.local etc/fail2ban/jail.d 2>/dev/null) \
  -C "$STAGE" var/lib/money-manager
chown -R fritz:fritz "$DEST"; chmod 700 "$DEST"; chmod 600 "$DEST"/*.tar.gz
find "$DEST" -name 'pi-*.tar.gz' -mtime +$KEEP_DAYS -delete
