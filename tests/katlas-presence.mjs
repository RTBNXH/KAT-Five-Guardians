// KATLAS VISITING / PRESENCE v1 tests (2026-12-26):
//  - canonical signed texts agree byte-for-byte across the
//    three carriers: src/katlas-presence.js (gateway),
//    src/web-wallet.js presenceMessageFor (signer), and the
//    src/katlas-ui.js portal mirror literals
//  - engine: wallet-signed JOIN binds a session key; only the
//    character's current owner can join as that citizen;
//    forged / unsigned / replayed messages reject
//  - the full visiting story: open plot visit (both citizens
//    see each other, names correct) -> owner sets Closed ->
//    visitor kept out with the reason -> owner invites ->
//    visitor enters -> owner kicks -> visitor is out
//  - position sanity: teleport clamps to walk speed
//  - fee charged anywhere: none (no fee fields exist)
// Run: node tests/katlas-presence.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createKatlasPresence, presenceJoinMessage, presenceMoveMessage,
  presenceLeaveMessage, visitingAccessMessage,
  visitingInviteMessage, visitingRevokeMessage,
  visitingKickMessage, presenceGhostJoinMessage,
  visitingGuestKickMessage, KATLAS_DEFAULT_ACCESS,
} from '../src/katlas-presence.js';
import {
  buildGhostModel, ghostModelHash, characterModelHash,
  KATLAS_CHAR_LAYERS,
} from '../src/katlas-characters.js';
import {
  createWebWalletFromPrivateKey, createEphemeralWebWallet,
  signWebPresence, presenceMessageFor,
} from '../src/web-wallet.js';

const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest();
const key = (n) => new Uint8Array(32).fill(n);
const HOST_PLOT = 50015000; /* X 5000, Y 5001 — next to the plaza */
const CHAR_HOST = 'a'.repeat(64) + 'i0';
const CHAR_VISITOR = 'b'.repeat(64) + 'i0';

const host = await createWebWalletFromPrivateKey(key(7));
const visitor = await createWebWalletFromPrivateKey(key(9));
const stranger = await createWebWalletFromPrivateKey(key(11));

let clock = 1_800_000_000_000;
const presence = createKatlasPresence({
  now: () => clock,
  characters: (id) => ({
    [CHAR_HOST]: { owner: host.address, name: 'Host Hero', spec: {} },
    [CHAR_VISITOR]: { owner: visitor.address, name: 'Blaze Runner', spec: {} },
  }[id] || null),
  citizenOf: (address) => (address === host.address
    ? { id: CHAR_HOST, owner: host.address }
    : address === visitor.address
      ? { id: CHAR_VISITOR, owner: visitor.address }
      : null),
  plotOwner: (plot) => (plot === HOST_PLOT ? host.address : null),
  firstPlotOf: (address) => (address === host.address ? HOST_PLOT : null),
});
const tick = (ms = 400) => { clock += ms; };

async function walletSign(wallet, params) {
  const r = await signWebPresence(params, wallet);
  return { message: r.message, signatureHex: r.signatureHex };
}
async function join(wallet, characterId) {
  const session = await createEphemeralWebWallet();
  const ts = clock;
  const params = { action: 'join', character: characterId,
    address: wallet.address, session: session.address, ts };
  const signed = await walletSign(wallet, params);
  const res = presence.join({ characterId, address: wallet.address,
    sessionAddress: session.address, ts, ...signed });
  return { res, session };
}
async function move(session, token, seq, x, z) {
  tick();
  const ts = clock;
  const message = presenceMoveMessage({ session: session.address,
    seq, x, z, ts });
  const signatureHex = await session.signSchnorr(sha256(message));
  return presence.move({ token, seq, x, z, ts, message, signatureHex });
}

/* ---------- canonical texts agree across carriers ---------- */
{
  const joinP = { action: 'join', character: CHAR_HOST,
    address: host.address, session: visitor.address, ts: 123 };
  assert.equal(presenceMessageFor(joinP), presenceJoinMessage({
    character: CHAR_HOST, address: host.address,
    session: visitor.address, ts: 123 }), 'join text: wallet == canonical');
  const accP = { action: 'access', plot: HOST_PLOT, access: 'closed', ts: 5 };
  assert.equal(presenceMessageFor(accP), visitingAccessMessage({
    plot: HOST_PLOT, access: 'closed', ts: 5 }), 'access text agrees');
  const invP = { action: 'invite', plot: HOST_PLOT, guest: 'any',
    expiresAt: 999, nonce: 'c'.repeat(32), ts: 5 };
  assert.equal(presenceMessageFor(invP), visitingInviteMessage({
    plot: HOST_PLOT, guest: 'any', expiresAt: 999,
    nonce: 'c'.repeat(32), ts: 5 }), 'invite text agrees');
  const revP = { action: 'revoke', plot: HOST_PLOT,
    inviteNonce: 'c'.repeat(32), ts: 5 };
  assert.equal(presenceMessageFor(revP), visitingRevokeMessage({
    plot: HOST_PLOT, inviteNonce: 'c'.repeat(32), ts: 5 }),
    'revoke text agrees');
  const kickP = { action: 'kick', plot: HOST_PLOT,
    character: CHAR_VISITOR, ts: 5 };
  assert.equal(presenceMessageFor(kickP), visitingKickMessage({
    plot: HOST_PLOT, character: CHAR_VISITOR, ts: 5 }),
    'kick text agrees');
  const ghP = { action: 'ghost-join', address: host.address,
    session: visitor.address, ts: 123 };
  assert.equal(presenceMessageFor(ghP), presenceGhostJoinMessage({
    address: host.address, session: visitor.address, ts: 123 }),
    'ghost-join text: wallet == canonical');
  const gkP = { action: 'kick-guest', plot: HOST_PLOT,
    guest: visitor.address, ts: 5 };
  assert.equal(presenceMessageFor(gkP), visitingGuestKickMessage({
    plot: HOST_PLOT, guest: visitor.address, ts: 5 }),
    'kick-guest text agrees');
  const ui = readFileSync(new URL('../src/katlas-ui.js',
    import.meta.url), 'utf8');
  for (const lit of ['KATLAS PRESENCE JOIN v1',
      'KATLAS PRESENCE MOVE v1', 'KATLAS PRESENCE LEAVE v1',
      'KATLAS VISITING ACCESS v1', 'KATLAS VISITING INVITE v1',
      'KATLAS VISITING REVOKE v1', 'KATLAS VISITING KICK v1',
      'KATLAS PRESENCE GHOST JOIN v1',
      'KATLAS VISITING GUEST-KICK v1']) {
    assert.ok(ui.includes(lit), 'portal mirror carries ' + lit);
  }
  console.log('ok canonical texts: gateway == web wallet == portal mirror');
}

/* ---------- forged / unsigned joins reject ---------- */
{
  const session = await createEphemeralWebWallet();
  const ts = clock;
  const good = await walletSign(visitor, { action: 'join',
    character: CHAR_VISITOR, address: visitor.address,
    session: session.address, ts });
  const base = { characterId: CHAR_VISITOR, address: visitor.address,
    sessionAddress: session.address, ts };
  assert.equal(presence.join({ ...base, message: good.message,
    signatureHex: '0'.repeat(128) }).error, 'BAD_SIGNATURE',
    'garbage signature rejects');
  assert.equal(presence.join({ ...base,
    message: good.message.replace('chain:kat-testnet', 'chain:kat'),
    signatureHex: good.signatureHex }).error, 'BAD_MESSAGE',
    'tampered message rejects');
  const strangerMsg = presenceJoinMessage({ character: CHAR_VISITOR,
    address: visitor.address, session: session.address, ts });
  const strangerSig = await stranger.signSchnorr(sha256(strangerMsg));
  assert.equal(presence.join({ ...base, message: strangerMsg,
    signatureHex: strangerSig }).error,
    'BAD_SIGNATURE', 'a stranger cannot sign in as your citizen');
  const wrongOwner = await walletSign(visitor, { action: 'join',
    character: CHAR_HOST, address: visitor.address,
    session: session.address, ts });
  assert.equal(presence.join({ characterId: CHAR_HOST,
    address: visitor.address, sessionAddress: session.address,
    ts, ...wrongOwner }).error, 'NOT_CHARACTER_OWNER',
    'joining as a citizen you do not own rejects');
  assert.equal(presence.join({ characterId: 'f'.repeat(64) + 'i0',
    address: visitor.address, sessionAddress: session.address,
    ts, ...good }).error, 'CHARACTER_NOT_FOUND',
    'unknown character rejects');
  console.log('ok forged/unsigned/wrong-owner joins all reject');
}

/* ---------- the visiting story ---------- */
const H = await join(host, CHAR_HOST);
assert.equal(H.res.ok, true, 'host joins');
assert.equal(H.res.spawn.plot, HOST_PLOT, 'owner spawns at own plot');
assert.equal(H.res.spawn.atPlaza, false);
const V = await join(visitor, CHAR_VISITOR);
assert.equal(V.res.ok, true, 'visitor joins');
assert.deepEqual([V.res.spawn.x, V.res.spawn.z], [5000.5, 5000.5],
  'landless citizen spawns at the Genesis plaza');
assert.equal(presence.accessFor(HOST_PLOT).access,
  KATLAS_DEFAULT_ACCESS, 'unset plot defaults to OPEN');

/* visitor walks north into the host's OPEN plot */
let mv = await move(V.session, V.res.token, 1, 5000.5, 5001.5);
assert.equal(mv.ok, true);
assert.equal(mv.you.plot, HOST_PLOT, 'visitor entered the open plot');
assert.equal(mv.you.blocked, null);
assert.ok(mv.citizens.some((c) => c.characterId === CHAR_HOST
  && c.name === 'Host Hero'), 'visitor sees the host, named');
mv = await move(H.session, H.res.token, 1, 5000.5, 5001.5);
assert.ok(mv.citizens.some((c) => c.characterId === CHAR_VISITOR
  && c.name === 'Blaze Runner'), 'host sees the visitor, named');
assert.equal(presence.citizensInPlot(HOST_PLOT).length, 2,
  'both citizens stand on the plot');
console.log('ok open visit: both citizens see each other, names correct');

/* teleport attempt clamps to walk speed */
mv = await move(V.session, V.res.token, 2, 5100.5, 5100.5);
assert.equal(mv.ok, true);
const dist = Math.hypot(mv.you.x - 5000.5, mv.you.z - 5001.5);
assert.ok(dist <= 3.0 * 0.85 + 0.75 + 0.01 && dist < 10,
  'teleport clamped to walk speed (moved ' + dist.toFixed(2)
  + ' of 141 plots attempted)');
/* walk back (two heartbeats at walk speed) */
mv = await move(V.session, V.res.token, 3, 5000.5, 5001.5);
mv = await move(V.session, V.res.token, 4, 5000.5, 5001.5);
assert.equal(mv.you.plot, HOST_PLOT, 'visitor back on the plot');

/* replayed heartbeat rejects */
{
  const ts = clock;
  const message = presenceMoveMessage({ session: V.session.address,
    seq: 4, x: 5000.5, z: 5001.5, ts });
  const signatureHex = await V.session.signSchnorr(sha256(message));
  const replay = presence.move({ token: V.res.token, seq: 4,
    x: 5000.5, z: 5001.5, ts, message, signatureHex });
  assert.equal(replay.ok, false, 'replayed seq rejects');
  console.log('ok replay rejects; teleport clamps');
}

/* owner sets CLOSED -> visitor is put out and kept out */
{
  tick();
  const signed = await walletSign(host, { action: 'access',
    plot: HOST_PLOT, access: 'closed', owner: host.address, ts: clock });
  const set = presence.setAccess({ plot: HOST_PLOT,
    access: 'closed', ts: clock, ...signed });
  assert.equal(set.ok, true, 'owner set Closed');
  assert.equal(set.source, 'owner');
  mv = await move(V.session, V.res.token, 5, 5000.5, 5001.6);
  assert.ok(mv.you.blocked && mv.you.blocked.reason === 'closed',
    'visitor put out with the Closed reason');
  assert.notEqual(mv.you.plot, HOST_PLOT, 'visitor no longer inside');
  mv = await move(V.session, V.res.token, 6, 5000.5, 5001.5);
  assert.ok(mv.you.blocked && mv.you.blocked.plot === HOST_PLOT
    && mv.you.blocked.access === 'closed',
    'closed plot stops the visitor at its boundary');
  assert.notEqual(mv.you.plot, HOST_PLOT);
  console.log('ok Closed: visitor put out + kept out, reason named');
}

/* owner sets INVITE and issues a pass -> visitor enters */
let inviteNonce;
{
  tick();
  const signed = await walletSign(host, { action: 'access',
    plot: HOST_PLOT, access: 'invite', owner: host.address, ts: clock });
  assert.equal(presence.setAccess({ plot: HOST_PLOT,
    access: 'invite', ts: clock, ...signed }).ok, true, 'owner set Invite');
  mv = await move(V.session, V.res.token, 7, 5000.5, 5001.5);
  assert.ok(mv.you.blocked && mv.you.blocked.reason === 'invite',
    'invite-only plot stops an uninvited visitor');
  inviteNonce = 'd'.repeat(32);
  const expiresAt = clock + 3600000;
  const invSigned = await walletSign(host, { action: 'invite',
    plot: HOST_PLOT, guest: CHAR_VISITOR, expiresAt,
    nonce: inviteNonce, owner: host.address, ts: clock });
  const pass = { plot: HOST_PLOT, guest: CHAR_VISITOR, expiresAt,
    nonce: inviteNonce, ts: clock, ...invSigned };
  assert.equal(presence.registerInvite(pass).ok, true,
    'owner registers the invite');
  const strangerMsg = visitingInviteMessage({ plot: HOST_PLOT,
    guest: 'any', expiresAt, nonce: 'e'.repeat(32), ts: clock });
  const strangerSig = await stranger.signSchnorr(sha256(strangerMsg));
  assert.equal(presence.registerInvite({ plot: HOST_PLOT,
    guest: 'any', expiresAt, nonce: 'e'.repeat(32), ts: clock,
    message: strangerMsg, signatureHex: strangerSig }).error,
    'BAD_INVITE',
    'an invite not signed by the plot owner rejects');
  const entered = presence.enter({ token: V.res.token, invite: pass });
  assert.equal(entered.ok, true, 'visitor presents the invite');
  assert.equal(entered.allowed, true);
  mv = await move(V.session, V.res.token, 8, 5000.5, 5001.5);
  assert.equal(mv.you.plot, HOST_PLOT, 'invited visitor is inside');
  assert.equal(mv.you.blocked, null);
  console.log('ok Invite: pass issued, verified, visitor enters');
}

/* owner KICKS the visitor -> out, and the invite no longer helps */
{
  tick();
  const signed = await walletSign(host, { action: 'kick',
    plot: HOST_PLOT, character: CHAR_VISITOR,
    owner: host.address, ts: clock });
  assert.equal(presence.kick({ plot: HOST_PLOT,
    characterId: CHAR_VISITOR, ts: clock, ...signed }).ok, true,
    'owner kicks');
  mv = await move(V.session, V.res.token, 9, 5000.5, 5001.6);
  assert.ok(mv.you.blocked && mv.you.blocked.reason === 'kicked',
    'kicked visitor is put out with the reason');
  assert.equal(mv.you.kickedFrom, HOST_PLOT,
    'kick notice delivered to the visitor');
  mv = await move(V.session, V.res.token, 10, 5000.5, 5001.5);
  assert.ok(mv.you.blocked && mv.you.blocked.reason === 'kicked',
    'kick holds even with an invite grant');
  console.log('ok Kick: visitor out, notice delivered, kick holds');
}

/* revoke: a fresh invite dies when the owner revokes it */
{
  tick();
  const nonce2 = 'f'.repeat(32);
  const expiresAt = clock + 3600000;
  const invSigned = await walletSign(host, { action: 'invite',
    plot: HOST_PLOT, guest: 'any', expiresAt, nonce: nonce2,
    owner: host.address, ts: clock });
  const pass2 = { plot: HOST_PLOT, guest: 'any', expiresAt,
    nonce: nonce2, ts: clock, ...invSigned };
  assert.equal(presence.registerInvite(pass2).ok, true);
  const revSigned = await walletSign(host, { action: 'revoke',
    plot: HOST_PLOT, inviteNonce: nonce2, owner: host.address,
    ts: clock });
  assert.equal(presence.revoke({ plot: HOST_PLOT,
    inviteNonce: nonce2, ts: clock, ...revSigned }).ok, true,
    'owner revokes');
  const entered = presence.enter({ token: V.res.token, invite: pass2 });
  assert.equal(entered.error, 'INVITE_REVOKED',
    'revoked invite no longer admits');
  console.log('ok Revoke: revoked passes stop working');
}

/* leave drops the session */
{
  tick();
  const ts = clock;
  const seq = 2; /* host has moved once */
  const message = presenceLeaveMessage({ session: H.session.address,
    seq, ts });
  const signatureHex = await H.session.signSchnorr(sha256(message));
  const left = presence.leave({ token: H.res.token, seq, ts,
    message, signatureHex });
  assert.equal(left.ok, true, 'signed leave works');
  assert.equal(presence.count(), 1, 'only the visitor remains');
  console.log('ok leave: session dropped');
}

/* ---------- GUEST GHOST (DeWayn 2026-12-26 18:53) ----------
 * A wallet with no citizen walks as a Ghost ('Guest'), plaza
 * spawn, open plots only; citizens can never downgrade. The
 * host plot is Invite-only at this point and the citizen
 * visitor is kicked from it — the ghost arc runs against
 * exactly that state. */
const ghost = await createWebWalletFromPrivateKey(key(13));
async function ghostJoin(wallet) {
  const session = await createEphemeralWebWallet();
  const ts = clock;
  const signed = await walletSign(wallet, { action: 'ghost-join',
    address: wallet.address, session: session.address, ts });
  const res = presence.joinGhost({ address: wallet.address,
    sessionAddress: session.address, ts, ...signed });
  return { res, session };
}
{
  const session = await createEphemeralWebWallet();
  const ts = clock;
  const msg = presenceGhostJoinMessage({ address: ghost.address,
    session: session.address, ts });
  assert.equal(presence.joinGhost({ address: ghost.address,
    sessionAddress: session.address, ts, message: msg,
    signatureHex: '0'.repeat(128) }).error, 'BAD_SIGNATURE',
    'forged ghost join rejects');
  const downgrade = await ghostJoin(host);
  assert.equal(downgrade.res.error, 'HAS_CITIZEN',
    'citizen owner ghost join refuses (no downgrading)');
  console.log('ok ghost gates: forged rejects, citizen cannot downgrade');
}
const G = await ghostJoin(ghost);
assert.equal(G.res.ok, true, 'ghost joins');
assert.equal(G.res.you.kind, 'ghost');
assert.equal(G.res.you.name, 'Guest', 'ghost name is exactly Guest');
assert.deepEqual([G.res.spawn.x, G.res.spawn.z], [5000.5, 5000.5],
  'ghost always spawns at the Genesis plaza');
assert.equal(G.res.guestsHere, 1, 'one guest counted');
assert.equal(G.res.citizensHere, 1, 'citizens counted separately');

/* invite-only plot refuses the ghost; a pass is no use to it */
let gmv = await move(G.session, G.res.token, 1, 5000.5, 5001.5);
assert.ok(gmv.you.blocked && gmv.you.blocked.reason === 'invite',
  'ghost kept out of the invite-only plot');
assert.notEqual(gmv.you.plot, HOST_PLOT);
{
  const entered = presence.enter({ token: G.res.token,
    invite: { plot: HOST_PLOT, guest: 'any',
      expiresAt: clock + 3600000, nonce: 'a'.repeat(32),
      ts: clock, message: 'x', signatureHex: '0'.repeat(128) } });
  assert.equal(entered.error, 'INVITE_NOT_FOR_YOU',
    'ghost cannot present an invite pass');
  console.log('ok ghost at invite-only plot: refused, pass useless');
}

/* owner opens the plot -> ghost walks in beside the citizen */
{
  tick();
  const signed = await walletSign(host, { action: 'access',
    plot: HOST_PLOT, access: 'open', owner: host.address, ts: clock });
  assert.equal(presence.setAccess({ plot: HOST_PLOT,
    access: 'open', ts: clock, ...signed }).ok, true, 'owner reopens');
}
gmv = await move(G.session, G.res.token, 2, 5000.5, 5001.5);
assert.equal(gmv.you.plot, HOST_PLOT, 'ghost entered the open plot');
assert.ok(gmv.citizens.some((c) => c.characterId === CHAR_VISITOR
  && c.name === 'Blaze Runner'), 'ghost sees the citizen, named');
{
  const inPlot = presence.citizensInPlot(HOST_PLOT);
  const ge = inPlot.find((c) => c.kind === 'ghost');
  assert.ok(ge && ge.name === 'Guest' && ge.guest === ghost.address,
    'plot read lists the ghost as a Guest');
}
mv = await move(V.session, V.res.token, 11, 5000.5, 5001.4);
assert.ok(mv.citizens.some((c) => c.kind === 'ghost'
  && c.name === 'Guest' && c.guest === ghost.address),
  'citizen sees the ghost beside them, named Guest');
console.log('ok ghost visit: mutual visibility on the open plot');

/* owner kicks the ghost -> out, notice delivered, kick holds */
{
  tick();
  const signed = await walletSign(host, { action: 'kick-guest',
    plot: HOST_PLOT, guest: ghost.address,
    owner: host.address, ts: clock });
  assert.equal(presence.kickGuest({ plot: HOST_PLOT,
    guest: ghost.address, ts: clock, ...signed }).ok, true,
    'owner kicks the guest');
}
gmv = await move(G.session, G.res.token, 3, 5000.6, 5001.5);
assert.ok(gmv.you.blocked && gmv.you.blocked.reason === 'kicked',
  'kicked ghost is put out with the reason');
assert.equal(gmv.you.kickedFrom, HOST_PLOT,
  'guest-kick notice delivered');
gmv = await move(G.session, G.res.token, 4, 5000.5, 5001.5);
assert.ok(gmv.you.blocked && gmv.you.blocked.reason === 'kicked',
  'guest kick holds');
console.log('ok guest kick: ghost out, notice delivered, kick holds');

/* ghost leave drops the guest count */
{
  tick();
  const ts = clock;
  const seq = 5; /* ghost has moved four times */
  const message = presenceLeaveMessage({ session: G.session.address,
    seq, ts });
  const signatureHex = await G.session.signSchnorr(sha256(message));
  const left = presence.leave({ token: G.res.token, seq, ts,
    message, signatureHex });
  assert.equal(left.ok, true, 'signed ghost leave works');
  assert.equal(left.guestsHere, 0, 'no guests remain');
  assert.equal(left.citizensHere, 1, 'the citizen remains');
  console.log('ok ghost leave: guest count drops');
}

/* ghost model: hash distinct from every citizen in a sweep */
{
  const model = buildGhostModel();
  assert.ok(model.length > 40, 'ghost model has substance ('
    + model.length + ' blocks)');
  const gh = ghostModelHash();
  assert.match(gh, /^[0-9a-f]{8}$/);
  const base = {};
  for (const layer of KATLAS_CHAR_LAYERS) {
    base[layer.key] = layer.options[0].id;
  }
  const seen = new Set();
  const check = (spec) => {
    const h = characterModelHash(spec);
    assert.ok(h && h !== gh,
      'citizen model hash never equals the ghost hash');
    seen.add(h);
  };
  for (const layer of KATLAS_CHAR_LAYERS) {
    for (const opt of layer.options) {
      check({ ...base, [layer.key]: opt.id });
    }
  }
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  for (let i = 0; i < 300; i++) {
    const spec = {};
    for (const layer of KATLAS_CHAR_LAYERS) {
      spec[layer.key] = layer.options[rnd() % layer.options.length].id;
    }
    check(spec);
  }
  assert.ok(seen.size > 200, 'sweep covered ' + seen.size
    + ' distinct citizen models');
  console.log('ok ghost model: hash distinct across the citizen sweep');
}

console.log('PASS katlas-presence');
