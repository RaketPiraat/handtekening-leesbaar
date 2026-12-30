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
// Voegt uitgelijnde foto's samen: mediaan van de kleur, en het relief uit de verschillen in licht.
K.merge = (ims) => {
  const { w, h } = ims[0], n = w * h, N = ims.length, k = w / 2040;
  const nor = ims.map(im => im.c.map(a => { const b = blur(a, w, h, 160 * k); let m = 0; for (const x of a) m += x; m /= n; return a.map((x, i) => (x + 4) / (b[i] + 4) * m); }));
  const c = [0, 1, 2].map(j => { const o = new Float32Array(n), t = new Array(N); for (let i = 0; i < n; i++) { for (let q = 0; q < N; q++) t[q] = nor[q][j][i]; t.sort((x, y) => x - y); o[i] = N % 2 ? t[N >> 1] : (t[N / 2 - 1] + t[N / 2]) / 2; } return o; });
  const D = nor.map(p => { const l = new Float32Array(n); for (let i = 0; i < n; i++) l[i] = Math.log(.299 * p[0][i] + .587 * p[1][i] + .114 * p[2][i] + 4); return blur(l, w, h, Math.max(1, 3 * k)); });
  for (let i = 0; i < n; i++) { let m = 0; for (const d of D) m += d[i]; m /= N; for (const d of D) d[i] -= m; }
  const relief = [];
  for (let r = 0; r < Math.min(2, N - 1); r++) {
    let v = D.map((_, i) => Math.cos(1 + i * 2.1)); const C = D.map(a => D.map(b => { let s = 0; for (let i = 0; i < n; i += 2) s += a[i] * b[i]; return s; }));
    for (let it = 0; it < 60; it++) { v = C.map(row => row.reduce((s, x, i) => s + x * v[i], 0)); const m = Math.hypot(...v) || 1; v = v.map(x => x / m); }
    const o = new Float32Array(n); for (let i = 0; i < n; i++) for (let q = 0; q < N; q++) o[i] += v[q] * D[q][i];
    for (let q = 0; q < N; q++) for (let i = 0; i < n; i++) D[q][i] -= v[q] * o[i];
    const b = blur(o, w, h, 110 * k); relief.push(o.map((x, i) => x - b[i]));
  }
  return { im: { w, h, c }, relief };
};
if (typeof module !== 'undefined') module.exports = K;
