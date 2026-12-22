// Hors ligne : installation, nouvelle version, téléchargement de tous les sons.
import { $, S } from './state.js';
import { SA, drawSave } from './backup.js';
import { flushSet } from './settings.js';
import { INSTR, fileOf, roots } from '../bank.js';

const SONS = 'cadran-sons-1';   // même nom que dans sw.js
let REG = null, asked = false;
// Première visite : ce qui s'installe est la version affichée, pas une nouvelle.
const HAD = !!navigator.serviceWorker?.controller;
const ready = () => { if (HAD && REG.waiting) { SA.upd = true; drawSave(); } };
export async function register() {
  if (!navigator.serviceWorker) return;
  try {
    REG = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    REG.addEventListener('updatefound', () => { const w = REG.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(); }); });
    ready();
    // Une application installée peut rester ouverte des jours : on regarde au retour, au plus toutes les six heures.
    let seen = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - seen > 216e5) { seen = Date.now(); REG.update().catch(() => {}); } });
  } catch (e) {}
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) { asked = false; location.reload(); } });
}
// La nouvelle version est déjà entière sur l'appareil : l'adopter, c'est recharger. Jamais sans accord.
export function update() { if (!REG?.waiting) { location.reload(); return; } asked = true; flushSet(); REG.waiting.postMessage('update'); }

const all = () => INSTR.flatMap(i => ['loud', 'soft'].flatMap(l => roots(i, l).map(r => fileOf(i, `${l}-${r}`))));
let busy = false;
export async function drawOffline() {
  const el = $('offSt'), b = $('offBtn'); if (!self.caches) { b.hidden = true; el.textContent = 'Le mode hors ligne demande une page en HTTPS.'; return; }
  if (busy) return;
  const have = new Set((await (await caches.open(SONS)).keys()).map(r => new URL(r.url).pathname)), n = all().filter(f => have.has(new URL(f, document.baseURI).pathname)).length, t = all().length;
  b.hidden = n === t; el.textContent = n === t ? 'Tout est sur cet appareil : l\'application marche sans connexion.' : `${n} sons sur ${t} sur cet appareil. Sans connexion, seuls ceux-là joueront.`;
}
export async function downloadAll() {
  if (busy) return; busy = true; const c = await caches.open(SONS), L = all(), el = $('offSt'); let done = 0, bad = 0;
  $('offBtn').disabled = true;
  const next = async () => {
    for (let f; (f = L.pop());) {
      try { if (!(await c.match(f))) { const r = await fetch(f); if (!r.ok) throw new Error(r.status); await c.put(f, r); } } catch (e) { bad++; }
      done++; el.textContent = `Téléchargement : ${Math.round(done / all().length * 100)} %`;
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  busy = false; $('offBtn').disabled = false; await drawOffline(); if (bad) el.textContent += ` ${bad} fichiers n'ont pas pu être pris : réessaie avec une meilleure connexion.`;
}
