#!/usr/bin/env python3
"""Highlight Recall sync: stores one progress blob per sync code. No accounts.

GET    /sync/<code>   -> 200 blob (X-Rev header) | 404
PUT    /sync/<code>   -> If-Match: <rev> ("0" to create). 200 {rev} | 412 (X-Rev = current) when someone synced first
DELETE /sync/<code>   -> forget the blob

Files are named by sha256(code), so the data folder never reveals a code.
Dev: ./sync.py --static ../  also serves the app, so one local port runs everything.
"""
import hashlib, json, os, re, sys, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

DATA = os.environ.get('SYNC_DATA', '/data')
PORT = int(os.environ.get('SYNC_PORT', '8098'))
MAX_BODY = 4 * 1024 * 1024
MAX_FILES = 2000
CODE = re.compile(r'^/sync/([a-z0-9]{20,64})$')
LOCK = threading.Lock()
HITS = {}  # ip -> [window_start, count]
STATIC = None


def limited(ip):
    now = time.time()
    w = HITS.get(ip)
    if not w or now - w[0] > 60:
        HITS[ip] = [now, 1]
        if len(HITS) > 5000:
            HITS.clear()
        return False
    w[1] += 1
    return w[1] > 240


def paths(code):
    h = hashlib.sha256(code.encode()).hexdigest()
    return os.path.join(DATA, h + '.bin'), os.path.join(DATA, h + '.rev')


def rev_of(revp):
    try:
        with open(revp) as f:
            return int(f.read().strip() or 0)
    except FileNotFoundError:
        return 0


class H(SimpleHTTPRequestHandler):
    server_version = 'recall-sync'
    sys_version = ''

    def __init__(self, *a, **k):
        super().__init__(*a, directory=STATIC or DATA, **k)

    def log_message(self, fmt, *args):
        pass

    def _ip(self):
        return (self.headers.get('X-Forwarded-For') or self.client_address[0]).split(',')[0].strip()

    def _send(self, code, body=b'', ctype='application/json', rev=None):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        if rev is not None:
            self.send_header('X-Rev', str(rev))
        self.end_headers()
        if body and self.command != 'HEAD':
            self.wfile.write(body)

    def _code(self):
        m = CODE.match(self.path.split('?')[0])
        if not m:
            self._send(404, b'{"error":"bad code"}')
            return None
        if limited(self._ip()):
            self._send(429, b'{"error":"slow down"}')
            return None
        return m.group(1)

    def do_GET(self):
        if not self.path.startswith('/sync/'):
            if STATIC:
                return super().do_GET()
            return self._send(404)
        code = self._code()
        if not code:
            return
        binp, revp = paths(code)
        with LOCK:
            try:
                with open(binp, 'rb') as f:
                    body = f.read()
            except FileNotFoundError:
                return self._send(404, b'{"error":"none"}', rev=0)
            rev = rev_of(revp)
        self._send(200, body, 'application/octet-stream', rev)

    def do_PUT(self):
        code = self._code()
        if not code:
            return
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_BODY:
            return self._send(413, b'{"error":"size"}')
        body = self.rfile.read(n)
        want = self.headers.get('If-Match', '').strip('" ')
        binp, revp = paths(code)
        with LOCK:
            cur = rev_of(revp) if os.path.exists(binp) else 0
            if want != str(cur):
                return self._send(412, b'{"error":"stale"}', rev=cur)
            if cur == 0 and len(os.listdir(DATA)) >= MAX_FILES * 2:
                return self._send(507, b'{"error":"full"}')
            for p, data in ((binp, body), (revp, str(cur + 1).encode())):
                tmp = p + '.tmp'
                with open(tmp, 'wb') as f:
                    f.write(data)
                os.replace(tmp, p)
        self._send(200, json.dumps({'rev': cur + 1}).encode(), rev=cur + 1)

    def do_DELETE(self):
        code = self._code()
        if not code:
            return
        with LOCK:
            for p in paths(code):
                try:
                    os.remove(p)
                except FileNotFoundError:
                    pass
        self._send(200, b'{"ok":true}')


if __name__ == '__main__':
    if '--static' in sys.argv:
        STATIC = os.path.abspath(sys.argv[sys.argv.index('--static') + 1])
    os.makedirs(DATA, exist_ok=True)
    ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()
