#!/bin/sh
# Follow KAT regtest node logs (Linux). Ctrl-C stops watching,
# it does not stop the node.
set -eu
DATADIR="${KAT_REGTEST_DATADIR:-$HOME/.kat-regtest}"
echo "Datadir: $DATADIR"
# Log hygiene: never print secret-shaped values or the home path.
# (No telemetry/analytics anywhere in this starter; logs stay local.)
redact() {
  sed -E 's/((rpcauth|rpcpassword|password|passwd|secret|privatekey|private_key|seed|mnemonic|cookie|authorization)[=: ]+)[^ ]+/\1<redacted>/g'
}
FOUND=0
for f in "$DATADIR/regtest/debug.log" "$DATADIR/starter.log"; do
  if [ -f "$f" ]; then echo "== $f =="; tail -n 30 "$f" | redact; FOUND=1; fi
done
if [ "$FOUND" = 0 ]; then
  echo "No logs yet — the node has not been started from this datadir."
  exit 0
fi
if [ "${1:-}" = "--follow" ] || [ "${1:-}" = "-f" ]; then
  echo "Following (Ctrl-C to stop watching)…"
  tail -f "$DATADIR/regtest/debug.log" "$DATADIR/starter.log" 2>/dev/null | redact || true
fi
