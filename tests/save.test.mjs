import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as SV from '../js/save.js';

const DAY = 864e5, T = new Date(2026, 5, 15, 12).getTime(), K = 'p|major|pop|0';
const cell = (n, ok, d, x = {}) => ({ n, ok, ms: 0, d, ...x });
const st = (stats = {}, days = {}, custom = []) => ({ stats, days, custom });
const prog = (id, nm, q = 'maj') => ({ id, mode: 'major', nm, st: [[1, q, 0, '', 1]] });

test('deux onglets : chaque réponse s\'ajoute à ce qui est stocké', () => {
  const rep = (ok, i) => ({ op: 'stat', key: K, ok, ms: 1000, now: T + i, day: '2026-06-15' });
  const s = [rep(true, 0), rep(false, 1), rep(true, 2)].reduce(SV.applyOp, SV.empty());
  assert.equal(s.stats[K].n, 3); assert.deepEqual(s.stats[K].h, [1, 0, 1]); assert.equal(s.days['2026-06-15'].n, 3); assert.equal(s.days['2026-06-15'].c.p.ok, 2);
  assert.deepEqual(SV.applyOp(s, { ...rep(true, 3), day: undefined }).days, s.days, 'une mesure annexe ne compte pas deux fois');
  assert.equal(SV.applyOp(SV.empty(), { op: 'level', key: 'a|major|pop|0|close', lv: 2, now: T }).stats['a|major|pop|0|close'].lv, 2);
  assert.equal(SV.applyOp(s, { op: 'bpm', key: K, bpm: 90 }).stats[K].bpm, 90);
  assert.deepEqual(SV.applyOp(SV.empty(), { op: 'bpm', key: K, bpm: 90 }), SV.empty(), 'case effacée entre-temps : pas de plantage');
});

test('fusion d\'un fichier : rien ne se perd, rien ne compte deux fois', () => {
  const a = st({ [K]: cell(10, 8, T, { bpm: 80 }), 'e|major|I': cell(3, 3, T) }, { '2026-06-14': { n: 5, ok: 4 }, '2026-06-15': { n: 8, ok: 7 } }, [prog('c1', 'A')]);
  assert.deepEqual(SV.mergeBackup(a, a), a, 'le même fichier ne change rien');
  const m = SV.mergeBackup(a, st({ [K]: cell(4, 4, T - DAY, { bpm: 96 }), 'e|major|V': cell(2, 1, T) }, { '2026-06-14': { n: 9, ok: 9 } }, [prog('c1', 'A', 'maj7'), prog('c2', 'B')]));
  assert.equal(m.stats[K].n, 10); assert.equal(m.stats[K].bpm, 96); assert.deepEqual(Object.keys(m.stats).sort(), ['e|major|I', 'e|major|V', K]);
  assert.deepEqual(m.days, { '2026-06-14': { n: 9, ok: 9 }, '2026-06-15': { n: 8, ok: 7 } });
  assert.deepEqual(m.custom.map(p => p.nm), ['A', 'A (importée)', 'B']); assert.equal(new Set(m.custom.map(p => p.id)).size, 3);
  assert.deepEqual(SV.mergeBackup(m, st({}, {}, [prog('c1', 'A', 'maj7')])).custom.length, 3, 'réimporter ne duplique pas');
  assert.equal(SV.cleanCustom(m.custom).length, 3, 'les nouveaux identifiants restent valides');
});

test('réponses jouées pendant une panne : elles s\'additionnent, dans l\'ordre', () => {
  const s = SV.addUp(st({ [K]: cell(2, 2, T, { h: [1, 1], k: 2 }) }, { a: { n: 2, ok: 2 } }), st({ [K]: cell(1, 0, T + 5, { h: [0], k: 0 }) }, { a: { n: 1, ok: 0 } }));
  assert.equal(s.stats[K].n, 3); assert.equal(s.stats[K].ok, 2); assert.deepEqual(s.stats[K].h, [1, 1, 0]); assert.equal(s.stats[K].d, T + 5); assert.deepEqual(s.days.a, { n: 3, ok: 2 });
});

test('fichier : aller-retour, et refus sans dégât', () => {
  const s = st({ [K]: cell(2, 1, T, { h: [1, 0] }) }, { '2026-06-15': { n: 2, ok: 1 } }, [prog('c1', 'A')]), f = SV.readFile(JSON.stringify(SV.toFile(s, T)));
  assert.deepEqual(f.data, s); assert.equal(f.date, T); assert.equal(f.skipped, 0);
  const old = SV.toFile(s, T); delete old.date; assert.equal(SV.readFile(JSON.stringify(old)).date, null, 'anciens fichiers sans date acceptés');
  for (const x of ['', '{', '[]', 'null', '{"format":"autre"}', `{"format":"${SV.FORMAT}","version":1}`, `{"format":"${SV.FORMAT}","version":3,"stats":{}}`]) assert.ok(SV.readFile(x).error, x);
  assert.equal(SV.readFile(JSON.stringify({ ...SV.toFile(s, T), stats: { ...s.stats, 'p|zzz|a|0': cell(1, 1, T) } })).skipped, 1);
});

test('effacer garde les progressions perso', () => {
  assert.deepEqual(SV.applyOp(st({ [K]: cell(1, 1, T) }, { '2026-06-15': { n: 1, ok: 1 } }, [prog('c1', 'A')]), { op: 'reset' }), st({}, {}, [prog('c1', 'A')]));
});

test('copies tournantes : 7 jours, 12 mois, et celles faites avant une opération', () => {
  let keys = [];
  for (let i = 0; i < 800; i++) { const t = T + i * DAY; if (SV.needSnap(keys, t)) keys.push([t, 'auto', i]); if (i % 100 === 0) keys.push([t + 1, 'avant restauration', i]); const bad = new Set(SV.staleSnaps(keys)); keys = keys.filter(k => !bad.has(k)); }
  const auto = keys.filter(k => k[1] === 'auto'), last = T + 799 * DAY;
  assert.ok(auto.length <= 19 && auto.length >= 17, `${auto.length}`); assert.equal(keys.length - auto.length, 5);
  for (let i = 0; i < 7; i++) assert.ok(auto.some(k => k[0] === last - i * DAY));
  assert.ok(Math.min(...auto.map(k => k[0])) < last - 320 * DAY, 'on peut remonter près d\'un an');
  assert.ok(!SV.needSnap(keys, last + 1000) && SV.needSnap(keys, last + DAY));
});

test('rappel mensuel', () => {
  const days = { '2026-05-01': { n: 1, ok: 1 }, '2026-05-20': { n: 1, ok: 1 }, '2026-06-10': { n: 1, ok: 1 } };
  assert.ok(SV.backupDue({ days, now: T })); assert.ok(!SV.backupDue({ days: {}, now: T })); assert.ok(!SV.backupDue({ days, now: T, snooze: T + 1 }));
  assert.ok(!SV.backupDue({ days, now: T, last: T - 10 * DAY }), 'sauvegarde récente'); assert.ok(!SV.backupDue({ days, now: T, last: T - 31 * DAY }), 'peu joué depuis');
});

test('morceau : tonalité, mesure, parties et basses conservées ; valeurs aberrantes écartées', () => {
  const p = { id: 'c5', mode: 'major', nm: 'M', st: [[1, 'maj', 0, '', 1, [3, 0]], [5, 'dom7', 0, '', 2 / 3]], song: 1, ton: 9, beats: 3, sec: [{ nm: 'A', i: 0 }, { nm: 'B', i: 1 }] };
  assert.deepEqual(SV.cleanCustom([p]), [p]);
  assert.deepEqual(SV.cleanCustom([{ ...p, ton: 40, beats: 7, sec: [{ nm: 'A', i: 5 }] }]).map(x => [x.ton, x.beats, x.sec]), [[undefined, undefined, undefined]]);
  assert.equal(SV.cleanCustom([{ ...p, st: [[1, 'maj', 0, '', 1, [9, 0]]] }]).length, 0);
});
