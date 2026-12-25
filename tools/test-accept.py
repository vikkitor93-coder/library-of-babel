#!/usr/bin/env python3
"""gh-test.py accept refuses a wrong tree and another page. Run: tools/test-accept.py (sends nothing, writes no pass)."""
import importlib.util, pathlib, sys, contextlib, io
HERE = pathlib.Path(__file__).resolve().parent; sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('gh', HERE / 'gh-test.py'); g = importlib.util.module_from_spec(spec); spec.loader.exec_module(g)
bad = 0
def ok(name, c):
    global bad; print(('PASS ' if c else 'FAIL ') + name); bad += not c

lines = ['ok   ui  3s', 'ok   speed  3s', 'ok   pop-big  3s', 'ok   freeze-short 1s', 'FAIL run  3s', 'ok   run 3s', '?    fall 3s failed beside',
         'ok   lens 3s as the released page does on this machine: x', 'ok   world 3s as the released page does on this machine: x']
ok('only plain ok entries, no timing entry, no failed one', g.passed(lines) == ['ui', 'world'])

head = g.git('rev-parse', 'HEAD'); tree = g.files_of(g.ROOT, head)
ok('the same tree differs in nothing', tree and g.differ(tree, dict(tree)) == [])
for p in ('src/physics.js', 'test/bottom.js', 'tools/tests.txt', 'build.py'):
    ok('another %s is seen' % p, g.differ(dict(tree, **{p: '0' * 40}), tree) == [p])
ok('a file too many is seen', g.differ(dict(tree, **{'src/x.js': '0' * 40}), tree) == ['src/x.js'])

# accept() itself, with GitHub and the build stood in for: what is tested is the refusing
g.git_real = g.git
def quiet_git(*a, **k):
    if a[0] == 'status': return ''
    if k.get('cwd') == g.PUB: k['cwd'] = g.ROOT
    return g.git_real(*a, **k)
g.git = quiet_git; g.run_lines = lambda sha: ('run-address', lines); wrote = []
g.write = lambda *a: wrote.append(a) or 0
real_files = g.files_of
def run():
    out = io.StringIO()
    with contextlib.redirect_stdout(out): code = g.accept(head)
    return code, out.getvalue()
g.files_of = lambda repo, rev: dict(real_files(g.ROOT, rev), **({'src/physics.js': '0' * 40} if repo == g.PUB else {}))
code, text = run(); ok('a wrong tree is refused, nothing written', code == 1 and 'not this one' in text and not wrote)
g.files_of = lambda repo, rev: real_files(g.ROOT, rev)
g.servers_of = lambda k, d: 'x'
g.built = lambda d: (None, None, None, 'page-of-' + d.name)
code, text = run(); ok('another page md5 is refused, nothing written', code == 1 and 'another page' in text and not wrote)
g.servers_of = lambda k, d: 'x'
g.built = lambda d: (None, None, None, 'one-page')
code, text = run(); ok('the same tree and page are taken', code == 0 and len(wrote) == 1)
k = g.check_of(g.ROOT)
for f, reads in (('door.js', True), ('door-worker.js', True), ('mp.js', True), ('gif-gallery.js', True), ('paint-share.js', True), ('share.js', True), ('lod.js', False), ('pop.js', False), ('railjump.js', False), ('address.js', False)):
    if (g.ROOT / 'test' / f).exists(): ok('the servers are %sin the key of %s' % ('' if reads else 'not ', f), k.uses_servers(g.ROOT / 'test' / f) == reads)
import os, tempfile
sv = importlib.util.spec_from_file_location('gh2', HERE / 'gh-test.py'); h = importlib.util.module_from_spec(sv); sv.loader.exec_module(h)
with tempfile.TemporaryDirectory() as t, contextlib.redirect_stdout(io.StringIO()):
    ok_dir = h.check_of(h.ROOT).CACHE == h.ROOT.parent / '.test-cache' or 'TEST_CACHE' in os.environ
    os.environ['TEST_CACHE'] = t; n = h.write(k, None, None, 'no-such-page', ['lod', 'door'], 'u', False, 'other-servers'); files = [p.read_text() for p in pathlib.Path(t).iterdir()]
ok('passes are written into the cache beside the repositories, a server test run against other servers is not', ok_dir and n == 1 and files == ['lod passed on GitHub, run u\n'])
sys.exit(1 if bad else 0)
