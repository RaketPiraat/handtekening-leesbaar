'use strict';
importScripts('kern.js');
let im = null, vers = [], cvP = null, ref = null, stack = [], sharp = [], G = null, hand = null;
const getCV = () => cvP ??= (async () => {
  importScripts('opencv.js'); let c = self.cv;
  if (c instanceof Promise) c = await c;
  if (!c.Mat) await new Promise(r => { c.onRuntimeInitialized = r; });
  return { cv: c };
})().catch(e => { cvP = null; throw e; });

// ---- versies
function rank(pol) {
  const r = K.rank(im, pol), s = K.shrink(im, 600); vers = []; let top = r.list[0], out = r.list.map(x => ({ kind: 'ver', ver: x.ver, name: x.ver.name, streak: !!x.ver.streak, s: x.s, w: r.w, h: r.h, px: K.gray(x.d, 55), d: x.d }));
  if (hand) { const l = ['h', null].map(streak => { const ver = { name: 'Door jou aangewezen verf', v: hand, chroma: false, streak }, d = K.flat(s, ver); return { kind: 'ver', ver, name: ver.name, streak: !!streak, s: 99 + K.score(d, s.w, s.h), w: s.w, h: s.h, px: K.gray(d, 55), d }; }); out.push(...l); }
  if (G?.gx) {
    const { w, h } = G, z = K.height(G.gx, G.gy, w, h), a = z.map(x => -x), sm = d => K.shrink({ w, h, c: [d] }, 600), A = sm(a), B = sm(z), sa = K.score(A.c[0], A.w, A.h), sb = K.score(B.c[0], B.w, B.h), up = sa >= sb, q = up ? A : B;
    out.push({ kind: 'plane', plane: { d: up ? a : z, w, h }, name: 'Hoogte van de verf', s: Math.max(sa, sb) * 1.25, w: q.w, h: q.h, px: K.gray(q.c[0], 55), d: q.c[0] });
  }
  out.sort((a, b) => b.s - a.s); top = out[0]; const extra = [];
  if (G?.gx) { const a = K.shrink({ w: G.w, h: G.h, c: [G.gx, G.gy] }, 600); extra.push({ kind: 'lamp', name: 'Met draaibare lamp', w: a.w, h: a.h, px: K.lamp(a.c[0], a.c[1], .8, 55) }); }
  else if (G?.r1) { const a = K.shrink({ w: G.w, h: G.h, c: [G.r1] }, 600); extra.push({ kind: 'soft', plane: { d: G.r1, w: G.w, h: G.h }, name: 'Reliëf', w: a.w, h: a.h, px: K.soft(a.c[0], 55) }); }
  out.splice(1, 0, ...extra); if (G) out.length = Math.min(out.length, 6);
  const L = K.lines(top.d, top.w, top.h); out.push({ kind: 'plane', plane: { d: L, w: top.w, h: top.h }, name: 'Halen verbonden (deels vermoeden)', w: top.w, h: top.h, px: K.gray(L, 55) });
  out.push({ kind: 'colour', name: 'Contrast in kleur', w: s.w, h: s.h, px: K.colour(s, 55) });
  vers = out; return out.map(v => ({ kind: v.kind, name: v.name, streak: v.streak, w: v.w, h: v.h, px: v.px }));
}
function render(d) {
  const v = vers[d.i], p = v.plane;
  if (v.kind === 'ver') return { w: im.w, h: im.h, px: K.gray(K.flat(im, v.ver), d.strength) };
  if (v.kind === 'plane') return { w: p.w, h: p.h, px: K.gray(p.d, d.strength) };
  if (v.kind === 'soft') return { w: p.w, h: p.h, px: K.soft(p.d, d.strength) };
  if (v.kind === 'lamp') return { w: G.w, h: G.h, px: K.lamp(G.gx, G.gy, d.lamp, d.strength) };
  return { w: im.w, h: im.h, px: K.colour(im, d.strength) };
}

// ---- foto's uit de hand op elkaar leggen
const mul = (A, B) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]));
const lumOf = p => p.c[1].map((x, i) => .3 * p.c[0][i] + .6 * x + .1 * p.c[2][i]);
const cc = (a, b) => { let p = 0, q = 0, r = 0; for (let i = 0; i < a.length; i++) { p += a[i] * b[i]; q += a[i] * a[i]; r += b[i] * b[i]; } return p / Math.sqrt(q * r || 1); };
// Beeld zonder belichting, op breedte W: overal even licht en even veel contrast
function norm(p, W, s1) { const s = K.shrink(p, W), l = lumOf(s), a = blur(l, s.w, s.h, s1), b = blur(l, s.w, s.h, s.w * .05), d = a.map((x, i) => x - b[i]), e = blur(d.map(x => x * x), s.w, s.h, s.w * .08); return { w: s.w, h: s.h, d: d.map((x, i) => { const y = x / Math.sqrt(e[i] + 1); return y > 3 ? 3 : y < -3 ? -3 : y; }) }; }
const pattern = p => norm(p, 400, 1.5).d;
function gray(cv, m) { const g = new cv.Mat(), s = Math.min(1, 1500 / Math.max(m.cols, m.rows)); cv.cvtColor(m, g, cv.COLOR_RGBA2GRAY); if (s < 1) cv.resize(g, g, new cv.Size(Math.round(m.cols * s), Math.round(m.rows * s)), 0, 0, cv.INTER_AREA); return { g, s }; }
function feats(cv, g, box, type) {
  const f = new cv.Mat(), cl = new cv.CLAHE(4, new cv.Size(12, 12)), kp = new cv.KeyPointVector(), de = new cv.Mat(), mask = box ? cv.Mat.zeros(g.rows, g.cols, cv.CV_8U) : new cv.Mat();
  if (box) { const R = mask.roi(new cv.Rect(...box)); R.setTo(new cv.Scalar(255)); R.delete(); }
  cl.apply(g, f); const a = type === 'akaze' ? new cv.AKAZE() : new cv.ORB(8000, 1.2, 10); a.detectAndCompute(f, mask, kp, de);
  const pt = []; for (let i = 0; i < kp.size(); i++) { const q = kp.get(i).pt; pt.push(q.x, q.y); } [f, cl, mask, a, kp].forEach(x => x.delete()); return { pt, de };
}
function homog(cv, F, s, R, rs) { // foto -> doelfoto, in volle pixels
  if (F.de.rows < 20 || R.de.rows < 20) return null; const bin = [], keep = m => (bin.push(m), m);
  try {
    const bf = keep(new cv.BFMatcher(cv.NORM_HAMMING, false)), ms = keep(new cv.DMatchVectorVector()); bf.knnMatch(F.de, R.de, ms, 2); const p = [], q = [];
    for (let i = 0; i < ms.size(); i++) { const m = ms.get(i); if (m.size() > 1) { const a = m.get(0), b = m.get(1); if (a.distance < .82 * b.distance) { p.push(F.pt[a.queryIdx * 2] / s, F.pt[a.queryIdx * 2 + 1] / s); q.push(R.pt[a.trainIdx * 2] / rs, R.pt[a.trainIdx * 2 + 1] / rs); } } m.delete(); }
    if (p.length < 20) return null;
    const P = keep(cv.matFromArray(p.length / 2, 1, cv.CV_32FC2, p)), Q = keep(cv.matFromArray(q.length / 2, 1, cv.CV_32FC2, q)), mask = keep(new cv.Mat()), H = keep(cv.findHomography(P, Q, cv.RANSAC, 4 / rs, mask, 5000, .999));
    if (H.empty()) return null; const M = [...H.data64F], det = M[0] * M[4] - M[1] * M[3], inl = cv.countNonZero(mask); return inl < 9 || det < .05 || det > 20 ? null : { M, inl };
  } finally { bin.forEach(m => m.delete()); }
}
async function add(d) {
  const { cv } = await getCV(), src = cv.matFromImageData({ data: d.px, width: d.w, height: d.h }), { g, s } = gray(cv, src), bin = [src, g], keep = m => (bin.push(m), m), memo = {};
  const F = t => memo[t] ??= (f => (keep(f.de), f))(feats(cv, g, null, t));
  try {
    if (!ref) {
      const c = d.crop, z = c.w / c.sw, bh = c.h / z, mx = c.sw * .5, my = bh * .8, x0 = Math.max(0, (c.x - mx) * s | 0), y0 = Math.max(0, (c.y - my) * s | 0), box = [x0, y0, Math.min(g.cols, (c.x + c.sw + mx) * s | 0) - x0, Math.min(g.rows, (c.y + bh + my) * s | 0) - y0];
      const p = K.fromRGBA(c.px, c.w, c.h); ref = { crop: c, T: [z, 0, -c.x * z, 0, z, -c.y * z, 0, 0, 1], pat: pattern(p), first: p, views: [{ s, near: feats(cv, g, box), all: feats(cv, g), ak: null, g: g.clone(), box, M: [1, 0, 0, 0, 1, 0, 0, 0, 1] }] }; stack = [K.pack(p)]; sharp = [K.sharp(p)]; return true;
    }
    const c = ref.crop, size = new cv.Size(c.w, c.h);
    const warp = N => { const o = new cv.Mat(), m = cv.matFromArray(3, 3, cv.CV_64F, N); cv.warpPerspective(src, o, m, size, cv.INTER_CUBIC, cv.BORDER_REPLICATE); const r = K.fromRGBA(o.data, c.w, c.h); o.delete(); m.delete(); return r; };
    let best = { q: -1 }; const attempt = (h, V) => { if (!h) return; const M = mul(ref.T, mul(V.M, h.M)), w = warp(M), q = cc(ref.pat, pattern(w)); if (q > best.q) best = { q, M, w, inl: h.inl, full: mul(V.M, h.M) }; };
    const V0 = ref.views[0]; // eerst alleen rond de handtekening: muur en lijst liggen op een andere diepte
    attempt(homog(cv, F('orb'), s, V0.near, V0.s), V0); if (best.q < .6) attempt(homog(cv, F('orb'), s, V0.all, V0.s), V0);
    if (best.q < .4) { V0.ak ??= feats(cv, V0.g, V0.box, 'akaze'); attempt(homog(cv, F('akaze'), s, V0.ak, V0.s), V0); }
    for (const V of ref.views.slice(1)) if (best.q < .4) attempt(homog(cv, F('orb'), s, V.all, V.s), V); // via een foto die al past
    if (best.q < .05) return false;
    for (const [W, sg] of [[260, 2], [520, 1.2], [900, 1]]) { try { // fijn uitlijnen, van grof naar fijn
      const X = norm(ref.first, W, sg), Y = norm(best.w, W, sg), A = keep(cv.matFromArray(X.h, X.w, cv.CV_32F, X.d)), B = keep(cv.matFromArray(Y.h, Y.w, cv.CV_32F, Y.d)), I = keep(cv.matFromArray(3, 3, cv.CV_32F, [1, 0, 0, 0, 1, 0, 0, 0, 1])), f = c.w / X.w, no = keep(new cv.Mat());
      cv.findTransformECC(A, B, I, cv.MOTION_HOMOGRAPHY, new cv.TermCriteria(3, 60, 1e-5), no, 5); const R = keep(new cv.Mat()); cv.invert(I, R);
      const D = mul(mul([f, 0, 0, 0, f, 0, 0, 0, 1], [...R.data32F]), [1 / f, 0, 0, 0, 1 / f, 0, 0, 0, 1]), M = mul(D, best.M), w = warp(M), q = cc(ref.pat, pattern(w)); if (q > best.q) best = { ...best, q, M, w };
    } catch (e) { /* grovere uitlijning blijft staan */ } }
    { // bol doek en lensvervorming: kleine, vloeiende plaatselijke verschuivingen
      const X = norm(ref.first, 600, 1.2), Y = norm(best.w, 600, 1.2), u8 = n => keep(cv.matFromArray(n.h, n.w, cv.CV_8U, Uint8Array.from(n.d, x => 128 + x * 40))), fl = keep(new cv.Mat()); cv.calcOpticalFlowFarneback(u8(X), u8(Y), fl, .5, 3, 41, 4, 7, 1.5, 0);
      const n = X.w * X.h, f = c.w / X.w, u = new Float32Array(n), v = new Float32Array(n), lim = X.w * .02; for (let i = 0; i < n; i++) { u[i] = Math.max(-lim, Math.min(lim, fl.data32F[i * 2])); v[i] = Math.max(-lim, Math.min(lim, fl.data32F[i * 2 + 1])); }
      const U = keep(cv.matFromArray(X.h, X.w, cv.CV_32F, blur(u, X.w, X.h, X.w * .035))), Q = keep(cv.matFromArray(X.h, X.w, cv.CV_32F, blur(v, X.w, X.h, X.w * .035))); cv.resize(U, U, size, 0, 0, cv.INTER_CUBIC); cv.resize(Q, Q, size, 0, 0, cv.INTER_CUBIC);
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const i = y * c.w + x; U.data32F[i] = U.data32F[i] * f + x; Q.data32F[i] = Q.data32F[i] * f + y; }
      const m = keep(cv.matFromArray(3, 3, cv.CV_64F, best.M)), a = keep(new cv.Mat()), b = keep(new cv.Mat()); cv.warpPerspective(src, a, m, size, cv.INTER_CUBIC, cv.BORDER_REPLICATE); cv.remap(a, b, U, Q, cv.INTER_CUBIC, cv.BORDER_REPLICATE);
      const w = K.fromRGBA(b.data, c.w, c.h), q = cc(ref.pat, pattern(w)); if (q > best.q + .003) best = { ...best, q, w };
    }
    if (best.q < .3 && !(best.inl > 40 && best.q > .12)) return false;
    if (ref.views.length < 4) ref.views.push({ s, all: { pt: F('orb').pt, de: F('orb').de.clone() }, M: best.full });
    stack.push(K.pack(best.w)); sharp.push(K.sharp(best.w)); return true;
  } finally { bin.forEach(m => m.delete()); }
}
function clear() { ref?.views.forEach(v => [v.near?.de, v.all?.de, v.ak?.de, v.g].forEach(m => m?.delete())); ref = null; stack = []; sharp = []; }
onmessage = async e => {
  const { id, cmd, d } = e.data; let r;
  try {
    if (cmd === 'set') { im = K.fromRGBA(d.px, d.w, d.h); G = hand = null; r = rank(d.pol); }
    if (cmd === 'pol') r = rank(d.pol);
    if (cmd === 'learn') { const v = K.learn(im, d.pts); if (v) hand = v; r = v ? rank(d.pol) : false; }
    if (cmd === 'render') r = render(d);
    if (cmd === 'begin') { clear(); r = true; }
    if (cmd === 'add') r = await add(d);
    if (cmd === 'merge') {
      // veel onscherpere foto's doen niet mee, zolang er genoeg overblijven
      const m = [...sharp].sort((a, b) => a - b)[sharp.length >> 1], ok = stack.filter((_, i) => !i || sharp[i] > .5 * m), use = ok.length >= 3 ? ok : stack, blurry = stack.length - use.length; clear(); const M = K.merge(use); im = M.im; hand = null; G = { w: im.w, h: im.h, gx: M.gx, gy: M.gy, r1: M.r1 }; r = { list: rank(d.pol), n: use.length, blurry, share: M.share };
    }
    const l = Array.isArray(r) ? r : r?.list || (r?.px ? [r] : []); postMessage({ id, r }, l.map(x => x.px.buffer));
  } catch (err) { postMessage({ id, err: String(err?.message || err) }); }
};
