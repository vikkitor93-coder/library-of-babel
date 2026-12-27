#!/usr/bin/env python3
"""Dictionaries, step 1: the machine-readable Wiktionary (kaikki.org, made with wiktextract) -> a small file for each language of langs.txt.

  zcat raw-wiktextract-data.jsonl.gz | wikt.py OUT [--simple]

OUT/w/<code>.jsonl.gz   [seq, word, kind, latin, sound, [meaning, ...], [[base, how], ...]]   one line for each entry
OUT/f/<code>.jsonl.gz   [seq, base, [form, ...]]                                              inflected forms from the tables of an entry
OUT/t/<code>.jsonl.gz   [seq, word, latin, English word, kind, sense]                         from the lists of translations of the English entries
OUT/langs.json          { code: [name, entries, entries with a meaning of their own, of these with a Latin transcription] }, every language
Wiktionary's text is under CC BY-SA 4.0 (and the GFDL): what comes out of here keeps that licence."""
import sys, os, re, gzip, json, collections, multiprocessing as mp
import orjson
OUT = sys.argv[1]; SIMPLE = '--simple' in sys.argv
WANT = {l.split('\t')[0] for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'langs.txt'), encoding='utf-8') if l.strip() and l[0] != '#'}
BLOCK = 6 << 20; WORKERS = max(1, (os.cpu_count() or 2) - 1)
KIND = {'noun': 'n', 'verb': 'v', 'adj': 'a', 'adv': 'r', 'pron': 'pn', 'prep': 'pp', 'postp': 'po', 'conj': 'c', 'intj': 'i', 'num': 'nu', 'name': 'N', 'phrase': 'ph', 'proverb': 'pr', 'prefix': 'x-', 'suffix': '-x', 'infix': '-x-',
        'interfix': '-x-', 'circumfix': 'x-x', 'affix': '-x-', 'det': 'd', 'article': 'ar', 'particle': 'pt', 'contraction': 'ct', 'abbrev': 'ab', 'character': 'ch', 'symbol': 'sy', 'letter': 'l', 'root': 'rt', 'classifier': 'cl',
        'prep_phrase': 'ph', 'adv_phrase': 'ph', 'adj_noun': 'a', 'combining_form': '-x-', 'counter': 'cl', 'ambiposition': 'pp', 'romanization': 'ro', 'punct': 'sy', 'syllable': 'sy', 'soft-redirect': '', 'hard-redirect': ''}
LABEL = ['obsolete', 'archaic', 'dated', 'historical', 'rare', 'slang', 'vulgar', 'offensive', 'derogatory', 'informal', 'colloquial', 'literary', 'poetic', 'figuratively', 'dialectal', 'humorous', 'euphemistic', 'transitive', 'intransitive', 'reflexive',
         'UK', 'US', 'Scotland', 'Ireland', 'Australia', 'Canada', 'New-Zealand']
NOFORM = {'romanization', 'canonical', 'alternative', 'table-tags', 'inflection-template', 'class', 'transliteration', 'error-unrecognized-form', 'error-unknown-tag', 'multiword-construction', 'auxiliary', 'abbreviation', 'hangeul', 'hanja', 'kanji', 'hiragana', 'katakana', 'R\u014dmaji', 'counter'}
SP = re.compile(r'\s+')
def tidy(s): return SP.sub(' ', s).strip()
def cut(s, n):
    if len(s) <= n: return s
    k = s.rfind(' ', 0, n - 3); return s[:k if k > n // 2 else n - 3].rstrip(' ,;:(') + '...'
def latin(s):
    n = l = 0
    for c in s:
        if c.isalpha(): n += 1; l += c < '\u0300' or '\u1e00' <= c < '\u1f00'
    return n > 0 and l > n * 0.7
HEAD = re.compile(r'\u2022\s*\(([^()]+)\)')
def roman(d, w):
    if latin(w): return ''
    for f in d.get('forms') or ():
        t = f.get('tags') or ()
        if ('romanization' in t or 'transliteration' in t) and f.get('form') and latin(f['form']): return tidy(f['form'])
    for h in d.get('head_templates') or ():
        m = HEAD.search(h.get('expansion') or '')
        if m:
            x = re.split(r'[,;/]| or ', m.group(1))[0].strip()
            if latin(x): return x
    best = ''
    for s in d.get('sounds') or ():
        z = s.get('zh_pron') or s.get('zh-pron') or s.get('roman')
        if z:
            t = [x.lower() for x in s.get('tags') or ()]
            if 'pinyin' in t and 'mandarin' in t or 'hanyu-pinyin' in t: return tidy(z)
            best = best or (tidy(z) if latin(z) else '')
    return best
def sound(d):
    for s in d.get('sounds') or ():
        if s.get('ipa'): return tidy(s['ipa'])[:60]
    return ''
def entry(d, seq, english):
    w = d['word']; pos = d.get('pos'); k = KIND.get(pos, pos or ''); mean = []; base = []; late = []
    for s in d.get('senses') or ():
        g = s.get('glosses') or (); fo = s.get('form_of') or s.get('alt_of'); t = s.get('tags') or (); b = (fo[0].get('word') or '') if fo else ''
        x = tidy(g[-1]) if g else ''
        if not x:
            if b: base.append([b, 'form of'])
            continue
        if b:
            i = x.find(b); how = tidy(x[:i]) if i > 0 else ''
            if how and len(how) <= 90 and len(x) - i - len(b) < 40: base.append([b, how.rstrip(' :')]); continue
            if 'form-of' in t: base.append([b, 'form of']); continue
        if len(g) > 1 and len(tidy(g[0])) < 60 and tidy(g[0]).endswith(':'): x = tidy(g[0]) + ' ' + x
        lab = [q.replace('-', ' ') for q in LABEL if q in t]; x = cut(x, 260)
        if lab and not x.startswith('('): x = '(' + ', '.join(lab[:3]) + ') ' + x
        (late if any(q in t for q in ('obsolete', 'archaic', 'dated', 'rare', 'historical', 'dialectal')) else mean).append(x)
    out = list(dict.fromkeys(mean + late))
    for r in d.get('redirects') or (): base.append([r, 'form of'])
    sb = {}
    for b, h in base:
        if b == w: continue
        if b in sb:
            if h not in sb[b] and len(sb[b]) < 2: sb[b].append(h)
        elif len(sb) < 4: sb[b] = [h]
    if not out and not sb: return None
    return [seq, w, k, roman(d, w), sound(d), out[:16 if english else 10], [[b, '; '.join(h)] for b, h in sb.items()]]
def forms(d):
    w = d['word']; got = {}
    for f in d.get('forms') or ():
        x = f.get('form')
        if not x or x == w or ' ' in x or len(x) > 40 or x in ('-', '\u2014', '\u2013') or NOFORM & set(f.get('tags') or ()): continue
        got[x] = 1
        if len(got) >= 400: break
    return list(got)
class Files:
    def __init__(self, d): self.d = d; self.b = collections.defaultdict(list); self.n = collections.Counter(); os.makedirs(d, exist_ok=True)
    def put(self, code, row):
        x = orjson.dumps(row); self.b[code].append(x); self.n[code] += len(x)
        if self.n[code] > 1 << 20: self.flush(code)
    def flush(self, code):
        if self.b[code]:
            with open('%s/%s.jsonl.gz' % (self.d, code), 'ab') as f: f.write(gzip.compress(b'\n'.join(self.b[code]) + b'\n', 5))
        self.b[code] = []; self.n[code] = 0
    def end(self):
        for c in list(self.b): self.flush(c)
def work(i, q, back):
    F = {k: Files('%s/part%d/%s' % (OUT, i, k)) for k in 'wft'}; L = {}
    while True:
        x = q.get()
        if x is None: break
        no, data = x
        for j, line in enumerate(data.split(b'\n')):
            if not line: continue
            try: d = orjson.loads(line)
            except Exception: continue
            code = d.get('lang_code'); seq = no * 100000 + j
            if not code or not d.get('word') or SIMPLE and code != 'en': continue
            l = L.setdefault(code, [d.get('lang') or code, 0, 0, 0]); l[1] += 1
            e = entry(d, seq, code == 'en')
            if e and e[5]: l[2] += 1; l[3] += bool(e[3])
            if code not in WANT: continue
            if e:
                F['w'].put(code, e); fs = e[5] and forms(d)
                if fs: F['f'].put(code, [seq, d['word'], fs])
            if code == 'en' and not SIMPLE:
                tr = list(d.get('translations') or ())
                for s in d.get('senses') or (): tr += s.get('translations') or ()
                for t in tr:
                    c = t.get('lang_code') or t.get('code'); w = t.get('word')
                    if c in WANT and w and len(w) <= 80: F['t'].put(c, [seq, tidy(w), t.get('roman') or '', d['word'], KIND.get(d.get('pos'), ''), cut(tidy(t.get('sense') or ''), 60)])
    for f in F.values(): f.end()
    back.put(L)
def main():
    q = mp.Queue(12); back = mp.Queue(); ps = [mp.Process(target=work, args=(i, q, back)) for i in range(WORKERS)]
    for p in ps: p.start()
    rest = b''; no = 0; got = 0; src = sys.stdin.buffer
    while True:
        b = src.read(BLOCK)
        if not b: break
        got += len(b); k = b.rfind(b'\n')
        if k < 0: rest += b; continue
        q.put((no, rest + b[:k])); rest = b[k + 1:]; no += 1
        if no % 400 == 0: print('%.1f GB read' % (got / 1e9), flush=True)
    if rest: q.put((no, rest))
    for _ in ps: q.put(None)
    langs = {}
    for _ in ps:
        for c, v in back.get().items():
            l = langs.setdefault(c, [v[0], 0, 0, 0])
            for i in (1, 2, 3): l[i] += v[i]
    for p in ps:
        p.join()
        if p.exitcode: sys.exit('a worker failed')
    for k in 'wft':
        os.makedirs('%s/%s' % (OUT, k), exist_ok=True)
        for i in range(WORKERS):
            d = '%s/part%d/%s' % (OUT, i, k)
            for n in sorted(os.listdir(d)):
                with open('%s/%s/%s' % (OUT, k, n), 'ab') as o, open(d + '/' + n, 'rb') as f: o.write(f.read())   # gzip members one after the other are one gzip file
                os.remove(d + '/' + n)
            os.rmdir(d)
    json.dump(langs, open(OUT + '/langs.json', 'w'), ensure_ascii=False)
    print('done: %.1f GB, %d languages, %d entries' % (got / 1e9, len(langs), sum(v[1] for v in langs.values())))
if __name__ == '__main__': main()
