// Interface : état, rendu du cadran et du clavier, modes Écouter / Jouer / En rythme / Technique / Oreille / Harmoniser, transport.
import { cfg, ROM, Q, MODES, FNAME, COL, mod12, tonicOf, tonicName, lab, pcName, cname, mk } from './theory.js';
import { voiceChord, fingerSeq, strideFingers, lhHits, rhHits, posLabel, pedalled, sustain, passing } from './voicing.js';
import { P, LV, PRESETS } from './data.js';
import * as AU from './audio.js';
import * as CO from './coach.js';
import * as SV from './save.js';
import * as ST from './store.js';
import { judge, partOf, legato, expected, matchHit, grade as gradeOf, tolOf, beatName, spread, calibrate, clickAt, isSilent } from './judge.js';
import * as SRS from './srs.js';
import * as GRID from './grid.js';
import * as PG from './progress.js';
import { EXOS, buildRun, signature, staffPos } from './technique.js';
import { staffSVG } from './staff.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LHC = '#7aa8ff', RHC = '#5fe3c2', OKC = '#ffd35c', BADC = '#ff5d6c', OLDC = '#9aa5b5', MELC = '#ff8fd0';
const KB = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
const PLAY = ['listen', 'practice', 'rhythm', 'tech', 'ear', 'harmo', 'solo'];
const GROUPS = [...LV, 'Mes progressions'];

const S0 = { mode: 'major', tonic: 0, prog: 'walk', idx: 0, bpm: 70, beats: 4, arp: false, loop: true, names: true, metro: true, countin: true,
  voicing: 'close', inv: 'auto', span: '12', lh: 'oct', sol: false, play: 'listen', help: 'auto', valid: 'notes', hands: 'both', ahead: true, staff: false, ramp: true, scope: 'full', exo: 'scale', oct: '1', earLen: '1', earMove: true, earInv: true, rndKey: false, weak: true,
  sound: 'grand', vol: 80, room: 'salon', sus: true, eighths: false, swing: false, rhr: 'hold', echo: false, lat: 0, acc: false, earPool: 'adapt', earCad: true, earAns: 'wheel', tight: 'norm', mpat: 'all', gap: false, sec: 'all', sessMin: '15' };
const S = { ...S0, pv: null, build: false, prevProg: null, reveal: false, lock: false, tried: false, missed: false, fresh: false, nt: null, sub: '', prevPlayed: [], ladder: { good: 0, bad: 0 }, sess: null, ok: 0, err: 0, streak: 0,
  del: null, sdel: false, msg: '', fbk: '', tShown: 0, pedal: false, horig: false, xio: null, melKey: '', hans: [],
  rg: { last: '', tour: null, tot: null }, ear: { Q: [], pos: 0, ans: false, res: [], last: 0, cnt: 0 }, tk: null,
  secProg: '', from: null, wrong: 0, tourP: { n: 0, err: 0 }, cv: { sk: 'p', per: '30' } };
// DR : révision de passages en cours. SO : premiers temps visés en improvisation. CAL : calibrage du métronome. GR : grille d'accords en cours de saisie.
let DR = null, SO = [], CAL = null;
const GR = { txt: '', nm: '', beats: 4, res: null, tonic: 0, mode: 'major' };
let R = [], EAR = [], HV = [], MEL = [], hang = 0, lastW = 0, DRAFT = null, CUSTOM = [], STATS = {}, DAYS = {}, MIDIA = null, ADV = null, EV = [], KOCT = 0;
const MID = new Set(), KBH = new Set(), LATCH = new Set(), TO = new Set(), HITS = new Map(), CARRY = new Set(), KDOWN = new Map();
const TR = { on: false, iv: null, next: 0, step: 0, ci: 0, count: 0, total: 0, done: false, bus: null, L: [], bpm: 70, ton: 0 };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const zero = () => ({ on: 0, late: 0, early: 0, miss: 0, x: 0, offs: [], buf: [], hit: false });
S.rg.tour = zero(); S.rg.tot = zero();

// ---------- raccourcis théorie ----------
const ton = () => tonicOf(S.tonic, S.mode);
const nmc = it => cname(it, S.mode);
const labm = (m, it) => lab(m, it, S.mode);
const pcn = (it, pc) => pcName(it, pc, S.mode);
const tname = pc => tonicName(pc, S.mode);
const modeLow = () => MODES[S.mode].nm.toLowerCase();
const defChord = d => mk(S.mode, ton(), [d, MODES[S.mode].def[d - 1]]);
const VO = () => ({ voicing: S.voicing === 'mel' && ['harmo', 'solo', 'ear'].includes(S.play) ? 'close' : S.voicing, lh: S.lh, inv: 'auto', span: S.span, eighths: S.eighths, rhr: S.rhr });
const chordBeats = it => Math.max(1, Math.round(S.beats * (it.len || 1)));
const noOct = s => s.replace(/-?\d+$/, '');

// ---------- progressions perso ----------
const normCustom = p => ({ ...SV.packCustom(p), lv: 'Mes progressions', why: 'Progression créée par toi.', tip: 'Teste-la avec plusieurs voicings, puis en mode Jouer.', custom: 1 });
const saveCustom = p => save({ op: 'put', rec: SV.packCustom(p) });
const allP = () => [...P, ...CUSTOM];
const firstOf = m => P.find(p => p.mode === m) || P[0];
const getProg = () => DR && S.prog === '__drill' ? DR.prog : (S.prog === '__draft' && DRAFT) ? DRAFT : allP().find(p => p.id === S.prog) || firstOf(S.mode);

// ---------- statistiques ----------
// Chaque changement s'applique tout de suite ici, puis au stockage, qui l'ajoute à ce qui s'y trouve déjà.
function save(op) {
  const s = SV.applyOp({ stats: STATS, days: DAYS, custom: [] }, op); STATS = s.stats; DAYS = s.days;
  return ST.write(op);
}
// x : précisions (voir addStat et addDay). count = false : ne compte pas dans le total du jour.
function stat(key, ok, ms, x, count = true) {
  const d = new Date(); save({ op: 'stat', key, ok: !!ok, ms, now: d.getTime(), day: count ? CO.dayKey(d) : undefined, x });
  if (S.sess && count) { S.sess.n++; if (ok) S.sess.ok++; }
  protect();
}
// Mains séparées : résultats comptés à part (p = deux mains, pd = droite, pg = gauche).
const HK = { both: '', rh: 'd', lh: 'g' };
// Aide réellement affichée. « S'efface toute seule » : un cran par progression, tonalité, mains et voicing.
const kA = (t = S.tonic) => `a${HK[S.hands]}|${S.mode}|${S.play === 'tech' ? exoId() : S.prog}|${t}|${S.voicing}`;
const levelAt = t => Math.min(S.play === 'tech' ? 1 : 3, STATS[kA(t)]?.lv || 0);
const helpAt = t => S.help !== 'auto' ? S.help : DR ? DR.help : SRS.HELP[levelAt(t)];
const helpNow = () => helpAt(S.tonic);
const HELPNM = { all: 'tout est affiché', name: 'nom seul', roman: 'chiffre romain seul', none: 'de mémoire', staff: 'portée seule' };
const exoId = () => S.exo + (S.oct === '2' ? '2' : '');
// Une réussite notes affichées n'est pas une réussite de mémoire : l'aide, le voicing et l'exigence font partie de la case.
const kP = (t = S.tonic, help = helpAt(t)) => `p${HK[S.hands]}|${S.mode}|${S.prog}|${t}|${help}.${S.voicing}.${S.valid}`;
// Résultats d'avant ce détail : relus comme « tout affiché », faute de savoir.
const recP = (t, help = helpAt(t)) => STATS[kP(t, help)] || (help === 'all' ? STATS[`p${HK[S.hands]}|${S.mode}|${S.prog}|${t}`] : undefined);
const kR = (t = S.tonic) => `r${HK[S.hands]}|${S.mode}|${S.prog}|${t}`;
const kL = (t = S.tonic) => `l|${S.mode}|${S.prog}|${t}`;
const kT = (t = S.tonic) => `t${HK[S.hands]}|${S.mode}|${exoId()}|${t}`;
const kS = (t = S.tonic) => `s|${S.mode}|${S.prog}|${t}`;
const kX = (a, b) => `x${HK[S.hands]}|${S.mode}|${SRS.stepKey(a)}>${SRS.stepKey(b)}|${S.tonic}|${S.voicing}`;
// Passage d'un accord au suivant. Le calendrier de révision ne tient compte que des essais où il fallait se souvenir des notes.
function passage(a, b, ok, ms, count) { const h = helpNow(); stat(kX(a, b), ok, ms, ['all', 'staff'].includes(h) ? {} : { g: SRS.gradeOf(ok, ms) }, count); }
const randTonic = () => { let p; do p = Math.floor(Math.random() * 12); while (p === S.tonic); return p; };
function pickTonic() {
  if (!S.weak) return randTonic();
  const rec = t => S.play === 'rhythm' ? STATS[kR(t)] : S.play === 'tech' ? STATS[kT(t)] : S.play === 'solo' ? STATS[kS(t)] : recP(t), now = Date.now();
  return CO.pickWeighted([...Array(12).keys()].map(t => t === S.tonic ? 0 : CO.weight(rec(t), now)));
}
// Avec « Nouvelle tonalité à chaque tour », la suivante est tirée d'avance pour pouvoir la montrer.
const nextTon = () => S.nt ?? (S.nt = pickTonic());

// ---------- voicings ----------
function voiceAll(chords, lead = true) {
  if (!chords.length) return [];
  let prev = null, res = [];
  for (let p = 0; p < (lead ? 2 : 1); p++) res = chords.map((c, i) => { const v = voiceChord(c, lead ? prev : null, { ...VO(), inv: i === 0 ? S.inv : 'auto' }); prev = v; return v; });
  if (lead) {
    const mel = res[0].hold, rf = mel ? res.map(() => [0]) : fingerSeq(res.map(x => x.rh), false), lf = S.lh === 'stride' && !mel ? res.map(strideFingers) : fingerSeq(res.map(x => x.lh), true);
    res.forEach((x, i) => { x.rhf = rf[i]; x.lhf = lf[i]; }); passing(res);
  } else res.forEach(fingerOne);
  return res;
}
function fingerOne(x) { x.rhf = x.hold ? [0] : fingerSeq([x.rh], false)[0]; x.lhf = S.lh === 'stride' && !x.hold ? strideFingers(x) : fingerSeq([x.lh], true)[0]; return x; }
const voiceOne = (c, prev) => fingerOne(voiceChord(c, prev, VO()));

// Partie choisie d'un morceau, ou tout.
function curSt() {
  const p = getProg(); if (S.secProg !== S.prog) { S.sec = 'all'; S.secProg = S.prog; }
  const i = +S.sec; if (S.sec === 'all' || !p.sec || !p.sec[i]) { S.sec = 'all'; return p.st; }
  return p.st.slice(p.sec[i].i, p.sec[i + 1]?.i);
}
const progList = t => voiceAll(curSt().map(s => mk(S.mode, tonicOf(t, S.mode), s)));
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
function nextRound() { const t = nextTon(), k = [t, S.mode, S.prog, VO().voicing, S.inv, S.span, S.lh, S.sec, R.length].join(); if (NX.k !== k) NX = { k, L: progList(t) }; return NX.L; }
function nextOf() {
  if (S.pv || S.build || !['listen', 'practice', 'rhythm', 'solo'].includes(S.play) || !R.length) return null;
  if (S.idx < R.length - 1) return R[S.idx + 1];
  return S.rndKey ? nextRound()[0] : S.loop && R.length > 1 ? R[0] : null;
}
const showT = () => helpNow() === 'all' || S.reveal || !['practice', 'rhythm', 'tech'].includes(S.play);
const showN = () => ['all', 'name'].includes(helpNow()) || S.reveal || !['practice', 'rhythm'].includes(S.play);
const showR = () => helpNow() !== 'none' || S.reveal || !['practice', 'rhythm'].includes(S.play);
const tag = (c, i) => showN() ? nmc(c) : showR() ? c.rom : `accord ${i + 1}`;
const held = () => new Set([...MID, ...KBH, ...LATCH]);
const jo = () => ({ valid: S.valid, hands: S.hands, hits: new Set(HITS.keys()), carry: CARRY });
// Nouvel accord à trouver : les touches encore tenues viennent de l'accord d'avant, elles ne comptent pas comme des fautes.
function attempt(played, from = null) {
  clearTimeout(ADV); ADV = null;
  Object.assign(S, { lock: false, reveal: false, tried: false, missed: false, fresh: false, sub: '', prevPlayed: played, from, wrong: 0 });
  if (!from) S.tourP = { n: 0, err: 0 };
  CARRY.clear(); held().forEach(m => CARRY.add(m)); HITS.clear();
  S.tShown = performance.now();
}

// ---------- oreille & harmonisation ----------
const roms = () => [1, 2, 3, 4, 5, 6, 7].map(d => defChord(d).rom);
const earK = () => S.earAns === 'keys' ? 'ek' : 'e';
const earSet = () => S.ear.pair || CO.earPool(STATS, S.mode, roms(), earK());
function buildEar() {
  let pool;
  if (S.earPool === 'prog') { const seen = new Set(); pool = R.filter(c => { const k = c.d + c.q + c.alt; if (seen.has(k)) return false; seen.add(k); return true; }).map(c => mk(S.mode, ton(), c.step)); }
  else pool = (S.earPool === 'adapt' ? [...earSet()].sort() : [1, 2, 3, 4, 5, 6, 7]).map(defChord);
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
  } else {
    // Le tirage revient vers les degrés ratés, anciens ou jamais entendus.
    const set = S.earPool === 'adapt' ? earSet() : [1, 2, 3, 4, 5, 6, 7], w = CO.earWeights(STATS, S.mode, roms(), set, Date.now(), earK());
    list = CO.earWalk(S.mode, S.ear.pair ? 1 : n, S.ear.pair ? 0 : S.ear.last, Math.random, w).map(defChord);
  }
  S.ear = { Q: earVoice(list), pair: S.ear.pair, left: S.ear.left, pos: 0, ans: false, res: [], last: S.earPool === 'prog' ? list[0].rom : list[0].d, cnt: S.ear.cnt };
  S.msg = ''; S.fbk = ''; attempt([]);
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
  if (S.ear.pair && S.ear.ans && --S.ear.left <= 0) { S.ear.pair = null; buildEar(); S.msg = 'Paire terminée, retour à tous tes degrés.'; render(true); drawStats(); earPlay(); return; }
  if (S.earMove && S.ear.ans && S.ear.cnt % 5 === 0) {
    S.tonic = randTonic(); rebuild(false); fillSelects(); drawStats(); S.msg = `Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`;
  } else if (S.earPool === 'adapt' && !S.ear.pair && earSet().length > EAR.length) { buildEar(); S.msg = 'Nouveau degré à reconnaître : ' + EAR.map(c => c.rom).join(', ') + '.'; }
  else pickEar();
  render(true); earPlay();
}
function earAnswer(d, inn) {
  const e = S.ear; if (e.ans) return;
  const q = e.Q[e.pos], ok = q.d === d && (q.f === 'X') === inn;
  earResult(ok, ok || inn ? null : d);
}
// Répondre au clavier : retrouver l'accord entendu, dans n'importe quel renversement.
function earKeys() {
  const e = S.ear; if (S.earAns !== 'keys' || e.ans || !S.fresh) return;
  const q = e.Q[e.pos], it = { rh: q.tones.map(p => 60 + p), lh: [] }, H = held(), J = judge(it, H, { valid: 'notes', hands: 'rh', carry: CARRY });
  if (!H.size) { S.tried = false; return; }
  if (J.ok) { const good = !S.missed; LATCH.clear(); earResult(good, null); if (!S.ear.ans) attempt([]); return; }
  if (J.extra.length && !S.tried) { S.tried = S.missed = true; S.fbk = 'bad'; S.msg = "Pas tout à fait : une note n'est pas dans l'accord. Cherche encore, ou montre la réponse."; drawStatus(); }
}
function earResult(ok, d) {
  const e = S.ear, q = e.Q[e.pos], many = e.Q.length > 1, wrong = d ? defChord(d) : null;
  stat(`${earK()}|${S.mode}|${q.rom}`, ok, 0, wrong ? { cf: wrong.rom } : {}); e.res.push(ok); e.pos++;
  if (ok) S.ok++; else S.err++;
  e.ans = e.pos >= e.Q.length;
  const all = e.res.every(Boolean), good = e.ans ? all : ok;
  S.streak = ok ? S.streak + 1 : 0; S.fbk = good ? 'ok' : 'bad';
  S.msg = (ok ? 'Juste' : "Non : c'était") + (ok ? ' : ' : ' ') + `${q.rom} (${nmc(q)}).` + (many && !e.ans ? ` Accord ${e.pos + 1} sur ${e.Q.length} ?` : many && e.ans ? ` Enchaînement : ${e.Q.map(c => c.rom).join(' – ')}.` : '');
  // Erreur : ta réponse, puis la bonne, pour entendre la différence.
  if (!ok) setTimeout(() => {
    if (S.play !== 'ear' || S.ear !== e || !AU.ensure()) return;
    const b = preview(), t = AU.now() + 0.05; if (wrong) playItem(voiceOne(wrong, null), t, 0.95, b); playItem(q, t + (wrong ? 1.15 : 0), 1.6, b);
  }, 250);
  if (wrong && !many) S.msg += ` Écoute la différence : ${wrong.rom}, puis ${q.rom}.`;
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
  const g = CO.regularity(k.times), clean = k.err === 0, bpm = clean && g && g.pct >= 75 ? Math.min(g.bpm, CO.MAX_BPM) : 0, best = STATS[kT()]?.bpm || 0;
  stat(kT(), clean, 0, { bpm });
  if (S.help === 'auto') { const lv = clean ? 1 : 0; if (levelAt(S.tonic) !== lv) save({ op: 'level', key: kA(), lv, now: Date.now() }); }
  if (clean) { S.ok++; S.streak++; } else S.err++;
  const vmax = Math.max(...k.vels), vmin = Math.min(...k.vels);
  const msg = clean ? 'Sans faute.' : `${k.err} fausse${k.err > 1 ? 's' : ''} note${k.err > 1 ? 's' : ''}.`;
  const sub = [g ? `régularité ${g.pct} %, environ ${g.bpm} BPM en croches` : '', bpm > best && best ? `record battu (${best} BPM avant)` : bpm && !best ? 'premier tempo enregistré' : clean && g && g.pct < 75 ? 'tempo non enregistré : vise 75 % de régularité' : '', k.vels.length > 4 ? (vmax - vmin > 35 ? 'nuances inégales : vise le même poids sur chaque doigt' : 'toucher égal') : ''].filter(Boolean).join(' · ');
  const er = k.err; if (S.rndKey) { S.tonic = nextTon(); rebuild(false); fillSelects(); }
  buildTech(); S.tk.err = er; S.msg = msg; S.sub = sub; S.fbk = clean ? 'ok' : 'bad';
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
function drawRing() {
  let s = `<circle cx="200" cy="200" r="${RO}" fill="none" stroke="#2a313c" stroke-width="2"/><circle cx="200" cy="200" r="${RI}" fill="none" stroke="#3a2f4d" stroke-width="1.5" stroke-dasharray="3 6"/>`;
  for (let i = 0; i < 60; i++) {
    const a = i * 6 * Math.PI / 180, big = i % 5 === 0, r2 = big ? 170 : 163;
    s += `<line x1="${200 + 156 * Math.sin(a)}" y1="${200 - 156 * Math.cos(a)}" x2="${200 + r2 * Math.sin(a)}" y2="${200 - r2 * Math.cos(a)}" stroke="#2a313c" stroke-width="${big ? 2 : 1}"/>`;
  }
  $('ring').innerHTML = s;
}
function nodeSVG(c, inn, on, u, names) {
  const [x, y] = P2(c.d, inn), k = COL[c.f], r = inn ? 26 : 34, big = names ? nmc(c) : c.rom, small = names ? c.rom : '', L = big.length;
  const fs = (inn ? 0.82 : 1) * (L <= 3 ? 17 : L <= 5 ? 15 : L <= 7 ? 12.5 : 11);
  return `<g class="node" data-d="${c.d}" data-in="${inn ? 1 : 0}" tabindex="0" role="button" aria-label="${esc(big)} ${esc(small)}">` +
    (on ? `<circle cx="${x}" cy="${y}" r="${r + 8}" fill="${k}" opacity=".6" filter="url(#gl)"/>` : '') +
    `<circle class="b" cx="${x}" cy="${y}" r="${r}" fill="${on ? k : u ? k + '26' : '#0d1117'}" stroke="${k}" stroke-width="${on ? 0 : u ? 2 : 1}" opacity="${u ? 1 : 0.45}"/>` +
    `<text x="${x}" y="${y + (small ? 1 : 5)}" text-anchor="middle" font-family="Sora, Inter, sans-serif" font-weight="700" font-size="${fs}" fill="${on ? '#07110d' : u ? '#f4f7fb' : k}" opacity="${u ? 1 : 0.6}">${esc(big)}</text>` +
    (small ? `<text x="${x}" y="${y + (inn ? 13 : 16)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${inn ? 9.5 : 11}" fill="${on ? '#07110d' : k}" opacity="${u ? 0.95 : 0.55}">${esc(small)}</text>` : '') + '</g>';
}
function wctx() {
  if (S.play === 'ear') return { L: EAR, cur: S.ear.pos ? S.ear.Q[S.ear.pos - 1] : null, lines: false, names: S.ear.ans, all: S.earPool !== 'adapt' };
  if (!showR()) return { L: [], cur: null, lines: false, names: false, all: true };
  if (S.play === 'tech') return { L: [], cur: defChord(1), lines: false, names: true, all: true };
  if (S.play === 'harmo') return { L: [], cur: S.hans[S.idx] ? HV[S.idx] : null, lines: false, names: true, all: true };
  return { L: R, cur: view(), lines: true, names: showN(), all: false };
}
function drawWheel() {
  const x = wctx(), v = x.cur, L = x.L, n = L.length, key = c => c.d + (c.f === 'X' ? 'i' : 'o'), used = new Set(L.map(key));
  let Ls = '';
  if (x.lines) {
    const segs = []; for (let i = 0; i < n - 1; i++) segs.push([i, i + 1]); if (S.loop && n > 2) segs.push([n - 1, 0]);
    for (const [i, j] of segs) {
      if (key(L[i]) === key(L[j])) continue;
      const [a, b] = [posC(L[i]), posC(L[j])], k = COL[L[j].f];
      const cur = !S.pv && j === S.idx && i === (S.idx - 1 + n) % n, done = !S.pv && j < S.idx && j > i;
      Ls += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${cur || done ? k : '#3a4553'}" stroke-width="${cur ? 4 : done ? 3 : 2}" opacity="${cur ? 1 : done ? 0.55 : 0.8}" stroke-dasharray="${cur || done ? '' : '4 6'}" stroke-linecap="round"/>`;
    }
  }
  $('lines').innerHTML = Ls;
  let N = '';
  for (let d = 1; d <= 7; d++) {
    const on = !!v && v.d === d && v.f !== 'X', c = on ? v : L.find(q => q.d === d && q.f !== 'X') || defChord(d);
    N += nodeSVG(c, false, on, x.all || on || used.has(d + 'o'), x.names);
  }
  for (let d = 1; d <= 7; d++) {
    const on = !!v && v.d === d && v.f === 'X', c = on ? v : L.find(q => q.d === d && q.f === 'X');
    if (c) N += nodeSVG(c, true, on, true, x.names);
  }
  $('nodes').innerHTML = N;
  const h = $('hand');
  if (!v) { h.style.opacity = 0; return; }
  const target = (v.d - 1) * 360 / 7, cur = ((hang % 360) + 360) % 360;
  hang += ((target - cur) % 360 + 540) % 360 - 180;
  h.style.opacity = 1; h.style.transform = `rotate(${hang}deg)`;
  const y2 = v.f === 'X' ? 200 - (RI - 28) : 200 - (RO - 36);
  h.querySelectorAll('line').forEach(l => { l.setAttribute('stroke', COL[v.f]); l.setAttribute('y2', y2); });
}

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
  if (!showR()) return `accord suivant${newKey}`;
  return `<b>${esc(showN() ? nmc(nx) : nx.rom)}</b>${newKey}` + (showT() && keep.length ? ` · <em>garde</em> ${keep.join(' ')}` : '');
}
function drawStaff() {
  const el = $('staffBox'), on = S.staff && showT() || helpNow() === 'staff' && ['practice', 'rhythm', 'tech'].includes(S.play);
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
const HN = { both: 'deux mains', rh: 'main droite', lh: 'main gauche' };
const sep = '<span class="sep" aria-hidden="true">›</span>';
function drawNow() {
  const m = S.play;
  if (m === 'ear') {
    const e = S.ear, a = e.ans, q = e.Q[Math.max(0, e.pos - 1)], many = e.Q.length > 1;
    $('chips').innerHTML = many ? e.Q.map((c, j) => `<span class="chip${j === e.pos ? ' on' : ''}${j < e.pos ? ' done' : ''}" style="--c:${COL.T}">${j < e.pos ? esc(c.rom) + (e.res[j] ? ' ✓' : ' ✗') : '?'}</span>`).join(sep) : '';
    $('name').textContent = a ? nmc(q) : '?'; $('name').style.color = a ? COL[q.f] : 'var(--ink)';
    $('meta').innerHTML = a ? `${q.rom} · <b style="color:${COL[q.f]}">${FNAME[q.f]}</b> · ${esc(q.role)}` : `${many ? `Écoute les ${e.Q.length} accords, puis touche leurs degrés dans l'ordre` : S.earAns === 'keys' ? "Écoute, puis rejoue l'accord" : 'Écoute, puis touche le degré sur le cadran'} (${esc(tname(S.tonic))} ${modeLow()}${S.earCad ? ', tonique jouée avant' : ''}).`;
    $('rows').innerHTML = a ? rowsHTML(q) : `<div><span>Questions</span>${S.earPool === 'dia' ? 'les 7 accords du mode' : S.earPool === 'adapt' ? EAR.map(c => c.rom).join(', ') : 'les accords de la progression'}${S.earMove ? ` · nouvelle tonalité dans ${5 - e.cnt % 5}` : ''}</div>`;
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
    const i = S.idx, a = S.hans[i], mn = MEL[i] != null ? labm(MEL[i], R[i]) : '';
    $('chips').innerHTML = R.map((c, j) => `<button class="chip${j === i ? ' on' : ''}${S.hans[j] ? ' done' : ''}" style="--c:${MELC}" data-i="${j}">${esc(MEL[j] != null ? noOct(labm(MEL[j], R[j])) : '')} · ${S.hans[j] ? esc(nmc(HV[j])) : '?'}</button>`).join(sep);
    $('name').textContent = a ? nmc(HV[i]) : '?'; $('name').style.color = a ? COL[HV[i].f] : 'var(--ink)';
    $('meta').innerHTML = `Mélodie : <b style="color:${MELC}">${esc(mn)}</b> · ` + (a ? `${HV[i].rom} · ${FNAME[HV[i].f]}` : 'choisis sur le cadran un accord qui contient cette note');
    $('rows').innerHTML = a ? rowsHTML(HV[i], i > 0 && S.hans[i - 1] ? HV[i - 1] : null) + `<div><span>Original</span>${esc(nmc(R[i]))} (${R[i].rom})</div>`
      : '<div>Une note de mélodie appartient à plusieurs accords : chacun lui donne une couleur différente.</div>';
    return;
  }
  const v = view(), sr = showR(), k = sr ? COL[v.f] : 'var(--ink)', sn = showN(), st = showT();
  $('chips').innerHTML = R.map((c, i) => `<button class="chip${i === S.idx && !S.pv ? ' on' : ''}${i < S.idx ? ' done' : ''}" style="--c:${sr ? COL[c.f] : 'var(--T)'}" data-i="${i}">${esc(sn ? nmc(c) : sr ? c.rom : i + 1)}${lenTag(c.len)}</button>`).join(sep);
  $('chips').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('name').textContent = sn ? nmc(v) : sr ? v.rom : '?'; $('name').style.color = k;
  if (m === 'solo') {
    const nx = S.ahead ? nextOf() : null, g = (c, x) => pcn(c, x), role = ['tierce', 'septième', 'sixte', 'quinte', 'quarte', 'seconde'], nmOf = (c, pc) => role[{ 2: 0, 6: 1, 5: 2, 4: 3, 3: 4, 1: 5 }[c.tl[c.tones.indexOf(pc)]] ?? 0];
    $('meta').innerHTML = `${v.rom} · <b style="color:${k}">${FNAME[v.f]}</b> · notes de l'accord : ${v.tones.map(p => esc(pcn(v, p))).join(' ')}`;
    $('rows').innerHTML = `<div><span>Vise</span><b>${v.gt.map(x => esc(g(v, x)) + '</b> (' + nmOf(v, x) + ')').join(' ou <b>')} sur le premier temps</div>` + (nx ? `<div><span>Ensuite</span><b>${esc(nmc(nx))}</b> : ${nx.gt.map(x => esc(g(nx, x))).join(' ou ')}</div>` : '');
    return;
  }
  if (!sr) {
    $('meta').innerHTML = `Accord ${S.idx + 1} sur ${R.length}, de mémoire · ${esc(getProg().nm)} en ${esc(tname(S.tonic))} ${modeLow()}`;
    $('rows').innerHTML = '<div>Plus aucune aide : joue toute la progression sans rien lire. « Montrer » affiche la réponse.</div>'; return;
  }
  $('meta').innerHTML = (sn ? `${v.rom} · ` : '') + `<b style="color:${k}">${FNAME[v.f]}</b> · ${esc(v.role)}` + (st ? ' · ' + v.tones.map(p => pcn(v, p)).join(' ') : ' · trouve les notes') + (S.pv ? ' · <b>hors progression</b>' : '');
  const nx = S.ahead ? nextOf() : null;
  $('rows').innerHTML = st ? rowsHTML(v, prevOf(), nx)
    : (nx ? `<div><span>Ensuite</span>${nextText(v, nx)}</div>` : '') + `<div>${helpNow() === 'name' ? 'Trouve les notes et la position sans aide.' : helpNow() === 'staff' ? 'Lis les notes sur la portée.' : "Trouve l'accord à partir du degré et de la tonalité (" + esc(tname(S.tonic)) + ' ' + modeLow() + ').'}</div>`;
}
const lenTag = l => !l || l === 1 ? '' : l === 0.5 ? ' ½' : l < 1 ? ` ${Math.max(1, Math.round(l * S.beats))}t` : ' ×' + +l.toFixed(2);
function drawStatus() {
  const fb = $('fb'), m = S.play;
  if (m === 'listen') { fb.hidden = !S.msg; fb.className = 'toast'; fb.textContent = S.msg; return; }
  const hd = S.hands === 'both' ? '' : ' (' + HN[S.hands] + ')';
  fb.hidden = false; fb.className = 'toast ' + S.fbk;
  let main = S.msg, score = '';
  if (m === 'practice') { const it = R[S.idx]; main = main || 'À toi : joue ' + (showR() ? tag(it, S.idx) : 'l\'' + tag(it, S.idx)) + hd; score = `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}` + (DR ? ` · Passage ${DR.i + 1} sur ${DR.q.length}` : S.help === 'auto' ? ` · Aide : ${HELPNM[helpNow()]}` : ''); }
  else if (m === 'rhythm') { const t = S.rg.tot; const w = S.scope === 'full' ? 'le motif complet' : 'chaque accord sur son premier temps'; main = main || (TR.on ? 'Joue ' + w + hd + '.' : `Appuie sur Démarrer : décompte, puis joue ${w}${hd}.`);
    score = (S.rg.last ? S.rg.last + ' ' : '') + `Total : ${t.on} à temps, ${t.late} en retard, ${t.early} en avance, ${t.miss} manqués, ${t.x} en trop.` + (S.ramp ? ` Palier ${S.bpm} BPM : ${S.ladder.good} tour${S.ladder.good > 1 ? 's' : ''} propre${S.ladder.good > 1 ? 's' : ''} sur ${CO.CLEAN}` : ''); }
  else if (m === 'solo') { const t = S.solo; main = main || (TR.on ? 'Improvise. Sur chaque premier temps, pose une note guide.' : 'Appuie sur Démarrer : l\'app accompagne, tu improvises par-dessus.'); score = t && t.n ? `Notes guides sur le temps : ${t.ok} sur ${t.n}` : 'Notes en vert : tierce et septième, celles qui font entendre l\'accord.'; }
  else if (m === 'tech') { main = main || 'À toi : ' + techName() + hd; score = `Sans faute ${S.ok} · À refaire ${S.err} · Série ${S.streak}`; }
  else if (m === 'ear') { main = main || (S.earAns === 'keys' ? 'Rejoue au clavier ce que tu entends.' : 'Quel degré entends-tu ?'); score = (S.ear.pair ? `Paire ${S.ear.pair.map(d => defChord(d).rom).join(' / ')}, encore ${S.ear.left} · ` : '') + `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}`; }
  else { main = main || 'Choisis un accord qui contient la note de mélodie.'; score = `${S.hans.filter(Boolean).length} / ${R.length} accords choisis`; }
  fb.innerHTML = `<div>${esc(main)}</div>${S.sub ? `<div class="score">${esc(S.sub)}</div>` : ''}<div class="score">${esc(score)}</div>`;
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
  if (S.play === 'solo') {
    const c = view(), z = [...Array(29).keys()].map(i => 60 + i), gu = x => ({ rh: x ? z.filter(m => x.gt.includes(mod12(m))) : [], lh: [], rhf: [], lhf: [], sp: x?.sp });
    return { v: gu(c), nx: S.ahead ? gu(nextOf()) : null, ref: [{ rh: [60, 88], lh: [] }], show: true, spell: c,
      col: m => c.gt.includes(mod12(m)) ? OKC : c.tones.includes(mod12(m)) ? '#cdeee5' : c.sc.has(mod12(m)) ? OLDC : BADC, soft2: m => m >= 60 && m <= 88 && c.tones.includes(mod12(m)) };
  }
  return { v: view(), nx: S.ahead ? nextOf() : null, ref: R, show: showT() };
}
function drawPiano(center) {
  if (!R.length) return;
  const pv = $('piano'), x = pctx(), v = x.v, H = held(), spell = v || x.spell || R[S.idx];
  const validating = S.play === 'practice' || S.play === 'rhythm', hand = validating ? S.hands : 'both', key = S.valid === 'exact' ? m => m : mod12, need = validating ? (p => new Set([...p.lh, ...p.rh].map(key)))(partOf(R[S.idx], S.hands)) : S.play === 'tech' ? new Set([...x.v.rh, ...x.v.lh].map(mod12)) : null;
  const nx = x.show && x.nx ? partOf(x.nx, hand) : { rh: [], lh: [] }, ghost = new Map([...nx.lh.map(m => [m, LHC]), ...nx.rh.map(m => [m, RHC])]);
  const all = [...x.ref.flatMap(c => [...c.lh, ...c.rh]), ...(v ? [...v.lh, ...v.rh] : []), ...ghost.keys(), ...H, ...(x.mel != null ? [x.mel] : [])];
  let lo = Math.max(21, Math.min(...all) - 3), hi = Math.min(108, Math.max(...all) + 3);
  while (isB(lo)) lo--; while (isB(hi)) hi++;
  const wh = []; for (let m = lo; m <= hi; m++) if (!isB(m)) wh.push(m);
  const box = $('pscroll'), bw0 = box.clientWidth || 600, cw = Math.max(620, bw0), ch = Math.max(90, box.clientHeight || 160), Hh = 150, ww = Hh * cw / ch / wh.length, bw = ww * 0.6, bh = Hh * 0.62;
  lastW = bw0 + 'x' + ch;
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
      `<select data-k="4" aria-label="Durée">${[[1, '×1'], [0.5, '×½'], [2, '×2'], ...([1, 0.5, 2].includes(s[4] || 1) ? [] : [[s[4], '×' + +s[4].toFixed(2)]])].map(([v, t]) => opt(v, t, s[4] || 1)).join('')}</select>` +
      `<button class="btn" data-x="${i}" aria-label="Supprimer l'étape ${i + 1}"${DRAFT.st.length < 2 ? ' disabled' : ''}>×</button></div>`).join('') +
      '<div class="acts"><button class="btn" id="bAdd">+ Ajouter une étape</button><button class="btn main" id="bSave">Enregistrer</button><button class="btn" id="bCancel">Annuler</button></div>';
    return;
  }
  $('ptitle').innerHTML = `${esc(p.nm)}<span class="tag">${esc(p.lv)}</span>`;
  $('why').textContent = p.why;
  $('tip').innerHTML = '<b>À travailler : </b>' + esc(p.tip);
  $('acts').innerHTML = '<button class="btn main" id="bGrid">Coller une grille d\'accords</button>' + (DR ? '' : '<button class="btn" id="bNew">Créer à partir de celle-ci</button>') + (p.custom ? `<button class="btn" id="bEdit">Modifier</button><button class="btn" id="bDel">${S.del === p.id ? 'Confirmer la suppression' : 'Supprimer'}</button>` : '') +
    '<button class="btn" id="bExp">Exporter mes progressions</button><button class="btn" id="bImp">Importer</button>';
  if (S.xio === 'grid') $('xio').innerHTML = gridHTML();
  else if (S.xio === 'exp') $('xio').innerHTML = `<textarea id="xout" rows="6" readonly aria-label="Export JSON">${esc(exportJSON())}</textarea><div class="acts"><button class="btn" id="xcopy">Copier</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg">${CUSTOM.length} progression${CUSTOM.length > 1 ? 's' : ''} perso. Colle ce texte dans un fichier .json pour le garder.</p>`;
  else if (S.xio === 'imp') $('xio').innerHTML = `<input type="file" id="xfile" accept=".json,application/json" aria-label="Fichier à importer"><textarea id="xin" rows="4" placeholder="…ou colle le JSON ici" aria-label="JSON à importer"></textarea><div class="acts"><button class="btn main" id="ximp">Importer</button><button class="btn" id="xclose">Fermer</button></div><p class="hint" id="xmsg"></p>`;
  else $('xio').innerHTML = '';
  const t0 = tonicOf(0, S.mode);
  $('plist').innerHTML = GROUPS.map(l => {
    const ps = allP().filter(x => x.mode === S.mode && x.lv === l);
    return ps.length ? `<h3>${l}</h3>` + ps.map(x => `<button class="pi${x.id === S.prog ? ' on' : ''}" data-p="${esc(x.id)}"><span>${esc(x.nm)}</span><span>${x.st.slice(0, 16).map(s => mk(S.mode, t0, s).rom).join(' – ')}${x.st.length > 16 ? ` … (${x.st.length} accords)` : ''}</span></button>`).join('') : '';
  }).join('');
}
const exportJSON = () => JSON.stringify({ format: 'cadran-harmonique', version: 1, progressions: CUSTOM.map(p => { const { id, ...x } = SV.packCustom(p); return x; }) }, null, 1);
function importJSON(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return "Ce n'est pas du JSON lisible."; }
  const arr = Array.isArray(d) ? d : d && Array.isArray(d.progressions) ? d.progressions : null;
  if (!arr) return 'Aucune progression trouvée.';
  let n = 0;
  for (const p of arr) if (p && CO.isMode(p.mode) && SV.validSteps(p.st)) { const c = normCustom({ id: 'c' + Date.now() + '_' + n, mode: p.mode, nm: p.nm, st: p.st, song: p.song, ton: p.ton, beats: p.beats, sec: p.sec }); CUSTOM.push(c); saveCustom(c); n++; }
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
function gridGo() {
  GR.res = GRID.parseGrid(GR.txt, { beats: GR.beats, solf: S.sol });
  if (GR.res.bars.length) { const k = GRID.detectKey(GR.res.bars); GR.tonic = k.tonic; GR.mode = k.mode; }
  drawAbout();
}
function gridSave() {
  const { st, sec } = GRID.toSteps(GR.res, GR.tonic, GR.mode, GR.beats); if (!SV.validSteps(st)) return;
  const c = normCustom({ id: 'c' + Date.now(), nm: GR.nm.trim() || 'Mon morceau', mode: GR.mode, st, sec, song: 1, ton: GR.tonic, beats: GR.beats });
  CUSTOM.push(c); saveCustom(c); Object.assign(GR, { txt: '', nm: '', res: null }); S.xio = null; openProg(c.id);
}
// Ouvre une progression ; un morceau ramène sa tonalité et sa mesure.
function openProg(id) {
  leaveDrill(); if (S.build) { S.build = false; DRAFT = null; }
  S.prog = id; const p = getProg(); S.mode = p.mode; S.del = null; if (p.ton !== undefined) S.tonic = p.ton; if (p.beats) { S.beats = p.beats; writeCtl('beats'); }
  tStop(); rebuild(true); renderAll();
}
function fillSelects() {
  $('mode').innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}"${k === S.mode ? ' selected' : ''}>${m.nm}</option>`).join('');
  $('ton').innerHTML = [...Array(12).keys()].map(pc => `<option value="${pc}"${pc === S.tonic ? ' selected' : ''}>${esc(tname(pc))} ${modeLow()}</option>`).join('');
  const ps = allP().filter(p => p.mode === S.mode);
  $('prog').innerHTML = (S.prog === '__draft' ? '<option value="__draft" selected>Brouillon en cours</option>' : DR ? '<option value="__drill" selected>Révision de passages</option>' : '') + GROUPS.map(l => {
    const g = ps.filter(p => p.lv === l);
    return g.length ? `<optgroup label="${l}">` + g.map(p => `<option value="${esc(p.id)}"${p.id === S.prog ? ' selected' : ''}>${esc(p.nm)}</option>`).join('') + '</optgroup>' : '';
  }).join('');
  const sec = getProg().sec; $('secL').hidden = !sec;
  $('sec').innerHTML = '<option value="all">Tout le morceau</option>' + (sec || []).map((x, i) => `<option value="${i}"${String(i) === S.sec ? ' selected' : ''}>${esc(x.nm || 'Partie ' + (i + 1))}</option>`).join('');
  $('preset').innerHTML = '<option value="">Choisir…</option>' + PRESETS.map(p => `<option value="${p.id}">${esc(p.nm)}</option>`).join('');
}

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
  const I = PG.INFO[S.cv.sk], L = PG.series(DAYS, S.cv.sk, S.cv.per, new Date()), on = L.filter(d => d.n), opt = (v, t, c) => `<option value="${v}"${v === c ? ' selected' : ''}>${t}</option>`, pc = v => Math.round(v * 100) + ' %', fm = v => v.toFixed(I.m.dec).replace('.', ',') + ' ' + I.m.unit;
  const old = Object.values(DAYS).some(d => !d.c), head = `<div class="opt"><label>Compétence <select id="cvS">${Object.entries(PG.INFO).map(([k, x]) => opt(k, x.nm, S.cv.sk)).join('')}</select></label><label>Période <select id="cvP">${Object.entries(PG.PERIODS).map(([k, x]) => opt(k, x, S.cv.per)).join('')}</select></label></div>`;
  if (!on.length) return head + `<p class="hint">Pas encore de réponse en mode ${I.nm} sur cette période.${old ? " Tes jours d'avant cette version mélangeaient toutes les compétences : ils comptent dans tes totaux, pas dans ces courbes." : ''}</p>`;
  const m = I.m && L.some(d => d.m !== null), when = d => d.from.toLocaleDateString('fr-FR', S.cv.per === 'all' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return head + (m ? `<p class="hint"><b>${I.m.nm}</b> (${I.m.better})</p>` + chart(L, d => d.m, { fmt: fm, label: I.m.nm }) : '') + `<p class="hint"><b>Réussite</b> (${I.what}). Elle peut baisser quand tu passes à plus difficile : c'est normal.</p>` + chart(L, d => d.rate, { max: 1, fmt: pc, label: 'Réussite, ' + I.nm }) +
    `<details class="dt"><summary>Voir les chiffres</summary><table><thead><tr><th>${S.cv.per === '30' ? 'Jour' : S.cv.per === 'all' ? 'Mois' : 'Semaine du'}</th><th>Réussite</th><th>Réponses</th>${m ? `<th>${I.m.nm}</th>` : ''}</tr></thead><tbody>${[...on].reverse().map(d => `<tr><td>${when(d)}</td><td>${pc(d.rate)}</td><td>${d.n}</td>${m ? `<td>${d.m === null ? '—' : fm(d.m)}</td>` : ''}</tr>`).join('')}</tbody></table></details>`;
}
// Passages d'un accord à l'autre : ce qui est à revoir aujourd'hui, et ce qui coince.
const cardNm = c => { const t = tonicOf(c.tonic, c.mode), n = s => cname(mk(c.mode, t, s), c.mode); return `${n(c.a)} → ${n(c.b)}`; };
function reviewHTML() {
  const L = SRS.cards(STATS, Date.now()); if (!L.length) return '<div class="srow"><h3>Passages d\'un accord à l\'autre</h3><p class="hint">Joue une progression en mode Jouer : chaque enchaînement sera suivi ici, puis reviendra au bon moment.</p></div>';
  const q = SRS.queue(L), solid = L.filter(c => c.solid).length, hard = L.filter(c => c.weak).slice(0, 6);
  return `<div class="srow"><h3>Passages d'un accord à l'autre</h3><p class="hint"><b>${solid}</b> ${solid > 1 ? 'acquis' : 'acquis'} (tiennent au moins trois semaines) · <b>${L.length - solid}</b> en cours · <b>${q.length}</b> à travailler aujourd'hui</p>` +
    `<div class="acts"><button class="btn main" id="sDrill"${q.length ? '' : ' disabled'}>${q.length ? 'Réviser ' + plur(q.length, 'passage') : 'Rien à réviser aujourd\'hui'}</button></div>` +
    (hard.length ? `<p class="hint">Ceux qui coincent, touche pour les isoler :</p><div class="acts">${hard.map(c => `<button class="btn card" data-card="${esc(c.key)}">${esc(cardNm(c))}<span class="hint">${Math.round(c.rate * 100)} %${c.ms ? ' · ' + (c.ms / 1000).toFixed(1).replace('.', ',') + ' s' : ''}</span></button>`).join('')}</div>` : '') + '</div>';
}
function drawStats() {
  if ($('drawer').hidden) return;
  const p = getProg();
  if (S.prog === '__draft') { $('statsBody').innerHTML = '<p class="hint">Enregistre la progression pour suivre tes résultats.</p>'; return; }
  const T = [...Array(12).keys()], hd = S.hands === 'both' ? '' : ' (' + HN[S.hands] + ')';
  const ek = earK(), base = roms(), names = [...new Set([...base, ...Object.keys(STATS).filter(k => k.startsWith(`${ek}|${S.mode}|`)).map(k => k.split('|')[2])])], conf = CO.confusions(STATS, S.mode, base).slice(0, 3);
  const row = (h, key, sub, lvl) => `<div class="srow"><h3>${h}</h3><div class="cells">${T.map(t => cell(tname(t), typeof key(t) === 'string' ? STATS[key(t)] : key(t), t === S.tonic, sub, lvl && lvl(t))).join('')}</div></div>`;
  $('statsBody').innerHTML =
    '<div class="acts"><button class="btn main" id="sSess">Séance guidée</button></div>' + reviewHTML() +
    `<div class="srow"><h3>Ma progression</h3>${curveHTML()}</div>` + (DR ? '' :
    row(`Jouer${hd} : « ${esc(p.nm)} », ${S.help === 'auto' ? "au cran d'aide de chaque tonalité" : 'aide : ' + HELPNM[S.help]}, voicing et exigence en cours`, t => recP(t) || {}, ' essais', t => S.help === 'auto' && (recP(t) || levelAt(t)) ? HELPNM[helpAt(t)] : '') +
    row('Legato : notes communes tenues', kL, ' passages') +
    row(`En rythme${hd} : à temps, et meilleur tempo propre`, kR, ' attaques') +
    row(`Improviser : notes guides sur le premier temps`, kS, ' accords')) +
    row(`Technique${hd} : ${EXOS[S.exo].toLowerCase()}, ${S.oct === '2' ? '2 octaves' : '1 octave'}, sans faute et meilleur tempo propre`, kT, ' passages') +
    `<div class="srow"><h3>Oreille${ek === 'ek' ? ' au clavier' : ''} : degrés reconnus (${MODES[S.mode].nm.toLowerCase()})</h3><div class="cells">${names.map(x => cell(x, STATS[`${ek}|${S.mode}|${x}`], false, ' questions')).join('')}</div>${conf.length ? `<p class="hint">Tu confonds souvent :</p><div class="acts">${conf.map(c => `<button class="btn card" data-pair="${c.pair.join()}">${c.pair.map(d => esc(base[d - 1])).join(' et ')}<span class="hint">${c.n} fois, travailler la paire</span></button>`).join('')}</div>` : ''}</div>` +
    `<p class="hint">Les pourcentages portent sur tes ${CO.HIST} dernières réponses. Avec « Priorité aux tonalités faibles », le hasard te ramène vers les cases ratées, lentes, anciennes ou jamais jouées.</p>` +
    saveHTML();
}

// ---------- sauvegarde : fichier, copies automatiques, alertes ----------
const plur = (n, a, b = a + 's') => `${n} ${n > 1 ? b : a}`;
const sumUp = s => `${plur(SV.answers(s), 'réponse')} sur ${plur(Object.keys(s.days).length, 'jour')}, ${plur(s.custom.length, 'progression')} perso`;
const when = t => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const nowState = () => ({ stats: STATS, days: DAYS, custom: CUSTOM.map(SV.packCustom) });
const WARN = {
  plein: "Stockage plein : tes derniers résultats ne sont pas enregistrés. Sauvegarde-les dans un fichier, puis libère de l'espace.",
  ecriture: "Tes derniers résultats ne sont pas encore enregistrés. L'application réessaie ; par sécurité, sauvegarde-les dans un fichier.",
  inaccessible: "Tes anciens progrès sont inaccessibles pour l'instant. Ce que tu joues est gardé à part et leur sera ajouté dès qu'ils seront de nouveau lisibles. Ferme les autres onglets, puis recharge la page.",
  illisible: "Une ancienne sauvegarde était abîmée. Elle a été mise de côté et l'application a repris ce qui était lisible. Si tu as un fichier de sauvegarde, restaure-le."
};
const SA = { warn: null, first: null, due: false, imp: null, undo: null, msg: '', snaps: [], safe: null, asked: false };
function saveHTML() {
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
function drawSave() {
  const k = SA.warn || SA.first, el = $('saveBar'), due = !k && SA.due && !S.sess;
  el.hidden = !k && !due; if (el.hidden) { el.innerHTML = ''; return; }
  el.className = 'toast ' + (k ? 'bad' : '');
  el.innerHTML = `<div>${esc(k ? WARN[k] : "Plus d'un mois de travail sans fichier de sauvegarde. Un clic suffit.")}</div><div class="acts"><button class="btn" data-s="exp">Sauvegarder</button>${SA.warn ? '' : `<button class="btn ghost" data-s="ok">${k ? 'Compris' : 'Plus tard'}</button>`}</div>`;
}
const refreshSnaps = async () => { SA.snaps = await ST.snaps(); };
// Demandée après une première réponse, une fois par mois au plus : certains navigateurs posent la question à l'utilisateur.
async function protect() {
  if (SA.asked || SA.safe) return; SA.asked = true;
  const now = Date.now(); if (now - store.get('cadran.persist', 0) < 30 * 864e5) return;
  store.set('cadran.persist', now); SA.safe = await ST.persisted(true);
}
function exportAll() {
  const a = document.createElement('a'), now = Date.now(), u = URL.createObjectURL(new Blob([JSON.stringify(SV.toFile(nowState(), now))], { type: 'application/json' }));
  a.href = u; a.download = `cadran-harmonique-${CO.dayKey(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  store.set('cadran.export', now); SA.due = false; SA.first = null; drawSave();
}
// Nouvel état venu du stockage : restauration, effacement, ou autre onglet.
function adopt(s) {
  if (!R.length) return;
  const was = JSON.stringify(CUSTOM.map(SV.packCustom)); STATS = s.stats; DAYS = s.days; CUSTOM = s.custom.map(normCustom);
  if (!S.build && JSON.stringify(s.custom) !== was) {
    if (S.prog !== '__draft' && !allP().some(p => p.id === S.prog)) { tStop(); S.prog = firstOf(S.mode).id; rebuild(true); }
    renderAll();
  } else drawStats();
}
// Restauration ou effacement : une copie de l'état actuel est faite dans la même transaction.
async function whole(op, why, done) {
  const now = Date.now(), s = await ST.write({ ...op, why, now });
  SA.imp = null; S.sdel = false;
  if (!s) { SA.msg = "Échec : rien n'a été changé."; drawStats(); return; }
  await refreshSnaps(); SA.undo = SA.snaps.find(k => k[0] === now) || null; SA.msg = done(s); adopt(s);
}
function showFile(txt) {
  const f = SV.readFile(txt); SA.imp = f.error ? null : { ...f, label: 'Sauvegarde' }; SA.msg = f.error || ''; drawStats();
}
async function showSnap(k) { const data = await ST.snap(k); if (data) SA.imp = { data, date: k[0], skipped: 0, label: 'Copie automatique' }; else SA.msg = 'Copie illisible.'; drawStats(); }
const PLAYNM = { listen: 'Écouter', practice: 'Jouer', rhythm: 'En rythme', tech: 'Technique', ear: 'Oreille', harmo: 'Harmoniser', solo: 'Improviser' };
function drawSum() { $('sum').innerHTML = `<b>${esc(tname(S.tonic))} ${modeLow()}</b> · ${esc(S.play === 'tech' ? EXOS[S.exo] : getProg().nm)} · ${PLAYNM[S.play]}`; }
function render(center = true) { $('show').hidden = !(S.play === 'practice' && !showT() || S.play === 'ear' && S.earAns === 'keys' && !S.ear.ans); drawWheel(); drawNow(); drawPiano(center); drawStatus(); drawSum(); drawStaff(); drawSess(); saveSet(); }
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
const barLen = () => S.beats === 3 ? 3 : 4;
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
  S.pv = null; TR.bus = AU.bus(); CAL = null;
  EV = []; SO = []; S.solo = { n: 0, ok: 0, last: -9 };
  Object.assign(TR, { on: true, done: false, first: true, bpm: S.bpm, ton: S.tonic, tour: { ...zero(), ton: S.tonic, bpm: S.bpm }, next: AU.now() + 0.08, step: 0, ci: S.idx, count: countIn && S.countin ? barLen() : 0, bt: 0, backT: null, L: tList() });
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
  EV = []; SO = [];
  if (!silent) { if (/^(Décompte|Chargement)/.test(S.msg)) S.msg = ''; drawStatus(); updateButtons(); }
}
// En rythme, on programme plus tôt : les notes jouées un peu en avance doivent trouver leur événement.
function pump() {
  // Onglet en arrière-plan : le navigateur ne réveille la page qu'une fois par seconde, on programme donc plus loin.
  const la = document.hidden ? 1.6 : ['rhythm', 'solo'].includes(S.play) ? 0.32 : 0.12;
  if (TR.on && TR.next < AU.now() - 0.3) TR.next = AU.now() + 0.05;
  while (TR.on && !TR.done && TR.next < AU.now() + la) {
    if (TR.step === 0) TR.bpm = S.bpm;
    const spb = 60 / TR.bpm, d = TR.count > 0 ? spb : stepDur(TR.step, spb); tick(TR.next, spb); TR.next += d;
  }
}
function tick(t, spb) {
  if (TR.count > 0) { const n = TR.count; AU.click(t, n === TR.total, TR.bus); at(t, () => { S.msg = 'Décompte : ' + n; drawStatus(); }); TR.count--; return; }
  const L = TR.L, i = TR.ci, it = L[i], steps = chordBeats(it) * 2, k = TR.step, rhythm = S.play === 'rhythm', bar = barLen(), quiet = isSilent(TR.bt, bar, S.gap);
  const sdur = j => { let s = 0; for (let x = k; x < Math.min(steps, k + j); x++) s += stepDur(x, spb); return s; };
  if (k === 0) { const tn = TR.ton; at(t, () => onChordStart(i, L, tn)); if (rhythm) expect(it, steps, t, spb); if (S.play === 'solo') soloAim(it, t, spb, tn); }
  // Mains séparées : l'app joue la main que tu ne travailles pas.
  // Métronome à trous : pendant le silence, l'accompagnement se tait aussi, sinon il donnerait le tempo.
  const other = h => !rhythm || !quiet && (S.acc || (S.hands !== 'both' && S.hands !== h));
  const ped = pedalled(S), last = i >= L.length - 1 && (!S.loop || S.play === 'harmo'), prev = i ? L[i - 1] : L[L.length - 1];
  // Avec la pédale, l'accord déborde un peu sur le suivant : les étouffoirs ne retombent qu'une fois la nouvelle harmonie frappée.
  const link = last ? 1.2 : Math.min(0.09, spb * 0.15), hits = h => ped ? sustain(h, steps) : h, len2 = (len, q) => ped ? sdur(len) + link : sdur(len) * q;
  if (other('rh')) for (const [s, notes, len] of hits(rhHits(it, steps, VO()))) if (s === k) playRHnotes(notes, t, len2(len, 0.97), TR.bus, S.rhr === 'hold' && !TR.first ? prev.rh : null);
  if (other('lh')) for (const [s, notes, len] of hits(lhHits(it, steps, VO()))) if (s === k) notes.forEach(m => AU.tone(m, t, len2(len, 0.95), LHV, TR.bus, S.sound));
  if (S.play === 'harmo' && k === 0 && MEL[i] != null) AU.tone(MEL[i], t, len2(steps, 0.95), 0.2, TR.bus, S.sound);
  if (k % 2 === 0) {
    const c = clickAt(TR.bt, bar, S.mpat, S.gap); if (S.metro && c) AU.click(t, c.acc, TR.bus);
    if (TR.bt && !quiet && isSilent(TR.bt - 1, bar, S.gap)) TR.backT = t + lag();
    if (S.gap && S.metro && TR.bt % bar === 0 && quiet && !(TR.bt && isSilent(TR.bt - 1, bar, S.gap))) at(t, () => { S.msg = 'Silence : garde le tempo dans ta tête.'; S.fbk = ''; drawStatus(); });
    TR.bt++;
  }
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
  if (S.play === 'listen' || S.play === 'harmo' || S.play === 'solo') S.msg = '';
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
    if (g.common && !DR) stat(kL(), g.kept === g.common, 0, {}, false);
    S.leg = g.common ? `legato : ${g.kept} note${g.kept > 1 ? 's' : ''} commune${g.kept > 1 ? 's' : ''} tenue${g.kept > 1 ? 's' : ''} sur ${g.common}` : '';
    const ms = now - S.tShown, ok1 = !S.missed;
    if (DR) { if (S.idx === 1) { passage(DR.q[DR.i].a, DR.q[DR.i].b, ok1, ms, true); DR.last = ok1; } }
    else { stat(kP(), ok1, ms); S.tourP.n++; if (!ok1) S.tourP.err++; if (S.from) passage(S.from, it.step, ok1, ms, false); }
    S.ok++; S.streak = S.missed ? 0 : S.streak + 1; S.lock = true; S.reveal = true; S.msg = 'Juste.'; S.fbk = 'ok'; S.played = J.played; S.okAt = now; feel(it);
    render(false); ADV = setTimeout(advance, S.sub ? 1300 : 750);
    return;
  }
  if (J.extra.length) {
    if (!S.tried) { S.err++; S.streak = 0; S.tried = true; S.missed = true; S.wrong++; }
    S.fbk = 'bad';
    // Deux essais ratés : on montre la réponse plutôt que de laisser chercher au hasard.
    if (S.wrong >= 2 && !S.reveal) { S.reveal = true; render(false); }
    S.msg = showT() ? 'En trop : ' + names(J.extra) + (J.miss.length ? ' · il manque : ' + names(J.miss) : '') : (S.valid === 'exact' ? 'Pas les bonnes touches.' : "Une note n'appartient pas à l'accord.");
  } else if (J.miss.length) { S.fbk = ''; S.msg = showT() ? 'Il manque : ' + names(J.miss) : 'Encore ' + J.miss.length + ' note' + (J.miss.length > 1 ? 's' : '') + '.'; }
  else if (!J.two) { S.fbk = ''; S.msg = it.hold ? 'Joue la mélodie à droite et l\'accord entier à gauche.' : 'Main droite juste. Ajoute la main gauche' + (showT() ? ' : ' + pcn(it, mod12(it.lh[0])) + ' dans les graves' : '') + '.'; }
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
  if (DR) { drillNext(played); return; }
  let from = R[S.idx].step;
  if (S.idx >= R.length - 1) {
    const lvl = fadeHelp();
    if (S.rndKey || !S.loop) from = null;
    if (S.rndKey) { S.tonic = nextTon(); rebuild(true); fillSelects(); msg = `Tour terminé. Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`; }
    else if (S.loop) { S.idx = 0; msg = 'Tour terminé, on recommence.'; }
    else msg = 'Progression terminée. Bravo.';
    msg += lvl;
  } else S.idx++;
  const tour = S.idx === 0 || !from ? { n: 0, err: 0 } : S.tourP;
  attempt(played, from); S.tourP = tour; S.msg = msg; render(true); drawStats();
}
// Fin de tour : un tour entier sans faute retire un cran d'aide, un tour trop raté en rend un.
function fadeHelp() {
  const { n, err } = S.tourP; if (S.help !== 'auto' || n < R.length) return '';
  const lv = levelAt(S.tonic), nl = SRS.nextLevel(lv, n, err); if (nl === lv) return '';
  save({ op: 'level', key: kA(), lv: nl, now: Date.now() });
  return nl > lv ? ` Sans faute : moins d'aide maintenant (${HELPNM[SRS.HELP[nl]]}).` : ` On remet un peu d'aide (${HELPNM[SRS.HELP[nl]]}).`;
}

// ---------- révision des passages ----------
// Un passage dû : tu le joues une fois de mémoire. Juste, on passe au suivant. Raté, on l'isole jusqu'à trois réussites de suite.
function startDrill(list) {
  if (!list.length) return false;
  const saved = DR ? DR.saved : S.sess ? null : settings(); tStop(true); if (S.build) { S.build = false; DRAFT = null; }
  DR = { q: list, i: 0, first: 0, saved, help: 'name', prog: null }; loadCard(); return true;
}
function loadCard() {
  const c = DR.q[DR.i];
  Object.assign(DR, { help: c.solid ? 'roman' : 'name', tries: 0, run: 0, last: false, prog: { id: '__drill', mode: c.mode, lv: 'Révision', nm: cardNm(c), st: [c.a, c.b], why: 'Un seul enchaînement, isolé de sa progression.', tip: 'Prépare la main au-dessus du deuxième accord avant de lâcher le premier.' } });
  Object.assign(S, { mode: c.mode, tonic: c.tonic, voicing: c.voicing, hands: c.hands, help: 'auto', prog: '__drill', secProg: '__drill', sec: 'all', rndKey: false, loop: true });
  syncControls(); rebuild(true); if (S.play !== 'practice') setPlayMode('practice'); renderAll();
}
function drillNext(played) {
  const d = DR; let msg = '';
  if (S.idx === 0) S.idx = 1;
  else {
    d.tries++; d.run = d.last ? d.run + 1 : 0;
    if ((d.tries === 1 && d.last) || d.run >= 3 || d.tries >= 10) {
      if (d.tries === 1) d.first++;
      if (++d.i >= d.q.length) { const m = `Révision terminée : ${plur(d.q.length, 'passage')}, ${d.first} de mémoire du premier coup.`; if (S.sess) nextBlock(); else leaveDrill('practice'); S.msg = m; drawStatus(); return; }
      loadCard(); S.msg = 'Passage suivant.'; drawStatus(); return;
    }
    d.help = d.last ? 'name' : 'all'; S.idx = 0;
    msg = d.last ? `Encore ${3 - d.run} fois juste d'affilée.` : 'On l\'isole : joue ce passage juste trois fois de suite.';
  }
  attempt(played); S.msg = msg; render(true); drawStats();
}
// Quitte la révision et rend les réglages d'avant.
function leaveDrill(play) {
  if (!DR) return;
  const s0 = DR.saved; DR = null;
  if (s0) applySet({ ...s0, play: play || s0.play }); else { S.prog = firstOf(S.mode).id; rebuild(true); }
}

// ---------- improvisation ----------
// Tierce et septième (ou quinte) disent à elles seules quel accord on entend : les poser sur le premier temps, c'est jouer les changements.
function soloAim(it, t, spb, tn) {
  const e = { t: t + lag(), it, spb, hit: false }; SO = SO.filter(x => x.t > AU.now() - 4); SO.push(e);
  at(e.t + spb * 0.6, () => {
    // Personne ne joue : rien à noter.
    if (S.solo.last < e.t - 4 * spb) return;
    S.solo.n++; if (e.hit) S.solo.ok++; stat(kS(tn), e.hit);
    S.fbk = e.hit ? 'ok' : ''; S.msg = e.hit ? `${nmc(it)} : note guide sur le temps.` : `${nmc(it)} : vise ${it.gt.map(p => pcn(it, p)).join(' ou ')} sur le premier temps.`; drawStatus();
  });
}
function soloHit(m, t) {
  if (S.play !== 'solo' || !TR.on) return; S.solo.last = t;
  const e = SO.find(x => t >= x.t - 0.18 && t <= x.t + x.spb * 0.5); if (e && e.it.gt.includes(mod12(m))) e.hit = true;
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
  // Un tour ne compte qu'à partir de sa première note : laisser tourner le métronome n'est pas rater.
  const tour = EV.reduce((b, e) => Math.abs(e.t - t) < Math.abs(b.t - t) ? e : b).tour;
  if (!tour.hit) { tour.hit = true; tour.buf.forEach(e => gradeEv(e, 'miss')); tour.buf = []; }
  const h = matchHit(EV, m, t, rValid());
  if (h.ev) gradeEv(h.ev, gradeOf(h.off, Math.min(tolOf(TR.bpm, S.tight), h.ev.win)), h.off * 1000);
  else if (h.extra && S.scope === 'full') { tour.x++; S.rg.tot.x++; S.fbk = 'bad'; S.msg = 'Note en trop.'; drawStatus(); }
}
function gradeEv(e, k, off) {
  const t = e.tour; if (!t.hit) { t.buf.push(e); return; }
  t[k]++; S.rg.tot[k]++; if (off !== undefined) t.offs.push(off); stat(kR(t.ton), k === 'on', 0, off !== undefined ? { off } : {});
  S.fbk = k === 'on' ? 'ok' : 'bad';
  S.msg = `${e.hand === 'rh' ? 'Main droite' : 'Main gauche'}, temps ${beatName(e.k)} : ` + { on: 'à temps', late: 'en retard', early: 'en avance', miss: 'manqué' }[k] + (off !== undefined ? ` (${off > 0 ? '+' : ''}${Math.round(off)} ms)` : '') + '.';
  if (off !== undefined && TR.backT !== null && Math.abs(e.t - TR.backT) < 0.02) { S.sub = `Retour après le silence : ${Math.abs(Math.round(off))} ms ${off < 0 ? "d'avance, tu presses" : 'de retard, tu ralentis'} sans le métronome.`; TR.backT = null; }
  drawStatus();
}
// Décalage moyen et régularité : deux défauts, deux remèdes.
function feelTour(t) {
  const x = spread(t.offs); if (!x) return '';
  const a = Math.abs(x.mean), side = x.mean < 0 ? "d'avance" : 'de retard';
  return `En moyenne ${a} ms ${side}, régularité ± ${x.sd} ms. ` + (a >= 20 && a > x.sd ? `Le décalage est constant : ${S.lat || S.cald ? (x.mean < 0 ? 'tu presses, écoute le clic avant de jouer.' : 'tu traînes, prépare la main plus tôt.') : 'lance le calibrage avant de conclure.'}` : x.sd > 35 ? 'Le décalage varie : ralentis avant de chercher la précision.' : 'Bien en place.');
}
function closeTour(t) {
  if (!t.hit) { if (t.buf.length) { S.msg = 'Tour sans note jouée : il ne compte pas.'; S.fbk = ''; drawStatus(); } return; }
  const n = t.on + t.late + t.early + t.miss; if (!n) return;
  let up = '';
  if (CO.isClean(t)) save({ op: 'bpm', key: kR(t.ton), bpm: t.bpm });
  if (S.ramp) {
    const l = CO.ladder(S.ladder, S.bpm, t); S.ladder = { good: l.good, bad: l.bad };
    if (l.bpm !== S.bpm) { up = l.bpm > S.bpm ? ` Trois tours propres : on passe à ${l.bpm} BPM.` : ` On redescend à ${l.bpm} BPM pour nettoyer.`; S.bpm = l.bpm; writeCtl('bpm'); }
  }
  S.rg.last = `Dernier tour : ${t.on} à temps sur ${n}.${up}`; S.sub = feelTour(t);
  drawStatus(); drawStats(); saveSet();
}

// ---------- calibrage ----------
// Vingt clics, on joue une touche sur chacun : l'écart médian corrige le retard du son, du clavier et de l'ordinateur.
function startCal() {
  if (!AU.ensure()) return; leaveDrill(); tStop(true); preview(true);
  const b = AU.bus(), t0 = AU.now() + 0.6, clicks = [...Array(20).keys()].map(i => t0 + i * 0.6); CAL = { clicks, taps: [], bus: b }; const c = CAL;
  clicks.forEach((t, i) => AU.click(t, i % 4 === 0, b)); S.sub = ''; calMsg('Calibrage : joue une touche, toujours la même, exactement sur chaque clic.');
  setTimeout(() => { if (CAL === c) endCal(); }, (0.6 * 21 + 0.7) * 1000);
}
function calMsg(m) { S.msg = m; $('calSt').textContent = m; drawStatus(); }
function endCal() {
  const x = calibrate(CAL.clicks.map(t => t + AU.latency()), CAL.taps); CAL = null;
  if (!x.ok) { calMsg(x.n < 8 ? 'Calibrage impossible : trop peu de touches sur les clics. Recommence en jouant sur chacun.' : `Calibrage impossible : frappes trop irrégulières (± ${x.mad} ms). Recommence tranquillement.`); return; }
  S.lat = x.lat; S.cald = true; store.set('cadran.cal', 1); writeCtl('lat'); saveSet(); calMsg(`Calibré : compensation de ${x.lat} ms, mesurée sur ${x.n} frappes. À refaire si tu changes de casque, d'enceinte ou de clavier.`);
}
function onInput() { drawPiano(false); if (S.play === 'practice') check(); else if (S.play === 'ear') earKeys(); }
// Point d'entrée unique des notes jouées. ms : horodatage performance.now ; vel : 0 si l'appareil n'en donne pas.
function noteOn(m, set, ms, vel = 0) {
  const at0 = AU.now() - Math.max(0, performance.now() - ms) / 1000;
  if (CAL) { CAL.taps.push(at0); return; }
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
  rhythmHit(m, at0); soloHit(m, at0);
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
  if (DR && m !== 'practice') { const s0 = DR.saved; DR = null; if (s0) { Object.assign(S, s0); syncControls(); } else S.prog = firstOf(S.mode).id; S.play = 'listen'; rebuild(true); fillSelects(); }
  S.solo = { n: 0, ok: 0, last: -9 }; const was = S.play === m;
  tStop(true); if (S.tk?.bus) techPlay();
  Object.assign(S, { play: m, ladder: { good: 0, bad: 0 }, msg: '', fbk: '', tried: false, pv: null, reveal: false, lock: false, ok: 0, err: 0, streak: 0, horig: false });
  LATCH.clear(); attempt([]);
  if (!was || m === 'solo') R = progList(S.tonic);
  if (m === 'ear') { S.ear.cnt = 0; S.ear.pair = null; buildEar(); }
  if (m === 'tech') buildTech();
  if (m === 'harmo') newMelody();
  if (m === 'rhythm') { S.rg.tot = zero(); S.rg.last = ''; }
  S.tShown = performance.now();
  updateButtons(); render(true);
}
function updateButtons() {
  const m = S.play, pl = playing();
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $('play').textContent = { listen: pl ? 'Pause' : 'Lecture', practice: "Écouter l'accord", rhythm: pl ? 'Arrêter' : 'Démarrer', tech: S.tk?.bus ? 'Arrêter' : 'Écouter', ear: 'Réécouter', harmo: pl && !S.horig ? 'Arrêter' : 'Écouter ton harmonisation', solo: pl ? 'Arrêter' : 'Démarrer' }[m];
  $('play').disabled = m === 'harmo' && !pl && S.hans.some(x => !x);
  $('again').textContent = m === 'ear' ? 'Question suivante' : m === 'harmo' ? 'Rejouer la note' : 'Réécouter';
  $('again').hidden = ['rhythm', 'practice', 'tech', 'solo'].includes(m);
  $('clear').hidden = !['practice', 'harmo', 'tech'].includes(m);
  $('clear').textContent = m === 'harmo' ? 'Nouvelle mélodie' : m === 'tech' ? 'Recommencer' : 'Effacer mes notes';
  $('alt').hidden = m !== 'harmo'; $('alt').textContent = pl && S.horig ? 'Arrêter' : "Écouter l'original";
  $('prev').hidden = $('next').hidden = m === 'ear' || m === 'tech';
  document.querySelectorAll('[data-for]').forEach(e => { e.hidden = !e.dataset.for.split(' ').includes(m); });
}
function goto(i) {
  if (DR) return;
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
  const p = getProg(); leaveDrill();
  DRAFT = { ex: { song: p.song, ton: p.ton, beats: p.beats, sec: p.sec, len: p.st.length }, id: copy ? null : p.custom ? p.id : null, mode: S.mode, lv: 'Mes progressions', nm: copy ? '' : p.custom ? p.nm : '', st: SV.normSteps(p.st), why: '', tip: '', custom: 1 };
  S.prevProg = S.prog; S.prog = '__draft'; S.build = true; tStop(); rebuild(false); renderAll();
}
function endBuild(save) {
  if (save && DRAFT) {
    const nm = (DRAFT.nm || '').trim() || 'Ma progression ' + (CUSTOM.length + 1);
    const rec = normCustom({ id: DRAFT.id || 'c' + Date.now(), mode: S.mode, nm, st: DRAFT.st, ...DRAFT.ex, sec: DRAFT.ex?.len === DRAFT.st.length ? DRAFT.ex.sec : undefined });
    const i = CUSTOM.findIndex(p => p.id === rec.id); if (i >= 0) CUSTOM[i] = rec; else CUSTOM.push(rec);
    saveCustom(rec); S.prog = rec.id;
  } else S.prog = S.prevProg && allP().some(p => p.id === S.prevProg) ? S.prevProg : firstOf(S.mode).id;
  S.build = false; DRAFT = null; rebuild(!save); renderAll();
}
function applyPreset(id) { const p = PRESETS.find(x => x.id === id); if (p) applySet(p.s); }
function applySet({ play, ...rest }) {
  DR = null;
  if (S.build) { S.build = false; DRAFT = null; }
  Object.assign(S, rest);
  if (rest.mode && !rest.prog) S.prog = firstOf(S.mode).id;
  if (!allP().some(x => x.id === S.prog && x.mode === S.mode)) S.prog = firstOf(S.mode).id;
  S.secProg = S.prog; if (rest.sec === undefined) S.sec = 'all';
  cfg.sol = S.sol; syncControls(); rebuild(true);
  setPlayMode(play || S.play); renderAll();
  if (S.play === 'ear') earPlay();
}

// ---------- réglages gardés d'une visite à l'autre ----------
let SET = null;
const settings = () => Object.fromEntries(Object.keys(S0).map(k => [k, S[k]]));
function saveSet() { if (S.sess || S.build || DR) return; clearTimeout(SET); SET = setTimeout(() => { if (!S.sess && !S.build && !DR) store.set('cadran.settings', settings()); }, 300); }
// Ne garde que des valeurs du bon type et réellement proposées par l'interface.
function sane(src) {
  const o = {};
  for (const k of Object.keys(S0)) {
    const v = src[k]; if (typeof v !== typeof S0[k] || (typeof v === 'number' && !Number.isFinite(v))) continue;
    const e = CT[k] === 's' || k === 'beats' ? $(k) : null; if (e && ![...e.options].some(x => x.value === String(v))) continue;
    o[k] = k === 'bpm' ? Math.min(180, Math.max(40, Math.round(v))) : k === 'lat' ? Math.min(300, Math.max(-300, v)) : k === 'vol' ? Math.min(100, Math.max(0, Math.round(v))) : v;
  }
  if (!CO.isMode(o.mode)) delete o.mode;
  if (!(Number.isInteger(o.tonic) && o.tonic >= 0 && o.tonic < 12)) delete o.tonic;
  return o;
}

// ---------- séance guidée ----------
let SI = null;
const mmss = x => Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0');
function startSession() {
  if (S.build) return; leaveDrill();
  const due = SRS.queue(SRS.cards(STATS, Date.now())).length;
  const plan = CO.planSession({ min: +S.sessMin, due, stats: STATS, days: DAYS, progs: allP(), levels: LV, mode: S.mode, tonic: S.tonic, now: Date.now() });
  S.sess = { plan, i: -1, left: 0, n: 0, ok: 0, saved: S.sess ? S.sess.saved : settings() };
  clearInterval(SI); SI = setInterval(() => { if (!S.sess || document.hidden || S.sess.left <= 0) return; S.sess.left--; drawSess(); }, 1000);
  closeDrawer(); drawSave(); nextBlock();
}
function nextBlock() {
  const x = S.sess; x.i++;
  if (x.i >= x.plan.length) { endSession(); return; }
  const b = x.plan[x.i]; x.left = b.min * 60;
  if (b.drill && startDrill(SRS.queue(SRS.cards(STATS, Date.now())))) { drawSess(); return; }
  applySet(b.drill ? { play: 'practice', help: 'auto' } : b.s);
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
  ['Sept façons de travailler', "Écouter pour découvrir, Jouer pour valider au clavier (MIDI, ordinateur ou clic), En rythme sur le métronome, Technique pour les gammes et arpèges, Oreille pour reconnaître les degrés, Harmoniser pour mettre des accords sous une mélodie, Improviser pour jouer par-dessus. Dans Jouer, l'aide s'efface à mesure que tu réussis. Pas d'idée ? Lance la séance guidée : 5, 15 ou 30 minutes. Tout se règle dans le menu « Réglages » en haut à droite, qui se replie quand tu as fini."]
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
const CT = { bpm: 'n', beats: 'n', lat: 'n', vol: 'n', sus: 'c', metro: 'c', countin: 'c', arp: 'c', loop: 'c', eighths: 'c', swing: 'c', names: 'c', rndKey: 'c', weak: 'c', acc: 'c', earCad: 'c', echo: 'c', ahead: 'c', staff: 'c', ramp: 'c', earMove: 'c', earInv: 'c',
  rhr: 's', sound: 's', room: 's', voicing: 's', inv: 's', span: 's', lh: 's', help: 's', earPool: 's', earLen: 's', valid: 's', hands: 's', scope: 's', exo: 's', oct: 's', sol: 'b', gap: 'c', mpat: 's', tight: 's', earAns: 's', sessMin: 's' };
const readCtl = k => { const e = $(k), t = CT[k]; return t === 'c' ? e.checked : t === 'n' ? +e.value : t === 'b' ? e.value === '1' : e.value; };
function writeCtl(k) {
  const e = $(k), t = CT[k], v = S[k];
  if (t === 'c') e.checked = !!v; else if (t === 'b') e.value = v ? '1' : '0'; else e.value = String(v);
  if (k === 'bpm') $('bpmv').textContent = v;
  if (k === 'lat') $('latv').textContent = v;
  if (k === 'vol') { $('volv').textContent = v; AU.setVolume(v); }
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
  if (['vol', 'room', 'sound'].includes(k)) writeCtl(k);
  if (k === 'sound' || k === 'room') AU.ready(S.sound).then(() => { if (!playing() && S.play === 'listen') playItem(view()); });
  if (['voicing', 'inv', 'span', 'lh'].includes(k)) { rebuild(false); render(true); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); }
  if (k === 'sol') { cfg.sol = S.sol; renderAll(); }
  if (k === 'help' && S.play === 'practice') { attempt([]); S.msg = ''; }
  if (k === 'beats' && playing()) tStart(false);
  if (['help', 'loop', 'ahead', 'staff', 'ramp', 'rndKey'].includes(k)) { render(true); if (k === 'help') drawStats(); }
  if (k === 'names') drawPiano(false);
  if (k === 'hands' || k === 'valid') { const pl = playing(); S.ladder = { good: 0, bad: 0 }; if (S.play === 'tech') buildTech(); else attempt([]); S.msg = ''; S.fbk = ''; render(true); drawStats(); if (pl) tStart(false); }
  if (k === 'scope' && playing()) tStart(false);
  if (k === 'exo' || k === 'oct') { if (S.tk?.bus) techPlay(); buildTech(); S.msg = ''; S.sub = ''; S.fbk = ''; render(true); drawStats(); }
  if (['earPool', 'earLen', 'earInv', 'earAns'].includes(k) && S.play === 'ear') { S.ear.pair = null; buildEar(); drawStats(); render(true); earPlay(); }
  if (k === 'earMove') render(true);
  saveSet();
}
for (const k of Object.keys(CT)) $(k).addEventListener(CT[k] === 'n' && k !== 'beats' ? 'input' : 'change', () => { S[k] = readCtl(k); onCtl(k); });

$('sessBtn').addEventListener('click', startSession);
$('sessN').addEventListener('click', nextBlock);
$('sessX').addEventListener('click', endSession);
$('sec').addEventListener('change', e => { S.sec = e.target.value; const pl = playing(); rebuild(true); renderAll(); if (pl) tStart(false); });
$('calBtn').addEventListener('click', startCal);
$('show').addEventListener('click', () => {
  if (S.play === 'ear') { earResult(false, null); return; }
  if (S.play !== 'practice' || S.lock) return;
  if (!S.missed) { S.err++; S.streak = 0; } S.missed = S.reveal = true; S.msg = 'Regarde, relâche, puis joue-le.'; render(true);
});
$('mode').addEventListener('change', e => { const nm = e.target.value; leaveDrill(); e = { target: { value: nm } }; S.mode = e.target.value; if (S.build) { S.build = false; DRAFT = null; } S.prog = firstOf(S.mode).id; S.del = null; tStop(); rebuild(true); renderAll(); if (S.play === 'ear') earPlay(); });
$('ton').addEventListener('change', e => { const pc = +e.target.value; leaveDrill(); S.tonic = pc; rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'ear') earPlay(); });
$('rnd').addEventListener('click', () => { leaveDrill(); S.tonic = pickTonic(); rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); else if (S.play === 'ear') earPlay(); else if (S.play === 'harmo') playMel(); });
$('prog').addEventListener('change', e => { if (!['__draft', '__drill'].includes(e.target.value)) openProg(e.target.value); });
$('preset').addEventListener('change', e => { applyPreset(e.target.value); e.target.value = ''; });
$('modes').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { setPlayMode(b.dataset.m); drawStats(); if (S.play === 'ear') earPlay(); else if (S.play === 'harmo') playMel(); } });
$('about').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p) { if (S.build) return; S.xio = null; openProg(b.dataset.p); return; }
  const id = b.id;
  if (id === 'bNew') { S.del = null; S.xio = null; startBuild(true); return; }
  if (id === 'bEdit') { S.del = null; S.xio = null; startBuild(false); return; }
  if (id === 'bDel') { const pid = S.prog; if (S.del !== pid) { S.del = pid; drawAbout(); return; } CUSTOM = CUSTOM.filter(p => p.id !== pid); save({ op: 'del', id: pid }); S.del = null; S.prog = firstOf(S.mode).id; rebuild(true); renderAll(); return; }
  if (id === 'bExp') { S.xio = S.xio === 'exp' ? null : 'exp'; drawAbout(); return; }
  if (id === 'bImp') { S.xio = S.xio === 'imp' ? null : 'imp'; drawAbout(); return; }
  if (id === 'bGrid') { S.xio = S.xio === 'grid' ? null : 'grid'; drawAbout(); $('gTxt')?.focus(); return; }
  if (id === 'gGo') { gridGo(); return; }
  if (id === 'gSave') { gridSave(); return; }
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
  if (e.target.id === 'gTon') { GR.tonic = +e.target.value; drawAbout(); return; }
  if (e.target.id === 'gMode') { GR.mode = e.target.value; drawAbout(); return; }
  if (e.target.id === 'gBeats') { GR.beats = +e.target.value; GR.res = null; drawAbout(); return; }
  const s = e.target.closest('select[data-k]'); if (!s || !DRAFT) return;
  const i = +s.closest('.brow').dataset.i, k = +s.dataset.k;
  DRAFT.st[i][k] = k === 1 ? s.value : +s.value;
  rebuild(false); S.idx = Math.min(i, R.length - 1); render(true); playItem(view());
});
$('about').addEventListener('input', e => {
  if (e.target.id === 'gTxt') { GR.txt = e.target.value; if (GR.res) { GR.res = null; $('gSave')?.remove(); $('gGo').classList.add('main'); } }
  if (e.target.id === 'gNm') GR.nm = e.target.value;
  if (e.target.id === 'bname' && DRAFT) DRAFT.nm = e.target.value; });
$('stats').addEventListener('click', e => {
  const id = e.target.id, p = SA.imp, card = e.target.closest('[data-card]'), pair = e.target.closest('[data-pair]');
  if (card || id === 'sDrill') {
    const L = SRS.cards(STATS, Date.now()), q = card ? L.filter(c => c.key === card.dataset.card) : SRS.queue(L);
    if (S.sess) return; if (startDrill(q)) closeDrawer(); return;
  }
  if (pair) { leaveDrill(); S.earPool = 'adapt'; writeCtl('earPool'); setPlayMode('ear'); S.ear.pair = pair.dataset.pair.split(',').map(Number); S.ear.left = 10; buildEar(); render(true); closeDrawer(); earPlay(); return; }
  if (id === 'sSess') startSession();
  else if (id === 'sExp') exportAll();
  else if (id === 'iNo') { SA.imp = null; SA.msg = "Rien n'a été changé."; drawStats(); }
  else if (id === 'iMerge' && p) whole({ op: 'restore', how: 'merge', data: p.data }, 'avant restauration', s => 'Fusion faite : ' + sumUp(s) + '.');
  else if (id === 'iRepl' && p) whole({ op: 'restore', how: 'replace', data: p.data }, 'avant restauration', s => 'Remplacement fait : ' + sumUp(s) + '.');
  else if (id === 'sUndo' && SA.undo) showSnap(SA.undo);
  else if (id === 'sSnapGo') { const k = SA.snaps[+$('sSnap').value]; if (k) showSnap(k); }
  else if (id === 'sReset') {
    if (!S.sdel) { S.sdel = true; drawStats(); return; }
    whole({ op: 'reset' }, 'avant effacement', () => 'Résultats effacés. Tes progressions perso sont gardées.');
  }
});
$('stats').addEventListener('change', e => {
  if (e.target.id === 'cvS') { S.cv.sk = e.target.value; drawStats(); $('cvS').focus(); return; }
  if (e.target.id === 'cvP') { S.cv.per = e.target.value; drawStats(); $('cvP').focus(); return; }
  if (e.target.id === 'sImp' && e.target.files[0]) e.target.files[0].text().then(showFile, () => showFile('')); });
$('saveBar').addEventListener('click', e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  if (b.dataset.s === 'exp') { exportAll(); return; }
  if (!SA.first) store.set('cadran.rappel', Date.now() + 7 * 864e5);
  SA.first = null; SA.due = false; drawSave();
});
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) goto(+b.dataset.i); });
$('nodes').addEventListener('click', e => { const g = e.target.closest('[data-d]'); if (g) pickNode(+g.dataset.d, g.dataset.in === '1'); });
$('nodes').addEventListener('keydown', e => { const g = e.target.closest('[data-d]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); pickNode(+g.dataset.d, g.dataset.in === '1'); } });
$('piano').addEventListener('pointerdown', e => {
  const r = e.target.closest('[data-m]'); if (!r) return;
  const m = +r.dataset.m; keyOn('p' + e.pointerId, m);
  const now = performance.now();
  if (S.play === 'practice' || S.play === 'ear' && S.earAns === 'keys') { if (LATCH.has(m) && !S.lock) noteOff(m, LATCH); else noteOn(m, LATCH, now); }
  else if (CAL || ['rhythm', 'tech', 'solo'].includes(S.play)) noteOn(m, new Set(), now);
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
function openDrawer(tab) {
  const d = $('drawer'); d.hidden = false; $('menuBtn').setAttribute('aria-expanded', 'true');
  if (tab) selectTab(tab); else if ($('tab-stats').getAttribute('aria-selected') === 'true') selectTab('stats');
}
function closeDrawer() { $('drawer').hidden = true; $('menuBtn').setAttribute('aria-expanded', 'false'); }
function selectTab(t) {
  document.querySelectorAll('.dtabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.dpane').forEach(p => { p.hidden = p.dataset.pane !== t; });
  if (t === 'stats') { drawStats(); Promise.all([refreshSnaps(), ST.persisted().then(x => { SA.safe = x; })]).then(drawStats); }
}
$('menuBtn').addEventListener('click', () => $('drawer').hidden ? openDrawer() : closeDrawer());
$('sum').addEventListener('click', () => openDrawer('set'));
$('dclose').addEventListener('click', closeDrawer);
document.querySelector('.dtabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) selectTab(b.dataset.tab); });
document.addEventListener('pointerdown', e => {
  if ($('drawer').hidden || S.build || !$('intro').hidden) return;
  if (e.target.closest('#drawer,#menuBtn,#sum')) return;
  closeDrawer();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('drawer').hidden && $('intro').hidden) { closeDrawer(); $('menuBtn').focus(); } });


// ---------- démarrage ----------
document.body.inert = true;
const BOOT = await ST.open({ onWarn: w => { if (w === SA.warn) return; SA.warn = w; drawSave(); }, onSync: adopt });
STATS = BOOT.state.stats; DAYS = BOOT.state.days; CUSTOM = BOOT.state.custom.map(normCustom);
SA.first = BOOT.warn; SA.due = SV.backupDue({ days: DAYS, last: store.get('cadran.export', 0), snooze: store.get('cadran.rappel', 0), now: Date.now() });
document.body.inert = false;
function start(d) {
  const src = d && typeof d === 'object' && Object.keys(d).length ? d : store.get('cadran.settings', null) || {};
  Object.assign(S, sane(src)); S.secProg = S.prog; S.cald = !!store.get('cadran.cal', 0);
  if (src.build && src.draft && SV.validSteps(src.draft.st)) {
    DRAFT = { id: src.draft.id || null, nm: String(src.draft.nm || ''), st: SV.normSteps(src.draft.st), mode: S.mode, lv: 'Mes progressions', why: '', tip: '', custom: 1 };
    S.build = true; S.prog = '__draft'; S.prevProg = src.prevProg || null;
  } else if (!allP().some(p => p.id === S.prog)) S.prog = firstOf(S.mode).id;
  if (!S.build) S.mode = getProg().mode;
  cfg.sol = S.sol; syncControls(); drawRing();
  const pm = S.play; S.play = 'listen'; rebuild(false);
  S.idx = Math.min(Math.max(0, S.idx | 0), R.length - 1);
  setPlayMode(pm); renderAll();
  drawSave();
  if (store.get('cadran.midi', 0)) initMidi();
  if (!store.get('cadran.intro', 0)) showIntro(0);
}
document.addEventListener('visibilitychange', () => { if (playing()) pump(); });
window.claude?.hot?.snapshot?.(() => { const o = {}; for (const k of Object.keys(S0)) o[k] = S[k]; o.build = S.build; o.draft = DRAFT && { id: DRAFT.id, nm: DRAFT.nm, st: DRAFT.st }; o.prevProg = S.prevProg; return o; });
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
// Hors ligne : l'application et les pianos déjà entendus restent disponibles sans connexion.
try { navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch (e) {}
