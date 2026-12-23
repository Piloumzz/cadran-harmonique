import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Spring, springEase } from '../js/motion.js';
import { lensMap } from '../js/glass.js';
import { FIFTHS, turnTo, tap } from '../js/menu.js';

test('ressort : atteint sa cible en moins de 2 s, à 60 comme à 25 images par seconde', () => {
  for (const [k, z] of [[95, 0.72], [120, 0.8], [130, 0.8], [160, 0.6]]) for (const dt of [1 / 60, 0.04]) {
    const s = new Spring(0, k, z); s.to = 300; let t = 0, max = 0;
    while (s.step(dt) && t < 5) { t += dt; max = Math.max(max, s.v); }
    assert.equal(s.v, 300); assert.ok(t < 2, `${k} ${z} : ${t.toFixed(2)} s`); assert.ok(max < 345, `dépassement ${max}`);
  }
});

test('ressort : changer de cible en route garde position et vitesse', () => {
  const s = new Spring(0); s.to = 100; for (let i = 0; i < 6; i++) s.step(1 / 60);
  const { v, d } = s; s.to = -50;
  assert.ok(d > 0); assert.equal(s.v, v); assert.equal(s.d, d);
  s.step(1 / 60); assert.ok(Math.abs(s.v - v) < 10);
});

test('courbe CSS : part de 0, finit à 1', () => {
  const p = springEase(0.62, 11).match(/-?[\d.]+/g).map(Number);
  assert.equal(p[0], 0); assert.equal(p.at(-1), 1); assert.ok(Math.abs(p.at(-2) - 1) < 0.01);
});

test('verre : centre immobile, bords opposés déformés en sens inverse', () => {
  const { W, H, data } = lensMap(200, 60, 30, 15), at = (x, y) => [...data.slice((y * W + x) * 4, (y * W + x) * 4 + 2)];
  assert.deepEqual([W, H], [200, 60]);
  assert.deepEqual(at(100, 30), [128, 128]);
  assert.ok(at(0, 30)[0] > 200 && at(199, 30)[0] < 56);
  assert.ok(at(100, 0)[1] > 200 && at(100, 59)[1] < 56);
});

test('hors ligne : tous les modules sont dans la liste de sw.js', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../js/', import.meta.url))) assert.ok(sw.includes(`'${f.replace(/\.js$/, '')}'`), f);
});

test('versions : styles et modules chargés par index.html portent tous le numéro de version', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('css/app.css?v=dev') && html.includes('js/app.js?v=dev'));
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  for (const f of readdirSync(new URL('../js/', import.meta.url))) if (f !== 'app.js') assert.equal(map[`./js/${f}`], `./js/${f}?v=dev`);
});

test('cycle des quintes : 12 tonalités, voisines à une quinte, perle au plus court', () => {
  assert.equal(new Set(FIFTHS).size, 12);
  FIFTHS.forEach((pc, i) => assert.equal((pc + 7) % 12, FIFTHS[(i + 1) % 12]));
  assert.equal(turnTo(0, 5), -1); assert.equal(turnTo(11, 0), 12); assert.equal(turnTo(3, FIFTHS[3]), 3);
});

test('tempo tapé : trois frappes au moins, bornes, et remise à zéro après une pause', () => {
  let t = tap([], 0); assert.equal(t.bpm, null); t = tap(t.times, 500); assert.equal(t.bpm, null);
  t = tap(t.times, 1000); assert.equal(t.bpm, 120);
  t = tap(t.times, 5000); assert.equal(t.bpm, null); assert.equal(t.times.length, 1);
  assert.equal(tap([0, 100], 200).bpm, 180); assert.equal(tap([0, 1900], 3800).bpm, 40);
});
