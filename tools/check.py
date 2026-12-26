#!/usr/bin/env python3
"""tools/check.sh quick [range]   what the changed files need (default range: main..HEAD, and what is not committed), plus smoke, comments, a short freeze check
tools/check.sh full              everything, once per release
tools/check.sh status            the lines of the run so far (for a short look while it runs)
  --dry  only say what would run     --no-cache  run again what has passed on the same page before     --jobs N  side by side (default: the cores)
  --shard i/N  one of N parts of the list, for runners side by side
  --baseline FILE  the released page: a timing test that fails is compared with it, not judged by limits from another machine
  --leave a,b  not these
  --only a,b  just these            --html FILE  test this built page instead of building one
The lists: tools/tests.txt, tools/test-map.txt. A pass is remembered by the md5 of the built pages and of the test, in .test-cache beside the repository (TEST_CACHE)."""
import os, re, subprocess, sys, time, hashlib, pathlib, concurrent.futures as cf, threading

ROOT = pathlib.Path(__file__).resolve().parent.parent; T = ROOT / 'tools'; OUT = ROOT / 'build' / 'check-logs'
CACHE = pathlib.Path(os.environ.get('TEST_CACHE') or ROOT.parent / '.test-cache')
FAILLINE = re.compile(r'^\s*(FAIL\b|not ok\b)|RUN FAILED|^CRASH\b|\b[1-9]\d* FAILED\b', re.M)

# timing tests that read the built page they are given, so that the released page can be run through them for comparison
COMPARE = {'freeze', 'freeze-short', 'turn', 'lobby-freeze', 'start', 'speed', 'lod', 'fallfast-timed', 'letterpic', 'lens', 'mp-first', 'sound', 'world'}   # times, and pixels drawn by another driver

def fails_of(text):
    """{name of a failed check: the first time in its line, in ms, or None}"""
    got = {}
    for l in text.split('\n'):
        m = re.match(r'\s*FAIL\s+(.*)', l)
        if m:
            name = re.split(r'\s{2,}| \(', m.group(1))[0]; ms = re.findall(r'(\d+) ms|"worst":(\d+)', l[l.find(name) + len(name):])
            got[name] = max(got.get(name) or 0, int(ms[0][0] or ms[0][1])) if ms else got.get(name)
    return got

def as_released(new, base):
    """every check that fails also fails on the released page, on this same machine, and no slower by half as much again"""
    n, b = fails_of(new), fails_of(base)
    return bool(n) and all(k in b and (v is None or b[k] is None or v <= b[k] * 1.5 + 100) for k, v in n.items())
TESTS = {}
for l in (T / 'tests.txt').read_text().split('\n'):
    if l.strip() and not l.startswith('#'): n, lane, secs, cmd = l.split(None, 3); TESTS[n] = (lane, int(secs), cmd)
TESTS = {n: v for n, v in TESTS.items() if (ROOT / re.search(r'test/[\w-]+\.js', v[2]).group(0)).exists()}   # a test may be listed before it has arrived
FULL = [n for n, v in TESTS.items() if v[0] != 'quick']

# ---------- a timing entry that fails: the new and the released page measured in turn, judged by the median of each check ----------
TIMING = {'freeze', 'freeze-short', 'turn', 'lobby-freeze', 'start', 'speed', 'lod', 'fallfast-timed'}   # of COMPARE, those that measure time
# the checks where less time is better: only these are compared by their times; every other one passes or fails as the released page's does
TIMED = re.compile(r'stands? still|no stop|within about|after reading|before the big shader')

def checks_of(text):
    """{name of a check: (passed, its time in ms or None)}; a name that comes twice: passed only if both did, the longer time"""
    got = {}
    for l in text.split('\n'):
        m = re.match(r'\s*(PASS|FAIL)\s+(.*)', l)
        if not m: continue
        rest = re.sub(r' \(\d+ ms\)', '', m.group(2)); name = re.split(r'\s{2,}| \(', rest)[0]; tail = rest[len(name):]
        # a time before a bracket of details is the check's own; "worst" in there is something else (the longest single step)
        v = re.search(r'longest stop (\d+)', tail) or re.match(r'\s+(\d+) \{', tail) or re.search(r'"worst":(\d+)', tail) or re.search(r'(\d+) ?ms\b', tail)
        v = int(v.group(1)) if v else None; ok = m.group(1) == 'PASS'
        if name in got: ok = ok and got[name][0]; v = max([x for x in (v, got[name][1]) if x is not None], default=None)
        got[name] = (ok, v)
    return got

def median(v):
    v = sorted(v); n = len(v)
    return v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2

def judge(name, news, rels):
    """one check over some runs of each page (each run: checks_of). (passed, the line with every number)"""
    n = [r[name] for r in news if name in r]; o = [r[name] for r in rels if name in r]
    nv = [v for _, v in n if v is not None]; ov = [v for _, v in o if v is not None]
    show = lambda l: '/'.join(map(str, l)) if l else '-'
    numbers = 'new %s, released %s' % (show(nv), show(ov)) + ('; medians %d and %d' % (median(nv), median(ov)) if nv and ov else '')
    over = lambda runs: sum(1 for ok, _ in runs if ok) * 2 <= len(runs)
    if len(n) * 2 <= len(news): return False, '%s: did not run on the new page (%s)' % (name, numbers)
    # the median is within the check's own limit exactly when more than half of the runs are
    if sum(1 for ok, _ in n if ok) * 2 > len(news): return True, '%s: within its limit (%s)' % (name, numbers)
    both = bool(o) and over(o); head = 'both over the limit: ' if both else 'new over the limit: '
    if nv and ov and TIMED.search(name):
        a, b = median(nv), median(ov); allow = b * 1.1
        if re.search(r'playing|walking', name): allow = min(allow, b + 50)
        return a <= allow, '%s: %snew %d, released %d (%s)' % (name, head, a, b, numbers)
    return both, '%s: %s(not compared by time; %s)' % (name, head, numbers)

def medians(first_fails, run_new, run_old):
    """new, released, new, released ...: three of each, five when a check is still worse. (passed, lines)"""
    news, rels, names = [], [], list(first_fails)
    def verdict():
        for r in news:
            names.extend(k for k, (ok, _) in r.items() if not ok and k not in names)
        return [judge(k, news, rels) for k in names]
    for rounds in (3, 2):
        for _ in range(rounds): news.append(checks_of(run_new(names))); rels.append(checks_of(run_old(names)))
        got = verdict()
        if all(ok for ok, _ in got): break
    return all(ok for ok, _ in got), ['%s  %s' % ('ok' if ok else 'WORSE', t) for ok, t in got]

def narrowed(name, cmd, names):
    """only the sizes and parts that the failing checks are about, where the test can be told"""
    sizes = [s for s in ('pc', 'tab', 'phone+') if any(k.startswith((s + ':', s + ', ')) for k in names)]
    if name == 'freeze' and sizes and all(k.startswith(('pc:', 'tab:', 'phone+:')) for k in names): return cmd + ' ' + ','.join(sizes)
    if name == 'lobby-freeze' and names:
        part = lambda k: 'chip' if 'slow chip' in k else 'cpu' if k.startswith('slow phone') else 'driver' if k.startswith(('pc:', 'tab:', 'phone+:')) else None
        parts = [part(k) for k in names]
        if all(parts): return 'ONLY=%s %s' % (','.join(dict.fromkeys(parts)), cmd)
    return cmd

def limit(name):
    """how long one test may take: three times its normal time, at least 3 and at most 10 minutes. One that hangs ends; the others go on."""
    if os.environ.get('TEST_TIMEOUT'): return int(os.environ['TEST_TIMEOUT'])
    return min(600, max(180, 3 * TESTS[name][1]))

def expand(name):
    got = [n for n in FULL if n == name or n.startswith(name + '-')]
    if not got and name != '-': sys.exit('check: tools/test-map.txt names a test that is not in tools/tests.txt: ' + name)
    return got

def git(*a): return subprocess.run(['git', '-C', str(ROOT)] + list(a), capture_output=True, text=True, check=True).stdout

def changed(rng):
    if '..' not in rng: rng += '..HEAD'
    files = set(git('diff', '--name-only', rng).split('\n')) | set(git('diff', '--name-only', 'HEAD').split('\n')) | set(git('ls-files', '--others', '--exclude-standard').split('\n'))
    return sorted(f for f in files if f)

def select(files):
    MAP = []
    for l in (T / 'test-map.txt').read_text().split('\n'):
        if l.strip() and not l.startswith('#'): pat, names = l.rsplit(' : ', 1); MAP.append((re.compile(pat.strip()), names.split()))
    pick, why = [], []
    for f in files:
        names = []
        m = re.match(r'test/([\w-]+)\.js$', f)
        own = [n for n, v in TESTS.items() if m and ('test/%s.js' % m.group(1)) in v[2] and v[0] != 'quick']
        if own: names = own
        else:
            hit = [ns for p, ns in MAP if p.search(f)]
            names = [x for ns in hit for x in ns] if hit else ['full']
        got = FULL if 'full' in names else [t for x in names for t in (expand(x) if x not in TESTS else [x]) if x != '-']
        why.append('  %s -> %s' % (f, 'everything' + ('' if 'full' in names else '') if got == FULL else ' '.join(got) or 'nothing more'))
        pick += got
    return list(dict.fromkeys(pick)), why

def md5(*parts):
    h = hashlib.md5()
    for p in parts: h.update(p if isinstance(p, bytes) else str(p).encode()); h.update(b'\0')
    return h.hexdigest()

def tree_hash(d):
    d = pathlib.Path(d)
    return md5(*[x for f in sorted(d.rglob('*')) if f.is_file() and 'node_modules' not in f.parts for x in (f.relative_to(d), f.read_bytes())]) if d.is_dir() else (md5(d.read_bytes()) if d.is_file() else '-')

# a test that loads a server's file: by the environment's names for them, or by their paths in test/places.js
SERVER_USE = re.compile(r"places(?:\.js)?['\"]\)\s*\.\s*(?:worker|gifWorker|live|oldLive)\b|\b(?:WORKER|STORE_WORKER|LIVE_JS)\b|servers/(?:share|live)/")

def uses_servers(test):
    """whether this test file, or a helper it requires (places.js itself only names the paths), loads a server file"""
    seen, todo = set(), [pathlib.Path(test)]
    while todo:
        f = todo.pop()
        if f in seen or not f.is_file() or f.name == 'places.js': continue
        seen.add(f); text = f.read_text(errors='replace')
        if SERVER_USE.search(text): return True
        todo += [f.parent / m for m in re.findall(r"require\(['\"]\./([\w-]+\.js)['\"]\)", text)]
    return False

def build(html):
    b = ROOT / 'build'; b.mkdir(exist_ok=True)
    if not html:
        html = b / 'index.html'
        r = subprocess.run(['python3', 'build.py', str(html)], cwd=ROOT, capture_output=True, text=True)
        if r.returncode: print(r.stdout + r.stderr); sys.exit('check: the build failed')
    r = subprocess.run(['python3', 'build.py', '--site', str(b / 'check-site'), '--store', '', '--live', ''], cwd=ROOT, capture_output=True, text=True)
    if r.returncode: print(r.stdout + r.stderr); sys.exit('check: the site build failed')
    return pathlib.Path(html).resolve(), b / 'check-site' / 'index.html'

lock = threading.Lock()
def say(line):
    with lock:
        print(line, flush=True)
        with open(OUT / 'summary.txt', 'a') as f: f.write(line + '\n')

def one(name, html, site, key, lane, cmd=None):
    log = OUT / (name + '.log'); cmd = cmd or TESTS[name][2]; env = dict(os.environ, HTML=str(html), SITE=str(site), NODE_OPTIONS=(os.environ.get('NODE_OPTIONS', '') + ' --require=' + str(ROOT / 'test' / 'offline.js')).strip())
    inner = 'S=$(date +%%s); env %s; c=$?; echo "@secs $(($(date +%%s)-S))"; exit $c' % re.sub(r'((?:^|\s)[A-Z_]+=\S+\s+)*node ', lambda m: m.group(0).replace('node ', 'timeout -k 10 %d nice node ' % limit(name)), cmd, count=1)
    argv = ['bash', '-c', inner] if lane == 'node' or os.environ.get('NO_LOCK') else [str(T / 'locked.sh'), 'bash', '-c', inner]
    env['LANE'] = lane
    for _ in range(12):
        with open(log, 'w') as f: c = subprocess.run(argv, cwd=ROOT, env=env, stdout=f, stderr=subprocess.STDOUT).returncode
        if c != 75: break   # 75: the queue gave up waiting: join it again
    text = log.read_text(errors='replace'); secs = (re.findall(r'@secs (\d+)', text) or ['?'])[-1]
    bad = FAILLINE.search(text)
    good = c == 0 and not bad
    late = c in (124, 137)   # ended by timeout
    first = '' if good else ' | '.join([l.strip()[:150] for l in text.split('\n') if FAILLINE.search(l)][:2]) or 'exit %d' % c
    if late: first = 'TOO LONG, stopped after %d s%s' % (limit(name), (': ' + first) if FAILLINE.search(text) else '')
    if good and key: CACHE.mkdir(parents=True, exist_ok=True); (CACHE / key).write_text('%s %ss %s\n' % (name, secs, time.strftime('%Y-%m-%d %H:%M')))
    return good, secs, first

def servers_now():
    """The store's and the lobby's server as they are public now (not as a clone beside this one last checked them out). Set WORKER etc. to test others."""
    pub = ROOT.parent / 'library-of-babel'; out = ROOT / 'build' / 'public-servers'
    if not (pub / '.git').exists(): return   # a runner: the repository's own servers/
    def g(*a, **k): return subprocess.run(['git', '-C', str(pub)] + list(a), capture_output=True, timeout=30, **k)
    try:
        sha = (g('ls-remote', 'origin', 'refs/heads/main').stdout.decode().split() or ['HEAD'])[0]
        if g('cat-file', '-e', sha + '^{commit}').returncode: g('fetch', '-q', 'origin', 'main')
    except subprocess.TimeoutExpired: sha = 'HEAD'
    tar = g('archive', sha, 'servers')
    if tar.returncode: return
    out.mkdir(parents=True, exist_ok=True); subprocess.run(['tar', '-x', '-C', str(out)], input=tar.stdout, check=True)
    for k, f in [('WORKER', 'share/worker.js'), ('STORE_WORKER', 'share/worker.js'), ('LIVE_JS', 'live/live.js')]:
        if not os.environ.get(k) and (out / 'servers' / f).exists(): os.environ[k] = str(out / 'servers' / f)

def main():
    a = sys.argv[1:]
    def take(f, d=None):
        if f not in a: return d
        i = a.index(f); v = a[i + 1]; del a[i:i + 2]; return v
    def flag(f):
        if f in a: a.remove(f); return True
        return False
    dry, nocache = flag('--dry'), flag('--no-cache')
    jobs = int(take('--jobs', os.cpu_count())); only = take('--only'); html = take('--html'); shard = take('--shard'); baseline = take('--baseline'); leave = (take('--leave') or '').split(',')
    mode = a[0] if a else ''
    if mode == 'status':
        p = OUT / 'summary.txt'; print(p.read_text() if p.exists() else 'no run yet'); return 0
    if mode == 'list':
        for n in FULL: print(n, TESTS[n][0])
        return 0
    if mode == 'full': names, why = list(FULL), []
    elif mode == 'quick':
        files = changed(a[1] if len(a) > 1 else 'main'); names, why = select(files)
        always = ['comments', 'smoke'] + ([] if 'freeze' in names else ['freeze-short'])
        names = list(dict.fromkeys(always + names))
    else: print(__doc__); return 2
    if only: names = [n for x in only.split(',') for n in ([x] if x in TESTS else expand(x))]; why = []
    if shard:   # the longest first, each into the part with the least in it: the same parts on every runner
        i, n = map(int, shard.split('/')); bins = [[0, []] for _ in range(n)]
        for t in sorted(names, key=lambda t: (-TESTS[t][1], t)): b = min(bins, key=lambda b: b[0]); b[0] += TESTS[t][1] + 10; b[1].append(t)
        names = [t for t in names if t in bins[i - 1][1]]; print('part %s: %s' % (shard, ' '.join(names)))
    names = [n for n in names if n not in leave]
    for w in why: print(w)
    if dry:
        for lane in ('node', 'shared', 'solo', 'quick'):
            s = [n for n in names if TESTS[n][0] == lane]
            if s: print('%s (%d, about %d s of tests): %s' % ('solo' if lane == 'quick' else lane, len(s), sum(TESTS[n][1] for n in s), ' '.join(s)))
        sh = sum(TESTS[n][1] for n in names if TESTS[n][0] == 'shared'); so = sum(TESTS[n][1] for n in names if TESTS[n][0] in ('solo', 'quick'))
        print('rough time on an idle machine: %.0f min' % ((sh / max(1, min(jobs, 1.6)) + so + 20) / 60)); return 0
    OUT.mkdir(parents=True, exist_ok=True); (OUT / 'summary.txt').write_text(''); t0 = time.time()
    html, site = build(html)
    servers_now()
    if not os.environ.get('MINIFLARE_DIR'): os.environ['MINIFLARE_DIR'] = str(next((d for d in (ROOT.parent / 'n-store-tools', ROOT / 'test') if (d / 'node_modules' / 'miniflare').exists()), ROOT / 'test'))
    pages = md5(html.read_bytes(), site.read_bytes(), (site.parent / 'dev' / 'index.html').read_bytes())
    helpers = md5(*[(ROOT / 'test' / h).read_bytes() for h in ('slow.js', 'fbloop.js', 'door-kv.js', 'front-care.js', 'places.js', 'offline.js')])
    servers = md5(*[tree_hash(os.environ[k]) if os.environ.get(k) else '-' for k in ('WORKER', 'STORE_WORKER', 'LIVE_JS')])
    sources = md5(tree_hash(ROOT / 'src'), tree_hash(ROOT / 'books'), tree_hash(ROOT / 'build.py'))
    say('%s run, %d entries, page %s, started %s' % (mode, len(names), pages[:8], time.strftime('%H:%M')))
    keys, run, cached = {}, [], 0
    for n in names:
        lane, secs, cmd = TESTS[n]
        f = re.search(r'test/[\w-]+\.js', cmd).group(0)
        keys[n] = None if n == 'comments' else md5(pages, (ROOT / f).read_bytes(), helpers, cmd, servers if uses_servers(ROOT / f) else '-', sources if lane == 'node' else '')
        if keys[n] and not nocache and (CACHE / keys[n]).exists(): cached += 1; say('ok   %-18s passed before on this page: %s' % (n, (CACHE / keys[n]).read_text().strip().split(' ', 1)[1]))
        else: run.append(n)
    failed, again, released = [], [], {}
    def beside_released(n, secs, first):   # fails here: does the released page fail the same on this machine?
        log = OUT / (n + '.log'); new = log.read_text(errors='replace')
        if n in TIMING and fails_of(new):
            old = pathlib.Path(baseline).resolve(); seen = []
            def run(page, what, names):
                one(n, page, site, None, 'solo', narrowed(n, TESTS[n][2], names)); t = log.read_text(errors='replace'); seen.append('==== %s ====\n%s' % (what, t)); return t
            good, lines = medians(fails_of(new), lambda names: run(html, 'new', names), lambda names: run(old, 'released', names))
            log.write_text(new); (OUT / (n + '.released.log')).write_text(''.join(seen))
            for l in lines: say('     %-18s %s' % (n, l))
            if good:
                say('ok   %-18s %ss by medians, new and released page in turn' % (n, secs))
                if keys[n]: CACHE.mkdir(parents=True, exist_ok=True); (CACHE / keys[n]).write_text('%s %ss by medians beside the released page %s\n' % (n, secs, time.strftime('%Y-%m-%d %H:%M')))
            else: say('FAIL %-18s %ss  %s' % (n, secs, first)); failed.append(n); released[n] = ' | '.join(l for l in lines if l.startswith('WORSE'))[:400]
            return
        one(n, pathlib.Path(baseline).resolve(), site, None, 'solo'); base = log.read_text(errors='replace'); log.write_text(new); (OUT / (n + '.released.log')).write_text(base)
        if as_released(new, base): say('ok   %-18s %ss as the released page does on this machine: %s' % (n, secs, first[:120]))
        else: say('FAIL %-18s %ss  %s' % (n, secs, first)); failed.append(n); released[n] = 'on the released page: ' + ('; '.join(sorted(fails_of(base))) or 'it passes')
    def do(n, lane):
        good, secs, first = one(n, html, site, keys[n], lane)
        if not good and lane == 'shared' and (jobs > 1 or os.environ.get('GITHUB_ACTIONS')): again.append((n, first)); say('?    %-18s %ss failed beside another test, will run alone: %s' % (n, secs, first[:120])); return
        say('%s %-18s %ss%s' % ('ok  ' if good else 'FAIL', n, secs, '' if good else '  ' + first))
        if not good: failed.append(n)
    for n in [n for n in run if TESTS[n][0] == 'node']: do(n, 'node')
    shared = sorted([n for n in run if TESTS[n][0] == 'shared'], key=lambda n: -TESTS[n][1])
    if 'smoke' in shared: shared.remove('smoke'); shared.insert(0, 'smoke')
    with cf.ThreadPoolExecutor(max(1, jobs)) as ex: list(ex.map(lambda n: do(n, 'shared'), shared))
    for n, first in again:
        good, secs, f2 = one(n, html, site, keys[n], 'solo')
        if not good and baseline and n in COMPARE: beside_released(n, secs, f2); continue
        say('%s %-18s %ss %s' % ('ok  ' if good else 'FAIL', n, secs, 'passed alone (flaky beside another: %s)' % first[:100] if good else 'alone too: ' + f2))
        if not good: failed.append(n)
    for n in [n for n in run if TESTS[n][0] in ('solo', 'quick')]:
        if not baseline or n not in COMPARE: do(n, 'solo'); continue
        # on a machine that fixed limits were not measured on: once more, then the released page through the same test
        good, secs, first = one(n, html, site, keys[n], 'solo')
        if not good: good, secs, first = one(n, html, site, keys[n], 'solo')
        if good: say('ok   %-18s %ss' % (n, secs)); continue
        beside_released(n, secs, first)
    for n in failed:   # what the released page does with the same test (for the reader only: nothing is forgiven by this)
        if not baseline or n in COMPARE or TESTS[n][0] == 'node': continue
        log = OUT / (n + '.log'); new = log.read_text(errors='replace')
        good, secs, first = one(n, pathlib.Path(baseline).resolve(), site, None, 'solo')
        released[n] = 'on the released page it passes' if good else 'on the released page: ' + ('; '.join(sorted(fails_of(log.read_text(errors='replace')))) or first)[:400]
        (OUT / (n + '.released.log')).write_bytes(log.read_bytes()); log.write_text(new); say('     %-18s %s' % (n, released[n][:200]))
    if os.environ.get('GITHUB_ACTIONS'):   # annotations can be read without signing in; logs cannot
        lines = (OUT / 'summary.txt').read_text().split('\n')
        print('::notice title=part %s::%s' % (shard, '%0A'.join(l[:200] for l in lines if l.startswith(('ok ', 'FAIL', '?')))))
        for n in failed:
            why = [l[:300] for l in (OUT / (n + '.log')).read_text(errors='replace').split('\n') if FAILLINE.search(l) or 'Error' in l][:6] or (OUT / (n + '.log')).read_text(errors='replace').split('\n')[-6:]
            if n in released: why = why[:3] + [released[n]]
            print('::error title=%s::%s' % (n, '%0A'.join(why)))
    say('%s: %d run, %d from before, %d failed%s, %.1f min (waiting for the queue included)' % ('FAILED' if failed else 'PASSED', len(run), cached, len(failed), ' (' + ' '.join(failed) + ')' if failed else '', (time.time() - t0) / 60))
    say('logs: %s' % OUT)
    return 1 if failed else 0

if __name__ == '__main__': sys.exit(main())
