// Interface : état, rendu du cadran et du clavier, modes Écouter / Jouer / En rythme / Oreille / Harmoniser, transport.
import { cfg, ROM, Q, MODES, FNAME, COL, mod12, tonicOf, tonicName, lab, pcName, cname, mk } from './theory.js';
import { voiceChord, fingerSeq, strideFingers, lhHits, rhHits, posLabel } from './voicing.js';
import { P, LV, PRESETS } from './data.js';
import * as AU from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LHC = '#7aa8ff', RHC = '#5fe3c2', OKC = '#ffd35c', BADC = '#ff5d6c', MELC = '#ff8fd0';
const KB = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
const PLAY = ['listen', 'practice', 'rhythm', 'ear', 'harmo'];
const GROUPS = [...LV, 'Mes progressions'];

const S0 = { mode: 'major', tonic: 0, prog: 'walk', idx: 0, bpm: 70, beats: 4, arp: false, loop: true, names: true, metro: true, countin: true,
  voicing: 'close', inv: 'auto', lh: 'oct', sol: false, play: 'listen', help: 'all', strict: false, rndKey: false, weak: true,
  sound: 'piano', eighths: false, swing: false, rhr: 'hold', echo: false, lat: 0, acc: false, earPool: 'dia', earCad: true };
const S = { ...S0, pv: null, build: false, prevProg: null, reveal: false, lock: false, wait: false, tried: false, ok: 0, err: 0, streak: 0,
  del: null, sdel: false, msg: '', fbk: '', tShown: 0, pedal: false, horig: false, xio: null, melKey: '', hans: [],
  rg: { cur: null, done: true, t0: 0, dur: 1, started: false, last: '', tour: null, tot: null }, ear: { q: 0, last: -1, ans: false } };
let R = [], EAR = [], HV = [], MEL = [], hang = 0, lastW = 0, DRAFT = null, CUSTOM = [], STATS = {}, MIDIA = null;
const MID = new Set(), KBH = new Set(), LATCH = new Set(), TO = new Set(), ONSET = new Map();
const TR = { on: false, iv: null, next: 0, step: 0, ci: 0, count: 0, total: 0, done: false, bus: null, L: [] };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const zero = () => ({ on: 0, late: 0, early: 0, miss: 0 });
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
  return Array.isArray(st) && st.length > 0 && st.length <= 24 && st.every(s => Array.isArray(s) && Number.isInteger(s[0]) && s[0] >= 1 && s[0] <= 7 && Q[s[1]]
    && [-1, 0, 1].includes(s[2] ?? 0) && (s[4] === undefined || [0.5, 1, 2].includes(s[4])));
}
const normSteps = st => st.map(s => [s[0], s[1], s[2] || 0, String(s[3] || '').slice(0, 40), s[4] || 1]);
const normCustom = p => ({ id: p.id, mode: p.mode, lv: 'Mes progressions', nm: String(p.nm || 'Ma progression').slice(0, 60), st: normSteps(p.st),
  why: 'Progression créée par toi.', tip: 'Teste-la avec plusieurs voicings, puis en mode Jouer.', custom: 1 });
CUSTOM = store.get('cadran.custom', []);
CUSTOM = Array.isArray(CUSTOM) ? CUSTOM.filter(p => p && typeof p.id === 'string' && MODES[p.mode] && validSteps(p.st)).map(normCustom) : [];
const saveCustom = () => store.set('cadran.custom', CUSTOM.map(({ id, mode, nm, st }) => ({ id, mode, nm, st })));
const allP = () => [...P, ...CUSTOM];
const firstOf = m => P.find(p => p.mode === m) || P[0];
const getProg = () => (S.prog === '__draft' && DRAFT) ? DRAFT : allP().find(p => p.id === S.prog) || firstOf(S.mode);

// ---------- statistiques ----------
STATS = store.get('cadran.stats', {});
if (!STATS || typeof STATS !== 'object') STATS = {};
function stat(key, ok, ms) {
  const s = STATS[key] || (STATS[key] = { n: 0, ok: 0, ms: 0 });
  s.n++; if (ok) { s.ok++; if (ms) s.ms += ms; }
  s.d = Date.now(); store.set('cadran.stats', STATS);
}
const kP = (t = S.tonic) => `p|${S.mode}|${S.prog}|${t}`;
const kR = (t = S.tonic) => `r|${S.mode}|${S.prog}|${t}`;
const randTonic = () => { let p; do p = Math.floor(Math.random() * 12); while (p === S.tonic); return p; };
function pickTonic() {
  if (!S.weak) return randTonic();
  const w = [...Array(12).keys()].map(t => {
    if (t === S.tonic) return 0;
    const s = STATS[kP(t)];
    if (!s || !s.n) return 3;
    const er = 1 - s.ok / s.n, avg = s.ok ? s.ms / s.ok : 4000;
    return 1 + er * 6 + Math.min(3, avg / 2000);
  });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let t = 0; t < 12; t++) { r -= w[t]; if (r <= 0) return t; }
  return randTonic();
}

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

function rebuild(reset) {
  S.pv = null;
  R = voiceAll(getProg().st.map(s => mk(S.mode, ton(), s)));
  if (reset) S.idx = 0;
  S.idx = Math.min(S.idx, R.length - 1);
  LATCH.clear(); S.msg = ''; S.fbk = '';
  if (S.play === 'ear') buildEar();
  if (S.play === 'harmo') { const k = `${S.mode}|${S.prog}|${S.tonic}|${R.length}`; if (reset || k !== S.melKey) newMelody(); else hvBuild(); }
  S.tShown = performance.now();
}
const view = () => S.pv || R[S.idx];
const prevOf = () => S.pv ? R[S.idx] : S.idx > 0 ? R[S.idx - 1] : (S.loop && R.length > 1 ? R[R.length - 1] : null);
const showT = () => S.help === 'all' || S.reveal || !['practice', 'rhythm'].includes(S.play);
const showN = () => S.help !== 'roman' || S.reveal || !['practice', 'rhythm'].includes(S.play);
const held = () => new Set([...MID, ...KBH, ...LATCH]);
function req(it) { const a = [...it.rh, ...it.lh]; return S.strict ? new Set(a) : new Set(a.map(mod12)); }
function matches(it, H) {
  const need = req(it), got = S.strict ? H : new Set([...H].map(mod12));
  return got.size === need.size && [...need].every(x => got.has(x));
}

// ---------- oreille & harmonisation ----------
function buildEar() {
  let pool;
  if (S.earPool === 'prog') { const seen = new Set(); pool = R.filter(c => { const k = c.d + c.q + c.alt; if (seen.has(k)) return false; seen.add(k); return true; }).map(c => mk(S.mode, ton(), c.step)); }
  else pool = [1, 2, 3, 4, 5, 6, 7].map(defChord);
  EAR = voiceAll(pool, false);
  S.ear.q = Math.min(S.ear.q, EAR.length - 1);
}
function pickEar() { let i; do i = Math.floor(Math.random() * EAR.length); while (EAR.length > 1 && i === S.ear.last); S.ear = { q: i, last: i, ans: false }; S.msg = ''; S.fbk = ''; }
function earPlay() {
  if (!AU.ensure() || !EAR.length) return;
  let t = AU.now() + 0.05;
  if (S.earCad) { playItem(voiceAll([defChord(1)], false)[0], t, 1.1); t += 1.3; }
  playItem(EAR[S.ear.q], t, 1.8);
}
function earNext() { pickEar(); render(true); earPlay(); }
function earAnswer(d, inn) {
  if (S.ear.ans) return;
  const q = EAR[S.ear.q], ok = q.d === d && (q.f === 'X') === inn;
  S.ear.ans = true; stat(`e|${S.mode}|${q.rom}`, ok);
  if (ok) { S.ok++; S.streak++; S.fbk = 'ok'; S.msg = `Juste : ${q.rom} (${nmc(q)}).`; }
  else { S.err++; S.streak = 0; S.fbk = 'bad'; S.msg = `Non : c'était ${q.rom} (${nmc(q)}).`; setTimeout(() => playItem(q, AU.now() + 0.05, 1.6), 250); }
  render(true); drawStats();
  if (ok) setTimeout(() => { if (S.play === 'ear' && S.ear.ans) earNext(); }, 1600);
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
  const i = S.idx, t = AU.now() + 0.03;
  if (MEL[i] != null) AU.tone(MEL[i], t, 1.4, 0.18, null, S.sound);
  if (S.hans[i]) playItem(HV[i], t, 1.4);
}
function harmoAnswer(d, inn) {
  const i = S.idx, mel = MEL[i];
  if (mel == null || inn) return;
  const c = defChord(d), pc = mod12(mel), mname = noOct(labm(mel, R[i]));
  if (!c.tones.includes(pc)) {
    S.err++; S.streak = 0; S.fbk = 'bad'; S.msg = `${mname} n'est pas dans ${nmc(c)} : essaie un autre degré.`;
    const v = voiceOne(c, null); if (AU.ensure()) { const t = AU.now() + 0.03; playItem(v, t, 1.2); AU.tone(mel, t, 1.2, 0.18, null, S.sound); }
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
  if (S.play === 'ear') return { L: EAR, cur: S.ear.ans ? EAR[S.ear.q] : null, lines: false, names: S.ear.ans, all: true };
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
function rowsHTML(v, prev, bassLine) {
  const rows = [
    ['Main gauche', v.lh.map((m, i) => `${labm(m, v)} (${v.lhf[i]})`).join(' · ') || '—'],
    ['Main droite', v.rh.map((m, i) => `${labm(m, v)} (${v.rhf[i]})`).join(' · ')],
    ['Position', posLabel(v, VO())]
  ];
  if (prev !== undefined) rows.push(["Depuis l'accord d'avant", moveText(prev, v)]);
  if (bassLine) rows.push(['Basse', bassLine]);
  return rows.map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('');
}
const sep = '<span class="sep" aria-hidden="true">›</span>';
function drawNow() {
  const m = S.play;
  if (m === 'ear') {
    const q = EAR[S.ear.q], a = S.ear.ans;
    $('chips').innerHTML = '';
    $('name').textContent = a ? nmc(q) : '?'; $('name').style.color = a ? COL[q.f] : 'var(--ink)';
    $('meta').innerHTML = a ? `${q.rom} · <b style="color:${COL[q.f]}">${FNAME[q.f]}</b> · ${esc(q.role)}` : `Écoute, puis touche le degré sur le cadran (${esc(tname(S.tonic))} ${modeLow()}${S.earCad ? ', tonique jouée avant' : ''}).`;
    $('rows').innerHTML = a ? rowsHTML(q) : `<div><span>Questions</span><span>${S.earPool === 'dia' ? 'les 7 accords du mode' : 'les accords de la progression'}</span></div>`;
    return;
  }
  if (m === 'harmo') {
    const i = S.idx, a = S.hans[i], mn = MEL[i] != null ? labm(MEL[i], R[i]) : '';
    $('chips').innerHTML = R.map((c, j) => `<button class="chip${j === i ? ' on' : ''}${S.hans[j] ? ' done' : ''}" style="--c:${MELC}" data-i="${j}">${esc(MEL[j] != null ? noOct(labm(MEL[j], R[j])) : '')} · ${S.hans[j] ? esc(nmc(HV[j])) : '?'}</button>`).join(sep);
    $('name').textContent = a ? nmc(HV[i]) : '?'; $('name').style.color = a ? COL[HV[i].f] : 'var(--ink)';
    $('meta').innerHTML = `Mélodie : <b style="color:${MELC}">${esc(mn)}</b> · ` + (a ? `${HV[i].rom} · ${FNAME[HV[i].f]}` : 'choisis sur le cadran un accord qui contient cette note');
    $('rows').innerHTML = a ? rowsHTML(HV[i], i > 0 && S.hans[i - 1] ? HV[i - 1] : null) + `<div><span>Original</span><span>${esc(nmc(R[i]))} (${R[i].rom})</span></div>`
      : '<div><span>Astuce</span><span>Une note de mélodie appartient à plusieurs accords : chacun lui donne une couleur différente.</span></div>';
    return;
  }
  const v = view(), k = COL[v.f], sn = showN(), st = showT();
  $('chips').innerHTML = R.map((c, i) => `<button class="chip${i === S.idx && !S.pv ? ' on' : ''}${i < S.idx ? ' done' : ''}" style="--c:${COL[c.f]}" data-i="${i}">${esc(sn ? nmc(c) : c.rom)}${c.len && c.len !== 1 ? (c.len < 1 ? ' ½' : ' ×2') : ''}</button>`).join(sep);
  $('name').textContent = sn ? nmc(v) : v.rom; $('name').style.color = k;
  $('meta').innerHTML = (sn ? `${v.rom} · ` : '') + `<b style="color:${k}">${FNAME[v.f]}</b> · ${esc(v.role)}` + (st ? ' · ' + v.tones.map(p => pcn(v, p)).join(' ') : ' · trouve les notes') + (S.pv ? ' · <b>hors progression</b>' : '');
  const bass = R.map((c, i) => { const n = pcn(c, c.root); return i === S.idx && !S.pv ? `<em>${n}</em>` : n; }).join(' → ');
  $('rows').innerHTML = st ? rowsHTML(v, prevOf(), bass)
    : `<div><span>Objectif</span><span>${S.help === 'name' ? 'Trouve les notes et la position sans aide.' : "Trouve l'accord à partir du degré et de la tonalité (" + esc(tname(S.tonic)) + ' ' + modeLow() + ').'}</span></div>`;
}
function drawStatus() {
  const fb = $('fb'), m = S.play;
  if (m === 'listen') { fb.hidden = !S.msg; fb.className = 'fb'; fb.textContent = S.msg; return; }
  fb.hidden = false; fb.className = 'fb ' + S.fbk;
  let main = S.msg, score = '';
  if (m === 'practice') { const it = R[S.idx]; main = main || 'À toi : joue ' + (showN() ? nmc(it) : it.rom); score = `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}`; }
  else if (m === 'rhythm') { const t = S.rg.tot; main = main || (TR.on ? 'Joue chaque accord sur le premier temps.' : 'Appuie sur Démarrer : décompte, puis joue chaque accord sur son premier temps.'); score = (S.rg.last ? S.rg.last + ' · ' : '') + `Total : ${t.on} à temps, ${t.late} en retard, ${t.early} en avance, ${t.miss} manqués`; }
  else if (m === 'ear') { main = main || 'Quel degré entends-tu ?'; score = `Réussis ${S.ok} · Erreurs ${S.err} · Série ${S.streak}`; }
  else { main = main || 'Choisis un accord qui contient la note de mélodie.'; score = `${S.hans.filter(Boolean).length} / ${R.length} accords choisis`; }
  fb.innerHTML = `<div>${esc(main)}</div><div class="score">${esc(score)}</div>`;
}

// ---------- rendu : clavier ----------
const isB = m => [1, 3, 6, 8, 10].includes(mod12(m));
function pctx() {
  if (S.play === 'ear') return { v: S.ear.ans ? EAR[S.ear.q] : null, ref: EAR, show: true };
  if (S.play === 'harmo') return { v: S.hans[S.idx] ? HV[S.idx] : null, ref: R, show: true, mel: MEL[S.idx], spell: R[S.idx] };
  return { v: view(), ref: R, show: showT() };
}
function drawPiano(center) {
  if (!R.length) return;
  const pv = $('piano'), x = pctx(), v = x.v, H = held(), spell = v || x.spell || R[S.idx];
  const validating = S.play === 'practice' || S.play === 'rhythm', need = validating ? req(R[S.idx]) : null;
  const all = [...x.ref.flatMap(c => [...c.lh, ...c.rh]), ...(v ? [...v.lh, ...v.rh] : []), ...H, ...(x.mel != null ? [x.mel] : [])];
  let lo = Math.max(21, Math.min(...all) - 3), hi = Math.min(108, Math.max(...all) + 3);
  while (isB(lo)) lo--; while (isB(hi)) hi++;
  const wh = []; for (let m = lo; m <= hi; m++) if (!isB(m)) wh.push(m);
  const box = $('pscroll'), bw0 = box.clientWidth || 600, cw = Math.max(620, bw0), ch = Math.max(90, box.clientHeight || 160), Hh = 150, ww = Hh * cw / ch / wh.length, bw = ww * 0.6, bh = Hh * 0.62;
  lastW = bw0 + 'x' + ch;
  pv.setAttribute('viewBox', `0 0 ${wh.length * ww} ${Hh}`);
  const st = x.show && !!v, lh = new Map(st ? v.lh.map((m, i) => [m, v.lhf[i]]) : []), rh = new Map(st ? v.rh.map((m, i) => [m, v.rhf[i]]) : []);
  const r = Math.min(9, ww * 0.36), fz = r * 1.25;
  const good = m => !validating || (S.strict ? need.has(m) : need.has(mod12(m)));
  const info = m => {
    if (H.has(m)) return { c: good(m) ? OKC : BADC, f: lh.get(m) || rh.get(m) };
    if (x.mel === m) return { c: MELC };
    if (lh.has(m)) return { c: LHC, f: lh.get(m) };
    if (rh.has(m)) return { c: RHC, f: rh.get(m) };
    return null;
  };
  const fing = (cx, y, f) => `<circle cx="${cx}" cy="${y}" r="${r}" fill="#07090d" pointer-events="none"/><text x="${cx}" y="${y + fz * 0.36}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${fz}" font-weight="700" fill="#fff" pointer-events="none">${f}</text>`;
  const nm = (cx, y, m, sz) => S.names ? `<text x="${cx}" y="${y}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${sz}" font-weight="700" fill="#07110d" pointer-events="none">${esc(noOct(labm(m, spell)))}</text>` : '';
  let s = '';
  wh.forEach((m, i) => {
    const xx = i * ww, o = info(m), cx = xx + ww / 2;
    s += `<rect data-m="${m}" x="${xx + 0.6}" y="0" width="${ww - 1.2}" height="${Hh}" rx="3" fill="${o ? o.c : '#f1f4f8'}"/>`;
    if (o) s += nm(cx, Hh - r * 2 - 10, m, Math.min(11, ww * 0.42)) + (o.f ? fing(cx, Hh - r - 5, o.f) : '');
    else if (m % 12 === 0) s += `<text x="${cx}" y="${Hh - 7}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.min(10, ww * 0.38)}" fill="#8d97a7" pointer-events="none">${cfg.sol ? 'Do' + (m / 12 - 2) : 'C' + (m / 12 - 1)}</text>`;
  });
  for (let m = lo; m <= hi; m++) {
    if (!isB(m)) continue;
    const i = wh.indexOf(m - 1); if (i < 0) continue;
    const xx = (i + 1) * ww - bw / 2, o = info(m), cx = xx + bw / 2;
    s += `<rect data-m="${m}" x="${xx}" y="0" width="${bw}" height="${bh}" rx="2" fill="${o ? o.c : '#151820'}"/>`;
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
  for (const p of arr) if (p && MODES[p.mode] && validSteps(p.st)) { CUSTOM.push(normCustom({ id: 'c' + Date.now() + '_' + n, mode: p.mode, nm: p.nm, st: p.st })); n++; }
  saveCustom();
  return n ? `${n} progression${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}.` : 'Aucune progression valide dans ce fichier.';
}
function fillSelects() {
  $('mode').innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}"${k === S.mode ? ' selected' : ''}>${m.nm}</option>`).join('');
  $('ton').innerHTML = [...Array(12).keys()].map(pc => `<option value="${pc}"${pc === S.tonic ? ' selected' : ''}>${esc(tname(pc))} ${modeLow()}</option>`).join('');
  const ps = allP().filter(p => p.mode === S.mode);
  $('prog').innerHTML = (S.prog === '__draft' ? '<option value="__draft" selected>Brouillon en cours</option>' : '') + GROUPS.map(l => {
    const g = ps.filter(p => p.lv === l);
    return g.length ? `<optgroup label="${l}">` + g.map(p => `<option value="${esc(p.id)}"${p.id === S.prog ? ' selected' : ''}>${esc(p.nm)}</option>`).join('') + '</optgroup>' : '';
  }).join('');
  $('preset').innerHTML = '<option value="">Choisir…</option>' + PRESETS.map(p => `<option value="${p.id}">${esc(p.nm)}</option>`).join('');
}

// ---------- rendu : statistiques ----------
function cell(label, s, cur, sub) {
  const r = s && s.n ? s.ok / s.n : null;
  const bg = r === null ? '#161b24' : `hsl(${Math.round(r * 130)} 50% 20%)`;
  const avg = s && s.ok && s.ms ? ` · ${(s.ms / s.ok / 1000).toFixed(1)} s` : '';
  return `<div class="cell${cur ? ' cur' : ''}" style="background:${bg}"><b>${esc(label)}</b><span>${r === null ? '—' : Math.round(r * 100) + ' %'}</span><span class="hint">${s && s.n ? s.n + (sub || '') + avg : 'pas encore'}</span></div>`;
}
function drawStats() {
  const p = getProg();
  if (S.prog === '__draft') { $('statsBody').innerHTML = '<p class="hint">Enregistre la progression pour suivre tes résultats.</p>'; return; }
  const T = [...Array(12).keys()];
  const eKeys = Object.keys(STATS).filter(k => k.startsWith(`e|${S.mode}|`));
  const roms = [...new Set([...[1, 2, 3, 4, 5, 6, 7].map(d => defChord(d).rom), ...eKeys.map(k => k.split('|')[2])])];
  $('statsBody').innerHTML =
    `<div class="srow"><h3>Jouer : « ${esc(p.nm)} », par tonalité</h3><div class="cells">${T.map(t => cell(tname(t), STATS[kP(t)], t === S.tonic, ' essais')).join('')}</div></div>` +
    `<div class="srow"><h3>En rythme : accords à temps, par tonalité</h3><div class="cells">${T.map(t => cell(tname(t), STATS[kR(t)], t === S.tonic, ' accords')).join('')}</div></div>` +
    `<div class="srow"><h3>Oreille : degrés reconnus (${MODES[S.mode].nm.toLowerCase()})</h3><div class="cells">${roms.map(r => cell(r, STATS[`e|${S.mode}|${r}`], false, ' questions')).join('')}</div></div>` +
    `<div class="acts"><p class="hint" style="flex:1 1 260px">Avec « Priorité aux tonalités faibles », le hasard te ramène plus souvent vers les cases rouges, lentes ou jamais jouées. Les résultats restent dans ce navigateur.</p><button class="btn" id="sReset">${S.sdel ? 'Confirmer : tout effacer' : 'Réinitialiser'}</button></div>`;
}
const PLAYNM = { listen: 'Écouter', practice: 'Jouer', rhythm: 'En rythme', ear: 'Oreille', harmo: 'Harmoniser' };
function drawSum() { $('sum').innerHTML = `<b>${esc(tname(S.tonic))} ${modeLow()}</b> · ${esc(getProg().nm)} · ${PLAYNM[S.play]} · ${S.bpm} BPM`; }
function render(center = true) { drawWheel(); drawNow(); drawPiano(center); drawStatus(); drawSum(); }
function renderAll() { fillSelects(); drawAbout(); render(true); drawStats(); $('buildHint').hidden = !S.build; updateButtons(); }

// ---------- son ----------
function playRHnotes(notes, t, dur, dest) { notes.forEach((m, i) => { const o = S.arp ? 0.09 * (i + 1) : 0; AU.tone(m, t + o, Math.max(0.3, dur - o), 0.11, dest, S.sound); }); }
function playItem(it, t, dur = 1.8) {
  if (!it || !AU.ensure()) return;
  t = t ?? AU.now() + 0.03;
  playRHnotes(it.rh, t, dur); it.lh.forEach(m => AU.tone(m, t, dur, 0.2, null, S.sound));
}
const playNote = (m, vel = 0.16) => { if (AU.ensure()) AU.tone(m, AU.now() + 0.01, 0.9, vel, null, S.sound); };

// ---------- transport (pas de la croche, horloge audio) ----------
function at(t, fn) { const id = setTimeout(() => { TO.delete(id); fn(); }, Math.max(0, (t - AU.now()) * 1000)); TO.add(id); }
const tList = () => S.play === 'harmo' ? (S.horig ? R : HV) : R;
const playing = () => TR.on && !TR.done;
const stepDur = (k, spb) => S.swing ? (k % 2 ? spb / 3 : spb * 2 / 3) : spb / 2;
function tStart(countIn) {
  if (!AU.ensure() || !R.length) return;
  tStop(true);
  if (S.play === 'harmo') S.idx = 0;
  if (!S.loop && S.idx >= R.length - 1) S.idx = 0;
  S.pv = null; TR.bus = AU.bus();
  Object.assign(TR, { on: true, done: false, next: AU.now() + 0.08, step: 0, ci: S.idx, count: countIn && S.countin ? 4 : 0, L: tList() });
  TR.total = TR.count;
  if (S.play === 'rhythm') Object.assign(S.rg, { cur: null, done: true, started: false, tour: zero() });
  TR.iv = setInterval(pump, 25); pump(); updateButtons();
}
function tStop(silent) {
  if (TR.iv) clearInterval(TR.iv); TR.iv = null;
  TO.forEach(clearTimeout); TO.clear();
  if (TR.on && TR.bus) TR.bus.gain.setTargetAtTime(0, AU.now(), 0.06);
  TR.on = false;
  if (S.play === 'rhythm' && S.rg.cur !== null && !S.rg.done) S.rg.done = true;
  if (!silent) { if (S.msg.startsWith('Décompte')) S.msg = ''; drawStatus(); updateButtons(); }
}
function pump() {
  const spb = 60 / S.bpm;
  while (TR.on && !TR.done && TR.next < AU.now() + 0.12) { const d = TR.count > 0 ? spb : stepDur(TR.step, spb); tick(TR.next, spb); TR.next += d; }
}
function tick(t, spb) {
  if (TR.count > 0) { const n = TR.count; AU.click(t, n === TR.total, TR.bus); at(t, () => { S.msg = 'Décompte : ' + n; drawStatus(); }); TR.count--; return; }
  const L = TR.L, i = TR.ci, it = L[i], steps = chordBeats(it) * 2, k = TR.step;
  const sdur = j => { let s = 0; for (let x = k; x < Math.min(steps, k + j); x++) s += stepDur(x, spb); return s; };
  if (k === 0) at(t, () => onChordStart(i, t));
  if (S.play !== 'rhythm' || S.acc) {
    for (const [s, notes, len] of rhHits(it, steps, VO())) if (s === k) playRHnotes(notes, t, sdur(len) * 0.97, TR.bus);
    for (const [s, notes, len] of lhHits(it, steps, VO())) if (s === k) notes.forEach(m => AU.tone(m, t, sdur(len) * 0.95, 0.2, TR.bus, S.sound));
  }
  if (S.play === 'harmo' && k === 0 && MEL[i] != null) AU.tone(MEL[i], t, sdur(steps) * 0.95, 0.17, TR.bus, S.sound);
  if (S.metro && k % 2 === 0) AU.click(t, k === 0, TR.bus);
  TR.step++;
  if (TR.step >= steps) {
    TR.step = 0;
    const tEnd = t + stepDur(k, spb);
    if (i >= L.length - 1) {
      if (!S.loop || S.play === 'harmo') { TR.done = true; at(tEnd, () => { if (S.play === 'rhythm') rhythmClose(); tStop(); }); }
      else {
        TR.ci = 0;
        if (S.rndKey && S.play !== 'harmo') { S.tonic = pickTonic(); rebuild(false); TR.L = tList(); at(tEnd, () => { fillSelects(); drawStats(); }); }
      }
    } else TR.ci = i + 1;
  }
}
function onChordStart(i, t) {
  S.idx = i; S.pv = null;
  if (S.play === 'listen' || S.play === 'harmo') S.msg = '';
  if (S.play === 'rhythm') rhythmStart(i, t);
  render(true);
}

// ---------- validation : Jouer ----------
function check() {
  if (S.play !== 'practice' || S.lock || !R.length) return;
  const it = R[S.idx], H = held();
  if (S.wait) { if (!H.size) S.wait = false; return; }
  if (!H.size) { S.tried = false; S.msg = ''; S.fbk = ''; drawStatus(); return; }
  const need = req(it), got = S.strict ? H : new Set([...H].map(mod12));
  const miss = [...need].filter(x => !got.has(x)), extra = [...got].filter(x => !need.has(x));
  const nameOf = x => S.strict ? labm(x, it) : pcn(it, x);
  if (!miss.length && !extra.length) {
    S.ok++; S.streak++; S.lock = true; S.reveal = true; S.msg = 'Juste.'; S.fbk = 'ok';
    stat(kP(), true, performance.now() - S.tShown); render(false);
    setTimeout(() => {
      S.lock = false; S.reveal = false; S.msg = ''; S.fbk = ''; LATCH.clear(); S.tried = false; S.wait = held().size > 0;
      if (S.idx >= R.length - 1) {
        if (S.rndKey) { S.tonic = pickTonic(); rebuild(true); fillSelects(); S.msg = `Tour terminé. Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`; }
        else if (S.loop) { S.idx = 0; S.msg = 'Tour terminé, on recommence.'; }
        else S.msg = 'Progression terminée. Bravo.';
      } else S.idx++;
      S.tShown = performance.now(); render(true); drawStats();
    }, 750);
    return;
  }
  if (extra.length) {
    if (!S.tried) { S.err++; S.streak = 0; S.tried = true; stat(kP(), false); drawStats(); }
    S.fbk = 'bad';
    S.msg = showT() ? 'En trop : ' + extra.map(nameOf).join(', ') + (miss.length ? ' · il manque : ' + miss.map(nameOf).join(', ') : '') : (S.strict ? 'Pas les bonnes touches.' : "Une note n'appartient pas à l'accord.");
  } else { S.fbk = ''; S.msg = showT() ? 'Il manque : ' + miss.map(nameOf).join(', ') : 'Encore ' + miss.length + ' note' + (miss.length > 1 ? 's' : '') + '.'; }
  drawStatus();
}

// ---------- validation : En rythme ----------
function rhythmStart(i, t) {
  const g = S.rg;
  if (g.cur !== null && !g.done) grade('miss');
  if (i === 0 && g.started) { const r = g.tour; g.last = `Dernier tour : ${r.on} à temps, ${r.late} en retard, ${r.early} en avance, ${r.miss} manqué${r.miss > 1 ? 's' : ''}`; g.tour = zero(); drawStats(); }
  if (!g.started) S.msg = '';
  g.started = true; g.cur = i; g.done = false; g.t0 = t + AU.latency() + S.lat / 1000; g.dur = chordBeats(R[i]) * 60 / S.bpm;
  checkRhythm();
}
function rhythmClose() { const g = S.rg; if (g.cur !== null && !g.done) grade('miss'); const r = g.tour; g.last = `Dernier tour : ${r.on} à temps, ${r.late} en retard, ${r.early} en avance, ${r.miss} manqués`; drawStats(); }
function grade(k, off) {
  const g = S.rg; g.done = true; g.tour[k]++; g.tot[k]++;
  stat(kR(), k === 'on');
  S.fbk = k === 'on' ? 'ok' : 'bad';
  S.msg = { on: 'À temps', late: 'En retard', early: 'En avance', miss: 'Manqué' }[k] + (off !== undefined ? ` (${off > 0 ? '+' : ''}${Math.round(off)} ms)` : '') + '.';
  drawStatus();
}
function checkRhythm() {
  const g = S.rg;
  if (S.play !== 'rhythm' || !TR.on || g.cur === null || g.done) return;
  const it = R[g.cur], H = held();
  if (!H.size || !matches(it, H)) return;
  const last = Math.max(...[...H].map(m => ONSET.get(m) ?? 0)), off = (last - g.t0) * 1000, tol = Math.max(60, Math.min(120, 60000 / S.bpm * 0.12));
  if (off < -g.dur * 500) { grade('on'); S.msg = 'Tenu depuis l\'accord précédent : compté à temps.'; drawStatus(); return; }
  grade(Math.abs(off) <= tol ? 'on' : off < 0 ? 'early' : 'late', off);
}
function onInput() { drawPiano(false); if (S.play === 'practice') check(); else if (S.play === 'rhythm') checkRhythm(); }

// ---------- MIDI ----------
function midiMsg(e) {
  const [st, n, vel] = e.data, c = st & 0xf0;
  if (c === 0xb0 && n === 64) { S.pedal = vel >= 64; midiStatus(); return; }
  if (c === 0x90 && vel > 0) {
    MID.add(n); ONSET.set(n, AU.now() - Math.max(0, (performance.now() - e.timeStamp) / 1000));
    if (S.echo) { AU.ensure(); AU.tone(n, AU.now() + 0.005, 1.2, 0.04 + vel / 127 * 0.22, null, S.sound); }
  } else if (c === 0x80 || (c === 0x90 && vel === 0)) MID.delete(n);
  else return;
  onInput();
}
function midiStatus() {
  if (!MIDIA) return;
  let n = 0; MIDIA.inputs.forEach(() => n++);
  $('midiSt').textContent = (n ? `${n} entrée${n > 1 ? 's' : ''} MIDI connectée${n > 1 ? 's' : ''}.` : 'Accès accordé, mais aucun clavier détecté : branche-le, il sera pris en compte.') + (S.pedal ? ' Pédale enfoncée (ignorée pour la validation).' : '');
}
function bindMidi() { MIDIA.inputs.forEach(inp => { inp.onmidimessage = midiMsg; }); midiStatus(); }
async function initMidi() {
  if (!navigator.requestMIDIAccess) { $('midiSt').textContent = "Ce navigateur ne gère pas le MIDI (Safari et iPhone notamment). Utilise Chrome ou Edge sur ordinateur, ou le clavier d'ordinateur."; return; }
  try { MIDIA = await navigator.requestMIDIAccess(); bindMidi(); MIDIA.onstatechange = bindMidi; }
  catch (e) { $('midiSt').textContent = "Accès MIDI refusé ici (l'aperçu bloque probablement le MIDI). Ouvre la version GitHub Pages, ou utilise le clavier d'ordinateur."; }
}

// ---------- modes ----------
function setPlayMode(m) {
  if (!PLAY.includes(m)) m = 'listen';
  tStop(true);
  Object.assign(S, { play: m, msg: '', fbk: '', tried: false, pv: null, reveal: false, lock: false, ok: 0, err: 0, streak: 0, horig: false });
  LATCH.clear(); S.wait = held().size > 0;
  if (m === 'ear') { buildEar(); pickEar(); }
  if (m === 'harmo') newMelody();
  if (m === 'rhythm') { S.rg.tot = zero(); S.rg.last = ''; }
  S.tShown = performance.now();
  updateButtons(); render(true);
}
function updateButtons() {
  const m = S.play, pl = playing();
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $('play').textContent = { listen: pl ? 'Pause' : 'Lecture', practice: "Écouter l'accord", rhythm: pl ? 'Arrêter' : 'Démarrer', ear: 'Réécouter', harmo: pl && !S.horig ? 'Arrêter' : 'Écouter ton harmonisation' }[m];
  $('play').disabled = m === 'harmo' && !pl && S.hans.some(x => !x);
  $('again').textContent = m === 'ear' ? 'Question suivante' : m === 'harmo' ? 'Rejouer la note' : 'Réécouter';
  $('again').hidden = m === 'rhythm';
  $('clear').hidden = !(m === 'practice' || m === 'harmo');
  $('clear').textContent = m === 'harmo' ? 'Nouvelle mélodie' : 'Effacer mes notes';
  $('alt').hidden = m !== 'harmo'; $('alt').textContent = pl && S.horig ? 'Arrêter' : "Écouter l'original";
  $('prev').hidden = $('next').hidden = m === 'ear';
  document.querySelectorAll('[data-for]').forEach(e => { e.hidden = !e.dataset.for.split(' ').includes(m); });
}
function goto(i) {
  S.pv = null; const n = R.length;
  if (i >= n) i = S.loop ? 0 : n - 1;
  if (i < 0) i = S.loop ? n - 1 : 0;
  S.idx = i;
  if (S.play === 'practice') { LATCH.clear(); S.wait = held().size > 0; S.tried = false; S.msg = ''; S.fbk = ''; S.tShown = performance.now(); }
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
function applyPreset(id) {
  const p = PRESETS.find(x => x.id === id); if (!p) return;
  if (S.build) { S.build = false; DRAFT = null; }
  const { play, ...rest } = p.s;
  Object.assign(S, rest);
  if (rest.mode && !rest.prog) S.prog = firstOf(S.mode).id;
  if (!allP().some(x => x.id === S.prog && x.mode === S.mode)) S.prog = firstOf(S.mode).id;
  cfg.sol = S.sol; syncControls(); rebuild(true);
  setPlayMode(play || S.play); renderAll();
  if (S.play === 'ear') earPlay();
}

// ---------- présentation ----------
const INTRO = [
  ['Le cadran', "Les sept degrés de la tonalité sont placés comme sur une horloge. L'aiguille suit la progression, les couleurs donnent la fonction (repos, départ, tension), et les accords hors gamme sont sur l'anneau intérieur."],
  ['Le clavier', "Bleu : main gauche, vert : main droite, chiffres : doigts. La ligne « Depuis l'accord d'avant » montre les notes qui restent et celles qui bougent : c'est le cœur de l'enchaînement."],
  ['Cinq façons de travailler', "Écouter pour découvrir, Jouer pour valider au clavier (MIDI, ordinateur ou clic), En rythme sur le métronome, Oreille pour reconnaître les degrés, Harmoniser pour mettre des accords sous une mélodie. Tout se règle dans le menu « Réglages » en haut à droite, qui se replie quand tu as fini."]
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
const CT = { bpm: 'n', beats: 'n', lat: 'n', metro: 'c', countin: 'c', arp: 'c', loop: 'c', eighths: 'c', swing: 'c', names: 'c', rndKey: 'c', weak: 'c', acc: 'c', earCad: 'c', echo: 'c',
  rhr: 's', sound: 's', voicing: 's', inv: 's', lh: 's', help: 's', earPool: 's', sol: 'b', strict: 'b' };
const readCtl = k => { const e = $(k), t = CT[k]; return t === 'c' ? e.checked : t === 'n' ? +e.value : t === 'b' ? e.value === '1' : e.value; };
function writeCtl(k) {
  const e = $(k), t = CT[k], v = S[k];
  if (t === 'c') e.checked = !!v; else if (t === 'b') e.value = v ? '1' : '0'; else e.value = String(v);
  if (k === 'bpm') $('bpmv').textContent = v;
  if (k === 'lat') $('latv').textContent = v;
}
const syncControls = () => Object.keys(CT).forEach(writeCtl);
function onCtl(k) {
  if (k === 'bpm') { $('bpmv').textContent = S.bpm; drawSum(); }
  if (k === 'lat') $('latv').textContent = S.lat;
  if (['voicing', 'inv', 'lh'].includes(k)) { rebuild(false); render(true); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); }
  if (k === 'sol') { cfg.sol = S.sol; renderAll(); }
  if (k === 'help' || k === 'loop') render(true);
  if (k === 'names') drawPiano(false);
  if (k === 'strict') onInput();
  if (k === 'earPool' && S.play === 'ear') { buildEar(); earNext(); }
}
for (const k of Object.keys(CT)) $(k).addEventListener(CT[k] === 'n' && k !== 'beats' ? 'input' : 'change', () => { S[k] = readCtl(k); onCtl(k); });

$('mode').addEventListener('change', e => { S.mode = e.target.value; if (S.build) { S.build = false; DRAFT = null; } S.prog = firstOf(S.mode).id; S.del = null; tStop(); rebuild(true); renderAll(); if (S.play === 'ear') earPlay(); });
$('ton').addEventListener('change', e => { S.tonic = +e.target.value; rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'ear') earPlay(); });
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
  if (e.target.id !== 'sReset') return;
  if (!S.sdel) { S.sdel = true; drawStats(); return; }
  STATS = {}; store.set('cadran.stats', STATS); S.sdel = false; drawStats();
});
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) goto(+b.dataset.i); });
$('nodes').addEventListener('click', e => { const g = e.target.closest('[data-d]'); if (g) pickNode(+g.dataset.d, g.dataset.in === '1'); });
$('nodes').addEventListener('keydown', e => { const g = e.target.closest('[data-d]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); pickNode(+g.dataset.d, g.dataset.in === '1'); } });
$('piano').addEventListener('pointerdown', e => {
  const r = e.target.closest('[data-m]'); if (!r) return;
  const m = +r.dataset.m; playNote(m);
  if ((S.play === 'practice' || S.play === 'rhythm') && !S.lock) { if (LATCH.has(m)) LATCH.delete(m); else { LATCH.add(m); ONSET.set(m, AU.now()); } S.wait = false; onInput(); }
});
$('play').addEventListener('click', () => {
  const m = S.play;
  if (m === 'practice') { playItem(R[S.idx]); return; }
  if (m === 'ear') { earPlay(); return; }
  if (m === 'harmo') { if (playing() && !S.horig) tStop(); else { S.horig = false; tStart(false); } return; }
  if (playing()) tStop(); else tStart(true);
});
$('alt').addEventListener('click', () => { if (playing() && S.horig) tStop(); else { S.horig = true; tStart(false); } });
$('prev').addEventListener('click', () => goto(S.idx - 1));
$('next').addEventListener('click', () => goto(S.idx + 1));
$('again').addEventListener('click', () => { if (S.play === 'ear') earNext(); else if (S.play === 'harmo') playMel(); else playItem(view()); });
$('clear').addEventListener('click', () => {
  if (S.play === 'harmo') { tStop(); newMelody(); S.msg = ''; S.fbk = ''; render(true); updateButtons(); playMel(); return; }
  LATCH.clear(); S.wait = false; S.tried = false; S.msg = ''; S.fbk = ''; onInput(); drawStatus();
});
$('midiBtn').addEventListener('click', initMidi);
$('introBtn').addEventListener('click', () => showIntro(0));
$('inext').addEventListener('click', () => { if (introI < INTRO.length - 1) showIntro(introI + 1); else closeIntro(); });
$('iskip').addEventListener('click', closeIntro);
$('intro').addEventListener('keydown', e => { if (e.key === 'Escape') closeIntro(); });

const typing = t => t && t.closest && t.closest('select,input,textarea');
document.addEventListener('keydown', e => {
  if (!$('intro').hidden || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code in KB) { if (e.repeat) return; e.preventDefault(); const m = 60 + KB[e.code]; KBH.add(m); ONSET.set(m, AU.now()); playNote(m); onInput(); return; }
  if (e.target.closest && e.target.closest('button,.node')) return;
  if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  else if (e.key === 'ArrowRight' && S.play !== 'ear') goto(S.idx + 1);
  else if (e.key === 'ArrowLeft' && S.play !== 'ear') goto(S.idx - 1);
});
document.addEventListener('keyup', e => { if (e.code in KB) { KBH.delete(60 + KB[e.code]); onInput(); } });
window.addEventListener('blur', () => { if (KBH.size) { KBH.clear(); onInput(); } });
const pianoRO = new ResizeObserver(() => { const b = $('pscroll'); if (b.clientWidth + 'x' + Math.max(90, b.clientHeight) !== lastW) drawPiano(true); });
pianoRO.observe($('pscroll'));

// ---------- panneau déroulant ----------
function openDrawer(tab) {
  const d = $('drawer'); d.hidden = false; $('menuBtn').setAttribute('aria-expanded', 'true');
  if (tab) selectTab(tab);
}
function closeDrawer() { $('drawer').hidden = true; $('menuBtn').setAttribute('aria-expanded', 'false'); }
function selectTab(t) {
  document.querySelectorAll('.dtabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.dpane').forEach(p => { p.hidden = p.dataset.pane !== t; });
  if (t === 'stats') drawStats();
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
function start(d) {
  const src = d && typeof d === 'object' ? d : {};
  for (const k of Object.keys(S0)) if (k in src && typeof src[k] === typeof S0[k]) S[k] = src[k];
  if (!MODES[S.mode]) S.mode = 'major';
  if (!(S.tonic >= 0 && S.tonic < 12)) S.tonic = 0;
  if (src.build && src.draft && validSteps(src.draft.st)) {
    DRAFT = { id: src.draft.id || null, nm: String(src.draft.nm || ''), st: normSteps(src.draft.st), mode: S.mode, lv: 'Mes progressions', why: '', tip: '', custom: 1 };
    S.build = true; S.prog = '__draft'; S.prevProg = src.prevProg || null;
  } else if (!allP().some(p => p.id === S.prog)) S.prog = firstOf(S.mode).id;
  if (!S.build) S.mode = getProg().mode;
  cfg.sol = S.sol; syncControls(); drawRing();
  const pm = S.play; S.play = 'listen'; rebuild(false);
  S.idx = Math.min(Math.max(0, S.idx | 0), R.length - 1);
  setPlayMode(pm); renderAll();
  if (!store.get('cadran.intro', 0)) showIntro(0);
}
window.claude?.hot?.snapshot?.(() => { const o = {}; for (const k of Object.keys(S0)) o[k] = S[k]; o.build = S.build; o.draft = DRAFT && { id: DRAFT.id, nm: DRAFT.nm, st: DRAFT.st }; o.prevProg = S.prevProg; return o; });
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
