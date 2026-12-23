// Verre : déformation du bord, par une carte de déplacement calculée à la taille de chaque élément.
// Seul Chromium accepte un filtre SVG dans backdrop-filter ; ailleurs, le flou défini dans app.css suffit.

// Carte RVBA : 128 = pixel immobile. Plus on approche du bord, plus le fond est pris vers l'intérieur, comme dans une lentille.
export function lensMap(w, h, r, bezel, q = 1) {
  const W = Math.ceil(w / q), H = Math.ceil(h / q), data = new Uint8ClampedArray(W * H * 4);
  r = Math.min(r, w / 2, h / 2);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const px = (x + 0.5) * q - w / 2, py = (y + 0.5) * q - h / 2, ax = Math.abs(px) - (w / 2 - r), ay = Math.abs(py) - (h / 2 - r);
    let nx = 0, ny = 0, d;
    if (ax > 0 && ay > 0) { const l = Math.hypot(ax, ay); nx = ax / l * Math.sign(px); ny = ay / l * Math.sign(py); d = r - l; }
    else if (ax > ay) { nx = Math.sign(px); d = r - ax; } else { ny = Math.sign(py); d = r - ay; }
    const m = d < 0 ? 0 : Math.max(0, 1 - d / bezel) ** 2;
    data[i] = 128 - 127 * m * nx; data[i + 1] = 128 - 127 * m * ny; data[i + 2] = 128; data[i + 3] = 255;
  }
  return { W, H, data };
}

const SVG = 'http://www.w3.org/2000/svg';
let defs = null, count = 0;
const able = () => /Chrom(e|ium)\//.test(navigator.userAgent) && !matchMedia('(prefers-reduced-transparency: reduce)').matches;

export function refract(el, { bezel, amp, blur, sat = 1.7, dim = 1 }) {
  if (!able()) return;
  if (!defs) { const s = document.createElementNS(SVG, 'svg'); s.setAttribute('width', 0); s.setAttribute('height', 0); s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute'; defs = s; document.body.append(s); }
  const f = document.createElementNS(SVG, 'filter'); f.id = 'lens' + count++; defs.append(f);
  let sig = '', timer = 0;
  const draw = () => {
    const w = el.offsetWidth, h = el.offsetHeight; if (!w || !h || sig === w + 'x' + h) return;
    sig = w + 'x' + h;
    const br = getComputedStyle(el).borderTopLeftRadius, r = parseFloat(br) * (br.includes('%') ? w / 100 : 1);
    const { W, H, data } = lensMap(w, h, r, bezel, w * h > 90000 ? 2 : 1), c = document.createElement('canvas');
    c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0);
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) f.setAttribute(k, v);
    f.innerHTML = `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="b"/><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="b" in2="m" scale="${amp * 2}" xChannelSelector="R" yChannelSelector="G"/>`;
    el.style.backdropFilter = `url(#${f.id}) saturate(${sat}) brightness(${dim})`;
  };
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(draw, 80); }).observe(el);
}
