import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { BANK } from '../js/bank-data.js';
import { INSTR, VMAX, pick, order, roots, fileOf, shape, damp, layerOf, force } from '../js/bank.js';
import { lhHits, rhHits, pedalled, sustain, voiceChord } from '../js/voicing.js';
import { mk, tonicOf } from '../js/theory.js';

const root = new URL('../', import.meta.url);

test('chaque échantillon annoncé existe, et aucun fichier ne traîne', () => {
  for (const inst of INSTR) {
    const keys = Object.keys(BANK[inst]).flatMap(l => roots(inst, l).map(r => `${l}-${r}`));
    for (const k of keys) assert.ok(existsSync(new URL(fileOf(inst, k), root)), fileOf(inst, k));
    assert.equal(readdirSync(new URL(`samples/${inst}/`, root)).length, keys.length);
  }
});

test('tout le clavier est jouable sans transposer un échantillon de plus de 3 demi-tons', () => {
  for (const inst of INSTR) for (let m = 21; m <= 108; m++) for (const v of [0.2, 0.9]) {
    const p = pick(inst, m, v);
    assert.equal(p.layer, layerOf(v), `${inst} ${m}`);
    assert.ok(Math.abs(p.root - m) <= 3, `${inst} ${m} depuis ${p.root}`);
  }
});

test('justesse : la vitesse de lecture compense l\'écart mesuré', () => {
  const p = pick('upright', 36, 0.9), c = BANK.upright.loud[36];
  assert.equal(p.root, 36);
  assert.ok(Math.abs(1200 * Math.log2(p.rate) + c) < 1e-6);
});

test('pendant le chargement : la note prête la plus proche, sinon rien', () => {
  const has = k => k === 'loud-60';
  assert.equal(pick('grand', 62, 0.2, has).key, 'loud-60');
  assert.equal(pick('grand', 90, 0.9, has), null);
});

test('chargement : sans doublon, notes fortes du milieu du clavier d\'abord', () => {
  for (const inst of INSTR) {
    const o = order(inst), n = o.filter(k => k.startsWith('loud')).length;
    assert.equal(new Set(o).size, o.length);
    assert.ok(o.slice(0, n).every(k => k.startsWith('loud')));
    assert.ok(Math.abs(+o[0].split('-')[1] - 58) <= 4);
  }
});

test('jouer plus fort est plus fort et plus brillant ; les graves s\'étouffent moins vite', () => {
  for (const l of ['soft', 'loud']) { const a = shape(60, l === 'soft' ? 0.1 : 0.5, l), b = shape(60, l === 'soft' ? 0.45 : 1, l); assert.ok(b.gain > a.gain && b.cut > a.cut); }
  assert.equal(force(VMAX * 3), 1);
  assert.ok(damp(33) > damp(72) && damp(96) > damp(72), 'les notes les plus aiguës n\'ont pas d\'étouffoir');
});

test('pédale : chaque note tient jusqu\'au bout de l\'accord, sauf sur les rythmes piqués', () => {
  assert.ok(pedalled({ sus: true, rhr: 'hold', lh: 'arp' }));
  assert.ok(!pedalled({ sus: false, rhr: 'hold', lh: 'arp' }) && !pedalled({ sus: true, rhr: 'pump', lh: 'oct' }) && !pedalled({ sus: true, rhr: 'hold', lh: 'stride' }));
  const v = voiceChord(mk('major', tonicOf(0, 'major'), [1, 'maj7']), null, { voicing: 'close', lh: 'arp', inv: 'auto' });
  for (const steps of [4, 8, 16]) for (const h of [lhHits(v, steps, { lh: 'arp', eighths: true }), rhHits(v, steps, { rhr: 'hold' })])
    for (const [s, , len] of sustain(h, steps)) assert.equal(s + len, steps);
});

test('hors ligne : le cache liste tous les modules', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  for (const f of readdirSync(new URL('js/', root), { recursive: true })) if (f.endsWith('.js')) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), f);
});
