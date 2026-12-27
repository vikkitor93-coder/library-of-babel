// A // comment put in the middle of a long line swallows the code after it, and the page still loads. This has happened three times.
// Every // comment in src/*.js is looked at (strings, templates, regular expressions and block comments are stepped over) and fails if
// its words look like code that should run.      node test/comments.js [files...]
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'src');
// the // comments of a source: [{ line, text }]. A small reader, enough for these sources: a / starts a regular expression where no value stands before it
function comments(src) {
  const out = [], stack = []; let i = 0, line = 1, last = '';   // last: the last character or word of code
  const skip = n => { for (const c of src.slice(i, i + n)) if (c === '\n') line++; i += n; };
  const string = q => { let j = i + 1; while (j < src.length && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1; skip(j + 1 - i); };
  const template = () => { let j = i; while (j < src.length) { if (src[j] === '\\') j += 2; else if (src[j] === '`') { skip(j + 1 - i); last = ')'; return; } else if (src[j] === '$' && src[j + 1] === '{') { skip(j + 2 - i); stack.push('`'); last = '{'; return; } else j++; } skip(j - i); };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = src.length; out.push({ line, text: src.slice(i + 2, j), before: src.slice(src.lastIndexOf('\n', i) + 1, i) }); i = j; }
    else if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2); skip((j < 0 ? src.length : j + 2) - i); }
    else if (c === '"' || c === "'") { string(c); last = ')'; }
    else if (c === '`') { skip(1); template(); }
    else if (c === '/' && (last === '' || /^([(,=:[!&|?{};+\-*%<>~^]|return|typeof|case|in|of|delete|void|new|do|else|yield|await)$/.test(last))) { let j = i + 1, set = false; while (j < src.length && src[j] !== '\n' && (set || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') set = true; else if (src[j] === ']') set = false; j++; } skip(j + 1 - i); last = ')'; }
    else if (/[\w$]/.test(c)) { let j = i + 1; while (j < src.length && /[\w$]/.test(src[j])) j++; last = src.slice(i, j); i = j; }
    else { if (c === '{') stack.push('{'); else if (c === '}' && stack.pop() === '`') { skip(1); template(); continue; } if (!/\s/.test(c)) last = c; skip(1); }
  }
  return out;
}
// does this look like code that was meant to run?
const SIGNS = [
  /[;{}]\s*(const|let|var)\s+[\w$[{][^;]*=/, /[;{}]\s*(if|for|while|switch)\s*\(.*\)/, /[;{}]\s*return\b[^;]*;/,
  /(^|[;{}])\s*(await\s+)?[\w$]+(\.[\w$]+)*\([^()]*(\([^()]*\))*[^()]*\)\s*;/,   // a call that ends in ;
  /(^|[;{}])\s*[\w$]+(\.[\w$]+|\[[\w$]+\])+\s*[-+*/|&]?=(?!=)(?!\s*(?!new |await )[\w$]+\s+[\w$])[^;]*;/,   // an assignment to a field that ends in ;
  /\b(const|let)\s+[\w$]+\s*=[^;]*;/,
  /\b(if|while) \((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*(?:return\b|[\w$]+(\.[\w$]+)*(\s*[-+*/|&]?=(?!=)|\+\+|\())[^;]*;/,   // a condition and what follows from it, behind words
];
const closes = t => { const bare = t.replace(/"[^"]*"|`[^`]*`|\(\w\)|\b\d\)|[:;]-?[()]/g, ''); let n = { '(': 0, '[': 0, '{': 0 }; for (const c of bare) { if (c in n) n[c]++; const o = { ')': '(', ']': '[', '}': '{' }[c]; if (o && --n[o] < 0) return true; } return false; };   // shuts something that the code before it opened
// (the second sign only where the code before it on the line leaves a bracket open: a comment over several lines shuts brackets of its own)
const open = t => { const n = c => t.split(c).length - 1; return n('(') > n(')') || n('[') > n(']') || n('{') > n('}'); };
const looks = c => SIGNS.some(r => r.test(c.text.replace(/\b\w\([\d.]+\)/g, ''))) ||   // (f(0..1) is how a range is written)
   open(c.before) && closes(c.text);

const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(SRC).filter(f => f.endsWith('.js') && !/^(art-img|art-gi|lobby-gi|series-data)\.js$/.test(f)).map(f => path.join(SRC, f));
let fails = 0; const ok = (n, p) => { if (!p) fails++; console.log((p ? 'PASS ' : 'FAIL ') + n); };
// the reader itself
const found = s => comments(s).filter(looks).length;
ok('it sees code behind a comment', found('if (a) return;   // why const m = Math.max(w, h), cv = 1; cv.width = m;') === 1 && found('x(); // note } else { y(); }') === 1 && found('a(); // then b(); c();') === 1 && found('n++; // the first after a stop if (a.b && c()) d.e = (d.e || 0) + 1;') === 1);
ok('and leaves words alone, and // inside strings, templates and expressions', found("const u = 'http://a/b; x();', r = /\\/\\/ y();/g, t = `//${'}'} z();`;   // a word (or two); and more") === 0);
let looked = 0;
for (const f of files) for (const c of comments(fs.readFileSync(f, 'utf8'))) { looked++; if (looks(c)) ok(path.basename(f) + ':' + c.line + '  //' + c.text.slice(0, 200), false); }
ok('no code behind a // comment (' + looked + ' comments in ' + files.length + ' files)', fails === 0 && looked > 200);
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
