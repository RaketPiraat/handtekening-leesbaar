'use strict';
{
const $ = i => document.getElementById(i), cl = (v, a, b) => Math.max(a, Math.min(b, v));
let items = [], cur = null, src = null, vers = [], sel = 0, job = 0, merged = 0, blob = null, url = null, busy = false, size = [1, 1];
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
  const v = vers[sel]; if (!v) return; const id = ++job, r = await ask('render', { kind: v.kind, i: v.i, strength: +$('str').value }); if (id !== job) return;
  const c = paint(mk(1, 1), r); size = [r.w, r.h];
  c.toBlob(b => { if (id !== job || !b) return; if (url) URL.revokeObjectURL(url); blob = b; url = URL.createObjectURL(b); $('main').src = url; $('main').alt = 'Bewerkte handtekening: ' + v.name; }, 'image/jpeg', .94);
  [...$('vers').children].forEach((b, i) => b.setAttribute('aria-pressed', i === sel)); draw();
}
function list(r) {
  vers = r; sel = 0; $('vers').replaceChildren(...r.map((v, i) => { const b = document.createElement('button'), t = document.createElement('span'); t.textContent = (v.kind === 'ver' && !v.i && !merged ? 'Beste keuze: ' : '') + v.name + (v.streak ? ', penseelstreken gedempt' : ''); b.append(paint(mk(1, 1), v), t); b.onclick = () => { sel = i; main().catch(oops); $('rt').scrollIntoView({ block: 'start' }); }; return b; }));
  $('stat').textContent = merged ? `Samengevoegd uit ${merged} foto's.` : ''; return main();
}
const oops = e => { console.error(e); $('stat').textContent = 'Het rekenen is niet gelukt. Probeer een kleiner kader of een andere foto.'; };
let timer = 0, turn = 0;
function run() { // korte pauze, zodat slepen soepel blijft
  clearTimeout(timer); const t = ++turn; job++; merged = 0; $('stat').textContent = 'Even rekenen…';
  timer = setTimeout(async () => { try { const { px, w, h } = crop(src, cur.box), r = await ask('set', { px, w, h, pol: $('pol').value }, [px.buffer]); if (t === turn) await list(r); } catch (e) { if (t === turn) oops(e); } }, 150);
}
async function combine() {
  if (busy) return; busy = true; clearTimeout(timer); const t = ++turn, b = $('comb'); job++; b.disabled = true; const say = s => { $('stat').textContent = b.textContent = s; };
  const order = [cur, ...items.filter(i => i !== cur)], base = cur, box = [...cur.box], bad = [];
  try {
    say('Voorbereiden…'); await ask('begin');
    for (let i = 0; i < order.length; i++) {
      say(`Foto ${i + 1} van ${order.length} op elkaar leggen…`); const c = toCanvas(await load(order[i].url), order[i].rot, 8e6), px = pixels(c), d = { px, w: c.width, h: c.height }, tr = [px.buffer];
      if (!i) { d.crop = crop(c, box); tr.push(d.crop.px.buffer); }
      c.width = 1; if (!await ask('add', d, tr)) bad.push(items.indexOf(order[i]) + 1); if (t !== turn) return;
    }
    const n = order.length - bad.length;
    if (n < 2) { $('msg').textContent = 'De foto\'s konden niet op elkaar worden gelegd. Maak ze vanaf dezelfde plek en verplaats alleen de lamp.'; run(); return; }
    say('Samenvoegen…'); const r = await ask('merge', { pol: $('pol').value }); if (t !== turn || cur !== base) return; merged = n; await list(r);
    if (bad.length) $('stat').textContent += ` Foto ${bad.join(' en ')} paste niet en is overgeslagen.`;
    $('rt').scrollIntoView({ block: 'start' });
  } catch (e) { if (t === turn) oops(e); } finally { busy = false; b.disabled = false; b.textContent = 'Foto\'s samenvoegen'; }
}

// ---- foto en kader
function place() { const [x, y, w, h] = cur.box; Object.assign($('box').style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); }
async function select(it) {
  cur = it; let im; try { im = it.url ? await load(it.url) : sample(); } catch { $('msg').textContent = 'Deze foto kan niet worden geopend.'; return; } if (cur !== it) return;
  src = toCanvas(im, it.rot, 12e6); const v = $('view'), z = Math.min(1, 1400 / Math.max(src.width, src.height)); v.width = src.width * z; v.height = src.height * z; v.getContext('2d').drawImage(src, 0, 0, v.width, v.height); bar(); place(); draw(); run();
}
function bar() {
  $('thumbs').replaceChildren(...items.map((it, i) => { const b = document.createElement('button'), m = new Image; m.src = it.url; m.alt = 'Foto ' + (i + 1); b.append(m); b.setAttribute('aria-pressed', it === cur); b.onclick = () => select(it); return b; }));
  $('thumbs').hidden = $('multi').hidden = items.length < 2; $('del').hidden = !items.length;
}
const demo = () => select({ rot: 0, box: [.13, .4, .76, .34], lines: [] });
$('files').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; $('msg').textContent = 'Foto\'s worden geopend…'; let bad = 0, first = null;
  for (const f of fs) { const u = URL.createObjectURL(f); try { await load(u); const it = { url: u, rot: 0, box: [.1, .1, .8, .8], lines: [] }; items.push(it); first ??= it; } catch { bad++; URL.revokeObjectURL(u); } }
  $('msg').textContent = bad ? `${bad === 1 ? 'Eén foto kon' : bad + ' foto\'s konden'} niet worden geopend. Probeer JPG of PNG.` : '';
  if (first) { $('hint').textContent = 'Sleep aan de witte bolletjes, of trek een nieuw kader. Houd het kader krap.'; await select(first); $('stage').scrollIntoView({ block: 'center' }); }
};
$('rot').onclick = () => { cur.rot = (cur.rot + 1) % 4; const [x, y, w, h] = cur.box; cur.box = [1 - y - h, x, h, w]; cur.lines = cur.lines.map(l => l.map(([a, b]) => [1 - b, a])); select(cur); };
$('all').onclick = () => { cur.box = [0, 0, 1, 1]; place(); draw(); run(); };
$('del').onclick = () => { const i = items.indexOf(cur); if (i < 0) return; URL.revokeObjectURL(cur.url); items.splice(i, 1); if (items.length) select(items[Math.min(i, items.length - 1)]); else { $('hint').textContent = 'Dit is een voorbeeld. Kies hierboven je eigen foto\'s.'; demo(); } };
$('comb').onclick = combine;
let drag = null; const pos = e => { const r = $('view').getBoundingClientRect(); return [cl((e.clientX - r.left) / r.width, 0, 1), cl((e.clientY - r.top) / r.height, 0, 1), r]; };
$('stage').onpointerdown = e => {
  if (!src || drag) return; e.preventDefault(); $('stage').setPointerCapture(e.pointerId); const [x, y, r] = pos(e), [a, b, w, h] = cur.box, old = [...cur.box];
  const c = [[a, b, a + w, b + h], [a + w, b, a, b + h], [a, b + h, a + w, b], [a + w, b + h, a, b]].map(q => ({ q, d: Math.hypot((q[0] - x) * r.width, (q[1] - y) * r.height) })).sort((m, n) => m.d - n.d)[0];
  drag = c.d < 30 ? { fx: c.q[2], fy: c.q[3], old } : x > a && x < a + w && y > b && y < b + h && w * h < .6 ? { mx: x - a, my: y - b, old } : { fx: x, fy: y, old };
};
$('stage').onpointermove = e => { if (!drag) return; const [x, y] = pos(e), b = cur.box; cur.box = 'mx' in drag ? [cl(x - drag.mx, 0, 1 - b[2]), cl(y - drag.my, 0, 1 - b[3]), b[2], b[3]] : [Math.min(x, drag.fx), Math.min(y, drag.fy), Math.abs(x - drag.fx), Math.abs(y - drag.fy)]; place(); };
$('stage').onpointerup = $('stage').onpointercancel = () => { if (!drag) return; const o = drag.old; if (cur.box[2] < .03 || cur.box[3] < .02) cur.box = o; drag = null; place(); if (cur.box.some((v, i) => v !== o[i])) { draw(); run(); } };
$('box').onkeydown = e => { const m = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key]; if (!m) return; e.preventDefault(); const b = cur.box; if (e.shiftKey) { b[2] = cl(b[2] + m[0], .05, 1 - b[0]); b[3] = cl(b[3] + m[1], .05, 1 - b[1]); } else { b[0] = cl(b[0] + m[0], 0, 1 - b[2]); b[1] = cl(b[1] + m[1], 0, 1 - b[3]); } place(); draw(); run(); };

// ---- overtrekken (lijnen staan in fotocoördinaten, dus ze blijven kloppen als het kader verandert)
function lines(c, col) {
  const g = c.getContext('2d'), b = cur.box, P = p => [(p[0] - b[0]) / b[2] * c.width, (p[1] - b[1]) / b[3] * c.height]; g.strokeStyle = col; g.lineWidth = c.width / 110; g.lineCap = g.lineJoin = 'round';
  for (const l of cur.lines) { const q = l.map(P); g.beginPath(); g.moveTo(...q[0]); if (q.length < 3) g.lineTo(...q[q.length - 1]); for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); if (q.length > 2) g.lineTo(...q[q.length - 1]); g.stroke(); }
}
function draw() { const c = $('pen'); c.width = size[0]; c.height = size[1]; if (cur) lines(c, '#d3231c'); $('undo').disabled = $('wipe').disabled = $('savepen').disabled = !cur?.lines.length; }
const ppos = e => { const r = $('pen').getBoundingClientRect(), b = cur.box; return [b[0] + cl((e.clientX - r.left) / r.width, 0, 1) * b[2], b[1] + cl((e.clientY - r.top) / r.height, 0, 1) * b[3]]; };
let line = null;
$('pen').onpointerdown = e => { if (line) return; e.preventDefault(); $('pen').setPointerCapture(e.pointerId); line = [ppos(e)]; cur.lines.push(line); draw(); };
$('pen').onpointermove = e => { if (!line) return; for (const q of e.getCoalescedEvents?.() || [e]) line.push(ppos(q)); draw(); };
$('pen').onpointerup = $('pen').onpointercancel = () => { line = null; };
$('trace').onclick = () => { const on = $('pentools').hidden; $('pentools').hidden = !on; $('pen').classList.toggle('on', on); $('trace').setAttribute('aria-pressed', on); if (!on) { $('mainwrap').classList.remove('only'); $('hide').setAttribute('aria-pressed', false); } };
$('hide').onclick = () => $('hide').setAttribute('aria-pressed', $('mainwrap').classList.toggle('only'));
$('undo').onclick = () => { cur.lines.pop(); draw(); };
$('wipe').onclick = () => { cur.lines = []; draw(); };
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
$('zoom').onclick = () => { if (url) enlarge(url, false); };
$('close').onclick = () => $('big').close();
const hot = window.claude?.hot, snap = () => hot?.snapshot?.(() => ({ str: $('str').value, pol: $('pol').value }));
$('str').addEventListener('input', snap); $('pol').addEventListener('change', snap);
let st = 0; $('str').oninput = () => { clearTimeout(st); st = setTimeout(() => main().catch(oops), 60); };
$('pol').onchange = async () => { const t = turn; $('stat').textContent = 'Even rekenen…'; try { const r = await ask('pol', { pol: $('pol').value }); if (t === turn) await list(r); } catch (e) { oops(e); } };
const start = d => { if (d?.str) { $('str').value = d.str; $('pol').value = d.pol; } demo(); };
hot?.ready ? hot.ready(start) : start();
}
