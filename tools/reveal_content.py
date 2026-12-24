#!/usr/bin/env python3
"""KAT inscription reveal/content server module (stdlib only).

Root cause addressed: portal/gateway had no working reveal-content route,
so inscribed image/HTML/SVG showed 'reveal missing'. This module parses the
ord envelope out of a reveal transaction's tapscript witness and serves:
  GET /content/<inscription_id>   raw content, correct Content-Type, nosniff
  GET /preview/<inscription_id>   sandboxed HTML preview (image/html/svg/text/json)
  GET /r/inscription/<id>         JSON metadata (recursive-endpoint shape)
Inscription id = <reveal_txid>i<index>. Data source: node RPC
getrawtransaction (verbose) via KAT_RPC_URL / KAT_RPC_COOKIE env, or a
caller-supplied fetch_tx(txid)->dict for embedding in the gateway.
Testnet only. No keys.
"""
import json, os, re, html, hashlib
from http.server import BaseHTTPRequestHandler

ID_RE = re.compile(r'^([0-9a-f]{64})i(\d+)$')

def parse_script_pushes(script: bytes):
    """Yield (opcode, push_bytes_or_None) for a tapscript."""
    i, n = 0, len(script)
    while i < n:
        op = script[i]; i += 1
        if op == 0x00:
            yield op, b''
        elif 0x01 <= op <= 0x4b:
            yield op, script[i:i+op]; i += op
        elif op in (0x4c, 0x4d, 0x4e):
            nb = {0x4c: 1, 0x4d: 2, 0x4e: 4}[op]
            if i + nb > n:
                yield op, None; return
            ln = int.from_bytes(script[i:i+nb], 'little'); i += nb
            if i + ln > n:
                yield op, None; return
            yield op, script[i:i+ln]; i += ln
        else:
            yield op, None

def parse_envelopes(tapscript: bytes):
    """Extract ord envelopes: OP_FALSE OP_IF 'ord' <tag> <value>... OP_ENDIF.
    Tags: 0 body(chunked) 1 content-type 2 pointer 3 parent 5 metadata
    7 metaprotocol 9 content-encoding 11 delegate."""
    toks = list(parse_script_pushes(tapscript))
    out, i = [], 0
    while i < len(toks) - 2:
        if toks[i][0] == 0x00 and toks[i+1][0] == 0x63 and toks[i+2][1] == b'ord':
            fields, j = {}, i + 3
            if any(op in (0x4c, 0x4d, 0x4e) and d is None
                   for op, d in toks[i:]):
                break  # truncated push: never half-serve an envelope
            while j < len(toks) and toks[j][0] != 0x68:
                op, data = toks[j]
                if data is not None and len(data) == 1:
                    tag = data[0]
                elif op == 0x00:
                    tag = 0
                elif 0x51 <= op <= 0x60:
                    tag = op - 0x50
                else:
                    break
                if tag == 0:
                    j += 1
                    while j < len(toks) and toks[j][0] != 0x68:
                        if toks[j][1] is not None:
                            fields.setdefault(0, []).append(toks[j][1])
                        j += 1
                    break
                if j + 1 >= len(toks):
                    break
                fields.setdefault(tag, []).append(toks[j+1][1] or b"")
                j += 2
            if j < len(toks):
                out.append(fields); i = j + 1; continue
        i += 1
    return out

def inscription_from_tx(tx: dict, index: int):
    """tx = getrawtransaction verbose dict. Returns dict or None."""
    found = []
    for vin in tx.get('vin', []):
        wit = vin.get('txinwitness') or []
        # tapscript is second-to-last witness item (before control block)
        for item in wit[:-1] if len(wit) >= 2 else []:
            try:
                script = bytes.fromhex(item)
            except ValueError:
                continue
            found.extend(parse_envelopes(script))
    if index >= len(found):
        return None
    f = found[index]
    def first(tag):
        v = f.get(tag); return v[0] if v else None
    body = b''.join(f.get(0, []))
    ct = first(1)
    return {
        'content_type': ct.decode('utf-8', 'replace') if ct else 'application/octet-stream',
        'content': body,
        'content_length': len(body),
        'content_encoding': (first(9) or b'').decode('utf-8', 'replace') or None,
        'metaprotocol': (first(7) or b'').decode('utf-8', 'replace') or None,
        'metadata_base64': __import__('base64').b64encode(
            b''.join(f.get(5, []))).decode() if f.get(5) else None,
        'sha256': hashlib.sha256(body).hexdigest(),
        'reveal_txid': tx.get('txid'),
    }

SAFE_TYPES = ('image/', 'text/plain', 'application/json', 'audio/', 'video/')
_CT_RE = re.compile(r"^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+"
                    r"(?:\s*;\s*[a-z0-9!#$&^_.+-]+="
                    r"(?:[a-z0-9!#$&^_.+-]+|\"[a-z0-9!#$&^_.+ -]+\"))*$", re.I)
def safe_content_type(ct):
    # Preserve inscribed type incl. charset; anything else (CRLF
    # header injection etc.) falls back to octet-stream.
    v = (ct or '').strip()
    return v if _CT_RE.match(v) else 'application/octet-stream'
ALLOWED_ORIGINS = {
    'https://8ie8ieengine.xyz', 'http://8ie8ieengine.xyz',
    'https://www.8ie8ieengine.xyz', 'http://www.8ie8ieengine.xyz',
    'https://rtbnxh.github.io'}

def preview_html(insc_id: str, insc: dict) -> bytes:
    ct = insc['content_type'].split(';')[0].strip().lower()
    src = '/content/' + insc_id
    prev = '/preview/' + insc_id
    # Full-viewport render (2026-12-24): 80vh iframe / uncentred img
    # read as blank on phones. Header carries the real Preview and
    # Content links so the page itself shows what it is; the content
    # (image/logo/HTML/text) fills the rest of the screen.
    bar = (f'<div style="display:flex;gap:14px;align-items:center;'
           f'padding:10px 14px;background:#0b0b0b;border-bottom:1px solid #222;'
           f'font:700 14px system-ui">'
           f'<a href="{prev}" aria-current="page" style="color:#fff;'
           f'background:#e10618;padding:7px 16px;border-radius:8px;'
           f'text-decoration:none">Preview</a>'
           f'<a href="{src}" style="color:#fff;border:2px solid #e10618;'
           f'padding:5px 14px;border-radius:8px;'
           f'text-decoration:none">Content / Raw</a>'
           f'<span style="color:#888;font-weight:400;overflow:hidden;'
           f'text-overflow:ellipsis;white-space:nowrap">{insc_id}</span></div>')
    fill = 'width:100%;height:calc(100vh - 45px);border:0;display:block;background:#000'
    if ct.startswith('image/') and ct != 'image/svg+xml':
        inner = (f'<div style="display:grid;place-items:center;'
                 f'height:calc(100vh - 45px);background:#000">'
                 f'<img src="{src}" alt="inscription content" '
                 f'style="max-width:100%;max-height:100%;object-fit:contain"></div>')
    elif ct in ('text/html', 'image/svg+xml'):
        # Sandboxed: scripts allowed for interactive inscriptions, but no
        # same-origin access to portal/wallet.
        inner = f'<iframe sandbox="allow-scripts" src="{src}" style="{fill}"></iframe>'
    elif ct.startswith('audio/'):
        inner = (f'<div style="display:grid;place-items:center;'
                 f'height:calc(100vh - 45px)"><audio controls src="{src}"></audio></div>')
    elif ct.startswith('video/'):
        inner = f'<video controls playsinline src="{src}" style="{fill};object-fit:contain"></video>'
    else:
        text = insc['content'].decode('utf-8', 'replace')
        if ct == 'application/json':
            try: text = json.dumps(json.loads(text), indent=2)
            except Exception: pass
        inner = (f'<pre style="white-space:pre-wrap;word-break:break-word;'
                 f'margin:0;padding:18px;font:14px/1.65 ui-monospace,monospace">'
                 f'{html.escape(text)}</pre>')
    page = (f'<!doctype html><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>Preview {insc_id}</title>'
            f'<body style="margin:0;background:#050505;color:#eee;font-family:system-ui">'
            f'{bar}{inner}</body>')
    return page.encode()

def make_handler(fetch_tx):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _send(self, code, body, ctype, extra=None):
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('X-Content-Type-Options', 'nosniff')
            # frame-ancestors: portal origins may embed the sandboxed
            # preview/content iframe (opaque origin, allow-scripts only
            # on the portal side); frame-src 'self' lets /preview nest
            # its /content iframe. Everything else stays locked down.
            self.send_header('Content-Security-Policy',
                             "default-src 'none'; img-src 'self' data: blob:; "
                             "media-src 'self' data: blob:; "
                             "style-src 'unsafe-inline'; "
                             "script-src 'unsafe-inline'; frame-src 'self'; "
                             "frame-ancestors 'self' https://8ie8ieengine.xyz "
                             "https://www.8ie8ieengine.xyz "
                             "https://rtbnxh.github.io")
            origin = self.headers.get('Origin')
            if origin in ALLOWED_ORIGINS:
                self.send_header('Access-Control-Allow-Origin', origin)
                self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
                self.send_header('Vary', 'Origin')
            for k, v in (extra or {}).items(): self.send_header(k, v)
            self.end_headers()
            if getattr(self, '_head_only', False):
                return
            self.wfile.write(body)
        def do_HEAD(self):
            self._head_only = True
            self.do_GET()
        def do_OPTIONS(self):
            origin = self.headers.get('Origin')
            if origin not in ALLOWED_ORIGINS:
                return self._send(403, b'{"error":"origin not allowed"}',
                                  'application/json')
            self._send(204, b'', 'text/plain')
        def do_GET(self):
            m = re.match(r'^/(content|preview|r/inscription)/([0-9a-f]{64}i\d+)$', self.path)
            if not m:
                return self._send(404, b'{"error":"not found"}', 'application/json')
            kind, insc_id = m.groups()
            txid, idx = ID_RE.match(insc_id).groups()
            try:
                tx = fetch_tx(txid)
            except Exception:
                tx = None
            if not tx:
                return self._send(404, b'{"error":"reveal tx not found"}', 'application/json')
            insc = inscription_from_tx(tx, int(idx))
            if insc is None:
                return self._send(404, b'{"error":"no envelope at index"}', 'application/json')
            if kind == 'content':
                extra = {'X-Kat-Inscription-Id': insc_id,
                         'X-Kat-Content-Sha256': insc['sha256']}
                if insc['content_encoding'] in (
                        'br', 'gzip', 'deflate', 'identity'):
                    extra['Content-Encoding'] = insc['content_encoding']
                return self._send(200, insc['content'],
                                  safe_content_type(insc['content_type']),
                                  extra)
            if kind == 'preview':
                return self._send(200, preview_html(insc_id, insc), 'text/html; charset=utf-8')
            meta = {k: v for k, v in insc.items() if k != 'content'}
            meta.update({
                'id': insc_id, 'txid': txid, 'index': int(idx),
                'contentType': safe_content_type(insc['content_type']),
                'size': insc['content_length'],
                'contentUrl': '/content/' + insc_id,
                'previewUrl': '/preview/' + insc_id,
                'recursiveUrl': '/r/inscription/' + insc_id})
            return self._send(200, json.dumps(meta).encode(), 'application/json')
    return H

def rpc_fetch_tx(txid):
    import urllib.request, base64
    url = os.environ.get('KAT_RPC_URL', 'http://127.0.0.1:19332')
    cookie = os.environ.get('KAT_RPC_COOKIE', '')
    auth = ''
    if cookie and os.path.exists(cookie):
        auth = 'Basic ' + base64.b64encode(open(cookie, 'rb').read().strip()).decode()
    req = urllib.request.Request(url, data=json.dumps(
        {'jsonrpc': '1.0', 'id': 'reveal', 'method': 'getrawtransaction',
         'params': [txid, True]}).encode(),
        headers={'Content-Type': 'application/json', 'Authorization': auth})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r).get('result')

if __name__ == '__main__':
    from http.server import HTTPServer
    port = int(os.environ.get('REVEAL_PORT', '19888'))
    HTTPServer(('127.0.0.1', port), make_handler(rpc_fetch_tx)).serve_forever()
