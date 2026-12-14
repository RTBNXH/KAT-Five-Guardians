#!/bin/sh
# KAT regtest node status (Linux): running or not, where, which port.
set -eu
DATADIR="${KAT_REGTEST_DATADIR:-$HOME/.kat-regtest}"
echo "KAT node starter status — REGTEST ONLY (mainnet NO-GO)"
echo "  datadir : $DATADIR"
if [ -f "$DATADIR/kat.conf" ]; then echo "  config  : $DATADIR/kat.conf"; else echo "  config  : not created yet (run the start script)"; fi
PID=""
[ -f "$DATADIR/katd.pid" ] && PID="$(cat "$DATADIR/katd.pid" 2>/dev/null || echo '')"
if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
  echo "  node    : RUNNING pid $PID, RPC 127.0.0.1:19443 (this machine only)"
else
  echo "  node    : not running"
fi
