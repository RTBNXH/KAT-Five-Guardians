/* FORGE in-browser compression tests (2026-12-26).
   Pure engines run for real: SVG minify, WAV plan + encode, GLB
   process/validate, image + video ladder math. The image raster
   step uses a documented lossy-codec SIMULATION (box-average
   downscale + blur + posterize + PNG re-encode in pure JS) because
   Node has no canvas/WebP encoder — the production ladder driver,
   step order, stop-at-first-fit and size accounting are the real
   code under test. The browser canvas encode path and the video
   MediaRecorder transcode are NOT exercised here (no DOM/canvas/
   MediaRecorder in the harness) — video is math-only, as labelled. */
import assert from 'node:assert';
import zlib from 'node:zlib';
import {
  FC_TARGET, fcClassify, fcMinifySvg, fcMinifyJson, fcMinifyObj,
  fcValidateGlb, fcProcessGlb, fcWavSize, fcEncodeWav, fcAudioPlan,
  fcImageSteps, fcRunImageLadder, fcVideoSteps, fcVideoEstimate,
  fcPickVideoStep
} from '../src/forge-compress.js';

assert.equal(fcClassify('a.png', ''), 'image');
assert.equal(fcClassify('a.svg', ''), 'svg');
assert.equal(fcClassify('a.mp3', ''), 'audio');
assert.equal(fcClassify('a.mp4', ''), 'video');
assert.equal(fcClassify('a.glb', ''), 'model');
assert.equal(fcClassify('a.html', ''), 'text');

/* ---- minimal PNG codec (fixture + decode verification) ---- */
const CRC_T = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  CRC_T[n] = c;
}
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_T[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))]);
}
function decodePNG(buf) {
  assert.equal(buf.readUInt32BE(0), 0x89504E47, 'PNG magic');
  let off = 8, w = 0, h = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IHDR') {
      w = buf.readUInt32BE(off + 8); h = buf.readUInt32BE(off + 12);
      assert.equal(buf[off + 16], 8); assert.equal(buf[off + 17], 6);
    } else if (type === 'IDAT') {
      idat.push(buf.subarray(off + 8, off + 8 + len));
    }
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = 1 + w * 4;
  const out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(w * 4);
  for (let y = 0; y < h; y++) {
    const row = raw.subarray(y * stride, (y + 1) * stride);
    const filt = row[0];
    const cur = Buffer.from(row.subarray(1));
    for (let i = 0; i < cur.length; i++) {
      const a = i >= 4 ? cur[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      if (filt === 1) cur[i] = (cur[i] + a) & 0xFF;
      else if (filt === 2) cur[i] = (cur[i] + b) & 0xFF;
      else if (filt === 3) cur[i] = (cur[i] + ((a + b) >> 1)) & 0xFF;
      else if (filt === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b),
          pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        cur[i] = (cur[i] + pr) & 0xFF;
      }
    }
    cur.copy(out, y * w * 4);
    prev = cur;
  }
  return { width: w, height: h, rgba: out };
}

/* ---- IMAGE: oversized noisy PNG -> ladder -> fits + decodable ---- */
const W = 640, H = 480;
const rgba = Buffer.alloc(W * H * 4);
let seed = 42;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4;
  rgba[i] = Math.max(0, Math.min(255, Math.round(
    128 + 90 * Math.sin(x / 37) + 40 * Math.cos(y / 23) + (rnd() * 36 - 18))));
  rgba[i + 1] = Math.max(0, Math.min(255, Math.round(
    110 + 80 * Math.cos(x / 51) + (rnd() * 36 - 18))));
  rgba[i + 2] = Math.max(0, Math.min(255, Math.round(
    90 + 70 * Math.sin((x + y) / 29) + (rnd() * 36 - 18))));
  rgba[i + 3] = 255;
}
const fixturePng = encodePNG(W, H, rgba);
assert.ok(fixturePng.length > 200000,
  'fixture PNG oversized: ' + fixturePng.length);
function simEncode(step) {
  let w = W, h = H, src = rgba;
  if (step.maxDim && Math.max(w, h) > step.maxDim) {
    const s = step.maxDim / Math.max(w, h);
    const NW = Math.round(w * s), NH = Math.round(h * s);
    const out = Buffer.alloc(NW * NH * 4);
    const bs = Math.max(1, Math.round(1 / s));
    for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      const x0 = Math.floor(x / s), y0 = Math.floor(y / s);
      for (let dy = 0; dy < bs; dy++) for (let dx = 0; dx < bs; dx++) {
        const xx = Math.min(w - 1, x0 + dx), yy = Math.min(h - 1, y0 + dy);
        const p = (yy * w + xx) * 4;
        r += src[p]; g += src[p + 1]; b += src[p + 2]; n++;
      }
      const o = (y * NW + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
      out[o + 3] = 255;
    }
    w = NW; h = NH; src = out;
  }
  if (step.quality < 0.8) {
    const bl = Buffer.from(src);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const p = (yy * w + xx) * 4;
        r += src[p]; g += src[p + 1]; b += src[p + 2]; n++;
      }
      bl[o] = r / n; bl[o + 1] = g / n; bl[o + 2] = b / n; bl[o + 3] = 255;
    }
    src = bl;
  }
  const levels = Math.max(2, Math.round(2 + step.quality * 26));
  const q = Buffer.from(src);
  for (let i = 0; i < q.length; i += 4) for (let c = 0; c < 3; c++) {
    q[i + c] = Math.round(
      Math.round(q[i + c] / 255 * (levels - 1)) / (levels - 1) * 255);
  }
  const out = encodePNG(w, h, q);
  return { size: out.length, bytes: out };
}
const ladder = await fcRunImageLadder(fcImageSteps(), 0, simEncode);
assert.ok(ladder.fit, 'image ladder found a fit');
assert.ok(ladder.best.size <= FC_TARGET,
  'compressed PNG <= 60,000: ' + ladder.best.size);
assert.ok(ladder.best.stepIndex > 0, 'ladder walked past first step');
const decoded = decodePNG(Buffer.from(ladder.best.bytes));
assert.ok(decoded.width <= W && decoded.height <= H,
  'compressed PNG decodes: ' + decoded.width + 'x' + decoded.height);
assert.equal(decoded.rgba.length, decoded.width * decoded.height * 4);
/* ladder driver semantics: stop at first fit, resume for harder */
const scripted = [90000, 70000, 55000, 40000];
let calls = 0;
const run1 = await fcRunImageLadder(
  [{}, {}, {}, {}], 0, () => ({ size: scripted[calls++] }));
assert.equal(run1.fit, true); assert.equal(run1.best.size, 55000);
assert.equal(calls, 3, 'stopped at first fit');
const run2 = await fcRunImageLadder(
  [{}, {}, {}, {}], run1.nextStep, () => ({ size: scripted[calls++] }));
assert.equal(run2.best.size, 40000, 'try-harder resumed and improved');

/* ---- AUDIO: 5s 44.1k stereo WAV fixture -> plan -> encode ---- */
function stereoWavFixture(seconds, rate) {
  const frames = Math.floor(seconds * rate);
  const dataBytes = frames * 2 * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  let sd = 7;
  for (let i = 0; i < frames * 2; i++) {
    sd = (sd * 1103515245 + 12345) & 0x7fffffff;
    buf.writeInt16LE(Math.round((sd / 0x7fffffff - 0.5) * 60000), 44 + i * 2);
  }
  return buf;
}
const wavFixture = stereoWavFixture(5, 44100);
assert.ok(wavFixture.length > 800000, 'WAV fixture oversized');
const plan = fcAudioPlan(5, FC_TARGET);
assert.equal(plan.fit, 5, 'first fitting step is 11025 Hz 8-bit');
assert.equal(plan.steps[plan.fit].bytes, 55169);
assert.equal(fcWavSize(11025, 8, 55125), 55169);
const mono = new Float32Array(55125);
for (let i = 0; i < mono.length; i++) mono[i] = Math.sin(i / 9) * 0.6;
const wavOut = fcEncodeWav(mono, 11025, 8);
assert.equal(wavOut.length, plan.steps[plan.fit].bytes,
  'encoded WAV size matches plan exactly');
assert.ok(wavOut.length <= FC_TARGET);
const wdv = new DataView(wavOut.buffer);
assert.equal(String.fromCharCode(...wavOut.slice(0, 4)), 'RIFF');
assert.equal(wdv.getUint32(24, true), 11025, 'WAV header rate');
assert.equal(wdv.getUint16(34, true), 8, 'WAV header bits');
assert.equal(wdv.getUint32(40, true), 55125, 'WAV data frames');
assert.equal(55125 / 11025, 5, 'duration preserved at 5s');
const planLong = fcAudioPlan(180, FC_TARGET);
assert.equal(planLong.fit, -1, '3-minute audio cannot fit untrimmed');
assert.ok(planLong.trim.bytes <= FC_TARGET, 'trim option fits');
assert.equal(planLong.trim.seconds, 5);

/* ---- SVG: bloated -> minified fits, same viewBox, well-formed ---- */
let svgBody = '';
for (let i = 0; i < 60; i++) {
  svgBody += '<rect x="' + (i * 10) + '.123456789" y="20.987654321" ' +
    'width="80.111111" height="40.222222" fill="#f5a623"/>\n';
}
const bloatedSvg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<svg xmlns="http://www.w3.org/2000/svg" ' +
  'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ' +
  'viewBox="0 0 640 480">\n<!-- editor comment -->\n'.repeat(1) +
  ('<!-- ' + 'padding comment '.repeat(30) + '-->\n').repeat(120) +
  '<metadata><rdf>editor cruft</rdf></metadata>\n' +
  '<defs><linearGradient id="unused1"><stop offset="0" ' +
  'stop-color="#ffffff"/></linearGradient></defs>\n' +
  svgBody + '</svg>';
assert.ok(bloatedSvg.length > 60000,
  'SVG fixture oversized: ' + bloatedSvg.length);
const minSvg = fcMinifySvg(bloatedSvg);
assert.ok(minSvg.after <= FC_TARGET,
  'minified SVG fits: ' + minSvg.after);
assert.ok(minSvg.text.includes('viewBox="0 0 640 480"'),
  'viewBox preserved');
assert.ok(!minSvg.text.includes('unused1'), 'unused def dropped');
assert.ok(!minSvg.text.includes('metadata'), 'metadata stripped');
/* tiny well-formedness check: balanced tags */
{
  const stack = [];
  const tags = minSvg.text.match(/<\/?[a-zA-Z][^>]*?>/g) || [];
  for (const t of tags) {
    if (t.endsWith('/>') || t.startsWith('<?')) continue;
    if (t.startsWith('</')) {
      const name = t.slice(2, -1).split(/\s/)[0];
      assert.equal(stack.pop(), name, 'tag balance at ' + t);
    } else {
      stack.push(t.slice(1).split(/[\s>]/)[0]);
    }
  }
  assert.equal(stack.length, 0, 'all SVG tags closed');
}

/* ---- GLB: sample -> processed still valid, length exact ---- */
function sampleGlb() {
  const json = JSON.stringify({
    asset: { version: '2.0', generator: 'forge-compress-test' },
    scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: []
  }, null, 2);
  const jb = Buffer.from(json, 'utf8');
  const pad = (4 - (jb.length % 4)) % 4;
  const bin = Buffer.alloc(1000, 7);
  const total = 12 + 8 + jb.length + pad + 8 + bin.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jb.length + pad, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jb.copy(out, 20);
  for (let i = 0; i < pad; i++) out[20 + jb.length + i] = 0x20;
  const binOff = 20 + jb.length + pad;
  out.writeUInt32LE(bin.length, binOff);
  out.writeUInt32LE(0x004e4942, binOff + 4);
  bin.copy(out, binOff + 8);
  return out;
}
const glb = sampleGlb();
assert.equal(fcValidateGlb(glb).ok, true, 'fixture GLB valid');
const glbOut = fcProcessGlb(new Uint8Array(glb));
assert.ok(!glbOut.error, 'GLB processed: ' + (glbOut.error || ''));
assert.ok(glbOut.after < glbOut.before, 'GLB shrank');
const glbCheck = fcValidateGlb(glbOut.bytes);
assert.equal(glbCheck.ok, true, 'processed GLB still valid');
assert.equal(glbCheck.length, glbOut.bytes.length,
  'GLB length field == actual bytes');
assert.equal(fcProcessGlb(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9,
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])).error !== undefined,
  true, 'corrupt GLB rejected, untouched');

/* ---- TEXT/OBJ minify sanity ---- */
assert.equal(fcMinifyJson('{ "a": 1,  "b": [1, 2] }').text,
  '{"a":1,"b":[1,2]}');
const objOut = fcMinifyObj('# comment\nv 1.23456789 2.00000001 3.5\n' +
  'vn 0.577350269 0.577350269 0.577350269\nf 1//1 2//1 3//1\n');
assert.ok(!objOut.text.includes('# comment'), 'OBJ comments stripped');
assert.ok(objOut.text.includes('vn 0.57735'), 'OBJ normals kept, rounded');

/* ---- VIDEO ladder math (transcode itself NOT run in harness) ---- */
const vsteps = fcVideoSteps();
assert.equal(vsteps.length, 6);
for (let i = 1; i < vsteps.length; i++)
  assert.ok(fcVideoEstimate(10, vsteps[i].vbps) <
    fcVideoEstimate(10, vsteps[i - 1].vbps),
    'video estimates shrink down the ladder');
assert.equal(fcVideoEstimate(2, 150000), 53500);
assert.equal(fcPickVideoStep(2, FC_TARGET), 5,
  'short clip picks the first step whose estimate fits');
assert.equal(fcPickVideoStep(600, FC_TARGET), 5,
  'long clip falls to the last step (honest: may still not fit)');

console.log('forge-compress: image ladder (simulated raster) + WAV ' +
  'plan/encode exact + SVG minify + GLB roundtrip + video math PASS');
