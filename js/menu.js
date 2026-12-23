// Îlot du menu : une barre qui affiche les réglages en cours, et un seul panneau de verre qui se déplace d'une famille à l'autre.
import { anim, rise, thumb } from './motion.js';

// Cycle des quintes : deux tonalités voisines n'ont qu'une altération d'écart.
export const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
// Position suivante de la perle, au plus court. Le compte n'est pas borné : elle ne repart jamais en arrière en passant par C.
export const turnTo = (turn, pc) => turn + ((FIFTHS.indexOf(pc) - turn) % 12 + 18) % 12 - 6;

// Tempo tapé : moyenne des derniers écarts. Une pause de plus de 2 s recommence. bpm vaut null avant la troisième frappe.
export function tap(times, now) {
  const t = (times.length && now - times.at(-1) > 2000 ? [] : times).concat(now).slice(-6);
  return { times: t, bpm: t.length < 3 ? null : Math.min(180, Math.max(40, Math.round(60000 * (t.length - 1) / (now - t[0])))) };
}

const WIDE = { key: 560, prog: 460, stats: 480 };

export function initMenu({ bar, box, dial, stage, onOpen, stay }) {
  const panes = [...box.querySelectorAll('.dpane')], body = box.querySelector('.dbody');
  const seg = k => bar.querySelector(`[data-s="${k}"]`), segs = () => [...bar.querySelectorAll('[data-s]')];
  const phone = matchMedia('(max-width:899px),(max-height:559px)'), rail = matchMedia('(max-height:559px) and (min-width:600px) and (orientation:landscape)');
  let open = null, timer = 0;

  function place(instant) {
    if (!open) return;
    const pane = panes.find(p => !p.hidden), b = seg(open).getBoundingClientRect(), n = bar.getBoundingClientRect(), s = stage.getBoundingClientRect(), W = document.documentElement.clientWidth, H = innerHeight;
    const cs = getComputedStyle(body), want = pane.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    let w, h, x, y, ox, oy;
    if (rail.matches) { w = Math.min(WIDE[open] || 420, n.left - 16); h = Math.min(want, H - 16); x = n.left - w - 8; y = Math.min(H - h - 8, Math.max(8, b.top + b.height / 2 - h / 2)); ox = w + 10; oy = b.top + b.height / 2 - y; }
    else if (phone.matches) { w = Math.min(W - 16, 560); h = Math.min(want, H * 0.66); x = (W - w) / 2; y = H - h - 8; ox = w / 2; oy = h; }
    else {
      const d = dial.getBoundingClientRect(); w = WIDE[open] || 372; h = Math.min(want, s.bottom - n.bottom - 14); y = n.bottom + 10;
      // Sous son bouton, mais à côté du cadran quand il y a la place.
      x = Math.max(16, Math.min(W - w - 16, Math.max(b.left + b.width / 2 - w / 2, d.right + 8))); ox = b.left + b.width / 2 - x; oy = -10;
    }
    if (instant) box.style.transition = 'none';
    // Pendant le mouvement, un flou simple remplace la déformation, qui n'est calculée que pour la taille finale.
    box.classList.add('moving'); clearTimeout(timer); timer = setTimeout(() => box.classList.remove('moving'), 700);
    Object.assign(box.style, { width: w + 'px', height: h + 'px', left: x + 'px', top: y + 'px', transformOrigin: `${ox}px ${oy}px` });
    if (instant) { box.getBoundingClientRect(); box.style.transition = ''; }
  }
  const mark = instant => { segs().forEach(b => b.setAttribute('aria-expanded', b.dataset.s === open)); thumb(bar, open && seg(open), instant); };
  function show(k) {
    if (open === k) return;
    const was = open, from = segs().findIndex(b => b.dataset.s === was), to = segs().findIndex(b => b.dataset.s === k); open = k;
    panes.forEach(p => { p.hidden = p.dataset.pane !== k; }); body.scrollTop = 0; box.setAttribute('aria-label', seg(k).title);
    onOpen(k); place(!was); box.classList.add('open'); box.inert = false; mark(!was);
    seg(k).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const p = panes.find(x => x.dataset.pane === k), d = to > from ? 40 : -40;
    if (was) anim(p, [{ opacity: 0, transform: `translateX(${d}px)` }, { opacity: 1, transform: 'none' }], 420); else rise(p, -10, 380, { delay: 70, fill: 'backwards' });
  }
  function close(focus) { if (!open) return; const b = seg(open); open = null; box.classList.remove('open'); box.inert = true; mark(); if (focus) b.focus(); }
  // La barre passe au-dessus de l'accord du haut si l'écran est étroit : le cadran descend alors d'un cran.
  function clear() {
    const w = dial.parentNode.getBoundingClientRect(), size = Math.min(w.width, stage.clientHeight - 18);
    document.body.classList.toggle('low', !phone.matches && w.left + w.width / 2 + size * 0.1 > bar.getBoundingClientRect().left - 12);
  }
  bar.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { if (b.dataset.s === open) close(); else show(b.dataset.s); } });
  document.addEventListener('pointerdown', e => { if (open && !stay() && !e.target.closest('#drawer,#isle,.dock,#pianoBox')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !stay('esc')) close(true); });
  const ro = new ResizeObserver(() => { clear(); mark(true); place(); }); [...panes, bar, stage].forEach(x => ro.observe(x));

  // Libellés de la barre : { work: 'Écouter', key: 'E♭ majeur', … }
  function label(L) {
    for (const [k, t] of Object.entries(L)) { const s = seg(k).querySelector('span'), had = s.textContent; if (had === t) continue; s.textContent = t; seg(k).title = seg(k).dataset.n + ' : ' + t; if (had) rise(s, 9, 320); }
  }
  return { show, close, label, isOpen: () => !!open, refresh: () => { clear(); mark(true); place(); } };
}
