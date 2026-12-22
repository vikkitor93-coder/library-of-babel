# Makes src/fonts.css: the three typefaces of the place, cut down to the characters the page uses, as woff2 inside the page.
#   python3 tools/fonts.py            (needs npm for the download, fonttools and brotli)
# Oswald: signs and the interface. Cinzel: engraved marble. Xanh Mono: every printed page. All three are under the SIL Open Font License.
import base64, io, pathlib, subprocess, tarfile, tempfile
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
root = pathlib.Path(__file__).resolve().parent.parent; src = root / 'src'
FACES = [  # family, npm package, file inside it, weight range kept, style
  ('Oswald', '@fontsource-variable/oswald', 'oswald-latin-wght-normal.woff2', (300, 600), 'normal'),
  ('Cinzel', '@fontsource-variable/cinzel', 'cinzel-latin-wght-normal.woff2', (400, 700), 'normal'),
  ('Xanh Mono', '@fontsource/xanh-mono', 'xanh-mono-latin-400-normal.woff2', None, 'normal'),
  ('Xanh Mono', '@fontsource/xanh-mono', 'xanh-mono-latin-400-italic.woff2', None, 'italic')]
used = {c for p in list(src.glob('*.js')) + list(src.glob('*.html')) if not p.name.startswith('art-') for c in p.read_text() if ord(c) > 126}
text = ''.join(chr(i) for i in range(32, 127)) + ''.join(sorted(used)) + '\u00a0\u2013\u2018\u2019\u201c\u201d\u2026\u00d7\u2212\u2248\u00b7\u00b0'
out, total = [], 0
with tempfile.TemporaryDirectory() as tmp:
    for pkg in sorted({f[1] for f in FACES}):
        subprocess.run(['npm', 'pack', '--silent', '--pack-destination', tmp, pkg], check=True, stdout=subprocess.DEVNULL)
    packs = {}
    for t in pathlib.Path(tmp).glob('*.tgz'):
        with tarfile.open(t) as z:
            for m in z.getmembers():
                if m.name.endswith('.woff2'): packs[pathlib.Path(m.name).name] = z.extractfile(m).read()
    for family, pkg, file, rng, style in FACES:
        font = TTFont(io.BytesIO(packs[file]))
        o = subset.Options(); o.flavor = 'woff2'; o.hinting = False; o.desubroutinize = True; o.layout_features = ['kern', 'liga', 'lnum', 'tnum', 'ccmp', 'locl', 'mark']; o.name_IDs = [1, 2, 13, 14]; o.notdef_outline = True
        s = subset.Subsetter(o); s.populate(text=text); s.subset(font)
        if rng: buf = io.BytesIO(); font.flavor = None; font.save(buf); buf.seek(0); font = instancer.instantiateVariableFont(TTFont(buf), {'wght': rng})  # cut the characters first, then the weights
        cmap = font.getBestCmap(); buf = io.BytesIO(); font.flavor = 'woff2'; font.save(buf); b = base64.b64encode(buf.getvalue()).decode(); total += len(b)
        missing = ''.join(c for c in sorted(set(text)) if ord(c) not in cmap)
        print(f'{family} {style}: {len(cmap)} characters, {len(b) / 1024:.1f} KB in the page', ('without ' + missing) if missing else '')
        out.append("@font-face{font-family:'%s';font-style:%s;font-weight:%s;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}" % (family, style, '%d %d' % rng if rng else '400', b))
(src / 'fonts.css').write_text('/* made by tools/fonts.py: Oswald, Cinzel and Xanh Mono (SIL Open Font License 1.1) */\n' + '\n'.join(out) + '\n')
print(f'src/fonts.css {(src / "fonts.css").stat().st_size / 1024:.1f} KB')
