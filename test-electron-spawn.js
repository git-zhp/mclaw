const { spawn } = require('child_process');
console.log(process.execPath);
const p = spawn(process.execPath, ['node_modules/skillhub/dist/index.js', '--help'], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
});
p.stdout.pipe(process.stdout);
p.stderr.pipe(process.stderr);
p.on('close', code => process.exit(code));
