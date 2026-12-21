"""Draw the live-oak leaf atlas (src/assets/pbr/leaf_d.webp, leaf_n.webp): four sprigs of small oval leaves on twigs."""
import math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
CELL, SS = 512, 3
S = CELL * SS
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'pbr')
random.seed(1911)
R = random.random

def sprig():
    twigs, leaves = [], []
    def twig(x, y, a, L, w, depth):
        n = max(4, int(L / 0.03)); pts = [(x, y)]; bend = (R() - .5) * 1.2
        for i in range(n):
            a += bend / n + (R() - .5) * .16; x += math.cos(a) * L / n; y += math.sin(a) * L / n; pts.append((x, y))
            t = (i + 1) / n
            if depth < 2 and t > .12 and i % 2 == 0:
                s = 1 if (i // 2) % 2 else -1
                twig(x, y, a + s * (.62 + R() * .45), L * (.62 - .36 * t if depth == 0 else .42) * (.75 + R() * .5), w * .55, depth + 1)
            if depth > 0 or t > .3:
                for s in (-1, 1):
                    if R() < .80: leaves.append((x, y, a + s * (.45 + R() * .8), .050 + R() * .030, R()))
        leaves.append((x, y, a, .075, R())); twigs.append((pts, w))
    twig(.5, 0.0, math.pi / 2, .84, .011, 0)
    return twigs, leaves

D, A, N = [], [], []
for c in range(4):
    tw, lv = sprig()
    d = Image.new('RGB', (S, S), (70, 82, 40)); al = Image.new('L', (S, S), 0); nm = Image.new('RGB', (S, S), (128, 128, 255))
    q, qa, qn = ImageDraw.Draw(d), ImageDraw.Draw(al), ImageDraw.Draw(nm)
    P = lambda x, y: (x * S, (1 - y) * S)
    for pts, w in tw:
        for a, b in zip(pts, pts[1:]):
            for dr, col in ((q, (72, 58, 44)), (qa, 255)): dr.line([P(*a), P(*b)], fill=col, width=max(3, int(w * S)))
    lv.sort(key=lambda l: l[4])
    for x, y, a, L, z in lv:
        ca, sa = math.cos(a), math.sin(a); wd = L * (.19 + R() * .07); turn = .45 + .55 * R()  # foreshortened width: leaves face every way
        k = .52 + .60 * z; hue = R(); col = tuple(int(min(255, v * k)) for v in (96 + 26 * hue, 112 + 10 * hue, 50 + 8 * hue))
        lit = tuple(int(min(255, v * 1.13)) for v in col)
        T = [i / 9 for i in range(10)]; W = [math.sin(math.pi * t ** .85) ** .8 * wd * turn if 0 < t < 1 else 0 for t in T]
        tx, ty = (R() - .5) * 1.1, (R() - .5) * 1.1
        for s in (-1, 1):
            poly = [P(x + ca * L * t, y + sa * L * t) for t in T] + [P(x + ca * L * t - sa * w * s, y + sa * L * t + ca * w * s) for t, w in reversed(list(zip(T, W)))]
            q.polygon(poly, fill=lit if s > 0 else col); qa.polygon(poly, fill=255)
            v = np.array([-sa * s * .35 + tx, ca * s * .35 + ty, 1.0]); v /= np.linalg.norm(v)
            qn.polygon(poly, fill=tuple(int(127.5 + 127.5 * k2) for k2 in v))
        q.line([P(x, y), P(x + ca * L * .92, y + sa * L * .92)], fill=tuple(int(v * .82) for v in col), width=4)
    sz = (CELL, CELL)
    aa = np.asarray(al.resize(sz, Image.LANCZOS), float) / 255
    rgb = np.asarray(d.resize(sz, Image.LANCZOS), float)
    b = lambda im: np.asarray(im.filter(ImageFilter.GaussianBlur(10)), float)  # bleed leaf colour into the gaps so mips stay clean
    m = aa > .5; mu = rgb[m].mean(0)
    ww = b(Image.fromarray((m * 255).astype('uint8'))) / 255 + .02
    fill = np.stack([(b(Image.fromarray((rgb[..., i] * m).astype('uint8'))) + .02 * mu[i]) / ww for i in range(3)], -1)
    rgb = np.where(m[..., None], rgb, fill)
    D.append(rgb); A.append(aa); N.append(np.asarray(nm.resize(sz, Image.LANCZOS), float))
    print('coverage', round(m.mean(), 3), 'mean', mu.round())
g = lambda L: np.vstack([np.hstack([L[2], L[3]]), np.hstack([L[0], L[1]])])
Image.fromarray(np.dstack([g(D), g(A) * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{out}/leaf_d.webp', quality=88, method=6, exact=True)
Image.fromarray(g(N).clip(0, 255).astype('uint8')).save(f'{out}/leaf_n.webp', quality=86, method=6)
