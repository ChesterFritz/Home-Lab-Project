# Highlight Recall

ServiceNow CSA study app (single static page), also published as a claude.ai artifact.

- URLs on the LAN: http://recall.local (mDNS, recall-mdns.service on the Pi, like pitaka-mdns) and http://recall.home (AdGuard DNS rewrite → 192.168.18.28). Caddy → 127.0.0.1:8097
- Container: `highlight-recall` (nginx:alpine), serves `~/highlight-recall` read-only.
- Update: replace `index.html`, then run `./deploy.sh`.

Study data lives in each browser's localStorage, per site. To move progress from the
claude.ai version: Add questions → Copy backup there, then paste it into Add questions here.
The "Claude" features (highlighting, Explain my weak topics) only work inside claude.ai;
here the built-in highlighter is used instead.
- Public (Tailscale Funnel, no VPN needed): https://orangepipc.tailc9e9ef.ts.net — `sudo tailscale funnel --bg --https=443 http://127.0.0.1:8097`; turn off with `sudo tailscale funnel --https=443 off`.

## Shared question bank
The site loads `questions.json` (if present) for first-time visitors, and adds any new
questions for returning visitors. To update it: Copy backup in the app, save it as
`backup.txt` here, run `./make-questions.py backup.txt`, then `./deploy.sh`.
Both files are gitignored (exam content and personal data stay out of git).
