// Technique : gammes et arpèges.
import { mod12, mk } from '../theory.js';
import { buildRun } from '../technique.js';
import { S, G, TR, ton, nmc, labm, tname, modeLow, defChord, noOct } from './state.js';
import { save, stat, kA, levelAt, kT, nextTon } from './results.js';
import { voiceAll, voiceOne, rebuild, showT } from './round.js';
import { drawNow, drawStatus } from './panel.js';
import { fillSelects } from './library.js';
import { drawStats } from './statsview.js';
import { render } from './render.js';
import { preview, playItem } from './player.js';
import { updateButtons } from './modes.js';
import * as AU from '../audio.js';
import * as CO from '../coach.js';

// ---------- technique : gammes et arpèges ----------
export function buildTech() {
  const run = buildRun({ exo: S.exo, mode: S.mode, ton: ton(), oct: +S.oct, hands: S.hands });
  S.tk = { ...run, i: 0, err: 0, times: [], vels: [], got: new Set() };
}
export const techName = () => (S.exo === 'arp' ? 'Arpège de ' : S.exo === 'harm' ? 'Gamme mineure harmonique de ' : 'Gamme de ') + tname(S.tonic) + (S.exo === 'scale' ? ' ' + modeLow() : '');
const techPc = st => mod12(st.rh ?? st.lh);
export function techOn(m, t, v) {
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
  const g = CO.regularity(k.times), clean = k.err === 0, bpm = clean && g && g.pct >= 75 ? Math.min(g.bpm, CO.MAX_BPM) : 0, best = G.STATS[kT()]?.bpm || 0;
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
export const nameSp = m => labm(m, { sp: S.tk.sp });
export function techPlay() {
  if (S.tk.bus) { AU.fade(S.tk.bus); S.tk.bus = null; updateButtons(); return; }
  if (!AU.ensure()) return;
  preview(true);
  const b = S.tk.bus = AU.bus(), d = 30 / S.bpm, t0 = AU.now() + 0.05, k = S.tk;
  k.steps.forEach((st, i) => [st.rh, st.lh].forEach(m => { if (m !== null) AU.tone(m, t0 + i * d, d * 1.02, 0.16, b, S.sound); }));
  setTimeout(() => { if (S.tk && S.tk.bus === b) { S.tk.bus = null; updateButtons(); } }, (k.steps.length * d + 0.2) * 1000);
  updateButtons();
}
export function newMelody() {
  const out = []; let prev = 72;
  G.R.forEach(c => {
    const pcs = c.tones.filter((p, j) => c.tl[j] !== 0), cand = [];
    for (let m = 65; m <= 81; m++) if (pcs.includes(mod12(m))) cand.push({ m, s: Math.abs(m - prev) + Math.random() * 3 });
    cand.sort((a, b) => a.s - b.s);
    const m = cand.length ? cand[0].m : prev; out.push(m); prev = m;
  });
  G.MEL = out; S.hans = G.R.map(() => null); S.idx = 0; S.melKey = `${S.mode}|${S.prog}|${S.tonic}|${G.R.length}`;
  hvBuild();
}
export function hvBuild() { G.HV = voiceAll(G.R.map((c, i) => S.hans[i] ? mk(S.mode, ton(), S.hans[i]) : mk(S.mode, ton(), c.step))); }
export function playMel() {
  if (!AU.ensure()) return;
  const i = S.idx, b = preview(), t = AU.now() + 0.03;
  if (S.hans[i]) playItem(G.HV[i], t, 1.4, b);
  if (G.MEL[i] != null) AU.tone(G.MEL[i], t, 1.4, 0.2, b, S.sound);
}
export function harmoAnswer(d, inn) {
  const i = S.idx, mel = G.MEL[i];
  if (mel == null || inn) return;
  const c = defChord(d), pc = mod12(mel), mname = noOct(labm(mel, G.R[i]));
  if (!c.tones.includes(pc)) {
    S.err++; S.streak = 0; S.fbk = 'bad'; S.msg = `${mname} n'est pas dans ${nmc(c)} : essaie un autre degré.`;
    const v = voiceOne(c, null); if (AU.ensure()) { const b = preview(), t = AU.now() + 0.03; playItem(v, t, 1.2, b); AU.tone(mel, t, 1.2, 0.2, b, S.sound); }
    drawStatus(); return;
  }
  S.ok++; S.streak++; S.hans[i] = c.step; hvBuild();
  const alts = [1, 2, 3, 4, 5, 6, 7].map(defChord).filter(x => x.d !== d && x.tones.includes(pc)).map(x => x.rom);
  S.fbk = 'ok'; S.msg = `Valide.${alts.length ? ' Autres choix possibles : ' + alts.join(', ') + '.' : ''} L'original : ${nmc(G.R[i])}.`;
  playMel(); render(true); updateButtons();
  let nx = S.hans.findIndex((x, j) => !x && j > i); if (nx < 0) nx = S.hans.findIndex(x => !x);
  if (nx >= 0) setTimeout(() => { if (S.play === 'harmo' && S.idx === i && !TR.on) { S.idx = nx; S.msg = ''; S.fbk = ''; render(true); playMel(); } }, 1600);
  else { S.msg += ' Harmonisation complète : écoute-la.'; drawStatus(); }
}
