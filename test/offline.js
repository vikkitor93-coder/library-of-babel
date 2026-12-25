// Put in front of every test by tools/check.py (node --require): the test browser can reach nothing but this machine,
// so no test can ever send a thing to the real store, gallery or lobby server. What a test serves itself (page.route) is not affected.
const path = require('path');
try {
  const { chromium } = require(require.resolve('playwright', { paths: [__dirname] })), launch = chromium.launch;
  chromium.launch = function (o) { o = Object.assign({}, o); o.args = (o.args || []).concat('--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost', '--no-proxy-server'); return launch.call(this, o); };
} catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
