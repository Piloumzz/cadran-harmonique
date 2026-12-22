// Partager une progression par lien, et recevoir celle d'un ami.
import { $, S, G, esc, normCustom, getProg, tname } from './state.js';
import { saveCustom } from './results.js';
import { openProg } from './library.js';
import { plur } from './backup.js';
import { MODES, tonicName } from '../theory.js';
import { fromHash, toHash } from '../share.js';

let GOT = null;
export const shareURL = () => { const p = getProg(); return location.href.split('#')[0] + toHash({ ...p, ton: p.ton ?? S.tonic }); };
export function shareHTML() {
  return `<label class="hint">Lien vers « ${esc(getProg().nm)} », en ${esc(tname(getProg().ton ?? S.tonic))}<input type="text" id="shUrl" readonly value="${esc(shareURL())}" style="width:100%"></label><div class="acts"><button class="btn main" id="shGo">${navigator.share ? 'Envoyer' : 'Copier le lien'}</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg" aria-live="polite">Le lien contient la progression, rien d'autre : ni ton nom, ni tes résultats.</p>`;
}
export async function shareGo() {
  const url = shareURL(), t = $('shUrl');
  try { if (navigator.share) await navigator.share({ title: getProg().nm, url }); else { await navigator.clipboard.writeText(url); $('xmsg').textContent = 'Lien copié.'; } }
  catch (e) { if (e.name === 'AbortError') return; t.select(); $('xmsg').textContent = 'Copie refusée ici : le lien est sélectionné, copie-le à la main.'; }
}
// Un lien reçu ne change rien tout seul : on montre ce qu'il contient, et on demande.
export function receive() {
  if (!location.hash.startsWith('#p=')) return;
  GOT = fromHash(location.hash); history.replaceState(null, '', location.pathname + location.search);
  const el = $('offer'); el.hidden = false;
  el.innerHTML = GOT ? `<div>Progression reçue : « ${esc(GOT.nm)} », ${plur(GOT.st.length, 'accord')}, ${esc(tonicName(GOT.ton ?? 0, GOT.mode))} ${MODES[GOT.mode].nm.toLowerCase()}.</div><div class="acts"><button class="btn main" data-o="add">Ajouter et ouvrir</button><button class="btn ghost" data-o="no">Non merci</button></div>`
    : '<div>Ce lien de progression est illisible ou incomplet. Demande à le recevoir de nouveau.</div><div class="acts"><button class="btn ghost" data-o="no">Compris</button></div>';
}
export function answer(o) {
  const p = GOT; GOT = null; $('offer').hidden = true; $('offer').innerHTML = ''; if (o !== 'add' || !p) return;
  const same = G.CUSTOM.find(x => x.nm === p.nm && x.mode === p.mode && JSON.stringify(x.st) === JSON.stringify(p.st));
  if (same) { openProg(same.id); return; }
  const c = normCustom({ ...p, id: 'c' + Date.now() }); G.CUSTOM.push(c); saveCustom(c); openProg(c.id);
}
