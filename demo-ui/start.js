// npm run start:new -> real Relay main/preload/backend with the alternative renderer in demo-ui/
const { spawn } = require('child_process');
spawn(require('electron'), [require('path').join(__dirname, '..')], { stdio: 'inherit', env: { ...process.env, RELAY_UI: 'demo-ui/index.html' } }).on('exit', (c) => process.exit(c || 0));
