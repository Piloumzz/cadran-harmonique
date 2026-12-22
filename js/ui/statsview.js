// Onglet Progrès : cases, courbes, passages à revoir.
import { MODES, tonicOf, cname, mk } from '../theory.js';
import { EXOS } from '../technique.js';
import { $, esc, S, G, tname, getProg } from './state.js';
import { levelAt, helpAt, HELPNM, recP, kR, kL, kT, kS } from './results.js';
import { roms, earK } from './ear.js';
import { HN } from './panel.js';
import { plur, saveHTML } from './backup.js';
import * as CO from '../coach.js';
import * as SRS from '../srs.js';
import * as PG from '../progress.js';

// ---------- rendu : statistiques ----------
function cell(label, s, cur, sub, lvl) {
  const x = CO.rate(s), bg = x === null ? '#161b24' : `hsl(${Math.round(x * 130)} 50% 20%)`, ms = CO.typMs(s);
  const extra = (ms ? ` · ${(ms / 1000).toFixed(1)} s` : '') + (s && s.bpm ? ` · ${s.bpm} BPM` : '');
  return `<div class="cell${cur ? ' cur' : ''}" style="background:${bg}"><b>${esc(label)}</b><span>${x === null ? '—' : Math.round(x * 100) + ' %'}</span><span class="hint">${s && s.n ? s.n + (sub || '') + extra : 'pas encore'}</span>${lvl ? `<span class="hint">${lvl}</span>` : ''}</div>`;
}
// Une seule série par graphique. La réussite va toujours de 0 à 100 % ; la mesure propre à la compétence a son propre graphique, jamais un second axe.
function chart(L, get, { max, fmt, label }) {
  const W = 520, Hh = 130, l = 58, b = 22, t = 10, r = 62, on = L.map((d, i) => ({ ...d, i, v: get(d) })).filter(d => d.v !== null), N = Math.max(1, L.length - 1);
  if (!on.length) return '';
  const top = max || nice(Math.max(...on.map(d => d.v))), X = i => l + i * (W - l - r) / N, Y = v => t + (1 - v / top) * (Hh - t - b), end = on[on.length - 1], day = S.cv.per === '30';
  const fr = d => d.from.toLocaleDateString('fr-FR', S.cv.per === 'all' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  const grid = [0, 0.5, 1].map(v => `<path d="M${l} ${Y(v * top)}H${W - r}" stroke="#232a35"/><text x="${l - 8}" y="${Y(v * top) + 4}" text-anchor="end">${fmt(v * top)}</text>`).join('');
  const line = on.length > 1 ? `<path d="M${on.map(d => X(d.i).toFixed(1) + ' ' + Y(d.v).toFixed(1)).join('L')}" fill="none" stroke="#5fe3c2" stroke-width="2" stroke-linejoin="round"/>` : '';
  const pts = on.map(d => `<g class="pt"><title>${day ? '' : S.cv.per === 'all' ? '' : 'Semaine du '}${fr(d)} : ${fmt(d.v)}, ${plur(d.n, 'réponse')}</title><circle cx="${X(d.i)}" cy="${Y(d.v)}" r="12" fill="transparent"/><circle class="d${on.length > 20 && d !== end ? ' far' : ''}" cx="${X(d.i)}" cy="${Y(d.v)}" r="4" fill="#5fe3c2" stroke="#10141b" stroke-width="2"/></g>`).join('');
  return `<svg class="curve" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(label)}, dernière valeur ${fmt(end.v)}">${grid}<text x="${l}" y="${Hh - 4}">${fr(L[0])}</text>${L.length > 1 ? `<text x="${W - r}" y="${Hh - 4}" text-anchor="end">${day ? "aujourd'hui" : 'maintenant'}</text>` : ''}${line}${pts}<text class="v" x="${X(end.i) + 10}" y="${Y(end.v) + 4}">${fmt(end.v)}</text></svg>`;
}
const nice = v => { const k = 10 ** Math.floor(Math.log10(v || 1)); return [1, 2, 4, 5, 10].map(x => x * k).find(x => x >= v * 1.05) || 20 * k; };
function curveHTML() {
  const I = PG.INFO[S.cv.sk], L = PG.series(G.DAYS, S.cv.sk, S.cv.per, new Date()), on = L.filter(d => d.n), opt = (v, t, c) => `<option value="${v}"${v === c ? ' selected' : ''}>${t}</option>`, pc = v => Math.round(v * 100) + ' %', fm = v => v.toFixed(I.m.dec).replace('.', ',') + ' ' + I.m.unit;
  const old = Object.values(G.DAYS).some(d => !d.c), head = `<div class="opt"><label>Compétence <select id="cvS">${Object.entries(PG.INFO).map(([k, x]) => opt(k, x.nm, S.cv.sk)).join('')}</select></label><label>Période <select id="cvP">${Object.entries(PG.PERIODS).map(([k, x]) => opt(k, x, S.cv.per)).join('')}</select></label></div>`;
  if (!on.length) return head + `<p class="hint">Pas encore de réponse en mode ${I.nm} sur cette période.${old ? " Tes jours d'avant cette version mélangeaient toutes les compétences : ils comptent dans tes totaux, pas dans ces courbes." : ''}</p>`;
  const m = I.m && L.some(d => d.m !== null), when = d => d.from.toLocaleDateString('fr-FR', S.cv.per === 'all' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return head + (m ? `<p class="hint"><b>${I.m.nm}</b> (${I.m.better})</p>` + chart(L, d => d.m, { fmt: fm, label: I.m.nm }) : '') + `<p class="hint"><b>Réussite</b> (${I.what}). Elle peut baisser quand tu passes à plus difficile : c'est normal.</p>` + chart(L, d => d.rate, { max: 1, fmt: pc, label: 'Réussite, ' + I.nm }) +
    `<details class="dt"><summary>Voir les chiffres</summary><table><thead><tr><th>${S.cv.per === '30' ? 'Jour' : S.cv.per === 'all' ? 'Mois' : 'Semaine du'}</th><th>Réussite</th><th>Réponses</th>${m ? `<th>${I.m.nm}</th>` : ''}</tr></thead><tbody>${[...on].reverse().map(d => `<tr><td>${when(d)}</td><td>${pc(d.rate)}</td><td>${d.n}</td>${m ? `<td>${d.m === null ? '—' : fm(d.m)}</td>` : ''}</tr>`).join('')}</tbody></table></details>`;
}
// Passages d'un accord à l'autre : ce qui est à revoir aujourd'hui, et ce qui coince.
export const cardNm = c => { const t = tonicOf(c.tonic, c.mode), n = s => cname(mk(c.mode, t, s), c.mode); return `${n(c.a)} → ${n(c.b)}`; };
function reviewHTML() {
  const L = SRS.cards(G.STATS, Date.now()); if (!L.length) return '<div class="srow"><h3>Passages d\'un accord à l\'autre</h3><p class="hint">Joue une progression en mode Jouer : chaque enchaînement sera suivi ici, puis reviendra au bon moment.</p></div>';
  const q = SRS.queue(L), solid = L.filter(c => c.solid).length, hard = L.filter(c => c.weak).slice(0, 6);
  return `<div class="srow"><h3>Passages d'un accord à l'autre</h3><p class="hint"><b>${solid}</b> ${solid > 1 ? 'acquis' : 'acquis'} (tiennent au moins trois semaines) · <b>${L.length - solid}</b> en cours · <b>${q.length}</b> à travailler aujourd'hui</p>` +
    `<div class="acts"><button class="btn main" id="sDrill"${q.length ? '' : ' disabled'}>${q.length ? 'Réviser ' + plur(q.length, 'passage') : 'Rien à réviser aujourd\'hui'}</button></div>` +
    (hard.length ? `<p class="hint">Ceux qui coincent, touche pour les isoler :</p><div class="acts">${hard.map(c => `<button class="btn card" data-card="${esc(c.key)}">${esc(cardNm(c))}<span class="hint">${Math.round(c.rate * 100)} %${c.ms ? ' · ' + (c.ms / 1000).toFixed(1).replace('.', ',') + ' s' : ''}</span></button>`).join('')}</div>` : '') + '</div>';
}
export function drawStats() {
  if ($('drawer').hidden) return;
  const p = getProg();
  if (S.prog === '__draft') { $('statsBody').innerHTML = '<p class="hint">Enregistre la progression pour suivre tes résultats.</p>'; return; }
  const T = [...Array(12).keys()], hd = S.hands === 'both' ? '' : ' (' + HN[S.hands] + ')';
  const ek = earK(), base = roms(), names = [...new Set([...base, ...Object.keys(G.STATS).filter(k => k.startsWith(`${ek}|${S.mode}|`)).map(k => k.split('|')[2])])], conf = CO.confusions(G.STATS, S.mode, base).slice(0, 3);
  const row = (h, key, sub, lvl) => `<div class="srow"><h3>${h}</h3><div class="cells">${T.map(t => cell(tname(t), typeof key(t) === 'string' ? G.STATS[key(t)] : key(t), t === S.tonic, sub, lvl && lvl(t))).join('')}</div></div>`;
  $('statsBody').innerHTML =
    '<div class="acts"><button class="btn main" id="sSess">Séance guidée</button></div>' + reviewHTML() +
    `<div class="srow"><h3>Ma progression</h3>${curveHTML()}</div>` + (G.DR ? '' :
    row(`Jouer${hd} : « ${esc(p.nm)} », ${S.help === 'auto' ? "au cran d'aide de chaque tonalité" : 'aide : ' + HELPNM[S.help]}, voicing et exigence en cours`, t => recP(t) || {}, ' essais', t => S.help === 'auto' && (recP(t) || levelAt(t)) ? HELPNM[helpAt(t)] : '') +
    row('Legato : notes communes tenues', kL, ' passages') +
    row(`En rythme${hd} : à temps, et meilleur tempo propre`, kR, ' attaques') +
    row(`Improviser : notes guides sur le premier temps`, kS, ' accords')) +
    row(`Technique${hd} : ${EXOS[S.exo].toLowerCase()}, ${S.oct === '2' ? '2 octaves' : '1 octave'}, sans faute et meilleur tempo propre`, kT, ' passages') +
    `<div class="srow"><h3>Oreille${ek === 'ek' ? ' au clavier' : ''} : degrés reconnus (${MODES[S.mode].nm.toLowerCase()})</h3><div class="cells">${names.map(x => cell(x, G.STATS[`${ek}|${S.mode}|${x}`], false, ' questions')).join('')}</div>${conf.length ? `<p class="hint">Tu confonds souvent :</p><div class="acts">${conf.map(c => `<button class="btn card" data-pair="${c.pair.join()}">${c.pair.map(d => esc(base[d - 1])).join(' et ')}<span class="hint">${c.n} fois, travailler la paire</span></button>`).join('')}</div>` : ''}</div>` +
    `<p class="hint">Les pourcentages portent sur tes ${CO.HIST} dernières réponses. Avec « Priorité aux tonalités faibles », le hasard te ramène vers les cases ratées, lentes, anciennes ou jamais jouées.</p>` +
    saveHTML();
}
