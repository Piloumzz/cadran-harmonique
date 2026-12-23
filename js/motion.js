// Mouvement : ressorts interruptibles, courbes et animations ponctuelles. Tout s'arrête si le système demande moins d'animations.
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const still = () => !!calm?.matches;

// Un ressort garde sa vitesse quand sa cible change en route : pas d'à-coup si l'accord suivant arrive avant la fin.
export class Spring {
  constructor(v, k = 150, z = 0.74) { this.v = v; this.to = v; this.d = 0; this.k = k; this.c = 2 * z * Math.sqrt(k); }
  snap(v = this.to) { this.v = this.to = v; this.d = 0; }
  get idle() { return Math.abs(this.v - this.to) < 0.02 && Math.abs(this.d) < 0.05; }
  // Renvoie true tant que le ressort bouge. Quatre sous-pas : stable même à 25 images par seconde.
  step(dt) {
    for (let i = 0; i < 4; i++) { this.d += (-this.k * (this.v - this.to) - this.c * this.d) * dt / 4; this.v += this.d * dt / 4; }
    if (!this.idle) return true;
    this.snap(); return false;
  }
}

// Boucle d'affichage : ne tourne que pendant un mouvement.
export function loop(springs, paint) {
  let id = 0, last = 0;
  const frame = now => {
    const dt = Math.min(0.04, Math.max(0, (now - last) / 1000)); last = now; let busy = false;
    for (const s of springs()) if (still()) s.snap(); else if (s.step(dt)) busy = true;
    paint(); id = busy ? requestAnimationFrame(frame) : 0;
  };
  return () => { if (!id) { last = performance.now(); id = requestAnimationFrame(frame); } };
}

// La même physique pour les transitions CSS, sous forme de courbe linear().
export function springEase(z, w, n = 36) {
  const wd = w * Math.sqrt(1 - z * z), o = [];
  for (let i = 0; i <= n; i++) { const t = i / n; o.push(i === n ? 1 : +(1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t))).toFixed(4)); }
  return `linear(${o.join(', ')})`;
}

export const anim = (el, frames, ms, o = {}) => (still() || !el.animate ? null : el.animate(frames, { duration: ms, easing: 'cubic-bezier(.22,.8,.24,1)', ...o }));
export const rise = (el, y = 7, ms = 340, o) => anim(el, [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], ms, o);

// Pastille de sélection qui glisse vers l'élément actif d'un groupe.
export function thumb(box, act, instant) {
  let t = box.querySelector(':scope > .thumb');
  if (!t) { t = document.createElement('span'); t.className = 'thumb'; t.setAttribute('aria-hidden', 'true'); box.prepend(t); instant = true; }
  t.style.opacity = act ? 1 : 0;
  if (!act || !act.offsetWidth) return t;
  if (!t.style.width) instant = true;
  if (instant) t.style.transition = 'none';
  Object.assign(t.style, { width: act.offsetWidth + 'px', height: act.offsetHeight + 'px', transform: `translate(${act.offsetLeft}px,${act.offsetTop}px)` });
  if (instant) { t.getBoundingClientRect(); t.style.transition = ''; }
  return t;
}
