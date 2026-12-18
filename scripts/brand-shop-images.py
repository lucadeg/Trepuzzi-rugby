#!/usr/bin/env python3
"""Applica stemma e scritta «TREPUZZI RUGBY» a tutte le foto concept dello shop.

Parte dalle foto originali in design/shop-masters/ (non pubblicate) e scrive i file
brandizzati in assets/shop/. Colori e contorni della scritta sono scelti per ogni capo
in base alla base del tessuto; il carattere è Anton (condensato, come i titoli del sito).
Uso: python3 scripts/brand-shop-images.py [id ...]
"""
import sys, glob, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design', 'shop-masters')
OUT = os.path.join(ROOT, 'assets', 'shop')
FONT = '/usr/share/fonts/truetype/google-fonts/ofl/anton/Anton-Regular.ttf'
S = 1024
N, Y, R, G, W, K = '#101c30', '#ffda35', '#bd232e', '#f3c53a', '#ffffff', '#111111'
CREST = Image.open(os.path.join(ROOT, 'assets', 'stemma.png')).convert('RGBA')

def L(*a, **k): return a, k
def crest(x, y, w, **k): return dict(kind='crest', x=x, y=y, w=w, **k)
def text(lines, x, y, w, color, stroke=None, align='center', angle=0, patch=None, sw=None):
    return dict(kind='text', lines=lines if isinstance(lines, list) else [lines], x=x, y=y, w=w,
                color=color, stroke=stroke, align=align, angle=angle, patch=patch, sw=sw)

def lockup_left(cx, cy, cw, color, stroke):
    """Stemma a sinistra del petto e scritta su due righe, allineata a destra, a fianco."""
    return [crest(cx, cy, cw), text(['TREPUZZI', 'RUGBY'], cx - cw / 2 - 0.014, cy, 0.17, color, stroke, align='right')]

def lockup_stack(cx, cy, cw, color, stroke, w=0.12):
    return [crest(cx, cy, cw), text(['TREPUZZI', 'RUGBY'], cx, cy + cw * 0.74 + 0.03, w, color, stroke)]

def back(color, stroke):
    return [text('TREPUZZI RUGBY', 0.5, 0.70, 0.40, color, stroke)]

# colore scritta, contorno contrastante
def st(c): return W if c in (N, K) else N
J = lambda c: lockup_left(0.60, 0.285, 0.085, c, st(c))
SPEC = {
    # maglie gara e fantasie (fronte, retro)
    'home-giallorossa': (J(N), back(N, W)), 'away-notte-salentina': (J(G), back(G, N)),
    'third-torre': (J(N), back(N, W)), 'heritage-1997': (J(Y), back(Y, N)),
    'gala-serie-b': (J(G), back(G, N)), 'treputium-legio': (J(K), back(K, W)),
    'treputium-nera': (J(Y), back(Y, N)), 'drago': (J(G), back(G, N)), 'piovra': (J(Y), back(Y, N)),
    'tarantola': (J(G), back(G, K)), 'onda-salentina': (J(Y), back(Y, N)), 'ulivo': (J(G), back(G, N)),
    'tramontana': (J(N), back(N, W)), 'kit-maglia': (J(G), back(G, N)),
    'allenamento-tecnica': (lockup_left(0.60, 0.285, 0.085, W, N), None),
    'tee-allenamento': (lockup_left(0.62, 0.235, 0.065, Y, N), None),
    'tee-rugby-casa': (lockup_left(0.62, 0.235, 0.065, N, W), None),
    'polo-rappresentanza': (lockup_stack(0.61, 0.30, 0.07, G, N, 0.10), None),
    'giacca-capitano': (lockup_stack(0.64, 0.30, 0.075, Y, K, 0.11), None),
    'kit-giubbotto': (lockup_stack(0.64, 0.30, 0.075, G, N, 0.11), None),
    'felpa-terzo-tempo': ([crest(0.62, 0.36, 0.075), text('TREPUZZI RUGBY', 0.5, 0.67, 0.30, G, N)], None),
    'felpa-treputium': ([crest(0.64, 0.395, 0.075), text('TREPUZZI RUGBY', 0.5, 0.68, 0.30, G, K)], None),
    # pantaloncini
    'shorts-home': ([crest(0.70, 0.27, 0.09), text(['TREPUZZI', 'RUGBY'], 0.70, 0.385, 0.13, Y, N)], None),
    'kit-pantaloncino': ([crest(0.68, 0.30, 0.08), text(['TREPUZZI', 'RUGBY'], 0.68, 0.405, 0.12, G, N)], None),
    # calzettoni
    'calzettoni-home': ([text('TREPUZZI', 0.375, 0.055, 0.15, Y, N), text('TREPUZZI', 0.64, 0.045, 0.15, Y, N),
                         crest(0.375, 0.30, 0.075), crest(0.64, 0.29, 0.075)], None),
    'kit-calzettoni': ([text('TREPUZZI', 0.375, 0.07, 0.15, W, N), text('TREPUZZI', 0.64, 0.065, 0.15, W, N),
                        crest(0.375, 0.50, 0.075), crest(0.64, 0.50, 0.075)], None),
    # accessori
    'berretto-salento-xv': ([crest(0.50, 0.69, 0.14), text('TREPUZZI RUGBY', 0.50, 0.805, 0.46, N, Y, sw=0)], None),
    'gadget-cappello': ([crest(0.42, 0.40, 0.10)], None),
    'gadget-guanti': ([text('TREPUZZI', 0.27, 0.80, 0.19, Y, N), text('TREPUZZI', 0.73, 0.80, 0.19, Y, N)], None),
    'gadget-borraccia': ([crest(0.505, 0.33, 0.11), text(['TREPUZZI', 'RUGBY'], 0.505, 0.455, 0.13, G, N)], None),
    'gadget-penne': ([text('TREPUZZI RUGBY', 0.40, 0.50, 0.17, G, N, angle=54, sw=0),
                      text('TREPUZZI RUGBY', 0.615, 0.54, 0.17, G, N, angle=51, sw=0)], None),
    'gadget-portachiavi': ([text('TREPUZZI RUGBY', 0.50, 0.805, 0.24, G, N)], None),
    'gadget-spille': ([text('TREPUZZI RUGBY', 0.50, 0.86, 0.34, N, W, sw=0)], None),
    'sciarpa-giallorossa': ([text('TREPUZZI RUGBY', 0.32, 0.66, 0.30, W, N, angle=47, patch=N)], None),
    'kit-borsone': ([text('TREPUZZI RUGBY', 0.47, 0.40, 0.34, G, N), crest(0.865, 0.50, 0.075)], None),
    'kit-completo': ([crest(0.62, 0.19, 0.05), crest(0.30, 0.22, 0.05), crest(0.62, 0.62, 0.06),
                      text(['TREPUZZI', 'RUGBY'], 0.14, 0.80, 0.12, G, N)], None),
}

def mark_layer(items):
    """Disegna i marchi su un livello RGBA trasparente."""
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    for it in items:
        if it['kind'] == 'crest':
            cw = int(it['w'] * S); ch = int(cw * CREST.height / CREST.width)
            c = CREST.resize((cw, ch), Image.LANCZOS)
            layer.alpha_composite(c, (int(it['x'] * S - cw / 2), int(it['y'] * S - ch / 2)))
        else:
            layer.alpha_composite(render_text(it), (0, 0))
    return layer

def render_text(it):
    lines = it['lines']
    target = it['w'] * S
    size = 100
    f = ImageFont.truetype(FONT, size)
    widest = max(f.getlength(t) for t in lines)
    size = max(8, int(size * target / widest)); f = ImageFont.truetype(FONT, size)
    sw = it['sw'] if it['sw'] is not None else max(1, round(size * 0.07))
    asc, desc = f.getmetrics(); lh = int(size * 1.08)
    bw = int(max(f.getlength(t) for t in lines)) + 2 * sw + 8; bh = lh * len(lines) + 2 * sw + 8
    pad = 0
    if it['patch']:
        pad = int(size * 0.35)
    tile = Image.new('RGBA', (bw + 2 * pad, bh + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    if it['patch']:
        d.rounded_rectangle([0, 0, tile.width - 1, tile.height - 1], radius=int(size * 0.2), fill=it['patch'])
    for i, t in enumerate(lines):
        tw = f.getlength(t)
        x = {'center': (tile.width - tw) / 2, 'right': tile.width - pad - sw - 4 - tw, 'left': pad + sw + 4}[it['align']]
        d.text((x, pad + sw + 4 + i * lh), t, font=f, fill=it['color'], stroke_width=sw if it['stroke'] else 0, stroke_fill=it['stroke'])
    if it['angle']:
        tile = tile.rotate(it['angle'], resample=Image.BICUBIC, expand=True)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if it['align'] == 'right':
        # il bordo destro del blocco coincide con x
        ox = int(it['x'] * S - tile.width + pad + sw + 4)
    else:
        ox = int(it['x'] * S - tile.width / 2)
    out.alpha_composite(tile, (ox, int(it['y'] * S - tile.height / 2))) if ox >= 0 else out.alpha_composite(tile.crop((-ox, 0, tile.width, tile.height)), (0, int(it['y'] * S - tile.height / 2)))
    return out

def apply(photo, layer):
    """Fonde il marchio sulla foto mantenendo pieghe e trama del tessuto."""
    base = photo.convert('RGB'); a = np.asarray(base).astype(np.float32)
    gray = a.mean(axis=2)
    blur = np.asarray(Image.fromarray(gray.astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(np.float32) + 1
    shade = np.clip(gray / blur, 0.82, 1.18)[..., None]
    m = np.asarray(layer).astype(np.float32)
    alpha = (m[..., 3:4] / 255.0) * 0.96
    mark = np.clip(m[..., :3] * shade, 0, 255)
    out = a * (1 - alpha) + mark * alpha
    return Image.fromarray(out.astype(np.uint8))

def main(ids):
    for pid, (front, rear) in SPEC.items():
        if ids and pid not in ids: continue
        for suffix, items in (('', front), ('-back', rear)):
            if not items: continue
            src = os.path.join(SRC, pid + suffix + '.webp')
            if not os.path.exists(src): print('manca', src); continue
            img = Image.open(src)
            res = apply(img, mark_layer(items))
            res.save(os.path.join(OUT, pid + suffix + '.webp'), quality=90, method=6)
            print('ok', pid + suffix)

if __name__ == '__main__':
    main(set(sys.argv[1:]))
