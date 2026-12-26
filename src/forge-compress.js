// FORGE in-browser compression (2026-12-26, DeWayn): when an upload
// exceeds the FORGE size target, offer to compress it client-side to
// fit instead of failing. Single source: tools/build-website.mjs
// embeds this file (minus `export`) into the portal; tests import it
// directly. Vanilla JS only, no external libraries, no network.
// Honesty rules: lossy results are labelled lossy, quality settings
// are reported exactly, a type change (SVG -> WebP, MP3 -> WAV) is
// labelled a type change, and anything that cannot fit says
// CANNOT FIT with the smallest size actually reached.
export var FC_TRIGGER = 60000;
export var FC_TARGET = 60000;
export var FC_HARD_CAP = 65000;
export function fcFmt(n) {
  if (n === null || n === undefined || !isFinite(n)) return 'UNKNOWN';
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
export function fcExt(name) {
  var m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}
export function fcClassify(name, type) {
  var ext = fcExt(name), t = String(type || '').toLowerCase();
  if (t === 'image/svg+xml' || ext === 'svg') return 'svg';
  if (t.indexOf('image/') === 0 ||
      ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'].indexOf(ext) >= 0)
    return 'image';
  if (t.indexOf('audio/') === 0 ||
      ['mp3', 'wav', 'wave', 'ogg', 'oga', 'm4a', 'flac'].indexOf(ext) >= 0)
    return 'audio';
  if (t.indexOf('video/') === 0 ||
      ['mp4', 'mov', 'webm', 'mkv', 'm4v'].indexOf(ext) >= 0)
    return 'video';
  if (t.indexOf('model/') === 0 ||
      ['glb', 'gltf', 'obj'].indexOf(ext) >= 0)
    return 'model';
  if (t.indexOf('text/') === 0 || t === 'application/json' ||
      ['html', 'htm', 'json', 'txt', 'md', 'js', 'css', 'xml'].indexOf(ext) >= 0)
    return 'text';
  return 'other';
}
export function fcBaseName(name, newExt) {
  var n = String(name || 'file');
  var i = n.lastIndexOf('.');
  if (i > 0) n = n.slice(0, i);
  return n + '-small.' + newExt;
}
function fcRoundNums(s, dec) {
  dec = dec || 3;
  var re = new RegExp('-?\\d+\\.\\d{' + (dec + 1) + ',}', 'g');
  return s.replace(re, function (m) {
    var neg = m.charAt(0) === '-';
    var body = neg ? m.slice(1) : m;
    var parts = body.split('.');
    var pad = '0000000000';
    var frac = (parts[1] + pad).slice(0, dec);
    var keep = parts[0] + '.' + frac;
    var out = String(parseFloat(keep));
    return neg && parseFloat(out) !== 0 ? '-' + out : out;
  });
}
export function fcMinifySvg(text) {
  var s = String(text || '');
  var before = s.length;
  s = s.replace(/<\?xml[\s\S]*?\?>/g, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<metadata(\s[^>]*)?>[\s\S]*?<\/metadata>/gi, '');
  s = s.replace(/<(sodipodi|inkscape):[^>]*>[\s\S]*?<\/\1:[^>]*>/gi, '');
  s = s.replace(/<(sodipodi|inkscape):[^>]*\/>/gi, '');
  s = s.replace(/\s+xmlns:(sodipodi|inkscape)="[^"]*"/gi, '');
  s = s.replace(/\s+(sodipodi|inkscape):[a-zA-Z-]+="[^"]*"/gi, '');
  s = s.replace(/>\s+</g, '><');
  s = s.replace(/\s+/g, ' ');
  s = fcRoundNums(s);
  s = s.replace(/<defs>\s*<\/defs>/gi, '');
  var defsMatch = s.match(/<defs(\s[^>]*)?>([\s\S]*?)<\/defs>/i);
  if (defsMatch) {
    var outside = s.replace(defsMatch[0], '');
    var inner = defsMatch[2].replace(
      /<([a-zA-Z][\w:-]*)[^>]*\bid="([^"]+)"[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g,
      function (whole, tag, id) {
        var used = outside.indexOf('url(#' + id + ')') >= 0 ||
          outside.indexOf('#' + id + '"') >= 0 ||
          outside.indexOf('#' + id + "'") >= 0;
        return used ? whole : '';
      });
    s = s.replace(defsMatch[0], '<defs' + (defsMatch[1] || '') + '>' +
      inner + '</defs>');
    s = s.replace(/<defs>\s*<\/defs>/gi, '');
  }
  s = s.trim();
  return { text: s, before: before, after: s.length };
}
export function fcMinifyJson(text) {
  try {
    var obj = JSON.parse(String(text || ''));
    return { text: JSON.stringify(obj), ok: true };
  } catch (e) { return { text: null, ok: false }; }
}
export function fcMinifyHtml(text) {
  var s = String(text || '');
  var parts = s.split(/(<(script|style|pre|textarea)\b[\s\S]*?<\/\2>)/gi);
  for (var i = 0; i < parts.length; i++) {
    if (/^<(script|style|pre|textarea)\b/i.test(parts[i])) continue;
    parts[i] = parts[i].replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ');
  }
  return { text: parts.join('').trim() };
}
export function fcMinifyObj(text) {
  var lines = String(text || '').split(/\r?\n/);
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i].replace(/\s+$/, '');
    if (!ln || ln.charAt(0) === '#') continue;
    if (/^(v|vn|vt|f)\s/.test(ln)) ln = fcRoundNums(ln, 5);
    out.push(ln);
  }
  return { text: out.join('\n') + '\n' };
}
export function fcValidateGlb(u8) {
  if (!u8 || u8.length < 20) return { ok: false, error: 'too small' };
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67)
    return { ok: false, error: 'bad magic' };
  var version = dv.getUint32(4, true);
  var length = dv.getUint32(8, true);
  if (length !== u8.length)
    return { ok: false, error: 'length field ' + length +
      ' != actual ' + u8.length };
  var clen = dv.getUint32(12, true);
  var ctype = dv.getUint32(16, true);
  if (ctype !== 0x4e4f534a)
    return { ok: false, error: 'first chunk is not JSON' };
  var json = null;
  try {
    json = JSON.parse(new TextDecoder().decode(
      u8.subarray(20, 20 + clen)));
  } catch (e) { return { ok: false, error: 'JSON chunk does not parse' }; }
  if (!json || !json.asset)
    return { ok: false, error: 'JSON chunk has no asset block' };
  return { ok: true, version: version, length: length, json: json };
}
export function fcProcessGlb(u8) {
  var v = fcValidateGlb(u8);
  if (!v.ok) return { error: 'GLB invalid — ' + v.error + '. Untouched.' };
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  var clen = dv.getUint32(12, true);
  var jsonText = new TextDecoder().decode(u8.subarray(20, 20 + clen));
  var min = JSON.stringify(JSON.parse(jsonText));
  var minBytes = new TextEncoder().encode(min);
  var pad = (4 - (minBytes.length % 4)) % 4;
  var rest = u8.subarray(20 + clen);
  var total = 12 + 8 + minBytes.length + pad + rest.length;
  var out = new Uint8Array(total);
  var odv = new DataView(out.buffer);
  odv.setUint32(0, 0x46546c67, true);
  odv.setUint32(4, v.version, true);
  odv.setUint32(8, total, true);
  odv.setUint32(12, minBytes.length + pad, true);
  odv.setUint32(16, 0x4e4f534a, true);
  out.set(minBytes, 20);
  for (var i = 0; i < pad; i++) out[20 + minBytes.length + i] = 0x20;
  out.set(rest, 20 + minBytes.length + pad);
  var check = fcValidateGlb(out);
  if (!check.ok)
    return { error: 'GLB rebuild failed validation — ' + check.error +
      '. Untouched.' };
  return { bytes: out, before: u8.length, after: out.length,
    notes: ['GLB JSON chunk minified ' + fcFmt(clen) + ' -> ' +
      fcFmt(minBytes.length + pad) + ' bytes',
      'binary geometry chunk copied byte-for-byte, never touched'] };
}
export function fcWavSize(rate, bits, frames) {
  return 44 + Math.ceil(frames) * (bits === 8 ? 1 : 2);
}
export function fcEncodeWav(samples, rate, bits) {
  var frames = samples.length;
  var bytes = new Uint8Array(fcWavSize(rate, bits, frames));
  var dv = new DataView(bytes.buffer);
  function wstr(off, s) {
    for (var i = 0; i < s.length; i++)
      dv.setUint8(off + i, s.charCodeAt(i));
  }
  wstr(0, 'RIFF'); dv.setUint32(4, bytes.length - 8, true);
  wstr(8, 'WAVE'); wstr(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true); dv.setUint32(24, rate, true);
  var bps = bits === 8 ? 1 : 2;
  dv.setUint32(28, rate * bps, true); dv.setUint16(32, bps, true);
  dv.setUint16(34, bits, true);
  wstr(36, 'data'); dv.setUint32(40, frames * bps, true);
  for (var j = 0; j < frames; j++) {
    var x = Math.max(-1, Math.min(1, samples[j] || 0));
    if (bits === 8) dv.setUint8(44 + j, Math.round((x * 0.5 + 0.5) * 255));
    else dv.setInt16(44 + j * 2, Math.round(x * 32767), true);
  }
  return bytes;
}
export function fcAudioPlan(durationSec, target) {
  target = target || FC_TARGET;
  var rates = [22050, 16000, 11025];
  var steps = [];
  rates.forEach(function (rate) {
    [16, 8].forEach(function (bits) {
      steps.push({ rate: rate, bits: bits,
        bytes: fcWavSize(rate, bits, Math.ceil(durationSec * rate)) });
    });
  });
  var fit = -1;
  for (var i = 0; i < steps.length; i++)
    if (steps[i].bytes <= target) { fit = i; break; }
  var trimSeconds = Math.max(1,
    Math.floor((target - 44) / 11025));
  return { steps: steps, fit: fit,
    trim: { rate: 11025, bits: 8, seconds: trimSeconds,
      bytes: fcWavSize(11025, 8, trimSeconds * 11025) } };
}
export function fcImageSteps() {
  var steps = [];
  [0.85, 0.72, 0.6, 0.5].forEach(function (q) {
    steps.push({ format: 'image/webp', quality: q, maxDim: 0 });
  });
  [0.82, 0.7, 0.6, 0.5].forEach(function (q) {
    steps.push({ format: 'image/jpeg', quality: q, maxDim: 0 });
  });
  [1024, 800, 640, 480, 320].forEach(function (d) {
    [['image/webp', 0.78], ['image/jpeg', 0.78],
     ['image/webp', 0.6], ['image/jpeg', 0.6]].forEach(function (x) {
      steps.push({ format: x[0], quality: x[1], maxDim: d });
    });
  });
  steps.forEach(function (s) {
    s.label = (s.format === 'image/webp' ? 'WebP' : 'JPEG') +
      ' q' + s.quality +
      (s.maxDim ? ' max ' + s.maxDim + 'px' : ' full size');
    s.ext = s.format === 'image/webp' ? 'webp' : 'jpg';
  });
  return steps;
}
export function fcRunImageLadder(steps, fromStep, encode, target) {
  target = target || FC_TARGET;
  var best = null, idx = fromStep || 0;
  function next() {
    if (idx >= steps.length)
      return Promise.resolve({ best: best, nextStep: idx, fit: false });
    var step = steps[idx], myIdx = idx;
    idx++;
    return Promise.resolve()
      .then(function () { return encode(step, myIdx); })
      .then(function (r) {
        if (r && isFinite(r.size) &&
            (!best || r.size < best.size))
          best = { step: step, stepIndex: myIdx, size: r.size,
            blob: r.blob || null, bytes: r.bytes || null };
        if (best && best.size <= target)
          return { best: best, nextStep: idx, fit: true };
        return next();
      }, function () { return next(); });
  }
  return next();
}
export function fcVideoSteps() {
  return [
    { maxH: 480, vbps: 1000000, label: 'WebM 480p ~1.0 Mbps' },
    { maxH: 480, vbps: 600000, label: 'WebM 480p ~0.6 Mbps' },
    { maxH: 360, vbps: 500000, label: 'WebM 360p ~0.5 Mbps' },
    { maxH: 360, vbps: 300000, label: 'WebM 360p ~0.3 Mbps' },
    { maxH: 240, vbps: 250000, label: 'WebM 240p ~0.25 Mbps' },
    { maxH: 240, vbps: 150000, label: 'WebM 240p ~0.15 Mbps' }
  ];
}
export function fcVideoEstimate(durationSec, vbps, abps) {
  return Math.ceil(durationSec * (vbps + (abps || 64000)) / 8);
}
export function fcPickVideoStep(durationSec, target, steps) {
  steps = steps || fcVideoSteps();
  for (var i = 0; i < steps.length; i++)
    if (fcVideoEstimate(durationSec, steps[i].vbps) <=
        (target || FC_TARGET)) return i;
  return steps.length - 1;
}
function fcErr(code, msg) {
  var e = new Error(msg); e.code = code; return e;
}
function fcLoadImage(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then(function (bmp) {
      return { img: bmp, width: bmp.width, height: bmp.height,
        close: function () { try { bmp.close(); } catch (e) {} } };
    });
  }
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      resolve({ img: img, width: img.naturalWidth,
        height: img.naturalHeight,
        close: function () { URL.revokeObjectURL(url); } });
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(fcErr('IMAGE_DECODE_FAILED', 'image could not be decoded'));
    };
    img.src = url;
  });
}
function fcCanvasEncode(loaded, step) {
  return new Promise(function (resolve) {
    var scale = 1;
    if (step.maxDim) {
      var m = Math.max(loaded.width, loaded.height);
      if (m > step.maxDim) scale = step.maxDim / m;
    }
    var w = Math.max(1, Math.round(loaded.width * scale));
    var h = Math.max(1, Math.round(loaded.height * scale));
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    if (!ctx) { resolve(null); return; }
    if (step.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    }
    try { ctx.drawImage(loaded.img, 0, 0, w, h); }
    catch (e) { resolve(null); return; }
    if (c.toBlob) {
      c.toBlob(function (b) {
        if (!b) { resolve(null); return; }
        if (step.format === 'image/webp' && b.type !== 'image/webp') {
          resolve(null); return;
        }
        resolve({ blob: b, size: b.size, width: w, height: h });
      }, step.format, step.quality);
    } else if (c.toDataURL) {
      try {
        var bin = atob(c.toDataURL(step.format, step.quality)
          .split(',')[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve({ blob: new Blob([arr], { type: step.format }),
          size: arr.length, width: w, height: h });
      } catch (e) { resolve(null); }
    } else resolve(null);
  });
}
export function fcCompressImage(file, fromStep) {
  return fcLoadImage(file).then(function (loaded) {
    var steps = fcImageSteps();
    return fcRunImageLadder(steps, fromStep || 0, function (step) {
      return fcCanvasEncode(loaded, step);
    }).then(function (r) {
      loaded.close();
      if (!r.best)
        return { cannotFit: true, kind: 'image',
          note: 'no encoder step produced output on this browser' };
      var st = r.best.step;
      var notes = [];
      if (/gif/i.test(file.type || '') ||
          fcExt(file.name) === 'gif')
        notes.push('GIF input: only the first frame is kept');
      if (st.format === 'image/jpeg' &&
          /png|webp/i.test(file.type || ''))
        notes.push('JPEG has no transparency — transparent areas ' +
          'were flattened onto white');
      if (st.format === 'image/webp' &&
          /png/i.test(file.type || ''))
        notes.push('transparency preserved (WebP)');
      return { ok: r.fit, cannotFit: !r.fit, kind: 'image',
        blob: r.best.blob, size: r.best.size,
        name: fcBaseName(file.name, st.ext), type: st.format,
        label: st.label, lossless: false, nextStep: r.nextStep,
        canHarder: r.nextStep < steps.length,
        note: notes.join('. ') ||
          're-encoded smaller; some quality loss' };
    });
  });
}
export function fcSvgRasterize(file) {
  return file.text().then(function (text) {
    var url = URL.createObjectURL(
      new Blob([text], { type: 'image/svg+xml' }));
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(fcErr('SVG_DECODE_FAILED', 'SVG could not be drawn'));
      };
      img.src = url;
    });
  }).then(function (loaded) {
    var w = loaded.img.naturalWidth || 1024;
    var h = loaded.img.naturalHeight || 1024;
    var steps = fcImageSteps().filter(function (s) {
      return s.format === 'image/webp';
    });
    return fcRunImageLadder(steps, 0, function (step) {
      return fcCanvasEncode(
        { img: loaded.img, width: w, height: h }, step);
    }).then(function (r) {
      URL.revokeObjectURL(loaded.url);
      if (!r.best)
        return { cannotFit: true, kind: 'svg',
          note: 'SVG rasterize produced no output' };
      return { ok: r.fit, cannotFit: !r.fit, kind: 'svg',
        blob: r.best.blob, size: r.best.size,
        name: fcBaseName(file.name, 'webp'), type: 'image/webp',
        label: 'SVG converted to WebP image (' + r.best.step.label +
          ') — TYPE CHANGE: no longer editable SVG',
        lossless: false, nextStep: r.nextStep, canHarder: false,
        note: 'vector became a flat image' };
    });
  });
}
export function fcCompressAudio(file, opts) {
  opts = opts || {};
  return file.arrayBuffer().then(function (buf) {
    var AC = typeof window !== 'undefined' &&
      (window.AudioContext || window.webkitAudioContext);
    if (!AC) throw fcErr('AUDIO_NOT_AVAILABLE',
      'WebAudio is not available on this browser');
    var ctx = new AC();
    return ctx.decodeAudioData(buf).then(function (decoded) {
      var dur = decoded.duration;
      var plan = fcAudioPlan(dur, FC_TARGET);
      var step = null, trimSec = 0;
      if (opts.trimSeconds) {
        trimSec = Math.min(opts.trimSeconds, plan.trim.seconds);
        step = { rate: plan.trim.rate, bits: plan.trim.bits };
      } else if (typeof opts.stepIndex === 'number') {
        step = plan.steps[Math.min(opts.stepIndex,
          plan.steps.length - 1)];
        if (!step || step.bytes > FC_TARGET)
          return { cannotFit: true, kind: 'audio', plan: plan,
            duration: dur,
            note: 'that step is ' + fcFmt(step ? step.bytes : 0) +
              ' bytes — still over target' };
      } else if (plan.fit >= 0) {
        step = plan.steps[plan.fit];
      } else {
        return { cannotFit: true, kind: 'audio', plan: plan,
          duration: dur,
          note: 'even mono ' + plan.trim.rate + ' Hz 8-bit WAV is ' +
            fcFmt(plan.steps[plan.steps.length - 1].bytes) +
            ' bytes for ' + dur.toFixed(1) + 's — trim to about ' +
            plan.trim.seconds + 's to fit' };
      }
      var useDur = trimSec || dur;
      var frames = Math.floor(useDur * step.rate);
      var off = new OfflineAudioContext(1, frames, step.rate);
      var src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start(0);
      return off.startRendering().then(function (rendered) {
        if (ctx.close) ctx.close();
        var bytes = fcEncodeWav(rendered.getChannelData(0),
          step.rate, step.bits);
        return { ok: bytes.length <= FC_TARGET,
          cannotFit: bytes.length > FC_TARGET, kind: 'audio',
          bytes: bytes, size: bytes.length, plan: plan,
          stepIndex: typeof opts.stepIndex === 'number'
            ? opts.stepIndex : plan.fit,
          name: fcBaseName(file.name, 'wav'), type: 'audio/wav',
          label: 'WAV mono ' + step.rate + ' Hz ' + step.bits +
            '-bit' + (trimSec ? ' trimmed to ' + trimSec + 's' : ''),
          lossless: false, duration: dur,
          note: 're-encoded to WAV (any MP3/OGG input becomes WAV); ' +
            'expected exactly ' + fcFmt(bytes.length) + ' bytes' };
      });
    });
  });
}
export function fcVideoSupported() {
  return typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    !!HTMLCanvasElement.prototype.captureStream;
}
export function fcTranscodeVideo(file, step, onProgress) {
  var ctl = { cancelled: false, cancel: null };
  var promise = new Promise(function (resolve, reject) {
    if (!fcVideoSupported()) {
      reject(fcErr('VIDEO_NOT_AVAILABLE',
        'video compression NOT AVAILABLE on this browser ' +
        '(no MediaRecorder/captureStream)'));
      return;
    }
    var url = URL.createObjectURL(file);
    var video = document.createElement('video');
    video.src = url; video.playsInline = true; video.muted = false;
    var rec = null, raf = 0, done = false;
    function cleanup() {
      cancelAnimationFrame(raf);
      try { video.pause(); } catch (e) {}
      URL.revokeObjectURL(url);
    }
    ctl.cancel = function () {
      ctl.cancelled = true;
      if (rec && rec.state !== 'inactive') {
        try { rec.stop(); } catch (e) {}
      }
      cleanup();
      if (!done) { done = true; resolve({ cancelled: true }); }
    };
    video.onerror = function () {
      cleanup();
      if (!done) {
        done = true;
        reject(fcErr('VIDEO_DECODE_FAILED',
          'video could not be played by this browser'));
      }
    };
    video.onloadedmetadata = function () {
      var scale = Math.min(1, step.maxH / (video.videoHeight || step.maxH));
      var w = Math.max(2, Math.round(video.videoWidth * scale / 2) * 2);
      var h = Math.max(2, Math.round(video.videoHeight * scale / 2) * 2);
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var cx = canvas.getContext('2d');
      var stream = canvas.captureStream(24);
      try {
        var vs = video.captureStream ? video.captureStream()
          : video.mozCaptureStream ? video.mozCaptureStream() : null;
        if (vs) vs.getAudioTracks().forEach(function (t) {
          stream.addTrack(t);
        });
      } catch (e) {}
      var mime = '';
      ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus',
       'video/webm'].forEach(function (m) {
        if (!mime && MediaRecorder.isTypeSupported(m)) mime = m;
      });
      if (!mime) {
        cleanup();
        done = true;
        reject(fcErr('VIDEO_NOT_AVAILABLE',
          'no WebM recorder format on this browser'));
        return;
      }
      var chunks = [];
      rec = new MediaRecorder(stream, { mimeType: mime,
        videoBitsPerSecond: step.vbps, audioBitsPerSecond: 64000 });
      rec.ondataavailable = function (e) {
        if (e.data && e.data.size) chunks.push(e.data);
      };
      rec.onstop = function () {
        cleanup();
        if (done) return;
        done = true;
        if (ctl.cancelled) { resolve({ cancelled: true }); return; }
        var blob = new Blob(chunks, { type: 'video/webm' });
        resolve({ ok: blob.size <= FC_TARGET,
          cannotFit: blob.size > FC_TARGET, kind: 'video',
          blob: blob, size: blob.size,
          name: fcBaseName(file.name, 'webm'), type: 'video/webm',
          label: step.label + ' (real-time transcode)',
          lossless: false,
          note: 're-encoded to WebM in real time' });
      };
      video.ontimeupdate = function () {
        if (onProgress && video.duration)
          onProgress(video.currentTime / video.duration);
      };
      video.onended = function () {
        if (rec && rec.state !== 'inactive') rec.stop();
      };
      function draw() {
        if (done || ctl.cancelled) return;
        try { cx.drawImage(video, 0, 0, w, h); } catch (e) {}
        raf = requestAnimationFrame(draw);
      }
      rec.start(500);
      draw();
      var p = video.play();
      if (p && p.catch) p.catch(function () {
        if (rec && rec.state !== 'inactive') rec.stop();
      });
    };
  });
  return { promise: promise, ctl: ctl };
}
export function fcCompressFile(file, opts) {
  opts = opts || {};
  var kind = fcClassify(file.name, file.type);
  if (kind === 'image') return fcCompressImage(file, opts.fromStep || 0);
  if (kind === 'audio') return fcCompressAudio(file, opts);
  if (kind === 'video')
    return Promise.resolve({ needsInteractive: true, kind: 'video',
      note: 'video uses the transcode controls (real-time)' });
  if (kind === 'svg') {
    return file.text().then(function (text) {
      var r = fcMinifySvg(text);
      var bytes = new TextEncoder().encode(r.text);
      return { ok: bytes.length <= FC_TARGET,
        cannotFit: bytes.length > FC_TARGET, kind: 'svg',
        bytes: bytes, size: bytes.length,
        name: file.name, type: 'image/svg+xml',
        label: 'SVG minified (comments/metadata stripped, whitespace ' +
          'collapsed, numbers to 3 decimals, unused defs dropped)',
        lossless: false, offerRaster: bytes.length > FC_TARGET,
        note: bytes.length > FC_TARGET
          ? 'minified SVG is still ' + fcFmt(bytes.length) +
            ' bytes — convert to a WebP image or shrink the artwork'
          : 'still a real editable SVG' };
    });
  }
  if (kind === 'model') {
    if (fcExt(file.name) === 'glb') {
      return file.arrayBuffer().then(function (buf) {
        var r = fcProcessGlb(new Uint8Array(buf));
        if (r.error) return { cannotFit: true, kind: 'model',
          note: r.error };
        return { ok: r.after <= FC_TARGET,
          cannotFit: r.after > FC_TARGET, kind: 'model',
          bytes: r.bytes, size: r.after, name: file.name,
          type: file.type || 'model/gltf-binary',
          label: 'GLB metadata minified — geometry untouched',
          lossless: true,
          note: r.notes.join('; ') +
            (r.after > FC_TARGET
              ? '. Still over target: geometry decimation / Draco ' +
                'is NOT BUILT — reduce in Blender or split the model'
              : '') };
      });
    }
    return file.text().then(function (text) {
      var r = fcExt(file.name) === 'obj'
        ? fcMinifyObj(text) : fcMinifyJson(text);
      if (!r.text && !r.ok)
        return { cannotFit: true, kind: 'model',
          note: 'file did not parse — untouched' };
      var out = r.text !== undefined && r.text !== null ? r.text : text;
      var bytes = new TextEncoder().encode(out);
      return { ok: bytes.length <= FC_TARGET,
        cannotFit: bytes.length > FC_TARGET, kind: 'model',
        bytes: bytes, size: bytes.length, name: file.name,
        type: file.type || 'application/octet-stream',
        label: fcExt(file.name) === 'obj'
          ? 'OBJ comments stripped, float precision reduced ' +
            '(normals kept)'
          : 'glTF JSON minified',
        lossless: fcExt(file.name) !== 'obj',
        note: bytes.length > FC_TARGET
          ? 'still over target: geometry decimation / Draco is ' +
            'NOT BUILT — reduce in Blender or split the model'
          : '' };
    });
  }
  if (kind === 'text') {
    return file.text().then(function (text) {
      var ext = fcExt(file.name);
      var out = text, label = '';
      if (ext === 'json' || /json/.test(file.type || '')) {
        var j = fcMinifyJson(text);
        if (j.ok) { out = j.text; label = 'JSON minified (lossless)'; }
      } else if (ext === 'html' || ext === 'htm' ||
          /html/.test(file.type || '')) {
        out = fcMinifyHtml(text).text;
        label = 'HTML whitespace/comments minified (scripts untouched)';
      }
      var bytes = new TextEncoder().encode(out);
      if (!label)
        return { cannotFit: true, kind: 'text', size: file.size,
          note: 'plain text cannot be compressed in-browser — ' +
            'shorten it or split it' };
      return { ok: bytes.length <= FC_TARGET,
        cannotFit: bytes.length > FC_TARGET, kind: 'text',
        bytes: bytes, size: bytes.length, name: file.name,
        type: file.type || 'text/plain', label: label, lossless: true,
        note: bytes.length > FC_TARGET
          ? 'minified copy is still ' + fcFmt(bytes.length) + ' bytes'
          : '' };
    });
  }
  return Promise.resolve({ cannotFit: true, kind: kind,
    note: 'no in-browser compressor for this file type — ' +
      'shrink it in an editor and re-pick it' });
}
export var forgeCompress = {
  TRIGGER: FC_TRIGGER, TARGET: FC_TARGET, HARD_CAP: FC_HARD_CAP,
  classify: fcClassify, fmt: fcFmt, baseName: fcBaseName,
  minifySvg: fcMinifySvg, minifyJson: fcMinifyJson,
  minifyHtml: fcMinifyHtml, minifyObj: fcMinifyObj,
  validateGlb: fcValidateGlb, processGlb: fcProcessGlb,
  wavSize: fcWavSize, encodeWav: fcEncodeWav,
  audioPlan: fcAudioPlan, imageSteps: fcImageSteps,
  runImageLadder: fcRunImageLadder, videoSteps: fcVideoSteps,
  videoEstimate: fcVideoEstimate, pickVideoStep: fcPickVideoStep,
  videoSupported: fcVideoSupported, compressImage: fcCompressImage,
  svgRasterize: fcSvgRasterize, compressAudio: fcCompressAudio,
  transcodeVideo: fcTranscodeVideo, compressFile: fcCompressFile
};
if (typeof window !== 'undefined')
  window.__katForgeCompress = forgeCompress;
