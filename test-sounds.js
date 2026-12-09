// Sound switches and alert titles. node test-sounds.js
const assert = require('assert'), { createAlerts, soundOn, canNotifyComplete } = require('./notifications');
assert(soundOn({}, 'step') && soundOn(undefined, 'flow'), 'default on');
assert(!soundOn({ master: false }, 'failure'), 'master mute silences everything');
assert(!soundOn({ step: false }, 'complete') && soundOn({ step: false }, 'flow') && soundOn({ step: false }, 'question'), 'each sound has its own switch; complete is the step sound');
const played = [], toasts = []; let prefs = {};
const a = createAlerts({ windows: () => [], Notification: { isSupported: () => false }, badges: {}, icon: '', playSound: (k) => played.push(k), openSession() {}, prefs: () => prefs });
a.notify('complete', { sid: 's', from: 'claude', text: 'x' }); a.notify('flow', {}); a.notify('flow', {}); assert.deepStrictEqual(played, ['complete', 'flow', 'flow'], 'notify plays what it is asked; the caller sends flow once');
prefs = { master: false }; a.notify('failure', {}); a.notify('question', {}); assert.strictEqual(played.length, 3, 'muted: nothing plays');
prefs = { flow: false }; a.notify('flow', {}); a.notify('failure', {}); assert.deepStrictEqual(played.slice(3), ['failure']);
assert(canNotifyComplete({ msg: { from: 'claude' } }) && !canNotifyComplete({ msg: { from: 'claude', failure: true } }), 'existing rule unchanged');
const fs = require('fs'); for (const f of ['step', 'flow', 'question', 'failure', 'complete']) assert(fs.statSync(require('path').join(__dirname, 'assets', f + '.wav')).size > 1000, f + '.wav exists');
console.log('sounds ok');
