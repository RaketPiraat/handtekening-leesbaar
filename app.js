'use strict';
{
const $ = i => document.getElementById(i), cl = (v, a, b) => Math.max(a, Math.min(b, v));
let mode = '', lampOn = false, ext = null, items = [], cur = null, src = null, vers = [], sel = 0, job = 0, merged = 0, blob = null, url = null, busy = false, size = [1, 1];
const wk = new Worker('werker.js'), wait = new Map(); let nr = 0;
wk.onmessage = e => { const [ok, no] = wait.get(e.data.id); wait.delete(e.data.id); e.data.err ? no(new Error(e.data.err)) : ok(e.data.r); };
wk.onerror = () => { $('stat').textContent = 'Er ging iets mis. Ververs de pagina en probeer het opnieuw.'; wait.forEach(([, no]) => no(new Error('worker'))); wait.clear(); };
const ask = (cmd, d = {}, tr = []) => new Promise((ok, no) => { wait.set(++nr, [ok, no]); wk.postMessage({ id: nr, cmd, d }, tr); });
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const paint = (c, r) => { c.width = r.w; c.height = r.h; c.getContext('2d').putImageData(new ImageData(r.px, r.w, r.h), 0, 0); return c; };
const pixels = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;

function sample() { // nagemaakt water met een vage handtekening
  const c = mk(1000, 640), g = c.getContext('2d'); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#4b4d40'; g.fillRect(0, 0, 1000, 640); g.lineCap = 'round';
  for (let i = 0; i < 1500; i++) { const y = R() * 640, x = R() * 1000, v = 60 + R() * 34 | 0; g.strokeStyle = `rgba(${v},${v + 3},${v - 10},.45)`; g.lineWidth = 1 + R() * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 + R() * 200, y + R() * 5 - 2); g.stroke(); }
  g.fillStyle = 'rgba(42,36,36,.55)'; g.font = 'italic 700 150px Georgia,serif'; g.save(); g.translate(240, 420); g.rotate(-.06); g.fillText('Voorbeeld', -60, 0); g.restore();
  for (let i = 0; i < 120; i++) { const y = R() * 640, x = R() * 1000; g.strokeStyle = 'rgba(214,200,165,.7)'; g.lineWidth = 1 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + R() * 45, y + R() * 6 - 3); g.stroke(); }
  return c;
}
const load = u => new Promise((ok, no) => { const im = new Image; im.onload = () => ok(im); im.onerror = no; im.src = u; });
function toCanvas(im, rot, max) { const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, z = Math.min(1, Math.sqrt(max / (W * H))), w = W * z, h = H * z, o = rot % 2, c = mk(o ? h : w, o ? w : h), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(rot * Math.PI / 2); g.drawImage(im, -w / 2, -h / 2, w, h); return c; }
function crop(s, b) { const x = b[0] * s.width, y = b[1] * s.height, sw = b[2] * s.width, sh = b[3] * s.height, z = Math.min(3, 1200 / Math.max(sw, sh)), c = mk(sw * z, sh * z), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s, x, y, sw, sh, 0, 0, c.width, c.height); return { px: pixels(c), w: c.width, h: c.height, x, y, sw }; }

// ---- resultaat
async function main() {
  const v = vers[sel]; if (!v) return; const id = ++job, r = await ask('render', { i: sel, lamp: $('lamp').value * Math.PI / 180, strength: +$('str').value }); if (id !== job) return;
  const c = paint(mk(1, 1), r); size = [r.w, r.h];
  c.toBlob(b => { if (id !== job || !b) return; if (url) URL.revokeObjectURL(url); blob = b; url = URL.createObjectURL(b); $('main').src = url; $('main').alt = 'Bewerkte handtekening: ' + v.name; }, 'image/jpeg', .94);
  [...$('vers').children].forEach((b, i) => b.setAttribute('aria-pressed', i === sel)); $('lampbox').hidden = v.kind !== 'lamp'; if (v.kind !== 'lamp') spin(false); draw();
}
function list(r) {
  vers = r; sel = 0; $('vers').replaceChildren(...r.map((v, i) => { const b = document.createElement('button'), t = document.createElement('span'); t.textContent = (i ? '' : 'Beste keuze: ') + v.name + (v.streak ? ', penseelstreken gedempt' : ''); b.append(paint(mk(1, 1), v), t); b.onclick = () => { sel = i; main().catch(oops); $('rt').scrollIntoView({ block: 'start' }); }; return b; }));
  $('stat').textContent = merged ? `Gemaakt uit ${merged} beelden.` : items.length > 1 ? 'Dit is uit één beeld. Tik hierboven op de rode knop om alle beelden te gebruiken.' : ''; return main();
}
const oops = e => { console.error(e); $('stat').textContent = 'Het rekenen is niet gelukt. Probeer een kleiner kader of een andere foto.'; };
let timer = 0, turn = 0;
function run() { // korte pauze, zodat slepen soepel blijft
  clearTimeout(timer); const t = ++turn; job++; merged = 0; $('stat').textContent = 'Even rekenen…';
  timer = setTimeout(async () => { try { const { px, w, h } = crop(src, cur.box), r = await ask('set', { px, w, h, pol: $('pol').value }, [px.buffer]); if (t === turn) await list(r); } catch (e) { if (t === turn) oops(e); } }, 150);
}
const READY = 'Staat het kader goed? Tik dan op de knop. De beelden worden op elkaar gelegd. Dat kan een paar minuten duren.';
async function combine() {
  if (busy) return; busy = true; clearTimeout(timer); const t = ++turn, b = $('comb'); job++; b.disabled = true; const say = x => { $('stat').textContent = $('prog').textContent = x; };
  const order = [cur, ...items.filter(i => i !== cur)], base = cur, box = [...cur.box], cap = items.length > 8 ? 5e6 : 8e6, todo = []; let n = 1, lock = null;
  const give = async (it, first) => { const c = toCanvas(await load(it.url), it.rot, cap), px = pixels(c), d = { px, w: c.width, h: c.height }, tr = [px.buffer]; if (first) { d.crop = crop(c, box); tr.push(d.crop.px.buffer); } c.width = 1; return ask('add', d, tr); };
  try {
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* scherm mag dan uitgaan */ }
    say('Voorbereiden…'); await ask('begin');
    for (let i = 0; i < order.length; i++) { say(`Beeld ${i + 1} van ${order.length} op elkaar leggen…`); if (await give(order[i], !i)) n += +!!i; else todo.push(order[i]); if (t !== turn) return; }
    if (n > 1) for (const it of todo.splice(0)) { say('Lastige beelden nog eens proberen…'); if (await give(it)) n++; else todo.push(it); if (t !== turn) return; }
    if (n < 2) { $('prog').textContent = 'De beelden pasten niet op elkaar. Film of fotografeer steeds dezelfde plek, en beweeg vooral de lamp.'; run(); return; }
    say('Verf en licht uit elkaar halen…'); const r = await ask('merge', { pol: $('pol').value }); if (t !== turn || cur !== base) return; merged = r.n; await list(r.list);
    const skip = todo.length + r.blurry; if (skip) $('stat').textContent += skip === 1 ? ' Eén beeld was te onscherp of paste niet, en is overgeslagen.' : ` ${skip} beelden waren te onscherp of pasten niet, en zijn overgeslagen.`;
    if (r.n > 3 && r.share < .55) $('stat').textContent += ' Het licht kwam waarschijnlijk steeds van bijna dezelfde kant. Met de lamp verder rondom wordt het beter.';
    $('prog').textContent = 'Klaar. Het resultaat staat hieronder.'; $('rt').scrollIntoView({ block: 'start' });
  } catch (e) { if (t === turn) { oops(e); $('prog').textContent = 'Het is niet gelukt. Haal een paar beelden weg en probeer het opnieuw.'; } } finally { busy = false; b.disabled = false; lock?.release?.().catch(() => {}); }
}
// ---- filmpje: kiest per stukje tijd het scherpste beeld
async function frames(file) {
  const v = document.createElement('video'), u = URL.createObjectURL(file), ev = (n, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error(n)), ms); v.addEventListener(n, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(new Error('video')); }, { once: true }); });
  v.muted = v.playsInline = true; v.preload = 'auto'; Object.assign(v.style, { position: 'fixed', left: 0, top: 0, width: '2px', height: '2px', opacity: .01, pointerEvents: 'none' }); document.body.append(v);
  try {
    const m = ev('loadeddata', 20000); v.src = u; v.load(); v.play().then(() => v.pause()).catch(() => {}); await m; v.pause();
    if (!isFinite(v.duration)) { const d = ev('durationchange', 5000); v.currentTime = 1e7; await d.catch(() => {}); }
    const T = Math.min(isFinite(v.duration) ? v.duration : 10, 60), N = T < 3 ? 5 : 10, P = 4, out = [], z = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight)), q = mk(v.videoWidth * z, v.videoHeight * z), g = q.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < N; i++) {
      $('msg').textContent = `Filmpje bekijken… ${Math.round(i / N * 100)}%`; let best = -1, keep = null;
      for (let j = 0; j < P; j++) {
        const at = Math.max(0, Math.min(T - .05, T * (.03 + .94 * (i + (j + .5) / P) / N))); if (Math.abs(v.currentTime - at) > .001) { const sk = ev('seeked', 6000); v.currentTime = at; try { await sk; } catch { continue; } }
        g.drawImage(v, 0, 0, q.width, q.height); const p = pixels(q), W = q.width; let e = 0, m1 = 0, m2 = 0, n = 0;
        for (let y = q.height * .2 | 0; y < q.height * .8 - 1; y++) for (let x = W * .2 | 0; x < W * .8 - 1; x++) { const k = (y * W + x) * 4 + 1, l = 4 * p[k] - p[k - 4] - p[k + 4] - p[k - W * 4] - p[k + W * 4]; e += l * l; m1 += p[k]; m2 += p[k] * p[k]; n++; }
        const s = e / (m2 - m1 * m1 / n + n * 20); if (s > best) { best = s; keep ??= mk(v.videoWidth, v.videoHeight); keep.getContext('2d').drawImage(v, 0, 0); }
      }
      if (keep) { out.push(await new Promise(r => keep.toBlob(r, 'image/jpeg', .95))); keep.width = 1; }
    }
    return out.filter(Boolean);
  } finally { v.remove(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}

// ---- foto en kader
function place() { const [x, y, w, h] = cur.box; Object.assign($('box').style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); }
async function select(it) {
  cur = it; let im; try { im = it.url ? await load(it.url) : sample(); } catch { $('msg').textContent = 'Deze foto kan niet worden geopend.'; return; } if (cur !== it) return;
  src = toCanvas(im, it.rot, 12e6); const v = $('view'), z = Math.min(1, 1400 / Math.max(src.width, src.height)); v.width = src.width * z; v.height = src.height * z; v.getContext('2d').drawImage(src, 0, 0, v.width, v.height); bar(); place(); draw(); run();
}
function bar() {
  $('thumbs').replaceChildren(...items.map((it, i) => { const b = document.createElement('button'), m = new Image; m.src = it.url; m.alt = 'Foto ' + (i + 1); b.append(m); b.setAttribute('aria-pressed', it === cur); b.onclick = () => { if (!busy) select(it); }; return b; }));
  $('thumbs').hidden = $('multi').hidden = items.length < 2; $('del').hidden = !items.length;
}
const demo = () => select({ rot: 0, box: [.13, .4, .76, .34], lines: [] });
$('files').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length || busy) return; $('msg').textContent = 'Even openen…'; let bad = 0, first = null; const film = f => f.type.startsWith('video') || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name);
  const put = async f => { const u = URL.createObjectURL(f); try { await load(u); const it = { url: u, rot: 0, box: [.1, .1, .8, .8], lines: [] }; items.push(it); first ??= it; } catch { bad++; URL.revokeObjectURL(u); } };
  busy = true;
  for (const f of fs) { if (!film(f)) { await put(f); continue; } try { const l = await frames(f); if (!l.length) bad++; for (const b of l) await put(b); } catch (x) { console.warn(x); bad++; } }
  busy = false; $('msg').textContent = bad ? (bad === 1 ? 'Eén bestand kon' : bad + ' bestanden konden') + ' niet worden geopend. Probeer een ander filmpje, of gebruik losse foto\'s.' : '';
  if (first) { $('hint').textContent = 'Sleep aan de witte bolletjes, of trek een nieuw kader.'; $('prog').textContent = READY; await select(first); $('stage').scrollIntoView({ block: 'center' }); }
};
$('rot').onclick = () => { if (busy) return; cur.rot = (cur.rot + 1) % 4; const [x, y, w, h] = cur.box; cur.box = [1 - y - h, x, h, w]; cur.lines = cur.lines.map(l => l.map(([a, b]) => [1 - b, a])); select(cur); };
$('all').onclick = () => { if (busy) return; cur.box = [0, 0, 1, 1]; place(); draw(); run(); };
$('del').onclick = () => { if (busy) return; const i = items.indexOf(cur); if (i < 0) return; URL.revokeObjectURL(cur.url); items.splice(i, 1); if (items.length) select(items[Math.min(i, items.length - 1)]); else { $('hint').textContent = 'Dit is een voorbeeld. Kies hierboven je eigen foto\'s.'; demo(); } };
$('comb').onclick = combine;
let drag = null; const pos = e => { const r = $('view').getBoundingClientRect(); return [cl((e.clientX - r.left) / r.width, 0, 1), cl((e.clientY - r.top) / r.height, 0, 1), r]; };
$('stage').onpointerdown = e => {
  if (!src || drag || busy) return; e.preventDefault(); $('stage').setPointerCapture(e.pointerId); const [x, y, r] = pos(e), [a, b, w, h] = cur.box, old = [...cur.box];
  const c = [[a, b, a + w, b + h], [a + w, b, a, b + h], [a, b + h, a + w, b], [a + w, b + h, a, b]].map(q => ({ q, d: Math.hypot((q[0] - x) * r.width, (q[1] - y) * r.height) })).sort((m, n) => m.d - n.d)[0];
  drag = c.d < 30 ? { fx: c.q[2], fy: c.q[3], old } : x > a && x < a + w && y > b && y < b + h && w * h < .6 ? { mx: x - a, my: y - b, old } : { fx: x, fy: y, old };
};
$('stage').onpointermove = e => { if (!drag) return; const [x, y] = pos(e), b = cur.box; cur.box = 'mx' in drag ? [cl(x - drag.mx, 0, 1 - b[2]), cl(y - drag.my, 0, 1 - b[3]), b[2], b[3]] : [Math.min(x, drag.fx), Math.min(y, drag.fy), Math.abs(x - drag.fx), Math.abs(y - drag.fy)]; place(); };
$('stage').onpointerup = $('stage').onpointercancel = () => { if (!drag) return; const o = drag.old; if (cur.box[2] < .03 || cur.box[3] < .02) cur.box = o; drag = null; place(); if (cur.box.some((v, i) => v !== o[i])) { draw(); run(); } };
$('box').onkeydown = e => { const m = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key]; if (!m || busy) return; e.preventDefault(); const b = cur.box; if (e.shiftKey) { b[2] = cl(b[2] + m[0], .05, 1 - b[0]); b[3] = cl(b[3] + m[1], .05, 1 - b[1]); } else { b[0] = cl(b[0] + m[0], 0, 1 - b[2]); b[1] = cl(b[1] + m[1], 0, 1 - b[3]); } place(); draw(); run(); };

// ---- overtrekken (lijnen staan in fotocoördinaten, dus ze blijven kloppen als het kader verandert)
function lines(c, col, set = cur.lines) {
  const g = c.getContext('2d'), b = cur.box, P = p => [(p[0] - b[0]) / b[2] * c.width, (p[1] - b[1]) / b[3] * c.height]; g.strokeStyle = col; g.lineWidth = c.width / 110; g.lineCap = g.lineJoin = 'round';
  for (const l of set) { const q = l.map(P); g.beginPath(); g.moveTo(...q[0]); if (q.length < 3) g.lineTo(...q[q.length - 1]); for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); if (q.length > 2) g.lineTo(...q[q.length - 1]); g.stroke(); }
}
function draw() { const c = $('pen'); c.width = size[0]; c.height = size[1]; if (cur) lines(c, '#d3231c'); if (line && mode === 'mark') lines(c, '#e0a100', [line]); drawCmp(); $('undo').disabled = $('wipe').disabled = $('savepen').disabled = !cur?.lines.length; }
const ppos = e => { const r = $('pen').getBoundingClientRect(), b = cur.box; return [b[0] + cl((e.clientX - r.left) / r.width, 0, 1) * b[2], b[1] + cl((e.clientY - r.top) / r.height, 0, 1) * b[3]]; };
let line = null, grab = null; const ptr = new Map();
const setMode = m => { mode = mode === m ? '' : m; $('pen').classList.toggle('on', !!mode); for (const [i, k] of [['trace', 'trace'], ['mark', 'mark'], ['cmove', 'cmp']]) $(i).setAttribute('aria-pressed', mode === k); $('pentools').hidden = mode !== 'trace'; if (mode !== 'trace') { $('mainwrap').classList.remove('only'); $('hide').setAttribute('aria-pressed', false); } if (mode) $('mainwrap').scrollIntoView({ block: 'center' }); draw(); };
$('trace').onclick = () => setMode('trace'); $('mark').onclick = () => setMode('mark'); $('cmove').onclick = () => setMode('cmp');
const xy = e => { const r = $('pen').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width]; };
$('pen').onpointerdown = e => {
  if (!mode) return; e.preventDefault(); $('pen').setPointerCapture(e.pointerId);
  if (mode === 'cmp') { ptr.set(e.pointerId, xy(e)); hold(); return; }
  if (line) return; line = [ppos(e)]; if (mode === 'trace') cur.lines.push(line); draw();
};
$('pen').onpointermove = e => {
  if (mode === 'cmp') { if (ptr.has(e.pointerId)) { ptr.set(e.pointerId, xy(e)); shift(); } return; }
  if (!line) return; for (const q of e.getCoalescedEvents?.() || [e]) line.push(ppos(q)); draw();
};
$('pen').onpointerup = $('pen').onpointercancel = async e => {
  if (ptr.delete(e.pointerId)) { hold(); return; } const l = line; line = null; if (!l || mode !== 'mark') return;
  const b = cur.box, pts = []; for (let i = 0; i < l.length; i++) { const [x, y] = l[i], [u, v] = l[Math.max(0, i - 1)]; for (let k = 0; k < 6; k++) pts.push([(u + (x - u) * k / 5 - b[0]) / b[2], (v + (y - v) * k / 5 - b[1]) / b[3]]); }
  setMode('mark'); $('stat').textContent = 'Zoeken naar dezelfde verf…'; const t = turn;
  try { const r = await ask('learn', { pts, pol: $('pol').value }); if (t !== turn) return; if (r) { await list(r); $('stat').textContent = 'Gezocht naar de verf die je hebt aangewezen.'; } else $('stat').textContent = 'Dat stukje was te klein. Veeg iets verder over de letter.'; } catch (x) { oops(x); }
};
$('undo').onclick = () => { cur.lines.pop(); draw(); };
$('wipe').onclick = () => { cur.lines = []; draw(); };
// ---- vergelijken: voorbeeld in rood over het resultaat
const drawCmp = () => { const c = $('cmp'); c.hidden = !ext; $('cmptools').hidden = !ext; if (!ext) return; c.width = size[0]; c.height = size[1]; const g = c.getContext('2d'), W = c.width; g.globalAlpha = ext.o; g.translate(ext.x * W, ext.y * W); g.rotate(ext.r); g.scale(ext.s * W / ext.c.width, ext.s * W / ext.c.width); g.drawImage(ext.c, -ext.c.width / 2, -ext.c.height / 2); $('cs').value = ext.s * 100; $('cr').value = ext.r * 180 / Math.PI; $('co').value = ext.o * 100; };
const two = () => { const [a, b] = [...ptr.values()]; return b ? { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(b[0] - a[0], b[1] - a[1]) || .01, t: Math.atan2(b[1] - a[1], b[0] - a[0]) } : { x: a[0], y: a[1], d: 1, t: 0 }; };
const hold = () => { grab = ptr.size && ext ? { ...two(), e: { ...ext } } : null; };
const shift = () => { if (!grab) return; const p = two(), f = cl(p.d / grab.d, .1, 10), a = p.t - grab.t, X = grab.e.x - grab.x, Y = grab.e.y - grab.y; ext.s = cl(grab.e.s * f, .1, 3); ext.r = grab.e.r + a; ext.x = p.x + f * (X * Math.cos(a) - Y * Math.sin(a)); ext.y = p.y + f * (X * Math.sin(a) + Y * Math.cos(a)); drawCmp(); };
$('cmpfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const u = URL.createObjectURL(f);
  try {
    const c = toCanvas(await load(u), 0, 6e5), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), p = d.data, l = []; for (let i = 0; i < p.length; i += 4) l.push(.3 * p[i] + .6 * p[i + 1] + .1 * p[i + 2]);
    const o = [...l].sort((a, b) => a - b), lo = o[o.length * .02 | 0], mid = o[o.length >> 1]; for (let i = 0; i < l.length; i++) { p[i * 4] = 200; p[i * 4 + 1] = p[i * 4 + 2] = 20; p[i * 4 + 3] = cl((mid - l[i]) / (mid - lo || 1) * 1.5 - .4, 0, 1) * 255; } g.putImageData(d, 0, 0);
    ext = { c, x: .5, y: size[1] / size[0] / 2, s: .8, r: 0, o: .7 }; if (mode !== 'cmp') setMode('cmp'); else drawCmp();
  } catch { $('stat').textContent = 'Dit voorbeeld kan niet worden geopend.'; } URL.revokeObjectURL(u);
};
$('cs').oninput = () => { ext.s = $('cs').value / 100; drawCmp(); }; $('cr').oninput = () => { ext.r = $('cr').value * Math.PI / 180; drawCmp(); }; $('co').oninput = () => { ext.o = $('co').value / 100; drawCmp(); };
$('cdel').onclick = () => { ext = null; if (mode === 'cmp') setMode('cmp'); else drawCmp(); };
// ---- lamp
let lampBusy = false, lampNext = false;
async function lampDraw() { if (lampBusy) { lampNext = true; return; } lampBusy = true; try { await main(); } catch (e) { oops(e); } lampBusy = false; if (lampNext) { lampNext = false; lampDraw(); } }
$('lamp').oninput = () => { spin(false); lampDraw(); };
function spin(on) { if (lampOn === on) return; lampOn = on; $('spin').setAttribute('aria-pressed', on); if (on) step(); }
async function step() { while (lampOn) { $('lamp').value = (+$('lamp').value + 6) % 360; await lampDraw(); await new Promise(r => setTimeout(r, 70)); } }
$('spin').onclick = () => spin(!lampOn);
$('hide').onclick = () => $('hide').setAttribute('aria-pressed', $('mainwrap').classList.toggle('only'));
// Op claude.ai zijn gewone downloads geblokkeerd: daar via 'downloads', en anders het beeld groot tonen om vast te houden.
const inClaude = !!window.claude?.use; let dl = null;
if (inClaude) window.claude.use('downloads').then(d => { dl = d; }).catch(() => {});
const enlarge = (u, tip) => { $('bigimg').src = u; $('tip').hidden = !tip; $('big').showModal(); };
const down = async (b, name) => {
  if (dl) { try { await dl.save({ filename: name, data: b }); return; } catch (e) { if (/declin|cancel|denied/i.test(`${e?.code} ${e?.message}`)) return; } }
  const u = URL.createObjectURL(b); setTimeout(() => URL.revokeObjectURL(u), 6e5);
  if (inClaude) return enlarge(u, true);
  const a = document.createElement('a'); a.href = u; a.download = name; a.click();
};
$('save').onclick = () => { if (blob) down(blob, 'handtekening.jpg'); };
$('savepen').onclick = () => { const c = mk(...size), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); lines(c, '#111'); c.toBlob(b => b && down(b, 'handtekening-overgetrokken.png')); };
if (!inClaude && navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] })) $('share').hidden = false;
$('share').onclick = () => blob && navigator.share({ files: [new File([blob], 'handtekening.jpg', { type: 'image/jpeg' })], title: 'Handtekening' }).catch(() => {});
$('zoom').onclick = () => { if (url) enlarge(url, false); };
$('close').onclick = () => $('big').close();
const hot = window.claude?.hot, snap = () => hot?.snapshot?.(() => ({ str: $('str').value, pol: $('pol').value }));
$('str').addEventListener('input', snap); $('pol').addEventListener('change', snap);
let st = 0; $('str').oninput = () => { clearTimeout(st); st = setTimeout(() => main().catch(oops), 60); };
$('pol').onchange = async () => { const t = turn; $('stat').textContent = 'Even rekenen…'; try { const r = await ask('pol', { pol: $('pol').value }); if (t === turn) await list(r); } catch (e) { oops(e); } };
const start = d => { if (d?.str) { $('str').value = d.str; $('pol').value = d.pol; } demo(); };
hot?.ready ? hot.ready(start) : start();
}
