'use strict';
importScripts('kern.js');
let im = null, list = [], relief = [], cvP = null, ref = null, stack = [];
const getCV = () => cvP ??= (async () => {
  importScripts('opencv.js'); let c = self.cv;
  if (c instanceof Promise) c = await c;
  if (!c.Mat) await new Promise(r => { c.onRuntimeInitialized = r; });
  return { cv: c };
})().catch(e => { cvP = null; throw e; });
function rank(pol) {
  const r = K.rank(im, pol); list = r.list.map(x => x.ver);
  const out = r.list.map((x, i) => ({ kind: 'ver', i, name: x.ver.name, streak: !!x.ver.streak, w: r.w, h: r.h, px: K.gray(x.d, 55) }));
  const s = K.shrink(im, 600), extra = [];
  relief.forEach((d, i) => { const q = K.shrink({ w: im.w, h: im.h, c: [d] }, 600); extra.push({ kind: 'relief', i, name: 'Reliëf ' + (i + 1), w: q.w, h: q.h, px: K.soft(q.c[0], 55) }); });
  extra.push({ kind: 'colour', name: 'Contrast in kleur', w: s.w, h: s.h, px: K.colour(s, 55) });
  return relief.length ? [...extra.slice(0, relief.length), ...out, extra[extra.length - 1]] : [...out, ...extra];
}
function feats(cv, g) {
  const f = new cv.Mat(), cl = new cv.CLAHE(3, new cv.Size(8, 8)), kp = new cv.KeyPointVector(), de = new cv.Mat(), no = new cv.Mat();
  cl.apply(g, f); const a = new cv.ORB(6000); a.detectAndCompute(f, no, kp, de); [f, cl, no, a].forEach(x => x.delete()); return { kp, de };
}
// Verkleinde grijze kopie voor het zoeken naar overeenkomsten
function small(cv, m) { const g = new cv.Mat(), s = Math.min(1, 1400 / Math.max(m.cols, m.rows)); cv.cvtColor(m, g, cv.COLOR_RGBA2GRAY); cv.resize(g, g, new cv.Size(Math.round(m.cols * s), Math.round(m.rows * s)), 0, 0, cv.INTER_AREA); return { g, s }; }
const mul = (A, B) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]));
// Patroon van een uitsnede zonder belichting, om te controleren of twee foto's echt op elkaar passen
function pattern(p) { const s = K.shrink(p, 300), k = s.w, l = s.c[1].map((x, i) => .3 * s.c[0][i] + .6 * x + .1 * s.c[2][i]), a = blur(l, s.w, s.h, 1.5), b = blur(l, s.w, s.h, k * .06); return a.map((x, i) => x - b[i]); }
const cc = (a, b) => { let p = 0, q = 0, r = 0; for (let i = 0; i < a.length; i++) { p += a[i] * b[i]; q += a[i] * a[i]; r += b[i] * b[i]; } return p / Math.sqrt(q * r || 1); };
async function add(d) {
  const { cv } = await getCV(), src = cv.matFromImageData({ data: d.px, width: d.w, height: d.h }), { g, s } = small(cv, src), F = feats(cv, g);
  const bin = []; const keep = m => (bin.push(m), m);
  try {
    if (!ref) { const c = d.crop; ref = { F, s, crop: c }; stack = [K.fromRGBA(c.px, c.w, c.h)]; ref.pat = pattern(stack[0]); return true; }
    const bf = keep(new cv.BFMatcher(cv.NORM_HAMMING, false)), ms = keep(new cv.DMatchVectorVector()); if (!F.de.rows) return false;
    bf.knnMatch(F.de, ref.F.de, ms, 2); const p = [], q = [];
    for (let i = 0; i < ms.size(); i++) { const m = ms.get(i); if (m.size() > 1 && m.get(0).distance < .8 * m.get(1).distance) { const a = F.kp.get(m.get(0).queryIdx).pt, b = ref.F.kp.get(m.get(0).trainIdx).pt; p.push(a.x / s, a.y / s); q.push(b.x / ref.s, b.y / ref.s); } m.delete(); }
    if (p.length < 24) return false;
    const P = keep(cv.matFromArray(p.length / 2, 1, cv.CV_32FC2, p)), Q = keep(cv.matFromArray(q.length / 2, 1, cv.CV_32FC2, q)), mask = keep(new cv.Mat()), H = keep(cv.findHomography(P, Q, cv.RANSAC, 4 / ref.s, mask));
    if (H.empty() || cv.countNonZero(mask) < 12) return false;
    const c = ref.crop, z = c.w / c.sw, T = [z, 0, -c.x * z, 0, z, -c.y * z, 0, 0, 1]; let M = mul(T, [...H.data64F]);
    const warp = N => { const o = new cv.Mat(), m = cv.matFromArray(3, 3, cv.CV_64F, N); cv.warpPerspective(src, o, m, new cv.Size(c.w, c.h), cv.INTER_CUBIC, cv.BORDER_REPLICATE); const r = K.fromRGBA(o.data, c.w, c.h); o.delete(); m.delete(); return r; };
    let w = warp(M), best = cc(ref.pat, pattern(w));
    try { // fijn uitlijnen op de uitsnede zelf
      const W = Math.min(700, c.w), gm = q => { const t = K.shrink(q, W), l = t.c[1], b = blur(l, t.w, t.h, t.w * .05), sd = std(l.map((x, i) => x - b[i])) || 1; return cv.matFromArray(t.h, t.w, cv.CV_32F, Array.from(l, (x, i) => (x - b[i]) / sd)); };
      const A = keep(gm(stack[0])), B = keep(gm(w)), I = keep(cv.matFromArray(3, 3, cv.CV_32F, [1, 0, 0, 0, 1, 0, 0, 0, 1])), f = c.w / A.cols, no = keep(new cv.Mat());
      cv.findTransformECC(A, B, I, cv.MOTION_HOMOGRAPHY, new cv.TermCriteria(3, 50, 1e-5), no, 5);
      const R = keep(new cv.Mat()); cv.invert(I, R); const N = mul(mul([f, 0, 0, 0, f, 0, 0, 0, 1], [...R.data32F]), mul([1 / f, 0, 0, 0, 1 / f, 0, 0, 0, 1], M)), w2 = warp(N), b2 = cc(ref.pat, pattern(w2));
      if (b2 > best) { w = w2; best = b2; }
    } catch (e) { /* grove uitlijning blijft staan */ }
    if (best < .3) return false;
    stack.push(w); return true;
  } finally { src.delete(); g.delete(); bin.forEach(m => m.delete()); if (ref?.F !== F) { F.kp.delete(); F.de.delete(); } }
}
onmessage = async e => {
  const { id, cmd, d } = e.data; let r;
  try {
    if (cmd === 'set') { im = K.fromRGBA(d.px, d.w, d.h); relief = []; r = rank(d.pol); }
    if (cmd === 'pol') r = rank(d.pol);
    if (cmd === 'render') { const px = d.kind === 'ver' ? K.gray(K.flat(im, list[d.i]), d.strength) : d.kind === 'relief' ? K.soft(relief[d.i], d.strength) : K.colour(im, d.strength); r = { w: im.w, h: im.h, px }; }
    if (cmd === 'begin') { if (ref) { ref.F.kp.delete(); ref.F.de.delete(); } ref = null; stack = []; r = true; }
    if (cmd === 'add') r = await add(d);
    if (cmd === 'merge') { const m = K.merge(stack); im = m.im; relief = m.relief; stack = []; r = rank(d.pol); }
    const tr = Array.isArray(r) ? r.map(x => x.px.buffer) : r?.px ? [r.px.buffer] : [];
    postMessage({ id, r }, tr);
  } catch (err) { postMessage({ id, err: String(err?.message || err) }); }
};
