import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PAR, setup, context, open, ready, app, settings, db, press, release, chord, text, tab, url, DO, FA, SOL } from './outils.mjs';

setup();
const mk = (set = {}, seed = {}, viewport) => app(set, seed, viewport ? { viewport } : {});

describe('jouer', PAR, () => {
  test("l'aide s'efface, puis revient sur demande", async () => {
    const p = await mk();
    for (const x of [DO, FA, SOL, DO]) await chord(p, x);
    await p.waitForTimeout(700);
    assert.match(await text(p, '#fb'), /moins d'aide/);
    assert.match(await text(p, '#fb'), /nom seul/);
    assert.match(await text(p, '#meta'), /trouve les notes/);
    for (const x of [DO, FA, SOL, DO]) await chord(p, x);
    await p.waitForTimeout(700);
    assert.equal(await text(p, '#name'), 'I');
    for (const x of [DO, FA, SOL, DO]) await chord(p, x);
    await p.waitForTimeout(700);
    assert.equal(await text(p, '#name'), '?');
    await chord(p, [48, 61]);
    await chord(p, [48, 63]);
    assert.equal(await text(p, '#name'), 'C', 'réponse montrée après deux erreurs');
    await chord(p, DO, 1500);
    const s = await db(p);
    const k = Object.keys(s);
    assert.ok(k.includes('p|major|cad|0|all.close.notes') && k.includes('p|major|cad|0|roman.close.notes'));
    const x = s['x|major|1.maj.0>4.maj.0|0|close'];
    assert.equal(x.n, 3);
    assert.ok(x.S > 0, 'révision planifiée');
    const d = Object.values(await db(p, 'days'))[0];
    assert.equal(d.n, 13);
    assert.equal(d.c.p.n, 13);
    assert.deepEqual(p.errs, []);
  });

  test('deux mains : la main droite seule ne suffit pas', async () => {
    const p = await mk();
    await chord(p, [60, 64, 67], 100);
    await p.evaluate(() => [60, 64, 67].forEach(n => midi(0x90, n, 80)));
    await p.waitForTimeout(80);
    assert.match(await text(p, '#fb'), /Ajoute la main gauche/);
    await p.evaluate(() => midi(0x90, 48, 80));
    await p.waitForTimeout(80);
    assert.match(await text(p, '#fb'), /Juste/);
  });

  test('révision : passage raté isolé, puis réglages rendus', async () => {
    const old = Date.now() - 40 * 864e5,
      card = (a, b, h) => [`x|major|${a}.maj.0>${b}.maj.0|0|close`, { n: 5, ok: 4, ms: 9000, k: 4, t: [2000, 2100, 2200, 2300], h, d: old, S: 5, D: 5, r: old }];
    const p = await mk({}, { 'cadran.stats': JSON.stringify(Object.fromEntries([card(1, 4, [0, 0, 1]), card(5, 1, [1, 1, 1])])) });
    await tab(p);
    assert.match(await text(p, '#statsBody'), /2 à travailler/);
    await p.click('#sDrill');
    await p.waitForTimeout(300);
    assert.match(await text(p, '#sum'), /C → F/);
    await chord(p, DO);
    await chord(p, [41, 60, 64]);
    await chord(p, FA, 1500);
    assert.match(await text(p, '#fb'), /isole/);
    for (let i = 0; i < 3; i++) {
      await chord(p, DO);
      await chord(p, FA, 1500);
    }
    assert.match(await text(p, '#sum'), /G → C/);
    await chord(p, SOL);
    await chord(p, DO, 1500);
    assert.match(await text(p, '#fb'), /Révision terminée : 2 passages, 1 de mémoire/);
    assert.match(await text(p, '#sum'), /Cadence parfaite/);
    const s = await db(p);
    assert.ok(s['x|major|5.maj.0>1.maj.0|0|close'].S > 5);
    assert.ok(s['x|major|1.maj.0>4.maj.0|0|close'].S < 5);
    assert.deepEqual(p.errs, []);
    await tab(p);
    assert.match(await text(p, '#statsBody'), /1 à travailler|0 à travailler/);
    await p.reload();
    await ready(p);
    assert.match(await text(p, '#sum'), /Cadence parfaite/);
  });

  test('grille collée : erreurs, tonalité, parties', async () => {
    const p = await mk();
    await tab(p, 'prog');
    await p.click('#bGrid');
    await p.fill('#gNm', 'Essai');
    await p.fill('#gTxt', '[Couplet]\nAm | F | C/E | Zut\n');
    await p.click('#gGo');
    assert.match(await text(p, '#xio'), /À corriger.*Zut/);
    assert.equal(await p.$('#gSave'), null);
    await p.fill('#gTxt', '[Couplet]\nAm | F | C/E | G x4\n[Refrain]\nDm7 E7 | Am');
    await p.click('#gGo');
    assert.equal(await p.inputValue('#gTon'), '9');
    assert.equal(await p.inputValue('#gMode'), 'minor');
    await p.click('#gSave');
    await p.waitForTimeout(300);
    assert.match(await text(p, '#sum'), /A mineur.*Essai/);
    assert.equal(await p.$$eval('#chips .chip', a => a.length), 19);
    await p.evaluate(() => document.querySelector('[data-tab=set]').click());
    await p.selectOption('#sec', '1');
    await p.waitForTimeout(200);
    assert.equal(await p.$$eval('#chips .chip', a => a.length), 3);
    await p.click('#dclose');
    await p.reload();
    await ready(p);
    assert.equal(await p.$$eval('#chips .chip', a => a.length), 3, 'partie gardée');
    const c = Object.values(await db(p, 'custom'))[0];
    assert.equal(c.sec.length, 2);
    assert.deepEqual(p.errs, []);
  });

  test('oreille : trois degrés, comparaison, réponse au clavier', async () => {
    const p = await mk({ play: 'ear', earMove: false, earCad: false, earInv: false });
    assert.match(await text(p, '#rows'), /I(maj7)?, IV(maj7)?, V7/);
    await p.evaluate(() => document.querySelector('#nodes [data-d="2"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await p.waitForTimeout(300);
    assert.match(await text(p, '#fb'), /Écoute la différence/);
    const s = await db(p);
    assert.equal(Object.values(s)[0].cf['ii7'], 1);
    await p.evaluate(() => {
      const e = document.getElementById('earAns');
      e.value = 'keys';
      e.dispatchEvent(new Event('change'));
    });
    await p.waitForTimeout(200);
    assert.ok(await p.isVisible('#show'));
    let done = false;
    for (const ch of [
      [60, 64, 67, 71],
      [60, 64, 65, 69],
      [59, 62, 65, 67],
    ]) {
      await chord(p, ch, 150);
      if (/Juste|Non/.test(await text(p, '#fb'))) {
        done = true;
        break;
      }
    }
    assert.ok(done);
    assert.ok(Object.keys(await db(p)).some(k => k.startsWith('ek|')));
    assert.deepEqual(p.errs, []);
  });

  test('oreille : paire confondue', async () => {
    const p = await mk({}, { 'cadran.stats': JSON.stringify({ 'e|major|ii7': { n: 6, ok: 2, ms: 0, d: Date.now(), h: [0, 0, 1], cf: { IVmaj7: 4 } } }) });
    await tab(p);
    await p.click('[data-pair]');
    await p.waitForTimeout(300);
    assert.match(await text(p, '#fb'), /Paire ii7 \/ IVmaj7, encore 10/);
    assert.deepEqual(p.errs, []);
  });

  test('mélodie et accords, et passage par tous les modes', async () => {
    const p = await mk({ voicing: 'mel', prog: '251', help: 'all' });
    const n = await p.$$eval('#piano rect[data-m]', a => a.map(x => [+x.dataset.m, x.getAttribute('fill')]));
    const lh = n.filter(x => x[1] === '#7aa8ff').map(x => x[0]),
      rh = n.filter(x => x[1] === '#5fe3c2').map(x => x[0]);
    assert.equal(rh.length, 1);
    assert.equal(lh.length, 4);
    await chord(p, lh, 100);
    await p.evaluate(c => c.forEach(n => midi(0x90, n, 80)), [...lh, ...rh]);
    await p.waitForTimeout(80);
    assert.match(await text(p, '#fb'), /Juste/);
    for (const m of ['listen', 'rhythm', 'ear', 'harmo', 'solo', 'tech', 'practice']) {
      await p.evaluate(m => document.querySelector(`#modes [data-m=${m}]`).click(), m);
      await p.waitForTimeout(150);
    }
    assert.deepEqual(p.errs, []);
  });

  test('séance de 30 minutes', async () => {
    const p = await mk({ bpm: 88 });
    await p.evaluate(() => {
      document.getElementById('menuBtn').click();
    });
    await p.selectOption('#sessMin', '30');
    await p.click('#sessBtn');
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await p.waitForTimeout(200);
      seen.push(await text(p, '#sessT'));
      await p.click('#sessN');
    }
    assert.ok(seen.some(x => /Morceau/.test(x)) && seen.some(x => /Rythme/.test(x)));
    await p.waitForTimeout(200);
    assert.match(await text(p, '#sum'), /Cadence parfaite · Écouter/);
    assert.equal(await p.inputValue('#bpm'), '88');
    assert.deepEqual(p.errs, []);
  });

  test('séance de 5 minutes avec révision', async () => {
    const old = Date.now() - 40 * 864e5,
      x = { n: 5, ok: 5, ms: 9000, k: 4, t: [2000, 2100, 2200], h: [1, 1], d: old, S: 5, D: 5, r: old };
    const p = await mk({ help: 'all' }, { 'cadran.stats': JSON.stringify({ 'x|major|1.maj.0>4.maj.0|0|close': x }) });
    await p.evaluate(() => document.getElementById('menuBtn').click());
    await p.selectOption('#sessMin', '5');
    await p.click('#sessBtn');
    await p.waitForTimeout(300);
    assert.match(await text(p, '#sessT'), /1\/2 · Révision/);
    assert.match(await text(p, '#sum'), /C → F/);
    await chord(p, DO);
    await chord(p, FA, 1500);
    assert.match(await text(p, '#sessT'), /2\/2/);
    assert.ok(!/__|→/.test(await text(p, '#sum')));
    await p.click('#sessN');
    await p.waitForTimeout(300);
    assert.match(await text(p, '#sum'), /Cadence parfaite/);
    assert.equal(await p.inputValue('#help'), 'all');
    assert.deepEqual(p.errs, []);
  });

  test('téléphone : le panneau ne déborde pas', async () => {
    const p = await mk({ play: 'solo' }, {}, { width: 390, height: 844 });
    for (const t of ['set', 'prog', 'stats']) {
      await tab(p, t);
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.getElementById('drawer').scrollWidth <= document.getElementById('drawer').clientWidth &&
            [...document.querySelectorAll('.dpane:not([hidden]) *')].every(e => !e.offsetParent || e.getBoundingClientRect().right <= innerWidth + 1),
        ),
        t,
      );
    }
    await tab(p, 'set');
    assert.deepEqual(p.errs, []);
  });

  test('morceau long à trois temps', async () => {
    const p = await mk(
      { play: 'listen', bpm: 180, countin: false, gap: true, mpat: 'back' },
      {
        'cadran.custom': JSON.stringify([
          { id: 'c7', mode: 'major', nm: 'Long', st: Array.from({ length: 200 }, (_, i) => [1 + (i % 7), 'm7', 0, '', 0.5]), song: 1, ton: 3, beats: 3 },
        ]),
      },
    );
    await tab(p, 'prog');
    await p.click('[data-p=c7]');
    await p.click('#dclose');
    assert.ok((await p.$eval('#chips', e => e.clientHeight)) <= 80);
    await p.click('#play');
    // Le premier lancement attend le chargement du piano, plus ou moins long selon le navigateur.
    await p.waitForFunction(() => +document.querySelector('#chips .on').dataset.i > 1, null, { timeout: 30000 });
    assert.deepEqual(p.errs, []);
  });

  test('courbes par période', async () => {
    const days = {};
    for (let i = 0; i < 300; i += 2) {
      const d = new Date(Date.now() - i * 864e5),
        k = d.toLocaleDateString('sv');
      const n = 20,
        ok = Math.round(12 + 7 * (1 - i / 300)),
        ms = 1500 + i * 10;
      days[k] = { n, ok, c: { p: { n, ok, l: ok * Math.log(ms), k: ok }, r: { n, ok, o: 0, q: n * (20 + i / 6) ** 2, j: n } } };
    }
    const p = await mk({}, { 'cadran.days': JSON.stringify(days) });
    await tab(p);
    for (const [per, f] of [
      ['30', 'c1'],
      ['365', 'c2'],
      ['all', 'c3'],
    ]) {
      await p.selectOption('#cvP', per);
      await p.waitForTimeout(100);
    }
    await p.selectOption('#cvP', '365');
    assert.equal(await p.$$eval('svg.curve', a => a.length), 2);
    await p.selectOption('#cvS', 'r');
    await p.waitForTimeout(100);
    assert.match(await text(p, '#statsBody'), /Irrégularité/);
    assert.deepEqual(p.errs, []);
  });
});
