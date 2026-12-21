import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODES, Q, mk, tonicOf, cname, lab, mod12, LET } from '../js/theory.js';
import { P } from '../js/data.js';

const allTonics = [...Array(12).keys()];

test('chaque accord de chaque progression s\'écrit avec une lettre différente par note et une altération lisible', () => {
  for (const p of P) for (const t of allTonics) {
    const ton = tonicOf(t, p.mode);
    for (const s of p.st) {
      const c = mk(p.mode, ton, s);
      const letters = [...c.sp.values()].map(x => x.l);
      assert.equal(new Set(letters).size, letters.length, `${p.id} ${t} ${c.rom}: lettres répétées`);
      for (const x of c.sp.values()) assert.ok(Math.abs(x.a) <= 2, `${p.id} ${t}: altération ${x.a}`);
      assert.ok(!/undefined|NaN/.test(cname(c, p.mode)), `${p.id}: nom invalide`);
    }
  }
});

test('repères connus', () => {
  const C = tonicOf(0, 'major');
  const e7 = mk('major', C, [3, 'dom7']);
  assert.equal(cname(e7, 'major'), 'E7');
  assert.deepEqual(e7.tones.map(pc => e7.sp.get(pc)).map(x => LET[x.l] + (x.a === 1 ? '♯' : '')), ['E', 'G♯', 'B', 'D']);
  assert.equal(e7.f, 'X');
  const Fs = tonicOf(6, 'major');
  const a7 = mk('major', Fs, [3, 'dom7']);
  assert.equal(cname(a7, 'major'), 'A♯7');
  assert.ok([...a7.sp.values()].some(x => x.a === 2), 'C double dièse attendu');
  const Am = tonicOf(9, 'minor');
  assert.equal(mk('minor', Am, [3, 'maj7']).rom, '♭IIImaj7');
  assert.equal(mk('minor', Am, [5, 'dom7']).f, 'D', 'V7 diatonique grâce à la sensible');
  const F = tonicOf(5, 'blues');
  assert.equal(mk('blues', F, [4, 'dim7', 1]).rom, '♯iv°7');
  assert.equal(cname(mk('blues', F, [4, 'dim7', 1]), 'blues'), 'B°7');
  assert.equal(mk('major', C, [2, 'dom7', -1]).rom, '♭II7');
});

test('octaves des notes enharmoniques', () => {
  const Eb = tonicOf(3, 'major');
  const abm = mk('major', Eb, [4, 'min']);
  assert.equal(lab(71, abm, 'major'), 'C♭5');
});

test('les accords par défaut de chaque mode sont dans le mode', () => {
  for (const [k, M] of Object.entries(MODES)) for (const t of allTonics)
    for (let d = 1; d <= 7; d++) assert.notEqual(mk(k, tonicOf(t, k), [d, M.def[d - 1]]).f, 'X', `${k} ${t} degré ${d}`);
});

test('voicing serré à 4 sons maximum pour les extensions', () => {
  for (const q of Object.keys(Q)) {
    const c = mk('major', tonicOf(0, 'major'), [1, q]);
    assert.ok(c.close.length <= 4, q);
    assert.ok(c.close.every(pc => c.tones.includes(pc)), q);
  }
});
