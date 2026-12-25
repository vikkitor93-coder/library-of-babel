// Where the things outside this folder are that some tests read: beside the repository when they are there, else in the repository itself.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), up = path.join(root, '..'), first = (...p) => p.find(x => fs.existsSync(x)) || p[p.length - 1];
module.exports = {
  worker: first(path.join(up, 'library-of-babel/servers/share/worker.js'), path.join(root, 'servers/share/worker.js')),
  gifWorker: first(path.join(up, 'pubgif/servers/share/worker.js'), path.join(root, 'servers/share/worker.js')),
  // the store with "Found by visitors" (until it is in the public repository's main)
  foundWorker: first(path.join(up, 'n-found-server/servers/share/worker.js'), path.join(up, 'library-of-babel/servers/share/worker.js'), path.join(root, 'servers/share/worker.js')),
  live: first(path.join(up, 'n-mp-server/servers/live/live.js'), path.join(root, 'servers/live/live.js')),
  // the server for the lobby as it was first deployed
  oldLive: () => execFileSync('git', ['-C', first(path.join(up, 'library-of-babel'), root), 'show', 'fc68392:servers/live/live.js'], { encoding: 'utf8' }),
  miniflare: first(path.join(up, 'n-store-tools'), __dirname),
  pics: path.join(__dirname, 'shots') + path.sep,
};
