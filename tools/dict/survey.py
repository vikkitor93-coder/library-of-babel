#!/usr/bin/env python3
"""How much there is for each language: survey.py OUT (after wikt.py). Words with a meaning of their own, inflected words that only point to another, words that stand only in the lists of translations."""
import sys, os, gzip, json, orjson
O = sys.argv[1]; H = os.path.dirname(os.path.abspath(__file__))
def rows(k, c):
    p = '%s/%s/%s.jsonl.gz' % (O, k, c)
    if os.path.exists(p):
        with gzip.open(p, 'rb') as f:
            for l in f: yield orjson.loads(l)
tot = [0] * 6
print('%-4s %-22s %9s %9s %9s %9s %9s %6s %7s %7s' % ('code', 'name', 'words', 'entries', 'pointers', 'formsTab', '+transl', 'latin%', 'chars', 'gzKB'))
for l in open(H + '/langs.txt', encoding='utf-8'):
    if l[0] == '#' or not l.strip(): continue
    c, cont, name = l.rstrip('\n').split('\t')[:3]; words = set(); n = rom = chars = 0; ptr = set()
    for e in rows('w', c):
        if e[5]: words.add(e[1]); n += 1; rom += bool(e[3]); chars += len(e[1]) + len(e[3]) + 8 + sum(len(m) + 4 for m in e[5])
        else: ptr.add(e[1])
    ptr -= words; tab = sum(len(e[2]) for e in rows('f', c)); tr = {e[1] for e in rows('t', c)} - words - ptr
    kb = sum(os.path.getsize('%s/%s/%s.jsonl.gz' % (O, k, c)) for k in 'w' if os.path.exists('%s/%s/%s.jsonl.gz' % (O, k, c))) >> 10
    print('%-4s %-22s %9d %9d %9d %9d %9d %5d%% %7.1fM %7d   %s' % (c, name, len(words), n, len(ptr), tab, len(tr), 100 * rom / n if n else 0, chars / 1e6, kb, cont), flush=True)
