// Put in front of every test by tools/check.py (node --require): the test browser can reach nothing but this machine,
// so no test can ever send a thing to the real store, gallery or lobby server. What a test serves itself (page.route) is not affected.
// Service workers are blocked: a page that is answered from a store on the device would go past what a test serves. test/keep.js, which is about that store, allows them itself.
const path = require('path');
try {
  const { chromium } = require(require.resolve('playwright', { paths: [__dirname] })), launch = chromium.launch;
  chromium.launch = function (o) { o = Object.assign({}, o); o.args = (o.args || []);
    // TEST_GL=vulkan (the runners): draw as the machine the tests were written on does, through a software Vulkan driver, not SwiftShader, which is several times slower
    if (process.env.TEST_GL === 'vulkan') o.args = o.args.filter(a => !/^--use-(gl|angle)=/.test(a)).concat('--use-angle=vulkan', '--ignore-gpu-blocklist', '--disable-gpu-compositing', '--disable-gpu-rasterization', '--disable-gpu-watchdog');
    o.args = o.args.concat('--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost', '--no-proxy-server'); const p = launch.call(this, o); return p.then(b => { const make = b.newContext; b.newContext = q => make.call(b, Object.assign({ serviceWorkers: 'block' }, q)); return b; }); };
} catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
