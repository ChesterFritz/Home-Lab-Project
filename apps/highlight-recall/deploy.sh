#!/usr/bin/env bash
# Deploy Highlight Recall (static page) to the Orange Pi.
# Served by an nginx:alpine container on 127.0.0.1:8097. Public: Tailscale Funnel https://orangepipc.tailc9e9ef.ts.net.
# Home only: Caddy proxies http://recall.home and http://192.168.18.28:8098 (UFW: 8098 from 192.168.18.0/24 only).
# /sync/ goes to the recall-sync container (sync/sync.py) on the docker network "recall"; data in ~/highlight-recall-sync/data.
set -euo pipefail
PI=${PI:-fritz@192.168.18.28}
DIR=$(cd "$(dirname "$0")" && pwd)
ssh -o BatchMode=yes "$PI" 'mkdir -p ~/highlight-recall'
scp -q "$DIR/index.html" "$PI:highlight-recall/index.html"
[ -f "$DIR/questions.json" ] && scp -q "$DIR/questions.json" "$PI:highlight-recall/questions.json"
# sync service (progress sync between devices, no accounts): kept outside the served folder
ssh -o BatchMode=yes "$PI" 'mkdir -p ~/highlight-recall-sync/data'
scp -q "$DIR/sync/sync.py" "$DIR/sync/nginx.conf" "$PI:highlight-recall-sync/"
ssh -o BatchMode=yes "$PI" '
  set -e
  docker network inspect recall >/dev/null 2>&1 || docker network create recall >/dev/null
  if ! docker inspect recall-sync >/dev/null 2>&1; then
    docker run -d --name recall-sync --restart unless-stopped --network recall --user "$(id -u):$(id -g)" \
      -e SYNC_DATA=/data -v "$HOME/highlight-recall-sync/sync.py:/app/sync.py:ro" -v "$HOME/highlight-recall-sync/data:/data" \
      python:3.13-alpine python3 -u /app/sync.py >/dev/null
  else docker restart recall-sync >/dev/null; fi
  # web container: static app + /sync/ proxy. Recreate once if it predates the sync setup.
  if ! docker inspect highlight-recall --format "{{json .Mounts}}" 2>/dev/null | grep -q default.conf; then
    docker rm -f highlight-recall >/dev/null 2>&1 || true
    docker run -d --name highlight-recall --restart unless-stopped --network recall \
      -p 127.0.0.1:8097:80 -v "$HOME/highlight-recall:/usr/share/nginx/html:ro" \
      -v "$HOME/highlight-recall-sync/nginx.conf:/etc/nginx/conf.d/default.conf:ro" nginx:alpine >/dev/null
  else docker exec highlight-recall nginx -s reload >/dev/null; fi
  curl -fsS --retry 10 --retry-delay 1 --retry-all-errors -o /dev/null -w "local: %{http_code}\n" http://127.0.0.1:8097/
  curl -sS --retry 10 --retry-delay 1 --retry-all-errors -o /dev/null -w "sync: %{http_code} (404 = ok, no data for test code)\n" http://127.0.0.1:8097/sync/healthcheck0000000000000'
