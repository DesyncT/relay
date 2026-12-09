// Run after npm run dist: verify the shipped archive contains unmodified source bytes.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),asar=require('@electron/asar');
const archive=path.join(__dirname,'dist/win-unpacked/resources/app.asar'),entries=new Set(asar.listPackage(archive).map(n=>n.replace(/\\/g,'/')));
let count=0;
for(const name of fs.readdirSync(__dirname)) {
 if(!/\.(js|css|html|json)$/.test(name) || name === 'package.json' || name.startsWith('test-') || !entries.has('/'+name))continue;
 assert.ok(asar.extractFile(archive,name).equals(fs.readFileSync(path.join(__dirname,name))),name+' must match the source bytes');count++;
}
assert.equal(JSON.parse(asar.extractFile(archive,'package.json')).version,require('./package.json').version);
for(const name of ['backgrounds.js','notifications.js','account-usage.js','usage-recovery.js','easycode-design.js','assets/question-badge.png','assets/complete-badge.png','assets/question.wav','assets/complete.wav','assets/failure.wav']) {
 assert.ok(entries.has('/'+name),name+' must ship');assert.ok(asar.extractFile(archive,name).equals(fs.readFileSync(path.join(__dirname,name))),name+' must match source');
}
assert.ok(!entries.has('/test-background.webm'),'Test media must not ship');
for(const name of ['demo-ui/index.html','demo-ui/app.js','demo-ui/flow-watch.js','demo-ui/flow-watch.css','demo-ui/flow.js','demo-ui/management.js','demo-ui/discord-settings.js','demo-ui/visual-prefs.js','prompt-context.js','normal-code.js','updater.js']) {
 assert.ok(entries.has('/'+name),name+' must ship');assert.ok(asar.extractFile(archive,name).equals(fs.readFileSync(path.join(__dirname,name))),name+' must match source');
}
assert.ok(![...entries].some(name=>/^\/(?:\.relay|\.git|\.agents|\.claude|src|tools|docs)\//.test(name)),'Local backups, source tools and development data must not ship');
assert.ok(entries.has('/renderer-dist/index.html'),'The phone page (renderer-dist) must ship: run npm run build:ui before packaging');
assert.ok(!entries.has('/run-all-checks.js'),'The check runner must not ship');
assert.ok(![...entries].some(name=>/^\/(?:demo-ui\/)?(?:test-|check-|check\.js$)/.test(name)),'Development checks must not ship');
assert.ok(!entries.has('/package-lock.json'),'Dependency lockfile is build-only');
const config=fs.readFileSync(path.join(__dirname,'dist/win-unpacked/resources/app-update.yml'),'utf8');
assert.match(config,/provider: github/);assert.match(config,/owner: DesyncT/);assert.match(config,/repo: relay/);
const manifest=fs.readFileSync(path.join(__dirname,'dist/latest.yml'),'utf8');
assert.ok(manifest.includes('version: '+require('./package.json').version),'Update manifest matches the installed version');
assert.ok(fs.existsSync(path.join(__dirname,'dist','Relay-Setup-'+require('./package.json').version+'.exe')),'NSIS installer exists');
assert.ok(fs.existsSync(path.join(__dirname,'dist','Relay-Setup-'+require('./package.json').version+'.exe.blockmap')),'Updater blockmap exists');
const metadata=require('js-yaml').load(manifest), installer=fs.readFileSync(path.join(__dirname,'dist','Relay-Setup-'+require('./package.json').version+'.exe'));
const checksum=require('crypto').createHash('sha512').update(installer).digest('base64');
assert.equal(metadata.sha512,checksum,'Update manifest SHA-512 matches the installer');
assert.equal(metadata.files[0].sha512,checksum,'File metadata checksum matches the installer');
assert.equal(metadata.files[0].size,installer.length,'Update manifest size matches the installer');
assert.ok(count>10);assert.ok(![...entries].some(name=>name.endsWith('.log')),'Runtime logs must not ship');
console.log('Packaged source integrity passed: '+count+' files');
