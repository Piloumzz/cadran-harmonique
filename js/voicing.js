// Voicings, conduite des voix, doigtés et motifs rythmiques.
import { mod12 } from './theory.js';

export const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const isBk = m => [1, 3, 6, 8, 10].includes(mod12(m));

// Toutes les positions serrées (chaque renversement) d'un ensemble de classes de hauteur, note basse dans [lo, hi].
export function stacks(pcs, lo, hi) {
  const u = [...new Set(pcs)].sort((a, b) => mod12(a - pcs[0]) - mod12(b - pcs[0])), out = [];
  for (let i = 0; i < u.length; i++) {
    const o = [...u.slice(i), ...u.slice(0, i)];
    for (let s = lo; s <= hi; s++) {
      if (mod12(s) !== o[0]) continue;
      const v = [s];
      for (let j = 1; j < o.length; j++) { let n = v[j - 1] + 1; while (mod12(n) !== o[j]) n++; v.push(n); }
      out.push(v);
    }
  }
  return out;
}
export function cost(p, v, cen) {
  if (!p) return Math.abs(mean(v) - cen);
  let c = 0;
  for (const x of v) c += Math.min(...p.map(y => Math.abs(x - y)));
  for (const y of p) c += Math.min(...v.map(x => Math.abs(x - y)));
  return c + 0.3 * Math.abs(mean(v) - cen);
}
export function best(prev, pcs, lo, hi, cen, flt) {
  let c = stacks(pcs, lo, hi);
  if (flt) { const f = c.filter(flt); if (f.length) c = f; }
  return c.reduce((b, v) => { const k = cost(prev, v, cen); return k < b[0] ? [k, v] : b; }, [1e9, null])[1];
}
export function bassOf(prev, pc) {
  const ref = prev ?? 41; let b = null;
  for (let m = 34; m <= 50; m++) if (mod12(m) === pc && (b === null || Math.abs(m - ref) < Math.abs(b - ref))) b = m;
  return b;
}

// Quinte réelle de l'accord en demi-tons : diminuée (6), juste (7) ou augmentée (8).
export const fifthOf = c => { const i = c.tl.indexOf(4); return i < 0 ? 7 : mod12(c.tones[i] - c.root); };
// Avec une basse imposée (C/E) : la note de l'accord la plus stable au-dessus d'elle.
const overBass = c => (c.bp ?? null) === null ? fifthOf(c) : [7, 8, 6, 9, 5, 4, 3, 10].find(i => c.tones.includes(mod12(c.bp + i))) ?? 7;
// Drop 2 : la note descendue doit tenir sous la main gauche avec la basse, sans frotter contre elle (au moins une tierce, ou l'octave).
const dropFits = (note, root, span) => { const d = mod12(note - root); return d === 0 || d >= 3 || d + 12 <= span; };
function dropBass(prev, note, root, span) {
  const ref = prev ?? 41; let b = null;
  for (let m = note - span; m <= note; m++) if (mod12(m) === root && (m === note || note - m >= 3) && (b === null || Math.abs(m - ref) < Math.abs(b - ref))) b = m;
  return b;
}

// o = { voicing, lh, inv, span } ; span : écart maximal de la main gauche en demi-tons (12 = octave)
export function voiceChord(c, prev, o) {
  if (o.voicing === 'mel') return voiceMelody(c, prev);
  const br = c.bp ?? c.root;
  const st = o.lh === 'stride', lo = st ? 60 : 55, hi = lo + 12, cen = lo + 10, span = Math.max(12, +o.span || 12);
  // En stride, la main gauche saute déjà entre la basse et l'accord : elle ne peut pas tenir une note de plus.
  const open = o.voicing === 'open' && !st, fits = v => v.length >= 3 && dropFits(v[v.length - 2], br, span);
  const set = o.voicing === 'shell' ? c.sh : (o.voicing === 'rootless' && c.rlp) ? c.rlp : c.close;
  const inv = o.inv !== undefined && o.inv !== 'auto' && (o.voicing === 'close' || o.voicing === 'open') ? +o.inv : null;
  const flt = inv === null ? null : v => mod12(v[0]) === c.close[Math.min(inv, c.close.length - 1)];
  const both = open && flt && stacks(set, lo, hi).some(v => flt(v) && fits(v)) ? v => flt(v) && fits(v) : flt;
  const core = best(prev ? prev.core : null, set, lo, hi, cen, open ? both || fits : flt);
  const rh = core.slice(); let drop = [];
  if (open && fits(rh)) { const k = rh.length - 2; drop = [rh[k] - 12]; rh.splice(k, 1); }
  const pb = prev ? prev.bass : null, b = drop.length ? dropBass(pb, drop[0], br, span) : bassOf(pb, br);
  let mid = [];
  if (st) {
    const j3 = c.tl.indexOf(2) >= 0 ? c.tl.indexOf(2) : 1, j7 = c.tl.indexOf(6) >= 0 ? c.tl.indexOf(6) : 2;
    mid = best(prev && prev.mid.length ? prev.mid : null, [c.tones[j3], c.tones[j7]], 47, 58, 53);
  }
  const f5 = b + overBass(c), oc = b + 12, top = rh[0], octOK = oc < top - 1 && !drop.some(m => m !== oc && Math.abs(m - oc) < 3), o2 = octOK ? oc : b;
  const show = o.lh === 'oct' ? (octOK ? [b, oc] : [b])
    : (o.lh === 'fifth' || o.lh === 'alt') ? [b, f5]
    : o.lh === 'arp' ? (octOK ? [b, f5, oc] : [b, f5])
    : [b, ...mid];
  drop = drop.filter(m => m > b);
  const lh = [...new Set([...show, ...drop])].filter(m => !rh.includes(m)).sort((x, y) => x - y);
  return { ...c, core, rh, bass: b, f5, mid, o2, show, drop, lh, rhf: [], lhf: [] };
}

// Mélodie à droite, accord à gauche. La mélodie suit les notes guides (tierce, septième) et bouge le moins possible.
function voiceMelody(c, prev) {
  const slash = (c.bp ?? null) !== null, set = slash && !c.close.includes(c.bp) ? [c.bp, ...c.sh] : c.close;
  const core = best(prev ? prev.core : null, set, 43, 55, 53, slash ? v => mod12(v[0]) === c.bp : null), top = core[core.length - 1], ref = prev ? prev.rh[0] : 76;
  let m1 = null, bc = Infinity;
  for (let m = Math.max(67, top + 2); m <= 82; m++) {
    const pc = mod12(m); if (pc === c.root || !c.tones.includes(pc)) continue;
    const k = Math.abs(m - ref) + (m === ref ? 2.5 : 0) + (c.gt.includes(pc) ? 0 : 1); if (k < bc) { bc = k; m1 = m; }
  }
  return { ...c, core, rh: [m1], bass: core[0], f5: core[0] + 7, mid: [], o2: core[0], show: core, drop: [], lh: core, hold: true, m2: null, rhf: [], lhf: [] };
}
// Deuxième note de chaque accord : un pas de gamme vers la note suivante, ou une autre note de l'accord si la mélodie ne bouge pas assez.
export function passing(list) {
  list.forEach((x, i) => {
    if (!x.hold) return;
    const a = x.rh[0], n = list[(i + 1) % list.length].rh[0], up = n >= a, low = x.lh[x.lh.length - 1];
    const near = [...Array(9)].map((_, k) => n + (up ? -1 : 1) * (k + 1)).find(m => Math.abs(m - n) <= 2 && m !== a && x.sc.has(mod12(m)));
    const alt = [3, 4, 5, -3, -4, -5, 2, -2].map(k => a + k).find(m => m > low + 1 && m <= 84 && x.tones.includes(mod12(m)));
    x.m2 = Math.abs(n - a) >= 3 && near !== undefined ? near : alt ?? near ?? null;
  });
  return list;
}

// Doigtés : coût statique de chaque combinaison, puis Viterbi sur l'enchaînement.
const SPAN = [[], [0, 0, 4, 7, 9, 12], [0, 0, 0, 3, 5, 8], [0, 0, 0, 0, 3, 5], [0, 0, 0, 0, 0, 3]];
const OFF = [0, 0, 2, 4, 5, 7];
const COMB = {};
function combos(n) {
  if (COMB[n]) return COMB[n];
  const out = [], rec = (s, a) => { if (a.length === n) { out.push(a); return; } for (let f = s; f <= 5; f++) rec(f + 1, [...a, f]); };
  rec(1, []);
  return (COMB[n] = out);
}
export function handCost(notes, fs, lh) {
  let c = 0; const n = notes.length;
  for (let i = 0; i < n - 1; i++) {
    const d = notes[i + 1] - notes[i], a = Math.min(fs[i], fs[i + 1]), b = Math.max(fs[i], fs[i + 1]);
    const over = d - SPAN[a][b], gap = b - a - 1;
    if (over > 0) c += over * 2.5;
    if (d < gap) c += (gap - d) * 0.8;
  }
  notes.forEach((m, i) => { if (fs[i] === 1 && isBk(m)) c += 1.5; if (fs[i] === 5 && isBk(m)) c += 0.5; });
  if (n >= 2) {
    const span = notes[n - 1] - notes[0], outer = lh ? fs[0] : fs[n - 1], inner = lh ? fs[n - 1] : fs[0];
    if (inner !== 1) c += 0.8;
    if (n >= 3 && span >= 7 && outer !== 5) c += 0.6;
    if (n === 2 && span >= 5 && outer !== 5) c += 0.5;
  }
  return c;
}
const anchor = (notes, fs, lh) => mean(notes.map((m, i) => lh ? m + OFF[fs[i]] : m - OFF[fs[i]]));
function transCost(pn, pf, notes, fs, lh) {
  let c = 0;
  notes.forEach((m, i) => { const j = pn.indexOf(m); if (j >= 0 && pf[j] !== fs[i]) c += 1.2; });
  return c + 0.12 * Math.abs(anchor(notes, fs, lh) - anchor(pn, pf, lh));
}
// list : tableaux de notes ascendantes ; lh : main gauche (doigts décroissants)
export function fingerSeq(list, lh) {
  if (!list.length) return [];
  const opts = list.map(ns => {
    const n = Math.min(ns.length, 5);
    if (!n) return [{ f: [], c: 0 }];
    let cs = combos(n);
    if (lh) cs = cs.map(f => [...f].reverse());
    return cs.map(f => ({ f, c: handCost(ns, f, lh) }));
  });
  let dp = opts[0].map(o => ({ c: o.c, back: -1 }));
  const backs = [dp];
  for (let i = 1; i < list.length; i++) {
    dp = opts[i].map(o => {
      let bi = 0, bc = Infinity;
      opts[i - 1].forEach((po, j) => { const c = dp[j].c + (po.f.length && o.f.length ? transCost(list[i - 1], po.f, list[i], o.f, lh) : 0); if (c < bc) { bc = c; bi = j; } });
      return { c: bc + o.c, back: bi };
    });
    backs.push(dp);
  }
  let k = dp.reduce((b, x, i) => x.c < dp[b].c ? i : b, 0);
  const res = [];
  for (let i = list.length - 1; i >= 0; i--) { res[i] = opts[i][k].f; k = backs[i][k].back; }
  return res;
}
export function strideFingers(x) {
  const mid = x.lh.filter(m => m !== x.bass);
  return x.lh.map(m => m === x.bass ? 5 : mid.length === 2 ? (m === mid[0] ? (mid[1] - mid[0] > 4 ? 3 : 2) : 1) : 1);
}

// Motifs : [pas de départ (en croches), notes, durée en croches]
export function lhHits(it, steps, o) {
  const b = it.bass, f5 = it.f5, h = [], nr = m => !it.rh.includes(m);
  if (it.hold || o.lh === 'oct' || o.lh === 'fifth') { h.push([0, it.lh, steps]); return h; }
  if (it.drop.length) h.push([0, it.drop, steps]);
  const unit = o.eighths ? 1 : 2;
  for (let s = 0, i = 0; s < steps; s += unit, i++) {
    const n = o.lh === 'alt' ? [i % 2 ? f5 : b] : o.lh === 'arp' ? [[b, f5, it.o2, f5][i % 4]] : (i % 2 ? it.mid : [b]);
    h.push([s, n.filter(nr), unit]);
  }
  return h;
}
export function rhHits(it, steps, o) {
  if (it.hold) { const h = 2 * Math.ceil(steps / 4); return it.m2 && steps >= 4 ? [[0, it.rh, h], [h, [it.m2], steps - h]] : [[0, it.rh, steps]]; }
  if (o.rhr === 'charl') {
    const h = [];
    for (let s = 0; s < steps; s += 8) { h.push([s, it.rh, Math.min(3, steps - s)]); if (s + 3 < steps) h.push([s + 3, it.rh, Math.min(5, steps - s - 3)]); }
    return h;
  }
  if (o.rhr === 'pump') {
    const h = [];
    for (let s = 0; s < steps; s += 4) if (s + 2 < steps) h.push([s + 2, it.rh, 2]);
    return h.length ? h : [[0, it.rh, steps]];
  }
  return [[0, it.rh, steps]];
}
// Pédale : enfoncée à chaque accord et changée juste après le suivant, chaque note sonne donc jusqu'au bout de l'accord.
// Pas de pédale sur les rythmes piqués (charleston, pompe, stride) : elle les noierait.
export const pedalled = o => !!o.sus && o.voicing !== 'mel' && o.rhr === 'hold' && o.lh !== 'stride';
export const sustain = (hits, steps) => hits.map(([s, n]) => [s, n, steps - s]);

export function posLabel(it, o) {
  const DN = { 0: 'fondamentale', 1: it.q === 'sus2' ? 'seconde' : 'neuvième', 2: 'tierce', 3: it.q.includes('sus4') ? 'quarte' : 'onzième', 4: 'quinte', 5: it.tones.length > 4 ? 'treizième' : 'sixte', 6: 'septième' };
  const nameOf = m => { const j = it.tones.indexOf(mod12(m)); return j >= 0 ? DN[it.tl[j]] : ''; };
  if (it.hold) return `mélodie : ${nameOf(it.rh[0])} à droite ; accord complet à gauche, ${nameOf(it.lh[0]) || 'basse étrangère'} en bas`;
  if (o.voicing === 'shell') return 'shell : ' + it.rh.map(nameOf).join(' + ') + ' à droite, fondamentale à gauche';
  if (o.voicing === 'rootless' && it.rlp) {
    const low = nameOf(it.rh[0]);
    return 'sans fondamentale, ' + low + ' en bas' + (low === 'tierce' ? ' (forme A)' : low === 'septième' ? ' (forme B)' : '');
  }
  const low = it.core[0], j = it.tones.indexOf(mod12(low));
  if (it.tones.length > 4) return '4 sons sans fondamentale (elle est à gauche), ' + nameOf(low) + ' en bas';
  const nm = ['état fondamental', '1er renversement', '2e renversement', '3e renversement'][j] || '';
  return (it.drop.length || o.voicing === 'open' && it.rh.length < it.core.length ? 'drop 2, à partir du ' : '') + nm + (o.voicing === 'rootless' ? ' (triade : voicing serré)' : '');
}
