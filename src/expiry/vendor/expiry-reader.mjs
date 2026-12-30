/* Reads the expiry date from one camera frame, on the device. No network calls except loading its own files, no page code, no database.

   const reader = await createExpiryReader({ ort, base: './expiry/' });
   const r = await reader.read(imageData, { today: new Date() });
   r = { date: '2026-03-18' | '2026-03' | '03-18' | null, reason: 'ok' | why there is no date, lines: [{ text, sure, box }], ms }

   imageData: anything with { data: RGBA bytes, width, height }, such as canvas getImageData. Date near the middle, text upright.
   ort: the onnxruntime-web module. `base` holds finder.onnx, reader.onnx and config.json. Swap those files, or this whole module, without touching the app. */
const MONTHS = {"JAN": 1, "JA": 1, "JANV": 1, "FEB": 2, "FE": 2, "FEV": 2, "FEVR": 2, "MAR": 3, "MR": 3, "MARS": 3, "APR": 4, "AL": 4, "AVR": 4, "AP": 4, "MAY": 5, "MA": 5, "MAI": 5, "JUN": 6, "JN": 6, "JUIN": 6, "JUL": 7, "JL": 7, "JUIL": 7, "AUG": 8, "AU": 8, "AOU": 8, "AOUT": 8, "SEP": 9, "SE": 9, "SEPT": 9, "OCT": 10, "OC": 10, "NOV": 11, "NO": 11, "DEC": 12, "DE": 12};
const mo = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|'), S = '[\\s./\\-:,_|\\\\]*', two = n => String(+n).padStart(2, '0');
const PK = /PACK(?:ED|AGED) *(?:ON|DATE|\W*\d|\W*$)|PACKING|EMBALL[E3] *(?:LE|\W*\d|\W*$)|\bEMB\b|\bP(?:KG|KD|RD)\b|RODUCTION|\bPROD\W*(?:\d|$)|\bPD ?:|MFG|MFD/;
const BB = /BEST|BEFORE|MEILL|AVANT|BB|EXP|USE BY/;
const FULL = /(JAN|FEB|MAR|APR|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(?:UARY|RUARY|CH|IL|E|Y|UST|T?EMBER|OBER|EMBER)(?![A-Z])/g;
const SETTLE = [-400, 2000], REJECT = [-1100, 2000], up = t => t.toUpperCase().replace(/É/g, 'E');
function ok(y, m, d) {
  y = +y; if (y < 100) y += 2000; m = +m; d = +d; const x = new Date(Date.UTC(y, m - 1, d));
  return y >= 2015 && y <= 2031 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? `${y}-${two(m)}-${two(d)}` : null;
}
/** Every date one line of text could mean. More than one means the order of day, month and year is unclear. */
export function parse(t) {
  t = up(t); const clock = /^\W*(20[12]\d)[ .]?(0[1-9]|1[0-2])[ .]+\d\d[:.]\d\d\W*$/.exec(t), R = (s, f = 'g') => new RegExp(s, f);
  t = t.replace(R(`(BY|BEFORE|AVANT|EXP)(?=(?:${mo}))`), '$1 ').replace(/BB ?\/? ?MA/g, ' BEST ').replace(R(`(?<!\\d)((?:20)?\\d\\d) ?[1I|] ?(${mo}) ?[1I|] ?([0-3]\\d)(?!\\d)`), '$1 $2 $3')
    .replace(/0(?=CT)/g, 'O').replace(FULL, '$1').replace(/\d{1,2}:\d\d(:\d\d)?/g, ' ').replace(/0(?=CT|C[ ./\-]?[0-3]\d)/g, 'O').replace(/(?<![JA])N0(?=[ ./\-]?[0-3]\d)/g, 'NO');
  let r = new Set(); const all = (s, f) => { for (const a of t.matchAll(R(s))) for (const x of f(a)) if (x) r.add(x); };
  all(`(20[1-3]\\d)${S}(${mo})${S}([0-3]\\d)`, a => [ok(a[1], MONTHS[a[2]], a[3])]);
  if (!r.size) {
    all(`(?<!\\d)([0-3]?\\d)${S}(${mo})${S}(20\\d\\d)`, a => [ok(a[3], MONTHS[a[2]], a[1])]);
    all(`(?<![A-Z])(${mo})${S}([0-3]?\\d)[\\s./\\-,]*(20\\d\\d)`, a => [ok(a[3], MONTHS[a[1]], a[2])]);
    all('(?<!\\d)(20\\d\\d)[./\\- ]?([01]\\d)[./\\- ]?([0-3]\\d)(?!\\d)', a => [ok(a[1], a[2], a[3])]);
    all('(?:(?<!\\d)([0-3]?\\d)|(?<=\\d)([0-3]\\d)(?=[/.][0-3]\\d[/.]20))[./\\- ]([0-3]?\\d)[./\\- ](20\\d\\d|\\d\\d)(?!\\d)', a => [ok(a[4], a[1] || a[2], a[3]), ok(a[4], a[3], a[1] || a[2])]);
    all(`(?<!\\d)(\\d\\d)${S}(${mo})${S}(\\d\\d)(?!\\d)`, a => [ok(a[1], MONTHS[a[2]], a[3]), ok(a[3], MONTHS[a[2]], a[1])]);
  }
  if (!r.size) all(`(?<![A-Z])(${mo}) ?[/\\-,] ?([0-3]\\d) ?[/\\-,] ?(\\d\\d)(?!\\d)`, a => [ok(a[3], MONTHS[a[1]], a[2])]);
  if (!r.size) all(`(?:(?<![A-Z\\d./\\-])(?<!\\d )|(?<=BEF.RE)|(?<=AVANT)|(?<=BY))(${mo}) ?(?!20 ?[1-3]\\d)(\\d\\d) ?(\\d\\d)(?![\\d:])`, a => [ok(a[3], MONTHS[a[1]], a[2]), ok(a[2], MONTHS[a[1]], a[3])]);
  if (!r.size) { // month and year only, or no year printed
    let a = R(`(?<![A-Z])(${mo})[ ./\\-]*(20[12]\\d)(?!\\d)`, '').exec(t) || /(?:BEST|EXP|BB|BY)\D*(0[1-9]|1[0-2])[ ./\-](20[12]\d)(?!\d)/.exec(t);
    if (clock) r.add(`${clock[1]}-${clock[2]}`); else if (a) r.add(`${a[2]}-${two(MONTHS[a[1]] || a[1])}`);
    else if ((a = R(`^\\W*(${mo}) ?([0-3]\\d)(?!\\d)`, '').exec(t))) r.add(`${two(MONTHS[a[1]])}-${a[2]}`);
  }
  return r;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = a => Math.hypot(a[0], a[1]), dot = (a, b) => a[0] * b[0] + a[1] * b[1], mid = (...p) => [0, 1].map(k => p.reduce((s, a) => s + a[k], 0) / p.length);
/** Pieces of one printed line that were boxed separately, joined when only the whole makes a full date. */
function join(L) {
  const after = (a, b) => { let u = sub(a[1], a[0]); const w = len(u) + 1e-6; u = [u[0] / w, u[1] / w]; const v = [-u[1], u[0]], h = len(sub(a[3], a[0])), g = len(sub(b[3], b[0])), x = sub(mid(b[0], b[3]), mid(a[1], a[2])), q = g / Math.max(h, 1);
    return q > .55 && q < 1.8 && Math.abs(dot(x, v)) < .4 * Math.max(h, g) && dot(x, u) > -.6 * h && dot(x, u) < 1.6 * Math.max(h, g) && dot(sub(b[1], b[0]), u) > 0; };
  const full = t => [...parse(t)].filter(d => d.length === 10), has = new RegExp(`\\d|${mo}`), todo = L.map((_, i) => i).filter(i => has.test(up(L[i].text)) && !full(L[i].text).length), used = new Set(), out = [];
  for (const i of todo) for (const j of todo) {
    if (i === j || !after(L[i].box, L[j].box)) continue;
    for (const k of [null, ...todo]) {
      if (k === i || k === j || k !== null && !after(L[j].box, L[k].box)) continue;
      const ids = [i, j, k].filter(z => z !== null), p = ids.map(z => L[z]), t = p.map(z => z.text).join(' '), f = full(t), e = p[p.length - 1].box;
      if (new Set(f).size === 1 && /20[1-3]\d/.test(t)) { out.push({ text: t, sure: Math.min(...p.map(z => z.sure)), box: [p[0].box[0], e[1], e[2], p[0].box[3]] }); ids.forEach(z => used.add(z)); break; }
    }
  }
  return [...L.filter((_, i) => !used.has(i)), ...out];
}
function nearWord(t, words, k) { // a misread wording, within k letters
  t = up(t).replace(/[^A-Z]/g, '');
  return words.some(w => { let d = Array(t.length + 1).fill(0); for (let i = 1; i <= w.length; i++) { const e = [i]; for (let j = 1; j <= t.length; j++) e.push(Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + (w[i - 1] !== t[j - 1]))); d = e; } return Math.min(...d) <= k; });
}
/** One date, or null and the reason. Digits that were read are never changed. */
export function decide(lines, today = new Date(), sure = .8) {
  lines = join(lines); const no = reason => ({ date: null, reason }), T = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()), days = x => Math.round((Date.parse(x + 'T00:00:00Z') - T) / 864e5), near = (x, w) => x.length < 10 || days(x) >= w[0] && days(x) <= w[1], D = [];
  for (const l of lines) {
    let r = [...parse(l.text)]; if (!r.length) continue;
    if (r.length > 1) { const f = r.filter(x => near(x, SETTLE)); if (f.length) r = f; }
    if (!r.some(x => near(x, REJECT))) return no('year does not fit the scan date');
    D.push([up(l.text), l.sure, r]);
  }
  if (!D.length) return no('no date read');
  if (D.some(d => d[1] < sure)) return no('unsure');
  if (D.some(d => d[2].length > 1)) return no('order unclear');
  const v = [...new Set(D.map(d => d[2][0]))], U = lines.map(l => up(l.text)), packed = U.some(t => PK.test(t)), best = U.some(t => BB.test(t));
  const maybe = lines.some(l => l.text.length > 6 && nearWord(l.text, ['PACKAGEDON', 'PACKEDON', 'EMBALLELE'], l.text.length > 8 ? 3 : 2) && !BB.test(up(l.text)));
  if (v.length === 1) {
    const x = v[0];
    if (packed && !best || D.every(d => PK.test(d[0]))) return no('packed date only');
    if (x.length === 5 && lines.some(l => /^\W*20[12]\d?\W*$/.test(l.text))) {
      const y = lines.filter(l => /^\W*20[1-3]\d\W*$/.test(l.text)), z = lines.filter(l => parse(l.text).has(x));
      if (y.length === 1 && z.length === 1) {
        const b = y[0].box, ext = k => Math.max(...b.map(p => p[k])) - Math.min(...b.map(p => p[k])), h = Math.min(Math.max(ext(0), ext(1)), 200), full = `${/20[1-3]\d/.exec(y[0].text)[0]}-${x}`;
        if (len(sub(mid(...b), mid(...z[0].box))) < 1.5 * h && ok(...full.split('-')) && days(full) >= SETTLE[0] && days(full) <= SETTLE[1]) return { date: full, reason: 'ok' };
      }
      return no('year elsewhere');
    }
    return { date: x, reason: 'ok' };
  }
  if (v.length === 2 && v[0].length === v[1].length && v[0].length > 5) {
    const last = v[0] > v[1] ? v[0] : v[1], b = new Set(D.filter(d => BB.test(d[0]) && !PK.test(d[0])).map(d => d[2][0])), p = new Set(D.filter(d => PK.test(d[0])).map(d => d[2][0]));
    if (packed || maybe && best || b.size === 1 && b.has(last)) return p.has(last) ? no('more than one date') : { date: last, reason: 'ok' };
  }
  return no('more than one date');
}
/* ---------- pictures ---------- */
function shrink(im, W, H) { // plain bilinear, as the models were scored
  const { data, width: w, height: h } = im, o = new Float32Array(3 * W * H), M = [.485, .456, .406], D = [.229, .224, .225], sx = w / W, sy = h / H, same = w === W && h === H;
  for (let y = 0, i = 0; y < H; y++) {
    const fy = Math.min(Math.max((y + .5) * sy - .5, 0), h - 1), y0 = fy | 0, y1 = Math.min(y0 + 1, h - 1), b = fy - y0;
    for (let x = 0; x < W; x++, i++) {
      const fx = Math.min(Math.max((x + .5) * sx - .5, 0), w - 1), x0 = fx | 0, x1 = Math.min(x0 + 1, w - 1), a = fx - x0;
      for (let c = 0; c < 3; c++) { const k = 2 - c; // models were trained on blue, green, red
        const v = same ? data[(y0 * w + x0) * 4 + k] : (data[(y0 * w + x0) * 4 + k] * (1 - a) + data[(y0 * w + x1) * 4 + k] * a) * (1 - b) + (data[(y1 * w + x0) * 4 + k] * (1 - a) + data[(y1 * w + x1) * 4 + k] * a) * b;
        o[c * W * H + i] = (v / 255 - M[c]) / D[c]; }
    }
  }
  return o;
}
function boxes(p, W, H, thr, w, h) {
  const seen = new Uint8Array(W * H), out = [], st = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || p[s] <= thr) continue;
    let n = 0, top = 0; st[top++] = s; seen[s] = 1; const L = new Map();
    while (top) { const i = st[--top], x = i % W, y = i / W | 0; n++; const r = L.get(y); if (!r) L.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; }
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && !seen[j] && p[j] > thr) { seen[j] = 1; st[top++] = j; } } }
    if (n < 4) continue;
    const P = []; for (const [y, [a, b]] of L) { P.push([a, y]); if (b > a) P.push([b, y]); }
    P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = Q => { const r = []; for (const q of Q) { while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop(); r.push(q); } r.pop(); return r; }, hull = [...half(P), ...half([...P].reverse())];
    if (hull.length < 3) continue;
    let B = null;
    for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let q = [1e9, -1e9, 1e9, -1e9]; for (const z of hull) { const s = z[0] * u[0] + z[1] * u[1], t = -z[0] * u[1] + z[1] * u[0]; q = [Math.min(q[0], s), Math.max(q[1], s), Math.min(q[2], t), Math.max(q[3], t)]; } const ar = (q[1] - q[0]) * (q[3] - q[2]); if (!B || ar < B.ar) B = { ar, u, q }; }
    const a = B.q[1] - B.q[0], b = B.q[3] - B.q[2]; if (Math.min(a, b) < 3) continue;
    const d = 1.6 * a * b / (2 * (a + b)), [ux, uy] = B.u, c = (s, t) => [(s * ux - t * uy) * w / W, (s * uy + t * ux) * h / H], [s0, s1, t0, t1] = [B.q[0] - d, B.q[1] + d, B.q[2] - d, B.q[3] + d];
    const q = [c(s0, t0), c(s1, t0), c(s1, t1), c(s0, t1)].sort((m, n) => m[0] - n[0]), l = q.slice(0, 2).sort((m, n) => m[1] - n[1]), g = q.slice(2).sort((m, n) => m[1] - n[1]); out.push([l[0], g[0], g[1], l[1]]);
  }
  return out;
}
const cub = t => { const A = -.75, w = x => { x = Math.abs(x); return x <= 1 ? ((A + 2) * x - (A + 3)) * x * x + 1 : x < 2 ? ((A * x - 5 * A) * x + 8 * A) * x - 4 * A : 0; }; return [w(1 + t), w(t), w(1 - t), w(2 - t)]; };
function strip(im, q, pad, flip) {
  let u = sub(q[1], q[0]); const k = pad * Math.min(len(sub(q[3], q[0])), len(u)) / (len(u) + 1e-6); u = [u[0] * k, u[1] * k]; q = [sub(q[0], u), [q[1][0] + u[0], q[1][1] + u[1]], [q[2][0] + u[0], q[2][1] + u[1]], sub(q[3], u)];
  let W = Math.max(len(sub(q[1], q[0])), len(sub(q[2], q[3])), 4) | 0, H = Math.max(len(sub(q[3], q[0])), len(sub(q[2], q[1])), 4) | 0;
  if (H > 1.5 * W) { q = [q[1], q[2], q[3], q[0]]; [W, H] = [H, W]; }
  if (flip) q = [q[2], q[3], q[0], q[1]];
  const n = Math.max(48, Math.min(960, Math.round(48 * W / H))), o = new Float32Array(3 * 48 * n), { data, width: w, height: h } = im, ex = [(q[1][0] - q[0][0]) / n, (q[1][1] - q[0][1]) / n], ey = [(q[3][0] - q[0][0]) / 48, (q[3][1] - q[0][1]) / 48], cx = v => v < 0 ? 0 : v >= w ? w - 1 : v, cy = v => v < 0 ? 0 : v >= h ? h - 1 : v, fine = H > 48;
  for (let y = 0, i = 0; y < 48; y++) for (let x = 0; x < n; x++, i++) {
    const X = q[0][0] + ex[0] * (x + .5) + ey[0] * (y + .5) - .5, Y = q[0][1] + ex[1] * (x + .5) + ey[1] * (y + .5) - .5, x0 = Math.floor(X), y0 = Math.floor(Y);
    if (fine) { const a = X - x0, b = Y - y0, p = (cy(y0) * w + cx(x0)) * 4, r = (cy(y0) * w + cx(x0 + 1)) * 4, s = (cy(y0 + 1) * w + cx(x0)) * 4, t = (cy(y0 + 1) * w + cx(x0 + 1)) * 4; for (let c = 0; c < 3; c++) o[c * 48 * n + i] = ((data[p + 2 - c] * (1 - a) + data[r + 2 - c] * a) * (1 - b) + (data[s + 2 - c] * (1 - a) + data[t + 2 - c] * a) * b) / 127.5 - 1; continue; }
    const a = cub(X - x0), b = cub(Y - y0); let v0 = 0, v1 = 0, v2 = 0;
    for (let j = 0; j < 4; j++) { const row = cy(y0 + j - 1) * w; for (let m = 0; m < 4; m++) { const f = a[m] * b[j], p = (row + cx(x0 + m - 1)) * 4; v0 += f * data[p + 2]; v1 += f * data[p + 1]; v2 += f * data[p]; } }
    const z = v => Math.min(255, Math.max(0, v)) / 127.5 - 1; o[i] = z(v0); o[48 * n + i] = z(v1); o[96 * n + i] = z(v2);
  }
  return { x: o, n };
}
export async function createExpiryReader({ ort, base = './', load, providers = ['wasm'], threads } = {}) {
  if (threads) ort.env.wasm.numThreads = threads;
  const get = load || (async f => new Uint8Array(await (await fetch(new URL(f, new URL(base, globalThis.location?.href)))).arrayBuffer()));
  const [f, r, c] = await Promise.all(['finder.onnx', 'reader.onnx', 'config.json'].map(get)), cfg = JSON.parse(new TextDecoder().decode(c)), opt = { executionProviders: providers };
  const F = await ort.InferenceSession.create(f, opt), R = await ort.InferenceSession.create(r, opt), chars = ['', ...cfg.chars, ' '];
  async function text(im, q, flip) {
    const { x, n } = strip(im, q, cfg.pad, flip), y = (await R.run({ [R.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 48, n]) }))[R.outputNames[0]], [, T, C] = y.dims, d = y.data; let t = '', s = 0, m = 0, last = 0;
    for (let i = 0; i < T; i++) { let b = 0; for (let j = 1; j < C; j++) if (d[i * C + j] > d[i * C + b]) b = j; if (b && (b !== last || !i)) { t += chars[b]; s += d[i * C + b]; m++; } last = b; }
    return { text: t, sure: m ? s / m : 0, box: q };
  }
  let busy = Promise.resolve();
  const one = async (im, { today = new Date() } = {}) => {
    const t0 = performance.now(), k = cfg.side / Math.max(im.width, im.height), W = Math.max(32, Math.round(im.width * k / 32) * 32), H = Math.max(32, Math.round(im.height * k / 32) * 32);
    const p = (await F.run({ [F.inputNames[0]]: new ort.Tensor('float32', shrink(im, W, H), [1, 3, H, W]) }))[F.outputNames[0]].data, t1 = performance.now();
    let B = boxes(p, W, H, cfg.cutoff, im.width, im.height); const c = [im.width / 2, im.height / 2], far = b => len(sub(mid(...b), c));
    if (cfg.minAspect) B = B.filter(b => { const w = len(sub(b[1], b[0])), h = len(sub(b[3], b[0])); return Math.max(w, h) >= cfg.minAspect * Math.min(w, h) && Math.min(w, h) >= cfg.minHeight; });
    if (cfg.maxLines && B.length > cfg.maxLines) B = B.sort((a, b) => far(a) - far(b)).slice(0, cfg.maxLines);
    const L = []; let reads = 0;
    for (const b of B) { let a = await text(im, b, false); reads++; if (a.sure < cfg.flipBelow) { const z = await text(im, b, true); reads++; if (z.sure > a.sure) a = z; } L.push(a); }
    const d = decide(L, today); return { ...d, lines: L, ms: { find: t1 - t0, read: performance.now() - t1, reads } };
  };
  return { read: (im, o) => busy = busy.catch(() => {}).then(() => one(im, o)), close: async () => { await F.release(); await R.release(); } };
}
