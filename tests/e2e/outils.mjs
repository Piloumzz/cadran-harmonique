// Outils communs aux scénarios : petit serveur, navigateur, faux clavier MIDI, lecture de la base.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before } from 'node:test';
import * as pw from 'playwright';

export const BROWSER = process.env.BROWSER || 'chromium';
// Firefox et WebKit démarrent plus lentement : moins de pages à la fois.
export const PAR = { concurrency: BROWSER === 'chromium' ? 4 : 2 };
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

export function serve(root = ROOT) {
  const s = createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = normalize(join(root, p.endsWith('/') ? p + 'index.html' : p));
    try {
      if (!f.startsWith(normalize(root + sep))) throw new Error('hors du site');
      const b = await readFile(f); res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(b);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok({ url: `http://localhost:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } })));
}

let browser, srv;
export const url = () => srv.url;
export function setup() {
  before(async () => { srv = await serve(); browser = await pw[BROWSER].launch({ chromium: { args: ['--autoplay-policy=no-user-gesture-required'] }, firefox: { firefoxUserPrefs: { 'media.autoplay.default': 0 } } }[BROWSER] || {}); });
  after(async () => { await browser?.close(); srv?.close(); });
}
// Faux clavier MIDI : window.midi(statut, note, vélocité).
const mock = () => {
  const inp = { onmidimessage: null };
  navigator.requestMIDIAccess = async () => ({ inputs: new Map([['a', inp]]), onstatechange: null });
  window.midi = (s, n, v) => inp.onmidimessage({ data: [s, n, v], timeStamp: performance.now() });
  for (const [k, v] of [['cadran.intro', '1'], ['cadran.midi', '1'], ['cadran.persist', String(Date.now())]]) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
};
// seed : contenu de départ du localStorage, écrit une seule fois. init : script à lancer avant la page.
export async function context(seed = {}, { init, ...opt } = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', ...opt });
  await c.addInitScript(mock);
  await c.addInitScript(s => { if (localStorage.getItem('graine')) return; localStorage.setItem('graine', '1'); for (const k in s) localStorage.setItem(k, s[k]); }, seed);
  if (init) await c.addInitScript(init);
  return c;
}
export async function open(c, at = srv.url) {
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (/Content.Security.Policy/i.test(m.text())) p.errs.push(m.text()); });
  await p.goto(at); await ready(p); return p;
}
export const ready = async p => { await p.waitForFunction(() => document.getElementById('name')?.textContent && !document.body.inert, null, { timeout: 30000 }).catch(e => { throw new Error(`l'application ne démarre pas : ${p.errs?.join(' ; ') || e.message}`); }); await p.waitForTimeout(300); };
export const settings = o => ({ 'cadran.settings': JSON.stringify({ play: 'practice', prog: 'cad', mode: 'major', tonic: 0, ...o }) });
export const app = async (set = {}, seed = {}, opt = {}) => open(await context({ ...settings(set), ...seed }, opt));

export const db = (p, store = 'stats') => p.evaluate(store => new Promise((ok, ko) => {
  const r = indexedDB.open('cadran', 1); r.onerror = () => ko(r.error);
  r.onsuccess = () => { const t = r.result.transaction(store).objectStore(store), k = t.getAllKeys(), v = t.getAll(); v.onsuccess = () => { r.result.close(); ok(Object.fromEntries(k.result.map((x, i) => [x, v.result[i]]))); }; };
}), store);
export const press = (p, ns) => p.evaluate(ns => ns.forEach(n => window.midi(0x90, n, 80)), ns);
export const release = (p, ns) => p.evaluate(ns => ns.forEach(n => window.midi(0x80, n, 0)), ns);
export async function chord(p, ns, wait = 850) { await press(p, ns); await p.waitForTimeout(30); await release(p, ns); await p.waitForTimeout(wait); }
export const text = (p, s) => p.textContent(s);
export async function tab(p, t = 'stats') { await p.evaluate(t => { if (document.getElementById('drawer').hidden) document.getElementById('menuBtn').click(); document.querySelector(`[data-tab=${t}]`).click(); }, t); await p.waitForTimeout(250); }
export const DO = [48, 60, 64, 67], FA = [41, 60, 65, 69], SOL = [43, 59, 62, 67];
