#!/bin/sh
# Reset the KAT regtest node data (Linux): moves the datadir to a
# timestamped backup (nothing is deleted), so the next start begins a
# fresh regtest chain. Refuses while the node is running.
#   ./reset-kat-node.sh          asks you to type RESET
#   ./reset-kat-node.sh --yes    advanced: no prompt
set -eu
DATADIR="${KAT_REGTEST_DATADIR:-$HOME/.kat-regtest}"
# Disaster guard: never move a system/home root, whatever the env says.
case "$DATADIR" in ''|'/'|"$HOME"|/etc|/etc/*|/usr|/usr/*|/var|/home|/root)
  echo "REFUSED: unsafe datadir '$DATADIR' — reset only moves a KAT datadir." >&2; exit 2 ;;
esac
if [ -f "$DATADIR/katd.pid" ]; then
  PID="$(cat "$DATADIR/katd.pid" 2>/dev/null || echo '')"
  if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
    echo "REFUSED: node pid $PID is running. Run the stop script first." >&2; exit 2
  fi
fi
if [ ! -d "$DATADIR" ]; then echo "Nothing to reset: $DATADIR does not exist."; exit 0; fi
if [ "${1:-}" != "--yes" ]; then
  echo "This moves $DATADIR aside to a backup folder (regtest data only, no value)."
  printf 'Type RESET to continue: '
  read -r ANSWER
  if [ "$ANSWER" != "RESET" ]; then echo "Cancelled — nothing moved."; exit 0; fi
fi
BACKUP="$DATADIR.backup-$(date +%Y%m%d-%H%M%S)"
_n=1; while [ -e "$BACKUP" ]; do BACKUP="$DATADIR.backup-$(date +%Y%m%d-%H%M%S)-$_n"; _n=$((_n+1)); done
mv "$DATADIR" "$BACKUP"
echo "Reset done. Old data kept at: $BACKUP"
echo "Run the start script for a fresh regtest node. Delete the backup yourself when sure."
