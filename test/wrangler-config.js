// Reads a wrangler.jsonc (JSON with whole-line and trailing comments).
const fs = require('fs');
module.exports = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/("(?:[^"\\]|\\.)*")|\/\/.*$/gm, (_, text) => text || ''));
