// Rekenkern. Draait in een Web Worker, en in Node voor tests.
// Elke "versie" is een lineaire kleurmenging [r,g,b] plus wel/geen demping van penseelstreken.
'use strict';
const K = {};
function box1(a, w, h, r, horiz) {
  const o = new Float32Array(a.length), n = horiz ? w : h, m = horiz ? h : w, st = horiz ? 1 : w, ln = horiz ? w : 1;
  r = Math.max(1, Math.min(r | 0, n - 1));
  for (let j = 0; j < m; j++) {
    const b = j * ln; let s = 0, k = 0;
    for (let i = 0; i <= r && i < n; i++) { s += a[b + i * st]; k++; }
    for (let i = 0; i < n; i++) {
      o[b + i * st] = s / k;
      if (i + r + 1 < n) { s += a[b + (i + r + 1) * st]; k++; }
      if (i - r >= 0) { s -= a[b + (i - r) * st]; k--; }
    }
  }
  return o;
}
function blur(a, w, h, sig) {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sig * sig + 1) - 1) / 2));
  for (let i = 0; i < 3; i++) a = box1(box1(a, w, h, r, true), w, h, r, false);
  return a;
}
function mm(a, w, h, r, max, horiz) {
  const o = new Float32Array(a.length), st = horiz ? 1 : w;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, i = horiz ? x : y, n = horiz ? w : h; let v = a[p];
    for (let d = -Math.min(r, i), e = Math.min(r, n - 1 - i); d <= e; d++) { const t = a[p + d * st]; if (max ? t > v : t < v) v = t; }
    o[p] = v;
  }
  return o;
}
function open(a, w, h, r) { for (const f of [false, true]) a = mm(mm(a, w, h, r, f, true), w, h, r, f, false); return a; }
function pct(a, p) {
  const s = [], st = Math.max(1, a.length / 30000 | 0);
  for (let i = 0; i < a.length; i += st) s.push(a[i]);
  s.sort((x, y) => x - y); return s[Math.min(s.length - 1, s.length * p / 100 | 0)];
}
const std = a => { let s = 0, q = 0; for (const v of a) { s += v; q += v * v; } s /= a.length; return Math.sqrt(Math.max(0, q / a.length - s * s)); };
K.fromRGBA = (d, w, h) => { const n = w * h, c = [0, 1, 2].map(() => new Float32Array(n)); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[j][i] = d[i * 4 + j]; return { w, h, c }; };
K.shrink = (im, W) => {
  const f = im.w / W; if (f <= 1) return im;
  const w = Math.round(W), h = Math.max(1, Math.round(im.h / f)), c = im.c.map(a => {
    const o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = x * f | 0, x1 = Math.max(x0 + 1, Math.min(im.w, (x + 1) * f | 0)), y0 = y * f | 0, y1 = Math.max(y0 + 1, Math.min(im.h, (y + 1) * f | 0)); let s = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += a[j * im.w + i];
      o[y * w + x] = s / ((x1 - x0) * (y1 - y0));
    }
    return o;
  });
  return { w, h, c };
};
const mix = (im, v) => { const o = new Float32Array(im.w * im.h), [r, g, b] = im.c; for (let i = 0; i < o.length; i++) o[i] = v[0] * r[i] + v[1] * g[i] + v[2] * b[i]; return o; };
// Donker in het resultaat = handtekening.
K.flat = (im, ver) => {
  const { w, h } = im, k = w / 2040, a = mix(im, ver.v), bg0 = blur(a, w, h, 110 * k);
  const t = .9 * std(a.map((x, i) => x - bg0[i])), op = open(a, w, h, Math.max(1, Math.round(9 * k)));
  const c = a.map((x, i) => x - op[i] > t ? op[i] : x), f = blur(c, w, h, Math.max(1, (ver.chroma ? 9 : 8) * k)), bg = blur(f, w, h, 110 * k);
  if (!ver.streak) return f.map((x, i) => x - bg[i]);
  const row = box1(f, w, h, Math.round(150 * k), ver.streak === 'h');
  return f.map((x, i) => x - .8 * row[i] - .2 * bg[i]);
};
// Hoe letterachtig? Aandeel van de donkerste pixels in stevige, losse halen, maal het contrast.
K.score = (d, w, h) => {
  const n = w * h, t = pct(d, 9), m = new Uint8Array(n), sd = std(d) || 1; let tot = 0, mi = 0, mo = 0;
  for (let i = 0; i < n; i++) if (d[i] < t) { m[i] = 1; tot++; mi += d[i]; } else mo += d[i];
  if (!tot) return 0;
  const con = (mo / (n - tot) - mi / tot) / sd, st = new Int32Array(n); let good = 0;
  for (let s = 0; s < n; s++) if (m[s] === 1) {
    let p = 0, q = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, edge = 0; st[q++] = s; m[s] = 2;
    while (p < q) {
      const i = st[p++], x = i % w, y = i / w | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge++;
      if (x && m[i - 1] === 1) { m[i - 1] = 2; st[q++] = i - 1; } if (x < w - 1 && m[i + 1] === 1) { m[i + 1] = 2; st[q++] = i + 1; }
      if (y && m[i - w] === 1) { m[i - w] = 2; st[q++] = i - w; } if (y < h - 1 && m[i + w] === 1) { m[i + w] = 2; st[q++] = i + w; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, len = Math.hypot(bw, bh), thick = q / len;
    let g = Math.min(1, len / (.09 * w)) ** 2;
    if (bh < .3 * bw || bh < .06 * h) g *= .15;       // liggende penseelstreek
    if (edge > .04 * q || edge > 12) g *= .3;           // loopt van het beeld af
    if (thick > .07 * w) g *= .3;                      // vlek
    good += q * g;
  }
  return good / tot * con;
};
function eig3(C) {
  const A = C.map(r => [...r]), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let s = 0; s < 30; s++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(A[p][q]) < 1e-12) continue;
    const th = .5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), z = Math.sin(th);
    for (let k = 0; k < 3; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - z * b; A[k][q] = z * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - z * b; A[q][k] = z * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - z * b; V[k][q] = z * a + c * b; }
  }
  return [0, 1, 2].sort((a, b) => A[b][b] - A[a][a]).map(i => [V[0][i], V[1][i], V[2][i]]);
}
function covar(res, sel) {
  const mu = [0, 0, 0], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let n = 0;
  for (let i = 0; i < res[0].length; i++) if (sel(i)) { n++; for (let j = 0; j < 3; j++) mu[j] += res[j][i]; }
  for (let j = 0; j < 3; j++) mu[j] /= n || 1;
  for (let i = 0; i < res[0].length; i++) if (sel(i)) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += (res[a][i] - mu[a]) * (res[b][i] - mu[b]);
  return { mu, C: C.map(r => r.map(x => x / (n || 1))), n };
}
function solve3(C, y) {
  const M = C.map((r, i) => [...r, y[i]]);
  for (let i = 0; i < 3; i++) { let p = i; for (let j = i; j < 3; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;[M[i], M[p]] = [M[p], M[i]];
    for (let j = 0; j < 3; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k < 4; k++) M[j][k] -= f * M[i][k]; } }
  return M.map((r, i) => r[3] / r[i]);
}
const neg = v => v.map(x => -x), corr = (a, b) => { let p = 0, q = 0, r = 0; for (let i = 0; i < a.length; i += 3) { p += a[i] * b[i]; q += a[i] * a[i]; r += b[i] * b[i]; } return p / Math.sqrt(q * r || 1); };
// Probeert alle versies en geeft ze op volgorde terug. pol: 'auto' | 'dark' | 'light'
K.rank = (full, pol = 'auto') => {
  const im = K.shrink(full, 600), { w, h } = im, k = w / 2040;
  const res = im.c.map(a => { const s = blur(a, w, h, 6 * k), b = blur(s, w, h, 110 * k); return s.map((x, i) => x - b[i]); });
  const E = eig3(covar(res, () => true).C), L = [.299, .587, .114];
  const base = [['Helderheid', L], ['Rood licht', [1, 0, 0]], ['Groen licht', [0, 1, 0]], ['Blauw licht', [0, 0, 1]], ['Rood tegen groen', [1, -1, 0], 1], ['Geel tegen blauw', [.5, .5, -1], 1], ['Kleurscheiding A', E[1], 1], ['Kleurscheiding B', E[2], 1]];
  const g = [0, 0], l = mix(im, L); for (let i = w; i < l.length - 1; i++) { g[0] += Math.abs(l[i] - l[i - 1]); g[1] += Math.abs(l[i] - l[i - w]); }
  const dir = g[1] >= g[0] ? 'h' : 'v', out = [];
  const add = (name, v, chroma) => { for (const s of [null, dir]) for (const sg of [1, -1]) {
    const lum = (v[0] * .3 + v[1] * .6 + v[2] * .1) * sg;
    if (!chroma && pol === 'dark' && lum < 0 || !chroma && pol === 'light' && lum > 0) continue;
    const ver = { name, v: sg < 0 ? neg(v) : v, chroma: !!chroma, streak: s, light: !chroma && sg < 0 }, d = K.flat(im, ver);
    out.push({ ver, d, s: K.score(d, w, h) * (chroma ? .7 : 1) * (pol === 'auto' && ver.light ? .9 : 1) }); } };
  for (const b of base) add(...b);
  out.sort((a, b) => b.s - a.s);
  // Leer van de beste versie welke kleurmenging de verf het sterkst van de ondergrond scheidt.
  const reg = 1.5 * (covar(res, () => true).C.reduce((s, x, i) => s + x[i], 0) / 3);
  for (let it = 0; it < 2; it++) {
    const top = out[0], t = pct(top.d, 6), u = pct(top.d, 30), A = covar(res, i => top.d[i] < t), B = covar(res, i => top.d[i] > u);
    const S = A.C.map((r, i) => r.map((x, j) => .3 * x + .7 * B.C[i][j] + (i === j ? reg : 0))), v = solve3(S, B.mu.map((x, i) => x - A.mu[i])), m = Math.hypot(...v) || 1;
    for (const s of [null, dir]) { const ver = { name: 'Aangeleerde kleur', v: v.map(x => x / m), chroma: false, streak: s, light: top.ver.light }, d = K.flat(im, ver); out.push({ ver, d, s: K.score(d, w, h) }); }
    out.sort((a, b) => b.s - a.s);
  }
  const pick = []; for (const c of out) if (pick.length < 6 && pick.every(p => corr(p.d, c.d) < .93)) pick.push(c);
  return { w, h, list: pick, all: out };
};
K.gray = (d, strength) => { const lo = pct(d, 1), hi = pct(d, 98 - strength * .26), o = new Uint8ClampedArray(d.length * 4); for (let i = 0; i < d.length; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = (d[i] - lo) / (hi - lo || 1) * 255; o[i * 4 + 3] = 255; } return o; };
K.soft = (d, strength) => { const lo = pct(d, 2), hi = pct(d, 98), mid = (lo + hi) / 2, g = (150 + strength * 2) / (hi - lo || 1), o = new Uint8ClampedArray(d.length * 4); for (let i = 0; i < d.length; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = 128 + (d[i] - mid) * g; o[i * 4 + 3] = 255; } return o; };
K.colour = (im, strength) => {
  const { w, h } = im, L = mix(im, [.299, .587, .114]), bg = blur(L, w, h, 110 * w / 2040), d = L.map((x, i) => x - bg[i]), g = Math.min(9, (35 + strength * .9) / (pct(d, 90) - pct(d, 3) || 1)), o = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i++) { for (let j = 0; j < 3; j++) o[i * 4 + j] = 125 + d[i] * g + (im.c[j][i] - L[i]) * 1.6; o[i * 4 + 3] = 255; } return o;
};
// Eigenvectoren van een symmetrische matrix (Jacobi), grootste eerst
function eigSym(C) {
  const n = C.length, A = C.map(r => [...r]), V = A.map((_, i) => A.map((_, j) => +(i === j)));
  for (let s = 0; s < 40; s++) for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
    if (Math.abs(A[p][q]) < 1e-14) continue;
    const th = .5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), z = Math.sin(th);
    for (let k = 0; k < n; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - z * b; A[k][q] = z * a + c * b; }
    for (let k = 0; k < n; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - z * b; A[q][k] = z * a + c * b; }
    for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - z * b; V[k][q] = z * a + c * b; }
  }
  return A.map((_, i) => ({ l: A[i][i], v: V.map(r => r[i]) })).sort((a, b) => b.l - a.l);
}
function fft(re, im, n, o, st, inv) {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const p = o + i * st, q = o + j * st; let t = re[p]; re[p] = re[q]; re[q] = t; t = im[p]; im[p] = im[q]; im[q] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const a = (inv ? 2 : -2) * Math.PI / L, h = L >> 1; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += L) { const p = o + i * st, q = p + h * st, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } } }
}
// Hellingen naar hoogte (Frankot-Chellappa); trage golvingen van het doek vallen weg
K.height = (gx, gy, w, h) => {
  const pw = 2 ** Math.ceil(Math.log2(w * 1.1)), ph = 2 ** Math.ceil(Math.log2(h * 1.1)), N = pw * ph, a = new Float32Array(N), b = new Float32Array(N), c = new Float32Array(N), d = new Float32Array(N), m = w * .04;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(1, (Math.min(x, w - 1 - x, y, h - 1 - y) + 1) / m); a[y * pw + x] = gx[y * w + x] * e; c[y * pw + x] = gy[y * w + x] * e; }
  const f2 = (r, i, inv) => { for (let y = 0; y < ph; y++) fft(r, i, pw, y * pw, 1, inv); for (let x = 0; x < pw; x++) fft(r, i, ph, x, pw, inv); };
  f2(a, b); f2(c, d); const u0 = (2 * Math.PI / (w * .3)) ** 2;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const p = y * pw + x, u = 2 * Math.PI * (x > pw / 2 ? x - pw : x) / pw, v = 2 * Math.PI * (y > ph / 2 ? y - ph : y) / ph, q = u * u + v * v, z = 1 / (q + u0 * u0 / (q + 1e-9) + 1e-9), r = (u * b[p] + v * d[p]) * z, i = -(u * a[p] + v * c[p]) * z; a[p] = r; b[p] = i; }
  f2(a, b, true); const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = a[y * pw + x] / N; return o;
};
// Maat voor scherpte: fijne details ten opzichte van het geheel
K.sharp = im => { const s = K.shrink(im, 900), l = s.c[1], a = blur(l, s.w, s.h, 1), b = blur(l, s.w, s.h, 3), g = blur(l, s.w, s.h, 25); return std(a.map((x, i) => x - b[i])) / (std(l.map((x, i) => x - g[i])) || 1); };
K.pack = im => ({ w: im.w, h: im.h, c: im.c.map(a => Uint8ClampedArray.from(a)) });
// Voegt uitgelijnde foto's samen: mediaan van de kleur (minder ruis, geen glans) en het verfoppervlak uit de lichtverschillen.
K.merge = ims => {
  const { w, h } = ims[0], n = w * h, N = ims.length, k = w / 2040, D = [];
  const nor = ims.map(im => {
    const p = im.c.map(u => { const a = Float32Array.from(u), b = blur(a, w, h, 160 * k); let m = 0; for (const x of a) m += x; m /= n; return a.map((x, i) => (x + 4) / (b[i] + 4) * m); });
    const l = new Float32Array(n); for (let i = 0; i < n; i++) l[i] = Math.log(.299 * p[0][i] + .587 * p[1][i] + .114 * p[2][i] + 4);
    const f = blur(l, w, h, Math.max(1, 3 * k)), b = blur(f, w, h, 90 * k); D.push(f.map((x, i) => x - b[i])); return p.map(a => Uint16Array.from(a, x => Math.min(65535, x * 64)));
  });
  const c = [0, 1, 2].map(j => { const o = new Float32Array(n), t = new Uint16Array(N); for (let i = 0; i < n; i++) { for (let q = 0; q < N; q++) t[q] = nor[q][j][i]; t.sort(); o[i] = (N % 2 ? t[N >> 1] : (t[N / 2 - 1] + t[N / 2]) / 2) / 64; } return o; });
  if (N > 3) c.forEach((a, j) => { const b = blur(a, w, h, 5 * k); c[j] = a.map((x, i) => x + .6 * (x - b[i])); });
  for (let i = 0; i < n; i++) { let m = 0; for (const d of D) m += d[i]; m /= N; for (const d of D) d[i] -= m; }
  for (const d of D) { const s = 3.5 * std(d); for (let i = 0; i < n; i++) d[i] = d[i] > s ? s : d[i] < -s ? -s : d[i]; }
  const E = eigSym(D.map(a => D.map(b => { let s = 0; for (let i = 0; i < n; i += 2) s += a[i] * b[i]; return s; }))), tot = E.reduce((s, e) => s + Math.max(0, e.l), 0) || 1;
  const R = E.slice(0, Math.min(2, N - 1)).map(e => { const o = new Float32Array(n); for (let q = 0; q < N; q++) for (let i = 0; i < n; i++) o[i] += e.v[q] * D[q][i]; return o; });
  const out = { im: { w, h, c }, share: (E[0].l + (E[1]?.l || 0)) / tot, r1: R[0] };
  if (N < 3) return out;
  // De twee hoofdbeelden zijn een mengsel van de x- en y-helling. Een echt oppervlak heeft geen 'draaiing': dat legt de mengverhouding vast.
  const S = R.map(r => blur(r, w, h, 4 * k)), M = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  for (let y = 2; y < h - 2; y += 1) for (let x = 2 + y % 2; x < w - 2; x += 2) { const i = y * w + x, t = [S[0][i + w] - S[0][i - w], S[1][i + w] - S[1][i - w], S[0][i - 1] - S[0][i + 1], S[1][i - 1] - S[1][i + 1]]; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) M[a][b] += t[a] * t[b]; }
  const v = eigSym(M)[3].v, mixR = (a, b) => R[0].map((x, i) => a * x + b * R[1][i]);
  out.gx = mixR(v[0], v[1]); out.gy = mixR(v[2], v[3]); return out;
};
// Zoekt lijnstukken in elke richting en verbindt onderbroken halen (donker = haal)
K.lines = (d, w, h) => {
  const n = w * h, o = new Float32Array(n), f = blur(d, w, h, Math.max(1, w * .003)), len = w * .032, off = w * .016, T = 5;
  for (let a = 0; a < 12; a++) {
    const c = Math.cos(a * Math.PI / 12), s = Math.sin(a * Math.PI / 12), P = []; for (let t = -T; t <= T; t++) P.push(Math.round(t / T * len * s) * w + Math.round(t / T * len * c));
    const line = new Float32Array(n), m = Math.ceil(len + off) + 1, q = Math.round(off * c) * w - Math.round(off * s);
    for (let y = Math.ceil(len) + 1; y < h - len - 1; y++) for (let x = Math.ceil(len) + 1; x < w - len - 1; x++) { const i = y * w + x; let z = 0; for (const p of P) z += f[i + p]; line[i] = z / P.length; }
    for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x, r = Math.min(line[i + q], line[i - q]) - line[i]; if (r > o[i]) o[i] = r; }
  }
  return o.map(x => -x);
};
// Leert de verfkleur van een aangewezen haal. pts: punten 0..1 in de uitsnede
K.learn = (full, pts) => {
  const im = K.shrink(full, 600), { w, h } = im, k = w / 2040, m = new Uint8Array(w * h), dab = (r, v) => { for (const [x, y] of pts) { const X = x * w, Y = y * h; for (let j = Math.max(0, Y - r | 0); j < Math.min(h, Y + r + 1); j++) for (let i = Math.max(0, X - r | 0); i < Math.min(w, X + r + 1); i++) if ((i - X) ** 2 + (j - Y) ** 2 <= r * r) m[j * w + i] = v; } };
  dab(w * .035, 1); dab(w * .007, 2);
  const res = im.c.map(a => { const s = blur(a, w, h, 6 * k), b = blur(s, w, h, 110 * k); return s.map((x, i) => x - b[i]); }), A = covar(res, i => m[i] === 2), B = covar(res, i => m[i] === 0), all = B.C.reduce((s, r, i) => s + r[i], 0) / 3;
  if (A.n < 10) return null;
  const v = solve3(B.C.map((r, i) => r.map((x, j) => .7 * x + .3 * A.C[i][j] + (i === j ? .15 * all + .2 : 0))), B.mu.map((x, i) => x - A.mu[i])), q = Math.hypot(...v) || 1; return v.map(x => x / q);
};
K.lamp = (gx, gy, a, strength) => { const c = Math.cos(a), s = Math.sin(a), d = new Float32Array(gx.length); for (let i = 0; i < d.length; i++) d[i] = gx[i] * c + gy[i] * s; return K.soft(d, strength); };
if (typeof module !== 'undefined') module.exports = K;
