import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, context, open, ready, app, settings, db, press, release, chord, text, tab, url, DO, FA, SOL } from './outils.mjs';

setup();
// Piano électrique : rien à charger, donc un départ immédiat sur toutes les machines.
const mk = set => app({ sound: 'ep', ...set });

test('en rythme : rien sans jouer, puis décalage et régularité', async () => {
  const p = await mk({ play: 'rhythm', bpm: 120, countin: false, scope: 'first', hands: 'rh', gap: true, help: 'all', ramp: false });
  await p.click('#play');
  await p.waitForTimeout(8600);
  assert.match(await text(p, '#fb'), /ne compte pas|Silence/);
  assert.deepEqual(await db(p), {}, 'aucun échec enregistré sans jouer');
  await p.click('#play');
  await p.waitForTimeout(100);
  await p.click('#chips [data-i="0"]');
  await p.waitForTimeout(100);
  await p.click('#play');
  const t0 = await p.evaluate(() => performance.now());
  const seq = [
    [60, 64, 67],
    [60, 65, 69],
    [59, 62, 67],
    [60, 64, 67],
  ];
  await p.evaluate(
    ({ seq, t0 }) => {
      for (let i = 0; i < 5; i++)
        setTimeout(
          () => {
            seq[i % 4].forEach(n => midi(0x90, n, 80));
            setTimeout(() => seq[i % 4].forEach(n => midi(0x80, n, 0)), 200);
          },
          Math.max(0, t0 + 100 + i * 2000 - performance.now()),
        );
    },
    { seq, t0 },
  );
  await p.waitForTimeout(9200);
  const f = await text(p, '#fb');
  const s = Object.values(await db(p))[0];
  assert.ok(s.n >= 4);
  const d = Object.values(await db(p, 'days'))[0];
  assert.ok(d.c.r.j >= 3, JSON.stringify(d));
  assert.match(f, /régularité/);
  assert.deepEqual(p.errs, []);
});

test('calibrage automatique', async () => {
  const p = await mk({ play: 'rhythm' });
  await p.evaluate(() => document.getElementById('menuBtn').click());
  await p.click('#calBtn');
  const t0 = await p.evaluate(() => performance.now());
  await p.evaluate(t0 => {
    for (let i = 0; i < 20; i++)
      setTimeout(
        () => {
          midi(0x90, 60, 80);
          midi(0x80, 60, 0);
        },
        t0 + 600 + 80 + i * 600 - performance.now(),
      );
  }, t0);
  await p.waitForTimeout(14200);
  const m = await text(p, '#calSt');
  assert.match(m, /Calibré/);
  const v = +(await p.inputValue('#lat'));
  // Le retard déjà déclaré par le navigateur est déduit : c'est la somme des deux qui doit retrouver les 80 ms jouées en retard.
  const known = await p.evaluate(async () => (await import('./js/audio.js')).latency() * 1000);
  assert.ok(v + known > 60 && v + known < 220, `${v} + ${known}`);
  assert.deepEqual(await db(p), {});
  assert.deepEqual(p.errs, []);
});

test('improviser : notes guides', async () => {
  const p = await mk({ play: 'solo', bpm: 120, countin: false, voicing: 'shell', prog: '251' });
  await p.click('#play');
  await p.waitForTimeout(3000);
  await p.click('#play');
  await p.click('#chips [data-i="0"]');
  await p.waitForTimeout(100);
  await p.click('#play');
  const t0 = await p.evaluate(() => performance.now());
  await p.evaluate(t0 => {
    [65, 71, 64, 60].forEach((n, i) =>
      setTimeout(
        () => {
          midi(0x90, n, 80);
          midi(0x80, n, 0);
        },
        t0 + 130 + i * 2000 - performance.now(),
      ),
    );
  }, t0);
  await p.waitForTimeout(7500);
  const s = Object.entries(await db(p));
  assert.equal(s[0][0], 's|major|251|0');
  assert.ok(s[0][1].ok >= 3);
  assert.deepEqual(p.errs, []);
});

test('technique : tempo enregistré', async () => {
  const p = await mk({ play: 'tech', hands: 'rh' });
  const up = [60, 62, 64, 65, 67, 69, 71, 72],
    run = [...up, ...up.slice(0, -1).reverse()];
  await p.evaluate(
    r =>
      r.forEach((n, i) =>
        setTimeout(() => {
          midi(0x90, n, 80);
          midi(0x80, n, 0);
        }, i * 150),
      ),
    run,
  );
  await p.waitForTimeout(run.length * 150 + 400);
  const s = Object.entries(await db(p)).find(x => x[0].startsWith('td|'));
  assert.ok(s[1].bpm > 150 && s[1].bpm < 240, JSON.stringify(s));
  assert.match(await text(p, '#fb'), /premier tempo/);
  assert.equal(await text(p, '#name'), '?', 'aide retirée après un passage propre');
  assert.deepEqual(p.errs, []);
});
