# contact sheet:  python3 tools/sheet.py out.jpg height img1 img2 ...
import sys
from PIL import Image
out, h = sys.argv[1], int(sys.argv[2]); ims = [Image.open(p).convert('RGB') for p in sys.argv[3:]]
ims = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
W = sum(i.width for i in ims) + 8 * (len(ims) - 1); s = Image.new('RGB', (W, h), (20, 20, 20)); x = 0
for i in ims: s.paste(i, (x, 0)); x += i.width + 8
s.save(out, quality=88)
