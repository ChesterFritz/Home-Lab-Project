#!/usr/bin/env bash
# Deploy Highlight Recall (static page) to the Orange Pi.
# Served by an nginx:alpine container on 127.0.0.1:8097; Caddy proxies http://recall.home to it.
set -euo pipefail
PI=${PI:-fritz@192.168.18.28}
DIR=$(cd "$(dirname "$0")" && pwd)
ssh -o BatchMode=yes "$PI" 'mkdir -p ~/highlight-recall'
scp -q "$DIR/index.html" "$PI:highlight-recall/index.html"
[ -f "$DIR/questions.json" ] && scp -q "$DIR/questions.json" "$PI:highlight-recall/questions.json"
ssh -o BatchMode=yes "$PI" '
  if ! docker inspect highlight-recall >/dev/null 2>&1; then
    docker run -d --name highlight-recall --restart unless-stopped \
      -p 127.0.0.1:8097:80 -v "$HOME/highlight-recall:/usr/share/nginx/html:ro" nginx:alpine >/dev/null
  fi
  curl -fsS --retry 10 --retry-delay 1 --retry-all-errors -o /dev/null -w "local: %{http_code}\n" http://127.0.0.1:8097/'
