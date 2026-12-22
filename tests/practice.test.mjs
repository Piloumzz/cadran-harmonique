import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mk, tonicOf, MODES, mod12 } from '../js/theory.js';
import { voiceChord } from '../js/voicing.js';
import { P, LV } from '../js/data.js';
import { judge, legato, expected, matchHit, grade, tolOf, spread, calibrate, clickAt, isSilent } from '../js/judge.js';
import { scaleFingers, buildRun, signature, staffPos } from '../js/technique.js';
import * as CO from '../js/coach.js';
import { staffSVG } from '../js/staff.js';

const C = tonicOf(0, 'major'), v = (s, o = {}, prev = null) => voiceChord(mk('major', C, s), prev, { voicing: 'close', lh: 'oct', inv: 'auto', ...o });
const S = a => new Set(a);

test('main droite : aucun accord plus large qu\'une octave en position serrée', () => {
  for (const p of P) for (const voicing of ['close', 'rootless', 'shell']) for (let t = 0; t < 12; t++) {
    let prev = null; for (const s of p.st) { prev = voiceChord(mk(p.mode, tonicOf(t, p.mode), s), prev, { voicing, lh: 'oct', inv: 'auto' }); assert.ok(prev.rh.at(-1) - prev.rh[0] <= 12, `${p.id} ${voicing} ${t}`); }
  }
});

test('legato : une note commune gardée est acceptée, une note de l\'accord d\'avant doit être relâchée', () => {
  const g = { rh: [59, 62, 67], lh: [43] };
  assert.ok(judge(g, S([43, 59, 62, 67]), { carry: S([67]) }).ok);
  const j = judge(g, S([43, 59, 62, 67, 60]), { carry: S([67, 60]) });
  assert.equal(j.ok, false); assert.deepEqual(j.extra, []); assert.deepEqual(j.stale, [60]);
  assert.deepEqual(judge(g, S([43, 59, 62, 67, 60])).extra, [0], 'la même note rejouée est une faute');
  assert.deepEqual(legato([48, 60, 64, 67], g, S([67]), { valid: 'notes', hands: 'both' }), { common: 1, kept: 1 });
});

test('mains séparées et renversement', () => {
  const c = { rh: [60, 64, 67], lh: [36, 48] };
  assert.ok(judge(c, S([60, 64, 67]), { hands: 'rh' }).ok);
  assert.ok(judge(c, S([36, 48]), { hands: 'lh' }).ok);
  assert.ok(judge(c, S([72, 76, 79]), { hands: 'rh', valid: 'inv' }).ok, 'octave libre');
  const j = judge(c, S([64, 67, 72]), { hands: 'rh', valid: 'inv' }); assert.ok(j.full && !j.shape && !j.ok);
  assert.ok(!judge(c, S([60, 64, 67]), { valid: 'inv' }).ok, 'il manque la basse');
  assert.ok(judge(c, S([48, 60, 64, 67]), { valid: 'inv' }).ok);
  assert.ok(!judge(c, S([72, 76, 79]), { hands: 'rh', valid: 'exact' }).ok);
});

test('stride : basse puis accord, sans tenir un écart impossible', () => {
  const c = { rh: [64, 67, 72], lh: [36, 52, 58] };
  assert.ok(judge(c, S([52, 58, 64, 67, 72]), { valid: 'exact', hits: S([36, 52, 58, 64, 67, 72]) }).ok);
  assert.ok(!judge(c, S([52, 58, 64, 67, 72]), { valid: 'exact', hits: S([52, 58, 64, 67, 72]) }).ok);
});

test('rythme : charleston et basse alternée jugés attaque par attaque', () => {
  const it = v([1, 'maj']), dur = (a, n) => n * 0.5;
  const E = expected(it, 8, { lh: 'alt', rhr: 'charl' }, { hands: 'both', valid: 'notes', scope: 'full', dur, t0: 10 });
  assert.deepEqual(E.filter(e => e.hand === 'rh').map(e => e.k), [0, 3]);
  assert.deepEqual(E.filter(e => e.hand === 'lh').map(e => e.k), [0, 2, 4, 6]);
  let h; for (const m of it.rh) h = matchHit(E, m, 11.55, 'notes');
  assert.equal(h.ev.k, 3); assert.equal(grade(h.off, 0.06), 'on');
  assert.ok(matchHit(E, 61, 11.5, 'notes').extra);
  assert.equal(expected(it, 8, { lh: 'alt', rhr: 'charl' }, { hands: 'lh', valid: 'notes', scope: 'first', dur, t0: 0 }).length, 1);
});

test('doigtés de gammes : repères des méthodes', () => {
  const f = (pc, mode, lh) => { const t = tonicOf(pc, mode); return scaleFingers(MODES[mode].iv.map(x => mod12(t.pc + x)), lh, 8).join(''); };
  const R = { 0: '12312345', 7: '12312345', 2: '12312345', 9: '12312345', 4: '12312345', 11: '12312345', 5: '12341234', 10: '21231234', 3: '31234123', 8: '34123123', 1: '23123412', 6: '23412312' };
  const L = { 0: '54321321', 7: '54321321', 2: '54321321', 9: '54321321', 4: '54321321', 11: '43214321', 5: '54321321', 10: '32143213', 3: '32143213', 8: '32143213', 1: '32143213', 6: '43213214' };
  for (const t of Object.keys(R)) { assert.equal(f(+t, 'major', false), R[t], `droite ${t}`); assert.equal(f(+t, 'major', true), L[t], `gauche ${t}`); }
  assert.equal(f(5, 'minor', false), '12341234'); assert.equal(f(11, 'minor', true), '43214321'); assert.equal(f(6, 'minor', false), '34123123');
});

test('gammes et arpèges : jamais de pouce sur une noire dans une gamme, notes et armure correctes', () => {
  const isB = m => [1, 3, 6, 8, 10].includes(mod12(m));
  for (const mode of Object.keys(MODES)) for (let t = 0; t < 12; t++) for (const exo of ['scale', 'harm', 'arp']) for (const oct of [1, 2]) {
    const ton = tonicOf(t, mode), r = buildRun({ exo, mode, ton, oct, hands: 'both' });
    assert.equal(r.steps.length, 2 * r.top + 1); assert.equal(mod12(r.steps[r.top].rh), t);
    for (const s of r.steps) { assert.ok(s.rf >= 1 && s.rf <= 5 && s.lf >= 1 && s.lf <= 5); assert.equal(s.rh - s.lh, 12); if (exo === 'scale') { assert.ok(!(s.rf === 1 && isB(s.rh)), `${mode} ${t} d`); assert.ok(!(s.lf === 1 && isB(s.lh)), `${mode} ${t} g`); } }
  }
  assert.deepEqual(signature('major', tonicOf(2, 'major')), { a: 1, ls: [3, 0] });
  assert.deepEqual(signature('minor', tonicOf(0, 'minor')), { a: -1, ls: [6, 2, 5] });
  assert.equal(staffPos(60, null, 'major').d, 28);
  const svg = staffSVG({ cols: [{ rh: [{ d: 28, a: 1 }], lh: [{ d: 14, a: 0 }] }], sig: null, label: 'x', col: { ink: 'a', line: 'b', rh: 'c', lh: 'd' } });
  assert.ok(!/NaN|undefined/.test(svg));
});

test('statistiques : fenêtre récente, pauses ignorées, poids', () => {
  let s; for (let i = 0; i < 10; i++) s = CO.addStat(s, false, 0, 1); for (let i = 0; i < 20; i++) s = CO.addStat(s, true, 1000, 1);
  assert.equal(CO.rate(s), 1); assert.equal(CO.typMs(CO.addStat(s, true, 600000, 1)), 1000);
  assert.ok(CO.weight(CO.addStat(null, false, 0, 1), 1) > CO.weight(s, 1));
  assert.ok(CO.weight(s, 1 + 14 * 864e5) > CO.weight(s, 1), 'une case ancienne revient');
  assert.equal(CO.rate({ n: 4, ok: 1, ms: 0 }), 0.25, 'anciennes données lisibles');
});

test('tempo progressif', () => {
  const clean = { on: 4, late: 0, early: 0, miss: 0, x: 0 }, bad = { on: 1, late: 1, early: 0, miss: 2, x: 0 };
  let l = { good: 0, bad: 0, bpm: 70 }; for (let i = 0; i < 3; i++) l = CO.ladder(l, l.bpm, clean);
  assert.equal(l.bpm, 74); l = CO.ladder(l, l.bpm, bad); assert.equal(l.bpm, 74); l = CO.ladder(l, l.bpm, bad); assert.equal(l.bpm, 70);
  assert.ok(!CO.isClean({ on: 10, late: 0, early: 0, miss: 0, x: 5 }));
});

test('oreille et séance guidée', () => {
  for (const m of Object.keys(MODES)) for (let i = 0; i < 50; i++) { const w = CO.earWalk(m, 4, 1); assert.ok(w.every((d, j) => d >= 1 && d <= 7 && d !== w[j - 1])); assert.notEqual(CO.earWalk(m, 1, 3)[0], 3); }
  const base = { days: {}, progs: P, levels: LV, mode: 'major', tonic: 0, now: 1 };
  const a = CO.planSession({ ...base, stats: {} }); assert.equal(a.reduce((s, b) => s + b.min, 0), 15); assert.notEqual(a[1].s.prog, a[2].s.prog);
  const b = CO.planSession({ ...base, stats: { 'p|major|pop|0': CO.addStat(null, true, 900, 1), 'p|major|251|3': CO.addStat(null, false, 0, 1) } });
  assert.equal(b[1].s.prog, '251'); assert.equal(b[1].s.tonic, 3); assert.ok(!['pop', '251'].includes(b[2].s.prog));
  for (const min of CO.LENGTHS) { const x = CO.planSession({ ...base, stats: {}, min, due: 4 }); assert.equal(x.reduce((t, y) => t + y.min, 0), min); assert.ok(x.some(y => y.drill)); assert.ok(x.every(y => y.s.help !== 'all'), 'les notes ne restent jamais affichées'); }
  assert.ok(CO.planSession({ ...base, stats: {} }).some(x => x.s.play === 'rhythm'));
  const song = { id: 'c1', song: 1, mode: 'minor', nm: 'M', st: [[1, 'min']], ton: 9, beats: 3, custom: 1, lv: 'Mes progressions' }, z = CO.planSession({ ...base, progs: [...P, song], stats: {} }).find(x => x.nm === 'Morceau');
  assert.equal(z.s.prog, 'c1'); assert.equal(z.s.tonic, 9); assert.equal(z.s.beats, 3);
});

test('données importées : ni prototype, ni valeurs aberrantes', () => {
  assert.ok(!CO.isQual('constructor') && !CO.isMode('__proto__') && !CO.isMode('toString') && CO.isQual('maj7'));
  const s = CO.cleanStats(JSON.parse('{"p|constructor|x|0":{"n":1,"ok":1},"p|major|pop|0":{"n":2,"ok":5},"p|major|pop|1":{"n":2,"ok":1,"h":[1,"<b>"]},"__proto__":{"n":1,"ok":1}}'));
  assert.deepEqual(Object.keys(s), ['p|major|pop|1']); assert.deepEqual(s['p|major|pop|1'].h, [1, 1]);
  assert.deepEqual(Object.keys(CO.cleanDays({ '2026-01-02': { n: 2, ok: 1 }, x: { n: 1, ok: 1 }, '2026-01-03': { n: 1, ok: 3 } })), ['2026-01-02']);
});

test('deux mains : la main droite seule ne suffit pas', () => {
  const c = v([1, 'maj']), j = judge(c, S([60, 64, 67]));
  assert.ok(j.full && !j.two && !j.ok); assert.ok(judge(c, S([48, 60, 64, 67])).ok); assert.ok(judge(c, S([36, 64, 67, 72])).ok, "n'importe quel renversement à droite");
  assert.ok(!judge(c, S([52, 60, 67])).ok, 'la basse est la fondamentale'); assert.ok(judge(c, S([60, 64, 67]), { hands: 'rh' }).ok);
  const m = v([1, 'maj7'], { voicing: 'mel' }); assert.equal(m.rh.length, 1); assert.ok(judge(m, S([...m.lh, ...m.rh])).ok); assert.ok(!judge(m, S(m.lh)).ok, 'mélodie manquante');
});

test('statistiques : temps habituel, ancienneté, compétences séparées', () => {
  let s; for (let i = 0; i < 1000; i++) s = CO.addStat(s, true, 6000, 1); for (let i = 0; i < 20; i++) s = CO.addStat(s, true, 1000, 2);
  assert.equal(CO.typMs(s), 1000); assert.equal(CO.typMs({ n: 2, ok: 2, ms: 4000, k: 2 }), 2000, 'anciennes données');
  const once = CO.addStat(null, true, 1500, 1); let many = null; for (let i = 0; i < 200; i++) many = CO.addStat(many, true, 1500, 1);
  assert.ok(CO.weight(once, 1 + 30 * 864e5) > CO.weight(many, 1 + 30 * 864e5) + 0.5, 'une case solide revient moins vite');
  let d = CO.addDay({}, 'j', true, 'p', { ms: 1000 }); d = CO.addDay(d, 'j', false, 'r', { off: -40 }); d = CO.addDay(d, 'j', true, 'r', { off: 20 });
  assert.equal(d.j.n, 3); assert.deepEqual(d.j.c.r, { n: 2, ok: 1, o: -20, q: 2000, j: 2 }); assert.equal(CO.sumDays(d.j, d.j).c.r.q, 4000);
  const day = { '2026-01-01': d.j }; assert.deepEqual(CO.cleanDays(JSON.parse(JSON.stringify(day))), day);
  const x = { ...CO.addStat(null, false, 0, 5, { g: 1, cf: 'IV' }), lv: 2 }; assert.deepEqual(CO.cleanStats({ 'e|major|ii7': x })['e|major|ii7'], x);
  assert.ok(!CO.cleanStats({ 'e|major|ii7': { n: 1, ok: 0, cf: { __proto__x: 1, '<b>': 2 } } })['e|major|ii7'].cf);
});

test('rythme : marge, décalage et régularité', () => {
  assert.equal(Math.round(tolOf(70) * 1000), 69); assert.ok(tolOf(70, 'hard') < tolOf(70) && tolOf(70) < tolOf(70, 'easy'));
  assert.deepEqual(spread([-30, -30, -30, -30]), { mean: -30, sd: 0 }); assert.equal(spread([1, 2]), null);
  const it = v([1, 'maj']), E = expected(it, 8, { lh: 'oct', rhr: 'hold' }, { hands: 'rh', valid: 'notes', scope: 'full', dur: (a, n) => n * 0.5, t0: 10 }); let h;
  it.rh.forEach((m, i) => { h = matchHit(E, m, 10 + 0.03 * i, 'notes'); }); assert.ok(Math.abs(h.off - 0.03) < 1e-9, 'moyenne des notes, pas la dernière');
});

test('calibrage', () => {
  const c = [...Array(20).keys()].map(i => 5 + i * 0.6), jit = i => (i % 3 - 1) * 0.01;
  const x = calibrate(c, c.map((t, i) => t + 0.085 + jit(i))); assert.ok(x.ok); assert.ok(Math.abs(x.lat - 85) <= 1);
  assert.ok(!calibrate(c, c.slice(0, 9)).ok, 'trop peu de frappes'); assert.ok(!calibrate(c, c.map((t, i) => t + (i % 2 ? 0.12 : -0.12))).ok, 'trop irrégulier');
});

test('métronome : 2 et 4, silences de 1, 2 puis 4 mesures', () => {
  const on = (bar, pat, n = bar) => [...Array(n).keys()].map(b => { const c = clickAt(b, bar, pat, false); return c ? (c.acc ? 'X' : 'x') : '.'; }).join('');
  assert.equal(on(4, 'all'), 'Xxxx'); assert.equal(on(4, 'back'), '.x.x'); assert.equal(on(4, 'one'), 'X...'); assert.equal(on(3, 'back'), '.xx');
  assert.equal([...Array(14).keys()].map(b => isSilent(b * 4, 4, true) ? '.' : 'X').join(''), 'XX.XX..XX....X'); assert.ok(!isSilent(8, 4, false));
});

test('oreille : degrés ajoutés un à un, confusions repérées', () => {
  const roms = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], ok = n => { let s; for (let i = 0; i < n; i++) s = CO.addStat(s, true, 0, 1); return s; };
  assert.deepEqual(CO.earPool({}, 'major', roms), [1, 5, 4]);
  const st = { 'e|major|I': ok(6), 'e|major|IV': ok(6), 'e|major|V': ok(6) }; assert.deepEqual(CO.earPool(st, 'major', roms), [1, 5, 4, 6]);
  assert.deepEqual(CO.earPool({ ...st, 'e|major|V': CO.addStat(CO.addStat(ok(6), false, 0, 1), false, 0, 1), 'e|major|vi': ok(1) }, 'major', roms), [1, 5, 4, 6], 'un degré acquis ne repart pas');
  const w = CO.earWeights({}, 'major', roms, [1, 4, 5], 1); assert.deepEqual(w.map(x => x > 0), [true, false, false, true, true, false, false]);
  for (let i = 0; i < 200; i++) assert.ok([1, 4, 5].includes(CO.earWalk('major', 1, 1, Math.random, w)[0]));
  let a; for (let i = 0; i < 2; i++) a = CO.addStat(a, false, 0, 1, { cf: 'ii' });
  assert.deepEqual(CO.confusions({ 'e|major|IV': a, 'e|major|ii': CO.addStat(null, false, 0, 1, { cf: 'IV' }) }, 'major', roms), [{ pair: [2, 4], n: 3 }]);
});
