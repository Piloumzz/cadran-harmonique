// Résultats : cases de statistiques, cran d'aide, tirage des tonalités.
import { S, G } from './state.js';
import { protect } from './backup.js';
import * as CO from '../coach.js';
import * as SV from '../save.js';
import * as ST from '../store.js';
import * as SRS from '../srs.js';

export const saveCustom = p => save({ op: 'put', rec: SV.packCustom(p) });

// ---------- statistiques ----------
// Chaque changement s'applique tout de suite ici, puis au stockage, qui l'ajoute à ce qui s'y trouve déjà.
export function save(op) {
  const s = SV.applyOp({ stats: G.STATS, days: G.DAYS, custom: [] }, op); G.STATS = s.stats; G.DAYS = s.days;
  return ST.write(op);
}
// x : précisions (voir addStat et addDay). count = false : ne compte pas dans le total du jour.
export function stat(key, ok, ms, x, count = true) {
  const d = new Date(); save({ op: 'stat', key, ok: !!ok, ms, now: d.getTime(), day: count ? CO.dayKey(d) : undefined, x });
  if (S.sess && count) { S.sess.n++; if (ok) S.sess.ok++; }
  protect();
}
// Mains séparées : résultats comptés à part (p = deux mains, pd = droite, pg = gauche).
const HK = { both: '', rh: 'd', lh: 'g' };
// Aide réellement affichée. « S'efface toute seule » : un cran par progression, tonalité, mains et voicing.
export const kA = (t = S.tonic) => `a${HK[S.hands]}|${S.mode}|${S.play === 'tech' ? exoId() : S.prog}|${t}|${S.voicing}`;
export const levelAt = t => Math.min(S.play === 'tech' ? 1 : 3, G.STATS[kA(t)]?.lv || 0);
export const helpAt = t => S.help !== 'auto' ? S.help : G.DR ? G.DR.help : SRS.HELP[levelAt(t)];
export const helpNow = () => helpAt(S.tonic);
export const HELPNM = { all: 'tout est affiché', name: 'nom seul', roman: 'chiffre romain seul', none: 'de mémoire', staff: 'portée seule' };
const exoId = () => S.exo + (S.oct === '2' ? '2' : '');
// Une réussite notes affichées n'est pas une réussite de mémoire : l'aide, le voicing et l'exigence font partie de la case.
export const kP = (t = S.tonic, help = helpAt(t)) => `p${HK[S.hands]}|${S.mode}|${S.prog}|${t}|${help}.${S.voicing}.${G.MIC ? 'mic' : S.valid}`;
// Résultats d'avant ce détail : relus comme « tout affiché », faute de savoir.
export const recP = (t, help = helpAt(t)) => G.STATS[kP(t, help)] || (help === 'all' ? G.STATS[`p${HK[S.hands]}|${S.mode}|${S.prog}|${t}`] : undefined);
export const kR = (t = S.tonic) => `r${HK[S.hands]}|${S.mode}|${S.prog}|${t}`;
export const kL = (t = S.tonic) => `l|${S.mode}|${S.prog}|${t}`;
export const kT = (t = S.tonic) => `t${HK[S.hands]}|${S.mode}|${exoId()}|${t}`;
export const kS = (t = S.tonic) => `s|${S.mode}|${S.prog}|${t}`;
const kX = (a, b) => `x${HK[S.hands]}|${S.mode}|${SRS.stepKey(a)}>${SRS.stepKey(b)}|${S.tonic}|${S.voicing}`;
// Passage d'un accord au suivant. Le calendrier de révision ne tient compte que des essais où il fallait se souvenir des notes.
export function passage(a, b, ok, ms, count) { const h = helpNow(); stat(kX(a, b), ok, ms, ['all', 'staff'].includes(h) ? {} : { g: SRS.gradeOf(ok, ms) }, count); }
export const randTonic = () => { let p; do p = Math.floor(Math.random() * 12); while (p === S.tonic); return p; };
export function pickTonic() {
  if (!S.weak) return randTonic();
  const rec = t => S.play === 'rhythm' ? G.STATS[kR(t)] : S.play === 'tech' ? G.STATS[kT(t)] : S.play === 'solo' ? G.STATS[kS(t)] : recP(t), now = Date.now();
  return CO.pickWeighted([...Array(12).keys()].map(t => t === S.tonic ? 0 : CO.weight(rec(t), now)));
}
// Avec « Nouvelle tonalité à chaque tour », la suivante est tirée d'avance pour pouvoir la montrer.
export const nextTon = () => S.nt ?? (S.nt = pickTonic());
