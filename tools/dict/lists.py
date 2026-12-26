#!/usr/bin/env python3
"""Dictionaries, step 1b: what else is needed.   lists.py OUT
OUT/freq/<code>.txt     the commonest words of a language, commonest first (wordfreq, Robyn Speer; its data: CC BY-SA 4.0). Only their order is used
OUT/x/<code>.jsonl.gz   [word, meaning, source]: word lists for languages that Wiktionary has little of
                        1 = Intercontinental Dictionary Series, Key and Comrie (eds.) 2023, CC BY 4.0     2 = World Loanword Database, Haspelmath and Tadmor (eds.) 2009, CC BY 4.0"""
import sys, os, csv, gzip, json, re, urllib.request, io
OUT = sys.argv[1]; H = os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT + '/freq', exist_ok=True); os.makedirs(OUT + '/x', exist_ok=True)
CODES = [l.split('\t')[0] for l in open(H + '/langs.txt', encoding='utf-8') if l.strip() and l[0] != '#']
import wordfreq
have = wordfreq.available_languages('best')
for c in CODES:
    q = {'tl': 'fil'}.get(c, c)
    if q in have:
        w = wordfreq.top_n_list(q, 400000, wordlist='best', ascii_only=False); open('%s/freq/%s.txt' % (OUT, c), 'w', encoding='utf-8').write('\n'.join(w)); print('commonness', c, len(w))
ISO = {'ids': {'gug': 'gug', 'arn': 'arn', 'ayr': 'ay', 'ton': 'to', 'rap': 'rap', 'jam': 'jam', 'hau': 'ha'}, 'wold': {'arn': 'arn', 'hau': 'ha', 'plt': 'mg'}}
at = {d: 'https://raw.githubusercontent.com/lexibank/%s/master/cldf/' % d for d in ISO}; rows = {}; csv.field_size_limit(1 << 24)
for d, iso in ISO.items():
    get = lambda f: list(csv.DictReader(io.StringIO(urllib.request.urlopen(at[d] + f).read().decode('utf-8'))))
    L = {r['ID']: iso.get(r['ISO639P3code']) for r in get('languages.csv')}; P = {r['ID']: r['Name'] for r in get('parameters.csv')}
    for r in get('forms.csv'):
        c = L.get(r['Language_ID']); w = re.sub(r'\s+', ' ', r['Form']).strip(); m = P.get(r['Parameter_ID'], '').strip()
        if c and w and m and len(w) < 40: rows.setdefault(c, []).append([w, re.sub(r'\s*\(\d+\)$', '', m), 1 if d == 'ids' else 2])
for c, l in rows.items():
    with gzip.open('%s/x/%s.jsonl.gz' % (OUT, c), 'wt', encoding='utf-8') as f: f.write('\n'.join(json.dumps(x, ensure_ascii=False) for x in l) + '\n')
    print('word lists', c, len({x[0] for x in l}))
