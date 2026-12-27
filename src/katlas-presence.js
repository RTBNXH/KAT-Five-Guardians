/* KATLAS VISITING / PRESENCE v1 (2026-12-26, DeWayn's 'Go'
 * 18:20 ET on the design explained the same day; record:
 * KATLAS-VISITING-2026-12-26.md + DESIGN-TALK addenda 18:12).
 *
 * Live presence is OFF-CHAIN. Citizens appear in the city as
 * the character inscriptions they OWN: the character IS the
 * identity. The gateway relays small signed presence messages
 * between connected city clients; it gains NO signing, NO
 * keys, NO chain writes — it stays the read-only render
 * surface plus this signed-message relay. If the gateway is
 * down, visitors vanish and everything on-chain is untouched.
 *
 * Signature model (same BIP340 canonical-message pattern as
 * the markets cancel proof in src/markets.js):
 *  - JOIN is signed by the WALLET key of the character
 *    inscription's CURRENT owner (verified against the live
 *    character registry) and binds an ephemeral SESSION
 *    address (portal-side: createEphemeralWebWallet).
 *  - MOVE / LEAVE heartbeats are signed by the SESSION key.
 *    Every message is signature-verified before relay; the
 *    session key's authority comes only from the signed JOIN.
 *  - VISITING statements (access / invite / revoke / kick)
 *    are signed by the WALLET key of the plot's CURRENT owner.
 *  - Every signed text is rebuilt here from its fields and
 *    must match the presented message byte-for-byte; the
 *    BIP340 msg32 is sha256(utf8(message)).
 *
 * Access model (locked): visits are FREE (no door fee —
 * parked by DeWayn). Per-plot access is set by the owner:
 * 'open' | 'invite' | 'closed'. Plots that never set it
 * default to OPEN ('grow the city first'; a one-line change
 * if DeWayn flips it: KATLAS_DEFAULT_ACCESS). Unclaimed plots
 * and streets are public ground. Landless citizens spawn at
 * the Genesis plaza (plot 5000,5000 centre); plot owners
 * spawn at their first plot. Building rights never move:
 * presence confers NO build/edit rights anywhere.
 *
 * Abuse basics: signature on every message, statement
 * freshness window, per-session sequence numbers (replay =
 * reject), per-session heartbeat rate floor, position sanity
 * (speed clamp — no teleporting; access clamp — a citizen
 * avatar stops at the boundary of a plot they may not enter),
 * session TTL, hard session cap. NO text chat, NO voice.
 *
 * GUEST GHOST (DeWayn 2026-12-26 18:53): visitors WITHOUT a
 * claimed citizen walk as a Ghost — a friendly voxel spirit,
 * name exactly 'Guest', neutral by construction (no human
 * body for guests). A ghost join is signed by the WALLET
 * itself; a wallet that owns a citizen can never downgrade
 * to a ghost (HAS_CITIZEN). Ghosts get the visitor floor:
 * public ground + OPEN plots only, Genesis plaza spawn
 * always, no invite grants — and owners kick ghosts by
 * wallet address (VISITING GUEST-KICK).
 *
 * This module is the canonical implementation. The portal
 * (src/katlas-ui.js) and the web wallet (src/web-wallet.js)
 * carry mirrors of the message formats — tests cross-check
 * all three byte-for-byte, like the markets cancel texts. */
import { createHash, randomBytes } from 'node:crypto';
import { verifySchnorr, decodeTkatTaproot } from './markets.js';

export const KATLAS_GRID = 10000;
export const KATLAS_PRESENCE_MAX_SESSIONS = 500;
export const KATLAS_PRESENCE_TTL_MS = 20000;
export const KATLAS_PRESENCE_MIN_MOVE_MS = 350;
export const KATLAS_PRESENCE_MAX_SPEED = 3.0; /* plots / second */
export const KATLAS_STMT_WINDOW_MS = 10 * 60 * 1000;
export const KATLAS_KICK_TTL_MS = 60 * 60 * 1000;
export const KATLAS_ACCESS_LEVELS = ['open', 'invite', 'closed'];
export const KATLAS_DEFAULT_ACCESS = 'open';
export const KATLAS_PLAZA = Object.freeze({ x: 5000.5, z: 5000.5 });

const INSCRIPTION_ID_RE = /^[0-9a-f]{64}i\d+$/;
const HEX32_RE = /^[0-9a-f]{32}$/;
const SIG_RE = /^[0-9a-f]{128}$/;

export const isInscriptionId = (s) =>
  typeof s === 'string' && INSCRIPTION_ID_RE.test(s);
export const isTkatAddress = (s) =>
  typeof s === 'string' && !!decodeTkatTaproot(s);
export const plotOfPos = (x, z) => {
  const px = Math.floor(x), pz = Math.floor(z);
  if (px < 0 || pz < 0 || px >= KATLAS_GRID || pz >= KATLAS_GRID) {
    return null;
  }
  return pz * KATLAS_GRID + px;
};
export const plotCenter = (plot) => ({
  x: (plot % KATLAS_GRID) + 0.5,
  z: Math.floor(plot / KATLAS_GRID) + 0.5,
});

const sha256 = (text) =>
  createHash('sha256').update(text, 'utf8').digest();
const fmtCoord = (v) => (Math.round(v * 1000) / 1000).toFixed(3);
const validTs = (ts, now) => Number.isSafeInteger(ts)
  && Math.abs(now - ts) <= KATLAS_STMT_WINDOW_MS;
const validSig = (address, message, signatureHex) => {
  if (typeof signatureHex !== 'string' || !SIG_RE.test(signatureHex)) {
    return false;
  }
  const program = decodeTkatTaproot(address || '');
  if (!program) return false;
  return verifySchnorr(program, sha256(message),
    Buffer.from(signatureHex, 'hex'));
};

/* ---------- canonical signed texts (v1) ---------- */
export function presenceJoinMessage({ character, address, session, ts }) {
  return ['KATLAS PRESENCE JOIN v1', 'chain:kat-testnet',
    'character:' + character, 'address:' + address,
    'session:' + session, 'ts:' + ts].join('\n');
}
export function presenceMoveMessage({ session, seq, x, z, ts }) {
  return ['KATLAS PRESENCE MOVE v1', 'chain:kat-testnet',
    'session:' + session, 'seq:' + seq,
    'x:' + fmtCoord(x), 'z:' + fmtCoord(z), 'ts:' + ts].join('\n');
}
export function presenceLeaveMessage({ session, seq, ts }) {
  return ['KATLAS PRESENCE LEAVE v1', 'chain:kat-testnet',
    'session:' + session, 'seq:' + seq, 'ts:' + ts].join('\n');
}
export function visitingAccessMessage({ plot, access, ts }) {
  return ['KATLAS VISITING ACCESS v1', 'chain:kat-testnet',
    'plot:' + plot, 'access:' + access, 'ts:' + ts].join('\n');
}
export function visitingInviteMessage({ plot, guest, expiresAt,
    nonce, ts }) {
  return ['KATLAS VISITING INVITE v1', 'chain:kat-testnet',
    'plot:' + plot, 'guest:' + guest, 'expiresAt:' + expiresAt,
    'nonce:' + nonce, 'ts:' + ts].join('\n');
}
export function visitingRevokeMessage({ plot, inviteNonce, ts }) {
  return ['KATLAS VISITING REVOKE v1', 'chain:kat-testnet',
    'plot:' + plot, 'inviteNonce:' + inviteNonce,
    'ts:' + ts].join('\n');
}
export function visitingKickMessage({ plot, character, ts }) {
  return ['KATLAS VISITING KICK v1', 'chain:kat-testnet',
    'plot:' + plot, 'character:' + character,
    'ts:' + ts].join('\n');
}
/* GUEST GHOST (DeWayn 2026-12-26 18:53): a wallet with NO
 * citizen may join as a Ghost — a friendly voxel spirit, name
 * exactly 'Guest', neutral by construction (no human body for
 * guests). The join is signed by the WALLET key itself (there
 * is no character to own) and binds a session key exactly
 * like a citizen join; a wallet that owns a citizen can never
 * downgrade to a ghost (HAS_CITIZEN). */
export function presenceGhostJoinMessage({ address, session,
    ts }) {
  return ['KATLAS PRESENCE GHOST JOIN v1', 'chain:kat-testnet',
    'address:' + address, 'session:' + session,
    'ts:' + ts].join('\n');
}
export function visitingGuestKickMessage({ plot, guest, ts }) {
  return ['KATLAS VISITING GUEST-KICK v1', 'chain:kat-testnet',
    'plot:' + plot, 'guest:' + guest, 'ts:' + ts].join('\n');
}

/* ---------- the relay engine ----------
 * Providers (all read live chain-derived state, fail closed):
 *   characters(id)  -> {owner, name, spec} | null
 *     (canonical character claim by inscription id; owner is
 *     the CURRENT holder of the claim inscription)
 *   citizenOf(address) -> {id, owner, name, spec} | null
 *     (the citizen a wallet owns, if any — gates ghost joins:
 *     a citizen owner never downgrades to a ghost)
 *   plotOwner(plot) -> address | null (null = unclaimed)
 *   firstPlotOf(address) -> plot | null
 * State is memory-only: sessions, access statements, invite
 * records, revocations, kicks. A gateway restart drops all
 * of it — citizens rejoin, owners' portals re-assert their
 * statements from their own signed copies. */
export function createKatlasPresence(providers = {}) {
  const now = providers.now || Date.now;
  const characters = providers.characters || (() => null);
  const citizenOf = providers.citizenOf || (() => null);
  const plotOwner = providers.plotOwner || (() => null);
  const firstPlotOf = providers.firstPlotOf || (() => null);
  const sessions = new Map();   /* token -> session */
  const accessByPlot = new Map(); /* plot -> {access, owner, ts} */
  const invites = new Map();    /* nonce -> invite record */
  const revoked = new Set();    /* nonce */
  const kicks = new Map();      /* plot:characterId -> expiresAt */

  function sweep() {
    const t = now();
    for (const [token, s] of sessions) {
      if (t - s.lastTs > KATLAS_PRESENCE_TTL_MS) {
        sessions.delete(token);
      }
    }
    for (const [k, exp] of kicks) {
      if (exp <= t) kicks.delete(k);
    }
  }
  const fail = (error) => ({ ok: false, error });

  function accessSetting(plot) {
    return accessByPlot.get(plot) || null;
  }
  function accessFor(plot) {
    const owner = plotOwner(plot);
    const st = accessSetting(plot);
    if (owner === null) {
      return { plot, access: 'public', source: 'unclaimed',
        owner: null };
    }
    return { plot, access: st ? st.access : KATLAS_DEFAULT_ACCESS,
      source: st ? 'owner' : 'default', owner };
  }
  /* Kick records are keyed per identity: citizens by their
   * character inscription, ghosts by their wallet address. */
  function kickKey(session, plot) {
    return session.kind === 'ghost'
      ? plot + ':guest:' + session.address
      : plot + ':' + session.characterId;
  }
  /* May this session be INSIDE this plot right now? Ghosts get
   * the visitor floor: public ground yes, claimed plots OPEN
   * ONLY (no 'own' allowance, no invite grants — invites name
   * citizens), and a guest kick is checked first. */
  function decision(session, plot) {
    const owner = plotOwner(plot);
    if (owner === null) return { allowed: true, access: 'public' };
    const setting = accessSetting(plot);
    const access = setting ? setting.access : KATLAS_DEFAULT_ACCESS;
    const kickExp = kicks.get(kickKey(session, plot));
    if (session.kind === 'ghost') {
      if (kickExp && kickExp > now()) {
        return { allowed: false, access, reason: 'kicked' };
      }
      if (access === 'open') return { allowed: true, access };
      if (access === 'closed') {
        return { allowed: false, access, reason: 'closed' };
      }
      return { allowed: false, access, reason: 'invite' };
    }
    if (owner === session.address) {
      return { allowed: true, access: 'own' };
    }
    if (kickExp && kickExp > now()) {
      return { allowed: false, access, reason: 'kicked' };
    }
    if (access === 'open') return { allowed: true, access };
    if (access === 'closed') {
      return { allowed: false, access, reason: 'closed' };
    }
    /* invite */
    if (session.grants.has(plot)) return { allowed: true, access };
    return { allowed: false, access, reason: 'invite' };
  }
  function citizenView(s) {
    const base = { name: s.name,
      x: Math.round(s.x * 1000) / 1000,
      z: Math.round(s.z * 1000) / 1000, plot: s.plot };
    if (s.kind === 'ghost') {
      return { guest: s.address, kind: 'ghost', ...base };
    }
    return { characterId: s.characterId, kind: 'citizen', ...base };
  }
  function countCitizens() {
    sweep();
    let n = 0;
    for (const s of sessions.values()) {
      if (s.kind !== 'ghost') n++;
    }
    return n;
  }
  function countGuests() {
    sweep();
    let n = 0;
    for (const s of sessions.values()) {
      if (s.kind === 'ghost') n++;
    }
    return n;
  }
  function citizensNear(session, radius = 2.6, cap = 60) {
    const out = [];
    for (const s of sessions.values()) {
      if (s === session) continue;
      const d = Math.max(Math.abs(s.x - session.x),
        Math.abs(s.z - session.z));
      if (d <= radius) out.push({ d, v: citizenView(s) });
    }
    out.sort((a, b) => a.d - b.d);
    return out.slice(0, cap).map((o) => o.v);
  }

  /* ----- JOIN (wallet-signed) ----- */
  function join(body) {
    sweep();
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const { characterId, address, sessionAddress, ts,
      message, signatureHex } = body;
    if (!isInscriptionId(characterId) || !isTkatAddress(address)
        || !isTkatAddress(sessionAddress)
        || sessionAddress === address || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    const ch = characters(characterId);
    if (!ch || !ch.owner) return fail('CHARACTER_NOT_FOUND');
    if (ch.owner !== address) return fail('NOT_CHARACTER_OWNER');
    const rebuilt = presenceJoinMessage({ character: characterId,
      address, session: sessionAddress, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(address, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    /* one live session per citizen */
    for (const [token, s] of sessions) {
      if (s.characterId === characterId) sessions.delete(token);
    }
    if (sessions.size >= KATLAS_PRESENCE_MAX_SESSIONS) {
      return fail('PRESENCE_FULL');
    }
    const first = firstPlotOf(address);
    const spawn = first !== null && first !== undefined
      ? plotCenter(first) : { ...KATLAS_PLAZA };
    const token = randomBytes(24).toString('hex');
    const session = { token, kind: 'citizen', characterId, address,
      sessionAddress, name: ch.name || 'KATLAS Citizen',
      seq: 0, x: spawn.x, z: spawn.z,
      plot: plotOfPos(spawn.x, spawn.z),
      lastTs: now(), lastMoveTs: 0, grants: new Map(),
      kickedNotice: null };
    sessions.set(token, session);
    return { ok: true, token,
      you: { characterId, name: session.name,
        x: session.x, z: session.z, plot: session.plot },
      spawn: { x: session.x, z: session.z, plot: session.plot,
        atPlaza: first === null || first === undefined },
      citizens: citizensNear(session),
      citizensHere: countCitizens(), guestsHere: countGuests(),
      note: 'gateway relay presence — in-memory only, not on-chain' };
  }

  /* ----- GHOST JOIN (wallet-signed; no citizen owned) ----- */
  function joinGhost(body) {
    sweep();
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const { address, sessionAddress, ts,
      message, signatureHex } = body;
    if (!isTkatAddress(address) || !isTkatAddress(sessionAddress)
        || sessionAddress === address || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    /* no downgrading: a wallet that owns a citizen joins AS
     * the citizen, never as a ghost */
    if (citizenOf(address)) return fail('HAS_CITIZEN');
    const rebuilt = presenceGhostJoinMessage({ address,
      session: sessionAddress, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(address, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    /* one live ghost per wallet */
    for (const [token, s] of sessions) {
      if (s.kind === 'ghost' && s.address === address) {
        sessions.delete(token);
      }
    }
    if (sessions.size >= KATLAS_PRESENCE_MAX_SESSIONS) {
      return fail('PRESENCE_FULL');
    }
    const spawn = { ...KATLAS_PLAZA };
    const token = randomBytes(24).toString('hex');
    const session = { token, kind: 'ghost', characterId: null,
      address, sessionAddress, name: 'Guest',
      seq: 0, x: spawn.x, z: spawn.z,
      plot: plotOfPos(spawn.x, spawn.z),
      lastTs: now(), lastMoveTs: 0, grants: new Map(),
      kickedNotice: null };
    sessions.set(token, session);
    return { ok: true, token,
      you: { guest: address, kind: 'ghost', name: 'Guest',
        x: session.x, z: session.z, plot: session.plot },
      spawn: { x: session.x, z: session.z, plot: session.plot,
        atPlaza: true },
      citizens: citizensNear(session),
      citizensHere: countCitizens(), guestsHere: countGuests(),
      note: 'gateway relay presence — in-memory only, not on-chain' };
  }

  function getSession(token) {
    if (typeof token !== 'string' || !/^[0-9a-f]{48}$/.test(token)) {
      return null;
    }
    const s = sessions.get(token);
    if (!s) return null;
    if (now() - s.lastTs > KATLAS_PRESENCE_TTL_MS) {
      sessions.delete(token);
      return null;
    }
    return s;
  }

  /* Clamp a proposed move: world bounds, speed, access. */
  function clampMove(session, tx, tz) {
    const t = now();
    const dt = Math.max(0.05, (t - session.lastTs) / 1000);
    const maxDist = KATLAS_PRESENCE_MAX_SPEED * dt + 0.75;
    let dx = tx - session.x, dz = tz - session.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist && dist > 0) {
      dx *= maxDist / dist; dz *= maxDist / dist;
      tx = session.x + dx; tz = session.z + dz;
    }
    tx = Math.max(0.001, Math.min(KATLAS_GRID - 0.001, tx));
    tz = Math.max(0.001, Math.min(KATLAS_GRID - 0.001, tz));
    let blocked = null;
    const targetPlot = plotOfPos(tx, tz);
    if (targetPlot !== null && targetPlot !== session.plot) {
      const d = decision(session, targetPlot);
      if (!d.allowed) {
        /* stop at the boundary: binary-search the segment */
        let lo = 0, hi = 1;
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) / 2;
          const mx = session.x + (tx - session.x) * mid;
          const mz = session.z + (tz - session.z) * mid;
          const mp = plotOfPos(mx, mz);
          if (mp === session.plot || mp === null
              || decision(session, mp).allowed) lo = mid;
          else hi = mid;
        }
        tx = session.x + (tx - session.x) * lo;
        tz = session.z + (tz - session.z) * lo;
        blocked = { plot: targetPlot, access: d.access,
          reason: d.reason };
      }
    }
    if (!blocked && session.plot !== null) {
      /* the plot I am standing in may have closed / kicked me
       * while I was inside: step out to the nearest edge */
      const d = decision(session, session.plot);
      if (!d.allowed && plotOfPos(tx, tz) === session.plot) {
        const px = session.plot % KATLAS_GRID;
        const pz = Math.floor(session.plot / KATLAS_GRID);
        const edges = [
          { x: px - 0.02, z: tz, dist: tx - px },
          { x: px + 1.02, z: tz, dist: (px + 1) - tx },
          { x: tx, z: pz - 0.02, dist: tz - pz },
          { x: tx, z: pz + 1.02, dist: (pz + 1) - tz },
        ].filter((e) => e.dist >= 0
          && e.x > 0 && e.z > 0
          && e.x < KATLAS_GRID && e.z < KATLAS_GRID)
          .sort((a, b) => a.dist - b.dist);
        if (edges.length) {
          tx = edges[0].x; tz = edges[0].z;
          blocked = { plot: session.plot, access: d.access,
            reason: d.reason, evicted: true };
        }
      }
    }
    return { x: tx, z: tz, blocked };
  }

  /* ----- MOVE / LEAVE (session-key-signed) ----- */
  function move(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const session = getSession(body.token);
    if (!session) return fail('SESSION_NOT_FOUND');
    const t = now();
    if (t - session.lastMoveTs < KATLAS_PRESENCE_MIN_MOVE_MS) {
      return fail('PRESENCE_TOO_FAST');
    }
    const { seq, x, z, ts, message, signatureHex } = body;
    if (seq !== session.seq + 1 || !validTs(ts, t)
        || typeof x !== 'number' || typeof z !== 'number'
        || !Number.isFinite(x) || !Number.isFinite(z)) {
      return fail('BAD_PRESENCE');
    }
    const rebuilt = presenceMoveMessage({
      session: session.sessionAddress, seq, x, z, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(session.sessionAddress, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    const clamped = clampMove(session, x, z);
    session.x = clamped.x; session.z = clamped.z;
    session.plot = plotOfPos(session.x, session.z);
    session.seq = seq; session.lastTs = t; session.lastMoveTs = t;
    const notice = session.kickedNotice;
    session.kickedNotice = null;
    return { ok: true,
      you: { x: session.x, z: session.z, plot: session.plot,
        blocked: clamped.blocked,
        kickedFrom: notice },
      citizens: citizensNear(session),
      citizensHere: countCitizens(), guestsHere: countGuests() };
  }

  function leave(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const session = getSession(body.token);
    if (!session) return fail('SESSION_NOT_FOUND');
    const { seq, ts, message, signatureHex } = body;
    if (seq !== session.seq + 1 || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    const rebuilt = presenceLeaveMessage({
      session: session.sessionAddress, seq, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(session.sessionAddress, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    sessions.delete(body.token);
    return { ok: true, citizensHere: countCitizens(),
      guestsHere: countGuests() };
  }

  /* ----- INVITES ----- */
  function verifyInviteStatement(body) {
    if (!body || typeof body !== 'object') return null;
    const inv = body.invite || body;
    const { plot, guest, expiresAt, nonce, ts,
      message, signatureHex } = inv;
    if (!Number.isInteger(plot) || plot < 0
        || plot >= KATLAS_GRID * KATLAS_GRID
        || typeof guest !== 'string'
        || !(guest === 'any' || isTkatAddress(guest)
          || isInscriptionId(guest))
        || !Number.isSafeInteger(expiresAt) || expiresAt <= now()
        || typeof nonce !== 'string' || !HEX32_RE.test(nonce)
        || !validTs(ts, now())) return null;
    const owner = plotOwner(plot);
    if (!owner) return null;
    const rebuilt = visitingInviteMessage({ plot, guest,
      expiresAt, nonce, ts });
    if (message !== rebuilt) return null;
    if (!validSig(owner, rebuilt, signatureHex)) return null;
    return { plot, guest, expiresAt, nonce, ts, owner };
  }
  function registerInvite(body) {
    const inv = verifyInviteStatement(body);
    if (!inv) return fail('BAD_INVITE');
    invites.set(inv.nonce, inv);
    return { ok: true, nonce: inv.nonce, plot: inv.plot,
      guest: inv.guest, expiresAt: inv.expiresAt };
  }
  function enter(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const session = getSession(body.token);
    if (!session) return fail('SESSION_NOT_FOUND');
    /* invites name citizens — a ghost session can never
     * present one, not even a citizen's pass */
    if (session.kind === 'ghost') {
      return fail('INVITE_NOT_FOR_YOU');
    }
    const inv = verifyInviteStatement(body);
    if (!inv) return fail('BAD_INVITE');
    if (revoked.has(inv.nonce)) return fail('INVITE_REVOKED');
    if (!(inv.guest === 'any' || inv.guest === session.address
        || inv.guest === session.characterId)) {
      return fail('INVITE_NOT_FOR_YOU');
    }
    invites.set(inv.nonce, inv);
    session.grants.set(inv.plot, inv.nonce);
    const d = decision(session, inv.plot);
    return { ok: true, plot: inv.plot,
      access: d.access, allowed: d.allowed };
  }
  function revoke(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const { plot, inviteNonce, ts, message, signatureHex } = body;
    if (!Number.isInteger(plot)
        || typeof inviteNonce !== 'string'
        || !HEX32_RE.test(inviteNonce) || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    const owner = plotOwner(plot);
    if (!owner) return fail('PLOT_NOT_CLAIMED');
    const rebuilt = visitingRevokeMessage({ plot, inviteNonce,
      ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(owner, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    revoked.add(inviteNonce);
    invites.delete(inviteNonce);
    for (const s of sessions.values()) {
      for (const [p, n] of s.grants) {
        if (n === inviteNonce) s.grants.delete(p);
      }
    }
    return { ok: true, plot, inviteNonce };
  }

  /* ----- ACCESS + KICK (owner-signed) ----- */
  function setAccess(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const { plot, access, ts, message, signatureHex } = body;
    if (!Number.isInteger(plot) || plot < 0
        || plot >= KATLAS_GRID * KATLAS_GRID
        || !KATLAS_ACCESS_LEVELS.includes(access)
        || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    const owner = plotOwner(plot);
    if (!owner) return fail('PLOT_NOT_CLAIMED');
    const rebuilt = visitingAccessMessage({ plot, access, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(owner, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    const prev = accessByPlot.get(plot);
    if (prev && ts < prev.ts) return fail('STALE_STATEMENT');
    accessByPlot.set(plot, { access, owner, ts });
    return { ok: true, ...accessFor(plot) };
  }
  function kick(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const { plot, characterId, ts, message, signatureHex } = body;
    if (!Number.isInteger(plot) || plot < 0
        || plot >= KATLAS_GRID * KATLAS_GRID
        || !isInscriptionId(characterId) || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    const owner = plotOwner(plot);
    if (!owner) return fail('PLOT_NOT_CLAIMED');
    const rebuilt = visitingKickMessage({ plot,
      character: characterId, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(owner, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    kicks.set(plot + ':' + characterId, now() + KATLAS_KICK_TTL_MS);
    for (const s of sessions.values()) {
      if (s.characterId === characterId && s.plot === plot) {
        s.kickedNotice = plot;
      }
    }
    return { ok: true, plot, characterId,
      expiresAt: now() + KATLAS_KICK_TTL_MS };
  }
  /* Guest kick: same owner-signed discipline, keyed by the
   * guest's wallet address (a ghost has no character). */
  function kickGuest(body) {
    if (!body || typeof body !== 'object') {
      return fail('BAD_PRESENCE');
    }
    const { plot, guest, ts, message, signatureHex } = body;
    if (!Number.isInteger(plot) || plot < 0
        || plot >= KATLAS_GRID * KATLAS_GRID
        || !isTkatAddress(guest) || !validTs(ts, now())) {
      return fail('BAD_PRESENCE');
    }
    const owner = plotOwner(plot);
    if (!owner) return fail('PLOT_NOT_CLAIMED');
    const rebuilt = visitingGuestKickMessage({ plot, guest, ts });
    if (message !== rebuilt) return fail('BAD_MESSAGE');
    if (!validSig(owner, rebuilt, signatureHex)) {
      return fail('BAD_SIGNATURE');
    }
    const expiresAt = now() + KATLAS_KICK_TTL_MS;
    kicks.set(plot + ':guest:' + guest, expiresAt);
    for (const s of sessions.values()) {
      if (s.kind === 'ghost' && s.address === guest
          && s.plot === plot) {
        s.kickedNotice = plot;
      }
    }
    return { ok: true, plot, guest, expiresAt };
  }

  /* ----- reads ----- */
  function citizensInPlot(plot) {
    sweep();
    const px = plot % KATLAS_GRID;
    const pz = Math.floor(plot / KATLAS_GRID);
    const out = [];
    for (const s of sessions.values()) {
      if (s.plot !== plot) continue;
      /* plot-local 0..32 coords for the 2D plot viewer */
      const local = {
        x: Math.round((s.x - px) * 32 * 100) / 100,
        z: Math.round((s.z - pz) * 32 * 100) / 100 };
      if (s.kind === 'ghost') {
        out.push({ guest: s.address, kind: 'ghost',
          name: s.name, ...local });
      } else {
        out.push({ characterId: s.characterId, name: s.name,
          ...local });
      }
    }
    return out.slice(0, 100);
  }
  function count() { sweep(); return sessions.size; }

  return { join, joinGhost, move, leave, enter, registerInvite,
    revoke, setAccess, kick, kickGuest, accessFor,
    citizensInPlot, count, countCitizens, countGuests,
    decision };
}
