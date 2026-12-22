# puts every picture of a folder on one sheet:  python3 tools/sheet2.py <folder> [width of one picture]
import sys, glob, os
from PIL import Image
d = sys.argv[1]; w = int(sys.argv[2]) if len(sys.argv) > 2 else 412
fs = [f for f in sorted(glob.glob(d + '/*.png'), key=os.path.getmtime)]; ims = []
for f in fs: im = Image.open(f).convert('RGB'); k = w / min(im.size); ims.append(im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS))
x = y = h = 0; at = []; W = max(5 * (w + 10), max(i.width for i in ims) + 10)
for im in ims:
    if x + im.width > W: x = 0; y += h + 10; h = 0
    at.append((x, y)); x += im.width + 10; h = max(h, im.height)
S = Image.new('RGB', (W, y + h), (90, 90, 90)); [S.paste(i, a) for i, a in zip(ims, at)]; S.save(d + '/_sheet.jpg', quality=88); print(d + '/_sheet.jpg', S.size)
