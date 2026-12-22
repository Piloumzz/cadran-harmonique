import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAR, setup, context, open, ready, app, settings, db, chord, text, tab, serve, url, BROWSER, DO } from './outils.mjs';
import { build } from '../../tools/build.mjs';
import { toHash } from '../../js/share.js';

setup();
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = ['index.html', 'icon.svg', 'manifest.webmanifest', 'LICENSE', 'css', 'fonts', 'icons', 'js', 'samples', 'sw.js'];

describe('appareil', PAR, () => {
  test('hors ligne : installation en bloc, mise à jour sur accord, fichier abîmé refusé', { skip: BROWSER !== 'chromium' && 'piloté dans Chromium seulement' }, async () => {
    const d = await mkdtemp(join(tmpdir(), 'cadran-')), src = join(d, 'src'), out = join(d, 'site');
    for (const f of SITE) await cp(join(ROOT, f), join(src, f), { recursive: true });
    await build(out, src);
    const s = await serve(out);
    try {
      const c = await context(settings()), p = await open(c, s.url);
      const names = () => p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('cadran-app')));
      const look = () => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
      await p.waitForFunction(() => navigator.serviceWorker.controller);
      const [v1] = await names();
      await c.setOffline(true); await p.reload(); await ready(p); assert.equal(await text(p, '#name'), 'C'); await c.setOffline(false);

      // Version suivante, mais un fichier du serveur n'est pas celui annoncé.
      const html = await readFile(join(src, 'index.html'), 'utf8');
      await writeFile(join(src, 'index.html'), html.replace('<title>Cadran harmonique</title>', '<title>Version 2</title>')); await build(out, src);
      const good = await readFile(join(out, 'css/app.css')); await writeFile(join(out, 'css/app.css'), 'body{color:red}');
      await look(); await p.waitForTimeout(1200);
      assert.deepEqual(await names(), [v1], 'mélange refusé'); assert.ok(!(await p.isVisible('#saveBar')));

      await writeFile(join(out, 'css/app.css'), good); await p.reload(); await ready(p); await look();
      await p.waitForSelector('[data-s=upd]', { timeout: 8000 }); assert.equal(await p.title(), 'Cadran harmonique', 'rien ne change sans accord');
      await Promise.all([p.waitForEvent('load'), p.click('[data-s=upd]')]); await ready(p);
      assert.equal(await p.title(), 'Version 2'); const v2 = await names(); assert.equal(v2.length, 1); assert.notEqual(v2[0], v1);
    } finally { s.close(); await rm(d, { recursive: true, force: true }); }
  });

  test('tout télécharger : les deux pianos sans connexion', async () => {
    const p = await app(); await tab(p, 'set'); await p.click('#offBtn');
    await p.waitForFunction(() => /Tout est sur cet appareil/.test(document.getElementById('offSt').textContent), null, { timeout: 20000 });
    assert.ok((await p.evaluate(async () => (await (await caches.open('cadran-sons-1')).keys()).length)) > 100);
    assert.ok(!(await p.isVisible('#offBtn'))); assert.deepEqual(p.errs, []);
  });

  test("micro : un piano dans la pièce valide les accords, sans jamais compter de faute", { skip: BROWSER !== 'chromium' && 'faux micro dans Chromium seulement' }, async () => {
    const init = () => {
      navigator.mediaDevices.getUserMedia = async () => {
        const c = new AudioContext(), out = c.createMediaStreamDestination(), B = {}; await c.resume(); window.__stop = 0;
        const { pick, fileOf } = await import('./js/bank.js'), at = m => pick('grand', m, 0.2);
        window.strike = async notes => {
          for (const m of notes) B[at(m).key] ??= await c.decodeAudioData(await (await fetch(fileOf('grand', at(m).key))).arrayBuffer());
          const g = c.createGain(); g.connect(out); g.gain.setValueAtTime(0.5, c.currentTime); g.gain.setTargetAtTime(0, c.currentTime + 1.1, 0.05);
          for (const m of notes) { const s = c.createBufferSource(); s.buffer = B[at(m).key]; s.playbackRate.value = at(m).rate; s.connect(g); s.start(); }
        };
        const t = out.stream.getAudioTracks()[0], stop = t.stop.bind(t); t.stop = () => { window.__stop++; stop(); };
        return out.stream;
      };
    };
    const p = await app({ sound: 'ep' }, {}, { init }); await tab(p, 'set'); await p.click('#micBtn'); await p.waitForSelector('#micBar:not([hidden])'); await p.waitForTimeout(300);
    const play = async ns => { await p.evaluate(ns => window.strike(ns), ns); await p.waitForTimeout(1700); };
    await play([48, 60, 63, 67]); assert.match(await text(p, '#fb'), /Erreurs 0/); assert.equal(await text(p, '#name'), 'C', 'do mineur ne valide pas do majeur');
    await play(DO); assert.equal(await text(p, '#name'), 'F'); await play([41, 57, 60, 65]); assert.equal(await text(p, '#name'), 'G');
    const k = Object.keys(await db(p)); assert.ok(k.includes('p|major|cad|0|all.close.mic'), k.join()); assert.ok(k.every(x => !x.endsWith('.notes')), 'résultats rangés à part');
    await p.click('#micX'); assert.ok(await p.evaluate(() => window.__stop > 0), 'micro vraiment coupé'); assert.ok(!(await p.isVisible('#micBar'))); assert.deepEqual(p.errs, []);
  });

  test('micro refusé : on le dit, et rien ne casse', async () => {
    const init = () => { Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { throw new DOMException('non', 'NotAllowedError'); } } }); };
    const p = await app({}, {}, { init }); await tab(p, 'set'); await p.click('#micBtn'); await p.waitForTimeout(200);
    assert.match(await text(p, '#micSt'), /refusé/); await p.click('#dclose'); await chord(p, DO); assert.deepEqual(p.errs, []);
  });

  test('aucune sortie son : la lecture figée est signalée', { skip: BROWSER !== 'chromium' && 'horloge simulée dans Chromium seulement' }, async () => {
    const init = () => { Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { get: () => 0 }); };
    const p = await app({ play: 'listen', sound: 'ep' }, {}, { init }); await p.click('#play'); await p.waitForTimeout(3300);
    assert.match(await text(p, '#fb'), /son ne démarre pas/); assert.equal(await text(p, '#play'), 'Lecture'); assert.deepEqual(p.errs, []);
  });

  test('partage : lien reçu montré, puis ajouté sur accord', async () => {
    const h = toHash({ nm: '<img src=x onerror=alert(1)>', mode: 'minor', ton: 9, beats: 4, song: 1, st: [[1, 'min'], [6, 'maj'], [3, 'maj'], [7, 'maj']] }), c = await context(settings()), p = await open(c, url() + h);
    const count = async () => Object.keys(await db(p, 'custom')).length, visit = async u => { await p.goto(url() + 'icon.svg'); await p.goto(u); await ready(p); };
    assert.match(await text(p, '#offer'), /<img src=x.*4 accords, A mineur/); assert.equal(await p.evaluate(() => location.hash), ''); assert.equal(await count(), 0, 'rien sans accord');
    await p.click('[data-o=add]'); await p.waitForTimeout(300); assert.match(await text(p, '#sum'), /A mineur/); assert.equal(await count(), 1);
    await tab(p, 'prog'); await p.click('#bShare'); const u = await p.inputValue('#shUrl'); assert.ok(u.includes('#p='));
    await visit(u); await p.click('[data-o=add]'); await p.waitForTimeout(300); assert.equal(await count(), 1, 'pas de doublon');
    await visit(url() + '#p=zzz'); assert.match(await text(p, '#offer'), /illisible/); assert.deepEqual(p.errs, []);
  });

  test('premier lancement : choix du niveau', async () => {
    const p = await open(await context({ 'cadran.intro': '0' })); assert.ok(await p.isVisible('#intro')); assert.equal(await p.$$eval('#ilev button', a => a.length), 3);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/p-niveau.png` });
    await p.click('[data-lv=debut]'); assert.match(await text(p, '#ititle'), /cadran/i); for (let i = 0; i < 3; i++) await p.click('#inext');
    assert.ok(!(await p.isVisible('#intro'))); assert.match(await text(p, '#sum'), /Progression pop · Jouer/); assert.equal(await p.inputValue('#help'), 'auto'); assert.deepEqual(p.errs, []);
  });

  for (const [nm, w, h] of [['petit téléphone', 360, 640], ['téléphone', 390, 844], ['paysage', 844, 390]]) test(`clavier toujours visible : ${nm}`, async () => {
    for (const play of ['practice', 'rhythm', 'ear', 'solo']) {
      const p = await app({ play }, {}, { viewport: { width: w, height: h }, hasTouch: true });
      const r = await p.evaluate(() => { const b = id => document.getElementById(id).getBoundingClientRect(); return { top: b('pscroll').top, bottom: b('pscroll').bottom, play: b('play').bottom, H: innerHeight, fits: document.documentElement.scrollWidth <= innerWidth, stage: document.querySelector('.stage').clientHeight }; });
      const id = `${play} ${JSON.stringify(r)}`; assert.ok(r.bottom <= r.H + 1 && r.bottom - r.top >= 100, id); assert.ok(r.play <= r.H && r.fits && r.stage > 150, id);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/p-${w}-${play}.png` });
      await p.context().close();
    }
  });
});
