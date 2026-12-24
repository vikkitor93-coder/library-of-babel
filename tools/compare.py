# Side-by-side pictures: old look left, new look right.   python3 tools/compare.py out.jpg "Title" view [view ...] [--h 1500]
import os, sys
from PIL import Image, ImageDraw, ImageFont
A = sys.argv[1:]; H = 1500
if '--h' in A: i = A.index('--h'); H = int(A[i + 1]); del A[i:i + 2]
new = 'shots/after'
if '--new' in A: i = A.index('--new'); new = A[i + 1]; del A[i:i + 2]
out, title, views = A[0], A[1], A[2:]
def font(size, name='Oswald'):
    import glob
    for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', f'{name}*.ttf')) + ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try: return ImageFont.truetype(p, size)
        except Exception: pass
    return ImageFont.load_default()
pad, gap, head = 28, 10, 118
pairs = []
for v in views:
    a = Image.open(f'shots/before/{v}.png').convert('RGB'); b = Image.open(f'{new}/{v}.png').convert('RGB')
    if b.size != a.size: b = b.resize(a.size, Image.LANCZOS)
    w = round(a.width * H / a.height); pairs.append((a.resize((w, H), Image.LANCZOS), b.resize((w, H), Image.LANCZOS)))
W = pad * 2 + sum(a.width + b.width + gap for a, b in pairs) + pad * (len(pairs) - 1)
im = Image.new('RGB', (W, H + head + pad), (18, 17, 16)); d = ImageDraw.Draw(im); x = pad
d.text((pad, 14), title, font=font(46), fill=(244, 238, 223))
for a, b in pairs:
    im.paste(a, (x, head)); im.paste(b, (x + a.width + gap, head))
    d.text((x, head - 40), 'BEFORE', font=font(26), fill=(150, 145, 135)); d.text((x + a.width + gap, head - 40), 'NOW', font=font(26), fill=(201, 160, 99))
    x += a.width + b.width + gap + pad
im.save(out, quality=90, subsampling=0); print(out, im.size)
