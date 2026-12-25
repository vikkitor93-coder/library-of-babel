#!/usr/bin/env python3
"""The full test list on GitHub's runners, for one commit of the game (about 12 minutes, no CPU here).
  tools/gh-test.sh <commit>       that commit (main or a branch) with the current tests of main, through the guard to the branch test-fast,
                                  then waits a short while. What is pushed there is PUBLIC, the game's code of that commit too.
  tools/gh-test.sh wait [sha]     look again (the pushed commit, or else the newest run). No call waits more than 100 s.
  tools/gh-test.sh put <commit>   only make the combined commit and say its id (nothing is sent)
Ends with 0: all passed, 1: something failed (named, with its log lines), 3: still running."""
import json, os, pathlib, subprocess, sys, tempfile, time, urllib.request, datetime as D

HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent; API = 'https://api.github.com/repos/vikkitor93-coder/library-of-babel'
OVERLAY = ('test/', '.github/', 'tools/')

def git(*a, cwd=ROOT, check=True, raw=False):
    r = subprocess.run(['git', '-C', str(cwd)] + list(a), capture_output=True)
    if check and r.returncode: sys.exit('gh-test: git %s: %s' % (a[0], r.stderr.decode()[:300]))
    return r.stdout if raw else r.stdout.decode().strip()

def blob(rev, path):
    r = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', '-q', '--verify', '%s:%s' % (rev, path)], capture_output=True, text=True)
    return r.stdout.strip() or None

def put(commit, tests='HEAD'):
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
        if git('status', '--porcelain', '--untracked-files=no', cwd=W):
            git('-c', 'user.name=Claude', '-c', 'user.email=noreply@anthropic.com', 'commit', '-q', '-m', 'the tests of %s for %s' % (m[:7], c[:7]), cwd=W)
        return git('rev-parse', 'HEAD', cwd=W)
    finally:
        git('worktree', 'remove', '--force', W, check=False)

def get(url):
    with urllib.request.urlopen(url, timeout=30) as r: return json.load(r)

def look(sha):
    """one look at the run of a pushed commit (or the newest): (ends with, lines)"""
    runs = get(API + '/actions/runs?branch=test-fast&per_page=1' + ('&head_sha=' + sha if sha else ''))['workflow_runs']
    if not runs: return 3, ['no run yet']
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

def wait(sha, limit=80):
    t0 = time.time()
    while True:
        try: code, out = look(sha)
        except Exception as e: code, out = 3, ['GitHub could not be asked: %s' % str(e)[:100]]
        if code != 3 or time.time() - t0 > limit: break
        time.sleep(25)
    print('\n'.join(out))
    if code == 3: print('still running. Look again in a few minutes: tools/gh-test.sh wait %s' % (sha or ''))
    return code

def main():
    a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help'): print(__doc__); return 2
    if a[0] == 'wait': return wait(a[1] if len(a) > 1 else None)
    if a[0] == 'put': print(put(a[1])); return 0
    c = put(a[0])
    r = subprocess.run([str(HERE / 'release.sh'), '--branch', 'test-fast', '--commit', c, '--message', 'test run of %s' % git('rev-parse', '--short', a[0])], capture_output=True, text=True)
    text = r.stdout + r.stderr; new = [l.split()[1] for l in text.split('\n') if l.startswith('pushed ')]
    if r.returncode or not new:
        print('\n'.join(l for l in text.split('\n') if '|' not in l)[-2500:])
        print('gh-test: NOT pushed. If a permission check refused it, hand this command to the main chat, do not send it another way:\n  %s %s' % (HERE / 'gh-test.sh', a[0])); return 1
    full = git('rev-parse', new[-1], cwd=ROOT.parent / 'library-of-babel', check=False) or new[-1]
    print('pushed to test-fast as %s' % full, flush=True)
    time.sleep(10)
    return wait(full, 30)

if __name__ == '__main__': sys.exit(main())
