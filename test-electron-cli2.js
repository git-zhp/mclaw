const { spawn } = require('child_process');
const p = spawn('node_modules/.bin/electron', ['test-electron-argv.js', '--help'], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
});
p.stdout.pipe(process.stdout);
p.stderr.pipe(process.stderr);
