// Théorie : qualités d'accords, modes, orthographe des notes, construction d'un accord sur un degré.
export const cfg = { sol: false };

export const LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const SOLF = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
export const NAT = [0, 2, 4, 5, 7, 9, 11];
export const MAJ = NAT;
export const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const ACC = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' };

// t : [intervalle en demi-tons, décalage de lettre] ; rl : jeu « sans fondamentale »
export const Q = {
  maj:      { cat: 'Triades',    lb: 'majeur',        sym: '',        low: 0, suf: '',        t: [[0,0],[4,2],[7,4]] },
  min:      { cat: 'Triades',    lb: 'mineur',        sym: 'm',       low: 1, suf: '',        t: [[0,0],[3,2],[7,4]] },
  dim:      { cat: 'Triades',    lb: 'diminué',       sym: '°',       low: 1, suf: '°',       t: [[0,0],[3,2],[6,4]] },
  aug:      { cat: 'Triades',    lb: 'augmenté',      sym: '+',       low: 0, suf: '+',       t: [[0,0],[4,2],[8,4]] },
  sus4:     { cat: 'Triades',    lb: 'sus4',          sym: 'sus4',    low: 0, suf: 'sus4',    t: [[0,0],[5,3],[7,4]] },
  sus2:     { cat: 'Triades',    lb: 'sus2',          sym: 'sus2',    low: 0, suf: 'sus2',    t: [[0,0],[2,1],[7,4]] },
  add9:     { cat: 'Triades',    lb: 'add9',          sym: 'add9',    low: 0, suf: 'add9',    t: [[0,0],[4,2],[7,4],[14,1]] },
  maj6:     { cat: 'Septièmes',  lb: '6',             sym: '6',       low: 0, suf: '6',       t: [[0,0],[4,2],[7,4],[9,5]],  rl: [[4,2],[7,4],[9,5],[14,1]] },
  m6:       { cat: 'Septièmes',  lb: 'm6',            sym: 'm6',      low: 1, suf: '6',       t: [[0,0],[3,2],[7,4],[9,5]],  rl: [[3,2],[7,4],[9,5],[14,1]] },
  maj7:     { cat: 'Septièmes',  lb: 'maj7',          sym: 'maj7',    low: 0, suf: 'maj7',    t: [[0,0],[4,2],[7,4],[11,6]], rl: [[4,2],[7,4],[11,6],[14,1]] },
  m7:       { cat: 'Septièmes',  lb: 'm7',            sym: 'm7',      low: 1, suf: '7',       t: [[0,0],[3,2],[7,4],[10,6]], rl: [[3,2],[7,4],[10,6],[14,1]] },
  dom7:     { cat: 'Septièmes',  lb: '7 (dominante)', sym: '7',       low: 0, suf: '7',       t: [[0,0],[4,2],[7,4],[10,6]], rl: [[4,2],[7,4],[10,6],[14,1]] },
  m7b5:     { cat: 'Septièmes',  lb: 'm7♭5 (ø)',      sym: 'm7♭5',    low: 1, suf: 'ø7',      t: [[0,0],[3,2],[6,4],[10,6]], rl: [[3,2],[6,4],[10,6],[12,0]] },
  dim7:     { cat: 'Septièmes',  lb: '°7',            sym: '°7',      low: 1, suf: '°7',      t: [[0,0],[3,2],[6,4],[9,6]],  rl: [[3,2],[6,4],[9,6],[12,0]] },
  mmaj7:    { cat: 'Septièmes',  lb: 'm(maj7)',       sym: 'm(maj7)', low: 1, suf: '(maj7)',  t: [[0,0],[3,2],[7,4],[11,6]], rl: [[3,2],[7,4],[11,6],[14,1]] },
  maj7s5:   { cat: 'Septièmes',  lb: 'maj7♯5',        sym: 'maj7♯5',  low: 0, suf: 'maj7♯5',  t: [[0,0],[4,2],[8,4],[11,6]], rl: [[4,2],[8,4],[11,6],[14,1]] },
  dom7s5:   { cat: 'Septièmes',  lb: '7♯5',           sym: '7♯5',     low: 0, suf: '7♯5',     t: [[0,0],[4,2],[8,4],[10,6]], rl: [[4,2],[8,4],[10,6],[14,1]] },
  dom7sus4: { cat: 'Septièmes',  lb: '7sus4',         sym: '7sus4',   low: 0, suf: '7sus4',   t: [[0,0],[5,3],[7,4],[10,6]], rl: [[5,3],[7,4],[10,6],[14,1]] },
  maj9:     { cat: 'Extensions', lb: 'maj9',          sym: 'maj9',    low: 0, suf: 'maj9',    t: [[0,0],[4,2],[7,4],[11,6],[14,1]], rl: [[4,2],[7,4],[11,6],[14,1]] },
  m9:       { cat: 'Extensions', lb: 'm9',            sym: 'm9',      low: 1, suf: '9',       t: [[0,0],[3,2],[7,4],[10,6],[14,1]], rl: [[3,2],[7,4],[10,6],[14,1]] },
  dom9:     { cat: 'Extensions', lb: '9',             sym: '9',       low: 0, suf: '9',       t: [[0,0],[4,2],[7,4],[10,6],[14,1]], rl: [[4,2],[7,4],[10,6],[14,1]] },
  dom13:    { cat: 'Extensions', lb: '13',            sym: '13',      low: 0, suf: '13',      t: [[0,0],[4,2],[7,4],[10,6],[14,1],[21,5]], rl: [[4,2],[10,6],[14,1],[21,5]] },
  m11:      { cat: 'Extensions', lb: 'm11',           sym: 'm11',     low: 1, suf: '11',      t: [[0,0],[3,2],[7,4],[10,6],[14,1],[17,3]], rl: [[3,2],[10,6],[14,1],[17,3]] },
  dom7b9:   { cat: 'Extensions', lb: '7♭9',           sym: '7♭9',     low: 0, suf: '7♭9',     t: [[0,0],[4,2],[7,4],[10,6],[13,1]], rl: [[4,2],[7,4],[10,6],[13,1]] },
  dom7s9:   { cat: 'Extensions', lb: '7♯9',           sym: '7♯9',     low: 0, suf: '7♯9',     t: [[0,0],[4,2],[7,4],[10,6],[15,1]], rl: [[4,2],[7,4],[10,6],[15,1]] }
};

// sp : table d'orthographe des toniques (0 = côté bémols, 1 = côté dièses)
export const MODES = {
  major:   { nm: 'Majeur',            iv: [0,2,4,5,7,9,11], ex: [],     def: ['maj7','m7','m7','maj7','dom7','m7','m7b5'],   fn: 'TSTSDTD', ro: ['repos','départ','tonique faible','départ','tension','relatif mineur','tension'], sp: 0 },
  minor:   { nm: 'Mineur',            iv: [0,2,3,5,7,8,10], ex: [11],   def: ['m7','m7b5','maj7','m7','dom7','maj7','dom7'],   fn: 'TSTSDSS', ro: ['repos','départ','relatif majeur','départ','tension','départ','sous-tonique'], sp: 1 },
  melmin:  { nm: 'Mineur mélodique',  iv: [0,2,3,5,7,9,11], ex: [],     def: ['mmaj7','m7','maj7s5','dom7','dom7','m7b5','m7b5'], fn: 'TSTSDDD', ro: ['repos','départ','instable','couleur (lydien ♭7)','tension','instable','tension'], sp: 1 },
  dorian:  { nm: 'Dorien',            iv: [0,2,3,5,7,9,10], ex: [],     def: ['m7','m7','maj7','dom7','m7','m7b5','maj7'],     fn: 'TSTSDDS', ro: ['repos','porte la 6te majeure','relatif','couleur dorienne','tension faible','tension','sous-tonique'], sp: 1 },
  phryg:   { nm: 'Phrygien',          iv: [0,1,3,5,7,8,10], ex: [],     def: ['m7','maj7','dom7','m7','m7b5','maj7','m7'],     fn: 'TSTSDSS', ro: ['repos','couleur phrygienne (♭2)','relatif','départ','instable','départ','sous-tonique'], sp: 1 },
  lydian:  { nm: 'Lydien',            iv: [0,2,4,6,7,9,11], ex: [],     def: ['maj7','dom7','m7','m7b5','maj7','m7','m7'],     fn: 'TSTDDTS', ro: ['repos','couleur lydienne (♯4)','tonique faible','instable','tension faible','relatif','tonique faible'], sp: 0 },
  mixo:    { nm: 'Mixolydien',        iv: [0,2,4,5,7,9,10], ex: [],     def: ['dom7','m7','m7b5','maj7','m7','m7','maj7'],     fn: 'TSDSDTS', ro: ['repos','départ','tension','départ','tension faible','relatif','couleur mixolydienne'], sp: 0 },
  blues:   { nm: 'Blues',             iv: [0,2,4,5,7,9,10], ex: [3,11], def: ['dom7','m7','m7b5','dom7','dom7','m7','maj7'],   fn: 'TSDSDTS', ro: ['repos (I7)','départ','tension','départ (IV7)','tension (V7)','relatif','sous-tonique'], sp: 0 }
};

export const SPT = [
  [[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[5,-1],[5,0],[6,-1],[6,0]],
  [[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[6,-1],[6,0]]
];
export const FNAME = { T: 'tonique', S: 'sous-dominante', D: 'dominante', X: 'hors gamme' };
export const COL = { T: '#5fe3c2', S: '#6f9dff', D: '#ffb547', X: '#c68cff' };

export const mod12 = m => ((m % 12) + 12) % 12;
export const accOf = (l, pc) => { const d = mod12(pc - NAT[l]); return d > 6 ? d - 12 : d; };
export const nmL = (l, a) => (cfg.sol ? SOLF[l] : LET[l]) + (ACC[a] ?? '');
export const tonicOf = (pc, mode) => ({ l: SPT[MODES[mode].sp][pc][0], pc });
export function tonicName(pc, mode) { const t = tonicOf(pc, mode); return nmL(t.l, accOf(t.l, pc)); }
const octOf = (m, a) => Math.floor((m - a) / 12) - 1 - (cfg.sol ? 1 : 0);
export function genName(m, mode) { const [l, a] = SPT[MODES[mode].sp][mod12(m)]; return nmL(l, a) + octOf(m, a); }
export function lab(m, it, mode) {
  const t = it && it.sp.get(mod12(m));
  return t ? nmL(t.l, t.a) + octOf(m, t.a) : genName(m, mode);
}
export function pcName(it, pc, mode) {
  const t = it.sp.get(pc);
  return t ? nmL(t.l, t.a) : genName(pc + 60, mode).replace(/-?\d+$/, '');
}
export const cname = (it, mode) => pcName(it, it.root, mode) + (cfg.sol && Q[it.q].sym ? ' ' : '') + Q[it.q].sym + (it.bp === null || it.bp === undefined ? '' : '/' + pcName(it, it.bp, mode));

// Construit l'accord d'une étape [degré, qualité, altération, note, durée, basse] dans un mode et une tonalité.
// basse : [degré, altération] pour un accord renversé ou une basse étrangère (C/E), sinon la fondamentale.
export function mk(md, ton, [d, q, alt = 0, note = '', len = 1, bs]) {
  const M = MODES[md], qd = Q[q], rl = (ton.l + d - 1) % 7, rp = mod12(ton.pc + M.iv[d - 1] + alt), sp = new Map();
  const tone = ([iv, lo]) => { const pc = mod12(rp + iv), l = (rl + lo) % 7; if (!sp.has(pc)) sp.set(pc, { l, a: accOf(l, pc) }); return pc; };
  const tones = qd.t.map(tone), tl = qd.t.map(x => x[1]);
  let rlp = qd.rl ? qd.rl.map(tone) : null, bp = null;
  const third = qd.t.find(x => x[1] === 2) || qd.t[1];
  const top = qd.t.find(x => x[1] === 6) || qd.t.find(x => x[1] === 5) || qd.t[2];
  const gt = [third, top].map(tone);
  let sh = gt;
  let close = tones.slice();
  if (close.length > 4) {
    close = close.slice(1);
    if (close.length > 4) { const i = tl.slice(1).indexOf(4); if (i >= 0) close.splice(i, 1); }
  }
  if (bs) {
    const l = (ton.l + bs[0] - 1) % 7, pc = mod12(ton.pc + M.iv[bs[0] - 1] + (bs[1] || 0));
    // La main gauche tient la basse : la fondamentale passe à droite.
    if (pc !== rp) {
      bp = pc; if (!sp.has(pc)) sp.set(pc, { l, a: accOf(l, pc) });
      sh = [rp, ...gt]; rlp = null;
      if (tones.length > 4) close = [rp, ...gt, tones[tones.length - 1]];
    }
  }
  const sc = new Set([...M.iv, ...M.ex].map(v => mod12(ton.pc + v)));
  const dia = tones.every(p => sc.has(p));
  let rd = M.iv[d - 1] + alt - MAJ[d - 1]; rd = mod12(rd + 6) - 6;
  const r = ROM[d - 1];
  return {
    d, q, alt, root: rp, tones, tl, close, sp, rlp, sh, gt, sc, bp, len,
    rom: (rd < 0 ? '♭'.repeat(-rd) : rd > 0 ? '♯'.repeat(rd) : '') + (qd.low ? r.toLowerCase() : r) + qd.suf + (bp === null ? '' : '/' + (bs[1] < 0 ? '♭' : bs[1] > 0 ? '♯' : '') + bs[0]),
    f: dia ? M.fn[d - 1] : 'X',
    role: note || (dia ? M.ro[d - 1] : 'emprunt'),
    step: bp === null ? [d, q, alt, note, len] : [d, q, alt, note, len, bs]
  };
}
