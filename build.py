# Joins src/ into self-contained pages.
#   python3 build.py [out.html]                                   the one-file page (to run inside the Claude app, and for tests), with the texts of the real series inside
#   python3 build.py --site [dir] [--repo owner/name] [--cdn]     the two pages for GitHub Pages, by default into docs/. The public one is in parts (split_site below); with --cdn it is one file:
#   --live <address> (either form): the server for others in the lobby (lobby-mp.js). Default as for --store
#   --store <address> (either form): the online store for shares that make no short line (share.js), and for the lobby's gallery. By default the real one
#                                                                 for --site, none for the one-file page
#                                                                 dir/index.html (public, built without any dev code: the first screen), dir/a and dir/vendor (the rest of it,
#                                                                 each file with its content in its name), dir/sw.js and dir/version.json (keep.js: the game kept on the device),
#                                                                 dir/dev/index.html (the site owner's), three.js and the licences.
#                                                                 Only files fit to be public are written there.
#   --number <n>    the number of this version (tools/release.sh counts them), only in sw.js and version.json. --keep-off: the emergency switch, every device takes its kept copy away
# Dev-only code stands between /*@dev*/ and /*@/dev*/ (HTML: <!--@dev--> and <!--@/dev-->); the public page leaves it out.
import base64, hashlib, pathlib, sys, re, subprocess, tempfile, os, json, shutil
root = pathlib.Path(__file__).resolve().parent; src = root / 'src'; vendor = root / 'vendor' / 'three'

VOICE_NOTICE = """

The Listen button. It reads with the phone's own voice. None of what follows is inside the page: it is fetched from these places only when someone chooses to download a voice.

  Kitten TTS nano 0.8 by KittenML, Apache 2.0, https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8
  phonemizer.js 1.2.1 by Xenova (the sounds of words for Kitten), stated Apache 2.0, https://github.com/xenova/phonemizer.js ; it has eSpeak NG (GPL 3.0 or later) inside
  Piper voices, https://huggingface.co/rhasspy/piper-voices : Joe and Thorsten CC0, LJ public domain.
  Salka (Icelandic), trained on Talromur (Reykjavik University), CC BY 4.0, https://repository.clarin.is/repository/xmlui/handle/20.500.12537/312
  eSpeak NG (the sounds of words), GPL 3.0 or later, https://github.com/espeak-ng/espeak-ng , also built for browsers as @diffusionstudio/piper-wasm 1.0.0
  ONNX Runtime Web 1.22.0 and 1.31.1, MIT, https://github.com/microsoft/onnxruntime
"""
DICT_NOTICE = """

The dictionaries. The page itself holds no words: small files are fetched, one or two at a time, from the game's own repository on GitHub (or from jsDelivr, which reads the same files) when someone looks a word up or opens a dictionary.

  Wiktionary, English edition and Simple English edition, by their many contributors, Creative Commons Attribution-ShareAlike 4.0 (and the GNU Free Documentation License), https://en.wiktionary.org , https://simple.wiktionary.org . Shortened. The data and the dictionary volumes of the game are under the same licence, https://creativecommons.org/licenses/by-sa/4.0/
  taken from the machine-readable copy at https://kaikki.org , made with wiktextract (Tatu Ylonen: Wiktextract: Wiktionary as Machine-Readable Structured Data, LREC 2022, pp. 1317-1325)
  wordfreq by Robyn Speer (which words are common), data Creative Commons Attribution-ShareAlike 4.0, https://github.com/rspeer/wordfreq
  The Intercontinental Dictionary Series, edited by Mary Ritchie Key and Bernard Comrie, 2023, Creative Commons Attribution 4.0, https://ids.clld.org (some words of Guarani, Mapudungun, Aymara, Hausa, Tongan)
  World Loanword Database, edited by Martin Haspelmath and Uri Tadmor, 2009, Creative Commons Attribution 4.0, https://wold.clld.org (some words of Mapudungun, Hausa, Malagasy)
"""
MAP_NOTICE = ('\n\nThe world map of the site owner\'s page comes from the store server: country shapes of Natural Earth 1:110m (public domain,\n'
              'https://www.naturalearthdata.com), by way of world-atlas (ISC licence, Copyright 2013-2019 Michael Bostock). Permission to use, copy,\n'
              'modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright\n'
              'notice and this permission notice appear in all copies. THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES.\n')

def notices():   # what a public copy of the page has to say about the things in it that are other people's
    return ('three.js r128 (3D engine), https://threejs.org\n\n' + (vendor / 'LICENSE').read_text().strip() + '\n\n\n' + (root / 'vendor' / 'fonts' / 'OFL.txt').read_text().strip() + '\n' + VOICE_NOTICE + DICT_NOTICE + MAP_NOTICE)

MARKS = [('/*@dev*/', '/*@/dev*/'), ('<!--@dev-->', '<!--@/dev-->')]
# what must never turn up in the public page: a sign that a piece of dev code has lost its marks
NOT_PUBLIC = ['@dev', '@/dev', 'api.github.com', 'babel.dev.', 'enterEditor', 'edSelfTests', 'selfTest', 'TransformControls', 'devbtn', 'devhud', 'id="dev"', 'id="edPanel"', 'NPCDev', 'BabelTests', 'setDev(', 'markLayer', 'publishSite']

def strip(text, name):
    for a, b in MARKS:
        marks = re.findall(re.escape(a) + '|' + re.escape(b), text)
        if marks != [a, b] * (len(marks) // 2): sys.exit('build: the dev marks in %s do not pair up' % name)
        text = re.sub(re.escape(a) + '.*?' + re.escape(b), '', text, flags=re.S)
    return text

def far_ver():   # the version of the far shaders: what a device remembers about them holds for this one (start.js)
    code = re.findall(r'(?m)^const (?:FAR_\w+|FTAB_FS) = [^`]*`([^`]*)`', (src / 'world-far.js').read_text())
    assert len(code) >= 6, 'build: the far shaders were not found in world-far.js'
    return hashlib.sha1(''.join(re.sub(r'//.*|\s', '', c) for c in code).encode()).hexdigest()[:10]

def series_inline():   # the texts of the real series, packed, for the one-file page: { 'oz-1': '<base64>', ... }. Data at the very end, so the front page does not wait for a megabyte
    z = {f.stem: base64.b64encode(f.read_bytes()).decode() for f in sorted((src / 'series').glob('*.z'))}
    return '<script type="application/json" id="serz">%s</script>\n' % json.dumps(z)

# ---------- the public page in parts ----------
# index.html holds the first screen and stands by itself. The engine, the game and its pictures are files of their own, asked for once the first screen is up (keep.js), so a browser keeps them, and the
# compiled script with them, from one visit to the next. Each has its content in its name: a page and its parts always belong together.
# sw.js (the store on the device) and version.json (which version is out) are written from the finished page.
def split_site(html, d, art, code, number, keep):
    h10 = lambda b: hashlib.sha256(b).hexdigest()[:10]
    def put(folder, name, text):
        b = text.encode(); f = '%s/%s.%s.js' % (folder, name, h10(b)); (d / folder).mkdir(parents=True, exist_ok=True)
        for old in (d / folder).glob(name + '.??????????.js'): old.unlink()
        (d / f).write_bytes(b); return f
    engine = '\n;\n'.join((vendor / n).read_text() for n in ('three.min.js', 'OrbitControls.js', 'Reflector.js')); parts = [put('vendor', 'three', engine), put('a', 'game', code), put('a', 'art', art)]
    html = html.replace('<!--PARTS-->', '<script>BabelKeep.load(%s, %s);</script>' % (json.dumps(parts[:2]), json.dumps(parts[2])))
    ver = h10(html.encode()); assert html.count('@VER@') == 1; html = html.replace('@VER@', ver)
    (d / 'index.html').write_text(html); files = [[n, len(b), hashlib.sha256(b).hexdigest()[:32]] for n, b in [('./', html.encode())] + [(f, (d / f).read_bytes()) for f in parts]]
    s = (src / 'sw.js').read_text()
    for a, b in (('@VER@', ver), ('@NO@', str(number)), ('@KEEP@', 'yes' if keep else 'no'), ('@FILES@', json.dumps(files))): assert s.count(a) == 1, a; s = s.replace(a, b)
    (d / 'sw.js').write_text(s); (d / 'version.json').write_text(json.dumps({'v': ver, 'no': number, 'keep': keep}) + '\n')
    return html, parts

def build(kind, out, repo='', local_three=None, series_base='', store='', live='', number=0, keep=True):
    def rd(n):
        if not (src / n).exists(): return ''
        t = (src / n).read_text()
        return strip(t, n) if kind == 'site' else t
    split = kind == 'site' and local_three is not None   # the public page in parts
    stubs = {'editor.js': 'const ed = { on: false }; function edRender() { }'} if kind == 'site' else {}
    extra = ['publish.js'] if kind == 'dev' else []
    app = rd('app.js')
    for tag, names in {
      'WORLD': ['foot.js', 'faces.js', 'look.js', 'shade.js', 'world.js', 'world-far.js', 'safe.js', 'ahead.js', 'start.js', 'good.js', 'speed.js', 'far-check.js', 'time.js'], 'EDITOR': ['editor.js'] + extra + (['lobby-bake.js', 'lobby-edit.js', 'lobby-show.js'] if kind != 'site' else []), 'PHYSICS': ['edges.js', 'physics.js'], 'INTERACT': ['interact.js', 'carry.js', 'ragbook.js', 'ragdraw.js'],
      'NPC': ['people-mesh.js', 'people-geo.js', 'page-text.js', 'npc.js', 'npc-acts.js', 'npc-throw.js', 'npc-far.js'], 'PLAY': ['play.js', 'notes.js', 'sound.js', 'fall-fast.js'], 'BOOKS': ['voice.js', 'letterpic.js', 'wholebook.js', 'books.js', 'front.js', 'search.js', 'word.js', 'export.js', 'mybooks.js', 'realbooks.js', 'dict-app.js', 'numbers.js', 'share-app.js', 'paint.js', 'letterpic-ui.js', 'paint-import.js', 'flipbook.js', 'gif-import.js', 'gal.js', 'dropfile.js', 'ruleboard.js', 'found.js', 'profile.js', 'names-app.js', 'coll-app.js', 'keep-app.js', 'lobby-draw.js', 'lobby-wall.js', 'lobby-sharp.js', 'lobby-body.js', 'lobby-people.js', 'lobby-look.js', 'lobby.js', 'lobby-move.js', 'lobby-mirror.js', 'lobby-mp.js', 'friends.js', 'lobby-say.js', 'hang.js', 'pinch.js', 'first-app.js'], 'MAP': ['map.js', 'ledger.js', 'ledger-pages.js', 'ledger-hand.js', 'immersive.js', 'visits.js', 'guide-data.js', 'guide.js', 'guide-steps.js', 'menu.js']}.items():
        app = app.replace('/*@' + tag + '*/', '\n'.join(stubs.get(n) or rd(n) for n in names))
    # the front page stands before three.js has been asked for: its books and its shelf come first
    parts = {'STORE': ('<script>', 'window.BABEL_BUILD = %s;\n' % json.dumps({'kind': kind, 'repo': repo, 'series': series_base, 'store': store, 'live': live, 'farVer': far_ver(), **({'ver': '@VER@'} if split else {})}) + rd('keys.js') + (rd('keep.js') if split else '') + rd('store.js')),
      'FRONT': ('<script>', '(function () {\n' + '\n'.join(rd(n) for n in ['front-type.js', 'front-books.js']) + '\n' + (rd('series-data.js') or 'const FRONT_SERIES = [];\n') + '\n'.join(rd(n) for n in ['front-life.js', 'ownletters.js', 'dict-data.js' if (src / 'dict-data.js').exists() else 'dict-sample.js', 'dict-book.js', 'dict.js', 'front-page.js', 'share-model.js', 'share.js', 'babelfile.js', 'coll.js', 'first.js']) + '\n})();\n'), 'MATH': ('<script id="mathsrc">', rd('math.js')), 'WORKER': ('<script type="text/plain" id="wsrc">', rd('rows-math.js') + rd('worker.js')),
      'SEGMENT': ('<script>', '\n'.join(rd(n) for n in ['geo.js', 'gallery-geo.js', 'props.js', 'tpl-gallery.js', 'tpl-rest.js', 'segment.js', 'lobby-geo.js'])),
      'APP': ('<script>', app)}
    html = rd('shell.html')
    link = ''
    if kind != 'app':   # the hosted pages carry the notices inside and link to them from the foot of the menu
        link = '<p class="small" style="text-align:center"><a href="%slicences.txt" target="_blank" rel="noopener" style="color:inherit">Licences</a></p>' % ('../' if kind == 'dev' else '')
        note = re.sub(r'(?m)^-+\n', '', notices()); assert '-->' not in note
        html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!--\n' + note + '-->', 1); assert note in html
    html = html.replace('<!--LICENCES-->', link)
    if local_three is not None:   # the hosted pages carry their own three.js instead of asking two other sites for it
        html, n = re.subn(r'<script src="https://(?:cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)/[^"]*/([\w.]+\.js)"></script>', lambda m: '<script src="%svendor/%s"></script>' % (local_three, m.group(1)), html)
        if not n: sys.exit('build: the three.js tags were not found in shell.html')
    if kind == 'site': html = re.sub(r'<script src="[^"]*/TransformControls\.js"></script>\n', '', html)   # only the editor moves things about
    if kind == 'dev': html = html.replace('<title>', '<meta name="robots" content="noindex">\n<title>DEV: ', 1)
    html = html.replace('/*@FRONTCSS*/', '/*@FRONTCSS*/' + rd('lobby.css'))
    art = rd('art-img.js') + '\n' + rd('art-gi.js') + rd('lobby-gi.js')   # generated: textures (tools/textures.py) and baked light (bake/run.sh)
    if split: html = html.replace('<!--SEGMENT-->', '').replace('<!--APP-->', '<!--PARTS-->'); html, n = re.subn(r'<script src="vendor/[^"]+"></script>\n', '', html); assert n == 3, 'build: three.js tags'
    elif art.strip(): html = html.replace('<!--APP-->', '<script>\n' + art + '</script>\n<!--APP-->')
    html = html.replace('/*@FRONTCSS*/', rd('front.css') + rd('first.css') + rd('paint.css') + rd('letterpic.css') + rd('search.css') + rd('word.css') + rd('guide.css') + rd('menu.css')).replace('/*@FONTS*/', rd('fonts.css') + rd('front-font.css'))   # generated: embedded fonts (tools/fonts.py, tools/slipfont.py)
    for k, (tag, body) in parts.items():
        assert '</script' not in body, k
        html = html.replace('<!--' + k + '-->', tag + '\n' + body + '</script>')
    pics = {f.stem: 'data:image/webp;base64,' + base64.b64encode(f.read_bytes()).decode() for f in sorted((src / 'first').glob('*.webp'))}   # the pictures of the first screen: after its script, so that it stands before they are read
    html = html.replace('<!--FIRSTPICS-->', '<script>FP.pics(%s)</script>' % json.dumps(pics))
    if kind == 'app': i = html.rindex('</body>'); html = html[:i] + series_inline() + html[i:]   # the last one: a script writes pages of its own
    if split: code = parts['SEGMENT'][1] + '\n' + parts['APP'][1]
    if kind == 'site':
        left = [w for w in NOT_PUBLIC if w in html or split and w in code]
        if left: sys.exit('build: dev code is still in the public page: ' + ', '.join(left))
    out.parent.mkdir(parents=True, exist_ok=True); own = []
    if split: html, names = split_site(html, out.parent, art, code, number, keep); own = [(out.parent / f).read_text() for f in names[1:] + ['sw.js']]
    out.write_text(html); print(out.name if kind == 'app' else str(out), round(len(html) / 1024), 'KB' + (' and ' + ', '.join('%s %d KB' % (f, (out.parent / f).stat().st_size / 1024) for f in names) if split else ''))
    # syntax check of every inline script (a mistake here would otherwise show up as a page that never loads)
    bad = 0
    for i, code in enumerate([m.group(1) for m in re.finditer(r'<script(?![^>]*text/plain)(?![^>]*application/json)(?![^>]*src=)[^>]*>(.*?)</script>', html, re.S)] + own):
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as f: f.write(code)
        r = subprocess.run(['node', '--check', f.name], capture_output=True, text=True); os.unlink(f.name)
        if r.returncode: bad = 1; print('SYNTAX ERROR in script', i, '\n' + '\n'.join(r.stderr.split('\n')[1:5]))
    return bad

STORE = 'https://babel-share.vikkitor93.workers.dev'      # the store of shares and of the gallery (n-store): the hosted pages use it, the one-file page has none. Tests name a stand-in, or none: --store ''
LIVE = 'wss://babel-live.vikkitor93.workers.dev/ws'   # others in the lobby (lobby-mp.js; the server takes the public page's address only): the hosted pages use it
A = sys.argv[1:]
def take(flag, default=None):
    if flag not in A: return default
    i = A.index(flag); v = A[i + 1]; del A[i:i + 2]; return v
repo = take('--repo', ''); store = take('--store', STORE if A[:1] == ['--site'] or '--site' in A else ''); cdn = '--cdn' in A
live = take('--live', LIVE if '--site' in A else ''); number = int(take('--number', '0')); keep = '--keep-off' not in A
if not keep: A.remove('--keep-off')
if cdn: A.remove('--cdn')
if A[:1] == ['--site']:
    d = pathlib.Path(A[1]).resolve() if len(A) > 1 else root / 'docs'
    bad = build('site', d / 'index.html', repo, None if cdn else '', 'series/', store, live, number, keep) | build('dev', d / 'dev' / 'index.html', repo, None if cdn else '../', '../series/', store, live)
    if (src / 'series').exists(): shutil.copytree(src / 'series', d / 'series', ignore=shutil.ignore_patterns('*.json'), dirs_exist_ok=True)   # the texts of the real series, one small file for each volume (public domain)
    (d / '.nojekyll').write_text('')   # tells GitHub Pages to put the files online as they are: nothing is built there
    if not cdn: shutil.copytree(vendor, d / 'vendor', dirs_exist_ok=True)
    (d / 'licences.txt').write_text(notices())
    sys.exit(bad)
sys.exit(build('app', pathlib.Path(A[0]) if A else root / 'index.html', repo, store=store, live=live))
