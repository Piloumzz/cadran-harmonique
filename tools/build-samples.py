#!/usr/bin/env python3
"""Fabrique samples/ et js/bank-data.js à partir des enregistrements d'origine.

Prérequis : Python 3, numpy, ffmpeg avec libmp3lame, et les deux banques clonées en local :
  - Salamander Grand Piano V3 (CC-BY 3.0)  https://github.com/sfzinstruments/SalamanderGrandPiano
  - FreePats Upright Piano KW  (CC0)       https://github.com/freepats/upright-piano-KW

Usage : python3 tools/build-samples.py <dossier Salamander> <dossier KW>

Traitement de chaque note : attaque calée au début du fichier, niveau et balance stéréo égalisés d'une note
à l'autre, queue prolongée si l'enregistrement s'arrête trop tôt, fondu final, justesse mesurée (corrigée à la lecture).
"""
import glob, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SR = 44100
SEMI = {'C': 0, 'D#': 3, 'F#': 6, 'A': 9, 'B': 11}
ROOTS = list(range(21, 109, 3))
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def midi(name):
    m = re.match(r'([A-G]#?)(\d)', name)
    return SEMI[m[1]] + 12 * (int(m[2]) + 1)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def rms(x):
    return 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)


def cents(x, m):
    """Écart à la note théorique, mesuré sur un partiel bas mais net."""
    k = 1 if m >= 48 else 2 if m >= 36 else 4
    f = 440 * 2 ** ((m - 69) / 12) * k
    a = x[int(.1 * SR):int(2.1 * SR)].mean(1)
    n = 1 << 20
    s = np.abs(np.fft.rfft(a * np.hanning(len(a)), n))
    fr = np.arange(len(s)) * SR / n
    i = np.where((fr > f * 2 ** (-70 / 1200)) & (fr < f * 2 ** (70 / 1200)))[0]
    return 1200 * np.log2(fr[i[np.argmax(s[i])]] / f)


# La4 du piano droit : enregistrement presque sans tenue, il ferait un trou dans une mélodie. Ses voisines le remplacent.
SKIP, EXTRA = {'upright': {69}}, {'upright': {71}}
LEVEL = ([21, 48, 72, 84, 102, 108], [-20, -20, -21, -24, -31, -33])   # niveau visé (dB RMS sur 0,5 s)
LENGTH = ([21, 45, 60, 72, 84, 96, 108], [11, 10, 8.5, 7, 4.5, 3, 2])   # durée utile (s)
STRETCH = ([21, 40, 76, 96, 108], [-12, 0, 0, 6, 18])                    # accord étiré, comme un vrai piano (cents)


def extend(x, loop, n):
    """Prolonge la note en rebouclant sa partie stable, avec la décroissance mesurée sur la fin."""
    a, b = loop
    x = x[:b + 1]
    if len(x) >= n:
        return x
    span = min(int(1.5 * SR), len(x) // 3)
    fall = (rms(x[-2 * span:-span]) - rms(x[-span:])) / (span / SR)
    fall = float(np.clip(fall, 4, 14))
    body = x[a + 1:b + 1]
    tail = np.concatenate([body] * (1 + (n - len(x)) // len(body)))[:n - len(x)]
    return np.concatenate([x, tail * 10 ** (-fall * np.arange(len(tail)) / SR / 20)[:, None]])


def process(x, m, loop=None):
    n = int(np.interp(m, *LENGTH) * SR)
    e = np.abs(x).max(1)
    on = max(0, int(np.argmax(e > e.max() * .02)) - int(.002 * SR))
    if loop:
        x = extend(x, loop, n + on)
    x = x[on:on + n].copy()
    c = cents(x, m) - np.interp(m, *STRETCH)
    # Balance : grave un peu à gauche, aigu un peu à droite, sans saut d'une note à l'autre.
    lr = rms(x[:SR, 0]) - rms(x[:SR, 1])
    fix = .75 * (np.interp(m, [21, 108], [2.5, -2.5]) - lr)
    x[:, 0] *= 10 ** (fix / 40)
    x[:, 1] *= 10 ** (-fix / 40)
    mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2 * .8
    x = np.stack([mid + side, mid - side], 1)
    x *= 10 ** ((np.interp(m, *LEVEL) - rms(x[:SR // 2])) / 20)
    pk = np.abs(x).max()
    if pk > .85:
        x *= .85 / pk
    k = int(.002 * SR)
    x[:k] *= np.linspace(0, 1, k)[:, None]
    f = int(len(x) * .3)
    x[-f:] *= (np.cos(np.linspace(0, np.pi, f)) * .5 + .5)[:, None]
    return x, round(float(c), 1)


def encode(x, path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '3', path],
                   input=x.astype(np.float32).tobytes(), check=True)


def loops(sfz):
    out = {}
    for r in open(sfz).read().split('<region>')[1:]:
        g = dict(re.findall(r'(\w+)=(\S+)', r))
        if 'loop_start' in g:
            out[os.path.basename(g['sample'])] = (int(g['loop_start']), int(g['loop_end']))
    return out


def main(sal, kw):
    lp = loops(glob.glob(os.path.join(kw, '*.sfz'))[0])
    src = {
        'grand': {'soft': (os.path.join(sal, 'Samples'), 'v5.flac'), 'loud': (os.path.join(sal, 'Samples'), 'v10.flac')},
        'upright': {'soft': (os.path.join(kw, 'samples'), 'vL.flac'), 'loud': (os.path.join(kw, 'samples'), 'vH.flac')},
    }
    bank, total = {}, 0
    for inst, layers in src.items():
        bank[inst] = {}
        for layer, (d, suf) in layers.items():
            found = {midi(f): f for f in os.listdir(d) if f.endswith(suf)}
            for m in SKIP.get(inst, ()):
                found.pop(m, None)
            # Une note tous les trois demi-tons ; la voisine sert quand elle manque dans la banque.
            keep = {r if r in found else min(found, key=lambda k: abs(k - r)) for r in ROOTS}
            keep = sorted(keep | (EXTRA.get(inst, set()) & set(found)))
            os.makedirs(os.path.join(HERE, 'samples', inst), exist_ok=True)

            def one(m):
                x, c = process(load(os.path.join(d, found[m])), m, lp.get(found[m]) if inst == 'upright' else None)
                p = os.path.join(HERE, 'samples', inst, f'{layer}-{m}.mp3')
                encode(x, p)
                return m, c, os.path.getsize(p)

            out = {}
            with ThreadPoolExecutor(min(4, os.cpu_count() or 1)) as ex:
                for m, c, size in ex.map(one, keep):
                    out[m] = c
                    total += size
            bank[inst][layer] = out
            print(inst, layer, len(out), 'notes', f'{total / 1e6:.1f} Mo cumulés')
    with open(os.path.join(HERE, 'js', 'bank-data.js'), 'w') as f:
        f.write('// Généré par tools/build-samples.py : ne pas modifier à la main.\n// piano > nuance > note MIDI enregistrée : écart de justesse à corriger, en cents.\nexport const BANK = ' + json.dumps(bank, separators=(', ', ': ')).replace('"', "'") + ';\n')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
