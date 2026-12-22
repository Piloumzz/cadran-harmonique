// Progressions : liste, création, grilles collées, import et export.
import { ROM, Q, MODES, tonicOf, tonicName, cname, mk } from '../theory.js';
import { PRESETS } from '../data.js';
import { $, esc, GROUPS, S, G, GR, tname, modeLow, normCustom, allP, getProg } from './state.js';
import { saveCustom } from './results.js';
import { rebuild } from './round.js';
import { shareHTML } from './share.js';
import { plur } from './backup.js';
import { renderAll } from './render.js';
import { tStop } from './player.js';
import { leaveDrill } from './practice.js';
import { writeCtl } from './settings.js';
import * as CO from '../coach.js';
import * as SV from '../save.js';
import * as GRID from '../grid.js';

// ---------- rendu : progression, création, import / export ----------
export function drawAbout() {
  const p = getProg();
  if (S.build && G.DRAFT) {
    $('ptitle').innerHTML = 'Créer une progression<span class="tag">' + MODES[S.mode].nm + '</span>';
    $('why').textContent = 'Touche les accords du cadran pour les ajouter, ou règle chaque étape : degré, altération, qualité, durée. Le cadran, le clavier et le son suivent en direct.';
    $('tip').innerHTML = '<b>Sauvegarde : </b>dans ce navigateur. Exporte-les pour ne pas les perdre.';
    $('acts').innerHTML = `<label style="display:grid;gap:4px;font-size:13px;color:var(--mute);flex:1 1 220px">Nom <input type="text" id="bname" maxlength="60" placeholder="Ma progression" value="${esc(G.DRAFT.nm)}"></label>`;
    $('xio').innerHTML = '';
    const opt = (v, t, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${t}</option>`;
    const cats = [...new Set(Object.values(Q).map(q => q.cat))];
    $('plist').innerHTML = G.DRAFT.st.map((s, i) => `<div class="brow" data-i="${i}"><span>${i + 1}</span>` +
      `<select data-k="0" aria-label="Degré">${ROM.map((r, j) => opt(j + 1, r, s[0])).join('')}</select>` +
      `<select data-k="2" aria-label="Altération">${[[-1, '♭'], [0, '♮'], [1, '♯']].map(([v, t]) => opt(v, t, s[2] || 0)).join('')}</select>` +
      `<select data-k="1" aria-label="Qualité">${cats.map(c => `<optgroup label="${c}">` + Object.entries(Q).filter(([, q]) => q.cat === c).map(([k, q]) => opt(k, q.lb, s[1])).join('') + '</optgroup>').join('')}</select>` +
      `<select data-k="4" aria-label="Durée">${[[1, '×1'], [0.5, '×½'], [2, '×2'], ...([1, 0.5, 2].includes(s[4] || 1) ? [] : [[s[4], '×' + +s[4].toFixed(2)]])].map(([v, t]) => opt(v, t, s[4] || 1)).join('')}</select>` +
      `<button class="btn" data-x="${i}" aria-label="Supprimer l'étape ${i + 1}"${G.DRAFT.st.length < 2 ? ' disabled' : ''}>×</button></div>`).join('') +
      '<div class="acts"><button class="btn" id="bAdd">+ Ajouter une étape</button><button class="btn main" id="bSave">Enregistrer</button><button class="btn" id="bCancel">Annuler</button></div>';
    return;
  }
  $('ptitle').innerHTML = `${esc(p.nm)}<span class="tag">${esc(p.lv)}</span>`;
  $('why').textContent = p.why;
  $('tip').innerHTML = '<b>À travailler : </b>' + esc(p.tip);
  $('acts').innerHTML = '<button class="btn main" id="bGrid">Coller une grille d\'accords</button>' + (G.DR ? '' : '<button class="btn" id="bShare">Partager</button><button class="btn" id="bNew">Créer à partir de celle-ci</button>') + (p.custom ? `<button class="btn" id="bEdit">Modifier</button><button class="btn" id="bDel">${S.del === p.id ? 'Confirmer la suppression' : 'Supprimer'}</button>` : '') +
    '<button class="btn" id="bExp">Exporter mes progressions</button><button class="btn" id="bImp">Importer</button>';
  if (S.xio === 'grid') $('xio').innerHTML = gridHTML();
  else if (S.xio === 'share' && !G.DR) $('xio').innerHTML = shareHTML();
  else if (S.xio === 'exp') $('xio').innerHTML = `<textarea id="xout" rows="6" readonly aria-label="Export JSON">${esc(exportJSON())}</textarea><div class="acts"><button class="btn" id="xcopy">Copier</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg">${G.CUSTOM.length} progression${G.CUSTOM.length > 1 ? 's' : ''} perso. Colle ce texte dans un fichier .json pour le garder.</p>`;
  else if (S.xio === 'imp') $('xio').innerHTML = `<input type="file" id="xfile" accept=".json,application/json" aria-label="Fichier à importer"><textarea id="xin" rows="4" placeholder="…ou colle le JSON ici" aria-label="JSON à importer"></textarea><div class="acts"><button class="btn main" id="ximp">Importer</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg"></p>`;
  else $('xio').innerHTML = '';
  const t0 = tonicOf(0, S.mode);
  $('plist').innerHTML = GROUPS.map(l => {
    const ps = allP().filter(x => x.mode === S.mode && x.lv === l);
    return ps.length ? `<h3>${l}</h3>` + ps.map(x => `<button class="pi${x.id === S.prog ? ' on' : ''}" data-p="${esc(x.id)}"><span>${esc(x.nm)}</span><span>${x.st.slice(0, 16).map(s => mk(S.mode, t0, s).rom).join(' – ')}${x.st.length > 16 ? ` … (${x.st.length} accords)` : ''}</span></button>`).join('') : '';
  }).join('');
}
const exportJSON = () => JSON.stringify({ format: 'cadran-harmonique', version: 1, progressions: G.CUSTOM.map(p => { const { id, ...x } = SV.packCustom(p); return x; }) }, null, 1);
export function importJSON(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return "Ce n'est pas du JSON lisible."; }
  const arr = Array.isArray(d) ? d : d && Array.isArray(d.progressions) ? d.progressions : null;
  if (!arr) return 'Aucune progression trouvée.';
  let n = 0;
  for (const p of arr) if (p && CO.isMode(p.mode) && SV.validSteps(p.st)) { const c = normCustom({ id: 'c' + Date.now() + '_' + n, mode: p.mode, nm: p.nm, st: p.st, song: p.song, ton: p.ton, beats: p.beats, sec: p.sec }); G.CUSTOM.push(c); saveCustom(c); n++; }
  return n ? `${n} progression${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}.` : 'Aucune progression valide dans ce fichier.';
}
// Une grille collée devient un morceau : tonalité reconnue, parties à travailler séparément.
function gridHTML() {
  const g = GR.res, ok = g && g.bars.length && !g.errors.length, opt = (v, t, c) => `<option value="${v}"${v === c ? ' selected' : ''}>${t}</option>`; let h = '';
  if (g) {
    if (g.errors.length) h += `<p class="hint err">À corriger : ${esc(g.errors.slice(0, 6).join(' ; '))}${g.errors.length > 6 ? ' ; …' : ''}.</p>`;
    else if (!g.bars.length) h += '<p class="hint err">Aucun accord trouvé.</p>';
    if (g.near.length) h += `<p class="hint">Simplifié : ${esc(g.near.slice(0, 8).join(', '))}.</p>`;
    if (ok) {
      const t = tonicOf(GR.tonic, GR.mode), { st, sec } = GRID.toSteps(g, GR.tonic, GR.mode, GR.beats);
      h += `<div class="opt"><label>Tonalité <select id="gTon">${[...Array(12).keys()].map(pc => opt(pc, esc(tonicName(pc, GR.mode)), GR.tonic)).join('')}</select></label><label>Mode <select id="gMode">${Object.entries(MODES).map(([k, m]) => opt(k, m.nm, GR.mode)).join('')}</select></label></div>` +
        `<p class="hint">${plur(g.bars.length, 'mesure')}, ${plur(st.length, 'accord')}${sec.length > 1 ? ', parties : ' + esc(sec.map(x => x.nm).join(', ')) : ''}. Tonalité reconnue automatiquement : corrige-la si besoin.</p><p class="hint">${st.slice(0, 24).map(x => { const c = mk(GR.mode, t, x); return `<b>${esc(cname(c, GR.mode))}</b> ${esc(c.rom)}`; }).join(' · ')}${st.length > 24 ? ' …' : ''}</p>`;
      if (st.length > 256) h += '<p class="hint err">256 accords au maximum : coupe la grille en deux morceaux.</p>';
    }
  }
  return `<label class="hint">Titre<input type="text" id="gNm" maxlength="60" value="${esc(GR.nm)}" placeholder="Mon morceau" style="width:100%"></label><label class="hint">Grille : une mesure entre deux barres<textarea id="gTxt" rows="7" spellcheck="false" placeholder="[Couplet]&#10;C | G/B | Am | F x2&#10;[Refrain]&#10;Dm7 G7 | Cmaj7 | %">${esc(GR.txt)}</textarea></label>` +
    `<div class="acts"><label class="hint">Mesure <select id="gBeats">${opt(4, '4 temps', GR.beats)}${opt(3, '3 temps', GR.beats)}${opt(2, '2 temps', GR.beats)}</select></label><button class="btn${ok ? '' : ' main'}" id="gGo">Analyser</button>${ok ? '<button class="btn main" id="gSave">Enregistrer et jouer</button>' : ''}<button class="btn" id="xclose">Fermer</button></div>${h}<p class="hint">% répète la mesure, / tient l'accord un temps de plus, C/E impose une basse, x2 répète la ligne. Tape ou colle les accords de morceaux que tu as le droit d'utiliser.</p>`;
}
export function gridGo() {
  GR.res = GRID.parseGrid(GR.txt, { beats: GR.beats, solf: S.sol });
  if (GR.res.bars.length) { const k = GRID.detectKey(GR.res.bars); GR.tonic = k.tonic; GR.mode = k.mode; }
  drawAbout();
}
export function gridSave() {
  const { st, sec } = GRID.toSteps(GR.res, GR.tonic, GR.mode, GR.beats); if (!SV.validSteps(st)) return;
  const c = normCustom({ id: 'c' + Date.now(), nm: GR.nm.trim() || 'Mon morceau', mode: GR.mode, st, sec, song: 1, ton: GR.tonic, beats: GR.beats });
  G.CUSTOM.push(c); saveCustom(c); Object.assign(GR, { txt: '', nm: '', res: null }); S.xio = null; openProg(c.id);
}
// Ouvre une progression ; un morceau ramène sa tonalité et sa mesure.
export function openProg(id) {
  leaveDrill(); if (S.build) { S.build = false; G.DRAFT = null; }
  S.prog = id; const p = getProg(); S.mode = p.mode; S.del = null; if (p.ton !== undefined) S.tonic = p.ton; if (p.beats) { S.beats = p.beats; writeCtl('beats'); }
  tStop(); rebuild(true); renderAll();
}
export function fillSelects() {
  $('mode').innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}"${k === S.mode ? ' selected' : ''}>${m.nm}</option>`).join('');
  $('ton').innerHTML = [...Array(12).keys()].map(pc => `<option value="${pc}"${pc === S.tonic ? ' selected' : ''}>${esc(tname(pc))} ${modeLow()}</option>`).join('');
  const ps = allP().filter(p => p.mode === S.mode);
  $('prog').innerHTML = (S.prog === '__draft' ? '<option value="__draft" selected>Brouillon en cours</option>' : G.DR ? '<option value="__drill" selected>Révision de passages</option>' : '') + GROUPS.map(l => {
    const g = ps.filter(p => p.lv === l);
    return g.length ? `<optgroup label="${l}">` + g.map(p => `<option value="${esc(p.id)}"${p.id === S.prog ? ' selected' : ''}>${esc(p.nm)}</option>`).join('') + '</optgroup>' : '';
  }).join('');
  const sec = getProg().sec; $('secL').hidden = !sec;
  $('sec').innerHTML = '<option value="all">Tout le morceau</option>' + (sec || []).map((x, i) => `<option value="${i}"${String(i) === S.sec ? ' selected' : ''}>${esc(x.nm || 'Partie ' + (i + 1))}</option>`).join('');
  $('preset').innerHTML = '<option value="">Choisir…</option>' + PRESETS.map(p => `<option value="${p.id}">${esc(p.nm)}</option>`).join('');
}
