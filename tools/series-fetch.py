#!/usr/bin/env python3
# Downloads plain texts of Project Gutenberg books from their GITenberg repositories (raw.githubusercontent.com; gutenberg.org itself is not needed).
#   python3 tools/series-fetch.py <cache folder> <repo> [<repo> ...]      repo = the name under github.com/GITenberg, ending in _<ebook number>
# Writes <cache>/<ebook number>.txt. Tries <n>-0.txt (UTF-8), <n>-8.txt (8 bit), <n>.txt.
import sys, subprocess, pathlib, re
cache = pathlib.Path(sys.argv[1]); cache.mkdir(parents=True, exist_ok=True)
for repo in sys.argv[2:]:
    n = repo.rsplit('_', 1)[1]; out = cache / (n + '.txt')
    if out.exists() and out.stat().st_size > 1000: print(n, 'cached', out.stat().st_size); continue
    for f in (n + '-0.txt', n + '-8.txt', n + '.txt'):
        r = subprocess.run(['curl', '-sS', '-L', '-m', '120', '-w', '%{http_code}', '-o', str(out), 'https://raw.githubusercontent.com/GITenberg/' + repo + '/master/' + f], capture_output=True, text=True)
        if r.stdout.strip() == '200' and out.stat().st_size > 1000: print(n, f, out.stat().st_size); break
    else:
        out.unlink(missing_ok=True); print(n, 'NOT FOUND', repo)
