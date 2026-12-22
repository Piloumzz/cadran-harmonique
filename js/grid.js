// Grilles d'accords en texte : « Dm7 | G7 | Cmaj7 » vers des étapes jouables. Sans DOM.
import { MODES, NAT, Q, accOf, mod12, tonicOf } from './theory.js';

const LETTERS = { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, b: 6 }, SOLF = { do: 0, 're': 1, 'ré': 1, mi: 2, fa: 3, sol: 4, la: 5, si: 6 };
const EXACT = {
  maj: ['', 'maj'], min: ['m'], dim: ['dim', 'o', '°'], aug: ['aug', '+', '#5'], sus4: ['sus4', 'sus'], sus2: ['sus2', '2'], add9: ['add9', 'add2', 'majadd9'],
  maj6: ['6', 'maj6'], m6: ['m6'], maj7: ['maj7'], m7: ['m7'], dom7: ['7', 'dom7'], m7b5: ['m7b5', 'ø', 'ø7', 'h', 'h7', 'mb5b7'], dim7: ['dim7', 'o7', '°7'],
  mmaj7: ['mmaj7', 'm#7'], maj7s5: ['maj7#5', 'maj7+', '+maj7', 'augmaj7'], dom7s5: ['7#5', '7+', '+7', 'aug7', '7b13'], dom7sus4: ['7sus4', '7sus'],
  maj9: ['maj9', 'maj7add9'], m9: ['m9', 'm7add9'], dom9: ['9'], dom13: ['13'], m11: ['m11'], dom7b9: ['7b9'], dom7s9: ['7#9']
};
// Remplacements les plus proches : l'accord garde sa fonction, une couleur est perdue. L'utilisateur est prévenu.
const NEAR = { maj: ['5'], maj6: ['69', '6add9'], m6: ['m69'], min: ['madd9', 'msus4', 'mb6'], maj7: ['maj7#11', 'maj7b5'], maj9: ['maj13', 'maj9#11', 'maj11'], dom7: ['7#11', '7b5'], dom9: ['9#11', '9b5', '9#5'], dom13: ['13#11'], dom7s9: ['7alt', 'alt', '7#9#5', '7#9b13'], dom7b9: ['13b9', '7b9b13', '7b9#5', '7b9b5', '7b9#11'], m11: ['m13'], dom7sus4: ['9sus4', '9sus', '13sus4', '13sus', '11', '7b9sus4', '7sus4b9'] };
const T1 = new Map(Object.entries(EXACT).flatMap(([q, a]) => a.map(x => [x, q]))), T2 = new Map(Object.entries(NEAR).flatMap(([q, a]) => a.map(x => [x, q])));
export function quality(txt) {
  const s = txt.replace(/[()[\]\s]/g, '').replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[−–]/g, '-').replace(/[△Δ]7?/g, 'maj7')
    .replace(/^(min|mi|-)/, 'm').replace(/^(m(?!a))?(?:maj|Maj|MAJ|ma|Ma|MA|M|j)(?!dd)/, '$1maj');
  if (T1.has(s)) return { q: T1.get(s), near: false };
  return T2.has(s) ? { q: T2.get(s), near: true } : null;
}
function root(s, solf) {
  const m = (solf ? /^(do|r[ée]|mi|fa|sol|la|si)([#♯b♭]?)/i : /^([A-Ga-g])([#♯b♭]?)/).exec(s); if (!m) return null;
  if (!solf && !/[A-G]/.test(m[1])) return null;
  const l = (solf ? SOLF : LETTERS)[m[1].toLowerCase()], a = !m[2] ? 0 : /[#♯]/.test(m[2]) ? 1 : -1;
  return { l, pc: mod12(NAT[l] + a), rest: s.slice(m[0].length) };
}
export function chord(tok, solf) {
  let bass = null, s = tok; const k = tok.lastIndexOf('/');
  if (k > 0) { const b = root(tok.slice(k + 1), solf); if (b && !b.rest) { bass = { l: b.l, pc: b.pc }; s = tok.slice(0, k); } }
  const r = root(s, solf), q = r && quality(r.rest);
  return q ? { l: r.l, pc: r.pc, q: q.q, near: q.near, bass } : null;
}

// text : une ligne par phrase, mesures séparées par | ; « [A] » ou « Refrain : » ouvre une partie ; % répète la mesure ; / tient l'accord un temps ; x2 en fin de ligne.
// Renvoie { bars: [{ ch: [{ …accord, beats }] }], sec: [{ nm, bar }], near: [texte], errors: [texte] }.
export function parseGrid(text, { beats = 4, solf = false } = {}) {
  const bars = [], sec = [], near = new Set(), errors = [], lines = String(text).slice(0, 20000).split(/\r?\n/);
  const words = lines.join(' ').split(/[\s|,]+/);
  // « Do » peut aussi se lire D diminué : le moindre Ré, Mi, Fa, Sol, La ou Si lève le doute.
  const S = solf || words.some(w => /^(r[ée]|mi|fa|sol|la|si)([#♯b♭]|$|m|maj|\d|\/)/i.test(w) && !chord(w, false));
  for (const [ln, raw] of lines.entries()) {
    let s = raw.trim(), times = 1; if (!s) continue;
    let m = /^\[([^\]]{1,24})\]\s*:?/.exec(s) || /^([^|:]{1,24}?)\s*:(?!\|)/.exec(s);
    if (m && !(m[0][0] !== '[' && /^\|/.test(s))) { sec.push({ nm: m[1].trim(), bar: bars.length }); s = s.slice(m[0].length).trim(); if (!s) continue; }
    if ((m = /\(?\s*[x×]\s*(\d)\s*\)?\s*$/i.exec(s))) { times = Math.max(1, +m[1]); s = s.slice(0, m.index).trim(); }
    if (/^\|?:/.test(s) && /:\|?$/.test(s)) times = Math.max(2, times);
    s = s.replace(/\|\|+/g, '|').replace(/\|:|:\|/g, '|').replace(/^:|:$/g, '');
    const cells = s.includes('|') ? s.split('|').map(x => x.trim()).filter(Boolean).map(x => x.split(/[\s,]+/)) : s.split(/[\s,]+/).filter(Boolean).map(x => [x]);
    const from = bars.length;
    for (const cell of cells) {
      const where = `ligne ${ln + 1}`, last = bars[bars.length - 1];
      if (cell.length === 1 && /^(%|𝄎|-)$/.test(cell[0])) { if (last) bars.push({ ch: last.ch.map(c => ({ ...c })) }); else errors.push(`${where} : « % » sans mesure avant`); continue; }
      const ch = [];
      for (const w of cell) {
        if (/^[/%.-]$/.test(w)) { const p = ch[ch.length - 1]; if (p) p.n++; continue; }
        if (/^n\.?c\.?$/i.test(w)) { near.add('N.C. (silence) ignoré'); continue; }
        const c = chord(w, S); if (!c) { errors.push(`${where} : « ${w.slice(0, 20)} » non reconnu`); continue; }
        if (c.near) near.add(`${w} joué ${Q[c.q].lb}`);
        ch.push({ l: c.l, pc: c.pc, q: c.q, bass: c.bass, n: 1 });
      }
      if (!ch.length) { if (last) bars.push({ ch: [{ ...last.ch[last.ch.length - 1], beats }] }); continue; }
      const sum = ch.reduce((a, c) => a + c.n, 0);
      if (sum > beats) { errors.push(`${where} : ${sum} temps dans une mesure de ${beats}`); continue; }
      // Temps restants : aux premiers accords d'abord (3 accords à 4 temps : 2 + 1 + 1).
      let rest = beats - sum * Math.floor(beats / sum); const u = Math.floor(beats / sum);
      bars.push({ ch: ch.map(({ n, ...c }) => { const more = Math.min(rest, 1); rest -= more; return { ...c, beats: n * u + more }; }) });
    }
    const line = bars.slice(from); for (let i = 1; i < times; i++) bars.push(...line.map(b => ({ ch: b.ch.map(c => ({ ...c })) })));
  }
  if (sec.length && sec[0].bar > 0) sec.unshift({ nm: 'Début', bar: 0 });
  return { bars, sec: sec.filter((x, i) => x.bar < bars.length && x.bar !== sec[i + 1]?.bar), near: [...near], errors, solf: S };
}

// Tonalité la plus plausible : accords dans la gamme, premier et dernier accord, dominante qui résout.
export function detectKey(bars) {
  const L = bars.flatMap(b => b.ch); let b = null; if (!L.length) return { tonic: 0, mode: 'major' };
  const A = L[0], Z = L[L.length - 1], tones = c => Q[c.q].t.map(([iv]) => mod12(c.pc + iv)), fam = c => Q[c.q].low;
  for (const mode of ['major', 'minor', 'blues']) for (let pc = 0; pc < 12; pc++) {
    const M = MODES[mode], sc = new Set([...M.iv, ...(mode === 'blues' ? [] : M.ex)].map(x => mod12(pc + x))), third = mode === 'minor' ? 1 : 0; let s = 0;
    for (const c of L) s += c.beats * tones(c).filter(x => sc.has(x)).length / Q[c.q].t.length;
    s /= L.reduce((a, c) => a + c.beats, 0);
    if (A.pc === pc && fam(A) === third) s += 0.12; if (Z.pc === pc && fam(Z) === third) s += 0.12;
    if (L.some((c, i) => i < L.length - 1 && c.pc === mod12(pc + 7) && c.q.startsWith('dom') && L[i + 1].pc === pc && fam(L[i + 1]) === third)) s += 0.1;
    // Blues : les accords I et IV sont eux-mêmes des accords de septième.
    if (mode === 'blues') s += A.q.startsWith('dom') && L.some(c => c.pc === mod12(pc + 5) && c.q.startsWith('dom')) && A.pc === pc ? 0.25 : -1;
    if (!b || s > b.s + 1e-9) b = { s, tonic: pc, mode };
  }
  return { tonic: b.tonic, mode: b.mode };
}
// Degré et altération (-1, 0, 1) d'une note, avec la lettre écrite si possible, sinon son enharmonie.
function degree(n, ton, mode) {
  const iv = MODES[mode].iv, alt = d => { const x = mod12(n.pc - ton.pc - iv[d]); return x > 6 ? x - 12 : x; }, d = (n.l - ton.l + 7) % 7;
  if (Math.abs(alt(d)) <= 1) return [d + 1, alt(d)];
  const c = [0, 1, 2, 3, 4, 5, 6].filter(x => Math.abs(alt(x)) <= 1).sort((x, y) => Math.abs(alt(x)) - Math.abs(alt(y)))[0];
  return [c + 1, alt(c)];
}
export function toSteps({ bars, sec }, tonic, mode, beats = 4) {
  const ton = tonicOf(tonic, mode), st = [], at = [], starts = new Set(sec.map(x => x.bar));
  bars.forEach((b, i) => {
    const one = b.ch.length === 1, [d, a] = degree(b.ch[0], ton, mode), p = st[st.length - 1], bs = b.ch[0].bass ? degree(b.ch[0].bass, ton, mode) : null;
    // Même accord plusieurs mesures de suite : une seule étape plus longue, jusqu'à quatre mesures.
    if (one && p && !starts.has(i) && p.one && p.s[4] < 4 && p.s[0] === d && p.s[1] === b.ch[0].q && p.s[2] === a && String(p.s[5] || '') === String(bs || '')) { p.s[4]++; at.push(st.length - 1); return; }
    at.push(st.length);
    for (const c of b.ch) { const [e, x] = degree(c, ton, mode), s = [e, c.q, x, '', c.beats / beats]; if (c.bass) s.push(degree(c.bass, ton, mode)); st.push({ s, one }); }
  });
  return { st: st.map(x => x.s), sec: sec.map(x => ({ nm: x.nm, i: at[x.bar] })) };
}
