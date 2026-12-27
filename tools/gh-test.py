#!/usr/bin/env python3
"""The full test list on GitHub's runners, for one commit of the game (about 12 minutes, no CPU here).
  tools/gh-test.sh <commit>       that commit (main or a branch) with the current tests of main, through the guard to the branch test-fast,
                                  then waits a short while. What is pushed there is PUBLIC, the game's code of that commit too.
  tools/gh-test.sh wait [sha]     look again (the pushed commit, or else the newest run). No call waits more than 100 s.
  tools/gh-test.sh put <commit>   only make the combined commit and say its id (nothing is sent)
  tools/gh-test.sh quick <commit> [--name <name>] [--only a,b] [--most <runners>] [--dry]
                                  the quick check of that commit (what it changed since it left main), on up to 4 runners (more than 25 entries: up to 12), branch test-quick-<name>
                                  (name: your worktree's). --only: just these entries. Entries that depend on this computer's time are named for you to run here.
  tools/gh-test.sh wait <sha>     for a quick run too (or: wait --name <name>): ok/FAIL per entry, the last lines of a failure
  tools/gh-test.sh accept <sha> [commit] [--dry]
                                  let the passes of a finished run count here (.test-cache), if the tree tested and the pages built are those of
                                  the commit (default HEAD). Never timing entries. Refused otherwise.
Ends with 0: all passed, 1: something failed (named, with its log lines), 3: still running."""
import importlib.util, json, math, os, pathlib, re, subprocess, sys, tempfile, time, urllib.request, datetime as D

HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent; API = 'https://api.github.com/repos/vikkitor93-coder/library-of-babel'
OVERLAY = ('test/', '.github/', 'tools/')
HERE_ONLY = ('speed', 'freeze', 'freeze-short', 'turn', 'lod', 'lobby-freeze', 'start', 'gif', 'ahead-time')   # and pop-*: what depends on time on this computer stays here
KEPT = ROOT.parent / '.gh-quick'      # what each quick push was asked to run
SLOTS, FULL_PARTS = 20, 12            # jobs GitHub runs at once on the free plan; the runners of a full run
SMALL = 25                            # a quick selection of more entries than this may take as many runners as a full run

def git(*a, cwd=ROOT, check=True, raw=False):
    r = subprocess.run(['git', '-C', str(cwd)] + list(a), capture_output=True)
    if check and r.returncode: sys.exit('gh-test: git %s: %s' % (a[0], r.stderr.decode()[:300]))
    return r.stdout if raw else r.stdout.decode().strip()

def blob(rev, path):
    r = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', '-q', '--verify', '%s:%s' % (rev, path)], capture_output=True, text=True)
    return r.stdout.strip() or None

def put(commit, tests='HEAD', more=None):
    """the commit, with the test files of main: where both changed one, they are merged; what only the commit changed stays"""
    c = git('rev-parse', '--verify', commit + '^{commit}'); m = git('rev-parse', tests); base = git('merge-base', c, m)
    W = tempfile.mkdtemp(prefix='gh-%s.' % c[:7], dir=ROOT.parent); git('worktree', 'add', '-q', '--detach', W, c)
    try:
        for p in git('ls-tree', '-r', '--name-only', m, '--', *OVERLAY).split('\n'):
            if p == 'test/node_modules' or not p: continue
            theirs, ours, was = blob(m, p), blob(c, p), blob(base, p)
            if theirs == ours or theirs == was: continue
            dst = pathlib.Path(W) / p; dst.parent.mkdir(parents=True, exist_ok=True)
            if ours is None or ours == was: dst.write_bytes(git('cat-file', 'blob', theirs, raw=True))
            else:
                with tempfile.TemporaryDirectory() as t:
                    for n, b in (('was', was), ('theirs', theirs)): (pathlib.Path(t) / n).write_bytes(git('cat-file', 'blob', b, raw=True) if b else b'')
                    r = subprocess.run(['git', 'merge-file', str(dst), t + '/was', t + '/theirs'])
                    if r.returncode: sys.exit('gh-test: %s was changed both by %s and on main in the same place: merge main into your branch first' % (p, commit))
            if theirs and git('ls-tree', m, '--', p).startswith('100755'): os.chmod(dst, 0o755)
            git('add', '-f', p, cwd=W)
        # files main has taken away since, and the commit left alone
        for p in git('diff', '--name-only', '--diff-filter=D', base, m, '--', *OVERLAY).split('\n'):
            if p and p != 'test/node_modules' and blob(c, p) and blob(c, p) == blob(base, p): git('rm', '-q', p, cwd=W)
        if more: more(pathlib.Path(W))
        if git('status', '--porcelain', '--untracked-files=no', cwd=W):
            git('-c', 'user.name=Claude', '-c', 'user.email=noreply@anthropic.com', 'commit', '-q', '-m', 'the tests of %s for %s' % (m[:7], c[:7]), cwd=W)
        return git('rev-parse', 'HEAD', cwd=W)
    finally:
        git('worktree', 'remove', '--force', W, check=False)

def get(url):
    with urllib.request.urlopen(url, timeout=30) as r: return json.load(r)

def push(c, branch, message):
    """through release.sh and its guard: the new commit on the public branch, or None"""
    r = subprocess.run([str(HERE / 'release.sh'), '--branch', branch, '--commit', c, '--message', message], capture_output=True, text=True)
    text = r.stdout + r.stderr; new = [l.split()[1] for l in text.split('\n') if l.startswith('pushed ')]
    if r.returncode or not new:
        print('\n'.join(l for l in text.split('\n') if '|' not in l)[-2500:]); return None
    return git('rev-parse', new[-1], cwd=ROOT.parent / 'library-of-babel', check=False) or new[-1]

def busy(branch):
    """jobs of other runs not finished yet: (quick ones, the others)"""
    q = o = 0
    for run in get(API + '/actions/runs?per_page=30')['workflow_runs']:
        if run['status'] == 'completed' or run['head_branch'] == branch: continue
        jobs = get(API + '/actions/runs/%d/jobs?per_page=40' % run['id'])['jobs']
        quick_run = run['head_branch'].startswith('test-quick-')
        n = sum(j['status'] != 'completed' for j in jobs) if jobs else (4 if quick_run else FULL_PARTS if run['head_branch'].startswith('test-') else 1)
        if quick_run: q += n
        else: o += n
    return q, o

def runners(entries, q, o):
    """how many runners a quick selection may take. q: jobs of other quick runs, o: of other runs. A full run comes first:
    while one goes (or anything else), only what it leaves of the 20 is taken, at most 4"""
    if o: return max(1, min(4, SLOTS - o - q))
    if entries <= SMALL: return 4 if q <= 4 else max(1, SLOTS - FULL_PARTS - q)
    return max(1, min(FULL_PARTS, SLOTS - q))

def quick(a):
    dry = '--dry' in a
    if dry: a.remove('--dry')
    opt = {}
    for k in ('--name', '--only', '--most'):
        if k in a: i = a.index(k); opt[k] = a[i + 1]; del a[i:i + 2]
    if len(a) != 1: print(__doc__); return 2
    name, only = opt.get('--name'), opt.get('--only')
    cwd = pathlib.Path.cwd()
    common = lambda d: git('rev-parse', '--path-format=absolute', '--git-common-dir', cwd=d, check=False)
    mine = common(cwd) == common(ROOT)
    at = pathlib.Path(git('rev-parse', '--show-toplevel', cwd=cwd)) if mine else ROOT
    c = git('rev-parse', '--verify', a[0] + '^{commit}', cwd=at)
    if not name:
        if not mine: sys.exit('gh-test: call this from your worktree, or give --name')
        name = at.name
    name = re.sub(r'[^a-z0-9-]+', '-', name.lower()).strip('-')
    if not name: sys.exit('gh-test: the name has no letter or digit')
    branch = 'test-quick-' + name
    if mine and git('status', '--porcelain', '--untracked-files=no', cwd=at): print('note: what is not committed in %s is not tested' % at)
    files = [f for f in git('diff', '--name-only', 'main...' + c).split('\n') if f]
    try: q, o = busy(branch)
    except Exception as e: q, o = 0, 0; print('GitHub could not be asked what is running: %s' % str(e)[:100])
    plan = {}

    def fill(W):
        spec = importlib.util.spec_from_file_location('check_there', W / 'tools' / 'check.py'); k = importlib.util.module_from_spec(spec)
        sys.dont_write_bytecode = True; spec.loader.exec_module(k)
        if only: names, why = [n for x in only.split(',') for n in ([x] if x in k.TESTS else k.expand(x))], []
        else:
            names, why = k.select(files)
            names = ['comments', 'smoke'] + ([] if 'freeze' in names else ['freeze-short']) + names
        names = list(dict.fromkeys(names))
        here = [n for n in names if n in HERE_ONLY or n.startswith('pop-')]; there = [n for n in names if n not in here]
        most = plan['most'] = min(int(opt.get('--most') or 99), runners(len(there), q, o))
        plan.update(there=there, here=here, why=why, parts=0, mins=0)
        if not there: return
        secs = sum(k.TESTS[n][1] + 10 for n in there)
        parts = max(1, min(most, len(there), math.ceil(secs / 60)))
        bins = [0] * parts
        for n in sorted(there, key=lambda t: (-k.TESTS[t][1], t)): bins[bins.index(min(bins))] += k.TESTS[n][1] + 10
        plan.update(parts=parts, mins=(max(bins) + 60) / 60)
        y = (HERE / 'gh-quick.yml').read_text()
        for x, v in (('@PARTS@', ', '.join(map(str, range(1, parts + 1)))), ('@COUNT@', str(parts)), ('@ONLY@', ','.join(there))): y = y.replace(x, v)
        for f in (W / '.github' / 'workflows').glob('*.yml'): git('rm', '-q', '-f', str(f.relative_to(W)), cwd=W)   # test.yml would take this branch too
        d = W / '.github' / 'workflows'; d.mkdir(parents=True, exist_ok=True); (d / 'quick.yml').write_text(y)
        git('add', '-f', '.github/workflows/quick.yml', cwd=W)

    comb = put(c, 'main', fill)
    print('%s: %d files changed since it left main' % (c[:7], len(files)))
    for w in plan['why']: print(w)
    here_cmd = 'tools/check.sh quick main --only %s' % ','.join(plan['here'])
    if plan['here']: print('LEFT FOR HERE (%d): %s\n  run in your worktree: %s' % (len(plan['here']), ' '.join(plan['here']), here_cmd))
    if not plan['there']: print('nothing to send'); return 0
    print('on GitHub (%d, on %d runners, about %.0f min): %s' % (len(plan['there']), plan['parts'], plan['mins'], ' '.join(plan['there'])))
    if plan['mins'] > 8: print('this much is nearly a full run: tools/gh-test.sh <commit> may serve better')
    if plan['there'] and plan['most'] < (4 if len(plan['there']) <= SMALL else FULL_PARTS): print('%d jobs of other runs are going: this one gets at most %d runners, a full run comes first' % (q + o, plan['most']))
    if q + o + plan['parts'] > SLOTS: print('MORE ARE WAITING than GitHub runs at once: %d jobs ahead, 20 at once. This run starts when there is room.' % (q + o))
    if dry: print('dry run: nothing is sent'); return 0
    full = push(comb, branch, 'quick check of %s' % c[:7])
    if not full:
        print('gh-test: NOT pushed. If a permission check refused it, hand the command to the main chat, do not send it another way.'); return 1
    KEPT.mkdir(exist_ok=True); (KEPT / (full + '.json')).write_text(json.dumps(dict(there=plan['there'], here=plan['here'], commit=c, pushed=time.time())))
    print('pushed to %s as %s\nlook with: %s wait %s' % (branch, full, HERE / 'gh-test.sh', full), flush=True)
    time.sleep(45)
    return wait(full, 45)

def look_quick(run):
    sha = run['head_sha']
    kept = json.loads((KEPT / (sha + '.json')).read_text()) if (KEPT / (sha + '.json')).exists() else {}
    jobs = get(API + '/actions/runs/%d/jobs?per_page=40' % run['id'])['jobs']
    done = [j for j in jobs if j['status'] == 'completed']
    line, tail = {}, {}
    for j in done:
        for a in get(API + '/check-runs/%d/annotations' % j['id']):
            msg = a['message'].replace('%0A', '\n').split('\n'); title = a.get('title') or ''
            if a['annotation_level'] == 'notice':
                for l in msg:
                    w = l.split()
                    if len(w) > 1 and w[0] in ('ok', 'FAIL'): line[w[1]] = l
            elif title.startswith('tail '): tail[title[5:]] = msg
        if j['conclusion'] not in ('success', 'cancelled'):
            bad = [s['name'] for s in j['steps'] if s['conclusion'] == 'failure']
            if bad and 'tests' not in bad: tail.setdefault('run', ['%s: the step "%s" failed' % (j['name'], bad[0])])
    over = run['status'] == 'completed'
    out = [run['html_url'], '%d of %d runners finished' % (len(done), len(jobs))]
    for n in kept.get('there') or sorted(line):
        if n in line:
            out.append(line[n])
            if line[n].startswith('FAIL'): out += ['    ' + l[:200] for l in tail.get(n, [])]
        elif over: out.append('FAIL %-18s no result' % n)
    if 'run' in tail: out += ['the run broke off:'] + ['    ' + l[:200] for l in tail['run']]
    if kept.get('here'): out.append('left for here, not in this run: tools/check.sh quick main --only %s' % ','.join(kept['here']))
    if not over: return 3, out
    if run['conclusion'] == 'cancelled': return 1, out + ['cancelled: a newer push to %s takes over' % run['head_branch']]
    T = lambda s: D.datetime.fromisoformat(s.replace('Z', '+00:00'))
    end = max(T(j['completed_at']) for j in done) if done else T(run['updated_at'])
    start = kept.get('pushed') or T(run['created_at']).timestamp()
    good = run['conclusion'] == 'success'
    out.append('%s, %.1f min from push to answer' % ('PASSED' if good else 'FAILED', (end.timestamp() - start) / 60))
    return (0 if good else 1), out

def look(sha, branch='test-fast'):
    """one look at the run of a pushed commit (or the newest): (ends with, lines)"""
    runs = get(API + '/actions/runs?per_page=1&' + ('head_sha=' + sha if sha else 'branch=' + branch))['workflow_runs']
    if not runs: return 3, ['no run yet']
    if runs[0]['head_branch'].startswith('test-quick-'): return look_quick(runs[0])
    run = runs[0]; jobs = get(API + '/actions/runs/%d/jobs?per_page=40' % run['id'])['jobs']
    done = [j for j in jobs if j['status'] == 'completed']
    head = '%s\n%d of %d parts finished' % (run['html_url'], len(done), len(jobs))
    if run['status'] != 'completed': return 3, [head]
    T = lambda s: D.datetime.fromisoformat(s.replace('Z', '+00:00'))
    good = sum(j['conclusion'] == 'success' for j in jobs)
    out = [run['html_url'], '%d of %d parts passed, %.0f min from start to end' % (good, len(jobs), (max(T(j['completed_at']) for j in done) - T(run['run_started_at'])).total_seconds() / 60 if done else 0)]
    if run['conclusion'] == 'cancelled': return 1, out + ['cancelled: a newer push to test-fast takes over']
    flaky, same = [], []
    for j in jobs:
        notes = get(API + '/check-runs/%d/annotations' % j['id'])
        for a in notes:
            if a['annotation_level'] == 'notice':
                for l in a['message'].replace('%0A', '\n').split('\n'):
                    if 'passed alone (flaky' in l: flaky.append(l.split()[1])
                    if 'as the released page does' in l: same.append(l.split()[1])
        if j['conclusion'] != 'success':
            errs = [a for a in notes if a['annotation_level'] == 'failure' and a['title']]
            for a in errs: out += ['FAILED %s' % a['title']] + ['    ' + l.strip()[:200] for l in a['message'].replace('%0A', '\n').split('\n') if l.strip()][:4]
            if not errs: out.append('FAILED %s: no test named (%s)' % (j['name'], ', '.join(s['name'] for s in j['steps'] if s['conclusion'] == 'failure')))
    if same: out.append('failing here and on the released page alike (not counted): ' + ' '.join(same))
    if flaky: out.append('passed only on a second try: ' + ' '.join(flaky))
    return (0 if good == len(jobs) else 1), out

def wait(sha, limit=80, branch='test-fast'):
    t0 = time.time()
    while True:
        try: code, out = look(sha, branch)
        except Exception as e: code, out = 3, ['GitHub could not be asked: %s' % str(e)[:100]]
        if code != 3 or time.time() - t0 > limit: break
        time.sleep(25)
    print('\n'.join(out))
    if code == 3: print('still running. Look again in a few minutes: %s wait %s' % (HERE / 'gh-test.sh', sha or ('' if branch == 'test-fast' else '--name ' + branch[11:])))
    return code

# ---------- accept: the passes of a finished run count here ----------
# Only for the very same thing: the snapshot that was tested holds the same files as the local commit and builds the same pages.
# Never the entries that measure time on this computer. world alone may pass the way it does there: as the released page does.
SAME = ('src', 'books', 'bake', 'vendor', 'build.py', 'test', 'tools')
NOT_COMPARED = ('test/node_modules', 'tools/gh-test.py', 'tools/test-accept.py', 'tools/PROCESS.md')   # not part of a page or of a test's run
PUB = ROOT.parent / 'library-of-babel'

def local_only():
    m = re.search(r'^LOCAL="([^"]*)"', (HERE / 'release.sh').read_text(), re.M)
    return tuple('tools/' + f for f in m.group(1).split())

def files_of(repo, rev):
    """{path: blob} of what a test run is made of"""
    out = git('ls-tree', '-r', '-z', '--full-tree', rev, '--', *SAME, cwd=repo)
    skip = NOT_COMPARED + local_only()
    got = {l.split('\t', 1)[1]: l.split()[2] for l in out.split('\0') if l}
    return {p: b for p, b in got.items() if p not in skip}

def differ(there, here):
    return sorted(p for p in set(there) | set(here) if there.get(p) != here.get(p))

def unpack(repo, rev, into):
    tar = git('archive', rev, cwd=repo, raw=True)
    into.mkdir(); subprocess.run(['tar', '-x', '--exclude=test/node_modules', '-C', str(into)], input=tar, check=True)

def check_of(d):
    spec = importlib.util.spec_from_file_location('check_of_%s' % d.name, d / 'tools' / 'check.py'); k = importlib.util.module_from_spec(spec)
    sys.dont_write_bytecode = True; spec.loader.exec_module(k); return k

def built(d):
    """(check.py of that folder, one-file page, site page, md5 of the three pages)"""
    k = check_of(d); html, site = k.build(None)
    return k, html, site, k.md5(html.read_bytes(), site.read_bytes(), (site.parent / 'dev' / 'index.html').read_bytes())

def passed(lines):
    """entries whose log line says ok (and no line says FAIL), without the timing ones"""
    good, bad = [], set()
    for l in lines:
        w = l.split()
        if len(w) < 2 or w[0] not in ('ok', 'FAIL'): continue
        n = w[1]
        if w[0] == 'FAIL': bad.add(n)
        elif 'passed before' in l: continue
        elif 'as the released page does' in l and n != 'world': continue
        elif n not in HERE_ONLY and not n.startswith('pop-'): good.append(n)
    return [n for n in dict.fromkeys(good) if n not in bad]

def run_lines(sha):
    runs = get(API + '/actions/runs?per_page=1&head_sha=' + sha)['workflow_runs']
    if not runs: sys.exit('accept: GitHub has no run for ' + sha)
    run = runs[0]
    if run['status'] != 'completed' or run['conclusion'] == 'cancelled': sys.exit('accept: the run is not finished (%s %s)' % (run['status'], run['conclusion']))
    if not (run['head_branch'] == 'test-fast' or run['head_branch'].startswith('test-quick-')): sys.exit('accept: not a test run: ' + run['head_branch'])
    lines = []
    for j in get(API + '/actions/runs/%d/jobs?per_page=40' % run['id'])['jobs']:
        for a in get(API + '/check-runs/%d/annotations' % j['id']):
            if a['annotation_level'] == 'notice': lines += a['message'].replace('%0A', '\n').split('\n')
    return run['html_url'], lines

def accept(sha, commit='HEAD', dry=False):
    if git('status', '--porcelain', '--untracked-files=no'): sys.exit('accept: there are changes that are not committed')
    c = git('rev-parse', '--verify', commit + '^{commit}')
    if git('cat-file', '-t', sha, cwd=PUB, check=False) != 'commit': git('fetch', '-q', 'origin', sha, cwd=PUB)
    sha = git('rev-parse', '--verify', sha + '^{commit}', cwd=PUB)
    d = differ(files_of(PUB, sha), files_of(ROOT, c))
    if d: print('accept: REFUSED, the tree that was tested is not this one: ' + ' '.join(d[:20])); return 1
    url, lines = run_lines(sha)
    with tempfile.TemporaryDirectory(prefix='rel-accept.', dir=ROOT.parent) as tmp:
        unpack(PUB, sha, pathlib.Path(tmp) / 'there'); unpack(ROOT, c, pathlib.Path(tmp) / 'here')
        there = built(pathlib.Path(tmp) / 'there')[3]; k, html, site, here = built(pathlib.Path(tmp) / 'here')
        tested = servers_of(k, pathlib.Path(tmp) / 'there')
        if there != here: print('accept: REFUSED, another page: tested %s, here %s' % (there, here)); return 1
        n_ok = write(k, html, site, here, passed(lines), url, dry, tested)
    print('accept: %d passes of %s %s (page %s)' % (n_ok, url, 'would count' if dry else 'now count here', here[:8])); return 0

# the public servers of the evening this rule came: passes kept then carry their hash in every key, also of tests that load no server
OLD_SERVERS = ('5c742a0', '8b252cb', 'acc93c3')

def servers_of(k, d):
    """the servers part of a key, for the server files that stand in folder d"""
    return k.md5(*[k.tree_hash(d / 'servers' / f) if (d / 'servers' / f).exists() else '-' for f in ('share/worker.js', 'share/worker.js', 'live/live.js')])

def old_servers(k):
    got = []
    for rev in OLD_SERVERS:
        if git('cat-file', '-t', rev, cwd=PUB, check=False) != 'commit': continue
        with tempfile.TemporaryDirectory(prefix='rel-srv.', dir=ROOT.parent) as tmp:
            unpack(PUB, rev, pathlib.Path(tmp) / 'r'); got.append(servers_of(k, pathlib.Path(tmp) / 'r'))
    return got

def write(k, html, site, pages, names, url, dry, tested):
    """the same keys as check.py makes for a pass of its own"""
    # the cache, the servers and the rule for the keys are this folder's: k stands in a folder of its own that is thrown away
    R = k.ROOT; now = check_of(ROOT); now.servers_now()
    helpers = k.md5(*[(R / 'test' / h).read_bytes() for h in ('slow.js', 'fbloop.js', 'door-kv.js', 'front-care.js', 'places.js', 'offline.js')])
    servers = k.md5(*[now.tree_hash(os.environ[e]) if os.environ.get(e) else '-' for e in ('WORKER', 'STORE_WORKER', 'LIVE_JS')])
    sources = k.md5(k.tree_hash(R / 'src'), k.tree_hash(R / 'books'), k.tree_hash(R / 'build.py'))
    n_ok, old = 0, old_servers(now)
    for n, (lane, _, cmd) in k.TESTS.items():
        if n == 'comments': continue
        f = re.search(r'test/[\w-]+\.js', cmd).group(0); test = (R / f).read_bytes(); reads = now.uses_servers(R / f)
        key = lambda s: k.md5(pages, test, helpers, cmd, s, sources if lane == 'node' else '')
        new = key(servers if reads else '-')
        if reads and tested != servers: continue      # it ran against other servers than the public ones of now
        # a pass kept here under its old key, for a test that loads no server: the same test on the same page
        kept = [] if reads or (now.CACHE / new).exists() else [now.CACHE / key(s) for s in old if (now.CACHE / key(s)).exists()]
        if n in names: text = '%s passed on GitHub, run %s' % (n, url)
        elif kept: text = kept[0].read_text().strip()
        else: continue
        print('  %s%s' % (n, '' if n in names else ' (kept here before)')); n_ok += 1
        if not dry: now.CACHE.mkdir(parents=True, exist_ok=True); (now.CACHE / new).write_text(text + '\n')
    return n_ok

def main():
    a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help'): print(__doc__); return 2
    if a[0] == 'wait':
        if a[1:2] == ['--name']: return wait(None, branch='test-quick-' + a[2])
        return wait(a[1] if len(a) > 1 else None)
    if a[0] == 'quick': return quick(a[1:])
    if a[0] == 'accept':
        dry = '--dry' in a
        if dry: a.remove('--dry')
        return accept(a[1], a[2] if len(a) > 2 else 'HEAD', dry)
    if a[0] == 'put': print(put(a[1])); return 0
    c = put(a[0])
    full = push(c, 'test-fast', 'test run of %s' % git('rev-parse', '--short', a[0]))
    if not full:
        print('gh-test: NOT pushed. If a permission check refused it, hand this command to the main chat, do not send it another way:\n  %s %s' % (HERE / 'gh-test.sh', a[0])); return 1
    print('pushed to test-fast as %s' % full, flush=True)
    time.sleep(10)
    return wait(full, 30)

if __name__ == '__main__': sys.exit(main())
