# Joins src/ into one self-contained page.   python3 build.py [out.html]
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent; src = root / 'src'
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'index.html'
rd = lambda n: (src / n).read_text() if (src / n).exists() else ''
app = rd('app.js')
for tag, names in {
  'WORLD': ['faces.js', 'look.js', 'world.js', 'world-far.js', 'safe.js'], 'EDITOR': ['editor.js'], 'PHYSICS': ['edges.js', 'physics.js'], 'INTERACT': ['interact.js', 'carry.js'],
  'NPC': ['people-mesh.js', 'people-geo.js', 'npc.js'], 'PLAY': ['play.js'], 'BOOKS': ['books.js', 'front.js'], 'MAP': ['map.js']}.items():
    app = app.replace('/*@' + tag + '*/', '\n'.join(rd(n) for n in names))
# the front page stands before three.js has been asked for: its books and its shelf come first
parts = {'FRONT': ('<script>', '(function () {\n' + '\n'.join(rd(n) for n in ['front-type.js', 'front-books.js', 'front-life.js', 'front-page.js']) + '\n})();\n'), 'MATH': ('<script id="mathsrc">', rd('math.js')), 'WORKER': ('<script type="text/plain" id="wsrc">', rd('worker.js')),
  'SEGMENT': ('<script>', '\n'.join(rd(n) for n in ['geo.js', 'gallery-geo.js', 'props.js', 'tpl-gallery.js', 'tpl-rest.js', 'segment.js'])),
  'APP': ('<script>', app)}
html = rd('shell.html')
art = rd('art-img.js') + '\n' + rd('art-gi.js')   # generated: textures (tools/textures.py) and baked light (bake/run.sh)
if art.strip(): html = html.replace('<!--APP-->', '<script>\n' + art + '</script>\n<!--APP-->')
html = html.replace('/*@FRONTCSS*/', rd('front.css')).replace('/*@FONTS*/', rd('fonts.css') + rd('front-font.css'))   # generated: embedded fonts (tools/fonts.py, tools/slipfont.py)
for k, (tag, body) in parts.items():
    assert '</script' not in body, k
    html = html.replace('<!--' + k + '-->', tag + '\n' + body + '</script>')
out.parent.mkdir(parents=True, exist_ok=True); out.write_text(html); print(out.name, round(len(html) / 1024), 'KB')
# syntax check of every inline script (a mistake here would otherwise show up as a page that never loads)
import subprocess, re, tempfile, os
bad = 0
for i, m in enumerate(re.finditer(r'<script(?![^>]*text/plain)(?![^>]*src=)[^>]*>(.*?)</script>', html, re.S)):
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as f: f.write(m.group(1))
    r = subprocess.run(['node', '--check', f.name], capture_output=True, text=True); os.unlink(f.name)
    if r.returncode: bad = 1; print('SYNTAX ERROR in script', i, '\n' + '\n'.join(r.stderr.split('\n')[1:5]))
sys.exit(bad)
