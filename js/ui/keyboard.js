// Dessin du clavier.
import { cfg, mod12 } from '../theory.js';
import { partOf } from '../judge.js';
import { $, esc, LHC, RHC, OKC, BADC, OLDC, MELC, S, G, CARRY, labm, noOct } from './state.js';
import { view, nextOf, showT, held } from './round.js';

// ---------- rendu : clavier ----------
const isB = m => [1, 3, 6, 8, 10].includes(mod12(m));
function pctx() {
  if (S.play === 'ear') return { v: S.ear.pos ? S.ear.Q[S.ear.pos - 1] : null, ref: [...G.EAR, ...S.ear.Q], show: true };
  if (S.play === 'tech') {
    const k = S.tk, one = st => ({ rh: st && st.rh !== null ? [st.rh] : [], lh: st && st.lh !== null ? [st.lh] : [], rhf: st ? [st.rf] : [], lhf: st ? [st.lf] : [], sp: k.sp });
    return { v: one(k.steps[k.i]), nx: one(k.steps[k.i + 1]), ref: k.steps.map(one), show: showT(), soft: new Set(k.steps.flatMap(st => [st.rh, st.lh])) };
  }
  if (S.play === 'harmo') return { v: S.hans[S.idx] ? G.HV[S.idx] : null, ref: G.R, show: true, mel: G.MEL[S.idx], spell: G.R[S.idx] };
  if (S.play === 'solo') {
    const c = view(), z = [...Array(29).keys()].map(i => 60 + i), gu = x => ({ rh: x ? z.filter(m => x.gt.includes(mod12(m))) : [], lh: [], rhf: [], lhf: [], sp: x?.sp });
    return { v: gu(c), nx: S.ahead ? gu(nextOf()) : null, ref: [{ rh: [60, 88], lh: [] }], show: true, spell: c,
      col: m => c.gt.includes(mod12(m)) ? OKC : c.tones.includes(mod12(m)) ? '#cdeee5' : c.sc.has(mod12(m)) ? OLDC : BADC, soft2: m => m >= 60 && m <= 88 && c.tones.includes(mod12(m)) };
  }
  return { v: view(), nx: S.ahead ? nextOf() : null, ref: G.R, show: showT() };
}
export function drawPiano(center) {
  if (!G.R.length) return;
  const pv = $('piano'), x = pctx(), v = x.v, H = held(), spell = v || x.spell || G.R[S.idx];
  const validating = S.play === 'practice' || S.play === 'rhythm', hand = validating ? S.hands : 'both', key = S.valid === 'exact' ? m => m : mod12, need = validating ? (p => new Set([...p.lh, ...p.rh].map(key)))(partOf(G.R[S.idx], S.hands)) : S.play === 'tech' ? new Set([...x.v.rh, ...x.v.lh].map(mod12)) : null;
  const nx = x.show && x.nx ? partOf(x.nx, hand) : { rh: [], lh: [] }, ghost = new Map([...nx.lh.map(m => [m, LHC]), ...nx.rh.map(m => [m, RHC])]);
  const all = [...x.ref.flatMap(c => [...c.lh, ...c.rh]), ...(v ? [...v.lh, ...v.rh] : []), ...ghost.keys(), ...H, ...(x.mel != null ? [x.mel] : [])];
  let lo = Math.max(21, Math.min(...all) - 3), hi = Math.min(108, Math.max(...all) + 3);
  while (isB(lo)) lo--; while (isB(hi)) hi++;
  const wh = []; for (let m = lo; m <= hi; m++) if (!isB(m)) wh.push(m);
  const box = $('pscroll'), bw0 = box.clientWidth || 600, cw = Math.max(620, bw0), ch = Math.max(90, box.clientHeight || 160), Hh = 150, ww = Hh * cw / ch / wh.length, bw = ww * 0.6, bh = Hh * 0.62;
  G.lastW = bw0 + 'x' + ch;
  pv.setAttribute('viewBox', `0 0 ${wh.length * ww} ${Hh}`);
  const st = x.show && !!v, lh = new Map(st ? v.lh.map((m, i) => [m, v.lhf[i]]) : []), rh = new Map(st ? v.rh.map((m, i) => [m, v.rhf[i]]) : []);
  const r = Math.min(9, ww * 0.36), fz = r * 1.25;
  const good = m => !validating || need.has(key(m)), aside = { lh: hand === 'rh', rh: hand === 'lh' };
  const info = m => {
    if (H.has(m) && x.col) return { c: x.col(m) };
    if (H.has(m)) return { c: S.play === 'tech' ? (x.soft && [...x.soft].some(y => mod12(y) === mod12(m)) ? OKC : BADC) : good(m) ? OKC : CARRY.has(m) ? OLDC : BADC, f: lh.get(m) || rh.get(m) };
    if (x.mel === m) return { c: MELC };
    if (lh.has(m)) return { c: aside.lh ? (isB(m) ? '#2c3c5c' : '#d3dff5') : LHC, f: aside.lh ? 0 : lh.get(m) };
    if (st && S.play !== 'practice' && v.m2 === m && !rh.has(m)) return { c: aside.rh ? '#e9d5e2' : MELC };
    if (x.soft2 && x.soft2(m) && !rh.has(m)) return { c: isB(m) ? '#1f4a40' : '#cdeee5' };
    if (rh.has(m)) return { c: aside.rh ? (isB(m) ? '#1f4a40' : '#cdeee5') : RHC, f: aside.rh ? 0 : rh.get(m) };
    return null;
  };
  const fing = (cx, y, f) => `<circle cx="${cx}" cy="${y}" r="${r}" fill="#07090d" pointer-events="none"/><text x="${cx}" y="${y + fz * 0.36}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${fz}" font-weight="700" fill="#fff" pointer-events="none">${f}</text>`;
  const nm = (cx, y, m, sz) => S.names ? `<text x="${cx}" y="${y}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${sz}" font-weight="700" fill="#07110d" pointer-events="none">${esc(noOct(labm(m, spell)))}</text>` : '';
  // Accord suivant : contour pointillé sur les touches à préparer, contour plein sur celles à garder.
  const nextMark = (m, xx, w, h) => { const c = ghost.get(m); if (!c) return ''; const keep = lh.has(m) || rh.has(m); return `<rect x="${xx + 2.2}" y="2" width="${w - 4.4}" height="${h - 4.4}" rx="2" fill="none" stroke="${keep ? '#07110d' : isB(m) ? c : c === LHC ? '#2f62c4' : '#12876a'}" stroke-width="1.6"${keep ? '' : ' stroke-dasharray="4 3"'} pointer-events="none"/>`; };
  let s = '';
  wh.forEach((m, i) => {
    const xx = i * ww, o = info(m), cx = xx + ww / 2;
    s += `<rect data-m="${m}" x="${xx + 0.6}" y="0" width="${ww - 1.2}" height="${Hh}" rx="3" fill="${o ? o.c : '#f1f4f8'}"/>` + nextMark(m, xx + 0.6, ww - 1.2, Hh);
    if (o) s += nm(cx, Hh - r * 2 - 10, m, Math.min(11, ww * 0.42)) + (o.f ? fing(cx, Hh - r - 5, o.f) : '');
    else if (m % 12 === 0) s += `<text x="${cx}" y="${Hh - 7}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.min(10, ww * 0.38)}" fill="#8d97a7" pointer-events="none">${cfg.sol ? 'Do' + (m / 12 - 2) : 'C' + (m / 12 - 1)}</text>`;
  });
  for (let m = lo; m <= hi; m++) {
    if (!isB(m)) continue;
    const i = wh.indexOf(m - 1); if (i < 0) continue;
    const xx = (i + 1) * ww - bw / 2, o = info(m), cx = xx + bw / 2;
    s += `<rect data-m="${m}" x="${xx}" y="0" width="${bw}" height="${bh}" rx="2" fill="${o ? o.c : '#151820'}"/>` + nextMark(m, xx, bw, bh);
    if (o) s += nm(cx, bh - r * 2 - 8, m, Math.min(9, bw * 0.5)) + (o.f ? fing(cx, bh - r - 4, o.f) : '');
  }
  pv.innerHTML = s;
  if (center) {
    const sc = $('pscroll'), act = [...(v ? [...v.lh, ...v.rh] : []), ...(x.mel != null ? [x.mel] : [])];
    if (act.length && sc.scrollWidth > sc.clientWidth + 2) {
      const k2 = wh.length * ww, xs = act.map(m => { const i = wh.indexOf(isB(m) ? m - 1 : m); return (i + (isB(m) ? 1 : 0.5)) * ww * cw / k2; });
      sc.scrollLeft = (Math.min(...xs) + Math.max(...xs)) / 2 - sc.clientWidth / 2;
    }
  }
}
