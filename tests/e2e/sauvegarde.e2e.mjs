import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, context, open, ready, app, settings, db, press, release, chord, text, tab, url, DO, FA, SOL } from './outils.mjs';

setup();
import { readFileSync } from 'node:fs';
const K = 'p|major|pop|0',
  F = 'cadran-harmonique-progres';
const mk = (seed = {}, init) => context({ ...settings({ prog: 'pop' }), ...seed }, { init });
const base = { play: 'practice', prog: 'pop', mode: 'major', tonic: 0 };
// Regroupe les cases d'une même progression, quel que soit le détail (aide, voicing, exigence).
const sum = async p => {
  const r = {};
  for (const [k, v] of Object.entries(await db(p))) {
    if (/^[xla]/.test(k)) continue;
    const q = k.startsWith(K) ? K : k;
    r[q] = r[q] ? { ...v, n: r[q].n + v.n } : v;
  }
  return r;
};
const play = (p, ch) => chord(p, [ch[0] === 59 ? 43 : 48, ...ch], 1450);
const file = o => ({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)) });
const old = n => ({ [K]: { n, ok: n, ms: n * 1000, k: n, d: 1, h: [1] } });

describe('sauvegarde', { concurrency: 4 }, () => {
  test("reprise de l'ancien format, et deux onglets sans écrasement", async () => {
    const c = await mk({
      'cadran.stats': JSON.stringify(old(50)),
      'cadran.days': '{"2026-01-01":{"n":50,"ok":50}}',
      'cadran.custom': JSON.stringify([{ id: 'c1', mode: 'major', nm: 'Perso', st: [[7, 'm7b5', 0, '', 1]] }]),
    });
    const [a, d] = await Promise.all([open(c), open(c)]);
    assert.equal((await sum(a))[K].n, 50, 'migration simple');
    assert.equal(Object.keys(await db(a, 'custom')).length, 1);
    await play(a, [60, 64, 67]);
    await play(a, [59, 62, 67]);
    await play(d, [60, 64, 67]);
    assert.equal((await sum(a))[K].n, 53);
    await tab(a);
    assert.match(await a.textContent('#statsBody'), /3 essais/, 'onglet A voit B');
    await a.reload();
    await a.waitForTimeout(500);
    assert.equal((await sum(a))[K].n, 53, 'pas de seconde migration');
    assert.deepEqual([a.errs, d.errs], [[], []]);
  });

  test('Bm7♭5 avec quinte : les vraies notes sont acceptées', async () => {
    const c = await mk({
      'cadran.settings': JSON.stringify({ ...base, prog: 'c1', lh: 'fifth' }),
      'cadran.custom': JSON.stringify([
        {
          id: 'c1',
          mode: 'major',
          nm: 'x',
          st: [
            [7, 'm7b5'],
            [1, 'maj'],
          ],
        },
      ]),
    });
    const p = await open(c);
    await p.evaluate(() => [47, 59, 62, 65, 69].forEach(n => midi(0x90, n, 80)));
    await p.waitForTimeout(80);
    assert.match(await p.textContent('#fb'), /Juste/);
  });

  test('sauvegarde abîmée : mise de côté, et on le dit', async () => {
    const c = await mk({ 'cadran.stats': '{"p|major' });
    const p = await open(c);
    assert.match(await p.textContent('#saveBar'), /abîmée/);
    assert.equal(await p.evaluate(() => localStorage.getItem('cadran.stats.illisible')), '{"p|major');
    await play(p, [60, 64, 67]);
    assert.ok(await p.isVisible('#saveBar'));
    await p.click('[data-s=ok]');
    assert.ok(!(await p.isVisible('#saveBar')));
    await p.reload();
    await ready(p);
    assert.ok(!(await p.isVisible('#saveBar')));
  });

  test('stockage plein : alerte, puis rattrapage', async () => {
    const c = await mk();
    const p = await open(c);
    await p.evaluate(() => {
      window.__put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function () {
        throw new DOMException('q', 'QuotaExceededError');
      };
    });
    await play(p, [60, 64, 67]);
    assert.match(await p.textContent('#saveBar'), /Stockage plein/);
    await play(p, [59, 62, 67]);
    assert.equal((await sum(p))[K], undefined);
    await p.evaluate(() => {
      IDBObjectStore.prototype.put = window.__put;
    });
    await p.waitForTimeout(5300);
    assert.equal((await sum(p))[K].n, 2, 'rejoué');
    assert.ok(!(await p.isVisible('#saveBar')));
    assert.deepEqual(p.errs, []);
  });

  test('restauration : refus, fusion, remplacement, retour arrière, effacement annulé, export', async () => {
    const c = await mk({ 'cadran.stats': JSON.stringify(old(500)), 'cadran.days': '{"2026-01-01":{"n":500,"ok":500}}' });
    const p = await open(c);
    await tab(p);
    for (const f of ['{"format":"' + F + '","version":1}', '{"format":"' + F + '","version":99}', 'zut']) {
      await p.setInputFiles('#sImp', file(f));
      await p.waitForTimeout(150);
      assert.match(await p.textContent('#sMsg'), /Rien n'a été changé/);
    }
    assert.equal((await sum(p))[K].n, 500);
    const f = {
      format: F,
      version: 1,
      stats: { ...old(20), 'e|major|I': { n: 4, ok: 4 } },
      days: { '2026-02-01': { n: 24, ok: 24 } },
      progressions: [{ id: 'c9', mode: 'major', nm: 'Du fichier', st: [[1, 'maj']] }],
    };
    await p.setInputFiles('#sImp', file(f));
    await p.waitForSelector('#iMerge');
    await p.click('#iNo');
    assert.equal(Object.keys(await sum(p)).length, 1);
    await p.setInputFiles('#sImp', file(f));
    await p.click('#iMerge');
    await p.waitForTimeout(300);
    let s = await sum(p);
    assert.equal(s[K].n, 500);
    assert.equal(s['e|major|I'].n, 4);
    assert.equal(Object.keys(await db(p, 'custom')).length, 1);
    await p.setInputFiles('#sImp', file(f));
    await p.click('#iRepl');
    await p.waitForTimeout(300);
    assert.equal((await sum(p))[K].n, 20);
    await p.click('#sUndo');
    await p.click('#iRepl');
    await p.waitForTimeout(300);
    assert.equal((await sum(p))[K].n, 500, 'retour arrière');
    await p.click('#sReset');
    await p.click('#sReset');
    await p.waitForTimeout(300);
    assert.deepEqual(await sum(p), {});
    assert.equal(Object.keys(await db(p, 'custom')).length, 1);
    await p.click('#sUndo');
    await p.click('#iMerge');
    await p.waitForTimeout(300);
    assert.equal((await sum(p))[K].n, 500, 'effacement annulé');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#sExp')]);
    const j = JSON.parse(readFileSync(await dl.path()));
    assert.equal(j.stats[K].n, 500);
    assert.ok(j.date);
    assert.deepEqual(p.errs, []);
  });

  test('IndexedDB en panne : secours, puis reprise sans doublon', async () => {
    const c = await mk({ 'cadran.stats': JSON.stringify(old(50)) });
    let p = await open(c);
    assert.equal((await sum(p))[K].n, 50);
    await p.close();
    const q = await c.newPage();
    await q.addInitScript(() => {
      IDBFactory.prototype.open = function () {
        throw new Error('panne');
      };
    });
    await q.goto(url());
    await ready(q);
    assert.match(await q.textContent('#saveBar'), /inaccessibles/);
    await play(q, [60, 64, 67]);
    await play(q, [59, 62, 67]);
    assert.match(await q.textContent('#saveBar'), /inaccessibles/);
    assert.equal(JSON.parse(await q.evaluate(() => localStorage.getItem('cadran.secours'))).stats[K + '|all.close.notes'].n, 2);
    await q.close();
    p = await open(c);
    assert.equal((await sum(p))[K].n, 52);
    await p.reload();
    await ready(p);
    assert.equal((await sum(p))[K].n, 52);
    assert.equal(await p.evaluate(() => localStorage.getItem('cadran.secours')), null);
  });

  test('navigateur sans IndexedDB', async () => {
    const c = await mk({ 'cadran.stats': JSON.stringify(old(50)) }, () => {
      Object.defineProperty(window, 'indexedDB', { value: undefined });
    });
    let p = await open(c);
    assert.ok(!(await p.isVisible('#saveBar')));
    await play(p, [60, 64, 67]);
    await p.reload();
    await ready(p);
    await tab(p);
    assert.match(await p.textContent('#statsBody'), /1 essais/);
    assert.deepEqual(p.errs, []);
  });

  test('progressions perso créées dans deux onglets', async () => {
    const c = await mk();
    const a = await open(c),
      d = await open(c);
    const add = async (p, nm) => {
      await p.evaluate(() => {
        document.getElementById('menuBtn').click();
        document.querySelector('[data-tab=prog]').click();
        document.getElementById('bNew').click();
      });
      await p.fill('#bname', nm);
      await p.click('#bSave');
      await p.waitForTimeout(500);
    };
    await add(a, 'Un');
    await add(d, 'Deux');
    assert.deepEqual(
      Object.values(await db(a, 'custom'))
        .map(x => x.nm)
        .sort(),
      ['Deux', 'Un'],
    );
    assert.match(await a.textContent('#plist'), /Deux/);
    await d.click('#bDel');
    await d.click('#bDel');
    await d.waitForTimeout(500);
    assert.deepEqual(
      Object.values(await db(a, 'custom')).map(x => x.nm),
      ['Un'],
    );
    assert.ok(!/Deux/.test(await a.textContent('#plist')));
    assert.deepEqual([a.errs, d.errs], [[], []]);
  });

  test('rappel mensuel, et rythme sans jouer', async () => {
    const c = await mk({
      'cadran.settings': JSON.stringify({ ...base, play: 'rhythm', bpm: 180 }),
      'cadran.days': JSON.stringify({ '2025-01-01': { n: 1, ok: 1 }, '2025-01-02': { n: 1, ok: 1 }, '2025-01-03': { n: 1, ok: 1 } }),
    });
    const p = await open(c);
    assert.match(await p.textContent('#saveBar'), /mois/);
    await p.click('[data-s=ok]');
    await p.evaluate(() => {
      for (const [k, v] of [
        ['voicing', 'open'],
        ['span', '14'],
      ]) {
        const e = document.getElementById(k);
        e.value = v;
        e.dispatchEvent(new Event('change'));
      }
    });
    await p.click('#play');
    await p.waitForTimeout(7500);
    assert.deepEqual(await sum(p), {}, 'sans jouer, rien');
    assert.ok(!(await p.isVisible('#saveBar')));
    assert.deepEqual(p.errs, []);
    await p.reload();
    await ready(p);
    assert.ok(!(await p.isVisible('#saveBar')));
    assert.equal(await p.inputValue('#span'), '14');
  });
});
