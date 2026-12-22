"""Contact pictures for tools/textures.py (run it with --check). Nothing here goes into the page."""
import io, json, math, pathlib, sys
import numpy as np, cv2
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent; ART = ROOT / 'build' / 'art'; CHK = ART / 'check'; REF = pathlib.Path('/mnt/user-data/uploads/2dbb30b6-image.png')
f32 = np.float32
def load(n): p = next(ART / f'{n}.{e}' for e in ('webp', 'png') if (ART / f'{n}.{e}').exists()); return np.asarray(Image.open(p).convert('RGB')).astype(f32) / 255
def save(n, a): CHK.mkdir(parents=True, exist_ok=True); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(CHK / f'{n}.jpg', quality=92); print('  ', CHK / f'{n}.jpg')
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(f32)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055).astype(f32)
def sample(tex, u, v, lod):
    """bilinear lookup with wrap at a mip level (crude trilinear); u, v in tiles, v up"""
    pyr = tex; out = 0; l0 = np.clip(np.floor(lod), 0, len(pyr) - 1).astype(int); fr = np.clip(lod - l0, 0, 1)[..., None]
    def at(L):
        r = np.zeros(u.shape + (pyr[0].shape[2],), f32)
        for l in np.unique(L):
            m = L == l; t = pyr[l]; h, w = t.shape[:2]; x = (u[m] % 1) * w - .5; y = ((1 - v[m]) % 1) * h - .5; x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[:, None], (y - y0)[:, None]
            g = lambda yy, xx: t[yy % h, xx % w]; r[m] = (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy
        return r
    return at(l0) * (1 - fr) + at(np.minimum(l0 + 1, len(pyr) - 1)) * fr
def pyramid(t, n=10):
    p = [t]
    while len(p) < n and min(p[-1].shape[:2]) > 1: h, w = p[-1].shape[:2]; p.append(cv2.resize(p[-1], (max(1, w // 2), max(1, h // 2)), interpolation=cv2.INTER_AREA).reshape(max(1, h // 2), max(1, w // 2), -1))
    return p
def rays(W, H, pos, yaw, pitch, fov):
    """camera rays: x along the corridor, y up, z towards the wall (the wall is the plane z = 0, the camera has z > 0 = distance)"""
    f = H / 2 / math.tan(math.radians(fov) / 2); y, x = np.mgrid[0:H, 0:W].astype(f32); dx, dy, dz = (x + .5 - W / 2) / f, -(y + .5 - H / 2) / f, np.ones((H, W), f32)
    dy, dz = dy * math.cos(pitch) + dz * math.sin(pitch), dz * math.cos(pitch) - dy * math.sin(pitch); dx, dz = dx * math.cos(yaw) + dz * math.sin(yaw), dz * math.cos(yaw) - dx * math.sin(yaw); return dx, dy, dz, f
def wall_marble(W=900, H=900, pos=(0, 1.6, 2.2), yaw=1.0, pitch=.05, fov=60, name='marble', cover=3.2, panels=True, aa=2):
    W *= aa; H *= aa; dx, dy, dz, f = rays(W, H, pos, yaw, pitch, fov); t = np.where(dz > 1e-3, pos[2] / np.maximum(dz, 1e-3), 1e6); X, Y = pos[0] + dx * t, pos[1] + dy * t; P = pyramid(lin(load(name)))
    foot = t / f / np.maximum(dz, .02) ** .5 * P[0].shape[0] / cover; c = sample(P, X / cover, Y / cover, np.log2(np.maximum(foot, 1e-3)).clip(0, 9)); strip = 4.0
    E = .55 + .75 * np.exp(-np.abs(strip - Y) / 1.3) + .10 * np.clip(1 - Y / 2, 0, 1); c = c * E[..., None] * np.array([1, .95, .87], f32)
    if panels: j = np.minimum(np.abs((X + 100) % 1.6), 1.6 - (X + 100) % 1.6); c *= (1 - .45 * np.exp(-j / .006))[..., None]
    c = np.where(((Y > 4) | (Y < 0))[..., None], c * .55, c); c = np.where(t[..., None] > 300, .5, c); o = srgb(np.clip(c * 1.02, 0, 1)); return cv2.resize(o, (W // aa, H // aa), interpolation=cv2.INTER_AREA)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fitw(a, h): return cv2.resize(a, (round(a.shape[1] * h / a.shape[0]), h), interpolation=cv2.INTER_AREA)
def ref(x, y, w, h, out): im = np.asarray(Image.open(REF).convert('RGB')).astype(f32) / 255; return fitw(im[y:y + h, x:x + w], out)
def row(*a, h=900): a = [fitw(x, h) for x in a]; return np.concatenate(sum([[x, np.zeros((h, 6, 3), f32)] for x in a], [])[:-1], 1)
def main(names):
    for n in names:
        t = load(n); h, w = t.shape[:2]
        if n in ('marble', 'marbleDark'):
            save(n + '_3x3', cv2.resize(np.tile(t, (4, 4, 1)), (1200, 1200), interpolation=cv2.INTER_AREA)); save(n + '_11', t[:900, :900] if h > 900 else t)
            save(n + '_wall', row(wall_marble(800, 900, name=n, cover=3.2 if n == 'marble' else 2.0), wall_marble(800, 900, (0, 1.6, 1.0), .5, 0, 60, name=n, cover=3.2 if n == 'marble' else 2.0), ref(0, 100, 420, 420, 900)))
        else: z = 3; save(n, np.concatenate([cv2.resize(np.tile(t, (3, 3, 1)), (900, 900), interpolation=cv2.INTER_AREA), np.zeros((900, 8, 3), f32), cv2.resize(t, (900, 900), interpolation=cv2.INTER_CUBIC) if h < 900 else t[:900, :900]], 1))
