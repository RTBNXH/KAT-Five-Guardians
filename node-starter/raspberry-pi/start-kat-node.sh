#!/bin/sh
# KAT one-click node starter — Linux (separate from the wallet).
#
# Beginner mode (default): double-click / run this one script. It checks
# your device, writes a safe config, and starts a REGTEST node.
#   ./start-kat-node.sh              check + configure + start
#   ./start-kat-node.sh --check      preflight only, start nothing
#   ./start-kat-node.sh --dry-run    print the plan, write/start nothing
# Advanced mode (manual overrides, allowlisted flags only):
#   ./start-kat-node.sh --advanced -- -printtoconsole -rpcport=19443
#   ./start-kat-node.sh --advanced --foreground
# Beginner mode refuses extra katd flags. Advanced mode still refuses
# mainnet/testnet/signet and every non-loopback bind.
#
# ============================================================
#  REGTEST ONLY — coins are disposable and have NO VALUE.
#  MAINNET IS NO-GO (premine lock + D13 + external audit).
#  No katd binary is included in this package. The proven binary
#  is AuxPoW-era; under the 2026-12-13 RandomX standalone lock it
#  runs labelled regtest/testnet only, never publicly as
#  "the KAT node". If no binary is found this script exits 2
#  BLOCKED — it never fakes a running node.
# ============================================================
set -eu
cd "$(dirname "$0")"
PKG_DIR="$PWD"

DATADIR="${KAT_REGTEST_DATADIR:-$HOME/.kat-regtest}"
RPC_PORT=19443
MODE=beginner
DRY_RUN=0
CHECK_ONLY=0
FOREGROUND=0
EXTRA=""
for arg in "$@"; do
  case "$arg" in
    --advanced|--manual|--mode=advanced) MODE=advanced ;;
    --beginner|--mode=beginner) MODE=beginner ;;
  esac
done
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --check) CHECK_ONLY=1 ;;
    --foreground)
      if [ "$MODE" != advanced ]; then
        echo "REFUSED: --foreground is an advanced option — re-run with --advanced." >&2; exit 3
      fi
      FOREGROUND=1 ;;
    --beginner|--advanced|--manual|--mode=beginner|--mode=advanced|--) ;;
    --help|-h) sed -n '2,32p' "$0"; exit 0 ;;
    -regtest|-daemon|-server|-server=1|-printtoconsole|-listen=0|-listen=1)
      if [ "$MODE" != advanced ]; then
        echo "REFUSED: $arg is a manual override — re-run with --advanced (beginner mode is automated)." >&2; exit 3
      fi
      EXTRA="$EXTRA $arg" ;;
    -debug=*|-rpcport=*|-port=*)
      if [ "$MODE" != advanced ]; then
        echo "REFUSED: $arg is a manual override — re-run with --advanced (beginner mode is automated)." >&2; exit 3
      fi
      case "$arg" in -rpcport=*) RPC_PORT="${arg#-rpcport=}" ;; esac
      EXTRA="$EXTRA $arg" ;;
    -mainnet*|-testnet*|-signet*|-chain=*|-rpcbind=*|-bind=*|-rpcallowip=*|-externalip=*|-datadir=*|-conf=*|-wallet=*|-rpcuser=*|-rpcpassword=*|-rpcauth=*)
      echo "REFUSED: $arg — this starter is regtest + loopback (127.0.0.1) only." >&2; exit 3 ;;
    *) echo "REFUSED: unrecognised flag $arg (allowlist only; see --help)." >&2; exit 3 ;;
  esac
done
case "$RPC_PORT" in *[!0-9]*|'') echo "REFUSED: bad rpc port $RPC_PORT" >&2; exit 3 ;; esac
if [ "$RPC_PORT" -lt 1024 ] || [ "$RPC_PORT" -gt 65535 ]; then
  echo "REFUSED: rpc port must be 1024-65535" >&2; exit 3
fi

banner() {
  echo "============================================================"
  echo " KAT NODE STARTER — REGTEST ONLY (no value, mainnet NO-GO)"
  echo "============================================================"
  echo "  device  : Linux"
  echo "  mode    : $MODE"
  echo "  datadir : $DATADIR"
  echo "  network : regtest, listen=0, RPC/ZMQ on 127.0.0.1 only"
}

# ---- preflight: OS / arch / disk / ports / already-running ----
OS_NAME="$(uname -s 2>/dev/null || echo unknown)"
ARCH="$(uname -m 2>/dev/null || echo unknown)"
# SBC/ARM (Raspberry Pi class): low-memory optimized flags. Detected
# by arch or Pi device-tree model; KAT_SBC=1 forces, =0 disables.
SBC=0; SBC_FLAGS=""
case "$ARCH" in arm64|aarch64) SBC=1 ;; esac
for _m in /proc/device-tree/model /sys/firmware/devicetree/base/model; do
  if [ -r "$_m" ] && grep -qi 'raspberry' "$_m" 2>/dev/null; then SBC=1; fi
done
case "${KAT_SBC:-}" in 1) SBC=1 ;; 0) SBC=0 ;; esac
if [ "$SBC" = 1 ]; then SBC_FLAGS=" -dbcache=100 -par=2 -maxconnections=8 -maxmempool=50"; fi
preflight() {
  echo "Preflight:"
  echo "  os/arch : $OS_NAME / $ARCH"
  case "$ARCH" in
    x86_64|amd64) echo "  binary  : you need a 64-bit Intel/AMD (x86_64) katd build" ;;
    arm64|aarch64) echo "  binary  : you need a 64-bit ARM (arm64/aarch64) katd build" ;;
    armv7l|armv6l) echo "  WARNING : 32-bit ARM — no supported katd build is known; use a 64-bit OS/device" ;;
    *) echo "  WARNING : unrecognised arch $ARCH — binary must match this arch exactly" ;;
  esac

  if [ "$SBC" = 1 ]; then echo "  sbc     : ARM/SBC detected — optimized flags:$SBC_FLAGS"; fi
  # Disk: regtest is small, but logs/chain need headroom. Walk up to
  # the nearest existing ancestor (datadir may not exist yet).
  _anc="$DATADIR"; while [ ! -d "$_anc" ] && [ "$_anc" != "/" ]; do _anc="$(dirname "$_anc")"; done
  FREE_KB="$(df -Pk "$_anc" 2>/dev/null | awk 'NR==2{print $4}')"
  case "$FREE_KB" in ''|*[!0-9]*) echo "  disk    : could not read free space (continuing)" ;;
    *) FREE_MB=$((FREE_KB / 1024))
       echo "  disk    : ${FREE_MB} MB free"
       if [ "$FREE_MB" -lt 500 ]; then
         echo "BLOCKED: under 500 MB free — free space or set KAT_REGTEST_DATADIR to a bigger drive." >&2; exit 2
       elif [ "$FREE_MB" -lt 2048 ]; then
         echo "  WARNING : under 2 GB free — regtest fits, but logs will squeeze you"
       fi ;;
  esac
  # Write access: ancestor must be writable; a real run also does a
  # create+remove probe in write_config. Dry-run/check write nothing.
  if [ -w "$_anc" ]; then echo "  write   : $_anc writable"
  else echo "BLOCKED: $_anc is not writable — pick a datadir you own (KAT_REGTEST_DATADIR)." >&2; exit 2; fi
  # Already running? pidfile first, then RPC port.
  if [ -f "$DATADIR/katd.pid" ]; then
    OLD_PID="$(cat "$DATADIR/katd.pid" 2>/dev/null || echo '')"
    if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
      echo "ALREADY RUNNING: katd pid $OLD_PID (datadir $DATADIR)."
      echo "Use the stop script first if you want to restart it."
      exit 0
    fi
    if [ "$DRY_RUN" = 1 ] || [ "$CHECK_ONLY" = 1 ]; then
      echo "  note    : stale pidfile (left in place: dry-run/check writes nothing)"
    else echo "  note    : stale pidfile removed"; rm -f "$DATADIR/katd.pid"; fi
  fi
  if port_in_use "$RPC_PORT"; then
    echo "BLOCKED: port $RPC_PORT is already in use on 127.0.0.1." >&2
    echo "A node may already be running, or another app owns that port." >&2
    echo "Stop it, or advanced mode: --advanced -- -rpcport=<free port>" >&2
    exit 2
  fi
  echo "  ports   : RPC $RPC_PORT free on 127.0.0.1"
}
port_in_use() {
  if command -v python3 >/dev/null 2>&1; then
    python3 -c 'import socket,sys; s=socket.socket(); s.settimeout(0.3); sys.exit(0 if s.connect_ex(("127.0.0.1",int(sys.argv[1])))==0 else 1)' "$1" 2>/dev/null
  elif command -v nc >/dev/null 2>&1; then
    nc -z -w 1 127.0.0.1 "$1" >/dev/null 2>&1
  else
    return 1
  fi
}

find_binary() {
  BIN="${KAT_DAEMON_BIN:-}"
  if [ -n "$BIN" ] && [ ! -x "$BIN" ]; then
    echo "BLOCKED: KAT_DAEMON_BIN=$BIN is not executable." >&2; exit 2
  fi
  if [ -z "$BIN" ] && [ -x "$PKG_DIR/katd" ]; then BIN="$PKG_DIR/katd"; fi
  if [ -z "$BIN" ] && [ -x "$PKG_DIR/../katd" ]; then BIN="$PKG_DIR/../katd"; fi
  if [ -z "$BIN" ] && command -v katd >/dev/null 2>&1; then BIN="$(command -v katd)"; fi
  if [ -n "$BIN" ] && command -v file >/dev/null 2>&1; then
    echo "  katd    : $BIN"
    echo "  file    : $(file -b "$BIN" 2>/dev/null | cut -c1-110)"
    echo "            (must match $OS_NAME/$ARCH above — wrong-arch binaries will not start)"
  elif [ -n "$BIN" ]; then
    echo "  katd    : $BIN"
  else
    echo "  katd    : NOT FOUND (no binary is included in this package)"
  fi
  # Checksum gate BEFORE execution: KAT_DAEMON_SHA256 or katd.sha256
  # sidecar. Mismatch/malformed HALTS. No published katd hash exists
  # yet, so absence is a loud UNVERIFIED warning, never silent.
  if [ -n "$BIN" ]; then
    EXPECTED="${KAT_DAEMON_SHA256:-}"
    if [ -z "$EXPECTED" ] && [ -f "$BIN.sha256" ]; then
      EXPECTED="$(awk 'NR==1{print $1}' "$BIN.sha256")"
    fi
    if [ -n "$EXPECTED" ]; then
      case "$EXPECTED" in *[!0-9a-fA-F]*)
        echo "BLOCKED: expected katd SHA-256 is malformed — not executing it." >&2; exit 2 ;;
      esac
      if [ "${#EXPECTED}" != 64 ]; then
        echo "BLOCKED: expected katd SHA-256 is malformed — not executing it." >&2; exit 2
      fi
      if command -v sha256sum >/dev/null 2>&1; then GOT="$(sha256sum "$BIN" | awk '{print $1}')"
      elif command -v shasum >/dev/null 2>&1; then GOT="$(shasum -a 256 "$BIN" | awk '{print $1}')"
      else echo "BLOCKED: no sha256 tool to verify katd — not executing it." >&2; exit 2; fi
      EXPECTED_LC="$(printf %s "$EXPECTED" | tr 'A-F' 'a-f')"
      if [ "$GOT" != "$EXPECTED_LC" ]; then
        echo "BLOCKED: katd SHA-256 MISMATCH — not executing it." >&2; exit 2
      fi
      echo "  checksum: SHA-256 verified before execution"
    else
      echo "  WARNING : katd checksum UNVERIFIED (set KAT_DAEMON_SHA256 or ship katd.sha256)"
    fi
  fi
}

write_config() {
  mkdir -p "$DATADIR/regtest" || { echo "BLOCKED: cannot create $DATADIR" >&2; exit 2; }
  if ! ( : > "$DATADIR/.write-probe" ) 2>/dev/null; then
    echo "BLOCKED: $DATADIR is not writable." >&2; exit 2
  fi
  rm -f "$DATADIR/.write-probe"
  chmod 700 "$DATADIR" "$DATADIR/regtest" 2>/dev/null || true
  CONF="$DATADIR/kat.conf"
  if [ -f "$CONF" ]; then
    # Never silently reuse a config that could point elsewhere.
    if grep -q '^regtest=1' "$CONF" && grep -q 'rpcbind=127.0.0.1' "$CONF" \
       && ! grep -Eq '^(mainnet|testnet|signet|listen|upnp|natpmp)=1' "$CONF" \
       && ! grep -Eq '^\[(main|test|signet)\]' "$CONF" \
       && ! grep -E '^(rpcbind|bind|rpcallowip|externalip)=' "$CONF" | grep -qv '=127\.0\.0\.1' \
       && ! grep -E '^zmqpub' "$CONF" | grep -qv 'tcp://127\.0\.0\.1'; then
      echo "Config kept (existing safe regtest config): $CONF"
      return
    fi
    echo "BLOCKED: existing $CONF is not a safe loopback regtest config." >&2
    echo "This starter will not overwrite it. Move it aside, or run the reset script." >&2
    exit 2
  fi
  cat > "$CONF" <<CONF
# KAT regtest — generated by the KAT node starter. Loopback only.
# REGTEST coins have no value. Mainnet is NO-GO.
regtest=1
server=1
daemon=0
listen=0
discover=0
dnsseed=0
upnp=0
natpmp=0
maxconnections=8
maxmempool=50
maxorphantx=20
maxsendbuffer=1000
maxreceivebuffer=2000
mempoolexpiry=24
rpcworkqueue=8
rpcthreads=2
maxuploadtarget=100
[regtest]
rpcbind=127.0.0.1
rpcallowip=127.0.0.1
rpcport=$RPC_PORT
bind=127.0.0.1:19444
port=19444
zmqpubhashblock=tcp://127.0.0.1:28332
zmqpubhashtx=tcp://127.0.0.1:28333
zmqpubsequence=tcp://127.0.0.1:28334
CONF
  chmod 600 "$CONF" 2>/dev/null || true
  echo "Config written: $CONF (cookie auth; no password in the file)"
}

redact() {
  sed -E 's/((rpcauth|rpcpassword|password|passwd|secret|privatekey|private_key|seed|mnemonic|cookie|authorization)[=: ]+)[^ ]+/\1<redacted>/g'
}
banner
preflight
find_binary
if [ "$CHECK_ONLY" = 1 ]; then
  if [ -z "$BIN" ]; then echo "Check result: device OK, katd binary MISSING (BLOCKED to start)."; exit 2; fi
  echo "Check result: ready to start."
  exit 0
fi
if [ "$DRY_RUN" = 1 ]; then
  echo "Plan: write $DATADIR/kat.conf, then launch:"
  echo "  ${BIN:-<katd missing>} -regtest -server=1 -listen=0 -datadir=$DATADIR$SBC_FLAGS$EXTRA"
  echo "Dry run: nothing written, nothing launched."
  exit 0
fi
write_config
if [ -z "$BIN" ]; then
  echo "BLOCKED: no katd binary found — config is ready, node is NOT running."
  echo "Put the katd build for $OS_NAME/$ARCH next to this script (in $PKG_DIR),"
  echo "on PATH, or set KAT_DAEMON_BIN=/path/to/katd, then run this again."
  exit 2
fi
if [ "$FOREGROUND" = 1 ]; then
  echo "Launching katd in foreground (Ctrl-C to stop)…"
  # shellcheck disable=SC2086
  exec "$BIN" -regtest -server=1 -listen=0 "-datadir=$DATADIR" $SBC_FLAGS $EXTRA
fi
LOG="$DATADIR/starter.log"
echo "Launching katd (background, log: $LOG)…"
# shellcheck disable=SC2086
nohup "$BIN" -regtest -server=1 -listen=0 "-datadir=$DATADIR" $SBC_FLAGS $EXTRA >>"$LOG" 2>&1 &
PID=$!
echo "$PID" > "$DATADIR/katd.pid"
i=0
while [ "$i" -lt 15 ]; do
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "FAILED: katd exited during startup. Last log lines:" >&2
    tail -n 20 "$LOG" "$DATADIR/regtest/debug.log" 2>/dev/null | redact >&2 || true
    rm -f "$DATADIR/katd.pid"
    exit 1
  fi
  if port_in_use "$RPC_PORT"; then break; fi
  i=$((i + 1)); sleep 1
done
if port_in_use "$RPC_PORT"; then
  echo "RUNNING: KAT regtest node pid $PID, RPC 127.0.0.1:$RPC_PORT (this machine only)."
else
  echo "STARTED: pid $PID alive, RPC port not answering yet — check the logs script."
fi
echo "Stop it with the stop script in this folder. Coins here have no value."
