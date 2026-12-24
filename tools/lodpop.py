#!/usr/bin/env python3
# Finds pops in a film made by tools/lodrec.js: a small part of the picture that changes much more in one step than in the steps before and after it
# (normal motion changes a place about equally from step to step; something that switches on or off changes it once).
#   python3 tools/lodpop.py <dir> [--block 12] [--th 7] [--strip out.png] [--json]
# Prints the worst pops (frame, place, size in grey levels 0..255) and the share of steps with a pop above the threshold.
import sys, glob, json, numpy as np
from PIL import Image, ImageDraw
a = sys.argv[1:]; opt = lambda k, d: a[a.index('--' + k) + 1] if '--' + k in a else d
D = a[0]; B = int(opt('block', 12)); TH = float(opt('th', 7)); STRIP = opt('strip', None)
files = sorted(glob.glob(D + '/*.png'))
F = [np.asarray(Image.open(f).convert('L'), dtype=np.float32) for f in files]
h, w = F[0].shape; hb, wb = h // B, w // B
def blocks(x): return x[:hb * B, :wb * B].reshape(hb, B, wb, B).mean(axis=(1, 3))
# per step: mean absolute change in each block
d = [blocks(np.abs(F[i + 1] - F[i])) for i in range(len(F) - 1)]
pops = []
for i in range(1, len(d) - 1):
    spike = d[i] - np.maximum(d[i - 1], d[i + 1])      # only a change that stands out from its neighbours in time
    spike[:1, :] = 0; spike[-1:, :] = 0                 # edges of the picture: half blocks
    j = np.unravel_index(np.argmax(spike), spike.shape); v = float(spike[j])
    n = int((spike > TH).sum())
    pops.append((v, i, int(j[1] * B), int(j[0] * B), n))
pops.sort(reverse=True)
bad = [p for p in pops if p[0] > TH]
res = {'frames': len(F), 'steps': len(d), 'over': len(bad), 'share': round(len(bad) / max(1, len(pops)), 3), 'worst': [dict(v=round(p[0], 1), frame=p[1] + 1, x=p[2], y=p[3], blocks=p[4]) for p in pops[:8]]}
if '--json' in a: print(json.dumps(res))
else:
    print(f"{D}: {res['frames']} frames, {res['over']} steps with a pop over {TH} ({res['share'] * 100:.1f}%)")
    for p in res['worst']: print(f"  frame {p['frame']:4d}  at {p['x']:4d},{p['y']:4d}  {p['v']:6.1f} grey levels  {p['blocks']} blocks")
if STRIP:   # the worst few steps: before | after, the place marked
    rows = []
    for v, i, x, y, n in pops[:4]:
        im0 = Image.open(files[i]).convert('RGB'); im1 = Image.open(files[i + 1]).convert('RGB')
        for im in (im0, im1):
            g = ImageDraw.Draw(im); g.rectangle([x - 2, y - 2, x + B + 2, y + B + 2], outline=(255, 0, 0) if v > TH else (0, 160, 255), width=2); g.text((6, 6), f"{i}->{i + 1} {v:.0f}", fill=(255, 0, 0))
        rows.append((im0, im1))
    W0 = rows[0][0].width; out = Image.new('RGB', (W0 * 2 * len(rows) + 8 * len(rows), rows[0][0].height), (40, 40, 40))
    for k, (p, q) in enumerate(rows): out.paste(p, (k * (2 * W0 + 8), 0)); out.paste(q, (k * (2 * W0 + 8) + W0, 0))
    out.save(STRIP)
