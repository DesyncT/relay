const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createSessions } = require('./sessions');
const { normalPrompt } = require('./normal-code');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-chat-job-'));
try {
 let store = createSessions({dataDir:dir});
 const project = store.addProject(dir), chat = store.createSession(project.id);
 store.appendMessage(chat.id, {from:'user',text:'Original request',at:1});
 store.updateSession(chat.id, {bio:'Review accessibility.\nKeep user data.',title:'Accessibility reviewer'});
 store.flushSync(); store = createSessions({dataDir:dir});
 let saved = store.getSession(chat.id);
 assert.equal(saved.bio, 'Review accessibility.\nKeep user data.');
 assert.equal(saved.title, 'Accessibility reviewer');
 assert.equal(saved.auto, false);
 assert.equal(saved.messages[0].text, 'Original request');
 for (const resumed of [false,true]) for (const text of ['Manual request','Input from builder:\nConveyor result']) {
   const prompt = normalPrompt({...saved,messages:[...saved.messages,{from:'user',text}]},'codex',resumed);
   assert(prompt.includes(saved.bio));
   assert(prompt.includes(saved.title));
   assert(prompt.endsWith(text));
 }
 store.updateSession(chat.id, {bio:''});
 assert(!normalPrompt(store.getSession(chat.id),'codex',true).includes('Review accessibility.'));
 assert.match(normalPrompt(store.getSession(chat.id),'codex',true), /Earlier saved chat instructions have been cleared/);
 store.updateSession(chat.id, {bio:'Keep this role'});
 store.clearSession(chat.id);
 store.flushSync(); assert.equal(createSessions({dataDir:dir}).getSession(chat.id).bio, 'Keep this role');
 assert.equal(createSessions({dataDir:dir}).getSession(chat.id).title, 'Accessibility reviewer');
 console.log('Chat job persistence, preserved history, manual/conveyor prompts, resumed prompts, clearing instructions and clearing history passed');
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
