import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mk, tonicOf, mod12 } from '../js/theory.js';
import { voiceChord, fingerSeq, lhHits, rhHits } from '../js/voicing.js';
import { P } from '../js/data.js';

const VOI = ['close', 'shell', 'rootless', 'open'], LH = ['oct', 'fifth', 'alt', 'arp', 'stride'];

function voiceAll(p, t, o) {
  let prev = null;
  return p.st.map(s => { const v = voiceChord(mk(p.mode, tonicOf(t, p.mode), s), prev, o); prev = v; return v; });
}

test('chaque voicing contient les bonnes classes de hauteur, sans note en double', () => {
  for (const p of P) for (const voicing of VOI) for (const lh of LH) {
    const res = voiceAll(p, 0, { voicing, lh, inv: 'auto' });
    for (const v of res) {
      const all = [...v.lh, ...v.rh];
      assert.equal(new Set(all).size, all.length, `${p.id} ${voicing} ${lh}: doublon`);
      for (const m of v.rh) assert.ok(v.tones.includes(mod12(m)) || (v.rlp || []).includes(mod12(m)), `${p.id} ${voicing}: note étrangère`);
      assert.ok(v.rh.every((m, i) => i === 0 || m > v.rh[i - 1]), 'main droite ascendante');
      assert.ok(v.rh.length >= 2 && v.rh.length <= 4, `${p.id} ${voicing}: ${v.rh.length} notes`);
      assert.ok(v.lh.includes(v.bass), 'la basse est jouée');
      assert.equal(mod12(v.bass), v.root, 'basse = fondamentale');
    }
  }
});

test('ii – V – I serré : deux notes tenues à chaque changement', () => {
  const p = P.find(x => x.id === '251');
  for (let t = 0; t < 12; t++) {
    const r = voiceAll(p, t, { voicing: 'close', lh: 'oct', inv: 'auto' });
    for (let i = 1; i < r.length; i++) assert.ok(r[i].rh.filter(m => r[i - 1].rh.includes(m)).length >= 2, `ton ${t} accord ${i}`);
  }
});

test('renversement de départ imposé', () => {
  const c = mk('major', tonicOf(0, 'major'), [1, 'maj7']);
  for (let inv = 0; inv < 4; inv++) assert.equal(mod12(voiceChord(c, null, { voicing: 'close', lh: 'oct', inv }).rh[0]), c.close[inv]);
});

test('doigtés : un doigt par note, ordre correct pour chaque main', () => {
  for (const p of P) {
    const r = voiceAll(p, 2, { voicing: 'close', lh: 'arp', inv: 'auto' });
    const rf = fingerSeq(r.map(x => x.rh), false), lf = fingerSeq(r.map(x => x.lh), true);
    r.forEach((x, i) => {
      assert.equal(rf[i].length, x.rh.length); assert.equal(lf[i].length, x.lh.length);
      assert.ok(rf[i].every((f, j) => j === 0 || f > rf[i][j - 1]), 'main droite : doigts croissants');
      assert.ok(lf[i].every((f, j) => j === 0 || f < lf[i][j - 1]), 'main gauche : doigts décroissants');
    });
  }
  assert.deepEqual(fingerSeq([[60, 64, 67, 71]], false)[0], [1, 2, 3, 5]);
  assert.deepEqual(fingerSeq([[64, 67, 71, 72]], false)[0], [1, 2, 4, 5]);
});

test('motifs rythmiques dans la durée de l\'accord', () => {
  const v = voiceChord(mk('major', tonicOf(0, 'major'), [1, 'maj7']), null, { voicing: 'close', lh: 'stride', inv: 'auto' });
  for (const steps of [4, 8, 16]) for (const lh of LH) for (const eighths of [false, true]) {
    for (const [s, , len] of lhHits(v, steps, { lh, eighths })) assert.ok(s >= 0 && s < steps && s + len <= steps);
  }
  for (const rhr of ['hold', 'charl', 'pump']) for (const steps of [4, 8, 16]) for (const [s, , len] of rhHits(v, steps, { rhr })) assert.ok(s >= 0 && s + len <= steps, rhr);
});
