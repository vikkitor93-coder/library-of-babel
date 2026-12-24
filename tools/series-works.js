// The real series of the front page (SERIES.md): which books make a pair, where their text comes from and how it is cleaned (tools/series.js reads this).
// Every text is a plain-text file of Project Gutenberg that is public domain in the USA. parts: [first volume, second volume], each { ebook, repo, title, year, from, to, sub }.
// A heading is a line that begins with "# ". seed: what the search starts from; another seed = the pair stands somewhere else (and has to be searched again).
const num = (re, word) => [re, (m, n, t) => '\n# ' + (word || 'CHAPTER') + ' ' + n + '. ' + t.replace(/\s*\n\s*/g, ' ').replace(/\.$/, '') + '\n\n'];
const two = kind => [new RegExp('^' + kind + ' ([IVXLC\\d]+)\\.?\\n+((?:[^\\n]+\\n)+?)\\n', 'gm'), (m, n, t) => '\n# ' + kind + ' ' + n + '. ' + t.trim().replace(/\s*\n\s*/g, ' ').replace(/(\w{2,})\.$/, '$1') + '\n\n'];
const NOPIC = [/^\[Illustration[^\]]*\]\n/gm, '', 1];   // the 1 says: it is all right if there is none
const heads = list => [new RegExp('^(' + list.join('|') + ')$', 'gm'), (m, t) => '\n# ' + t + '\n'];

const SERIES = [
  { id: 'oz', slip: 'The first two Oz books', title: 'Oz, the first two books', by: 'L. Frank Baum', year: 1900, seed: 202,
    note: 'A girl from Kansas lands where scarecrows talk. Four years later a boy runs away from a witch and finds the same country.',
    parts: [
      { ebook: 55, repo: 'The-Wonderful-Wizard-of-Oz_55', title: 'The Wonderful Wizard of Oz', year: 1900, from: /^Introduction$/m, sub: [[/^Introduction$/m, '\n# INTRODUCTION\n'], [/^THE WONDERFUL WIZARD OF OZ\n/m, ''], num(/^[ \t]*(\d+)\.  (.+)$/gm), NOPIC] },
      { ebook: 54, repo: 'The-Marvelous-Land-of-Oz_54', title: 'The Marvelous Land of Oz', year: 1904, from: /^Finally I promised one little girl/m,
        sub: [[/^[ \t]*LIST OF CHAPTERS[\s\S]*?(?=^7 {3,}Tip)/m, ''], [/^.*line-art drawing.*$/gim, ''], [/^\d{1,3}$/gm, '', 1], [/^[ \t]*The End[ \t]*$/m, ''], [/([^.!?"\u201d:;\n])\n{2,}(?=[a-z])/g, '$1\n', 1], ((n) => [/^\d{1,3} {3,}(.+)$/gm, (m, t) => '\n# CHAPTER ' + (++n) + '. ' + t.trim() + '\n'])(0)] },
    ] },
  { id: 'alice', slip: 'Alice, both books', title: 'Alice, in Wonderland and after', by: 'Lewis Carroll', year: 1865, seed: 1865,
    note: 'Down the rabbit-hole, and six years later through the looking-glass.',
    parts: [
      { ebook: 11, repo: 'Alice-s-Adventures-in-Wonderland_11', title: 'Alice\u2019s Adventures in Wonderland', year: 1865, from: /^CHAPTER I\. Down/m, sub: [num(/^CHAPTER ([IVXL]+)\. (.+)$/gm), [/^[ \t]*THE END[ \t]*$/m, '', 1]] },
      { ebook: 12, repo: 'Through-the-Looking-Glass_12', title: 'Through the Looking-Glass', year: 1871, from: /^CHAPTER I\. Looking-Glass/m, sub: [num(/^CHAPTER ([IVXL]+)\. (.+)$/gm), [/^[ \t]*THE END[ \t]*$/m, '', 1]] },
    ] },
  { id: 'holmes', slip: 'Holmes, the first two', title: 'Sherlock Holmes, the first two', by: 'Arthur Conan Doyle', year: 1887, seed: 1887,
    note: 'Holmes meets Watson over a death in an empty house, and then a woman asks about a pearl that comes every year.',
    parts: [
      { ebook: 244, repo: 'A-Study-in-Scarlet_244', title: 'A Study in Scarlet', year: 1887, from: /^PART I\.$/m, to: /^ORIGINAL TRANSCRIBER\u2019S NOTES:/m,
        sub: [[/ ?\[\d+\]/g, ''], [/^PART I\.$/m, '\n# PART I\n'], [/^PART II\. _The Country of the Saints\._$/m, '\n# PART II. THE COUNTRY OF THE SAINTS\n'], num(/^CHAPTER ([IVXL]+)\. (.+)$/gm)] },
      { ebook: 2097, repo: 'The-Sign-of-the-Four_2097', title: 'The Sign of the Four', year: 1890, from: /^Chapter I$/m, sub: [two('Chapter')] },
    ] },
  { id: 'jungle', slip: 'The two Jungle Books', title: 'The two Jungle Books', by: 'Rudyard Kipling', year: 1894, seed: 1894,
    note: 'A child is brought up by wolves in India; between his stories there are a white seal, a mongoose and the elephants.',
    parts: [
      { ebook: 236, repo: 'The-Jungle-Book_236', title: 'The Jungle Book', year: 1894, from: [/^Mowgli\u2019s Brothers$/m, 0],
        sub: [heads(['Mowgli\u2019s Brothers', 'Kaa\u2019s Hunting', '\u201cTiger! Tiger!\u201d', 'The White Seal', '\u201cRikki-Tikki-Tavi\u201d', 'Toomai of the Elephants', 'Her Majesty\u2019s Servants'])] },
      { ebook: 1937, repo: 'The-Second-Jungle-Book_1937', title: 'The Second Jungle Book', year: 1895, from: /^HOW FEAR CAME$/m,
        sub: [heads(['HOW FEAR CAME', 'THE MIRACLE OF PURUN BHAGAT', 'LETTING IN THE JUNGLE', 'THE UNDERTAKERS', 'THE KING\u2019S ANKUS', 'QUIQUERN', 'RED DOG', 'THE SPRING RUNNING'])] },
    ] },
];
const card = S => ({ id: S.id, slip: S.slip, title: S.title, by: S.by, year: S.year, note: S.note });
module.exports = { SERIES, card };
