# Check pictures for the light bake: volume A per direction, B slices, contact sheets of the rendered views.   python3 bake/check.py
import sys, pathlib, numpy as np
from PIL import Image, ImageDraw
O = pathlib.Path(__file__).resolve().parent / 'out'
def label(im, t): d = ImageDraw.Draw(im); d.rectangle([0, 0, 8 + 7 * len(t), 13], fill=(0, 0, 0)); d.text((3, 1), t, fill=(255, 255, 255)); return im
A = np.fromfile(O / 'A.u8', np.uint8).reshape(5, 64, 96, 3); show = lambda e: np.clip(255 * (np.clip(e, 0, None) / 1.6) ** (1 / 2.2), 0, 255).astype(np.uint8); lin = lambda q: (q / 255.0) ** 2 * 6
rows = []
for d, n in enumerate(['+y (faces up)', '-y (faces down)', '+w (faces the wall)', '-w (faces the chasm)', 'x']):
    im = Image.fromarray(show(lin(A[d][::-1].astype(float)))).resize((96 * 9, 64 * 5), Image.NEAREST); rows.append(label(im, 'A ' + n + '   left = chasm centre, right = wall; white = 1.6'))
s = Image.new('RGB', (864, 5 * 324)); [s.paste(r, (0, i * 324)) for i, r in enumerate(rows)]; s.save(O / 'A.png')
B = np.fromfile(O / 'B.u8', np.uint8).reshape(6, 40, 12, 16, 3)   # dir, w, y, x, group
cols = []
for g, gn in enumerate(['day', 'bedroom', 'other']):
    for d, n in [(2, '+y'), (3, '-y'), (0, '+x'), (5, '-w')]:
        for y in (1, 4): im = Image.fromarray(show(lin(B[d, ::-1, y, :, g].astype(float)))).resize((16 * 9, 40 * 9), Image.NEAREST).convert('RGB'); cols.append(label(im, f'{gn} {n} y{(y + .5) * 4.3 / 12:.1f}'))
s = Image.new('RGB', (8 * 148, 3 * 364)); [s.paste(c, ((i % 8) * 148, (i // 8) * 364)) for i, c in enumerate(cols)]; s.save(O / 'B.png')
R = np.fromfile(O / 'R.u8', np.uint8).reshape(2, 32, 160, 4); rows = []
for t, tn in enumerate(['floor', 'ceiling']):
    for g, gn in enumerate(['day relative to A (grey 0.5 = same)', 'hall lamp', 'stairs lamp', 'bedroom lamps']):
        a = R[t, :, :, g].astype(float); a = np.clip(a, 0, 255).astype(np.uint8) if g == 0 else show(lin(a) * 1.6); rows.append(label(Image.fromarray(a).resize((960, 192), Image.BILINEAR).convert('RGB'), f'R {tn}: {gn}   x -6 .. 10.6, top = railing'))
s = Image.new('RGB', (960, 8 * 196)); [s.paste(r, (0, i * 196)) for i, r in enumerate(rows)]; s.save(O / 'R.png')
for tag in ('', '_night'):
    ims = [(p.stem, Image.open(p)) for p in sorted(O.glob('view_*.ppm')) if p.stem.endswith('_night') == (tag != '')]
    if not ims: continue
    order = ['bedroom', 'underbed', 'bedroom2', 'bathroom', 'stairs', 'rest', 'restwide', 'start', 'corridor']; ims.sort(key=lambda q: order.index(q[0].replace('view_', '').replace('_night', '')))
    for part, i0 in (('a', 0), ('b', 3), ('c', 6)):
        g = ims[i0:i0 + 3]; s = Image.new('RGB', (len(g) * 416, 618)); [s.paste(label(im, n.replace('view_', '')), (i * 416, 0)) for i, (n, im) in enumerate(g)]; s.save(O / f'views{tag}_{part}.png')
for p in O.glob('view_*.ppm'): p.unlink()
