#!/bin/sh
# KAT node setup — beginner one-command launcher (regtest only).
#
# Beginner mode (default, automated): one command, zero decisions.
#   ./kat-node-setup.sh              configure + launch (if katd found)
#   ./kat-node-setup.sh --dry-run    print the plan, write/launch nothing
#   ./kat-node-setup.sh --daemon     background launch
# Advanced mode (manual overrides, allowlisted flags only):
#   ./kat-node-setup.sh --advanced -- -regtest -printtoconsole -rpcport=19443
#   ./kat-node-setup.sh --manual --daemon -debug=net
# Beginner mode refuses extra katd flags; advanced mode still refuses
# mainnet/testnet/signet and every non-loopback bind.
#
# What it does, with zero manual file editing:
#   1. Finds the daemon binary ($KAT_DAEMON_BIN, ./katd, or PATH).
#   2. Generates the loopback-only regtest config + rpcauth credentials
#      (0600, outside the repo, never printed) via the tested init tool
#      when Node is available; otherwise writes an equivalent kat.conf
#      and relies on cookie auth.
#   3. Launches katd with -regtest -server=1, RPC/ZMQ bound to
#      127.0.0.1 only. Mainnet/testnet/signet and any non-loopback bind
#      flag are refused here — this wrapper cannot expose the node.
#
# Honest labels: regtest coins are disposable, no value. Mainnet is
# NO-GO pending premine lock + D13 + external audit. The proven binary
# is AuxPoW-era; under the 2026-12-13 RandomX standalone lock it runs
# labelled testnet/regtest only, never publicly as "the KAT node".
# If no binary is found the config is still written and the script
# exits 2 with BLOCKED — it never fakes a running node.
set -eu
cd "$(dirname "$0")"

DATADIR="${KAT_REGTEST_DATADIR:-$HOME/.kat-regtest}"
DRY_RUN=0
EXTRA=""
MODE=beginner
for arg in "$@"; do
  case "$arg" in
    --advanced|--manual|--mode=advanced) MODE=advanced ;;
    --beginner|--mode=beginner) MODE=beginner ;;
  esac
done
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --beginner|--advanced|--manual|--mode=beginner|--mode=advanced) ;;
    --help|-h)
      sed -n '2,30p' "$0"; exit 0 ;;
    --) ;;
    --daemon) EXTRA="$EXTRA -daemon" ;;
    -regtest|-daemon|-server|-server=1|-printtoconsole|-listen=0|-listen=1)
      if [ "$MODE" != advanced ] && [ "$arg" != -daemon ]; then
        echo "REFUSED: $arg is a manual override — re-run with --advanced (beginner mode is automated)." >&2
        exit 3
      fi
      EXTRA="$EXTRA $arg" ;;
    -debug=*|-rpcport=*|-port=*)
      if [ "$MODE" != advanced ]; then
        echo "REFUSED: $arg is a manual override — re-run with --advanced (beginner mode is automated)." >&2
        exit 3
      fi
      EXTRA="$EXTRA $arg" ;;
    -mainnet*|-testnet*|-signet*|-chain=*|-rpcbind=*|-bind=*|-rpcallowip=*|-externalip=*|-datadir=*)
      echo "REFUSED: $arg — this wrapper is regtest + loopback (127.0.0.1) only." >&2
      exit 3 ;;
    *)
      echo "REFUSED: unrecognised flag $arg (allowlist only; see --help)." >&2
      exit 3 ;;
  esac
done

# SBC/ARM detection (Pi class): optimized low-memory flags.
ARCH="$(uname -m 2>/dev/null || echo unknown)"; SBC=0
case "$ARCH" in arm64|aarch64) SBC=1 ;; esac
for _m in /proc/device-tree/model /sys/firmware/devicetree/base/model; do
  if [ -r "$_m" ] && grep -qi 'raspberry' "$_m" 2>/dev/null; then SBC=1; fi
done
case "${KAT_SBC:-}" in 1) SBC=1 ;; 0) SBC=0 ;; esac
if [ "$SBC" = 1 ]; then EXTRA="$EXTRA -dbcache=100 -par=2 -maxconnections=8 -maxmempool=50"; fi
BIN="${KAT_DAEMON_BIN:-}"
if [ -z "$BIN" ] && [ -x ./katd ]; then BIN="$PWD/katd"; fi
if [ -z "$BIN" ] && command -v katd >/dev/null 2>&1; then BIN="$(command -v katd)"; fi

echo "KAT regtest node setup"
if [ "$MODE" = advanced ]; then
  echo "  mode    : advanced (manual overrides, allowlisted, loopback enforced)"
else
  echo "  mode    : beginner (automated regtest startup, zero manual editing)"
fi
echo "  datadir : $DATADIR (config + credentials, 0600, outside repo)"
echo "  network : regtest only, RPC/ZMQ on 127.0.0.1 only"
echo "  binary  : ${BIN:-NOT FOUND}"
echo "  flags   : -regtest -server=1$EXTRA"
echo "  arch    : $ARCH$( [ "$SBC" = 1 ] && echo ' (ARM/SBC optimized flags on)' )"
# Preflight: disk (nearest existing ancestor) + write access.
_anc="$DATADIR"; while [ ! -d "$_anc" ] && [ "$_anc" != "/" ]; do _anc="$(dirname "$_anc")"; done
FREE_KB="$(df -Pk "$_anc" 2>/dev/null | awk 'NR==2{print $4}')"
case "$FREE_KB" in ''|*[!0-9]*) echo "  disk    : could not read free space (continuing)" ;;
  *) FREE_MB=$((FREE_KB / 1024)); echo "  disk    : ${FREE_MB} MB free"
     if [ "$FREE_MB" -lt 500 ]; then
       echo "BLOCKED: under 500 MB free." >&2; exit 2; fi ;;
esac
if [ ! -w "$_anc" ]; then
  echo "BLOCKED: $_anc is not writable — pick a datadir you own." >&2; exit 2
fi
echo "  write   : $_anc writable"
# Checksum gate before execution (env or sidecar; mismatch halts).
if [ -n "$BIN" ] && [ -x "$BIN" ]; then
  EXPECTED="${KAT_DAEMON_SHA256:-}"
  if [ -z "$EXPECTED" ] && [ -f "$BIN.sha256" ]; then
    EXPECTED="$(awk 'NR==1{print $1}' "$BIN.sha256")"; fi
  if [ -n "$EXPECTED" ]; then
    case "$EXPECTED" in *[!0-9a-fA-F]*) echo "BLOCKED: malformed katd SHA-256." >&2; exit 2 ;; esac
    [ "${#EXPECTED}" = 64 ] || { echo "BLOCKED: malformed katd SHA-256." >&2; exit 2; }
    if command -v sha256sum >/dev/null 2>&1; then GOT="$(sha256sum "$BIN" | awk '{print $1}')"
    elif command -v shasum >/dev/null 2>&1; then GOT="$(shasum -a 256 "$BIN" | awk '{print $1}')"
    else echo "BLOCKED: no sha256 tool to verify katd." >&2; exit 2; fi
    [ "$GOT" = "$(printf %s "$EXPECTED" | tr 'A-F' 'a-f')" ] || {
      echo "BLOCKED: katd SHA-256 MISMATCH — not executing it." >&2; exit 2; }
    echo "  checksum: SHA-256 verified before execution"
  else
    echo "  WARNING : katd checksum UNVERIFIED (set KAT_DAEMON_SHA256 or ship katd.sha256)"
  fi
fi
if [ "$DRY_RUN" = 1 ]; then
  if [ -z "$BIN" ]; then
    echo "  status  : BLOCKED — no katd binary; a real run would write config and stop."
  else
    echo "  status  : ready — a real run would configure and launch."
  fi
  echo "Dry run: nothing written, nothing launched."
  exit 0
fi

# Configure + (when a binary exists) launch through the tested init
# tool, which enforces provisioning validation before any write/spawn.
if command -v node >/dev/null 2>&1; then
  KAT_REGTEST_DATADIR="$DATADIR" KAT_DAEMON_BIN="$BIN" \
  KAT_DAEMON_EXTRA_FLAGS="$EXTRA" KAT_SETUP_MODE=1 \
    exec node tools/daemon-regtest-init.mjs
fi

# No Node fallback: write the same loopback config by hand (cookie
# auth; rpcauth generation needs the Node init tool) and launch.
echo "Node not found — writing kat.conf directly (cookie auth)."
mkdir -p "$DATADIR/regtest" || { echo "BLOCKED: cannot create $DATADIR" >&2; exit 2; }
( : > "$DATADIR/.write-probe" ) 2>/dev/null || { echo "BLOCKED: $DATADIR not writable" >&2; exit 2; }
rm -f "$DATADIR/.write-probe"
chmod 700 "$DATADIR" "$DATADIR/regtest" 2>/dev/null || true
if [ -f "$DATADIR/kat.conf" ] && { ! grep -q '^regtest=1' "$DATADIR/kat.conf" \
   || grep -Eq '^(mainnet|testnet|signet|listen|upnp|natpmp)=1' "$DATADIR/kat.conf" \
   || grep -E '^(rpcbind|bind|rpcallowip|externalip)=' "$DATADIR/kat.conf" | grep -qv '=127\.0\.0\.1'; }; then
  echo "BLOCKED: existing $DATADIR/kat.conf is not a safe loopback regtest config; not overwriting it." >&2
  exit 2
fi
if [ ! -f "$DATADIR/kat.conf" ]; then
  cat > "$DATADIR/kat.conf" <<'CONF'
# KAT regtest — generated by kat-node-setup.sh. Loopback only.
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
rpcport=19443
rpcallowip=127.0.0.1
bind=127.0.0.1:19444
port=19444
zmqpubhashblock=tcp://127.0.0.1:28332
zmqpubhashtx=tcp://127.0.0.1:28333
zmqpubsequence=tcp://127.0.0.1:28334
CONF
  chmod 600 "$DATADIR/kat.conf" 2>/dev/null || true
fi
echo "Config written: $DATADIR/kat.conf"
if [ -z "$BIN" ]; then
  echo "BLOCKED: no katd binary found. Put katd next to this script,"
  echo "on PATH, or set KAT_DAEMON_BIN=/path/to/katd, then re-run."
  exit 2
fi
echo "Launching katd -regtest (loopback only)…"
# shellcheck disable=SC2086
exec "$BIN" -regtest -server=1 "-datadir=$DATADIR" $EXTRA
