const { spawn } = require('child_process');
const p = spawn('node', ['node_modules/skillhub/dist/index.js', 'install', 'github'], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
});
p.stdout.pipe(process.stdout);
p.stderr.pipe(process.stderr);
