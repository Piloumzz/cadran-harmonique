// État partagé : réglages, mode en cours, stockage léger, raccourcis de théorie, progressions perso.
import { MODES, tonicOf, tonicName, lab, pcName, cname, mk } from '../theory.js';
import { P, LV } from '../data.js';
import * as SV from '../save.js';

// Variables partagées et modifiées par plusieurs modules : un seul objet, pour que la modification soit visible partout.
// R : accords du tour. EAR, HV, MEL : oreille, harmonisation, mélodie. DR : révision en cours. SO : premiers temps visés (improvisation). CAL : calibrage. EV : attaques attendues (rythme).
export const G = { MIC: false, DR: null, SO: [], CAL: null, R: [], EAR: [], HV: [], MEL: [], hang: 0, lastW: 0, DRAFT: null, CUSTOM: [], STATS: {}, DAYS: {}, MIDIA: null, ADV: null, EV: [], KOCT: 0 };

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LHC = '#7aa8ff', RHC = '#5fe3c2', OKC = '#ffd35c', BADC = '#ff5d6c', OLDC = '#9aa5b5', MELC = '#ff8fd0';
export const KB = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
export const PLAY = ['listen', 'practice', 'rhythm', 'tech', 'ear', 'harmo', 'solo'];
export const GROUPS = [...LV, 'Mes progressions'];

export const S0 = { mode: 'major', tonic: 0, prog: 'walk', idx: 0, bpm: 70, beats: 4, arp: false, loop: true, names: true, metro: true, countin: true,
  voicing: 'close', inv: 'auto', span: '12', lh: 'oct', sol: false, play: 'listen', help: 'auto', valid: 'notes', hands: 'both', ahead: true, staff: false, ramp: true, scope: 'full', exo: 'scale', oct: '1', earLen: '1', earMove: true, earInv: true, rndKey: false, weak: true,
  sound: 'grand', vol: 80, room: 'salon', sus: true, eighths: false, swing: false, rhr: 'hold', echo: false, lat: 0, acc: false, earPool: 'adapt', earCad: true, earAns: 'wheel', tight: 'norm', mpat: 'all', gap: false, sec: 'all', sessMin: '15' };
export const S = { ...S0, pv: null, build: false, prevProg: null, reveal: false, lock: false, tried: false, missed: false, fresh: false, nt: null, sub: '', prevPlayed: [], ladder: { good: 0, bad: 0 }, sess: null, ok: 0, err: 0, streak: 0,
  del: null, sdel: false, msg: '', fbk: '', tShown: 0, pedal: false, horig: false, xio: null, melKey: '', hans: [],
  rg: { last: '', tour: null, tot: null }, ear: { Q: [], pos: 0, ans: false, res: [], last: 0, cnt: 0 }, tk: null,
  secProg: '', from: null, wrong: 0, tourP: { n: 0, err: 0 }, cv: { sk: 'p', per: '30' } };
// Grille d'accords en cours de saisie.
export const GR = { txt: '', nm: '', beats: 4, res: null, tonic: 0, mode: 'major' };
export const MID = new Set(), KBH = new Set(), LATCH = new Set(), TO = new Set(), HITS = new Map(), CARRY = new Set(), KDOWN = new Map();
export const TR = { on: false, iv: null, next: 0, step: 0, ci: 0, count: 0, total: 0, done: false, bus: null, L: [], bpm: 70, ton: 0 };
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
export const zero = () => ({ on: 0, late: 0, early: 0, miss: 0, x: 0, offs: [], buf: [], hit: false });
S.rg.tour = zero(); S.rg.tot = zero();

// ---------- raccourcis théorie ----------
export const ton = () => tonicOf(S.tonic, S.mode);
export const nmc = it => cname(it, S.mode);
export const labm = (m, it) => lab(m, it, S.mode);
export const pcn = (it, pc) => pcName(it, pc, S.mode);
export const tname = pc => tonicName(pc, S.mode);
export const modeLow = () => MODES[S.mode].nm.toLowerCase();
export const defChord = d => mk(S.mode, ton(), [d, MODES[S.mode].def[d - 1]]);
export const VO = () => ({ voicing: S.voicing === 'mel' && ['harmo', 'solo', 'ear'].includes(S.play) ? 'close' : S.voicing, lh: S.lh, inv: 'auto', span: S.span, eighths: S.eighths, rhr: S.rhr });
export const chordBeats = it => Math.max(1, Math.round(S.beats * (it.len || 1)));
export const noOct = s => s.replace(/-?\d+$/, '');

// ---------- progressions perso ----------
export const normCustom = p => ({ ...SV.packCustom(p), lv: 'Mes progressions', why: 'Progression créée par toi.', tip: 'Teste-la avec plusieurs voicings, puis en mode Jouer.', custom: 1 });
export const allP = () => [...P, ...G.CUSTOM];
export const firstOf = m => P.find(p => p.mode === m) || P[0];
export const getProg = () => G.DR && S.prog === '__drill' ? G.DR.prog : (S.prog === '__draft' && G.DRAFT) ? G.DRAFT : allP().find(p => p.id === S.prog) || firstOf(S.mode);
