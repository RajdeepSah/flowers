#!/usr/bin/env python3
"""Builds the "Pick Your Own Flowers" assets from the generated transparent PNGs.

Usage: python3 tools/make-custom-assets.py <folder with the generated PNGs>

For every flower it writes custom/assets/flowers/<id>.webp (trimmed, max 1100 px
tall), <id>-thumb.webp (round-ish crop of the bloom for the picker) and
measures where the bloom and the stem end are, so the bouquet engine can turn
each stem into the binding point. Wraps get a back layer (whole cone) and a
front layer (the paper in front of the stems, cut along the paper's own rim),
plus recoloured variants. Everything is summarised in custom/assets/meta.json.

Each flower can also have two side views, <id>-l.png and <id>-r.png (the stem
leaning left / right, the bloom turned a little that way, same light from the
upper left). The bouquet uses them for flowers on the left and right, so the
light never turns with the stem. Optional backdrop-<name>.png photos become
table surfaces in custom/assets/backdrops/.
"""
import json
import math
import os
import sys

from PIL import Image, ImageFilter, ImageDraw

SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'custom', 'assets')
os.makedirs(os.path.join(OUT, 'flowers'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'wraps'), exist_ok=True)

FLOWERS = ['rose-red', 'rose-blush', 'rose-white', 'peony', 'ranunculus', 'sunflower', 'lily-pink', 'lily-white',
           'tulip-pink', 'tulip-yellow', 'marigold', 'daisy', 'hydrangea', 'bluebells', 'lavender', 'babys-breath', 'eucalyptus']
MAX_H = 1100


def save_webp(im, path, q=84):
    im.save(path, 'WEBP', quality=q, alpha_quality=92, method=6)


def measure(im):
    """Bloom centre/size and stem end of an upright single stem (pixel coords)."""
    a = im.getchannel('A').point(lambda v: 255 if v > 40 else 0)
    w, h = im.size
    px = a.load()
    rows = []
    for y in range(h):
        xs = [x for x in range(0, w, 2) if px[x, y]]
        rows.append((min(xs), max(xs), len(xs) * 2) if xs else None)
    ys = [y for y in range(h) if rows[y]]
    top, bot = ys[0], ys[-1]
    span = bot - top
    # stem thickness from the lowest quarter
    low = [rows[y][2] for y in ys if y > top + span * 0.8]
    stem_w = sorted(low)[len(low) // 2] if low else 10
    # widest row in the upper half = the bloom; go down until the rows get thin
    upper = [y for y in ys if y < top + span * 0.5]
    ymax = max(upper, key=lambda y: rows[y][1] - rows[y][0])
    maxw = rows[ymax][1] - rows[ymax][0]
    hb = ymax
    while hb < bot and rows[hb] and (rows[hb][1] - rows[hb][0]) > max(0.22 * maxw, 3 * stem_w):
        hb += 1
    # Bloom = the non-green part of the upper image (petals are not leaf-green).
    rgb = im.convert('RGB').load()
    def foliage(r, g, b):  # leaves and stems: green, or darker olive
        return (g > r + 6 and g >= b - 4) or (g >= r - 12 and g > b + 12 and r < 200)
    by_row = {}
    opaque = 0
    for y in range(top, int(top + span * 0.65), 2):
        row = []
        for x in range(0, w, 2):
            if px[x, y]:
                opaque += 1
                if not foliage(*rgb[x, y]):
                    row.append(x)
        if row:
            by_row[y] = row
    peak = max((len(v) for v in by_row.values()), default=0)
    xs_, ys_ = [], []
    for y, row in by_row.items():
        if len(row) >= 0.12 * peak:  # skip rows where only a thin stem/bud shows
            xs_ += row; ys_ += [y] * len(row)
    if len(xs_) > opaque * 0.06:
        xs_.sort(); ys_.sort()
        q = lambda arr, f: arr[min(len(arr) - 1, int(len(arr) * f))]
        x0, x1, y0, y1 = q(xs_, 0.01), q(xs_, 0.99), q(ys_, 0.01), q(ys_, 0.99)
        hx, hy = sum(xs_) / len(xs_), sum(ys_) / len(ys_)
        head_w, head_h = x1 - x0, y1 - y0
    else:  # all-green foliage: use the shape
        sx = sy = n = 0
        x0, x1 = w, 0
        for y in range(top, hb + 1, 2):
            for x in range(0, w, 2):
                if px[x, y]:
                    sx += x; sy += y; n += 1
                    x0 = min(x0, x); x1 = max(x1, x)
        hx, hy = sx / n, sy / n
        head_w = x1 - x0
        head_h = hb - top
    # stem end: centroid of the bottom 2 %
    bx = by = m = 0
    for y in range(int(bot - span * 0.02), bot + 1):
        for x in range(w):
            if px[x, y]:
                bx += x; by += y; m += 1
    return {
        'head': [round(hx / w, 4), round(hy / h, 4)],
        'headW': round(head_w / w, 4), 'headH': round(head_h / h, 4),
        'stemEnd': [round(bx / m / w, 4), round(by / m / h, 4)],
        'size': [w, h],
    }


def stem_axis(im, m):
    """Direction of the stem just above the cut, and a clean straight piece of it.

    Follows the stem upwards from the cut end row by row (ignoring leaves next to
    it), fits a straight line through the centres, and returns the angle
    (0 = straight down, positive = cut end to the right) plus a box around the
    lowest clean part, used to lengthen the stem in the bouquet.
    """
    a = im.getchannel('A').load()
    w, h = im.size
    bb = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    top, bot = bb[1], bb[3] - 1
    span = bot - top
    ex = m['stemEnd'][0] * w

    def runs(y):
        out, x0 = [], None
        for x in range(w):
            on = a[x, y] > 90
            if on and x0 is None:
                x0 = x
            elif not on and x0 is not None:
                out.append((x0, x - 1)); x0 = None
        if x0 is not None:
            out.append((x0, w - 1))
        return out

    y = int(bot - max(3, span * 0.015))
    cand = runs(y)
    if not cand:
        return None
    cur = min(cand, key=lambda r: abs((r[0] + r[1]) / 2 - ex))
    rows = [(y, cur[0], cur[1])]
    base = None
    while y > bot - span * 0.3:
        y -= 1
        near = [r for r in runs(y) if r[1] >= cur[0] - 3 and r[0] <= cur[1] + 3]
        if not near:
            break
        r = min(near, key=lambda r: abs((r[0] + r[1]) / 2 - (cur[0] + cur[1]) / 2))
        if len(rows) == 12:
            base = sorted(b - a_ + 1 for _, a_, b in rows)[6]
        if base and (r[1] - r[0] + 1) > base * 1.6:
            break  # a leaf or branch joins the stem here
        cur = r
        rows.append((y, r[0], r[1]))
    if len(rows) < 10:
        return None
    ys = [r[0] for r in rows]
    cs = [(r[1] + r[2]) / 2 for r in rows]
    my, mc = sum(ys) / len(ys), sum(cs) / len(cs)
    sxx = sum((yy - my) ** 2 for yy in ys)
    beta = sum((yy - my) * (cc - mc) for yy, cc in zip(ys, cs)) / sxx  # dx per dy
    ang = math.atan(beta)
    widths = sorted(r[2] - r[1] + 1 for r in rows)
    true_w = widths[len(widths) // 2] * math.cos(ang)
    piece = rows[:min(len(rows), 70)]
    py = [r[0] for r in piece]
    cy = (max(py) + min(py)) / 2
    cx = mc + beta * (cy - my)
    length = (max(py) - min(py)) / math.cos(ang)
    half = true_w * 0.5 + 2
    return {
        'axis': round(ang, 4),
        'strip': [round(cx / w, 4), round(cy / h, 4), round(length / h, 4), round(half / w, 4)],
    }


def prepare(path):
    im = Image.open(path).convert('RGBA')
    bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    pad = 6
    im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
    if im.height > MAX_H:
        im = im.resize((round(im.width * MAX_H / im.height), MAX_H), Image.LANCZOS)
    m = measure(im)
    ax = stem_axis(im, m)
    if ax:
        m.update(ax)
    return im, m


meta = {'flowers': {}, 'wraps': {}}

for fid in FLOWERS:
    im, m = prepare(os.path.join(SRC, f'{fid}.png'))
    save_webp(im, os.path.join(OUT, 'flowers', f'{fid}.webp'))
    meta['flowers'][fid] = m
    # picker thumbnail: square around the bloom
    w, h = im.size
    cx, cy = m['head'][0] * w, m['head'][1] * h
    r = max(m['headW'] * w, m['headH'] * h) * 0.62
    thumb = im.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r))).resize((240, 240), Image.LANCZOS)
    save_webp(thumb, os.path.join(OUT, 'flowers', f'{fid}-thumb.webp'), q=82)
    print(f'{fid:15s} {im.size} head {m["head"]} headW {m["headW"]} stemEnd {m["stemEnd"]} axis {m.get("axis")}')
    # side views (stem leaning left / right)
    for side in ('l', 'r'):
        src = os.path.join(SRC, f'{fid}-{side}.png')
        if not os.path.exists(src):
            continue
        sim, sm = prepare(src)
        save_webp(sim, os.path.join(OUT, 'flowers', f'{fid}-{side}.webp'))
        m.setdefault('sides', {})[side] = sm
        print(f'{fid + "-" + side:15s} {sim.size} head {sm["head"]} headW {sm["headW"]} stemEnd {sm["stemEnd"]} axis {sm.get("axis")}')


# ---------- wraps ----------
def cone_layers(src_name, rim, tie_y):
    """rim: points (x, y) as fractions; paper below the rim is the front layer."""
    im = Image.open(os.path.join(SRC, f'{src_name}.png')).convert('RGBA')
    bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(bb)
    w0, h0 = Image.open(os.path.join(SRC, f'{src_name}.png')).size
    # convert rim fractions (of the original frame) into the cropped frame
    pts = [((x * w0 - bb[0]), (y * h0 - bb[1])) for x, y in rim]
    tie = (tie_y * h0 - bb[1]) / im.height
    if im.height > 1300:
        s = 1300 / im.height
        im = im.resize((round(im.width * s), 1300), Image.LANCZOS)
        pts = [(x * s, y * s) for x, y in pts]
    w, h = im.size
    mask = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(mask)
    poly = [(0, h)] + [(-2, pts[0][1])] + pts + [(w + 2, pts[-1][1]), (w, h)]
    d.polygon(poly, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    front = im.copy()
    front.putalpha(Image.composite(im.getchannel('A'), Image.new('L', (w, h), 0), mask))
    return im, front, {'tie': round(tie, 4), 'rim': [[round(x / w, 4), round(y / h, 4)] for x, y in pts], 'size': [w, h]}


def recolor(im, paper_rgb, ribbon_rgb=None, paper_strength=1.0):
    """Tint low-saturation paper pixels, and (optionally) saturated ribbon pixels."""
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            mx, mn = max(r, g, b), min(r, g, b)
            sat = (mx - mn) / (mx + 1)
            lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255
            # the ribbon is clearly pink (red well above green); cream paper is warm but balanced
            is_ribbon = ribbon_rgb is not None and (r - g) > 30 and (r - g) > 1.4 * max(1, g - b)
            if is_ribbon:
                tr, tg, tb = ribbon_rgb
                k = lum * 1.25
                px[x, y] = (min(255, int(tr * k)), min(255, int(tg * k)), min(255, int(tb * k)), a)
            else:
                tr, tg, tb = paper_rgb
                k = (lum / 0.86) ** 1.05
                nr, ng, nb = tr * k, tg * k, tb * k
                s = paper_strength
                px[x, y] = (min(255, int(r * (1 - s) + nr * s)), min(255, int(g * (1 - s) + ng * s)), min(255, int(b * (1 - s) + nb * s)), a)
    return out


kraft_back, kraft_front, kraft_meta = cone_layers('wrap-kraft-front', [(0.0, 0.125), (0.49, 0.33), (1.0, 0.142)], 0.755)
ivory_back, ivory_front, ivory_meta = cone_layers('wrap-ivory-front', [(0.0, 0.16), (0.47, 0.30), (1.0, 0.095)], 0.655)
wraps = {
    'kraft': (kraft_back, kraft_front, kraft_meta),
    'ivory': (ivory_back, ivory_front, ivory_meta),
    'blush': (recolor(ivory_back, (246, 206, 210), (250, 246, 240)), recolor(ivory_front, (246, 206, 210), (250, 246, 240)), ivory_meta),
    'noir': (recolor(ivory_back, (58, 52, 54), (214, 174, 98), 0.92), recolor(ivory_front, (58, 52, 54), (214, 174, 98), 0.92), ivory_meta),
}
for name, (back, front, wm) in wraps.items():
    save_webp(back, os.path.join(OUT, 'wraps', f'{name}-back.webp'), q=86)
    save_webp(front, os.path.join(OUT, 'wraps', f'{name}-front.webp'), q=86)
    thumb = back.copy()
    thumb.alpha_composite(front)
    thumb.thumbnail((160, 240), Image.LANCZOS)
    t = Image.new('RGBA', (160, 240), (0, 0, 0, 0))
    t.paste(thumb, ((160 - thumb.width) // 2, (240 - thumb.height) // 2), thumb)
    save_webp(t, os.path.join(OUT, 'wraps', f'{name}-thumb.webp'), q=82)
    meta['wraps'][name] = wm
    print(f'wrap {name}: {wm}')

# twine binding for the hand-tied option
tw = os.path.join(SRC, 'twine.png')
if os.path.exists(tw):
    im = Image.open(tw).convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    im.thumbnail((520, 520), Image.LANCZOS)
    save_webp(im, os.path.join(OUT, 'wraps', 'twine.webp'))
    meta['twine'] = {'size': list(im.size)}

# table surfaces (backdrops)
for name in ('linen', 'marble', 'wood'):
    src = os.path.join(SRC, f'backdrop-{name}.png')
    if not os.path.exists(src):
        continue
    os.makedirs(os.path.join(OUT, 'backdrops'), exist_ok=True)
    im = Image.open(src).convert('RGB')
    im.thumbnail((1280, 1280), Image.LANCZOS)
    im.save(os.path.join(OUT, 'backdrops', f'{name}.webp'), 'WEBP', quality=70, method=6)
    t = im.copy()
    t.thumbnail((160, 160), Image.LANCZOS)
    t.save(os.path.join(OUT, 'backdrops', f'{name}-thumb.webp'), 'WEBP', quality=80, method=6)
    print(f'backdrop {name}: {im.size}')

json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
# same data as a script, so the page also works when opened from disk
with open(os.path.join(OUT, 'meta.js'), 'w') as fh:
    fh.write('// Generated by tools/make-custom-assets.py — bloom and stem measurements.\n')
    fh.write('window.FLOWER_META = ' + json.dumps(meta, separators=(',', ':')) + ';\n')
print('meta written')
