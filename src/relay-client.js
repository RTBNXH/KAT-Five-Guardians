// Portal relay WebSocket client — HARDENED SIMULATION MODEL.
//
// Approved architecture: node -> local read-only daemon -> outbound
// authenticated relay -> portal subscribes wss://. The public portal
// holds NO secrets and never talks to node RPC. This module models
// the client state machine only: it creates no socket by itself
// (transport is injected; default is none), stores no token (the
// token lives in a closure only until the auth frame is sent, then
// the reference is dropped), and defaults DISCONNECTED / fail-closed
// because no relay is configured.
//
// Stream rules, in order:
//   disconnected -> connecting -> authenticating -> resyncing -> live
// Events are accepted ONLY in `live`, after (1) auth ack and (2) a
// resync snapshot. Disconnects and snapshots never fire an alert
// (no false alarms); replayed/duplicate sequence numbers are
// dropped; gaps trigger resync instead of guessing. Inbound events
// are exact-key schema-validated, byte-capped, and rate-limited.
// The only outbound frames are `auth` and `resync` — read-only.

export const RELAY_CAPS = Object.freeze({
  maxEventBytes: 512,
  maxSprites: 12,
  maxAlertsPerWindow: 6,
  windowMs: 10000,
  backoffBaseMs: 500,
  backoffMaxMs: 30000,
  backoffFactor: 2,
  maxReconnectAttempts: 8,
  authTimeoutMs: 10000,
  staleMs: 45000,
  maxMalformed: 10,
  maxBuffered: 24,
  tokenMinLength: 16,
  tokenMaxLength: 512,
});

// Placeholder only: `.invalid` never resolves and is deliberately
// absent from the portal CSP (connect-src 'self'), so even a stray
// connect attempt fails closed. Configuring a live relay is an
// operator decision: set the exact wss origin here AND add that
// exact origin to CSP connect-src in the same change.
export const RELAY_CONFIG = Object.freeze({
  configured: false,
  url: null,
  placeholderUrl: 'wss://relay.invalid/kat-alerts',
  auth: 'token-required-before-stream',
  tokenStorage: 'memory-only-never-persisted',
  readOnly: true,
  rpc: false,
  secretsInRepo: false,
  defaultState: 'disconnected',
});

const EPOCH_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;

export function validateRelayUrl(url) {
  if (typeof url !== 'string' || !url) return { ok: false, code: 'RELAY_NOT_CONFIGURED' };
  let u;
  try { u = new URL(url); } catch { return { ok: false, code: 'RELAY_URL_INVALID' }; }
  if (u.protocol !== 'wss:') return { ok: false, code: 'RELAY_URL_NOT_WSS' };
  if (u.username || u.password) return { ok: false, code: 'RELAY_URL_CREDENTIALS' };
  if (u.search || u.hash) return { ok: false, code: 'RELAY_URL_QUERY' };
  if (u.hostname === 'relay.invalid' || u.hostname.endsWith('.invalid'))
    return { ok: false, code: 'RELAY_PLACEHOLDER' };
  if (!u.hostname.includes('.')) return { ok: false, code: 'RELAY_URL_HOST' };
  return { ok: true, origin: u.origin };
}

// Equal-jitter exponential backoff: delay in [capped/2, capped],
// capped = min(max, base * factor^attempt). Never exceeds the cap,
// never zero, so a flapping relay cannot hot-loop the frontend.
export function computeBackoffMs(attempt, random = Math.random) {
  const a = Number.isInteger(attempt) && attempt > 0 ? attempt : 0;
  const capped = Math.min(RELAY_CAPS.backoffMaxMs,
    RELAY_CAPS.backoffBaseMs * RELAY_CAPS.backoffFactor ** a);
  const r = Math.min(1, Math.max(0, Number(random()) || 0));
  return Math.round(capped / 2 + r * (capped / 2));
}

function exactKeys(obj, want) {
  return Object.keys(obj).sort().join(',') === want;
}
function frameBytes(frame) {
  try {
    return typeof frame === 'string' ? frame.length
      : JSON.stringify(frame).length;
  } catch { return Infinity; }
}

// Inbound relay frames. Exact-key schemas only; anything else
// (extra keys, HTML strings, wrong types, oversize) is rejected.
export function validateRelayFrame(frame) {
  let f = frame;
  if (typeof frame === 'string') {
    if (frame.length > RELAY_CAPS.maxEventBytes)
      return { ok: false, code: 'EVENT_TOO_LARGE' };
    try { f = JSON.parse(frame); } catch { return { ok: false, code: 'EVENT_REJECTED' }; }
  }
  if (!f || typeof f !== 'object' || Array.isArray(f))
    return { ok: false, code: 'EVENT_REJECTED' };
  if (frameBytes(f) > RELAY_CAPS.maxEventBytes)
    return { ok: false, code: 'EVENT_TOO_LARGE' };
  if (f.type === 'auth-ok')
    return exactKeys(f, 'epoch,type') && EPOCH_RE.test(f.epoch || '')
      ? { ok: true, kind: 'auth-ok', epoch: f.epoch }
      : { ok: false, code: 'EVENT_SCHEMA' };
  if (f.type === 'auth-rejected')
    return exactKeys(f, 'type')
      ? { ok: true, kind: 'auth-rejected' }
      : { ok: false, code: 'EVENT_SCHEMA' };
  if (f.type === 'snapshot')
    return exactKeys(f, 'epoch,seq,shield,type') && EPOCH_RE.test(f.epoch || '') &&
      Number.isInteger(f.seq) && f.seq >= 0 && f.shield === 'passive'
      ? { ok: true, kind: 'snapshot', epoch: f.epoch, seq: f.seq }
      : { ok: false, code: 'EVENT_SCHEMA' };
  if (f.type === 'malicious-traffic')
    return exactKeys(f, 'count,epoch,seq,type') && EPOCH_RE.test(f.epoch || '') &&
      Number.isInteger(f.seq) && f.seq >= 1 &&
      Number.isInteger(f.count) && f.count >= 1 && f.count <= RELAY_CAPS.maxSprites
      ? { ok: true, kind: 'alert', epoch: f.epoch, seq: f.seq, count: f.count }
      : { ok: false, code: 'EVENT_SCHEMA' };
  if (f.type === 'heartbeat')
    return exactKeys(f, 'seq,type') && Number.isInteger(f.seq) && f.seq >= 0
      ? { ok: true, kind: 'heartbeat', seq: f.seq }
      : { ok: false, code: 'EVENT_SCHEMA' };
  return { ok: false, code: 'EVENT_SCHEMA' };
}

function validToken(token) {
  return typeof token === 'string' &&
    token.length >= RELAY_CAPS.tokenMinLength &&
    token.length <= RELAY_CAPS.tokenMaxLength &&
    !/\s/.test(token);
}

// tokenProvider: async () => fresh single-use token per attempt
// (operator/relay-issued; never read from repo or page storage).
// transportFactory: (url) => {send, close, onopen, onmessage,
// onclose, onerror} — injected; absent = simulation stays offline.
// schedule: (fn, ms) => cancelFn — injected for deterministic tests.
export function createRelayClient({
  url = RELAY_CONFIG.url,
  tokenProvider = null,
  transportFactory = null,
  onEvent = () => {},
  onState = () => {},
  now = () => Date.now(),
  random = Math.random,
  schedule = (fn, ms) => { const id = setTimeout(fn, ms); return () => clearTimeout(id); },
} = {}) {
  const state = {
    status: 'disconnected', // disconnected|connecting|authenticating|
    // resyncing|live|backoff|unauthorized|halted
    readOnly: true, rpc: false, secrets: false, simulation: true,
    epoch: null, lastSeq: 0, attempts: 0, reconnects: 0,
    accepted: 0, duplicates: 0, gaps: 0, rejected: 0,
    rateLimited: 0, malformed: 0, preAuthDropped: 0,
    falseAlarms: 0, lastBackoffMs: 0, shield: 'passive',
    tokenHeld: false,
  };
  let transport = null;
  let cancelTimer = null;
  let authDeadline = 0;
  let lastMessageAt = 0;
  let buffered = [];
  const stamps = [];
  let generation = 0;

  const setStatus = (s) => { state.status = s; onState(Object.freeze({ ...state })); };
  const clearTimer = () => { if (cancelTimer) { cancelTimer(); cancelTimer = null; } };
  const dropTransport = () => {
    if (transport) {
      transport.onopen = transport.onmessage = null;
      transport.onclose = transport.onerror = null;
      try { transport.close(); } catch { /* already gone */ }
      transport = null;
    }
  };

  function failClosed(status) {
    generation++;
    clearTimer();
    dropTransport();
    buffered = [];
    state.tokenHeld = false;
    state.shield = 'passive';
    setStatus(status);
    return Object.freeze({ ok: false, code: status.toUpperCase(), simulation: true });
  }

  function scheduleReconnect() {
    if (state.attempts >= RELAY_CAPS.maxReconnectAttempts)
      return failClosed('halted'); // operator must reconnect manually
    const delay = computeBackoffMs(state.attempts, random);
    state.lastBackoffMs = delay;
    state.attempts++;
    setStatus('backoff');
    const gen = generation;
    cancelTimer = schedule(() => {
      if (gen === generation) void attempt();
    }, delay);
    return Object.freeze({ ok: false, code: 'BACKOFF', retryMs: delay, simulation: true });
  }

  function handleDrop() {
    // A drop is never an alert: shield stays passive, no event fires.
    dropTransport();
    buffered = [];
    state.tokenHeld = false;
    return scheduleReconnect();
  }

  function applyAlert(f) {
    const t = now();
    while (stamps.length && t - stamps[0] >= RELAY_CAPS.windowMs) stamps.shift();
    if (stamps.length >= RELAY_CAPS.maxAlertsPerWindow) {
      state.rateLimited++;
      state.lastSeq = f.seq; // consumed, not replayable later
      return;
    }
    stamps.push(t);
    state.lastSeq = f.seq;
    state.accepted++;
    onEvent(Object.freeze({
      type: 'malicious-traffic', count: f.count, source: 'relay',
      seq: f.seq, epoch: f.epoch, readOnly: true, simulation: true,
    }));
  }

  function onFrame(raw) {
    lastMessageAt = now();
    const v = validateRelayFrame(raw);
    if (!v.ok) {
      state.rejected++;
      state.malformed++;
      if (state.malformed >= RELAY_CAPS.maxMalformed) failClosed('halted');
      return;
    }
    if (state.status === 'authenticating') {
      if (v.kind === 'auth-rejected') { failClosed('unauthorized'); return; }
      if (v.kind !== 'auth-ok') { state.preAuthDropped++; return; }
      state.epoch = v.epoch;
      setStatus('resyncing');
      transport.send(JSON.stringify({ type: 'resync', afterSeq: state.lastSeq }));
      return;
    }
    if (state.status === 'resyncing') {
      if (v.kind === 'alert') { // buffer, never fire before snapshot
        if (buffered.length < RELAY_CAPS.maxBuffered) buffered.push(v);
        else state.rejected++;
        return;
      }
      if (v.kind !== 'snapshot') { state.preAuthDropped++; return; }
      // Automated state recovery: snapshot is ground truth, shield
      // passive, and recovery itself fires NO alert (no false alarm).
      if (v.epoch !== state.epoch) { state.epoch = v.epoch; state.lastSeq = 0; }
      state.lastSeq = Math.max(state.lastSeq, v.seq);
      state.shield = 'passive';
      state.attempts = 0;
      setStatus('live');
      const pending = buffered.sort((a, b) => a.seq - b.seq);
      buffered = [];
      for (const f of pending) {
        if (f.epoch !== state.epoch || f.seq <= state.lastSeq) state.duplicates++;
        else if (f.seq === state.lastSeq + 1) applyAlert(f);
        else { state.gaps++; break; }
      }
      return;
    }
    if (state.status !== 'live') { state.preAuthDropped++; return; }
    if (v.kind === 'heartbeat') return;
    if (v.kind !== 'alert') { state.rejected++; return; }
    if (v.epoch !== state.epoch) { // relay restarted: resync, don't guess
      state.gaps++;
      setStatus('resyncing');
      transport.send(JSON.stringify({ type: 'resync', afterSeq: 0 }));
      return;
    }
    if (v.seq <= state.lastSeq) { state.duplicates++; return; }
    if (v.seq > state.lastSeq + 1) {
      state.gaps++;
      if (buffered.length < RELAY_CAPS.maxBuffered) buffered.push(v);
      setStatus('resyncing');
      transport.send(JSON.stringify({ type: 'resync', afterSeq: state.lastSeq }));
      return;
    }
    applyAlert(v);
  }

  async function attempt() {
    const gen = ++generation;
    const urlCheck = validateRelayUrl(url);
    if (!urlCheck.ok || typeof transportFactory !== 'function' ||
        typeof tokenProvider !== 'function') {
      setStatus('disconnected');
      return Object.freeze({ ok: false, code: urlCheck.ok
        ? 'RELAY_NOT_CONFIGURED' : urlCheck.code, simulation: true });
    }
    let token;
    try { token = await tokenProvider(); } catch { token = null; }
    if (gen !== generation) return Object.freeze({ ok: false, code: 'SUPERSEDED' });
    if (!validToken(token)) {
      token = null;
      return failClosed('unauthorized'); // no token, no stream, no retry loop
    }
    setStatus('connecting');
    try { transport = transportFactory(url); } catch { token = null; return handleDrop(); }
    if (!transport || typeof transport.send !== 'function') {
      token = null;
      return handleDrop();
    }
    state.tokenHeld = true;
    authDeadline = now() + RELAY_CAPS.authTimeoutMs;
    transport.onmessage = (msg) => { if (gen === generation) onFrame(msg && msg.data !== undefined ? msg.data : msg); };
    transport.onclose = (ev) => {
      if (gen !== generation) return;
      const code = ev && ev.code;
      if (code === 4401 || code === 1008) failClosed('unauthorized');
      else handleDrop();
    };
    transport.onerror = () => { /* close handler owns recovery */ };
    transport.onopen = () => {
      if (gen !== generation) return;
      setStatus('authenticating');
      // First and only credential-bearing frame; reference dropped
      // immediately after send. Token is never stored or logged.
      transport.send(JSON.stringify({ type: 'auth', token }));
      token = null;
      state.tokenHeld = false;
    };
    return Object.freeze({ ok: true, code: 'CONNECTING', simulation: true });
  }

  return {
    state,
    connect() {
      if (['connecting', 'authenticating', 'resyncing', 'live'].includes(state.status))
        return Object.freeze({ ok: false, code: 'ALREADY_ACTIVE', simulation: true });
      state.attempts = 0;
      state.malformed = 0;
      return attempt();
    },
    disconnect() { return failClosed('disconnected'); },
    // Read-only surface: there is no general send. Auth + resync
    // frames above are the only outbound frames that exist.
    send() { return Object.freeze({ ok: false, code: 'READ_ONLY', simulation: true }); },
    // Simulation clock tick: auth timeout + stale-stream detection.
    // Stale is degradation, not an alarm — backoff and resync.
    tick() {
      const t = now();
      if (state.status === 'authenticating' && t > authDeadline) return handleDrop();
      if (state.status === 'live' && lastMessageAt &&
          t - lastMessageAt > RELAY_CAPS.staleMs) return handleDrop();
      return Object.freeze({ ok: true, code: state.status.toUpperCase(), simulation: true });
    },
  };
}
