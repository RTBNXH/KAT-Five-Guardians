#!/bin/sh
# Stop the KAT regtest node started by start-kat-node.sh (Linux).
# Only ever stops the pid recorded in the datadir pidfile — never
# killall, never another user's or app's process.
set -eu
DATADIR="${KAT_REGTEST_DATADIR:-$HOME/.kat-regtest}"
PIDFILE="$DATADIR/katd.pid"
if [ ! -f "$PIDFILE" ]; then
  echo "No pidfile at $PIDFILE — node is not running (or was started another way)."
  exit 0
fi
PID="$(cat "$PIDFILE" 2>/dev/null || echo '')"
case "$PID" in ''|*[!0-9]*) echo "Bad pidfile contents; removing it."; rm -f "$PIDFILE"; exit 0 ;; esac
if ! kill -0 "$PID" 2>/dev/null; then
  echo "Node pid $PID is not running; removing stale pidfile."
  rm -f "$PIDFILE"; exit 0
fi
# Pid-reuse guard: only signal a process that looks like katd.
_cmd=""
if [ -r "/proc/$PID/cmdline" ]; then _cmd="$(tr '\0' ' ' < "/proc/$PID/cmdline")"
elif command -v ps >/dev/null 2>&1; then _cmd="$(ps -p "$PID" -o command= 2>/dev/null || echo '')"; fi
case "$_cmd" in *katd*|'') ;;
  *) echo "REFUSED: pid $PID is not katd (pid reuse?) — not signalling it." >&2; exit 2 ;;
esac
echo "Stopping KAT regtest node pid $PID (clean shutdown)…"
kill -TERM "$PID"
i=0
while [ "$i" -lt 20 ] && kill -0 "$PID" 2>/dev/null; do i=$((i + 1)); sleep 1; done
if kill -0 "$PID" 2>/dev/null; then
  echo "Still running after 20s. Not force-killing — check logs, then stop it manually if needed." >&2
  exit 1
fi
rm -f "$PIDFILE"
echo "Stopped."
