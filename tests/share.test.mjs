import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fromHash, toHash } from '../js/share.js';
import { chroma, match, SIZE } from '../js/listen.js';
import { build } from '../tools/build.mjs';
import { P } from '../js/data.js';

test('lien de partage : aller-retour fidèle', () => {
  for (const p of P) {
    const q = fromHash(toHash(p)); assert.equal(q.nm, p.nm);
    assert.deepEqual(q.st.map(s => [s[0], s[1], s[2], s[4]]), p.st.map(s => [s[0], s[1], s[2] || 0, s[4] || 1]));
  }
  const s = { nm: 'Été 𝄞 « test »', mode: 'minor', ton: 9, beats: 3, song: 1, st: [[1, 'min', 0, '', 2 / 3], [3, 'maj', 0, '', 1, [5, 0]], [7, 'maj', -1, '', 4]], sec: [{ nm: 'A', i: 0 }, { nm: 'B', i: 2 }] }, q = fromHash(toHash(s));
  assert.equal(q.nm, s.nm); assert.equal(q.ton, 9); assert.equal(q.beats, 3); assert.deepEqual(q.sec, s.sec); assert.deepEqual(q.st[1][5], [5, 0]); assert.ok(Math.abs(q.st[0][4] - 2 / 3) < 1e-3);
});

test('lien de partage : contenu hostile ou abîmé refusé', () => {
  const enc = x => '#p=' + Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), one = (mode, st) => enc([1, 'a', mode, 0, 4, st, []]);
  const bad = ['', '#', '#p=', '#p=%%%', '#p=abc', enc('{'), enc([2, 'a', 'major', 0, 4, '1.maj.0', []]), one('__proto__', '1.maj.0'), one('major', '1.constructor.0'), one('major', '1.maj.0*-3'), one('major', '1.maj.0*NaN'), one('major', Array(300).fill('1.maj.0').join(' ')), '#p=' + 'A'.repeat(40000)];
  for (const h of bad) assert.equal(fromHash(h), null, h.slice(0, 60));
  assert.equal(fromHash(enc([1, 'x'.repeat(500), 'major', 99, 77, '1.maj.0', 'zut'])).nm.length, 60);
});

// Son de synthèse simple : huit harmoniques par note.
function spectrum(notes, rate = 48000) {
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
  for (const m of notes) for (let h = 1; h <= 8; h++) { const f = 440 * 2 ** ((m - 69) / 12) * h; for (let i = 0; i < SIZE; i++) re[i] += 0.1 * 0.6 ** h * Math.sin(2 * Math.PI * f * i / rate + m * h); }
  for (let i = 0; i < SIZE; i++) re[i] *= 0.42 - 0.5 * Math.cos(2 * Math.PI * i / SIZE) + 0.08 * Math.cos(4 * Math.PI * i / SIZE);
  for (let i = 1, j = 0; i < SIZE; i++) { let k = SIZE >> 1; for (; j & k; k >>= 1) j ^= k; j ^= k; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
  for (let len = 2; len <= SIZE; len <<= 1) {
    const a = -2 * Math.PI / len, H = len / 2;
    for (let k = 0; k < H; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let u = k; u < SIZE; u += len) { const v = u + H, x = re[v] * c - im[v] * s, y = re[v] * s + im[v] * c; re[v] = re[u] - x; im[v] = im[u] - y; re[u] += x; im[u] += y; } }
  }
  return Float32Array.from({ length: SIZE / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / SIZE + 1e-9));
}
test('écoute : un accord juste est reconnu, une note changée ne passe pas', () => {
  const hear = (ns, need) => match(chroma(spectrum(ns), 48000 / SIZE), need);
  assert.ok(hear([48, 60, 64, 67], [0, 4, 7]).ok); assert.ok(hear([43, 59, 62, 65, 67], [7, 11, 2, 5]).ok);
  assert.ok(!hear([48, 60, 63, 67], [0, 4, 7]).ok, 'do mineur au lieu de do majeur'); assert.ok(!hear([41, 60, 65, 69], [0, 4, 7]).ok, 'fa au lieu de do');
  assert.ok(!chroma(new Float32Array(SIZE / 2).fill(-180), 48000 / SIZE).some(Number.isNaN), 'silence');
});

test('publication : fichiers utiles seulement, empreintes justes, version stable', async () => {
  const d = await mkdtemp(join(tmpdir(), 'cadran-'));
  try {
    const a = await build(join(d, 'a')), b = await build(join(d, 'b')); assert.equal(a.v, b.v); assert.equal((await build(join(d, 'a'))).v, a.v, 'relancer au même endroit');
    const sw = await readFile(join(d, 'a/sw.js'), 'utf8'), B = JSON.parse(/const BUILD = (\{.*\});/.exec(sw)[1]), src = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
    for (const [f, sum] of Object.entries(B.files)) assert.equal(createHash('sha256').update(await readFile(join(d, 'a', f === './' ? 'index.html' : f))).digest('hex'), sum, f);
    for (const m of src.matchAll(/'((?:ui\/)?[a-z-]+)'(?=[,\]])/g)) if (!/^(install|activate|fetch|message)$/.test(m[1])) assert.ok(B.files[`js/${m[1]}.js`], m[1]);
    const got = await readdir(join(d, 'a')); for (const f of ['tests', 'tools', 'package.json', '.github', 'node_modules']) assert.ok(!got.includes(f), f);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test('publication : un dossier étranger est refusé et reste intact', async () => {
  const d = await mkdtemp(join(tmpdir(), 'cadran-'));
  try {
    const x = join(d, 'photos'); await mkdir(x); await writeFile(join(x, 'index.html'), 'à moi');
    await assert.rejects(build(x), /n'est pas vide/); assert.equal(await readFile(join(x, 'index.html'), 'utf8'), 'à moi'); assert.deepEqual(await readdir(x), ['index.html']);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test('même cache de sons dans la page et dans sw.js ; aucun script extérieur ni en ligne', async () => {
  const get = f => readFile(new URL('../' + f, import.meta.url), 'utf8'), nm = s => /cadran-sons-\d+/.exec(s)[0], html = await get('index.html');
  assert.equal(nm(await get('sw.js')), nm(await get('js/ui/offline.js')));
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; script-src 'self';/); assert.ok(!/<script(?![^>]*src="js\/)/.test(html)); assert.ok(!/\son\w+=/.test(html), 'aucun gestionnaire en ligne');
});
