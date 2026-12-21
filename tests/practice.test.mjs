import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mk, tonicOf, MODES, mod12 } from '../js/theory.js';
import { voiceChord } from '../js/voicing.js';
import { P, LV } from '../js/data.js';
import { judge, legato, expected, matchHit, grade } from '../js/judge.js';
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
  assert.equal(CO.rate(s), 1); assert.equal(CO.avgMs(CO.addStat(s, true, 600000, 1)), 1000);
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
});

test('données importées : ni prototype, ni valeurs aberrantes', () => {
  assert.ok(!CO.isQual('constructor') && !CO.isMode('__proto__') && !CO.isMode('toString') && CO.isQual('maj7'));
  const s = CO.cleanStats(JSON.parse('{"p|constructor|x|0":{"n":1,"ok":1},"p|major|pop|0":{"n":2,"ok":5},"p|major|pop|1":{"n":2,"ok":1,"h":[1,"<b>"]},"__proto__":{"n":1,"ok":1}}'));
  assert.deepEqual(Object.keys(s), ['p|major|pop|1']); assert.deepEqual(s['p|major|pop|1'].h, [1, 1]);
  assert.deepEqual(Object.keys(CO.cleanDays({ '2026-01-02': { n: 2, ok: 1 }, x: { n: 1, ok: 1 }, '2026-01-03': { n: 1, ok: 3 } })), ['2026-01-02']);
});
