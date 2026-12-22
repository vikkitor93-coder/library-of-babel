# Makes src/front-font.css: the handwriting on the slips of the front page (Caveat, SIL Open Font License 1.1), one weight, only the letters needed.
#   python3 tools/slipfont.py [Caveat.ttf]      (downloads the font when no file is given; needs fonttools and brotli)
import base64, io, pathlib, sys, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
root = pathlib.Path(__file__).resolve().parent.parent
URL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/caveat/Caveat%5Bwght%5D.ttf'
raw = pathlib.Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(URL).read()
text = ''.join(chr(i) for i in range(32, 127)) + '\u2013\u2018\u2019\u201c\u201d\u2026' + 'ÄÖÜäöüßéèáíóúýÞþðæÆøåñç'
f = TTFont(io.BytesIO(raw)); o = subset.Options(); o.hinting = False; o.desubroutinize = True; o.layout_features = []; o.name_IDs = [1, 2, 13, 14]; o.notdef_outline = True
s = subset.Subsetter(o); s.populate(text=text); s.subset(f); b = io.BytesIO(); f.save(b); b.seek(0)
f = instancer.instantiateVariableFont(TTFont(b), {'wght': 600}); f.flavor = 'woff2'; b = io.BytesIO(); f.save(b); z = base64.b64encode(b.getvalue()).decode()
(root / 'src/front-font.css').write_text("/* made by tools/slipfont.py: Caveat 600 (SIL Open Font License 1.1) */\n@font-face{font-family:'Slip';font-style:normal;font-weight:600;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}\n" % z)
print('src/front-font.css %.1f KB' % (len(z) / 1024))
