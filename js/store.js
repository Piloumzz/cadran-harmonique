// Sauvegarde, partie navigateur : IndexedDB, secours dans localStorage, synchronisation entre onglets.
import { applyOp, clean, empty, isEmpty, answers, needSnap, staleSnaps, WHOLE } from './save.js';

const NAME = 'cadran', DATA = ['stats', 'days', 'custom', 'meta', 'snaps'], RESCUE = 'cadran.secours';
let DB = null, local = false, pending = [], timer = null, writes = 0, onWarn = () => {}, onSync = () => {}, BC = null;

const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
function openDB(ms = 4000) {
  return new Promise((ok, ko) => {
    let late = false; const r = indexedDB.open(NAME, 1), t = setTimeout(() => { late = true; ko(new Error('délai dépassé')); }, ms);
    r.onupgradeneeded = () => { for (const s of DATA) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onerror = () => { clearTimeout(t); ko(r.error); };
    r.onsuccess = () => {
      clearTimeout(t); const db = r.result; if (late) { db.close(); return; }
      db.onclose = () => { if (DB === db) DB = null; };
      db.onversionchange = () => { db.close(); if (DB === db) DB = null; };
      DB = db; ok(db);
    };
  });
}
// Une transaction : tout passe, ou rien.
async function inTx(mode, fn) {
  const db = DB || await openDB();
  return new Promise((ok, ko) => {
    let out, err = null, tx;
    try { tx = db.transaction(DATA, mode); } catch (e) { if (DB === db) DB = null; ko(e); return; }
    tx.oncomplete = () => ok(out); tx.onabort = () => ko(err || tx.error || new Error('écriture annulée'));
    const S = Object.fromEntries(DATA.map(s => [s, tx.objectStore(s)]));
    fn(S).then(x => { out = x; }, e => { err = e; try { tx.abort(); } catch (_) { ko(e); } });
  });
}
async function readAll(S) {
  const obj = async s => { const [k, v] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]); return Object.fromEntries(k.map((x, i) => [x, v[i]])); };
  const [stats, days, custom] = await Promise.all([obj(S.stats), obj(S.days), req(S.custom.getAll())]);
  return clean({ stats, days, custom });
}
function writeAll(S, s) {
  for (const k of ['stats', 'days', 'custom']) S[k].clear();
  for (const k of ['stats', 'days']) for (const [key, v] of Object.entries(s[k])) S[k].put(v, key);
  for (const p of s.custom) S.custom.put(p, p.id);
}
// Opérations à la suite, chacune sur ce qui est réellement stocké. Renvoie l'état complet après une opération globale.
async function apply(S, ops) {
  let out = null;
  for (const op of ops) {
    if (op.op === 'put') S.custom.put(op.rec, op.rec.id);
    else if (op.op === 'del') S.custom.delete(op.id);
    else if (WHOLE.has(op.op)) {
      const cur = await readAll(S);
      if (op.why && !isEmpty(cur)) { S.snaps.put(cur, [op.now, op.why, answers(cur)]); await prune(S); }
      out = applyOp(cur, op); writeAll(S, out);
    } else {
      const [x, d] = await Promise.all([req(S.stats.get(op.key)), op.day ? req(S.days.get(op.day)) : null]);
      const n = applyOp({ stats: x ? { [op.key]: x } : {}, days: d ? { [op.day]: d } : {}, custom: [] }, op);
      if (n.stats[op.key]) S.stats.put(n.stats[op.key], op.key);
      if (op.day) S.days.put(n.days[op.day], op.day);
    }
  }
  return out;
}
async function prune(S) { for (const k of staleSnaps(await req(S.snaps.getAllKeys()))) S.snaps.delete(k); }

// ---------- localStorage : ancien format, et secours si IndexedDB est inaccessible ----------
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
// Contenu illisible : mis de côté tel quel, jamais écrasé en silence.
function lsJSON(k, bad) {
  const v = lsGet(k); if (!v) return null;
  try { return JSON.parse(v); } catch (e) { try { if (!lsGet(k + '.illisible')) localStorage.setItem(k + '.illisible', v); } catch (_) {} bad.push(k); return null; }
}
const legacy = bad => clean({ stats: lsJSON('cadran.stats', bad), days: lsJSON('cadran.days', bad), custom: lsJSON('cadran.custom', bad) });
// full : contient tout (IndexedDB n'a jamais servi ici) ; sinon, seulement ce qui a été joué pendant la panne.
function rescue(bad = []) { const r = lsJSON(RESCUE, bad); return r && r.id ? { id: r.id, full: !!r.full, ...clean(r) } : null; }
function rescueWrite(ops) {
  const r = rescue() || { id: Date.now() + '-' + Math.random().toString(36).slice(2), full: !lsGet('cadran.migre'), ...(lsGet('cadran.migre') ? empty() : legacy([])) };
  let s = { stats: r.stats, days: r.days, custom: r.custom };
  for (const op of ops) { if (op.why) localStorage.setItem(RESCUE + '.avant', JSON.stringify({ t: op.now, why: op.why, ...s })); s = applyOp(s, op); }
  localStorage.setItem(RESCUE, JSON.stringify({ id: r.id, full: r.full, ...s }));
  return s;
}

// ---------- accès ----------
const full = e => e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');
const tell = () => { try { BC?.postMessage(1); } catch (e) {} };
// Ouvre la sauvegarde et reprend l'ancien format. Renvoie { state, warn } ; warn : null, 'illisible' ou 'inaccessible'.
export async function open(h) {
  onWarn = h.onWarn; onSync = h.onSync;
  try { BC = new BroadcastChannel('cadran'); BC.onmessage = sync; } catch (e) {}
  window.addEventListener('beforeunload', e => { if (pending.length) e.preventDefault(); });
  const bad = [];
  try {
    if (!self.indexedDB) throw new Error('IndexedDB absent');
    const old = legacy(bad), r = rescue(bad);
    const state = await inTx('readwrite', async S => {
      const meta = await req(S.meta.get('etat')) || {}; let s = await readAll(S), ch = false;
      if (!meta.migrated) { s = applyOp(s, { op: 'add', data: r?.full ? r : old }); ch = true; }
      else {
        // Déjà repris une fois : l'état de l'ancien format n'a plus d'importance.
        bad.splice(0, bad.length, ...bad.filter(k => k === RESCUE));
        if (r && r.id !== meta.rescue) { s = applyOp(s, { op: r.full ? 'restore' : 'add', data: r }); ch = true; }
      }
      if (ch) { writeAll(S, s); S.meta.put({ migrated: 1, rescue: r ? r.id : meta.rescue }, 'etat'); }
      return s;
    });
    try { localStorage.setItem('cadran.migre', '1'); } catch (e) {}
    lsDel(RESCUE);
    // Copie du jour : à part, pour qu'un échec ici ne bloque jamais la lecture des données.
    inTx('readwrite', async S => { const now = Date.now(); if (!isEmpty(state) && needSnap(await req(S.snaps.getAllKeys()), now)) { S.snaps.put(state, [now, 'auto', answers(state)]); await prune(S); } }).catch(() => {});
    return { state, warn: bad.length ? 'illisible' : null };
  } catch (e) {
    local = true; const r = rescue(bad), s = r || (lsGet('cadran.migre') ? empty() : legacy(bad));
    window.addEventListener('storage', ev => { if (ev.key === RESCUE) sync(); });
    return { state: { stats: s.stats, days: s.days, custom: s.custom }, warn: lsGet('cadran.migre') ? 'inaccessible' : bad.length ? 'illisible' : null };
  }
}
// Enregistre des opérations. En cas d'échec elles restent en attente et repartent à la prochaine occasion.
export async function write(op) {
  writes++; const ops = [...pending, op]; pending = []; clearTimeout(timer);
  try {
    const out = local ? rescueWrite(ops) : await inTx('readwrite', S => apply(S, ops));
    if (op.op === 'reset') ['cadran.stats', 'cadran.days'].forEach(lsDel);
    onWarn(null); tell(); return WHOLE.has(op.op) ? out : true;
  } catch (e) {
    // Une opération globale (restaurer, effacer) ne se rejoue pas dans le dos de l'utilisateur : elle échoue, et on le lui dit.
    pending = [...ops.filter(o => !WHOLE.has(o.op)), ...pending];
    if (pending.length) timer = setTimeout(retry, 5000);
    onWarn(full(e) ? 'plein' : 'ecriture'); return null;
  }
}
async function retry() { const op = pending.pop(); if (op) await write(op); }
// Un autre onglet a écrit : relire. Si une réponse arrive ici pendant la lecture, on relit.
let syncT = null;
function sync() {
  clearTimeout(syncT); syncT = setTimeout(async () => {
    const w = writes; let s;
    try { s = local ? rescue() : await inTx('readonly', readAll); } catch (e) { return; }
    if (w !== writes) { sync(); return; }
    if (s) onSync(pending.reduce(applyOp, { stats: s.stats, days: s.days, custom: s.custom }));
  }, 200);
}
export async function snaps() {
  try {
    if (local) { const a = lsJSON(RESCUE + '.avant', []); return a ? [[a.t, a.why, answers(clean(a))]] : []; }
    return (await inTx('readonly', S => req(S.snaps.getAllKeys()))).sort((a, b) => b[0] - a[0]);
  } catch (e) { return []; }
}
export async function snap(key) {
  try { return clean(local ? lsJSON(RESCUE + '.avant', []) : await inTx('readonly', S => req(S.snaps.get(key)))); } catch (e) { return null; }
}
// Demande au navigateur de ne pas purger ces données. true, false, ou null s'il ne sait pas répondre.
export async function persisted(ask) {
  try { if (!navigator.storage?.persisted) return null; return await navigator.storage.persisted() || (ask ? await navigator.storage.persist() : false); } catch (e) { return null; }
}
