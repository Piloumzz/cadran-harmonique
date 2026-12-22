import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGrid, detectKey, toSteps, chord, quality } from '../js/grid.js';
import { mk, tonicOf, cname, mod12 } from '../js/theory.js';
import { voiceChord, passing, rhHits } from '../js/voicing.js';
import { validSteps, normSteps } from '../js/save.js';
import { P } from '../js/data.js';
import { series, INFO } from '../js/progress.js';

const read = (txt, o = {}) => { const g = parseGrid(txt, o), k = detectKey(g.bars), s = toSteps(g, k.tonic, k.mode, o.beats); return { ...g, k, ...s, names: s.st.map(x => cname(mk(k.mode, tonicOf(k.tonic, k.mode), x), k.mode)) }; };

test('écritures courantes des qualités', () => {
  const T = { maj: ['', 'M', 'maj'], min: ['m', '-', 'min', 'mi'], maj7: ['maj7', 'M7', 'Δ', '△7', 'ma7', 'j7'], m7: ['m7', '-7', 'min7'], m7b5: ['ø', 'm7b5', '-7♭5', 'm7(b5)'], mmaj7: ['mMaj7', 'm(maj7)', '-Δ7', 'mM7'], dim7: ['°7', 'dim7', 'o7'], dom7sus4: ['7sus4', '7sus'], dom7s5: ['7#5', '+7'], add9: ['add9'], sus2: ['sus2'] };
  for (const [q, a] of Object.entries(T)) for (const x of a) assert.deepEqual(quality(x), { q, near: false }, x);
  assert.deepEqual(quality('7alt'), { q: 'dom7s9', near: true }); assert.equal(quality('xyz'), null);
  assert.equal(chord('Bb7/D', false).bass.pc, 2); assert.equal(chord('Solm7', true).pc, 7); assert.equal(chord('H7', false), null);
});

test('grille : durées, répétitions, parties, tonalité', () => {
  const a = read('[Couplet]\nC | G/B | Am / / G | F x2\n[Refrain]\nDm7 G7 | Cmaj7 | %');
  assert.deepEqual(a.k, { tonic: 0, mode: 'major' }); assert.deepEqual(a.errors, []); assert.equal(a.bars.length, 11);
  assert.deepEqual(a.names, ['C', 'G/B', 'Am', 'G', 'F', 'C', 'G/B', 'Am', 'G', 'F', 'Dm7', 'G7', 'Cmaj7']);
  assert.deepEqual(a.st.map(s => s[4]), [1, 1, 0.75, 0.25, 1, 1, 1, 0.75, 0.25, 1, 0.5, 0.5, 2]); assert.deepEqual(a.sec, [{ nm: 'Couplet', i: 0 }, { nm: 'Refrain', i: 10 }]);
  assert.ok(validSteps(normSteps(a.st)));
  assert.deepEqual(read('Cm7 F7 | Bbmaj7 Ebmaj7 | Am7b5 D7 | Gm').k, { tonic: 7, mode: 'minor' });
  assert.deepEqual(read('A7 | D7 | A7 | % | D7 | % | A7 | % | E7 | D7 | A7 | E7').k, { tonic: 9, mode: 'blues' });
  assert.deepEqual(read('Do | Sol/Si | Lam | Fa').names, ['C', 'G/B', 'Am', 'F']); assert.equal(parseGrid('|: G | D :|').bars.length, 4);
  assert.deepEqual(read('C | Am F', { beats: 3 }).bars[1].ch.map(c => c.beats), [2, 1]);
  assert.equal(parseGrid('C | Zut | F Q7').errors.length, 2); assert.equal(parseGrid('C D E F G').errors.length, 0); assert.equal(parseGrid('C D E F G | C').errors.length, 1); assert.equal(parseGrid('').bars.length, 0);
});

test('grille : aller-retour de toutes les progressions dans les 12 tonalités', () => {
  for (const p of P) for (let t = 0; t < 12; t++) {
    const ton = tonicOf(t, p.mode), C = p.st.map(s => mk(p.mode, ton, s)), txt = C.map(c => cname(c, p.mode).replace(/𝄫|𝄪/g, 'zz')).join(' | '); if (txt.includes('zz')) continue;
    const g = parseGrid(txt); assert.deepEqual(g.errors, [], txt); const back = g.bars.map(b => b.ch[0]); assert.deepEqual(back.map(c => [c.pc, c.q]), C.map(c => [c.root, c.q]), txt);
    const again = toSteps(g, t, p.mode).st.map(s => mk(p.mode, ton, s).root), uniq = C.map(c => c.root + c.q).filter((x, i, a) => x !== a[i - 1]); assert.ok(again.length <= C.length && again.length >= uniq.length);
  }
});

test('basse imposée : à la main gauche, et la fondamentale passe à droite', () => {
  for (const voicing of ['close', 'shell', 'rootless', 'open', 'mel']) for (const lh of ['oct', 'fifth', 'alt', 'arp', 'stride']) for (const [q, bs] of [['maj', [3, 0]], ['maj7', [5, 0]], ['maj', [2, 0]], ['dom9', [3, 0]], ['min', [7, -1]]]) for (let t = 0; t < 12; t++) {
    const c = mk('major', tonicOf(t, 'major'), [1, q, 0, '', 1, bs]), v = voiceChord(c, null, { voicing, lh, inv: 'auto', span: 12 }), all = [...v.lh, ...v.rh];
    assert.equal(mod12(v.lh[0]), c.bp, `${voicing} ${lh} ${q}`); assert.ok(all.some(m => mod12(m) === c.root), `${voicing} ${lh} ${q} : fondamentale`); assert.ok(all.every(m => c.tones.includes(mod12(m)) || mod12(m) === c.bp), `${voicing} ${lh} ${q} ${all}`);
  }
});

test('mélodie et accords : mains séparées, notes de la gamme, écarts jouables', () => {
  for (const p of P) for (let t = 0; t < 12; t++) {
    let prev = null; const L = passing(p.st.map(s => (prev = voiceChord(mk(p.mode, tonicOf(t, p.mode), s), prev, { voicing: 'mel', lh: 'oct', inv: 'auto' })))), id = `${p.id} ${t}`;
    for (const v of L) {
      assert.ok(v.rh[0] > v.lh.at(-1) + 1 && v.rh[0] <= 84, id); assert.ok(v.lh.at(-1) - v.lh[0] <= 12, id); assert.ok(v.tones.includes(mod12(v.rh[0])) && mod12(v.rh[0]) !== v.root, id);
      if (v.m2 !== null) { assert.ok(v.m2 > v.lh.at(-1) && v.m2 !== v.rh[0] && (v.sc.has(mod12(v.m2)) || v.tones.includes(mod12(v.m2))), `${id} ${v.rom} ${v.m2}`); assert.equal(rhHits(v, 8, {}).length, 2); }
    }
  }
});

test('courbes : regroupement par jour, semaine et mois', () => {
  const d = (n, ok) => ({ n, ok, c: { t: { n, ok, b: n * 10 } } }), days = { '2025-11-03': d(4, 4), '2026-06-01': d(2, 1), '2026-06-14': d(6, 3), '2026-06-15': { n: 9, ok: 9 } }, now = new Date(2026, 5, 15);
  const a = series(days, 't', '30', now); assert.equal(a.length, 30); assert.equal(a.reduce((x, y) => x + y.n, 0), 8); assert.equal(a[28].rate, 0.5); assert.equal(a[29].rate, null, 'ancienne journée sans détail');
  assert.equal(series(days, 't', '365', now).reduce((x, y) => x + y.n, 0), 12); const all = series(days, 't', 'all', now); assert.equal(all.length, 8); assert.equal(all[7].n, 8); assert.equal(all[7].m, 60);
  assert.equal(Math.round(INFO.r.m.f({ n: 10, ok: 5, j: 10, o: 200, q: 5000 })), 10);
});
