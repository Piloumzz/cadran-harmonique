import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/srs.js';
import { addStat } from '../js/coach.js';
import { P } from '../js/data.js';

const DAY = 864e5, T = new Date(2026, 0, 5, 12).getTime(), near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

test('FSRS-6 : mêmes valeurs que ts-fsrs 5.4.2', () => {
  let c = null, t = T; const out = [];
  for (const [g, gap] of [[3, 2], [3, 5], [1, 1], [2, 10], [4, 0]]) { c = R.review(c, g, t); out.push([c.S, c.D]); t += gap * DAY; }
  const ref = [[2.3065,2.11810397],[10.96433194,2.11121424],[1.42875311,7.39223814],[2.63585225,8.25407453],[16.4797324,7.65589596]]; out.forEach(([S, D], i) => { near(S, ref[i][0]); near(D, ref[i][1]); });
  near(R.recall(10, 10), 0.9);
});

test('seul le premier essai du jour compte', () => {
  const a = R.review(null, 1, T); assert.deepEqual(R.review(a, 4, T + 36e5), a); assert.notDeepEqual(R.review(a, 4, T + DAY), a);
});

test('passages : clé, urgence, oubli', () => {
  for (const p of P) for (const s of p.st) { const b = R.parseStep(R.stepKey(s)); assert.deepEqual(b.slice(0, 3), [s[0], s[1], s[2] || 0]); }
  assert.deepEqual(R.parseStep(R.stepKey([1, 'maj', 0, '', 1, [3, 0]]))[5], [3, 0]);
  for (const k of ['x|major|1.maj.0|0|close', 'x|zz|1.maj.0>5.maj.0|0|close', 'x|major|1.constructor.0>5.maj.0|0|close', 'x|major|1.maj.0>5.maj.0|12|close']) assert.equal(R.parseCard(k), null, k);
  const key = (a, b) => `x|major|${a}.maj.0>${b}.maj.0|0|close`, rep = (n, ok, ms, g, t) => { let s; for (let i = 0; i < n; i++) s = addStat(s, ok, ms, t, { g }); return s; };
  const st = { [key(1, 4)]: rep(4, true, 1200, 4, T), [key(4, 5)]: rep(4, false, 0, 1, T), [key(5, 1)]: rep(4, true, 6000, undefined, T) };
  const now = R.cards(st, T); assert.equal(now[0].b[0], 5, 'le passage raté d\'abord'); assert.deepEqual(R.queue(now).map(c => c.weak), [true, true]);
  assert.ok(!now.find(c => c.b[0] === 4).due); assert.ok(R.cards(st, T + 60 * DAY).find(c => c.b[0] === 4).due, 'il revient plus tard');
  assert.equal(now.find(c => c.b[0] === 1).R, null, 'notes affichées : pas une révision');
});

test('aide : un tour propre en retire, un tour raté en rend', () => {
  assert.equal(R.nextLevel(0, 4, 0), 1); assert.equal(R.nextLevel(3, 4, 0), 3); assert.equal(R.nextLevel(2, 4, 1), 2); assert.equal(R.nextLevel(2, 4, 2), 1); assert.equal(R.nextLevel(0, 4, 4), 0);
});
