import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createWebWalletFromMnemonic, createWebWalletFromPrivateKey,
  createWebWalletDual, resolveWebWalletMnemonic,
  generateMnemonic, validateMnemonic, parsePrivateKeyInput,
  encryptWebVault, decryptWebVault, signWebForge, signWebTransfer,
  FORGE_FEE_RECIPIENT } from '../src/web-wallet.js';
const phrase = 'abandon '.repeat(11) + 'about';
const w = await createWebWalletFromMnemonic(phrase);
/* Primary testnet coin 1 (Paper Wallet spec) known vector. */
assert.equal(w.address, 'tkat1p8wpt9v4frpf3tkn0srd97pksgsxc5hs52lafxwru9kgeephvs7rqjluzml');
assert.equal(w.coinType, 1); assert.equal(w.derivationPath, "m/86'/1'/0'/0/0");
assert.equal(w.legacy, false);
/* Legacy 3001 known vector = pre-unification web wallet address. */
const wLegacy = await createWebWalletFromMnemonic(phrase, '', 3001);
assert.equal(wLegacy.address, 'tkat1p7rljyt78cmevxwy7ewv4sv2ntfdefrhngmp924upxjmas2v5c6jsr0ff6s');
assert.equal(wLegacy.legacy, true);
await assert.rejects(createWebWalletFromMnemonic(phrase, '', 0), /BAD_COIN_TYPE/);
/* Dual + stored-address resolution: legacy stored wallet unchanged. */
const dual = await createWebWalletDual(phrase);
assert.equal(dual.primary.address, w.address);
assert.equal(dual.legacy.address, wLegacy.address);
const rLegacy = await resolveWebWalletMnemonic(phrase, { storedAddress: wLegacy.address });
assert.equal(rLegacy.signer.address, wLegacy.address); assert.equal(rLegacy.legacy, true);
assert.equal(rLegacy.matchedStored, true); rLegacy.signer.destroy(); rLegacy.other.destroy();
const rNew = await resolveWebWalletMnemonic(phrase, {});
assert.equal(rNew.signer.address, w.address); rNew.signer.destroy(); rNew.other.destroy();
await assert.rejects(resolveWebWalletMnemonic(phrase, { storedAddress: 'tkat1pqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' }), /VAULT_ADDRESS_MISMATCH/);
/* Paper Wallet roundtrip: extract offline core, same seed -> same coin-1 tkat1. */
const paperHtml = readFileSync(new URL('../website/paper-wallet.html', import.meta.url), 'utf8');
const coreStart = paperHtml.indexOf('/* KAT PAPER WALLET CORE');
const coreEnd = paperHtml.indexOf('</script>', coreStart);
assert.ok(coreStart > 0 && coreEnd > coreStart);
const paperModule = { exports: {} };
new Function('module', 'exports', paperHtml.slice(coreStart, coreEnd))(paperModule, paperModule.exports);
const paper = await paperModule.exports.pwDerive(phrase, 'testnet');
assert.equal(paper.coinType, 1); assert.equal(paper.path, "m/86'/1'/0'/0/0");
assert.equal(paper.address, w.address, 'paper -> web import same tkat1 coin1');
const paperMain = await paperModule.exports.pwDerive(phrase, 'mainnet');
assert.equal(paperMain.coinType, 3001); assert.ok(paperMain.address.startsWith('kat1p'));
assert.ok(await validateMnemonic(await generateMnemonic(128)));
assert.ok(!(await validateMnemonic('abandon '.repeat(12))));
const priv = await parsePrivateKeyInput('11'.repeat(32));
const w2 = await createWebWalletFromPrivateKey(priv); priv.fill(0);
assert.ok(w2.address.startsWith('tkat1p'));
const blob = await encryptWebVault('password123', { kind: 'bip39', mnemonic: phrase });
assert.ok(!JSON.stringify(blob).includes('abandon'));
assert.equal((await decryptWebVault('password123', blob)).mnemonic, phrase);
await assert.rejects(decryptWebVault('wrong-password', blob), /VAULT_UNLOCK_FAILED/);
const base = { version: 2, chainId: 'kat-testnet', sighashType: 0,
  nonce: '00'.repeat(16), expiresAt: Date.now() + 60000,
  inputs: [{ txid: 'aa'.repeat(32), vout: 0, amountSat: 1000000, address: w.address }] };
const etch = await signWebForge({ ...base,
  forge: { action: 'etch', phase: 'etch', name: 'TEST', destination: w.address },
  outputs: [{ role: 'opreturn', amountSat: 0, dataHex: '6a5d00' },
    { role: 'destination', address: w.address, amountSat: 330 },
    { role: 'forge-fee', address: FORGE_FEE_RECIPIENT, amountSat: 100000 },
    { role: 'change', address: w.address, amountSat: 899000 }],
  feeSat: 670 }, w);
assert.equal(etch.phase, 'etch'); assert.match(etch.txid, /^[0-9a-f]{64}$/);
const payload = new TextEncoder().encode('hello kat');
const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', payload))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');
const forgeMeta = (phase) => ({ action: 'inscribe', phase,
  contentType: 'text/plain', contentHash: hash, destination: w.address,
  payloadBase64: btoa('hello kat'), payloadBytes: payload.length,
  postageSat: 330, feeRateSatPerVb: 1, serviceFeeSat: 45000,
  serviceFeeRecipient: FORGE_FEE_RECIPIENT });
const commit = await signWebForge({ ...base, forge: forgeMeta('commit'),
  outputs: [{ role: 'commit', amountSat: 500 },
    { role: 'forge-fee', address: FORGE_FEE_RECIPIENT, amountSat: 45000 },
    { role: 'change', address: w.address, amountSat: 954000 }],
  feeSat: 500 }, w);
assert.equal(commit.phase, 'commit'); assert.ok(commit.commitAddress.startsWith('tkat1p'));
const reveal = await signWebForge({ ...base, forge: forgeMeta('reveal'),
  inputs: [{ txid: commit.txid, vout: commit.commitVout, amountSat: 500,
    address: commit.commitAddress }],
  outputs: [{ role: 'destination', address: w.address, amountSat: 330 }],
  feeSat: 170 }, w);
assert.equal(reveal.inscriptionId, reveal.txid + 'i0');
/* Domain site fee: extraServiceFeeSat exactly 8 KAT whitelisted,
   fee output = 5000*bytes + 800,000,000; other extras rejected. */
const siteCommit = await signWebForge({ ...base,
  inputs: [{ txid: 'bb'.repeat(32), vout: 0,
    amountSat: 900000000, address: w.address }],
  forge: { ...forgeMeta('commit'), extraServiceFeeSat: 800000000,
    serviceFeeSat: 45000 + 800000000 },
  outputs: [{ role: 'commit', amountSat: 500 },
    { role: 'forge-fee', address: FORGE_FEE_RECIPIENT,
      amountSat: 45000 + 800000000 },
    { role: 'change', address: w.address, amountSat: 99954000 }],
  feeSat: 500 }, w);
assert.equal(siteCommit.phase, 'commit');
await assert.rejects(signWebForge({ ...base,
  forge: { ...forgeMeta('commit'), extraServiceFeeSat: 12345 },
  outputs: [{ role: 'commit', amountSat: 500 },
    { role: 'forge-fee', address: FORGE_FEE_RECIPIENT,
      amountSat: 45000 + 12345 },
    { role: 'change', address: w.address, amountSat: 941655 }],
  feeSat: 500 }, w), /FORGE_COMMIT_OUTPUTS_MISMATCH/);

/* Regression: envelope script must push the 32-byte internal key
   (0x20 prefix) before OP_CHECKSIG, matching the extension wallet;
   a bare key makes the reveal script unparseable/unspendable. */
assert.ok(reveal.txHex.includes('20' + w.internalKeyHex + 'ac0063'),
  'reveal script missing 0x20 key push');
await assert.rejects(signWebForge({ ...base, chainId: 'kat-mainnet',
  forge: { action: 'mint', phase: 'mint', destination: w.address },
  outputs: [], feeSat: 0 }, w), /FORGE_BAD_PACKET/);
/* Regression 2026-12-25: 40,409-byte domain-site reveal signs
   (killah.kat v1 size); failure was gateway Caddy 64KB body limit
   on broadcast, not signing. Reveal txHex body must exceed 64KB,
   proving the gateway limit had to rise. */
{
  const siteData = 'x'.repeat(38908);
  const bigPayload = new TextEncoder().encode(JSON.stringify({
    p: 'kat-domain', op: 'site', name: 'killah.kat',
    records: { site: { contentType: 'text/html', data: siteData, version: 1 } } }));
  assert.ok(bigPayload.length > 39000);
  const bigHash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bigPayload))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  let bin = '';
  for (let i = 0; i < bigPayload.length; i += 32768)
    bin += String.fromCharCode.apply(null, bigPayload.subarray(i, i + 32768));
  const bigMeta = (phase) => ({ action: 'inscribe', phase,
    contentType: 'application/json', contentHash: bigHash, destination: w.address,
    payloadBase64: btoa(bin), payloadBytes: bigPayload.length,
    postageSat: 330, feeRateSatPerVb: 1,
    serviceFeeSat: 5000 * bigPayload.length + 800000000,
    extraServiceFeeSat: 800000000, serviceFeeRecipient: FORGE_FEE_RECIPIENT,
    name: 'Publish killah.kat v1' });
  const bigCommit = await signWebForge({ ...base,
    inputs: [{ txid: 'cc'.repeat(32), vout: 0, amountSat: 2000000000, address: w.address }],
    forge: bigMeta('commit'),
    outputs: [{ role: 'commit', amountSat: 10627 },
      { role: 'forge-fee', address: FORGE_FEE_RECIPIENT,
        amountSat: 5000 * bigPayload.length + 800000000 },
      { role: 'change', address: w.address,
        amountSat: 2000000000 - 10627 - (5000 * bigPayload.length + 800000000) - 197 }],
    feeSat: 197 }, w);
  const bigReveal = await signWebForge({ ...base,
    inputs: [{ txid: bigCommit.txid, vout: 0, amountSat: 10627,
      address: bigCommit.commitAddress }],
    forge: bigMeta('reveal'),
    outputs: [{ role: 'destination', address: w.address, amountSat: 330 }],
    feeSat: 10297 }, w);
  assert.equal(bigReveal.inscriptionId, bigReveal.txid + 'i0');
  assert.ok(bigReveal.txHex.length + 12 > 64000,
    'reveal broadcast body exceeds old 64KB Caddy limit');
}
console.log('web-wallet PASS', w.address);

// Market list/buy/cancel via built-in web wallet (seller sets price,
// buyer pays +1.5%): inscription + rune, tamper fails closed.
const { signWebMarket } = await import('../src/web-wallet.js');
const seller = w, buyer = w2;
const priceSat = 10000000, feeSat = 150000;
const asset = { kind: 'inscription', id: 'ab'.repeat(32) + 'i0',
  txid: 'ab'.repeat(32), vout: 0, amountSat: 330 };
const listed = await signWebMarket({ action: 'list', asset,
  seller: seller.address, priceSat, marketFeeSat: feeSat,
  listingExpiresAt: Date.now() + 86400000,
  psbt: { sighashType: 0x83, feeSat: 0, inputs: [
    { role: 'dummy-placeholder', txid: '0'.repeat(64), vout: 4294967295, amountSat: 0 },
    { role: 'asset', txid: asset.txid, vout: 0, amountSat: 330,
      address: seller.address, sighashType: 0x83, inscribed: true }],
    outputs: [
      { role: 'asset', address: seller.address, amountSat: 330 },
      { role: 'seller-payment', address: seller.address, amountSat: priceSat },
      { role: 'market-fee', address: FORGE_FEE_RECIPIENT, amountSat: feeSat }] } }, seller);
assert.match(listed.sellerSigHex, /^[0-9a-f]{128}$/);
assert.ok(listed.signedPsbtBase64.length > 100);
const buyInputs = [
  { role: 'dummy', txid: 'cd'.repeat(32), vout: 1, amountSat: 10000, address: buyer.address },
  { role: 'asset', txid: asset.txid, vout: 0, amountSat: 330,
    address: seller.address, sighashType: 0x83, inscribed: true },
  { role: 'payment', txid: 'ef'.repeat(32), vout: 0, amountSat: 20000000, address: buyer.address }];
const buyOutputs = [
  { role: 'asset', address: buyer.address, amountSat: 10330 },
  { role: 'seller-payment', address: seller.address, amountSat: priceSat },
  { role: 'market-fee', address: FORGE_FEE_RECIPIENT, amountSat: feeSat },
  { role: 'change', address: buyer.address, amountSat: 0 }];
// exact network fee at 1 sat/vB: vsize 3-in/4-out = ceil((4+1+123+1+4+4*43)*4 + (2+66+67+66))/4
const vsize = Math.ceil(((4 + 1 + 123 + 1 + 4 + 172) * 4 + 201) / 4);
buyOutputs[3].amountSat = 10000 + 330 + 20000000 - 10330 - priceSat - feeSat - vsize;
const bought = await signWebMarket({ action: 'buy', asset,
  seller: seller.address, buyer: buyer.address, priceSat, marketFeeSat: feeSat,
  listingExpiresAt: Date.now() + 86400000, listingId: 'aa'.repeat(16),
  sellerSigHex: listed.sellerSigHex, feeRateSatPerVb: 1,
  psbt: { sighashType: 0, feeSat: vsize, inputs: buyInputs, outputs: buyOutputs } }, buyer);
assert.match(bought.txid, /^[0-9a-f]{64}$/); assert.ok(bought.txHex.includes(listed.sellerSigHex + '83'));
await assert.rejects(signWebMarket({ action: 'buy', asset,
  seller: seller.address, buyer: buyer.address, priceSat: priceSat + 1,
  marketFeeSat: feeSat, listingExpiresAt: Date.now() + 86400000,
  sellerSigHex: listed.sellerSigHex, feeRateSatPerVb: 1,
  psbt: { feeSat: vsize, inputs: buyInputs, outputs: buyOutputs } }, buyer),
  /PSBT_BAD_MARKET|SELLER_SIG/);
const cancelled = await signWebMarket({ action: 'cancel', asset,
  seller: seller.address, priceSat, marketFeeSat: feeSat,
  listingId: 'aa'.repeat(16), nonce: 'bb'.repeat(16),
  expiresAt: Date.now() + 300000 }, seller);
assert.match(cancelled.signatureHex, /^[0-9a-f]{128}$/);
assert.ok(cancelled.message.startsWith('KATORDINALS MARKET CANCEL v1'));
console.log('web-wallet market list/buy/cancel PASS');

/* Tag-5 rune-logo metadata + rune send (2026-12-22): envelope
   carries declaration, gateway parser reads it; rune-send packet
   v5 signs only exact edict/pointer outputs, tamper fails closed. */
{
  const { parseInscriptionEnvelopesDetailed } =
    await import('../tools/testnet-gateway.mjs');
  const { signWebRuneSend, runeSendRunestoneHex } =
    await import('../src/web-wallet.js');
  const meta = new TextEncoder().encode(
    JSON.stringify({ kind: 'rune-logo', rune: 'TEST•LOGO' }));
  const metaHash = [...new Uint8Array(
    await crypto.subtle.digest('SHA-256', meta))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const metaMeta = (phase) => ({ ...forgeMeta(phase),
    metadataBase64: btoa(String.fromCharCode(...meta)),
    metadataBytes: meta.length, metadataHash: metaHash,
    logoRune: 'TEST•LOGO' });
  const c2 = await signWebForge({ ...base, forge: metaMeta('commit'),
    outputs: [{ role: 'commit', amountSat: 600 },
      { role: 'forge-fee', address: FORGE_FEE_RECIPIENT, amountSat: 45000 },
      { role: 'change', address: w.address, amountSat: 953900 }],
    feeSat: 500 }, w);
  assert.notEqual(c2.commitAddress, commit.commitAddress,
    'tag-5 metadata changes commit address');
  const r2 = await signWebForge({ ...base, forge: metaMeta('reveal'),
    inputs: [{ txid: c2.txid, vout: c2.commitVout, amountSat: 600,
      address: c2.commitAddress }],
    outputs: [{ role: 'destination', address: w.address, amountSat: 330 }],
    feeSat: 270 }, w);
  // Extract witness script: find envelope in txHex via gateway parser
  // over the whole tx is not valid; locate script by ord marker and
  // parse from key push. Simpler: metadata bytes + OP_5 present.
  const metaHex = [...meta].map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.ok(r2.txHex.includes('55' + meta.length.toString(16).padStart(2, '0')
    + metaHex), 'reveal carries OP_5 + declaration');
  const scriptHex = r2.txHex.slice(
    r2.txHex.indexOf('20' + w.internalKeyHex + 'ac0063'));
  const env = parseInscriptionEnvelopesDetailed(scriptHex).envelopes[0];
  assert.ok(env, 'gateway parser reads tag-5 envelope');
  assert.deepEqual(JSON.parse(env.metadata.toString('utf8')),
    { kind: 'rune-logo', rune: 'TEST•LOGO' });
  assert.equal(env.content.toString('utf8'), 'hello kat');
  await assert.rejects(signWebForge({ ...base,
    forge: { ...metaMeta('commit'), metadataHash: '00'.repeat(32) },
    outputs: [{ role: 'commit', amountSat: 600 },
      { role: 'forge-fee', address: FORGE_FEE_RECIPIENT, amountSat: 45000 },
      { role: 'change', address: w.address, amountSat: 953900 }],
    feeSat: 500 }, w), /INSCRIPTION_METADATA_MISMATCH/);

  const dest = w2.address;
  const packet = { version: 5, chainId: 'kat-testnet', sighashType: 0,
    nonce: '11'.repeat(16), expiresAt: Date.now() + 60000,
    runeSend: { runeId: '240:1', name: 'TEST', amount: '40',
      destination: dest },
    inputs: [
      { txid: 'aa'.repeat(32), vout: 1, amountSat: 330,
        address: w.address, runeAmount: '100' },
      { txid: 'bb'.repeat(32), vout: 0, amountSat: 100000,
        address: w.address, runeAmount: '0' }],
    outputs: [
      { role: 'opreturn', amountSat: 0,
        dataHex: runeSendRunestoneHex('240:1', '40') },
      { role: 'destination', address: dest, amountSat: 330 },
      { role: 'rune-change', address: w.address, amountSat: 330 },
      { role: 'change', address: w.address, amountSat: 99000 }],
    feeSat: 670 };
  const sent = await signWebRuneSend(packet, w);
  assert.equal(sent.phase, 'rune-send');
  assert.equal(sent.runeChangeAmount, '60');
  const { decipherRunestone } = await import('../src/runestone.js');
  const stone = decipherRunestone([packet.outputs[0].dataHex, '5120' + '00'.repeat(32), '5120' + '11'.repeat(32)]);
  assert.equal(stone.pointer, 2);
  assert.equal(stone.edicts[0].amount, 40n);
  assert.equal(stone.edicts[0].output, 1);
  await assert.rejects(signWebRuneSend({ ...packet,
    runeSend: { ...packet.runeSend, amount: '41' } }, w),
    /RUNE_SEND_BAD_OUTPUTS/);
  await assert.rejects(signWebRuneSend({ ...packet,
    inputs: packet.inputs.map((i) => ({ ...i, runeAmount: '0' })) }, w),
    /RUNE_SEND_INSUFFICIENT_RUNES/);
  await assert.rejects(signWebRuneSend({ ...packet, feeSat: 671 }, w),
    /RUNE_SEND_FEE_MISMATCH/);
  console.log('web-wallet tag5 logo + rune-send PASS');
}
