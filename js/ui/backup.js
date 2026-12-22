// Sauvegarde côté interface : fichier, copies automatiques, alertes.
import { $, esc, S, G, store, normCustom, allP, firstOf } from './state.js';
import { rebuild } from './round.js';
import { drawStats } from './statsview.js';
import { renderAll } from './render.js';
import { tStop } from './player.js';
import * as CO from '../coach.js';
import * as SV from '../save.js';
import * as ST from '../store.js';

// ---------- sauvegarde : fichier, copies automatiques, alertes ----------
export const plur = (n, a, b = a + 's') => `${n} ${n > 1 ? b : a}`;
export const sumUp = s => `${plur(SV.answers(s), 'réponse')} sur ${plur(Object.keys(s.days).length, 'jour')}, ${plur(s.custom.length, 'progression')} perso`;
const when = t => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const nowState = () => ({ stats: G.STATS, days: G.DAYS, custom: G.CUSTOM.map(SV.packCustom) });
const WARN = {
  plein: "Stockage plein : tes derniers résultats ne sont pas enregistrés. Sauvegarde-les dans un fichier, puis libère de l'espace.",
  ecriture: "Tes derniers résultats ne sont pas encore enregistrés. L'application réessaie ; par sécurité, sauvegarde-les dans un fichier.",
  inaccessible: "Tes anciens progrès sont inaccessibles pour l'instant. Ce que tu joues est gardé à part et leur sera ajouté dès qu'ils seront de nouveau lisibles. Ferme les autres onglets, puis recharge la page.",
  illisible: "Une ancienne sauvegarde était abîmée. Elle a été mise de côté et l'application a repris ce qui était lisible. Si tu as un fichier de sauvegarde, restaure-le."
};
export const SA = { warn: null, first: null, due: false, imp: null, undo: null, msg: '', snaps: [], safe: null, asked: false, upd: false };
export function saveHTML() {
  const p = SA.imp;
  let h = '';
  if (p) {
    const cur = nowState(), all = SV.mergeBackup(cur, p.data);
    h = `<div class="imp" role="group" aria-label="Aperçu de la restauration"><h3>${esc(p.label)}${p.date ? ' du ' + when(p.date) : ''}</h3><table><tbody><tr><td>Contenu</td><td>${sumUp(p.data)}</td></tr><tr><td>Ici, maintenant</td><td>${sumUp(cur)}</td></tr><tr><td>Après fusion</td><td>${sumUp(all)}</td></tr></tbody></table>` +
      (p.skipped > 0 ? `<p class="hint">${plur(p.skipped, 'élément illisible ignoré', 'éléments illisibles ignorés')}.</p>` : '') +
      '<p class="hint">Fusionner garde, pour chaque case et chaque jour, la version qui compte le plus de réponses. Remplacer efface ce qui est ici. Une copie est faite avant, dans les deux cas.</p>' +
      '<div class="acts"><button class="btn main" id="iMerge">Fusionner</button><button class="btn" id="iRepl">Tout remplacer</button><button class="btn" id="iNo">Annuler</button></div></div>';
  }
  h += `<div class="acts"><button class="btn" id="sExp">Sauvegarder mes progrès</button><label class="btn file">Restaurer<input type="file" id="sImp" accept=".json,application/json"></label><button class="btn" id="sReset">${S.sdel ? 'Confirmer : tout effacer' : 'Réinitialiser'}</button>${SA.undo ? '<button class="btn" id="sUndo">Revenir en arrière</button>' : ''}</div><p class="hint" id="sMsg" aria-live="polite">${esc(SA.msg || "Les résultats restent dans ce navigateur : sauvegarde-les dans un fichier pour changer d'appareil.")}</p>`;
  if (SA.snaps.length) h += `<div class="acts"><label class="hint snap">Copies automatiques <select id="sSnap">${SA.snaps.map((k, i) => `<option value="${i}">${when(k[0])}${k[1] === 'auto' ? '' : ', ' + esc(k[1])} (${plur(k[2], 'réponse')})</option>`).join('')}</select></label><button class="btn" id="sSnapGo">Voir cette copie</button></div>`;
  if (SA.safe !== null) h += `<p class="hint">${SA.safe ? 'Protection active : le navigateur ne supprimera pas ces données tout seul.' : "Le navigateur peut supprimer ces données s'il manque de place ou si tu ne viens plus. Installer l'application réduit ce risque ; seul un fichier de sauvegarde l'élimine."}</p>`;
  return h;
}
export function drawSave() {
  const k = SA.warn || SA.first, el = $('saveBar'), due = !k && SA.due && !S.sess, upd = !k && !due && SA.upd && !S.sess;
  el.hidden = !k && !due && !upd; if (el.hidden) { el.innerHTML = ''; return; }
  el.className = 'toast ' + (k ? 'bad' : '');
  if (upd) { el.innerHTML = '<div>Une nouvelle version est prête.</div><div class="acts"><button class="btn" data-s="upd">Mettre à jour</button><button class="btn ghost" data-s="later">Plus tard</button></div>'; return; }
  el.innerHTML = `<div>${esc(k ? WARN[k] : "Plus d'un mois de travail sans fichier de sauvegarde. Un clic suffit.")}</div><div class="acts"><button class="btn" data-s="exp">Sauvegarder</button>${SA.warn ? '' : `<button class="btn ghost" data-s="ok">${k ? 'Compris' : 'Plus tard'}</button>`}</div>`;
}
export const refreshSnaps = async () => { SA.snaps = await ST.snaps(); };
// Demandée après une première réponse, une fois par mois au plus : certains navigateurs posent la question à l'utilisateur.
export async function protect() {
  if (SA.asked || SA.safe) return; SA.asked = true;
  const now = Date.now(); if (now - store.get('cadran.persist', 0) < 30 * 864e5) return;
  store.set('cadran.persist', now); SA.safe = await ST.persisted(true);
}
export function exportAll() {
  const a = document.createElement('a'), now = Date.now(), u = URL.createObjectURL(new Blob([JSON.stringify(SV.toFile(nowState(), now))], { type: 'application/json' }));
  a.href = u; a.download = `cadran-harmonique-${CO.dayKey(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  store.set('cadran.export', now); SA.due = false; SA.first = null; drawSave();
}
// Nouvel état venu du stockage : restauration, effacement, ou autre onglet.
export function adopt(s) {
  if (!G.R.length) return;
  const was = JSON.stringify(G.CUSTOM.map(SV.packCustom)); G.STATS = s.stats; G.DAYS = s.days; G.CUSTOM = s.custom.map(normCustom);
  if (!S.build && JSON.stringify(s.custom) !== was) {
    if (S.prog !== '__draft' && !allP().some(p => p.id === S.prog)) { tStop(); S.prog = firstOf(S.mode).id; rebuild(true); }
    renderAll();
  } else drawStats();
}
// Restauration ou effacement : une copie de l'état actuel est faite dans la même transaction.
export async function whole(op, why, done) {
  const now = Date.now(), s = await ST.write({ ...op, why, now });
  SA.imp = null; S.sdel = false;
  if (!s) { SA.msg = "Échec : rien n'a été changé."; drawStats(); return; }
  await refreshSnaps(); SA.undo = SA.snaps.find(k => k[0] === now) || null; SA.msg = done(s); adopt(s);
}
export function showFile(txt) {
  const f = SV.readFile(txt); SA.imp = f.error ? null : { ...f, label: 'Sauvegarde' }; SA.msg = f.error || ''; drawStats();
}
export async function showSnap(k) { const data = await ST.snap(k); if (data) SA.imp = { data, date: k[0], skipped: 0, label: 'Copie automatique' }; else SA.msg = 'Copie illisible.'; drawStats(); }
