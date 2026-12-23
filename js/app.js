// Interface : état, rendu du cadran et du clavier, modes Écouter / Jouer / En rythme / Technique / Oreille / Harmoniser, transport.
import { cfg, ROM, Q, MODES, FNAME, COL, mod12, tonicOf, tonicName, lab, pcName, cname, mk } from './theory.js';
import { voiceChord, fingerSeq, strideFingers, lhHits, rhHits, posLabel, pedalled, sustain } from './voicing.js';
import { P, LV, PRESETS } from './data.js';
import * as AU from './audio.js';
import * as CO from './coach.js';
import { judge, partOf, legato, expected, matchHit, grade as gradeOf, tolOf, beatName } from './judge.js';
import { EXOS, buildRun, signature, staffPos } from './technique.js';
import { staffSVG } from './staff.js';
import { Spring, loop, springEase, anim, rise, thumb, still } from './motion.js';
import { refract } from './glass.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LHC = '#7aa8ff', RHC = '#5fe3c2', OKC = '#ffd35c', BADC = '#ff5d6c', OLDC = '#9aa5b5', MELC = '#ff8fd0', INK = '#f1f4f9';
const KB = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
const PLAY = ['listen', 'practice', 'rhythm', 'tech', 'ear', 'harmo'];
const GROUPS = [...LV, 'Mes progressions'];

const S0 = { mode: 'major', tonic: 0, prog: 'walk', idx: 0, bpm: 70, beats: 4, arp: false, loop: true, names: true, metro: true, countin: true,
  voicing: 'close', inv: 'auto', lh: 'oct', sol: false, play: 'listen', help: 'all', valid: 'notes', hands: 'both', ahead: true, staff: false, ramp: true, scope: 'full', exo: 'scale', oct: '1', earLen: '1', earMove: true, earInv: true, rndKey: false, weak: true,
  sound: 'grand', vol: 80, glass: 42, room: 'salon', sus: true, eighths: false, swing: false, rhr: 'hold', echo: false, lat: 0, acc: false, earPool: 'dia', earCad: true };
const S = { ...S0, pv: null, build: false, prevProg: null, reveal: false, lock: false, tried: false, missed: false, fresh: false, nt: null, sub: '', prevPlayed: [], ladder: { good: 0, bad: 0 }, sess: null, ok: 0, err: 0, streak: 0,
  del: null, sdel: false, msg: '', fbk: '', tShown: 0, pedal: false, horig: false, xio: null, melKey: '', hans: [],
  rg: { last: '', tour: null, tot: null }, ear: { Q: [], pos: 0, ans: false, res: [], last: 0, cnt: 0 }, tk: null };
let R = [], EAR = [], HV = [], MEL = [], lastW = 0, DRAFT = null, CUSTOM = [], STATS = {}, DAYS = {}, MIDIA = null, ADV = null, EV = [], KOCT = 0;
const MID = new Set(), KBH = new Set(), LATCH = new Set(), TO = new Set(), HITS = new Map(), CARRY = new Set(), KDOWN = new Map();
const TR = { on: false, iv: null, next: 0, step: 0, ci: 0, count: 0, total: 0, done: false, bus: null, L: [], bpm: 70, ton: 0 };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const zero = () => ({ on: 0, late: 0, early: 0, miss: 0, x: 0 });
S.rg.tour = zero(); S.rg.tot = zero();

// ---------- raccourcis théorie ----------
const ton = () => tonicOf(S.tonic, S.mode);
const nmc = it => cname(it, S.mode);
const labm = (m, it) => lab(m, it, S.mode);
const pcn = (it, pc) => pcName(it, pc, S.mode);
const tname = pc => tonicName(pc, S.mode);
const modeLow = () => MODES[S.mode].nm.toLowerCase();
const defChord = d => mk(S.mode, ton(), [d, MODES[S.mode].def[d - 1]]);
const VO = () => ({ voicing: S.voicing, lh: S.lh, inv: 'auto', eighths: S.eighths, rhr: S.rhr });
const chordBeats = it => Math.max(1, Math.round(S.beats * (it.len || 1)));
const noOct = s => s.replace(/-?\d+$/, '');

// ---------- progressions perso ----------
function validSteps(st) {
  return Array.isArray(st) && st.length > 0 && st.length <= 24 && st.every(s => Array.isArray(s) && Number.isInteger(s[0]) && s[0] >= 1 && s[0] <= 7 && CO.isQual(s[1])
    && [-1, 0, 1].includes(s[2] ?? 0) && (s[4] === undefined || [0.5, 1, 2].includes(s[4])));
}
const normSteps = st => st.map(s => [s[0], s[1], s[2] || 0, String(s[3] || '').slice(0, 40), s[4] || 1]);
const normCustom = p => ({ id: p.id, mode: p.mode, lv: 'Mes progressions', nm: String(p.nm || 'Ma progression').slice(0, 60), st: normSteps(p.st),
  why: 'Progression créée par toi.', tip: 'Teste-la avec plusieurs voicings, puis en mode Jouer.', custom: 1 });
CUSTOM = store.get('cadran.custom', []);
CUSTOM = Array.isArray(CUSTOM) ? CUSTOM.filter(p => p && typeof p.id === 'string' && CO.isMode(p.mode) && validSteps(p.st)).map(normCustom) : [];
const saveCustom = () => store.set('cadran.custom', CUSTOM.map(({ id, mode, nm, st }) => ({ id, mode, nm, st })));
const allP = () => [...P, ...CUSTOM];
const firstOf = m => P.find(p => p.mode === m) || P[0];
const getProg = () => (S.prog === '__draft' && DRAFT) ? DRAFT : allP().find(p => p.id === S.prog) || firstOf(S.mode);

// ---------- statistiques ----------
STATS = CO.cleanStats(store.get('cadran.stats', {}));
DAYS = CO.cleanDays(store.get('cadran.days', {}));
function stat(key, ok, ms) {
  STATS[key] = CO.addStat(STATS[key], ok, ms, Date.now());
  DAYS = CO.addDay(DAYS, CO.dayKey(new Date()), ok);
  if (S.sess) { S.sess.n++; if (ok) S.sess.ok++; }
  store.set('cadran.stats', STATS); store.set('cadran.days', DAYS);
}
// Mains séparées : résultats comptés à part (p = deux mains, pd = droite, pg = gauche).
const HK = { both: '', rh: 'd', lh: 'g' };
const kP = (t = S.tonic) => `p${HK[S.hands]}|${S.mode}|${S.prog}|${t}`;
const kR = (t = S.tonic) => `r${HK[S.hands]}|${S.mode}|${S.prog}|${t}`;
const kL = (t = S.tonic) => `l|${S.mode}|${S.prog}|${t}`;
const kT = (t = S.tonic) => `t${HK[S.hands]}|${S.mode}|${S.exo}|${t}`;
const randTonic = () => { let p; do p = Math.floor(Math.random() * 12); while (p === S.tonic); return p; };
function pickTonic() {
  if (!S.weak) return randTonic();
  const k = S.play === 'rhythm' ? kR : S.play === 'tech' ? kT : kP, now = Date.now();
  return CO.pickWeighted([...Array(12).keys()].map(t => t === S.tonic ? 0 : CO.weight(STATS[k(t)], now)));
}
// Avec « Nouvelle tonalité à chaque tour », la suivante est tirée d'avance pour pouvoir la montrer.
const nextTon = () => S.nt ?? (S.nt = pickTonic());

// ---------- voicings ----------
function voiceAll(chords, lead = true) {
  if (!chords.length) return [];
  let prev = null, res = [];
  for (let p = 0; p < (lead ? 2 : 1); p++) res = chords.map((c, i) => { const v = voiceChord(c, lead ? prev : null, { ...VO(), inv: i === 0 ? S.inv : 'auto' }); prev = v; return v; });
  if (lead) {
    const rf = fingerSeq(res.map(x => x.rh), false), lf = S.lh === 'stride' ? res.map(strideFingers) : fingerSeq(res.map(x => x.lh), true);
    res.forEach((x, i) => { x.rhf = rf[i]; x.lhf = lf[i]; });
  } else res.forEach(fingerOne);
  return res;
}
function fingerOne(x) { x.rhf = fingerSeq([x.rh], false)[0]; x.lhf = S.lh === 'stride' ? strideFingers(x) : fingerSeq([x.lh], true)[0]; return x; }
const voiceOne = (c, prev) => fingerOne(voiceChord(c, prev, VO()));

const progList = t => voiceAll(getProg().st.map(s => mk(S.mode, tonicOf(t, S.mode), s)));
function rebuild(reset) {
  S.pv = null; S.nt = null;
  R = progList(S.tonic);
  if (reset) S.idx = 0;
  S.idx = Math.min(S.idx, R.length - 1);
  LATCH.clear(); S.msg = ''; S.fbk = ''; attempt([]);
  if (S.play === 'ear') buildEar();
  if (S.play === 'tech') buildTech();
  if (S.play === 'harmo') { const k = `${S.mode}|${S.prog}|${S.tonic}|${R.length}`; if (reset || k !== S.melKey) newMelody(); else hvBuild(); }
  S.tShown = performance.now();
}
const view = () => S.pv || R[S.idx];
const prevOf = () => S.pv ? R[S.idx] : S.idx > 0 ? R[S.idx - 1] : (S.loop && R.length > 1 ? R[R.length - 1] : null);
let NX = { k: '', L: [] };
function nextRound() { const t = nextTon(), k = [t, S.mode, S.prog, S.voicing, S.inv, S.lh, R.length].join(); if (NX.k !== k) NX = { k, L: progList(t) }; return NX.L; }
function nextOf() {
  if (S.pv || S.build || !['listen', 'practice', 'rhythm'].includes(S.play) || !R.length) return null;
  if (S.idx < R.length - 1) return R[S.idx + 1];
  return S.rndKey ? nextRound()[0] : S.loop && R.length > 1 ? R[0] : null;
}
const showT = () => S.help === 'all' || S.reveal || !['practice', 'rhythm', 'tech'].includes(S.play);
const showN = () => !['roman', 'staff'].includes(S.help) || S.reveal || !['practice', 'rhythm'].includes(S.play);
const held = () => new Set([...MID, ...KBH, ...LATCH]);
const jo = () => ({ valid: S.valid, hands: S.hands, hits: new Set(HITS.keys()), carry: CARRY });
// Nouvel accord à trouver : les touches encore tenues viennent de l'accord d'avant, elles ne comptent pas comme des fautes.
function attempt(played) {
  clearTimeout(ADV); ADV = null;
  Object.assign(S, { lock: false, reveal: false, tried: false, missed: false, fresh: false, sub: '', prevPlayed: played });
  CARRY.clear(); held().forEach(m => CARRY.add(m)); HITS.clear();
  S.tShown = performance.now();
}

// ---------- oreille & harmonisation ----------
function buildEar() {
  let pool;
  if (S.earPool === 'prog') { const seen = new Set(); pool = R.filter(c => { const k = c.d + c.q + c.alt; if (seen.has(k)) return false; seen.add(k); return true; }).map(c => mk(S.mode, ton(), c.step)); }
  else pool = [1, 2, 3, 4, 5, 6, 7].map(defChord);
  EAR = voiceAll(pool, false);
  pickEar();
}
const rnd = n => Math.floor(Math.random() * n);
function earVoice(list) {
  if (list.length > 1) return voiceAll(list);
  const c = list[0], inv = S.earInv && S.voicing !== 'shell' ? rnd(c.close.length) : 'auto';
  const v = voiceChord(c, null, { ...VO(), voicing: S.voicing === 'open' ? 'open' : S.earInv && S.voicing !== 'shell' ? 'close' : S.voicing, inv });
  if (S.earInv && rnd(2)) { v.rh = v.rh.map(m => m + 12); }
  return [fingerOne(v)];
}
function pickEar() {
  const n = +S.earLen; let list;
  if (S.earPool === 'prog') {
    if (n === 1) { let i; do i = rnd(EAR.length); while (EAR.length > 1 && EAR[i].rom === S.ear.last); list = [mk(S.mode, ton(), EAR[i].step)]; }
    else { const o = rnd(R.length); list = [...Array(Math.min(n, Math.max(2, R.length)))].map((_, i) => mk(S.mode, ton(), R[(o + i) % R.length].step)); }
  } else list = CO.earWalk(S.mode, n, S.ear.last).map(defChord);
  S.ear = { Q: earVoice(list), pos: 0, ans: false, res: [], last: S.earPool === 'prog' ? list[0].rom : list[0].d, cnt: S.ear.cnt };
  S.msg = ''; S.fbk = '';
}
const BEAT = 1.25;
function earPlay() {
  if (!AU.ensure() || !S.ear.Q.length) return;
  const b = preview(); let t = AU.now() + 0.05;
  if (S.earCad) {
    // Nouvelle tonalité : cadence complète pour l'installer, sinon simple rappel de la tonique.
    const ref = S.earMove && S.ear.cnt % 5 === 0 && !S.ear.res.length ? [1, 4, 5, 1] : [1];
    voiceAll(ref.map(defChord)).forEach(v => { playItem(v, t, 0.84, b); t += 0.8; }); t += 0.45;
  }
  S.ear.Q.forEach((q, i) => playItem(q, t + i * BEAT, S.ear.Q.length > 1 ? BEAT * 1.04 : 1.8, b));
}
function earNext() {
  if (S.ear.ans) S.ear.cnt++;
  if (S.earMove && S.ear.ans && S.ear.cnt % 5 === 0) {
    S.tonic = randTonic(); rebuild(false); fillSelects(); drawStats(); S.msg = `Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`;
  } else pickEar();
  render(true); earPlay();
}
function earAnswer(d, inn) {
  const e = S.ear; if (e.ans) return;
  const q = e.Q[e.pos], ok = q.d === d && (q.f === 'X') === inn, many = e.Q.length > 1;
  stat(`e|${S.mode}|${q.rom}`, ok); e.res.push(ok); e.pos++;
  if (ok) S.ok++; else S.err++;
  e.ans = e.pos >= e.Q.length;
  const all = e.res.every(Boolean), good = e.ans ? all : ok;
  S.streak = ok ? S.streak + 1 : 0; S.fbk = good ? 'ok' : 'bad';
  S.msg = (ok ? 'Juste' : "Non : c'était") + (ok ? ' : ' : ' ') + `${q.rom} (${nmc(q)}).` + (many && !e.ans ? ` Accord ${e.pos + 1} sur ${e.Q.length} ?` : many && e.ans ? ` Enchaînement : ${e.Q.map(c => c.rom).join(' – ')}.` : '');
  if (!ok) setTimeout(() => { if (S.play === 'ear' && S.ear === e) playItem(q, AU.now() + 0.05, 1.6); }, 250);
  render(true); drawStats();
  if (e.ans && all) setTimeout(() => { if (S.play === 'ear' && S.ear === e) earNext(); }, many ? 2400 : 1600);
}

// ---------- technique : gammes et arpèges ----------
function buildTech() {
  const run = buildRun({ exo: S.exo, mode: S.mode, ton: ton(), oct: +S.oct, hands: S.hands });
  S.tk = { ...run, i: 0, err: 0, times: [], vels: [], got: new Set() };
}
const techName = () => (S.exo === 'arp' ? 'Arpège de ' : S.exo === 'harm' ? 'Gamme mineure harmonique de ' : 'Gamme de ') + tname(S.tonic) + (S.exo === 'scale' ? ' ' + modeLow() : '');
const techPc = st => mod12(st.rh ?? st.lh);
function techOn(m, t, v) {
  const k = S.tk; if (S.play !== 'tech' || !k) return;
  if (k.i === 0 && !k.got.size) { k.err = 0; k.times = []; k.vels = []; S.msg = ''; S.fbk = ''; S.sub = ''; }
  const st = k.steps[k.i], pc = techPc(st), prev = k.i ? techPc(k.steps[k.i - 1]) : null;
  if (mod12(m) !== pc) {
    if (mod12(m) === prev && S.hands === 'both') return;
    k.err++; S.streak = 0; S.fbk = 'bad'; S.msg = showT() ? `Attendu : ${noOct(nameSp(st.rh ?? st.lh))}.` : 'Fausse note.'; drawStatus(); return;
  }
  if (!k.got.size) k.times.push(t);
  k.got.add(m); if (v) k.vels.push(v);
  if (k.got.size < (S.hands === 'both' ? 2 : 1)) return;
  k.got = new Set(); k.i++; if (S.fbk === 'bad') { S.fbk = ''; S.msg = ''; }
  if (k.i < k.steps.length) { drawNow(); drawStatus(); return; }
  const g = CO.regularity(k.times), clean = k.err === 0; stat(kT(), clean);
  if (clean) { S.ok++; S.streak++; } else S.err++;
  const vmax = Math.max(...k.vels), vmin = Math.min(...k.vels);
  const msg = clean ? 'Sans faute.' : `${k.err} fausse${k.err > 1 ? 's' : ''} note${k.err > 1 ? 's' : ''}.`;
  const sub = [g ? `régularité ${g.pct} %, environ ${g.bpm} BPM en croches` : '', k.vels.length > 4 ? (vmax - vmin > 35 ? 'nuances inégales : vise le même poids sur chaque doigt' : 'toucher égal') : ''].filter(Boolean).join(' · ');
  if (S.rndKey) { S.tonic = nextTon(); rebuild(false); fillSelects(); }
  const er = k.err; buildTech(); S.tk.err = er; S.msg = msg; S.sub = sub; S.fbk = clean ? 'ok' : 'bad';
  render(true); drawStats();
}
const nameSp = m => labm(m, { sp: S.tk.sp });
function techPlay() {
  if (S.tk.bus) { AU.fade(S.tk.bus); S.tk.bus = null; updateButtons(); return; }
  if (!AU.ensure()) return;
  preview(true);
  const b = S.tk.bus = AU.bus(), d = 30 / S.bpm, t0 = AU.now() + 0.05, k = S.tk;
  k.steps.forEach((st, i) => [st.rh, st.lh].forEach(m => { if (m !== null) AU.tone(m, t0 + i * d, d * 1.02, 0.16, b, S.sound); }));
  setTimeout(() => { if (S.tk && S.tk.bus === b) { S.tk.bus = null; updateButtons(); } }, (k.steps.length * d + 0.2) * 1000);
  updateButtons();
}
function newMelody() {
  const out = []; let prev = 72;
  R.forEach(c => {
    const pcs = c.tones.filter((p, j) => c.tl[j] !== 0), cand = [];
    for (let m = 65; m <= 81; m++) if (pcs.includes(mod12(m))) cand.push({ m, s: Math.abs(m - prev) + Math.random() * 3 });
    cand.sort((a, b) => a.s - b.s);
    const m = cand.length ? cand[0].m : prev; out.push(m); prev = m;
  });
  MEL = out; S.hans = R.map(() => null); S.idx = 0; S.melKey = `${S.mode}|${S.prog}|${S.tonic}|${R.length}`;
  hvBuild();
}
function hvBuild() { HV = voiceAll(R.map((c, i) => S.hans[i] ? mk(S.mode, ton(), S.hans[i]) : mk(S.mode, ton(), c.step))); }
function playMel() {
  if (!AU.ensure()) return;
  const i = S.idx, b = preview(), t = AU.now() + 0.03;
  if (S.hans[i]) playItem(HV[i], t, 1.4, b);
  if (MEL[i] != null) AU.tone(MEL[i], t, 1.4, 0.2, b, S.sound);
}
function harmoAnswer(d, inn) {
  const i = S.idx, mel = MEL[i];
  if (mel == null || inn) return;
  const c = defChord(d), pc = mod12(mel), mname = noOct(labm(mel, R[i]));
  if (!c.tones.includes(pc)) {
    S.err++; S.streak = 0; S.fbk = 'bad'; S.msg = `${mname} n'est pas dans ${nmc(c)} : essaie un autre degré.`;
    const v = voiceOne(c, null); if (AU.ensure()) { const b = preview(), t = AU.now() + 0.03; playItem(v, t, 1.2, b); AU.tone(mel, t, 1.2, 0.2, b, S.sound); }
    drawStatus(); return;
  }
  S.ok++; S.streak++; S.hans[i] = c.step; hvBuild();
  const alts = [1, 2, 3, 4, 5, 6, 7].map(defChord).filter(x => x.d !== d && x.tones.includes(pc)).map(x => x.rom);
  S.fbk = 'ok'; S.msg = `Valide.${alts.length ? ' Autres choix possibles : ' + alts.join(', ') + '.' : ''} L'original : ${nmc(R[i])}.`;
  playMel(); render(true); updateButtons();
  let nx = S.hans.findIndex((x, j) => !x && j > i); if (nx < 0) nx = S.hans.findIndex(x => !x);
  if (nx >= 0) setTimeout(() => { if (S.play === 'harmo' && S.idx === i && !TR.on) { S.idx = nx; S.msg = ''; S.fbk = ''; render(true); playMel(); } }, 1600);
  else { S.msg += ' Harmonisation complète : écoute-la.'; drawStatus(); }
}

// ---------- rendu : cadran ----------
const RO = 152, RI = 84;
const P2 = (d, inn) => { const a = (-90 + (d - 1) * 360 / 7) * Math.PI / 180, r = inn ? RI : RO; return [200 + r * Math.cos(a), 200 + r * Math.sin(a)]; };
const posC = c => P2(c.d, c.f === 'X');
// Le cadran est construit une seule fois : les accords ne changent que ses classes et ses cibles, ce qui permet les transitions.
const all = (s, e = document) => [...e.querySelectorAll(s)];
const sA = new Spring(0, 95, 0.72), sR = new Spring(RO, 120, 0.8), sZ = new Spring(0, 160, 0.6);
let NODES = [], lineSig = '', lastCur = '', rip = 0;
function drawRing() {
  let s = `<circle cx="200" cy="200" r="${RO}" fill="none" stroke="#fff" stroke-opacity=".17" stroke-width="1.6"/><circle cx="200" cy="200" r="${RI}" fill="none" stroke="${COL.X}" stroke-opacity=".35" stroke-width="1.4" stroke-dasharray="2 6" stroke-linecap="round"/>`;
  for (let i = 0; i < 60; i++) { const b = i % 5 === 0; s += `<line x1="200" y1="${b ? 41 : 44}" x2="200" y2="${b ? 30 : 35}" stroke="#fff" stroke-opacity="${b ? 0.34 : 0.16}" stroke-width="${b ? 1.8 : 1}" stroke-linecap="round" transform="rotate(${i * 6} 200 200)"/>`; }
  $('ring').innerHTML = s;
  let n = '', l = '';
  for (const inn of [0, 1]) for (let d = 1; d <= 7; d++) {
    const [x, y] = P2(d, inn), a = `class="${inn ? 'in ' : ''}`, st = `style="left:${x / 4}%;top:${y / 4}%"`;
    n += `<button type="button" ${a}node off" data-d="${d}" data-in="${inn}" ${st}></button>`; l += `<div ${a}lb off" ${st}><b></b><i></i></div>`;
  }
  $('nodes').innerHTML = n; $('labels').innerHTML = l;
  const lb = $('labels').children; NODES = [...$('nodes').children].map((el, i) => ({ el, lb: lb[i], d: +el.dataset.d, inn: el.dataset.in === '1' }));
}
function wctx() {
  if (S.play === 'ear') return { L: EAR, cur: S.ear.pos ? S.ear.Q[S.ear.pos - 1] : null, lines: false, names: S.ear.ans, all: true };
  if (S.play === 'tech') return { L: [], cur: defChord(1), lines: false, names: true, all: true };
  if (S.play === 'harmo') return { L: [], cur: S.hans[S.idx] ? HV[S.idx] : null, lines: false, names: true, all: true };
  return { L: R, cur: view(), lines: true, names: showN(), all: false };
}
const nodeKey = c => c.d + (c.f === 'X' ? 'i' : 'o');
// Trajets entre accords, arrêtés au bord des pastilles pour ne pas barrer les noms.
function drawLines(L) {
  const n = L.length, segs = [];
  for (let i = 0; i < n - 1; i++) segs.push([i, i + 1]);
  if (S.loop && n > 2) segs.push([n - 1, 0]);
  const sig = L.map(c => nodeKey(c) + c.f).join() + S.loop;
  if (sig !== lineSig) {
    lineSig = sig;
    $('lines').innerHTML = segs.filter(([i, j]) => nodeKey(L[i]) !== nodeKey(L[j])).map(([i, j]) => {
      const a = posC(L[i]), b = posC(L[j]), D = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / D, uy = (b[1] - a[1]) / D, ra = L[i].f === 'X' ? 31 : 39, rb = L[j].f === 'X' ? 31 : 39;
      const p = `x1="${a[0] + ux * ra}" y1="${a[1] + uy * ra}" x2="${b[0] - ux * rb}" y2="${b[1] - uy * rb}" stroke-linecap="round"`;
      return `<line ${p} stroke="#fff" stroke-opacity=".26" stroke-width="1.8" stroke-dasharray="1 7"/><line class="tr" data-i="${i}" data-j="${j}" ${p} stroke="${COL[L[j].f]}" stroke-width="3.4" pathLength="1" stroke-dasharray="1 2"/>`;
    }).join('');
  }
  for (const t of all('.tr', $('lines'))) {
    const i = +t.dataset.i, j = +t.dataset.j, cur = !S.pv && j === S.idx && i === (S.idx - 1 + n) % n;
    t.classList.toggle('cur', cur); t.classList.toggle('done', !cur && !S.pv && j < S.idx && j > i);
  }
}
function drawWheel() {
  const x = wctx(), v = x.cur, L = x.L, used = new Set(L.map(nodeKey)), at = v && nodeKey(v);
  drawLines(x.lines ? L : []);
  for (const { el, lb, d, inn } of NODES) {
    const k = d + (inn ? 'i' : 'o'), on = k === at, c = on ? v : L.find(q => nodeKey(q) === k) || (inn ? null : defChord(d));
    for (const e of [el, lb]) { e.classList.toggle('off', !c); if (c) { e.style.setProperty('--h', COL[c.f]); e.classList.toggle('used', x.all || on || used.has(k)); } }
    lb.classList.toggle('on', on); if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    if (!c) continue;
    const big = x.names ? nmc(c) : c.rom, small = x.names ? c.rom : '', b = lb.firstChild, was = b.textContent;
    el.setAttribute('aria-label', (big + ' ' + small).trim());
    lb.lastChild.textContent = small;
    if (was === big) continue;
    b.textContent = big; lb.style.setProperty('--f', (inn ? 0.84 : 1) * (big.length <= 5 ? 1 : big.length <= 7 ? 0.84 : 0.7));
    if (was) anim(lb, [{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], 420, { delay: d * 22, fill: 'backwards' });
  }
  const f = v ? v.f : 'T';
  for (const e of all('.amb')) e.classList.toggle('on', e.dataset.f === f);
  $('drop').classList.toggle('off', !v); $('handBox').classList.toggle('off', !v);
  if (v) {
    // Au plus court sur le cercle. Après un passage sans accord (Oreille), la bille apparaît directement à sa place.
    const hid = sZ.to === 0;
    sA.to += (((v.d - 1) * 360 / 7 - sA.to) % 360 + 540) % 360 - 180; sR.to = v.f === 'X' ? RI : RO; sZ.to = v.f === 'X' ? 0.8 : 1;
    if (hid) { sA.snap(); sR.snap(); sZ.v = 0.5; }
    for (const id of ['drop', 'handBox']) $(id).style.setProperty('--c', COL[f]);
  } else { sZ.to = 0; sZ.snap(); }
  const cur = v ? [S.play, S.idx, at, S.tonic].join() : '';
  if (cur && lastCur && cur !== lastCur) { const r = all('.rip')[rip++ % 3]; r.style.setProperty('--h', COL[f]); anim(r, [{ opacity: 0.75, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.3)' }], 1500, { easing: 'cubic-bezier(.15,.6,.4,1)' }); }
  lastCur = cur; wake();
}
// Une image : bille de verre étirée par sa vitesse, aiguille, doigts du clavier.
function paint() {
  const D = $('drop'), u = $('dial').clientWidth / 400, h = D.offsetWidth / 2, a = (sA.v - 90) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const vt = sA.d * Math.PI / 180 * sR.v, vr = sR.d, st = Math.min(0.34, Math.hypot(vt, vr) / 2100), dir = Math.atan2(vt * cos + vr * sin, vr * cos - vt * sin), z = Math.max(0, sZ.v);
  D.style.transform = `translate(${(200 + sR.v * cos) * u - h}px,${(200 + sR.v * sin) * u - h}px) rotate(${dir}rad) scale(${z * (1 + st)},${z * (1 - st * 0.6)}) rotate(${-dir}rad)`;
  $('hand').setAttribute('transform', `rotate(${sA.v} 200 200)`);
  for (const l of $('hand').children) l.setAttribute('y2', 200 - Math.max(20, sR.v - 45 * z));
  for (const d of DOTS) {
    const sp = Math.abs(d.x.d);
    d.g.setAttribute('transform', `translate(${d.x.v} ${d.y.v - Math.min(30, sp * 0.045)})`); d.g.firstChild.setAttribute('stroke-width', Math.min(3, sp * 0.012));
  }
}
const wake = loop(() => [sA, sR, sZ, ...DOTS.flatMap(d => [d.x, d.y])], paint);
const pulse = first => anim($('hub'), [{ transform: `scale(${first ? 1.8 : 1.35})` }, { transform: 'scale(1)' }], 380);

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
  const newKey = S.rndKey && S.idx === R.length - 1 && S.nt !== null ? ` (nouvelle tonalité : ${esc(tname(S.nt))} ${modeLow()})` : '';
  const keep = v.rh.filter(m => nx.rh.includes(m)).map(m => esc(noOct(labm(m, nx))));
  return `<b>${esc(showN() ? nmc(nx) : nx.rom)}</b>${newKey}` + (showT() && keep.length ? ` · <em>garde</em> ${keep.join(' ')}` : '');
}
function drawStaff() {
  const el = $('staffBox'), on = S.staff || S.help === 'staff' && ['practice', 'rhythm', 'tech'].includes(S.play);
  let cols = null, label = '';
  const pos = (ms, sp) => ms.map(m => staffPos(m, sp, S.mode)), col = (v, h, o) => { const p = partOf(v, h); return { rh: pos(p.rh, v.sp), lh: pos(p.lh, v.sp), o }; };
  if (on && S.play === 'tech' && S.tk) {
    const a = Math.floor(S.tk.i / 8) * 8;
    cols = S.tk.steps.slice(a, a + 8).map((st, j) => ({ rh: st.rh === null ? [] : pos([st.rh], S.tk.sp), lh: st.lh === null ? [] : pos([st.lh], S.tk.sp), o: a + j === S.tk.i ? 1 : 0.4 }));
    label = techName();
  } else if (on && ['listen', 'practice', 'rhythm'].includes(S.play) && R.length) {
    const h = S.play === 'listen' ? 'both' : S.hands, nx = S.ahead ? nextOf() : null;
    cols = [col(view(), h, 1)]; if (nx) cols.push(col(nx, h, 0.45)); label = "Accord en cours sur la portée, puis l'accord suivant";
  }
  el.hidden = !cols;
  if (cols) el.innerHTML = staffSVG({ cols, sig: signature(S.mode, ton()), gap: S.play === 'tech' ? 30 : 62, label: esc(label), col: { ink: '#8d97a7', line: '#3a4553', rh: RHC, lh: LHC } });
}
// Nom de l'accord : l'ancien s'efface vers le haut, le nouveau arrive lettre par lettre. Les lecteurs d'écran lisent #nameSr.
function setName(txt, color) {
  const el = $('name'); el.style.setProperty('--c', color);
  const old = el.querySelector('.cur'); if (old && old.dataset.t === txt) return;
  $('nameSr').textContent = txt; el.style.setProperty('--n', Math.max(3, [...txt].length));
  all('.old', el).forEach(o => o.remove());
  const c = document.createElement('span'); c.className = 'cur'; c.dataset.t = txt; c.innerHTML = [...txt].map(x => `<span>${esc(x)}</span>`).join('');
  if (old) {
    old.className = 'old';
    const a = anim(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-34%) scale(.94)' }], 240, { fill: 'forwards' });
    if (a) a.onfinish = () => old.remove(); else old.remove();
  }
  el.prepend(c);
  if (old) [...c.children].forEach((s, i) => anim(s, [{ opacity: 0, transform: 'translateY(46%) scale(.86)' }, { opacity: 1, transform: 'translateY(-5%) scale(1.02)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 460, { delay: 50 + i * 26, fill: 'backwards' }));
}
const HTM = new Map();
function setHTML(id, html) { if (HTM.get(id) === html) return; const had = HTM.has(id); HTM.set(id, html); $(id).innerHTML = html; if (had) rise($(id)); }
// Étapes de la progression : { t: texte, on, done, c: couleur }. Mises à jour sur place, la pastille glisse de l'une à l'autre.
let chipSig = '';
function setChips(L, tag = 'button') {
  const box = $('chips'), sig = tag + L.length; box.hidden = !L.length;
  if (sig !== chipSig) {
    chipSig = sig; all('.chip', box).forEach(e => e.remove());
    box.insertAdjacentHTML('beforeend', L.map((c, i) => `<${tag} class="chip"${tag === 'button' ? ` data-i="${i}"` : ''}></${tag}>`).join(''));
  }
  const cs = all('.chip', box); let on = null;
  L.forEach((c, i) => {
    const e = cs[i]; e.classList.toggle('on', !!c.on); e.classList.toggle('done', !!c.done);
    if (c.on) { on = e; e.setAttribute('aria-current', 'step'); } else e.removeAttribute('aria-current');
    if (e.textContent !== c.t) { e.textContent = c.t; rise(e, 12, 380, { delay: i * 25, fill: 'backwards' }); }
  });
  if (!L.length) return;
  thumb(box, on).style.setProperty('--c', (L.find(c => c.on) || L[0]).c);
  if (on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: still() ? 'auto' : 'smooth' });
}
const HN = { both: 'deux mains', rh: 'main droite', lh: 'main gauche' };
function drawNow() {
  const m = S.play;
  if (m === 'ear') {
    const e = S.ear, a = e.ans, q = e.Q[Math.max(0, e.pos - 1)], many = e.Q.length > 1;
    setChips(many ? e.Q.map((c, j) => ({ t: j < e.pos ? c.rom + (e.res[j] ? ' ✓' : ' ✗') : '?', on: j === e.pos, done: j < e.pos, c: COL.T })) : [], 'span');
    setName(a ? nmc(q) : '?', a ? COL[q.f] : INK);
    setHTML('meta', a ? `${q.rom} · <b style="color:${COL[q.f]}">${FNAME[q.f]}</b> · ${esc(q.role)}` : `${many ? `Écoute les ${e.Q.length} accords, puis touche leurs degrés dans l'ordre` : 'Écoute, puis touche le degré sur le cadran'} (${esc(tname(S.tonic))} ${modeLow()}${S.earCad ? ', tonique jouée avant' : ''}).`);
    setHTML('rows', a ? rowsHTML(q) : `<div><span>Questions</span>${S.earPool === 'dia' ? 'les 7 accords du mode' : 'les accords de la progression'}${S.earMove ? ` · nouvelle tonalité dans ${5 - e.cnt % 5}` : ''}</div>`);
    return;
  }
  if (m === 'tech') {
    const k = S.tk, st = k.steps[k.i], t = showT(), up = k.i <= k.top, m0 = st.rh ?? st.lh;
    setChips([]);
    setName(t ? noOct(nameSp(m0)) : '?', st.rh !== null ? RHC : LHC);
    setHTML('meta', `${esc(techName())} · ${HN[S.hands]} · note ${k.i + 1} sur ${k.steps.length}, ${up ? 'en montant' : 'en descendant'}`);
    setHTML('rows', t ? `<div><span>Doigt</span>${[st.rh !== null ? 'droite ' + st.rf : '', st.lh !== null ? 'gauche ' + st.lf : ''].filter(Boolean).join(' · ')}</div><div><span>Suite</span>${k.steps.slice(k.i + 1, k.i + 6).map(x => esc(noOct(nameSp(x.rh ?? x.lh)))).join(' ') || 'fin'}</div>` : '<div>Joue de mémoire, une note après l\'autre.</div>');
    return;
  }
  if (m === 'harmo') {
    const i = S.idx, a = S.hans[i], mn = MEL[i] != null ? labm(MEL[i], R[i]) : '';
    setChips(R.map((c, j) => ({ t: (MEL[j] != null ? noOct(labm(MEL[j], R[j])) : '') + ' · ' + (S.hans[j] ? nmc(HV[j]) : '?'), on: j === i, done: !!S.hans[j], c: MELC })));
    setName(a ? nmc(HV[i]) : '?', a ? COL[HV[i].f] : INK);
    setHTML('meta', `Mélodie : <b style="color:${MELC}">${esc(mn)}</b> · ` + (a ? `${HV[i].rom} · ${FNAME[HV[i].f]}` : 'choisis sur le cadran un accord qui contient cette note'));
    setHTML('rows', a ? rowsHTML(HV[i], i > 0 && S.hans[i - 1] ? HV[i - 1] : null) + `<div><span>Original</span>${esc(nmc(R[i]))} (${R[i].rom})</div>`
      : '<div>Une note de mélodie appartient à plusieurs accords : chacun lui donne une couleur différente.</div>');
    return;
  }
  const v = view(), k = COL[v.f], sn = showN(), st = showT();
  setChips(R.map((c, i) => ({ t: (sn ? nmc(c) : c.rom) + (c.len && c.len !== 1 ? (c.len < 1 ? ' ½' : ' ×2') : ''), on: i === S.idx && !S.pv, done: i < S.idx, c: COL[c.f] })));
  setName(sn ? nmc(v) : v.rom, k);
  setHTML('meta', (sn ? `${v.rom} · ` : '') + `<b style="color:${k}">${FNAME[v.f]}</b> · ${esc(v.role)}` + (st ? ' · ' + v.tones.map(p => pcn(v, p)).join(' ') : ' · trouve les notes') + (S.pv ? ' · <b>hors progression</b>' : ''));
  const nx = S.ahead ? nextOf() : null;
  setHTML('rows', st ? rowsHTML(v, prevOf(), nx)
    : (nx ? `<div><span>Ensuite</span>${nextText(v, nx)}</div>` : '') + `<div>${S.help === 'name' ? 'Trouve les notes et la position sans aide.' : S.help === 'staff' ? 'Lis les notes sur la portée.' : "Trouve l'accord à partir du degré et de la tonalité (" + esc(tname(S.tonic)) + ' ' + modeLow() + ').'}</div>`);
}
function drawStatus() {
  const fb = $('fb'), m = S.play;
  const was = fb.hidden ? 'none' : fb.className;
  const pop = () => { if (!fb.hidden && fb.className !== was) anim(fb, [{ opacity: was === 'none' ? 0 : 1, transform: 'translateY(6px) scale(.95)' }, { opacity: 1, transform: 'none' }], 420, { easing: EASE }); };
  if (m === 'listen') { fb.hidden = !S.msg; fb.className = 'toast glass'; fb.textContent = S.msg; pop(); return; }
  const hd = S.hands === 'both' ? '' : ' (' + HN[S.hands] + ')';
  fb.hidden = false; fb.className = ('toast glass ' + S.fbk).trim();
  let main = S.msg, score = '';
  if (m === 'practice') { const it = R[S.idx]; main = main || 'À toi : joue ' + (showN() ? nmc(it) : it.rom) + hd; score = `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}`; }
  else if (m === 'rhythm') { const t = S.rg.tot; const w = S.scope === 'full' ? 'le motif complet' : 'chaque accord sur son premier temps'; main = main || (TR.on ? 'Joue ' + w + hd + '.' : `Appuie sur Démarrer : décompte, puis joue ${w}${hd}.`);
    score = (S.rg.last ? S.rg.last + ' ' : '') + `Total : ${t.on} à temps, ${t.late} en retard, ${t.early} en avance, ${t.miss} manqués, ${t.x} en trop.` + (S.ramp ? ` Palier ${S.bpm} BPM : ${S.ladder.good} tour${S.ladder.good > 1 ? 's' : ''} propre${S.ladder.good > 1 ? 's' : ''} sur ${CO.CLEAN}` : ''); }
  else if (m === 'tech') { main = main || 'À toi : ' + techName() + hd; score = `Sans faute ${S.ok} · À refaire ${S.err} · Série ${S.streak}`; }
  else if (m === 'ear') { main = main || 'Quel degré entends-tu ?'; score = `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}`; }
  else { main = main || 'Choisis un accord qui contient la note de mélodie.'; score = `${S.hans.filter(Boolean).length} / ${R.length} accords choisis`; }
  fb.innerHTML = `<div>${esc(main)}</div>${S.sub ? `<div class="score">${esc(S.sub)}</div>` : ''}<div class="score">${esc(score)}</div>`;
  pop();
}

// ---------- rendu : clavier ----------
const isB = m => [1, 3, 6, 8, 10].includes(mod12(m));
function pctx() {
  if (S.play === 'ear') return { v: S.ear.pos ? S.ear.Q[S.ear.pos - 1] : null, ref: [...EAR, ...S.ear.Q], show: true };
  if (S.play === 'tech') {
    const k = S.tk, one = st => ({ rh: st && st.rh !== null ? [st.rh] : [], lh: st && st.lh !== null ? [st.lh] : [], rhf: st ? [st.rf] : [], lhf: st ? [st.lf] : [], sp: k.sp });
    return { v: one(k.steps[k.i]), nx: one(k.steps[k.i + 1]), ref: k.steps.map(one), show: showT(), soft: new Set(k.steps.flatMap(st => [st.rh, st.lh])) };
  }
  if (S.play === 'harmo') return { v: S.hans[S.idx] ? HV[S.idx] : null, ref: R, show: true, mel: MEL[S.idx], spell: R[S.idx] };
  return { v: view(), nx: S.ahead ? nextOf() : null, ref: R, show: showT() };
}
// Touches créées une fois par étendue, puis seulement recolorées ; un point par doigt, qui se déplace d'un accord à l'autre.
let G = { sig: '', at: {} }, DOTS = [];
function buildKeys(lo, hi, W, H) {
  const sig = [lo, hi, W, H, cfg.sol].join(); if (G.sig === sig) return;
  const wh = []; for (let m = lo; m <= hi; m++) if (!isB(m)) wh.push(m);
  const ww = W / wh.length, bw = ww * 0.6, bh = H * 0.62, r = Math.min(12, ww * 0.34), at = {}; let a = '', b = '';
  for (let m = lo; m <= hi; m++) {
    const k = isB(m), i = wh.indexOf(k ? m - 1 : m), w = k ? bw : ww - 1.4, h = k ? bh : H, x = k ? (i + 1) * ww - bw / 2 : i * ww + 0.7, cx = x + w / 2, box = `x="${x}" y="-6" width="${w}" height="${h + 6}" rx="${k ? 4 : 6}"`;
    at[m] = { x: cx, y: h - r - (k ? 6 : 9), k };
    const s = `<rect class="key" data-m="${m}" ${box} fill="url(#${k ? 'kb' : 'kw'})"/>` + (!k && m % 12 === 0 ? `<text class="oct" x="${cx}" y="${H - 9}" font-size="${Math.min(12, ww * 0.38)}">${cfg.sol ? 'Do' + (m / 12 - 2) : 'C' + (m / 12 - 1)}</text>` : '') +
      `<rect class="lit" data-k="${m}" ${box}/><rect class="nx" x="${x + 2.5}" y="3" width="${w - 5}" height="${h - 6}" rx="4"/><text class="nm" x="${cx}" y="${h - 12}" font-size="${Math.min(13, w * 0.45)}"></text>`;
    if (k) b += s; else a += s;
  }
  const pv = $('piano'); pv.setAttribute('viewBox', `0 0 ${W} ${H}`); pv.style.width = W + 'px';
  pv.innerHTML = `<defs><linearGradient id="kw" x2="0" y2="1"><stop stop-color="#cfd6e1"/><stop offset=".12" stop-color="#f4f6fa"/><stop offset="1" stop-color="#fff"/></linearGradient><linearGradient id="kb" x2="0" y2="1"><stop stop-color="#0b0d12"/><stop offset=".9" stop-color="#232833"/><stop offset="1" stop-color="#12151c"/></linearGradient></defs>${a}${b}<g id="fing"></g>`;
  G = { sig, at, r, ww, keys: all('.lit', pv).map(lit => ({ m: +lit.dataset.k, lit, nx: lit.nextSibling, nm: lit.nextSibling.nextSibling })) };
  // Nouvelle étendue : les doigts repartent de la touche où ils étaient, si elle existe encore.
  DOTS = DOTS.filter(d => d.m !== null && at[d.m]);
  for (const d of DOTS) { d.x.snap(at[d.m].x); d.y.snap(at[d.m].y); sizeDot(d); $('fing').append(d.g); }
}
function sizeDot(d) {
  const [c, f, n] = d.g.children, r = G.r; c.setAttribute('r', r); f.setAttribute('y', r * 0.42); f.setAttribute('font-size', r * 1.2); n.setAttribute('y', -r - 6); n.setAttribute('font-size', Math.min(13, G.ww * 0.4));
}
function newDot(h) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'fd'); g.style.opacity = 0;
  g.innerHTML = `<circle fill="#07090d" stroke="${h === 'lh' ? LHC : RHC}" stroke-width="0"/><text fill="#fff"></text><text fill="#07110d"></text>`;
  const d = { h, g, m: null, x: new Spring(0, 130, 0.8), y: new Spring(0, 130, 0.8) }; sizeDot(d); $('fing').append(g); DOTS.push(d); return d;
}
function putDot(d, m, f, name) {
  const p = G.at[m]; if (d.m === null) { d.x.snap(p.x); d.y.snap(p.y); }
  d.m = m; d.x.to = p.x; d.y.to = p.y; d.g.style.opacity = 1; d.g.children[1].textContent = f; d.g.children[2].textContent = name;
}
function drawPiano(center) {
  if (!R.length) return;
  const x = pctx(), v = x.v, H = held(), spell = v || x.spell || R[S.idx];
  const validating = S.play === 'practice' || S.play === 'rhythm', hand = validating ? S.hands : 'both', key = S.valid === 'exact' ? m => m : mod12, need = validating ? (p => new Set([...p.lh, ...p.rh].map(key)))(partOf(R[S.idx], S.hands)) : S.play === 'tech' ? new Set([...x.v.rh, ...x.v.lh].map(mod12)) : null;
  const nx = x.show && x.nx ? partOf(x.nx, hand) : { rh: [], lh: [] }, ghost = new Map([...nx.lh.map(m => [m, LHC]), ...nx.rh.map(m => [m, RHC])]);
  const all = [...x.ref.flatMap(c => [...c.lh, ...c.rh]), ...(v ? [...v.lh, ...v.rh] : []), ...ghost.keys(), ...H, ...(x.mel != null ? [x.mel] : [])];
  let lo = Math.max(21, Math.min(...all) - 3), hi = Math.min(108, Math.max(...all) + 3);
  while (isB(lo)) lo--; while (isB(hi)) hi++;
  const box = $('pscroll'), bw0 = box.clientWidth || 600, H0 = Math.max(90, box.clientHeight || 160), W = Math.max(620, bw0);
  lastW = bw0 + 'x' + H0; buildKeys(lo, hi, W, H0);
  const st = x.show && !!v, lh = new Map(st ? v.lh.map((m, i) => [m, v.lhf[i]]) : []), rh = new Map(st ? v.rh.map((m, i) => [m, v.rhf[i]]) : []);
  const good = m => !validating || need.has(key(m)), aside = { lh: hand === 'rh', rh: hand === 'lh' };
  const info = m => {
    if (H.has(m)) return { c: S.play === 'tech' ? (x.soft && [...x.soft].some(y => mod12(y) === mod12(m)) ? OKC : BADC) : good(m) ? OKC : CARRY.has(m) ? OLDC : BADC, f: lh.get(m) || rh.get(m) };
    if (x.mel === m) return { c: MELC };
    if (lh.has(m)) return { c: aside.lh ? (isB(m) ? '#2c3c5c' : '#d3dff5') : LHC, f: aside.lh ? 0 : lh.get(m) };
    if (rh.has(m)) return { c: aside.rh ? (isB(m) ? '#1f4a40' : '#cdeee5') : RHC, f: aside.rh ? 0 : rh.get(m) };
    return null;
  };
  const name = m => (S.names ? noOct(labm(m, spell)) : '');
  // Une note tenue garde son doigt immobile ; les autres prennent le doigt libre suivant, du grave à l'aigu.
  const dotted = new Set();
  for (const [h, map] of [['lh', lh], ['rh', rh]]) {
    const want = [...map].filter(([m, f]) => f && !aside[h]), free = new Set(DOTS.filter(d => d.h === h)), todo = [];
    for (const [m, f] of want) { dotted.add(m); const d = [...free].find(q => q.m === m); if (d) { free.delete(d); putDot(d, m, f, name(m)); } else todo.push([m, f]); }
    const idle = [...free].sort((a, b) => (a.m ?? 999) - (b.m ?? 999));
    for (const [m, f] of todo) putDot(idle.shift() || newDot(h), m, f, name(m));
    for (const d of idle) { d.m = null; d.g.style.opacity = 0; }
  }
  // Accord suivant : contour pointillé sur les touches à préparer, contour plein sur celles à garder.
  for (const { m, lit, nx: mark, nm } of G.keys) {
    const o = info(m), c = ghost.get(m), keep = lh.has(m) || rh.has(m);
    if (o) lit.style.fill = o.c; lit.style.opacity = o ? 1 : 0;
    if (c) { mark.setAttribute('stroke', keep ? '#07110d' : isB(m) ? c : c === LHC ? '#2f62c4' : '#12876a'); mark.setAttribute('stroke-dasharray', keep ? 'none' : '4 4'); }
    mark.style.opacity = c ? 1 : 0; nm.textContent = o && !dotted.has(m) ? name(m) : '';
  }
  if (center) {
    const act = [...(v ? [...v.lh, ...v.rh] : []), ...(x.mel != null ? [x.mel] : [])].map(m => G.at[m].x);
    if (act.length && box.scrollWidth > box.clientWidth + 2) box.scrollTo({ left: (Math.min(...act) + Math.max(...act)) / 2 - box.clientWidth / 2, behavior: still() ? 'auto' : 'smooth' });
  }
  wake();
}

// ---------- rendu : progression, création, import / export ----------
function drawAbout() {
  const p = getProg();
  if (S.build && DRAFT) {
    $('ptitle').innerHTML = 'Créer une progression<span class="tag">' + MODES[S.mode].nm + '</span>';
    $('why').textContent = 'Touche les accords du cadran pour les ajouter, ou règle chaque étape : degré, altération, qualité, durée. Le cadran, le clavier et le son suivent en direct.';
    $('tip').innerHTML = '<b>Sauvegarde : </b>dans ce navigateur. Exporte-les pour ne pas les perdre.';
    $('acts').innerHTML = `<label style="display:grid;gap:4px;font-size:13px;color:var(--mute);flex:1 1 220px">Nom <input type="text" id="bname" maxlength="60" placeholder="Ma progression" value="${esc(DRAFT.nm)}"></label>`;
    $('xio').innerHTML = '';
    const opt = (v, t, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${t}</option>`;
    const cats = [...new Set(Object.values(Q).map(q => q.cat))];
    $('plist').innerHTML = DRAFT.st.map((s, i) => `<div class="brow" data-i="${i}"><span>${i + 1}</span>` +
      `<select data-k="0" aria-label="Degré">${ROM.map((r, j) => opt(j + 1, r, s[0])).join('')}</select>` +
      `<select data-k="2" aria-label="Altération">${[[-1, '♭'], [0, '♮'], [1, '♯']].map(([v, t]) => opt(v, t, s[2] || 0)).join('')}</select>` +
      `<select data-k="1" aria-label="Qualité">${cats.map(c => `<optgroup label="${c}">` + Object.entries(Q).filter(([, q]) => q.cat === c).map(([k, q]) => opt(k, q.lb, s[1])).join('') + '</optgroup>').join('')}</select>` +
      `<select data-k="4" aria-label="Durée">${[[1, '×1'], [0.5, '×½'], [2, '×2']].map(([v, t]) => opt(v, t, s[4] || 1)).join('')}</select>` +
      `<button class="btn" data-x="${i}" aria-label="Supprimer l'étape ${i + 1}"${DRAFT.st.length < 2 ? ' disabled' : ''}>×</button></div>`).join('') +
      '<div class="acts"><button class="btn" id="bAdd">+ Ajouter une étape</button><button class="btn main" id="bSave">Enregistrer</button><button class="btn" id="bCancel">Annuler</button></div>';
    return;
  }
  $('ptitle').innerHTML = `${esc(p.nm)}<span class="tag">${esc(p.lv)}</span>`;
  $('why').textContent = p.why;
  $('tip').innerHTML = '<b>À travailler : </b>' + esc(p.tip);
  $('acts').innerHTML = '<button class="btn" id="bNew">Créer à partir de celle-ci</button>' + (p.custom ? `<button class="btn" id="bEdit">Modifier</button><button class="btn" id="bDel">${S.del === p.id ? 'Confirmer la suppression' : 'Supprimer'}</button>` : '') +
    '<button class="btn" id="bExp">Exporter mes progressions</button><button class="btn" id="bImp">Importer</button>';
  if (S.xio === 'exp') $('xio').innerHTML = `<textarea id="xout" rows="6" readonly aria-label="Export JSON">${esc(exportJSON())}</textarea><div class="acts"><button class="btn" id="xcopy">Copier</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg">${CUSTOM.length} progression${CUSTOM.length > 1 ? 's' : ''} perso. Colle ce texte dans un fichier .json pour le garder.</p>`;
  else if (S.xio === 'imp') $('xio').innerHTML = `<input type="file" id="xfile" accept=".json,application/json" aria-label="Fichier à importer"><textarea id="xin" rows="4" placeholder="…ou colle le JSON ici" aria-label="JSON à importer"></textarea><div class="acts"><button class="btn main" id="ximp">Importer</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg"></p>`;
  else $('xio').innerHTML = '';
  const t0 = tonicOf(0, S.mode);
  $('plist').innerHTML = GROUPS.map(l => {
    const ps = allP().filter(x => x.mode === S.mode && x.lv === l);
    return ps.length ? `<h3>${l}</h3>` + ps.map(x => `<button class="pi${x.id === S.prog ? ' on' : ''}" data-p="${esc(x.id)}"><span>${esc(x.nm)}</span><span>${x.st.map(s => mk(S.mode, t0, s).rom).join(' – ')}</span></button>`).join('') : '';
  }).join('');
}
const exportJSON = () => JSON.stringify({ format: 'cadran-harmonique', version: 1, progressions: CUSTOM.map(({ nm, mode, st }) => ({ nm, mode, st })) }, null, 1);
function importJSON(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return "Ce n'est pas du JSON lisible."; }
  const arr = Array.isArray(d) ? d : d && Array.isArray(d.progressions) ? d.progressions : null;
  if (!arr) return 'Aucune progression trouvée.';
  let n = 0;
  for (const p of arr) if (p && CO.isMode(p.mode) && validSteps(p.st)) { CUSTOM.push(normCustom({ id: 'c' + Date.now() + '_' + n, mode: p.mode, nm: p.nm, st: p.st })); n++; }
  saveCustom();
  return n ? `${n} progression${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}.` : 'Aucune progression valide dans ce fichier.';
}
// Groupes de boutons : la pastille glisse vers le choix actif.
const slide = (id, instant) => thumb($(id), $(id).querySelector('[aria-pressed=true],[aria-selected=true]'), instant);
function fillSelects() {
  $('mode').innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}"${k === S.mode ? ' selected' : ''}>${m.nm}</option>`).join('');
  if (!$('ton').querySelector('button')) $('ton').innerHTML = [...Array(12).keys()].map(pc => `<button type="button" data-t="${pc}"></button>`).join('');
  all('button', $('ton')).forEach((b, pc) => { b.textContent = tname(pc); b.setAttribute('aria-pressed', pc === S.tonic); });
  slide('ton');
  const ps = allP().filter(p => p.mode === S.mode);
  $('prog').innerHTML = (S.prog === '__draft' ? '<option value="__draft" selected>Brouillon en cours</option>' : '') + GROUPS.map(l => {
    const g = ps.filter(p => p.lv === l);
    return g.length ? `<optgroup label="${l}">` + g.map(p => `<option value="${esc(p.id)}"${p.id === S.prog ? ' selected' : ''}>${esc(p.nm)}</option>`).join('') + '</optgroup>' : '';
  }).join('');
  $('preset').innerHTML = '<option value="">Choisir…</option>' + PRESETS.map(p => `<option value="${p.id}">${esc(p.nm)}</option>`).join('');
}

// ---------- rendu : statistiques ----------
function cell(label, s, cur, sub) {
  const x = CO.rate(s), bg = x === null ? '#161b24' : `hsl(${Math.round(x * 130)} 50% 20%)`, ms = CO.avgMs(s);
  const extra = (ms ? ` · ${(ms / 1000).toFixed(1)} s` : '') + (s && s.bpm ? ` · ${s.bpm} BPM` : '');
  return `<div class="cell${cur ? ' cur' : ''}" style="background:${bg}"><b>${esc(label)}</b><span>${x === null ? '—' : Math.round(x * 100) + ' %'}</span><span class="hint">${s && s.n ? s.n + (sub || '') + extra : 'pas encore'}</span></div>`;
}
// Une seule série : réussite par jour travaillé. L'ordonnée est fixe (0 à 100 %) pour ne pas exagérer les variations.
function curveHTML() {
  const L = CO.lastDays(DAYS, 30, new Date()), W = 520, Hh = 150, l = 50, b = 22, t = 10, r = 46, on = L.map((d, i) => ({ ...d, i })).filter(d => d.n);
  if (!on.length) return '<p class="hint">Ta courbe apparaîtra ici après ta première réponse.</p>';
  const X = i => l + i * (W - l - r) / 29, Y = v => t + (1 - v) * (Hh - t - b), fr = d => d.d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), end = on[on.length - 1];
  const grid = [0, 0.5, 1].map(v => `<path d="M${l} ${Y(v)}H${W - r}" stroke="#232a35"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v * 100} %</text>`).join('');
  const line = on.length > 1 ? `<path d="M${on.map(d => X(d.i).toFixed(1) + ' ' + Y(d.ok / d.n).toFixed(1)).join('L')}" fill="none" stroke="#5fe3c2" stroke-width="2" stroke-linejoin="round"/>` : '';
  const pts = on.map(d => { const tx = `${fr(d)} : ${Math.round(d.ok / d.n * 100)} % sur ${d.n} réponse${d.n > 1 ? 's' : ''}`; return `<g class="pt"><title>${tx}</title><circle cx="${X(d.i)}" cy="${Y(d.ok / d.n)}" r="12" fill="transparent"/><circle class="d" cx="${X(d.i)}" cy="${Y(d.ok / d.n)}" r="4.5" fill="#5fe3c2" stroke="#10141b" stroke-width="2"/></g>`; }).join('');
  const table = on.slice().reverse().map(d => `<tr><td>${fr(d)}</td><td>${Math.round(d.ok / d.n * 100)} %</td><td>${d.n}</td></tr>`).join('');
  return `<svg class="curve" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Réussite par jour sur 30 jours, dernier jour ${Math.round(end.ok / end.n * 100)} %">${grid}<text x="${l}" y="${Hh - 4}">${fr(L[0])}</text><text x="${W - r}" y="${Hh - 4}" text-anchor="end">aujourd'hui</text>${line}${pts}<text class="v" x="${X(end.i) + 10}" y="${Y(end.ok / end.n) + 4}">${Math.round(end.ok / end.n * 100)} %</text></svg>` +
    `<details class="dt"><summary>Voir les chiffres</summary><table><thead><tr><th>Jour</th><th>Réussite</th><th>Réponses</th></tr></thead><tbody>${table}</tbody></table></details>`;
}
function drawStats() {
  const p = getProg();
  if (S.prog === '__draft') { $('statsBody').innerHTML = '<p class="hint">Enregistre la progression pour suivre tes résultats.</p>'; return; }
  const T = [...Array(12).keys()], hd = S.hands === 'both' ? '' : ' (' + HN[S.hands] + ')';
  const eKeys = Object.keys(STATS).filter(k => k.startsWith(`e|${S.mode}|`));
  const roms = [...new Set([...[1, 2, 3, 4, 5, 6, 7].map(d => defChord(d).rom), ...eKeys.map(k => k.split('|')[2])])];
  const row = (h, key, sub) => `<div class="srow"><h3>${h}</h3><div class="cells">${T.map(t => cell(tname(t), STATS[key(t)], t === S.tonic, sub)).join('')}</div></div>`;
  $('statsBody').innerHTML =
    '<div class="acts"><button class="btn main" id="sSess">Séance guidée (15 min)</button></div>' +
    `<div class="srow"><h3>Réussite par jour, 30 derniers jours</h3>${curveHTML()}</div>` +
    row(`Jouer${hd} : « ${esc(p.nm)} », justes du premier coup`, kP, ' essais') +
    row('Legato : notes communes tenues', kL, ' passages') +
    row(`En rythme${hd} : à temps, et meilleur tempo propre`, kR, ' attaques') +
    row(`Technique${hd} : ${EXOS[S.exo].toLowerCase()} sans faute`, kT, ' passages') +
    `<div class="srow"><h3>Oreille : degrés reconnus (${MODES[S.mode].nm.toLowerCase()})</h3><div class="cells">${roms.map(x => cell(x, STATS[`e|${S.mode}|${x}`], false, ' questions')).join('')}</div></div>` +
    `<p class="hint">Les pourcentages portent sur tes ${CO.HIST} dernières réponses. Avec « Priorité aux tonalités faibles », le hasard te ramène vers les cases ratées, lentes, anciennes ou jamais jouées.</p>` +
    `<div class="acts"><button class="btn" id="sExp">Sauvegarder mes progrès</button><label class="btn file">Restaurer<input type="file" id="sImp" accept=".json,application/json"></label><button class="btn" id="sReset">${S.sdel ? 'Confirmer : tout effacer' : 'Réinitialiser'}</button></div><p class="hint" id="sMsg" aria-live="polite">Les résultats restent dans ce navigateur : sauvegarde-les pour changer d'appareil.</p>`;
}
function exportAll() {
  const d = { format: 'cadran-harmonique-progres', version: 1, stats: STATS, days: DAYS, progressions: CUSTOM.map(({ id, nm, mode, st }) => ({ id, nm, mode, st })) };
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
  a.href = u; a.download = `cadran-harmonique-${CO.dayKey(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function importAll(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return "Ce n'est pas du JSON lisible."; }
  if (!d || d.format !== 'cadran-harmonique-progres') return "Ce fichier n'est pas une sauvegarde de progrès.";
  STATS = CO.cleanStats(d.stats); DAYS = CO.cleanDays(d.days);
  const ps = Array.isArray(d.progressions) ? d.progressions.filter(p => p && typeof p.id === 'string' && /^c[\d_]+$/.test(p.id) && CO.isMode(p.mode) && validSteps(p.st)).map(normCustom) : [];
  CUSTOM = [...CUSTOM.filter(p => !ps.some(x => x.id === p.id)), ...ps];
  saveCustom(); store.set('cadran.stats', STATS); store.set('cadran.days', DAYS);
  return `Progrès restaurés : ${Object.keys(STATS).length} cases, ${Object.keys(DAYS).length} jours.`;
}
const PLAYNM = { listen: 'Écouter', practice: 'Jouer', rhythm: 'En rythme', tech: 'Technique', ear: 'Oreille', harmo: 'Harmoniser' };
function drawSum() { $('sum').innerHTML = `<b>${esc(tname(S.tonic))} ${modeLow()}</b> · ${esc(S.play === 'tech' ? EXOS[S.exo] : getProg().nm)} · ${PLAYNM[S.play]}`; }
function render(center = true) { drawWheel(); drawNow(); drawPiano(center); drawStatus(); drawSum(); drawStaff(); drawSess(); saveSet(); }
function renderAll() { fillSelects(); drawAbout(); render(true); drawStats(); $('buildHint').hidden = !S.build; updateButtons(); }

// ---------- son ----------
// Toucher de pianiste : la note du haut chante, les notes communes avec l'accord d'avant sont plus discrètes, les doigts ne tombent pas à la milliseconde près.
function playRHnotes(notes, t, dur, dest, prev) {
  const top = notes[notes.length - 1];
  notes.forEach((m, i) => {
    const o = S.arp ? 0.09 * (i + 1) : Math.random() * 0.008, v = (m === top ? 0.17 : 0.142) * (prev && prev.includes(m) ? 0.88 : 1);
    AU.tone(m, t + o, Math.max(0.3, dur - o), v, dest, S.sound);
  });
}
const LHV = 0.16;
// Écoutes ponctuelles : un seul accord à la fois. L'ancien est étouffé quand le nouveau est frappé, comme en changeant la pédale.
let PV = null;
function preview(stop) { if (PV) AU.fade(PV, AU.now() + (stop ? 0 : 0.06)); PV = stop || !AU.ensure() ? null : AU.bus(); return PV; }
function playItem(it, t, dur = 1.8, dest) {
  if (!it || !AU.ensure()) return;
  const b = dest || preview(); t = t ?? AU.now() + 0.03;
  playRHnotes(it.rh, t, dur, b); it.lh.forEach(m => AU.tone(m, t, dur, LHV, b, S.sound));
}
// Notes du joueur : elles sonnent tant que la touche est tenue, ou tant que la pédale MIDI est enfoncée.
const KEYV = new Map(), PEDALED = new Set();
function keyOn(id, m, vel = 0.16) {
  if (!AU.ensure()) return;
  keyOff(id, 0, true); KEYV.set(id, AU.tone(m, AU.now() + 0.005, Infinity, vel, null, S.sound));
}
function keyOff(id, min = 0.15, force) {
  const v = KEYV.get(id); if (!v) return;
  if (S.pedal && !force && id[0] === 'm') { PEDALED.add(id); return; }
  KEYV.delete(id); PEDALED.delete(id); v.release(Math.max(AU.now(), v.t + min));
}
const keysOff = () => [...KEYV.keys()].forEach(id => keyOff(id, 0, true));

// ---------- transport (pas de la croche, horloge audio) ----------
function at(t, fn) { const id = setTimeout(() => { TO.delete(id); fn(); }, Math.max(0, (t - AU.now()) * 1000)); TO.add(id); }
const tList = () => S.play === 'harmo' ? (S.horig ? R : HV) : R;
const playing = () => TR.on && !TR.done;
const stepDur = (k, spb) => S.swing ? (k % 2 ? spb / 3 : spb * 2 / 3) : spb / 2;
let WAIT = 0;
function tStart(countIn) {
  if (!AU.ensure() || !R.length) return;
  tStop(true); preview(true);
  // Premier lancement : mieux vaut attendre un instant que commencer avec un autre son.
  if (!AU.isReady(S.sound) && !S.nowait) {
    const w = WAIT; S.msg = 'Chargement du piano…'; drawStatus();
    AU.ready(S.sound).then(() => { if (w !== WAIT) return; S.nowait = true; if (S.msg.startsWith('Chargement')) S.msg = ''; tStart(countIn); S.nowait = false; drawStatus(); });
    return;
  }
  if (S.play === 'harmo') S.idx = 0;
  if (!S.loop && S.idx >= R.length - 1) S.idx = 0;
  S.pv = null; TR.bus = AU.bus();
  EV = [];
  Object.assign(TR, { on: true, done: false, first: true, bpm: S.bpm, ton: S.tonic, tour: { ...zero(), ton: S.tonic, bpm: S.bpm }, next: AU.now() + 0.08, step: 0, ci: S.idx, count: countIn && S.countin ? 4 : 0, L: tList() });
  TR.total = TR.count;
  TR.iv = setInterval(pump, 25); pump(); updateButtons();
}
function tStop(silent, ring) {
  WAIT++;
  if (TR.iv) clearInterval(TR.iv); TR.iv = null;
  TO.forEach(clearTimeout); TO.clear();
  // Fin naturelle : on laisse le dernier accord s'éteindre tout seul.
  if (TR.on && TR.bus) AU.fade(TR.bus, AU.now() + (ring ? 3 : 0));
  TR.on = false;
  EV = [];
  if (!silent) { if (/^(Décompte|Chargement)/.test(S.msg)) S.msg = ''; drawStatus(); updateButtons(); }
}
// En rythme, on programme plus tôt : les notes jouées un peu en avance doivent trouver leur événement.
function pump() {
  // Onglet en arrière-plan : le navigateur ne réveille la page qu'une fois par seconde, on programme donc plus loin.
  const la = document.hidden ? 1.6 : S.play === 'rhythm' ? 0.32 : 0.12;
  if (TR.on && TR.next < AU.now() - 0.3) TR.next = AU.now() + 0.05;
  while (TR.on && !TR.done && TR.next < AU.now() + la) {
    if (TR.step === 0) TR.bpm = S.bpm;
    const spb = 60 / TR.bpm, d = TR.count > 0 ? spb : stepDur(TR.step, spb); tick(TR.next, spb); TR.next += d;
  }
}
function tick(t, spb) {
  if (TR.count > 0) { const n = TR.count; AU.click(t, n === TR.total, TR.bus); at(t, () => { S.msg = 'Décompte : ' + n; drawStatus(); }); TR.count--; return; }
  const L = TR.L, i = TR.ci, it = L[i], steps = chordBeats(it) * 2, k = TR.step, rhythm = S.play === 'rhythm';
  const sdur = j => { let s = 0; for (let x = k; x < Math.min(steps, k + j); x++) s += stepDur(x, spb); return s; };
  if (k === 0) { const tn = TR.ton; at(t, () => onChordStart(i, L, tn)); if (rhythm) expect(it, steps, t, spb); }
  // Mains séparées : l'app joue la main que tu ne travailles pas.
  const other = h => !rhythm || S.acc || (S.hands !== 'both' && S.hands !== h);
  const ped = pedalled(S), last = i >= L.length - 1 && (!S.loop || S.play === 'harmo'), prev = i ? L[i - 1] : L[L.length - 1];
  // Avec la pédale, l'accord déborde un peu sur le suivant : les étouffoirs ne retombent qu'une fois la nouvelle harmonie frappée.
  const link = last ? 1.2 : Math.min(0.09, spb * 0.15), hits = h => ped ? sustain(h, steps) : h, len2 = (len, q) => ped ? sdur(len) + link : sdur(len) * q;
  if (other('rh')) for (const [s, notes, len] of hits(rhHits(it, steps, VO()))) if (s === k) playRHnotes(notes, t, len2(len, 0.97), TR.bus, S.rhr === 'hold' && !TR.first ? prev.rh : null);
  if (other('lh')) for (const [s, notes, len] of hits(lhHits(it, steps, VO()))) if (s === k) notes.forEach(m => AU.tone(m, t, len2(len, 0.95), LHV, TR.bus, S.sound));
  if (S.play === 'harmo' && k === 0 && MEL[i] != null) AU.tone(MEL[i], t, len2(steps, 0.95), 0.2, TR.bus, S.sound);
  if (S.metro && k % 2 === 0) AU.click(t, k === 0, TR.bus);
  if (k % 2 === 0) at(t, () => pulse(k === 0));
  TR.step++;
  if (TR.step >= steps) {
    TR.step = 0; TR.first = false;
    const tEnd = t + stepDur(k, spb);
    if (i >= L.length - 1) {
      const stop = !S.loop || S.play === 'harmo';
      if (stop) TR.done = true;
      else {
        TR.ci = 0;
        if (S.rndKey && S.play !== 'harmo') { TR.L = nextRound(); TR.ton = nextTon(); }
      }
      if (rhythm) { const tour = TR.tour; TR.tour = { ...zero(), ton: TR.ton, bpm: S.bpm }; at(tEnd + 0.3 + lag(), () => closeTour(tour)); }
      if (stop) at(tEnd + (rhythm ? 0.32 + lag() : 0), () => tStop(false, true));
    } else TR.ci = i + 1;
  }
}
function onChordStart(i, L, tonic) {
  // Nouveau tour dans une nouvelle tonalité : l'affichage bascule ici, quand l'accord commence vraiment.
  if (S.play !== 'harmo' && L !== R) { R = L; S.tonic = tonic; S.nt = null; fillSelects(); drawStats(); }
  S.idx = i; S.pv = null;
  if (S.play === 'listen' || S.play === 'harmo') S.msg = '';
  if (S.play === 'rhythm') { CARRY.clear(); held().forEach(m => CARRY.add(m)); if (S.msg.startsWith('Décompte')) S.msg = ''; }
  render(true);
}

// ---------- validation : Jouer ----------
function check() {
  if (S.play !== 'practice' || S.lock || !R.length) return;
  const it = R[S.idx], H = held(), J = judge(it, H, jo());
  const nameOf = x => S.valid === 'exact' ? labm(x, it) : pcn(it, x), names = a => a.map(nameOf).join(', ');
  if (!S.fresh) { S.fbk = ''; S.msg = J.ok ? 'Mêmes touches : rejoue au moins une note.' : ''; drawStatus(); return; }
  if (!H.size) { S.tried = false; S.msg = ''; S.fbk = ''; S.sub = ''; drawStatus(); return; }
  if (J.ok) {
    const now = performance.now(), g = legato(S.prevPlayed, it, CARRY, jo());
    if (g.common) stat(kL(), g.kept === g.common);
    S.leg = g.common ? `legato : ${g.kept} note${g.kept > 1 ? 's' : ''} commune${g.kept > 1 ? 's' : ''} tenue${g.kept > 1 ? 's' : ''} sur ${g.common}` : '';
    stat(kP(), !S.missed, now - S.tShown);
    S.ok++; S.streak = S.missed ? 0 : S.streak + 1; S.lock = true; S.reveal = true; S.msg = 'Juste.'; S.fbk = 'ok'; S.played = J.played; S.okAt = now; feel(it);
    render(false); ADV = setTimeout(advance, S.sub ? 1300 : 750);
    return;
  }
  if (J.extra.length) {
    if (!S.tried) { S.err++; S.streak = 0; S.tried = true; S.missed = true; }
    S.fbk = 'bad';
    S.msg = showT() ? 'En trop : ' + names(J.extra) + (J.miss.length ? ' · il manque : ' + names(J.miss) : '') : (S.valid === 'exact' ? 'Pas les bonnes touches.' : "Une note n'appartient pas à l'accord.");
  } else if (J.miss.length) { S.fbk = ''; S.msg = showT() ? 'Il manque : ' + names(J.miss) : 'Encore ' + J.miss.length + ' note' + (J.miss.length > 1 ? 's' : '') + '.'; }
  else if (!J.shape) {
    const p = partOf(it, S.hands); S.fbk = '';
    S.msg = 'Bonnes notes, autre position demandée' + (showT() ? ' : ' + [p.rh.length ? pcn(it, mod12(p.rh[0])) + ' en bas à droite' : '', p.lh.length ? pcn(it, mod12(p.lh[0])) + ' en bas à gauche' : ''].filter(Boolean).join(', ') : '') + '.';
  } else { S.fbk = ''; S.msg = 'Relâche : ' + J.stale.map(m => noOct(labm(m, it))).join(', ') + '.'; }
  drawStatus();
}
// Legato et toucher de l'accord réussi.
function feel(it) {
  const nr = partOf(it, S.hands).rh.length, pl = [...S.played].sort((a, b) => a - b);
  const hit = pl.map((m, i) => ({ m, ...HITS.get(m), hand: i >= pl.length - nr ? 'rh' : 'lh' })).filter(x => x.v);
  S.sub = [S.leg, ...(hit.length > 1 ? CO.touch(hit) : [])].filter(Boolean).join(' · ');
}
// Accord suivant : après une courte pause, ou tout de suite si le joueur enchaîne déjà.
function advance() {
  if (!S.lock) return;
  LATCH.clear(); const H = held(), played = S.played.filter(m => H.has(m));
  S.msg = ''; S.fbk = ''; let msg = '';
  if (S.idx >= R.length - 1) {
    if (S.rndKey) { S.tonic = nextTon(); rebuild(true); fillSelects(); msg = `Tour terminé. Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`; }
    else if (S.loop) { S.idx = 0; msg = 'Tour terminé, on recommence.'; }
    else msg = 'Progression terminée. Bravo.';
  } else S.idx++;
  attempt(played); S.msg = msg; render(true); drawStats();
}

// ---------- validation : En rythme ----------
const lag = () => AU.latency() + S.lat / 1000;
const rValid = () => S.valid === 'exact' ? 'exact' : 'notes';
function expect(it, steps, t, spb) {
  const dur = (a, n) => { let s = 0; for (let x = a; x < a + n; x++) s += stepDur(x, spb); return s; }, tour = TR.tour;
  EV = EV.filter(e => e.t > AU.now() - 1);
  for (const e of expected(it, steps, VO(), { hands: S.hands, valid: rValid(), scope: S.scope, dur, t0: t + lag() })) {
    e.tour = tour; EV.push(e);
    at(e.t + e.win + 0.03, () => { if (!e.done) { e.done = true; gradeEv(e, 'miss'); } });
  }
}
function rhythmHit(m, t) {
  if (S.play !== 'rhythm' || !TR.on || !EV.length || t < EV[0].t - EV[0].win) return;
  const h = matchHit(EV, m, t, rValid());
  if (h.ev) gradeEv(h.ev, gradeOf(h.off, Math.min(tolOf(TR.bpm), h.ev.win)), h.off * 1000);
  else if (h.extra && S.scope === 'full') { TR.tour.x++; S.rg.tot.x++; S.fbk = 'bad'; S.msg = 'Note en trop.'; drawStatus(); }
}
function gradeEv(e, k, off) {
  e.tour[k]++; S.rg.tot[k]++; stat(kR(e.tour.ton), k === 'on');
  S.fbk = k === 'on' ? 'ok' : 'bad';
  S.msg = `${e.hand === 'rh' ? 'Main droite' : 'Main gauche'}, temps ${beatName(e.k)} : ` + { on: 'à temps', late: 'en retard', early: 'en avance', miss: 'manqué' }[k] + (off !== undefined ? ` (${off > 0 ? '+' : ''}${Math.round(off)} ms)` : '') + '.';
  drawStatus();
}
function closeTour(t) {
  const n = t.on + t.late + t.early + t.miss; if (!n) return;
  let up = '';
  if (CO.isClean(t)) { const k = kR(t.ton); STATS[k] = { ...STATS[k], bpm: Math.max(STATS[k].bpm || 0, t.bpm) }; store.set('cadran.stats', STATS); }
  if (S.ramp) {
    const l = CO.ladder(S.ladder, S.bpm, t); S.ladder = { good: l.good, bad: l.bad };
    if (l.bpm !== S.bpm) { up = l.bpm > S.bpm ? ` Trois tours propres : on passe à ${l.bpm} BPM.` : ` On redescend à ${l.bpm} BPM pour nettoyer.`; S.bpm = l.bpm; writeCtl('bpm'); }
  }
  S.rg.last = `Dernier tour : ${t.on} à temps sur ${n}.${up}`;
  drawStatus(); drawStats(); saveSet();
}
function onInput() { drawPiano(false); if (S.play === 'practice') check(); }
// Point d'entrée unique des notes jouées. ms : horodatage performance.now ; vel : 0 si l'appareil n'en donne pas.
function noteOn(m, set, ms, vel = 0) {
  if (S.lock) {
    // Dernier doigt du même accord (note doublée aux deux mains, par exemple) : il ne lance pas le suivant.
    if (ms - S.okAt < 250) {
      set.add(m); HITS.set(m, { t: ms / 1000, v: vel });
      const it = R[S.idx], k = S.valid === 'exact' ? x => x : mod12, p = partOf(it, S.hands);
      if ([...p.lh, ...p.rh].some(x => k(x) === k(m))) { S.played = [...S.played, m]; feel(it); }
      drawPiano(false); drawStatus(); return;
    }
    advance();
  }
  set.add(m); CARRY.delete(m); HITS.set(m, { t: ms / 1000, v: vel }); S.fresh = true;
  rhythmHit(m, AU.now() - Math.max(0, performance.now() - ms) / 1000);
  techOn(m, ms / 1000, vel);
  onInput();
}
function noteOff(m, set) { set.delete(m); if (!held().has(m)) CARRY.delete(m); onInput(); }

// ---------- MIDI ----------
function midiMsg(e) {
  const [st, n, vel] = e.data, c = st & 0xf0;
  if (c === 0xb0 && n === 64) { S.pedal = vel >= 64; if (!S.pedal) [...PEDALED].forEach(id => keyOff(id, 0)); midiStatus(); return; }
  if (c === 0xb0 && (n === 120 || n === 123)) { MID.clear(); keysOff(); onInput(); return; }
  if (c === 0x90 && vel > 0) {
    if (S.echo) keyOn('m' + n, n, 0.03 + vel / 127 * 0.23);
    noteOn(n, MID, e.timeStamp || performance.now(), vel);
  } else if (c === 0x80 || c === 0x90) { keyOff('m' + n, 0.03); noteOff(n, MID); }
}
function midiStatus() {
  if (!MIDIA) return;
  let n = 0; MIDIA.inputs.forEach(() => n++);
  $('midiSt').textContent = (n ? `${n} entrée${n > 1 ? 's' : ''} MIDI connectée${n > 1 ? 's' : ''}.` : 'Accès accordé, mais aucun clavier détecté : branche-le, il sera pris en compte.') + (S.pedal ? ' Pédale enfoncée (elle prolonge le son, sans compter pour la validation).' : '');
}
function bindMidi() { MIDIA.inputs.forEach(inp => { inp.onmidimessage = midiMsg; }); midiStatus(); }
async function initMidi() {
  if (!navigator.requestMIDIAccess) { $('midiSt').textContent = "Ce navigateur ne gère pas le MIDI (Safari et iPhone notamment). Utilise Chrome ou Edge sur ordinateur, ou le clavier d'ordinateur."; return; }
  try { MIDIA = await navigator.requestMIDIAccess(); bindMidi(); MIDIA.onstatechange = () => { MID.clear(); keysOff(); bindMidi(); onInput(); }; store.set('cadran.midi', 1); }
  catch (e) { $('midiSt').textContent = "Accès MIDI refusé ici (l'aperçu bloque probablement le MIDI). Ouvre la version GitHub Pages, ou utilise le clavier d'ordinateur."; }
}

// ---------- modes ----------
function setPlayMode(m) {
  if (!PLAY.includes(m)) m = 'listen';
  tStop(true); if (S.tk?.bus) techPlay();
  Object.assign(S, { play: m, ladder: { good: 0, bad: 0 }, msg: '', fbk: '', tried: false, pv: null, reveal: false, lock: false, ok: 0, err: 0, streak: 0, horig: false });
  LATCH.clear(); attempt([]);
  if (m === 'ear') { S.ear.cnt = 0; buildEar(); }
  if (m === 'tech') buildTech();
  if (m === 'harmo') newMelody();
  if (m === 'rhythm') { S.rg.tot = zero(); S.rg.last = ''; }
  S.tShown = performance.now();
  updateButtons(); render(true);
}
function updateButtons() {
  const m = S.play, pl = playing();
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); slide('modes');
  $('ico').style.d = $('ico').getAttribute(pl || (m === 'tech' && S.tk?.bus) ? 'data-stop' : 'data-go');
  $('playT').textContent = { listen: pl ? 'Pause' : 'Lecture', practice: "Écouter l'accord", rhythm: pl ? 'Arrêter' : 'Démarrer', tech: S.tk?.bus ? 'Arrêter' : 'Écouter', ear: 'Réécouter', harmo: pl && !S.horig ? 'Arrêter' : 'Écouter ton harmonisation' }[m];
  $('play').disabled = m === 'harmo' && !pl && S.hans.some(x => !x);
  $('again').textContent = m === 'ear' ? 'Question suivante' : m === 'harmo' ? 'Rejouer la note' : 'Réécouter';
  $('again').hidden = ['rhythm', 'practice', 'tech'].includes(m);
  $('clear').hidden = !['practice', 'harmo', 'tech'].includes(m);
  $('clear').textContent = m === 'harmo' ? 'Nouvelle mélodie' : m === 'tech' ? 'Recommencer' : 'Effacer mes notes';
  $('alt').hidden = m !== 'harmo'; $('alt').textContent = pl && S.horig ? 'Arrêter' : "Écouter l'original";
  $('prev').hidden = $('next').hidden = m === 'ear' || m === 'tech';
  document.querySelectorAll('[data-for]').forEach(e => { e.hidden = !e.dataset.for.split(' ').includes(m); });
}
function goto(i) {
  S.pv = null; const n = R.length;
  if (i >= n) i = S.loop ? 0 : n - 1;
  if (i < 0) i = S.loop ? n - 1 : 0;
  S.idx = i;
  if (S.play === 'practice') { LATCH.clear(); attempt([]); S.msg = ''; S.fbk = ''; }
  if (S.play === 'harmo') { S.msg = ''; S.fbk = ''; render(true); playMel(); return; }
  if (playing()) { tStart(false); return; }
  render(true);
  if (S.play === 'listen') playItem(view());
}
function pickNode(d, inn) {
  if (S.build && DRAFT) {
    const c = inn ? R.find(q => q.d === d && q.f === 'X') : (R.find(q => q.d === d && q.f !== 'X') || defChord(d));
    DRAFT.st.push(c ? [...c.step] : [d, MODES[S.mode].def[d - 1], 0, '', 1]);
    rebuild(false); S.idx = R.length - 1; drawAbout(); render(true); playItem(view()); return;
  }
  if (S.play === 'ear') { earAnswer(d, inn); return; }
  if (S.play === 'harmo') { harmoAnswer(d, inn); return; }
  if (S.play === 'tech') { if (!inn) playItem(voiceOne(defChord(d), null)); return; }
  const n = R.length, want = c => c.d === d && (c.f === 'X') === inn;
  for (let k = 1; k <= n; k++) { const j = (S.idx + k) % n; if (want(R[j])) { goto(j); return; } }
  const base = inn ? null : defChord(d); if (!base) return;
  const v = voiceOne(base, R[S.idx]);
  if (S.play !== 'listen') { playItem(v); return; }
  S.pv = v; render(true); playItem(v);
}
function startBuild(copy) {
  const p = getProg();
  DRAFT = { id: copy ? null : p.custom ? p.id : null, mode: S.mode, lv: 'Mes progressions', nm: copy ? '' : p.custom ? p.nm : '', st: normSteps(p.st), why: '', tip: '', custom: 1 };
  S.prevProg = S.prog; S.prog = '__draft'; S.build = true; tStop(); rebuild(false); renderAll();
}
function endBuild(save) {
  if (save && DRAFT) {
    const nm = (DRAFT.nm || '').trim() || 'Ma progression ' + (CUSTOM.length + 1);
    const rec = normCustom({ id: DRAFT.id || 'c' + Date.now(), mode: S.mode, nm, st: DRAFT.st });
    const i = CUSTOM.findIndex(p => p.id === rec.id); if (i >= 0) CUSTOM[i] = rec; else CUSTOM.push(rec);
    saveCustom(); S.prog = rec.id;
  } else S.prog = S.prevProg && allP().some(p => p.id === S.prevProg) ? S.prevProg : firstOf(S.mode).id;
  S.build = false; DRAFT = null; rebuild(!save); renderAll();
}
function applyPreset(id) { const p = PRESETS.find(x => x.id === id); if (p) applySet(p.s); }
function applySet({ play, ...rest }) {
  if (S.build) { S.build = false; DRAFT = null; }
  Object.assign(S, rest);
  if (rest.mode && !rest.prog) S.prog = firstOf(S.mode).id;
  if (!allP().some(x => x.id === S.prog && x.mode === S.mode)) S.prog = firstOf(S.mode).id;
  cfg.sol = S.sol; syncControls(); rebuild(true);
  setPlayMode(play || S.play); renderAll();
  if (S.play === 'ear') earPlay();
}

// ---------- réglages gardés d'une visite à l'autre ----------
let SV = null;
const settings = () => Object.fromEntries(Object.keys(S0).map(k => [k, S[k]]));
function saveSet() { if (S.sess || S.build) return; clearTimeout(SV); SV = setTimeout(() => { if (!S.sess && !S.build) store.set('cadran.settings', settings()); }, 300); }
// Ne garde que des valeurs du bon type et réellement proposées par l'interface.
function sane(src) {
  const o = {};
  for (const k of Object.keys(S0)) {
    const v = src[k]; if (typeof v !== typeof S0[k] || (typeof v === 'number' && !Number.isFinite(v))) continue;
    const e = CT[k] === 's' || k === 'beats' ? $(k) : null; if (e && ![...e.options].some(x => x.value === String(v))) continue;
    o[k] = k === 'bpm' ? Math.min(180, Math.max(40, Math.round(v))) : k === 'lat' ? Math.min(150, Math.max(-150, v)) : k === 'vol' ? Math.min(100, Math.max(0, Math.round(v))) : k === 'glass' ? Math.min(90, Math.max(10, Math.round(v))) : v;
  }
  if (!CO.isMode(o.mode)) delete o.mode;
  if (!(Number.isInteger(o.tonic) && o.tonic >= 0 && o.tonic < 12)) delete o.tonic;
  return o;
}

// ---------- séance guidée ----------
let SI = null;
const mmss = x => Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0');
function startSession() {
  if (S.build) return;
  const plan = CO.planSession({ stats: STATS, days: DAYS, progs: allP(), levels: LV, mode: S.mode, tonic: S.tonic, now: Date.now() });
  S.sess = { plan, i: -1, left: 0, n: 0, ok: 0, saved: S.sess ? S.sess.saved : settings() };
  clearInterval(SI); SI = setInterval(() => { if (!S.sess || document.hidden || S.sess.left <= 0) return; S.sess.left--; drawSess(); }, 1000);
  closeDrawer(); nextBlock();
}
function nextBlock() {
  const x = S.sess; x.i++;
  if (x.i >= x.plan.length) { endSession(); return; }
  x.left = x.plan[x.i].min * 60; applySet(x.plan[x.i].s);
}
function endSession() {
  const { n, ok, saved } = S.sess; clearInterval(SI); S.sess = null;
  applySet({ ...saved, play: 'listen' }); S.idx = Math.min(saved.idx, R.length - 1);
  S.msg = n ? `Séance terminée : ${n} réponse${n > 1 ? 's' : ''}, ${Math.round(ok / n * 100)} % réussies.` : 'Séance arrêtée.';
  render(true);
}
function drawSess() {
  const x = S.sess, b = x && x.plan[x.i]; $('sess').hidden = !b; if (!b) return;
  $('sessT').textContent = `Séance ${x.i + 1}/${x.plan.length} · ${b.nm} · ${x.left > 0 ? mmss(x.left) : 'temps écoulé'}`;
  $('sessN').textContent = x.i === x.plan.length - 1 ? 'Terminer' : 'Étape suivante';
}

// ---------- présentation ----------
const INTRO = [
  ['Le cadran', "Les sept degrés de la tonalité sont placés comme sur une horloge. L'aiguille suit la progression, les couleurs donnent la fonction (repos, départ, tension), et les accords hors gamme sont sur l'anneau intérieur."],
  ['Le clavier', "Bleu : main gauche, vert : main droite, chiffres : doigts. Les contours pointillés annoncent l'accord suivant. La ligne « Mouvement » montre les notes qui restent et celles qui bougent : c'est le cœur de l'enchaînement."],
  ['Six façons de travailler', "Écouter pour découvrir, Jouer pour valider au clavier (MIDI, ordinateur ou clic), En rythme sur le métronome, Technique pour les gammes et arpèges, Oreille pour reconnaître les degrés, Harmoniser pour mettre des accords sous une mélodie. Pas d'idée ? Lance la séance guidée de 15 minutes. Tout se règle dans le menu « Réglages » en haut à droite, qui se replie quand tu as fini."]
];
let introI = 0;
function showIntro(i) {
  introI = i; const [t, x] = INTRO[i];
  $('istep').textContent = `${i + 1} / ${INTRO.length}`; $('ititle').textContent = t; $('itext').textContent = x;
  $('inext').textContent = i === INTRO.length - 1 ? "C'est parti" : 'Suivant';
  $('intro').hidden = false; $('inext').focus();
}
function closeIntro() { $('intro').hidden = true; store.set('cadran.intro', 1); }

// ---------- contrôles ----------
const CT = { bpm: 'n', beats: 'n', lat: 'n', vol: 'n', glass: 'n', sus: 'c', metro: 'c', countin: 'c', arp: 'c', loop: 'c', eighths: 'c', swing: 'c', names: 'c', rndKey: 'c', weak: 'c', acc: 'c', earCad: 'c', echo: 'c', ahead: 'c', staff: 'c', ramp: 'c', earMove: 'c', earInv: 'c',
  rhr: 's', sound: 's', room: 's', voicing: 's', inv: 's', lh: 's', help: 's', earPool: 's', earLen: 's', valid: 's', hands: 's', scope: 's', exo: 's', oct: 's', sol: 'b' };
const readCtl = k => { const e = $(k), t = CT[k]; return t === 'c' ? e.checked : t === 'n' ? +e.value : t === 'b' ? e.value === '1' : e.value; };
function writeCtl(k) {
  const e = $(k), t = CT[k], v = S[k];
  if (t === 'c') e.checked = !!v; else if (t === 'b') e.value = v ? '1' : '0'; else e.value = String(v);
  if (k === 'bpm') $('bpmv').textContent = v;
  if (k === 'lat') $('latv').textContent = v;
  if (k === 'vol') { $('volv').textContent = v; AU.setVolume(v); }
  if (k === 'glass') { $('glassv').textContent = v; document.documentElement.style.setProperty('--tint', v / 100); document.documentElement.style.setProperty('--ptint', Math.min(0.92, v / 100 + 0.2)); }
  if (k === 'room') AU.setRoom(v);
  if (k === 'sound') { AU.load(v); drawSound(); }
}
function drawSound() {
  const p = AU.progress(), el = $('sndSt');
  el.textContent = !AU.isSampled(S.sound) || p.done === p.total ? '' : p.failed ? 'Piano non chargé (connexion ?) : son de synthèse en attendant.' : `Chargement du piano : ${Math.round(p.done / p.total * 100)} %`;
}
AU.watch(drawSound);
const syncControls = () => Object.keys(CT).forEach(writeCtl);
function onCtl(k) {
  if (k === 'bpm') { $('bpmv').textContent = S.bpm; S.ladder = { good: 0, bad: 0 }; drawSum(); drawStatus(); }
  if (k === 'lat') $('latv').textContent = S.lat;
  if (['vol', 'room', 'sound', 'glass'].includes(k)) writeCtl(k);
  if (k === 'sound' || k === 'room') AU.ready(S.sound).then(() => { if (!playing() && S.play === 'listen') playItem(view()); });
  if (['voicing', 'inv', 'lh'].includes(k)) { rebuild(false); render(true); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); }
  if (k === 'sol') { cfg.sol = S.sol; renderAll(); }
  if (['help', 'loop', 'ahead', 'staff', 'ramp', 'rndKey'].includes(k)) render(true);
  if (k === 'names') drawPiano(false);
  if (k === 'hands' || k === 'valid') { const pl = playing(); S.ladder = { good: 0, bad: 0 }; if (S.play === 'tech') buildTech(); else attempt([]); S.msg = ''; S.fbk = ''; render(true); drawStats(); if (pl) tStart(false); }
  if (k === 'scope' && playing()) tStart(false);
  if (k === 'exo' || k === 'oct') { if (S.tk?.bus) techPlay(); buildTech(); S.msg = ''; S.sub = ''; S.fbk = ''; render(true); drawStats(); }
  if (['earPool', 'earLen', 'earInv'].includes(k) && S.play === 'ear') { buildEar(); render(true); earPlay(); }
  if (k === 'earMove') render(true);
  saveSet();
}
for (const k of Object.keys(CT)) $(k).addEventListener(CT[k] === 'n' && k !== 'beats' ? 'input' : 'change', () => { S[k] = readCtl(k); onCtl(k); });

$('sessBtn').addEventListener('click', startSession);
$('sessN').addEventListener('click', nextBlock);
$('sessX').addEventListener('click', endSession);
$('mode').addEventListener('change', e => { S.mode = e.target.value; if (S.build) { S.build = false; DRAFT = null; } S.prog = firstOf(S.mode).id; S.del = null; tStop(); rebuild(true); renderAll(); if (S.play === 'ear') earPlay(); });
$('ton').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; S.tonic = +b.dataset.t; rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'ear') earPlay(); });
$('rnd').addEventListener('click', () => { S.tonic = pickTonic(); rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); else if (S.play === 'ear') earPlay(); else if (S.play === 'harmo') playMel(); });
$('prog').addEventListener('change', e => { if (e.target.value === '__draft') return; if (S.build) { S.build = false; DRAFT = null; } S.prog = e.target.value; S.mode = getProg().mode; S.del = null; tStop(); rebuild(true); renderAll(); });
$('preset').addEventListener('change', e => { applyPreset(e.target.value); e.target.value = ''; });
$('modes').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { setPlayMode(b.dataset.m); drawStats(); if (S.play === 'ear') earPlay(); else if (S.play === 'harmo') playMel(); } });
$('about').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p) { if (S.build) return; S.prog = b.dataset.p; S.del = null; S.xio = null; tStop(); rebuild(true); renderAll(); return; }
  const id = b.id;
  if (id === 'bNew') { S.del = null; S.xio = null; startBuild(true); return; }
  if (id === 'bEdit') { S.del = null; S.xio = null; startBuild(false); return; }
  if (id === 'bDel') { const pid = S.prog; if (S.del !== pid) { S.del = pid; drawAbout(); return; } CUSTOM = CUSTOM.filter(p => p.id !== pid); saveCustom(); S.del = null; S.prog = firstOf(S.mode).id; rebuild(true); renderAll(); return; }
  if (id === 'bExp') { S.xio = S.xio === 'exp' ? null : 'exp'; drawAbout(); return; }
  if (id === 'bImp') { S.xio = S.xio === 'imp' ? null : 'imp'; drawAbout(); return; }
  if (id === 'xclose') { S.xio = null; drawAbout(); return; }
  if (id === 'xcopy') { const t = $('xout'); try { await navigator.clipboard.writeText(t.value); $('xmsg').textContent = 'Copié dans le presse-papiers.'; } catch (err) { t.select(); $('xmsg').textContent = 'Copie refusée ici : le texte est sélectionné, copie-le à la main.'; } return; }
  if (id === 'ximp') { const msg = importJSON($('xin').value); S.xio = 'imp'; renderAll(); $('xmsg').textContent = msg; return; }
  if (id === 'bAdd' && DRAFT) { DRAFT.st.push([1, MODES[S.mode].def[0], 0, '', 1]); rebuild(false); S.idx = R.length - 1; drawAbout(); render(true); return; }
  if (id === 'bSave') { endBuild(true); return; }
  if (id === 'bCancel') { endBuild(false); return; }
  if (b.dataset.x !== undefined && DRAFT && DRAFT.st.length > 1) { DRAFT.st.splice(+b.dataset.x, 1); rebuild(false); drawAbout(); render(true); }
});
$('about').addEventListener('change', e => {
  if (e.target.id === 'xfile' && e.target.files[0]) { e.target.files[0].text().then(t => { const msg = importJSON(t); S.xio = 'imp'; renderAll(); $('xmsg').textContent = msg; }); return; }
  const s = e.target.closest('select[data-k]'); if (!s || !DRAFT) return;
  const i = +s.closest('.brow').dataset.i, k = +s.dataset.k;
  DRAFT.st[i][k] = k === 1 ? s.value : +s.value;
  rebuild(false); S.idx = Math.min(i, R.length - 1); render(true); playItem(view());
});
$('about').addEventListener('input', e => { if (e.target.id === 'bname' && DRAFT) DRAFT.nm = e.target.value; });
$('stats').addEventListener('click', e => {
  if (e.target.id === 'sSess') { startSession(); return; }
  if (e.target.id === 'sExp') { exportAll(); return; }
  if (e.target.id !== 'sReset') return;
  if (!S.sdel) { S.sdel = true; drawStats(); return; }
  STATS = {}; DAYS = {}; store.set('cadran.stats', STATS); store.set('cadran.days', DAYS); S.sdel = false; drawStats();
});
$('stats').addEventListener('change', e => { if (e.target.id === 'sImp' && e.target.files[0]) e.target.files[0].text().then(t => { const m = importAll(t); renderAll(); $('sMsg').textContent = m; }); });
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) goto(+b.dataset.i); });
$('nodes').addEventListener('click', e => { const g = e.target.closest('[data-d]'); if (g) pickNode(+g.dataset.d, g.dataset.in === '1'); });
$('piano').addEventListener('pointerdown', e => {
  const r = e.target.closest('[data-m]'); if (!r) return;
  const m = +r.dataset.m; keyOn('p' + e.pointerId, m);
  const now = performance.now();
  if (S.play === 'practice') { if (LATCH.has(m) && !S.lock) noteOff(m, LATCH); else noteOn(m, LATCH, now); }
  else if (S.play === 'rhythm' || S.play === 'tech') noteOn(m, new Set(), now);
});
$('play').addEventListener('click', () => {
  const m = S.play;
  if (m === 'practice') { playItem(R[S.idx]); return; }
  if (m === 'ear') { earPlay(); return; }
  if (m === 'tech') { techPlay(); return; }
  if (m === 'harmo') { if (playing() && !S.horig) tStop(); else { S.horig = false; tStart(false); } return; }
  if (playing()) tStop(); else tStart(true);
});
$('alt').addEventListener('click', () => { if (playing() && S.horig) tStop(); else { S.horig = true; tStart(false); } });
$('prev').addEventListener('click', () => goto(S.idx - 1));
$('next').addEventListener('click', () => goto(S.idx + 1));
$('again').addEventListener('click', () => { if (S.play === 'ear') earNext(); else if (S.play === 'harmo') playMel(); else playItem(view()); });
$('clear').addEventListener('click', () => {
  if (S.play === 'harmo') { tStop(); newMelody(); S.msg = ''; S.fbk = ''; render(true); updateButtons(); playMel(); return; }
  if (S.play === 'tech') { buildTech(); S.msg = ''; S.sub = ''; S.fbk = ''; render(true); return; }
  LATCH.clear(); MID.clear(); KBH.clear(); KDOWN.clear(); attempt([]); S.msg = ''; S.fbk = ''; drawPiano(false); drawStatus();
});
$('midiBtn').addEventListener('click', initMidi);
$('introBtn').addEventListener('click', () => showIntro(0));
$('inext').addEventListener('click', () => { if (introI < INTRO.length - 1) showIntro(introI + 1); else closeIntro(); });
$('iskip').addEventListener('click', closeIntro);
$('intro').addEventListener('keydown', e => { if (e.key === 'Escape') closeIntro(); });

const typing = t => t && t.closest && t.closest('select,input,textarea');
document.addEventListener('keydown', e => {
  if (!$('intro').hidden || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code in KB) { if (e.repeat) return; e.preventDefault(); const m = 60 + 12 * KOCT + KB[e.code]; KDOWN.set(e.code, m); keyOn(e.code, m); noteOn(m, KBH, performance.now()); return; }
  if ((e.code === 'KeyZ' || e.code === 'KeyX') && !e.repeat) { KOCT = Math.max(-2, Math.min(1, KOCT + (e.code === 'KeyX' ? 1 : -1))); $('koct').textContent = 'Octave du clavier : C' + (4 + KOCT) + '.'; return; }
  if (e.target.closest && e.target.closest('button,.node')) return;
  if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  else if (e.key === 'ArrowRight' && !['ear', 'tech'].includes(S.play)) goto(S.idx + 1);
  else if (e.key === 'ArrowLeft' && !['ear', 'tech'].includes(S.play)) goto(S.idx - 1);
});
document.addEventListener('keyup', e => { if (KDOWN.has(e.code)) { const m = KDOWN.get(e.code); KDOWN.delete(e.code); keyOff(e.code); noteOff(m, KBH); } });
// Un clic est bref : la note garde une durée minimale pour qu'on l'entende vraiment.
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => keyOff('p' + e.pointerId, 0.7));
window.addEventListener('blur', () => { keysOff(); if (KBH.size) { KBH.forEach(m => CARRY.delete(m)); KBH.clear(); KDOWN.clear(); onInput(); } });
const pianoRO = new ResizeObserver(() => { const b = $('pscroll'); if (b.clientWidth + 'x' + Math.max(90, b.clientHeight) !== lastW) drawPiano(true); });
pianoRO.observe($('pscroll'));

// ---------- panneau déroulant ----------
const drawerOpen = () => $('drawer').classList.contains('open');
// Le panneau se déplie depuis le bouton des réglages (sur téléphone, il monte du bas : voir app.css).
function setDrawer(on) {
  const d = $('drawer'), b = $('menuBtn');
  d.style.setProperty('--ci', `0 0 ${d.offsetHeight - b.offsetHeight}px ${d.offsetWidth - b.offsetWidth}px`); d.getBoundingClientRect();
  d.classList.toggle('open', on); d.inert = !on; b.classList.toggle('gone', on); b.setAttribute('aria-expanded', on);
}
function openDrawer(tab) {
  if (tab) selectTab(tab);
  if (drawerOpen()) return;
  setDrawer(true); ['tabs', 'modes', 'ton'].forEach(id => slide(id, true)); $('dclose').focus({ preventScroll: true });
}
function closeDrawer() { if (drawerOpen()) setDrawer(false); }
function selectTab(t) {
  const tabs = all('#tabs [role=tab]'), i = tabs.findIndex(b => b.getAttribute('aria-selected') === 'true'), j = tabs.findIndex(b => b.dataset.tab === t);
  tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t)); slide('tabs');
  all('.dpane').forEach(p => { p.hidden = p.dataset.pane !== t; if (!p.hidden && i !== j) anim(p, [{ opacity: 0, transform: `translateX(${j > i ? 46 : -46}px)` }, { opacity: 1, transform: 'none' }], 420); });
  if (i !== j) $('dbody').scrollTop = 0;
  if (t === 'stats') drawStats();
  if (t === 'set') ['modes', 'ton'].forEach(id => slide(id, true));
}
$('menuBtn').addEventListener('click', () => (drawerOpen() ? closeDrawer() : openDrawer()));
$('sum').addEventListener('click', () => openDrawer('set'));
$('dclose').addEventListener('click', e => { closeDrawer(); if (!e.detail) $('menuBtn').focus(); });
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) selectTab(b.dataset.tab); });
// La barre de lecture et le clavier restent utilisables panneau ouvert : on entend tout de suite l'effet d'un réglage.
document.addEventListener('pointerdown', e => {
  if (!drawerOpen() || S.build || !$('intro').hidden) return;
  if (e.target.closest('#drawer,#menuBtn,#sum,.dock,#pianoBox')) return;
  closeDrawer();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawerOpen() && $('intro').hidden) { closeDrawer(); $('menuBtn').focus(); } });

// ---------- verre et mesures ----------
const EASE = globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 1)') ? springEase(0.62, 11) : 'ease-out';
document.documentElement.style.setProperty('--spring', EASE);
refract($('drop'), { bezel: 22, amp: 26, blur: 0.6, sat: 1.4 });
refract(document.querySelector('.dock'), { bezel: 20, amp: 30, blur: 5 });
refract($('menuBtn'), { bezel: 15, amp: 22, blur: 4 });
refract($('drawer'), { bezel: 30, amp: 46, blur: 13, dim: 0.8 });
// Les pastilles et la bille sont placées en pixels : à refaire quand la taille change ou que les polices arrivent.
const remeasure = () => { ['tabs', 'modes', 'ton'].forEach(id => slide(id, true)); if (!$('chips').hidden) thumb($('chips'), $('chips').querySelector('.on'), true); wake(); };
const sizeRO = new ResizeObserver(remeasure); for (const id of ['dial', 'drawer', 'chips']) sizeRO.observe($(id));
document.fonts?.ready.then(remeasure);


// ---------- démarrage ----------
function start(d) {
  const src = d && typeof d === 'object' && Object.keys(d).length ? d : store.get('cadran.settings', null) || {};
  Object.assign(S, sane(src));
  if (src.build && src.draft && validSteps(src.draft.st)) {
    DRAFT = { id: src.draft.id || null, nm: String(src.draft.nm || ''), st: normSteps(src.draft.st), mode: S.mode, lv: 'Mes progressions', why: '', tip: '', custom: 1 };
    S.build = true; S.prog = '__draft'; S.prevProg = src.prevProg || null;
  } else if (!allP().some(p => p.id === S.prog)) S.prog = firstOf(S.mode).id;
  if (!S.build) S.mode = getProg().mode;
  cfg.sol = S.sol; syncControls(); drawRing();
  const pm = S.play; S.play = 'listen'; rebuild(false);
  S.idx = Math.min(Math.max(0, S.idx | 0), R.length - 1);
  setPlayMode(pm); renderAll();
  if (store.get('cadran.midi', 0)) initMidi();
  if (!store.get('cadran.intro', 0)) showIntro(0);
}
document.addEventListener('visibilitychange', () => { if (playing()) pump(); });
window.claude?.hot?.snapshot?.(() => { const o = {}; for (const k of Object.keys(S0)) o[k] = S[k]; o.build = S.build; o.draft = DRAFT && { id: DRAFT.id, nm: DRAFT.nm, st: DRAFT.st }; o.prevProg = S.prevProg; return o; });
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
// Hors ligne : l'application et les pianos déjà entendus restent disponibles sans connexion.
try { navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch (e) {}
