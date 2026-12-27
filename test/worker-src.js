// The store's worker.js may stand in several files (worker.js brings in the ones beside it). For the tests:
//     source(file)    one text that can be loaded from a data: address: what is brought in stands in as data: addresses
//     modules(file)   the list miniflare wants
const fs = require('fs'), path = require('path');
const FROM = /from "\.\/([\w-]+\.js)"/g;
const source = file => fs.readFileSync(file, 'utf8').replace(FROM, (_, n) => 'from "data:text/javascript;base64,' + Buffer.from(source(path.join(path.dirname(file), n))).toString('base64') + '"');
const names = (file, seen = new Set([path.basename(file)])) => { for (const [, n] of fs.readFileSync(file, 'utf8').matchAll(FROM)) if (!seen.has(n)) { seen.add(n); names(path.join(path.dirname(file), n), seen); } return [...seen]; };
const modules = file => names(file).map(n => ({ type: 'ESModule', path: n, contents: fs.readFileSync(path.join(path.dirname(file), n), 'utf8') }));
module.exports = { source, modules };
