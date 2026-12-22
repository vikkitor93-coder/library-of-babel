#!/usr/bin/env python3
"""Every surface picture of the new look, made from maths only (no downloads, no picture models).

    nice -n 10 python3 tools/textures.py             make everything, write src/art-img.js
    nice -n 10 python3 tools/textures.py marble      make one (or several), keep the others from build/art/
    python3 tools/textures.py --check marble leather   contact pictures in build/art/check/ (3 x 3 tiled, 1:1, in perspective)

Pictures are worked out at 1.5x to 4x and scaled down. Everything wraps round at the edges.
Previews: marble(1024, 512) gives the same veins small and fast. Total budget: 2.6 MB of base64.
Image rows run downwards; three.js flips them, so 'up' on the wall is up in the picture.
Normal maps hold the slope, not a unit vector: R = 128 + 127 * -dh/dx, G = 128 + 127 * -dh/dy(up), B = 255. Normalise in the shader.
"""
import sys, io, base64, json, math, pathlib, time
import numpy as np, cv2, scipy.fft as sfft
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'build' / 'art'; OUT.mkdir(parents=True, exist_ok=True)
cv2.setNumThreads(1); f32 = np.float32; PI2 = 2 * math.pi


# ---------------------------------------------------------------- helpers
def field(h, w, size, seed, lmax, lmin, beta=2.0, aniso=1.0, ang=0.0):
    """Random field that tiles. h x w pixels cover size = (height, width) metres. Wavelengths lmax..lmin metres, power ~ f^-beta,
    features stretched `aniso` times along direction `ang` (radians from +x, y down). Mean 0, deviation 1."""
    if h == w and h >= 512:   # square pictures: the pattern depends on the seed only, not on the size it is worked out at
        B = 2048; K = sfft.rfft2(np.random.default_rng(seed).standard_normal((B, B), dtype=f32)); q = min(B, h) // 2; W = np.zeros((h, w // 2 + 1), K.dtype); W[:q, :q] = K[:q, :q]; W[-q + 1:, :q] = K[-q + 1:, :q]
    else: W = sfft.rfft2(np.random.default_rng(seed).standard_normal((h, w), dtype=f32))
    fy = sfft.fftfreq(h, size[0] / h).astype(f32)[:, None]; fx = sfft.rfftfreq(w, size[1] / w).astype(f32)[None, :]
    c, s = math.cos(ang), math.sin(ang); a = (fx * c + fy * s) * aniso; b = -fx * s + fy * c
    f = np.sqrt(a * a + b * b); f[0, 0] = 1
    amp = f ** (-beta / 2) * (1 - np.exp(-(f * lmax) ** 4)) * np.exp(-(f * lmin) ** 2); amp[0, 0] = 0
    o = sfft.irfft2(W * amp, s=(h, w)); o -= o.mean(); return (o / o.std()).astype(f32)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def rgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], f32) / 255
def grad(z):  # periodic central differences, per pixel
    return (np.roll(z, -1, 1) - np.roll(z, 1, 1)) * .5, (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * .5
def gradrms(z, n): gx, gy = grad(z); return float(np.sqrt((gx * gx + gy * gy).mean())) * n
def down(a, w, h): return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
def blurw(a, s):  # gaussian blur that wraps
    k = int(s * 4) * 2 + 1; p = k // 2 + 1
    return cv2.GaussianBlur(np.pad(a, [(p, p), (p, p)] + [(0, 0)] * (a.ndim - 2), 'wrap'), (k, k), s)[p:-p, p:-p]
def level(a, want):  # shift the average colour to sRGB `want` (0..255)
    return a + (np.array(want, f32) / 255 - a.reshape(-1, a.shape[-1]).mean(0))
def u8(a, seed=5):  # to 8 bit with a touch of noise so soft gradients do not band
    n = np.random.default_rng(seed).random(a.shape, dtype=f32) - .5; return np.clip(np.floor(a * 255 + .5 + n * .8), 0, 255).astype(np.uint8)
def put(name, a, q=85, lossless=False, png=False, seed=5, dither=True):
    a = a if a.dtype == np.uint8 else (u8(a, seed) if dither else np.clip(a * 255 + .5, 0, 255).astype(np.uint8))
    im = Image.fromarray(a); b = io.BytesIO()
    if png: im.save(b, 'PNG', optimize=True)
    elif lossless: im.save(b, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    else: im.save(b, 'WEBP', quality=q, method=6, use_sharp_yuv=True)
    for e in ('png', 'webp'): (OUT / f'{name}.{e}').unlink(missing_ok=True)
    (OUT / f'{name}.{"png" if png else "webp"}').write_bytes(b.getvalue()); print(f'  {name:10s} {im.size[0]}x{im.size[1]} {len(b.getvalue()) / 1024:7.1f} KB'); return a
def normal(z, metres, strength=1.0):
    """height field (metres, wraps) -> slope map, average exactly 128,128"""
    h, w = z.shape; gx, gy = grad(z); gx = -gx * w / metres * strength; gy = gy * h / metres * strength
    n = np.stack([gx, gy], -1) * 127; n = np.clip(n - n.mean((0, 1)), -120, 120); r = np.random.default_rng(3).random(n.shape) - .5
    o = np.floor(n + 128 + .5 + r).astype(int)
    for c in range(2):  # nudge single texels until the average is exact
        d = int(round(128 * h * w - o[..., c].sum())); i = np.random.default_rng(c).choice(h * w, abs(d) % (h * w), replace=False); o[..., c].reshape(-1)[i] += int(np.sign(d))
    return np.dstack([np.clip(o, 0, 255), np.full((h, w), 255)]).astype(np.uint8)


# ---------------------------------------------------------------- marble
# A vein is a line where a wavy phase f = k.x + W(x) passes a whole number. The slope of W stays well below |k|, so lines bend but never
# close into rings; copies of a line with a slowly varying offset part from it at small angles and meet it again, as real veins do.
def slope(z, N, want): return z * (want / gradrms(z, N))
def lines(k, W, N, S):
    """distance to the nearest line (metres) and the phase inside a gap (0 just after a line .. 1 at the next)"""
    Y, X = np.mgrid[0:N, 0:N].astype(f32) / N; gx, gy = grad(W); g = np.sqrt((gx * N + k[0]) ** 2 + (gy * N + k[1]) ** 2) + 1e-3
    f = X * k[0] + Y * k[1] + W; s = f - np.floor(f); return np.minimum(s, 1 - s) / g * S, s
def marble_layers(N, S, seed, fams, warp=(.21, .20, .22), split=.20):
    """vein (0..1) and smoke (0..1) from a list of vein families"""
    vein = np.zeros((N, N), f32); smoke = np.zeros((N, N), f32); sz = (S, S)
    for j, m in enumerate(fams):
        k = m['k']; K = math.hypot(*k); t = math.atan2(-k[0], k[1]); sd = seed + 100 * j; F = lambda q, a, b, be=2., an=1.: field(N, N, sz, sd + q, a, b, be, an, t)
        W = slope(F(1, S, .22 * S, 3.0), N, warp[0] * K) + slope(F(2, .24 * S, .03 * S, 2.8), N, warp[1] * K) + slope(F(3, .035 * S, .0030 * S, 2.3), N, warp[2] * K * m.get('rough', 1))
        for b in range(m['branches']):
            D = 0 if b == 0 else slope(F(10 * b + 5, .7 * S, .11 * S, 2.8, 1.5), N, split * K * (.7 + .4 * b)) + slope(F(10 * b + 9, .05 * S, .004 * S, 2.3), N, .10 * K)
            d, s = lines(k, W + D, N, S); L = m['len']; M = F(10 * b + 6, L, L * .22, 2.6, 3.4); M = ss(m['cut'], m['cut'] + 1.3, M + (.35 if b == 0 else 0))
            wv = m['w'] * np.exp(.50 * F(10 * b + 7, .4, .03, 2.0, 2.4)); amp = M * (.70 + .36 * F(10 * b + 8, .30, .020, 2.0, 2.8)).clip(.18, 1.4); st = m['amp'] * (1 if b == 0 else .66)
            vein = 1 - (1 - vein) * (1 - np.clip(st * amp * (np.exp(-(d / wv) ** 1.35) + m['halo'] * np.exp(-d / (wv * 5)) + .35 * m['halo'] * np.exp(-d / (wv * 18))), 0, .95))
            if b == 0 and m.get('smoke'): smoke += m['smoke'] * M * np.exp(-s / .30) * ss(0, .015, s)
    return vein, smoke
def flat_low(a, S, sigma, amount):
    """take out most of what is wider than sigma (tiles), so a repeated tile shows no repeated blob"""
    n = 128; q = cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA).reshape(n, n, -1); q = blurw(q, sigma * n).reshape(n, n, -1); q = q - q.mean((0, 1)); p = 8; q = np.pad(q, [(p, p), (p, p), (0, 0)], 'wrap'); r = a.shape[0] // n
    return a - amount * cv2.resize(q, None, fx=r, fy=r, interpolation=cv2.INTER_CUBIC).reshape(a.shape[0] + 2 * p * r, a.shape[1] + 2 * p * r, -1)[p * r:-p * r, p * r:-p * r].reshape(a.shape)
def quiet_border(a):
    """roll the tile so its border runs through the calmest row and column (the picture codec is least exact at the border)"""
    g = cv2.cvtColor(a.astype(f32), cv2.COLOR_RGB2GRAY); e = np.abs(g - np.roll(g, 1, 0)) + np.abs(g - np.roll(g, 1, 1)); r = blurw(e, 6); return np.roll(a, (-int(r.mean(1).argmin()), -int(r.mean(0).argmin())), (0, 1))
MARBLE = 64.01 / 17          # metres the marble covers: 17 repeats in a 64.01 m segment, so it never falls in step with the 3.2 m bays
def marble(N=3072, M=2048, seed=4200, cs=4811):
    S = MARBLE; t = math.atan2(-3, 2.1); F = lambda sd, a, b, be=2., an=1.: field(N, N, (S, S), sd, a, b, be, an, t)
    vein, smoke = marble_layers(N, S, seed, [
        dict(k=(3, 2), branches=3, len=1.5, cut=-.05, w=.0040, amp=.80, halo=.42, smoke=.7),
        dict(k=(4, 1), branches=3, len=1.3, cut=.30, w=.0034, amp=.72, halo=.40, smoke=.6),
        dict(k=(2, 3), branches=3, len=1.3, cut=.30, w=.0034, amp=.70, halo=.40, smoke=.6),
        dict(k=(7, 4), branches=3, len=1.0, cut=.20, w=.0021, amp=.50, halo=.30, smoke=.3),
        dict(k=(9, 8), branches=2, len=.8, cut=.30, w=.0017, amp=.42, halo=.26, smoke=.2),
        dict(k=(19, 13), branches=2, len=.6, cut=.45, w=.0013, amp=.33, halo=.18),
        dict(k=(31, 23), branches=1, len=.45, cut=.70, w=.0011, amp=.26, halo=.12),
        dict(k=(7, -4), branches=1, len=.6, cut=1.0, w=.0013, amp=.20, halo=.14)])
    vein = vein / np.sqrt(1 + (blurw(vein, .0117 * N) / .24) ** 2)                                                            # no dark knots: they would show the repeat
    cloud = ss(-1.5, 2.2, .92 * F(cs, 2.0, .34, 3.2, 1.5) + .22 * F(cs + 1, .5, .06, 3.0, 2.2)); feather = ss(-.6, 2.4, F(4803, .30, .012, 2.2, 4.0)); wisp = ss(.5, 1.0, 1 - np.abs(F(4804, .7, .02, 2.8, 3.0)) * 1.7) * ss(-.2, 1.4, F(4805, 1.1, .3, 3, 2))
    grey = np.clip(.72 * cloud + .22 * smoke + .20 * feather + .16 * wisp, 0, 1.3)
    col = np.ones((N, N, 3), f32) * rgb('#f3f0ea'); col = mix(col, rgb('#bcb9bb'), (grey * .62)[..., None])   # the greys lean a touch to violet: under warm light they then read as grey, not green
    och = np.clip(blurw(vein, .0059 * N) * 2.4, 0, 1) * ss(.9, 2.1, F(4806, .8, .10, 2.8, 1.5)); col = mix(col, col * np.array([.99, .94, .86], f32), (och * .55)[..., None])
    col = mix(col, rgb('#77757a'), (vein * .92)[..., None]); col *= (1 + .005 * F(4807, .03, .003, 1.0))[..., None]
    a = level(flat_low(down(col.astype(f32), M, M), S, .24, .60), (232, 229, 220)); return a if M < 1024 else put('marble', quiet_border(a), q=90)
def marbleDark():
    N, S = 1024, 2.0; t = math.atan2(-1, 1); F = lambda sd, a, b, be=2., an=1.: field(N, N, (S, S), sd, a, b, be, an, t)
    vein, smoke = marble_layers(N, S, 7200, [
        dict(k=(2, 3), branches=3, len=1.3, cut=-.1, w=.0024, amp=.66, halo=.16, smoke=.5),
        dict(k=(6, 5), branches=3, len=.7, cut=.25, w=.0015, amp=.44, halo=.12, smoke=.2),
        dict(k=(13, 11), branches=2, len=.4, cut=.5, w=.0012, amp=.34, halo=.10),
        dict(k=(9, 2), branches=1, len=.45, cut=.7, w=.0012, amp=.26, halo=.10)], split=.26)
    cl = ss(-1.4, 1.8, .7 * F(7801, .7, .05, 2.8, 2.0) + .4 * F(7802, .25, .01, 2.2, 3.0))
    col = mix(rgb('#313134'), rgb('#48484b'), cl[..., None]); col = mix(col, rgb('#6d6d70'), np.clip(smoke * .32, 0, .6)[..., None]); col = mix(col, rgb('#d3d1cb'), (vein * .85)[..., None])
    return put('marbleDark', flat_low(down(col.astype(f32), 512, 512), S, .16, .7), q=84)


# ---------------------------------------------------------------- the leather of the books
def cells(N, n, seed, relax=2, jit=.45):
    """loose cells that tile: the way to the nearest border, in tiles; the way to the cell's middle; which cell"""
    from scipy.spatial import cKDTree
    r = np.random.default_rng(seed); g = (np.arange(n) + .5) / n; p = (np.stack(np.meshgrid(g, g), -1).reshape(-1, 2) + r.uniform(-jit, jit, (n * n, 2)) / n) % 1
    q = (np.stack(np.meshgrid(np.arange(N), np.arange(N)), -1).reshape(-1, 2) + .5) / N; near = lambda d: d - np.round(d)
    for _ in range(relax): i = cKDTree(p, boxsize=1).query(q[::3])[1]; d = near(q[::3] - p[i]); c = np.maximum(np.bincount(i, minlength=len(p)), 1); p = (p + np.stack([np.bincount(i, d[:, k], len(p)) for k in (0, 1)], -1) / c[:, None]) % 1
    d, i = cKDTree(p, boxsize=1).query(q, k=2); ab = near(p[i[:, 1]] - p[i[:, 0]]); L = np.linalg.norm(ab, axis=1) + 1e-9
    e = L / 2 - (near(q - p[i[:, 0]]) * ab).sum(1) / L; return e.reshape(N, N).astype(f32), d[:, 0].reshape(N, N).astype(f32), i[:, 0].reshape(N, N)
def leather():
    """Fine calf: small soft pebbles, each a little higher or lower, a net of finer creases between them, longer folds here and there, and pores.
    512 px = 0.12 m, tiles both ways. Grey = height (0.15 is one deviation); look.js works out the slopes when it loads, so the picture stays small."""
    N, S = 1024, .12; mm = S * 1000; F = lambda sd, a, b, be=2.: field(N, N, (S, S), sd, a, b, be); r = np.random.default_rng(5); y, x = np.mgrid[0:N, 0:N].astype(f32)
    def warp(z, a, l0, l1, sd): return cv2.remap(np.pad(z.astype(f32), 96, 'wrap'), x + 96 + a * F(sd, l0, l1, 2.6) / mm * N, y + 96 + a * F(sd + 1, l0, l1, 2.6) / mm * N, cv2.INTER_LINEAR)
    e1, d1, i1 = cells(N, 72, 11, 1, .5); e2, _, i2 = cells(N, 140, 12, 1, .5); e3, _, _ = cells(N, 17, 13, 1, .5); h1, h2 = r.normal(0, 1, 72 * 72).astype(f32)[i1], r.normal(0, 1, 140 * 140).astype(f32)[i2]      # cells of 1.7, 0.86 and 7 mm
    amp = np.clip(.84 + .22 * F(3, .04, .008, 2.2), .40, 1.35); z1 = (1 - np.exp(-(e1 * mm / .28) ** 1.15)) * (1 + .16 * h1) - .06 * (d1 * mm) ** 2; z2 = (1 - np.exp(-(e2 * mm / .16) ** 1.1)) * (1 + .16 * h2)
    fold = np.exp(-(e3 * mm / .34) ** 1.3) * np.clip(F(6, .03, .006, 2.0) * .8 + .10, 0, 1); pores = np.zeros((N, N), f32)
    for px, py in r.uniform(0, N, (int(18 * (mm / 10) ** 2), 2)):
        rad, dark = r.uniform(.15, .26) / mm * N, float(r.uniform(.5, 1))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -4 < px + ox < N + 4 and -4 < py + oy < N + 4: cv2.circle(pores, (int((px + ox) * 16), int((py + oy) * 16)), int(rad * 16), dark, -1, cv2.LINE_AA, 4)
    z = warp(.70 * z1 * amp + .28 * z2 * (1.25 - .35 * amp), .9, .05, .010, 21) - .55 * warp(fold, 1.5, .05, .008, 31) - .75 * blurw(pores, .8) + .04 * F(4, .004, .0009, 1.0) + .06 * F(5, .03, .007, 2.4)
    z = down(blurw(z.astype(f32), .8), 512, 512); z = z - blurw(z, 34); z = (z - z.mean()) / z.std(); return put('leather', np.clip(.5 + z * .150, 0, 1).astype(f32), q=72, dither=False)


# ---------------------------------------------------------------- runner
def runner():
    K = 2; W, H = 512 * K, 1024 * K; S = (3.1, 1.55); F = lambda sd, a, b, be=2., an=1., ang=0.: field(H, W, S, sd, a, b, be, an, ang)
    Yp, Xp = np.mgrid[0:H, 0:W].astype(f32); Xp = (Xp + .5) / K + .26 * F(61, .05, .006, 1.6) + .30 * F(68, .5, .08, 2.6); Yp = (Yp + .5) / K + .26 * F(62, .05, .006, 1.6) + .30 * F(69, .5, .08, 2.6)
    d = np.minimum(Xp, 512 - Xp); e = .7; bar = lambda a, b: np.clip((d - a) / e + .5, 0, 1) * np.clip((b - d) / e + .5, 0, 1); T = lambda v: np.clip(v / e + .5, 0, 1)
    ox, deep, light, gold, cream = rgb('#582123'), rgb('#381518'), rgb('#692e2e'), rgb('#ad9059'), rgb('#cfc1a1')
    col = np.ones((H, W, 3), f32) * ox; pt = lambda c, m, a=1.0: mix(col, c, (np.clip(m, 0, 1) * a)[..., None])
    # field: diamond trellis with small medallions, tone on tone
    P = 128.0; fw = (512 - 2 * 74) / 3; u = (Xp - 74) / fw; v = Yp / P; a = np.abs(((u + v) % 1) - .5) ; b = np.abs(((u - v) % 1) - .5); ln = np.minimum(.5 - a, .5 - b) * 90
    col = pt(light, T(2.1 - np.abs(ln - 5.5)), .55); col = pt(light, T(1.0 - np.abs(ln)), .8)
    cu = ((u + .5) % 1 - .5) * fw; cv = ((v + .5) % 1 - .5) * P; cu2 = (u % 1 - .5) * fw; cv2_ = (v % 1 - .5) * P
    def rose(x, y, R, n, c1, c2, c3):
        nonlocal col
        r = np.hypot(x, y); th = np.arctan2(y, x); col = pt(deep, T(R * 1.16 * (.86 + .14 * np.cos(n * th)) - r), .75); col = pt(c1, T(R * (.80 + .20 * np.cos(n * th)) - r), .9); col = pt(deep, T(R * .60 * (.80 + .20 * np.cos(n * th)) - r), .85); col = pt(c2, T(R * .42 * (.75 + .25 * np.cos(n * th)) - r), .9); col = pt(c3, T(R * .16 - r), .9)
    g1, g2 = mix(ox, gold, .46), mix(ox, gold, .62)
    for (x, y) in ((cu, cv2_), (cu2, cv)): rose(x, y, 21, 8, mix(ox, light, .9), g1, g2)
    for (x, y) in ((cu, cv), (cu2, cv2_)): rose(x, y, 8, 4, g1, deep, g2)
    # border
    col = pt(deep, bar(0, 74)); col = pt(ox, bar(0, 7)); col = pt(gold, bar(9, 12)); col = pt(cream, bar(15, 16.6)); col = pt(cream, bar(56.5, 58.2)); col = pt(gold, bar(61, 64)); col = pt(gold, bar(70, 71.4), .7)
    q = 32.0; mid = 36.0; t = (Yp / q) % 1; vv = (t - .5) * q; s = np.sin(PI2 * Yp / (2 * q)) * 9.0
    vine = np.abs(d - mid - s) / np.sqrt(1 + (9.0 * math.pi / q * np.cos(PI2 * Yp / (2 * q))) ** 2); col = pt(gold, T(1.25 - vine), .85)
    sg = np.where((np.floor(Yp / q).astype(int) % 2) == 0, -1, 1); fx, fy = d - (mid + sg * 6.5), vv; r = np.hypot(fx, fy); th = np.arctan2(fy, fx)
    col = pt(deep, T(9.4 * (.82 + .18 * np.cos(6 * th)) - r)); col = pt(cream, T(8.0 * (.74 + .26 * np.cos(6 * th)) - r), .95); col = pt(ox, T(3.6 - r)); col = pt(gold, T(1.7 - r))
    lx, ly = d - (mid - sg * 12.5), vv; lf = 1 - (np.abs(ly) / 7.5) ** 1.6 - (np.abs(lx) / 3.1) ** 1.5; col = pt(mix(deep, gold, .55), T(lf * 3))
    # wool: dye lots, knots, pile, wear
    ab = F(63, 1.2, .03, 1.6, 30); col *= (1 + .035 * ab)[..., None]; wear = np.exp(-((Xp - 256) / 105) ** 2) * ss(-1.2, 1.4, F(64, .9, .05, 2.4, 2.5, math.pi / 2))
    col = mix(col, mix(col, rgb('#79483f'), .34), (wear * .5)[..., None]); pile = .62 * F(65, .020, .0045, .6, 1.8, math.pi / 2) + .5 * F(66, .09, .012, 1.6) + .35 * F(67, .0095, .0042, 0)
    col *= (1 + .085 * pile)[..., None]; col *= (1 - .10 * np.exp(-d / 3))[..., None]
    return put('runner', down(col, 512, 1024), q=86)


def carpet():
    """Drab, purely functional grey carpet of public buildings: low loop pile in rows, heathered yarn, no pattern. 512 px = 0.96 m, tiles both ways."""
    K = 3; N = 512 * K; S = .96; F = lambda sd, a, b, be=2., an=1., ang=0.: field(N, N, (S, S), sd, a, b, be, an, ang)
    Yp, Xp = np.mgrid[0:N, 0:N].astype(f32); rows, loops = 192, 128                          # rows 5 mm apart, a loop every 7.5 mm along the row
    v = (Yp + .5) / N * rows; r = np.floor(v).astype(int) % rows; rng = np.random.default_rng(1207)
    off = rng.random(rows).astype(f32)[r]; u = ((Xp + .5) / N * loops + off + .10 * F(811, .03, .006, 1.2)) % loops; l = np.floor(u).astype(int) % loops
    du = (u % 1 - .5) * 2; dv = (v % 1 - .5) * 2; z = np.sqrt(np.clip(1 - .86 * du * du - .80 * dv * dv, 0, 1))      # the round of every loop
    tone = rng.normal(0, 1, (rows, loops)).astype(f32); yarn = tone[r, l]; run = np.repeat(rng.normal(0, 1, (rows, loops // 4)).astype(f32), 4, 1)[r, l]     # the yarn changes tone every few loops
    base, dark, lite, blue = rgb('#83827e'), rgb('#5d5c59'), rgb('#a9a7a1'), rgb('#767d84'); pick = rng.random((rows, loops)).astype(f32)[r, l]
    col = np.ones((N, N, 3), f32) * base; col = mix(col, dark, ((pick < .13) * .55)[..., None]); col = mix(col, lite, (((pick > .13) & (pick < .25)) * .55)[..., None]); col = mix(col, blue, (((pick > .25) & (pick < .38)) * .5)[..., None])
    col *= (1 + .055 * yarn + .035 * run + .018 * F(812, .45, .05, 2.2))[..., None]; col *= (.52 + .56 * z)[..., None]; col *= (1 + .05 * F(813, .006, .0018, .4))[..., None]
    out = down(col, 512, 512); return put('carpet', level(out, np.array([126, 125, 121], f32)), q=84)


# ---------------------------------------------------------------- small helpers for the shader
def weave():
    N, n = 512, 48; F = lambda sd, a, b, be=2., an=1., ang=0.: field(N, N, (.12, .12), sd, a, b, be, an, ang)
    Y, X = np.mgrid[0:N, 0:N].astype(f32) / N * n; X = X + .10 * F(81, .04, .004, 2, 3, math.pi / 2); Y = Y + .10 * F(82, .04, .004, 2, 3); r = np.random.default_rng(8)
    tw, tf = r.normal(1, .10, n), r.normal(1, .10, n); iw, jf = np.floor(X).astype(int) % n, np.floor(Y).astype(int) % n; u, v = X % 1 - .5, Y % 1 - .5; over = (iw + jf) % 2 * 2 - 1
    warp = np.sqrt(np.clip(1 - (u / (.47 * tw[iw])) ** 2, 0, 1)) * .8 + .55 * over * np.cos(math.pi * v); weft = np.sqrt(np.clip(1 - (v / (.47 * tf[jf])) ** 2, 0, 1)) * .8 - .55 * over * np.cos(math.pi * u)
    z = np.maximum(warp, weft); top = np.where(warp > weft, tw[iw], tf[jf]); z = blurw(z.astype(f32), 1.1) + .10 * F(83, .006, .0012, 1); z = down(z, 256, 256); gx, gy = grad(z); g = np.stack([-gx, gy], -1) * .42; g -= g.mean((0, 1)); g = np.clip(g, -.45, .45)
    sh = down(np.clip(.5 + .33 * blurw(np.maximum(warp, weft).astype(f32), 1.0) + .5 * (top - 1).astype(f32), 0, 1), 256, 256); sh = np.clip((sh - sh.mean()) * 1.0 + .78, .2, 1)
    return put('weave', np.dstack([.502 + g, sh]).astype(f32), lossless=True)
def noise():
    F = lambda sd, a, b, be: field(256, 256, (1, 1), sd, a, b, be); ch = [F(91, .5, .10, 2.6), F(92, .14, .035, 2.0), F(93, .045, .014, 1.2), F(94, .016, .008, .4)]
    return put('noise', np.dstack([np.clip(.5 + c * .17, .02, 1) for c in ch]), lossless=True)
def blue():
    n = 64; r = np.random.default_rng(1); yy, xx = np.mgrid[0:n, 0:n]; dx = np.minimum(xx, n - xx); dy = np.minimum(yy, n - yy); G = np.exp(-(dx ** 2 + dy ** 2) / (2 * 1.9 ** 2)); roll = lambda p: np.roll(np.roll(G, p // n, 0), p % n, 1).reshape(-1)
    pat = np.zeros(n * n, bool); pat[r.choice(n * n, n * n // 10, replace=False)] = True; E = sum(roll(p) for p in np.flatnonzero(pat)) + r.random(n * n) * 1e-6
    while True:
        a = np.where(pat, E, -1e9).argmax(); pat[a] = False; E -= roll(a); b = np.where(pat, 1e9, E).argmin(); pat[b] = True; E += roll(b)
        if a == b: break
    rank = np.zeros(n * n, int); m = pat.sum(); P, e = pat.copy(), E.copy()
    for i in range(m - 1, -1, -1): a = np.where(P, e, -1e9).argmax(); P[a] = False; e -= roll(a); rank[a] = i
    P, e = pat.copy(), E.copy()
    for i in range(m, n * n): b = np.where(P, 1e9, e).argmin(); P[b] = True; e += roll(b); rank[b] = i
    return put('blue', (rank.reshape(n, n) * 256 // (n * n)).astype(np.uint8), png=True)


# ---------------------------------------------------------------- rooms and outer walls
def wood():
    """walnut strip floor: ten boards of 12 cm across 1.2 m, grain along v, one end joint per board; every board is cut from another place in the log"""
    N, S, nb = 2048, 1.2, 10; up = math.pi / 2; F = lambda sd, a, b, be=2., an=1.: field(N, N, (S, S), sd, a, b, be, an, up); r = np.random.default_rng(31)
    big, mid, streak, pore, flame, fine = F(31, 1.0, .16, 3.2, 3.6), F(32, .25, .03, 2.6, 7.0), F(33, .05, .003, 1.5, 22), F(34, .0050, .0012, .3, 13), F(35, .35, .04, 2.4, 2.2), F(36, .012, .002, .8, 9)
    col = np.zeros((N, N, 3), f32); row = np.arange(N); xs = (np.arange(N) + .5) / N * nb
    for i in range(nb):
        c = np.flatnonzero(np.floor(xs) == i); u = (xs[c] - i)[None, :]; ej = int(r.integers(N)); along = ((row - ej) % N)[:, None]; ox, oy = r.integers(N, size=2); K = r.uniform(-70, 70)
        iy = (along + oy) % N; ix = (c[None, :] + ox + (along / N * K).astype(int)) % N; g = lambda z: z[iy, ix]
        rings, bend, ctr = r.uniform(3, 8), r.uniform(.5, 1.6), r.uniform(-.4, 1.4); f = rings * np.sqrt((u - ctr) ** 2 + .13 + .11 * np.cos(PI2 * along / N + r.uniform(0, 6))) + bend * g(big) * .55 + .16 * g(mid); q = f - np.floor(f)
        ring = ss(0, .80, q) ** 1.6 * (1 - ss(.90, 1.0, q)); t = .36 + r.normal(0, .07) + .24 * (ring - .35) + .10 * g(streak) + .06 * g(flame) + .03 * g(fine)
        b = mix(rgb('#8a664a'), rgb('#38251a'), np.clip(t, 0, 1)[..., None]); b = b * (1 + r.normal(0, .035)) * np.array([1, 1 + r.normal(0, .012), 1 + r.normal(0, .03)], f32)
        b = mix(b, rgb('#1d120b'), (ss(1.35, 2.3, g(pore)) * (.30 + .55 * (1 - ring)) * .62)[..., None]); b = b * (1 + .05 * ss(.6, 2.2, g(flame)))[..., None]
        e = np.minimum(u, 1 - u) * S / nb * 1000; je = np.minimum(along, N - along) / N * S * 1000; e = np.minimum(e, je) + .15 * g(fine); b = b * (1 - .72 * (1 - ss(.35, 1.15, e)) - .10 * np.exp(-(e - .8).clip(0) / 1.6))[..., None]; col[:, c] = b
    return put('wood', down(col, 512, 512), q=88)
def tiles():
    K = 4; N = 512 * K; n = 10; r = np.random.default_rng(44); F = lambda sd, a, b, be=2.: field(N, N, (1, 1), sd, a, b, be); Y, X = np.mgrid[0:N, 0:N].astype(f32); X = (X + .5) / N * n; Y = (Y + .5) / N * n
    i, j = X.astype(int) % n, Y.astype(int) % n; u, v = X % 1, Y % 1; wob = .0035 * F(41, .06, .01); e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * 100 + wob * 100; gr = 1.4; m = ss(gr - .4, gr + .5, e)      # e in mm from the joint line
    tone = r.normal(0, .019, (n, n))[j, i]; hue = r.normal(0, .5, (n, n))[j, i]; pool = F(42, .12, .02, 2.6); col = np.ones((N, N, 3), f32) * rgb('#eeeeed') * (1 + .55 * tone + .006 * pool)[..., None]
    col = mix(col, col * np.array([.988, .990, .990], f32), ss(-1, 1, hue)[..., None]); col *= (1 - .07 * np.exp(-(e - gr).clip(0) / 1.6))[..., None]; spec = ss(3.4, 4.2, F(43, .02, .004, .5)); col *= (1 - .18 * spec)[..., None]
    gc = rgb('#b9b9b7') * (1 + .035 * F(45, .02, .003, .6) + .03 * F(46, .4, .05, 2))[..., None]; col = mix(gc, col, m[..., None]); a = put('tiles', down(col, 512, 512), q=84)
    tx, ty = r.normal(0, .020, (n, n))[j, i], r.normal(0, .020, (n, n))[j, i]; z = -.0014 * np.exp(-(e - gr).clip(0) / 2.4) - .0016 * (1 - m) + (tx * (u - .5) + ty * (v - .5)) * .1 * m + .00034 * F(48, .13, .05, 3) * m + .00005 * F(47, .035, .012, 2) * m
    put('tilesN', normal(down(z.astype(f32), 512, 512), 1.0, .8), lossless=True); return a
def hexa():
    K = 4; N = 512 * K; S = .8; nx, ny = 24, 28; r = np.random.default_rng(55); F = lambda sd, a, b, be=2.: field(N, N, (S, S), sd, a, b, be); Y, X = np.mgrid[0:N, 0:N].astype(f32); X = (X + .5) / N * nx; Y = (Y + .5) / N * ny; sy = math.sqrt(3) / 2
    best = np.full((N, N), 9., f32); sec = best.copy(); idx = np.zeros((N, N), int); j0 = np.floor(Y).astype(int)
    for dj in (-1, 0, 1, 2):
        j = j0 + dj; off = .5 * (j % 2); i0 = np.floor(X - off).astype(int)
        for di in (0, 1):
            i = i0 + di; dd = np.hypot(X - off - i, (Y - j) * sy).astype(f32); nb = dd < best; sec = np.where(nb, best, np.minimum(sec, dd)); idx = np.where(nb, (j % ny) * nx + i % nx, idx); best = np.where(nb, dd, best)
    e = (sec ** 2 - best ** 2) / 2 / 1.0 * (S / nx * 1000); m = ss(.55, 1.15, e + .12 * F(51, .02, .003))             # mm from the middle of the joint
    jj, ii = idx // nx, idx % nx; dark = ((jj % 4 == 0) & (ii % 4 == 0)) | ((jj % 4 == 2) & (ii % 4 == 2)); tn = r.normal(0, .020, nx * ny)[idx]; hu = r.random(nx * ny)[idx]
    vein = 1 - np.abs(F(52, .14, .01, 2.4)); vm = ss(.72, 1.0, vein) * ss(-.2, 1.4, r.normal(0, 1, nx * ny)[idx]); white = mix(rgb('#ece9e2'), rgb('#e3dfd5'), hu[..., None]) * (1 + tn + .012 * F(53, .06, .006))[..., None]; white = mix(white, rgb('#b9bbbd'), (vm * .4)[..., None])
    dk = mix(rgb('#5a636c'), rgb('#474f59'), hu[..., None]) * (1 + tn * 2 + .05 * F(54, .05, .005))[..., None]; col = np.where(dark[..., None], dk, white); col = col * (1 - .07 * np.exp(-(e - 1).clip(0) / .8))[..., None]
    gc = rgb('#b3ac9d') * (1 + .05 * F(56, .02, .002, .6) + .05 * F(57, .5, .05))[..., None]; return put('hex', down(mix(gc, col, m[..., None]).astype(f32), 512, 512), q=84)
def plasterN():
    F = lambda sd, a, b, be=2., an=1., ang=0.: field(512, 512, (1.5, 1.5), sd, a, b, be, an, ang); z = .0024 * F(71, .6, .09, 3.0, 1.4, .5) + .00075 * F(72, .14, .024, 2.6, 2.4, -.4) + .00010 * F(73, .03, .012, 1.2)
    return put('plasterN', normal(down(z, 256, 256), 1.5, 1.0), lossless=True)
def brassN():
    N, S = 1024, .4; r = np.random.default_rng(77); z = np.zeros((N * 3, N * 3), f32)
    for k in range(5200):
        x, y = r.uniform(N * .8, N * 2.2, 2); a = r.normal(0, .55) if r.random() < .6 else r.uniform(0, math.pi); L = r.exponential(95) + 16; bend = r.normal(0, .12); p = np.array([[x + t * L * math.cos(a + bend * t), y + t * L * math.sin(a + bend * t)] for t in np.linspace(-.5, .5, 7)]); d = float(r.choice([.35, .5, .8, 1.3], p=[.4, .35, .2, .05]))
        o = np.zeros(1) if k < 0 else None; cv2.polylines(z, [np.round(p * 16).astype(np.int32)], False, float(z[int(y), int(x)] - d), 1 if d < 1 else 2, cv2.LINE_AA, 4)
    t = np.zeros((N, N), f32)
    for a in range(3):
        for b in range(3): t = np.minimum(t, z[a * N:(a + 1) * N, b * N:(b + 1) * N])
    t = blurw(t, 1.0) * 2.2e-4 + 4.5e-4 * field(N, N, (S, S), 78, .13, .03, 3.0); return put('brassN', normal(down(t, 256, 256), S, 1.0), lossless=True)


# ---------------------------------------------------------------- put it together
ALL = dict(marble=marble, marbleDark=marbleDark, carpet=carpet, leather=leather, weave=weave, noise=noise, tiles=tiles, plasterN=plasterN, brassN=brassN)
NAMES = ['marble', 'marbleDark', 'carpet', 'leather', 'weave', 'noise', 'tiles', 'tilesN', 'plasterN', 'brassN']
def assemble():
    o, tot = [], 0
    for n in NAMES:
        p = next((OUT / f'{n}.{e}' for e in ('webp', 'png') if (OUT / f'{n}.{e}').exists()), None)
        if not p: print('  missing', n); continue
        b = base64.b64encode(p.read_bytes()).decode(); tot += len(b); o.append(f"  {n}: 'data:image/{p.suffix[1:]};base64,{b}'")
    (ROOT / 'src' / 'art-img.js').write_text('// Surface pictures. Generated by tools/textures.py, do not edit by hand.\nconst ART_IMG = {\n' + ',\n'.join(o) + '\n};\n')
    print(f'src/art-img.js: {tot / 1024 / 1024:.2f} MB of base64 in {len(o)} pictures')
if __name__ == '__main__':
    A = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--check' in sys.argv: sys.path.insert(0, str(ROOT / 'tools')); import textures_check; textures_check.main(A or NAMES); sys.exit()
    for n in (A or ALL):
        t = time.time(); ALL['tiles' if n == 'tilesN' else n](); print(f'  {n} {time.time() - t:.1f} s')
    assemble()
