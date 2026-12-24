#!/usr/bin/env python3
"""Run: python3 tools/reveal_content.test.py"""
import json, sys, urllib.request
from http.server import HTTPServer
from threading import Thread
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from reveal_content import (make_handler, safe_content_type, preview_html,
                            parse_envelopes, inscription_from_tx)

def push(b):
    return bytes([len(b)]) + b if len(b) < 0x4c else b'\x4c' + bytes([len(b)]) + b
def envelope(ct, body_chunks):
    s = b'\x00\x63' + push(b'ord') + push(b'\x01') + push(ct) + b'\x00'
    for c in body_chunks: s += push(c)
    return s + b'\x68'
TXID = 'a' * 64
script = envelope(b'text/plain;charset=utf-8', [b'hi\x00', b'\x00', b'kat'])
tx = {'txid': TXID, 'vin': [{'txinwitness': [script.hex(), 'c0' * 33]}]}
insc = inscription_from_tx(tx, 0)
assert insc['content'] == b'hi\x00\x00kat', insc['content']  # 0x00 chunk kept
assert safe_content_type(insc['content_type']) == 'text/plain;charset=utf-8'
assert safe_content_type('text/plain\r\nX-Evil: 1') == 'application/octet-stream'
assert parse_envelopes(b'\x00\x63\x03ord\x4d\xff') == []  # truncated, no crash

srv = HTTPServer(('127.0.0.1', 0), make_handler(lambda t: tx))
Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}'
req = urllib.request.Request(base + f'/content/{TXID}i0',
                             headers={'Origin': 'https://8ie8ieengine.xyz'})
with urllib.request.urlopen(req) as r:
    assert r.headers['Content-Type'] == 'text/plain;charset=utf-8'
    assert r.headers['Access-Control-Allow-Origin'] == 'https://8ie8ieengine.xyz'
    assert r.read() == b'hi\x00\x00kat'
with urllib.request.urlopen(base + f'/r/inscription/{TXID}i0') as r:
    meta = json.load(r)
    assert meta['contentType'] == 'text/plain;charset=utf-8'
    assert meta['contentUrl'] == f'/content/{TXID}i0' and meta['sha256']
req = urllib.request.Request(base + f'/content/{TXID}i0', method='HEAD')
with urllib.request.urlopen(req) as r:
    assert r.status == 200 and r.read() == b''

# Preview page itself renders + carries real Preview/Content links
for ct,body,needle in [
    ('image/png',b'\x89PNG',b'<img src="/content/'+TXID.encode()+b'i0"'),
    ('image/svg+xml',b'<svg/>',b'<iframe sandbox="allow-scripts" src="/content/'),
    ('text/html',b'<b>hi</b>',b'<iframe sandbox="allow-scripts" src="/content/'),
    ('application/json',b'{"logoText":"K.A.T."}',b'K.A.T.')]:
    page=preview_html(TXID+'i0',{'content_type':ct,'content':body})
    assert needle in page, (ct,page)
    assert b'href="/preview/'+TXID.encode()+b'i0"' in page
    assert b'href="/content/'+TXID.encode()+b'i0"' in page
    assert b'name="viewport"' in page
    assert ct=='application/json' or b'100vh' in page

srv.shutdown()
print('reveal_content.test: all passed')
