// Panneau de gauche : accord en cours, message, portée.
import { FNAME, COL } from '../theory.js';
import { posLabel } from '../voicing.js';
import { partOf } from '../judge.js';
import { signature, staffPos } from '../technique.js';
import { staffSVG } from '../staff.js';
import { $, esc, LHC, RHC, MELC, S, G, TR, ton, nmc, labm, pcn, tname, modeLow, defChord, VO, noOct, getProg } from './state.js';
import { helpNow, HELPNM } from './results.js';
import { view, prevOf, nextOf, showT, showN, showR, tag } from './round.js';
import { techName, nameSp } from './tech.js';
import * as CO from '../coach.js';

// ---------- rendu : panneau ----------
function moveText(p, v) {
  if (!p) return 'premier accord';
  const keep = v.rh.filter(m => p.rh.includes(m)), na = v.rh.filter(m => !p.rh.includes(m)), ol = p.rh.filter(m => !v.rh.includes(m));
  const pairs = na.map((m, i) => { const f = na.length === ol.length ? ol[i] : ol.reduce((b, x) => Math.abs(x - m) < Math.abs(b - m) ? x : b, ol[0] ?? m); return [f, m]; });
  const iv = d => { const a = Math.abs(d); return (a === 0 ? 'même note' : a === 1 ? '½ ton' : a === 2 ? '1 ton' : a + ' demi-tons') + (d > 0 ? ' ↑' : d < 0 ? ' ↓' : ''); };
  const k = keep.length ? '<em>tenues</em> ' + keep.map(m => labm(m, v)).join(' ') : 'aucune note tenue';
  const mv = pairs.length ? ' · <em>bougent</em> ' + pairs.map(([f, t]) => `${labm(f, p)} → ${labm(t, v)} (${iv(t - f)})`).join(', ') : '';
  return k + mv;
}
function rowsHTML(v, prev, nx) {
  const rows = [['Position', posLabel(v, VO())]];
  if (prev !== undefined) rows.push(['Mouvement', moveText(prev, v)]);
  if (nx) rows.push(['Ensuite', nextText(v, nx)]);
  return rows.map(([a, b]) => `<div><span>${a}</span>${b}</div>`).join('');
}
function nextText(v, nx) {
  const newKey = S.rndKey && S.idx === G.R.length - 1 && S.nt !== null ? ` (nouvelle tonalité : ${esc(tname(S.nt))} ${modeLow()})` : '';
  const keep = v.rh.filter(m => nx.rh.includes(m)).map(m => esc(noOct(labm(m, nx))));
  if (!showR()) return `accord suivant${newKey}`;
  return `<b>${esc(showN() ? nmc(nx) : nx.rom)}</b>${newKey}` + (showT() && keep.length ? ` · <em>garde</em> ${keep.join(' ')}` : '');
}
export function drawStaff() {
  const el = $('staffBox'), on = S.staff && showT() || helpNow() === 'staff' && ['practice', 'rhythm', 'tech'].includes(S.play);
  let cols = null, label = '';
  const pos = (ms, sp) => ms.map(m => staffPos(m, sp, S.mode)), col = (v, h, o) => { const p = partOf(v, h); return { rh: pos(p.rh, v.sp), lh: pos(p.lh, v.sp), o }; };
  if (on && S.play === 'tech' && S.tk) {
    const a = Math.floor(S.tk.i / 8) * 8;
    cols = S.tk.steps.slice(a, a + 8).map((st, j) => ({ rh: st.rh === null ? [] : pos([st.rh], S.tk.sp), lh: st.lh === null ? [] : pos([st.lh], S.tk.sp), o: a + j === S.tk.i ? 1 : 0.4 }));
    label = techName();
  } else if (on && ['listen', 'practice', 'rhythm'].includes(S.play) && G.R.length) {
    const h = S.play === 'listen' ? 'both' : S.hands, nx = S.ahead ? nextOf() : null;
    cols = [col(view(), h, 1)]; if (nx) cols.push(col(nx, h, 0.45)); label = "Accord en cours sur la portée, puis l'accord suivant";
  }
  el.hidden = !cols;
  if (cols) el.innerHTML = staffSVG({ cols, sig: signature(S.mode, ton()), gap: S.play === 'tech' ? 30 : 62, label: esc(label), col: { ink: '#8d97a7', line: '#3a4553', rh: RHC, lh: LHC } });
}
export const HN = { both: 'deux mains', rh: 'main droite', lh: 'main gauche' };
const sep = '<span class="sep" aria-hidden="true">›</span>';
export function drawNow() {
  const m = S.play;
  if (m === 'ear') {
    const e = S.ear, a = e.ans, q = e.Q[Math.max(0, e.pos - 1)], many = e.Q.length > 1;
    $('chips').innerHTML = many ? e.Q.map((c, j) => `<span class="chip${j === e.pos ? ' on' : ''}${j < e.pos ? ' done' : ''}" style="--c:${COL.T}">${j < e.pos ? esc(c.rom) + (e.res[j] ? ' ✓' : ' ✗') : '?'}</span>`).join(sep) : '';
    $('name').textContent = a ? nmc(q) : '?'; $('name').style.color = a ? COL[q.f] : 'var(--ink)';
    $('meta').innerHTML = a ? `${q.rom} · <b style="color:${COL[q.f]}">${FNAME[q.f]}</b> · ${esc(q.role)}` : `${many ? `Écoute les ${e.Q.length} accords, puis touche leurs degrés dans l'ordre` : S.earAns === 'keys' ? "Écoute, puis rejoue l'accord" : 'Écoute, puis touche le degré sur le cadran'} (${esc(tname(S.tonic))} ${modeLow()}${S.earCad ? ', tonique jouée avant' : ''}).`;
    $('rows').innerHTML = a ? rowsHTML(q) : `<div><span>Questions</span>${S.earPool === 'dia' ? 'les 7 accords du mode' : S.earPool === 'adapt' ? G.EAR.map(c => c.rom).join(', ') : 'les accords de la progression'}${S.earMove ? ` · nouvelle tonalité dans ${5 - e.cnt % 5}` : ''}</div>`;
    return;
  }
  if (m === 'tech') {
    const k = S.tk, st = k.steps[k.i], t = showT(), up = k.i <= k.top, m0 = st.rh ?? st.lh;
    $('chips').innerHTML = '';
    $('name').textContent = t ? noOct(nameSp(m0)) : '?'; $('name').style.color = st.rh !== null ? RHC : LHC;
    $('meta').innerHTML = `${esc(techName())} · ${HN[S.hands]} · note ${k.i + 1} sur ${k.steps.length}, ${up ? 'en montant' : 'en descendant'}`;
    $('rows').innerHTML = t ? `<div><span>Doigt</span>${[st.rh !== null ? 'droite ' + st.rf : '', st.lh !== null ? 'gauche ' + st.lf : ''].filter(Boolean).join(' · ')}</div><div><span>Suite</span>${k.steps.slice(k.i + 1, k.i + 6).map(x => esc(noOct(nameSp(x.rh ?? x.lh)))).join(' ') || 'fin'}</div>` : '<div>Joue de mémoire, une note après l\'autre.</div>';
    return;
  }
  if (m === 'harmo') {
    const i = S.idx, a = S.hans[i], mn = G.MEL[i] != null ? labm(G.MEL[i], G.R[i]) : '';
    $('chips').innerHTML = G.R.map((c, j) => `<button class="chip${j === i ? ' on' : ''}${S.hans[j] ? ' done' : ''}" style="--c:${MELC}" data-i="${j}">${esc(G.MEL[j] != null ? noOct(labm(G.MEL[j], G.R[j])) : '')} · ${S.hans[j] ? esc(nmc(G.HV[j])) : '?'}</button>`).join(sep);
    $('name').textContent = a ? nmc(G.HV[i]) : '?'; $('name').style.color = a ? COL[G.HV[i].f] : 'var(--ink)';
    $('meta').innerHTML = `Mélodie : <b style="color:${MELC}">${esc(mn)}</b> · ` + (a ? `${G.HV[i].rom} · ${FNAME[G.HV[i].f]}` : 'choisis sur le cadran un accord qui contient cette note');
    $('rows').innerHTML = a ? rowsHTML(G.HV[i], i > 0 && S.hans[i - 1] ? G.HV[i - 1] : null) + `<div><span>Original</span>${esc(nmc(G.R[i]))} (${G.R[i].rom})</div>`
      : '<div>Une note de mélodie appartient à plusieurs accords : chacun lui donne une couleur différente.</div>';
    return;
  }
  const v = view(), sr = showR(), k = sr ? COL[v.f] : 'var(--ink)', sn = showN(), st = showT();
  $('chips').innerHTML = G.R.map((c, i) => `<button class="chip${i === S.idx && !S.pv ? ' on' : ''}${i < S.idx ? ' done' : ''}" style="--c:${sr ? COL[c.f] : 'var(--T)'}" data-i="${i}">${esc(sn ? nmc(c) : sr ? c.rom : i + 1)}${lenTag(c.len)}</button>`).join(sep);
  $('chips').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('name').textContent = sn ? nmc(v) : sr ? v.rom : '?'; $('name').style.color = k;
  if (m === 'solo') {
    const nx = S.ahead ? nextOf() : null, g = (c, x) => pcn(c, x), role = ['tierce', 'septième', 'sixte', 'quinte', 'quarte', 'seconde'], nmOf = (c, pc) => role[{ 2: 0, 6: 1, 5: 2, 4: 3, 3: 4, 1: 5 }[c.tl[c.tones.indexOf(pc)]] ?? 0];
    $('meta').innerHTML = `${v.rom} · <b style="color:${k}">${FNAME[v.f]}</b> · notes de l'accord : ${v.tones.map(p => esc(pcn(v, p))).join(' ')}`;
    $('rows').innerHTML = `<div><span>Vise</span><b>${v.gt.map(x => esc(g(v, x)) + '</b> (' + nmOf(v, x) + ')').join(' ou <b>')} sur le premier temps</div>` + (nx ? `<div><span>Ensuite</span><b>${esc(nmc(nx))}</b> : ${nx.gt.map(x => esc(g(nx, x))).join(' ou ')}</div>` : '');
    return;
  }
  if (!sr) {
    $('meta').innerHTML = `Accord ${S.idx + 1} sur ${G.R.length}, de mémoire · ${esc(getProg().nm)} en ${esc(tname(S.tonic))} ${modeLow()}`;
    $('rows').innerHTML = '<div>Plus aucune aide : joue toute la progression sans rien lire. « Montrer » affiche la réponse.</div>'; return;
  }
  $('meta').innerHTML = (sn ? `${v.rom} · ` : '') + `<b style="color:${k}">${FNAME[v.f]}</b> · ${esc(v.role)}` + (st ? ' · ' + v.tones.map(p => pcn(v, p)).join(' ') : ' · trouve les notes') + (S.pv ? ' · <b>hors progression</b>' : '');
  const nx = S.ahead ? nextOf() : null;
  $('rows').innerHTML = st ? rowsHTML(v, prevOf(), nx)
    : (nx ? `<div><span>Ensuite</span>${nextText(v, nx)}</div>` : '') + `<div>${helpNow() === 'name' ? 'Trouve les notes et la position sans aide.' : helpNow() === 'staff' ? 'Lis les notes sur la portée.' : "Trouve l'accord à partir du degré et de la tonalité (" + esc(tname(S.tonic)) + ' ' + modeLow() + ').'}</div>`;
}
const lenTag = l => !l || l === 1 ? '' : l === 0.5 ? ' ½' : l < 1 ? ` ${Math.max(1, Math.round(l * S.beats))}t` : ' ×' + +l.toFixed(2);
export function drawStatus() {
  const fb = $('fb'), m = S.play;
  if (m === 'listen') { fb.hidden = !S.msg; fb.className = 'toast'; fb.textContent = S.msg; return; }
  const hd = S.hands === 'both' ? '' : ' (' + HN[S.hands] + ')';
  fb.hidden = false; fb.className = 'toast ' + S.fbk;
  let main = S.msg, score = '';
  if (m === 'practice') { const it = G.R[S.idx]; main = main || 'À toi : joue ' + (showR() ? tag(it, S.idx) : 'l\'' + tag(it, S.idx)) + hd; score = `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}` + (G.DR ? ` · Passage ${G.DR.i + 1} sur ${G.DR.q.length}` : S.help === 'auto' ? ` · Aide : ${HELPNM[helpNow()]}` : ''); }
  else if (m === 'rhythm') { const t = S.rg.tot; const w = S.scope === 'full' ? 'le motif complet' : 'chaque accord sur son premier temps'; main = main || (TR.on ? 'Joue ' + w + hd + '.' : `Appuie sur Démarrer : décompte, puis joue ${w}${hd}.`);
    score = (S.rg.last ? S.rg.last + ' ' : '') + `Total : ${t.on} à temps, ${t.late} en retard, ${t.early} en avance, ${t.miss} manqués, ${t.x} en trop.` + (S.ramp ? ` Palier ${S.bpm} BPM : ${S.ladder.good} tour${S.ladder.good > 1 ? 's' : ''} propre${S.ladder.good > 1 ? 's' : ''} sur ${CO.CLEAN}` : ''); }
  else if (m === 'solo') { const t = S.solo; main = main || (TR.on ? 'Improvise. Sur chaque premier temps, pose une note guide.' : 'Appuie sur Démarrer : l\'app accompagne, tu improvises par-dessus.'); score = t && t.n ? `Notes guides sur le temps : ${t.ok} sur ${t.n}` : 'Notes en vert : tierce et septième, celles qui font entendre l\'accord.'; }
  else if (m === 'tech') { main = main || 'À toi : ' + techName() + hd; score = `Sans faute ${S.ok} · À refaire ${S.err} · Série ${S.streak}`; }
  else if (m === 'ear') { main = main || (S.earAns === 'keys' ? 'Rejoue au clavier ce que tu entends.' : 'Quel degré entends-tu ?'); score = (S.ear.pair ? `Paire ${S.ear.pair.map(d => defChord(d).rom).join(' / ')}, encore ${S.ear.left} · ` : '') + `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}`; }
  else { main = main || 'Choisis un accord qui contient la note de mélodie.'; score = `${S.hans.filter(Boolean).length} / ${G.R.length} accords choisis`; }
  fb.innerHTML = `<div>${esc(main)}</div>${S.sub ? `<div class="score">${esc(S.sub)}</div>` : ''}<div class="score">${esc(score)}</div>`;
}
