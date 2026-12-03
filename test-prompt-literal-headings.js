const assert=require('assert'),{normalPrompt}=require('./normal-code');
const literal='Please document this header:\n\nRelay chat/factory management (current project only):\nThis is example documentation, not generated metadata.\nKeep this final requirement.';
const s={messages:[{from:'user',text:literal},{from:'codex',text:'Acknowledged'},{from:'user',text:'Continue'}]};
const p=normalPrompt(s,'codex',false,{efficient:true});assert(p.includes(literal),'literal protocol headers and trailing user requirements survive later replay');
const headers=['input requests (missing user data):','required skills for this step (assigned):','chat status (live when sent):','arrow conditions (evaluate after completing this task):'];
for(const h of headers){const t='Explain this:\n\nRelay '+h+'\nLiteral body.\nFinal user requirement.';assert(normalPrompt({messages:[{from:'user',text:t}]},'codex',true,{efficient:true}).endsWith(t),'literal '+h+' is kept');}
console.log('ok literal Relay headings and trailing requirements preserved in fresh and resumed prompts');
