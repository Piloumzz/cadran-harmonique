// Partage d'une progression par lien. Tout est dans la partie « # » de l'adresse : elle n'est jamais envoyée au serveur. Sans DOM.
import { cleanCustom } from './save.js';
import { parseStep, stepKey } from './srs.js';

const MAX = 30000;
const b64 = s => btoa(Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
export function toHash(p) {
  const st = p.st.map(s => stepKey(s) + ((s[4] || 1) === 1 ? '' : '*' + +(s[4]).toFixed(4))).join(' ');
  return '#p=' + b64(JSON.stringify([1, p.nm, p.mode, p.ton ?? null, p.beats ?? null, st, (p.sec || []).map(x => [x.nm, x.i]), p.song ? 1 : 0]));
}
// Contenu venu d'un inconnu : tout est relu et validé comme un fichier importé. null si le lien n'est pas lisible.
export function fromHash(h) {
  const m = /^#p=([\w-]+)$/.exec(h || ''); if (!m || m[1].length > MAX) return null;
  try {
    const [v, nm, mode, ton, beats, st, sec, song] = JSON.parse(unb64(m[1])); if (v !== 1 || typeof st !== 'string') return null;
    const steps = st.split(' ').map(x => { const [k, l] = x.split('*'), s = parseStep(k); if (!s) throw new Error('étape'); if (l !== undefined) s[4] = Number(l); return s; });
    return cleanCustom([{ id: 'c0', nm, mode, st: steps, song, ton: ton ?? undefined, beats: beats ?? undefined, sec: Array.isArray(sec) ? sec.map(x => ({ nm: x?.[0], i: x?.[1] })) : undefined }])[0] || null;
  } catch (e) { return null; }
}
