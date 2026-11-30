const assert=require('node:assert/strict');
const S=require('../toolbox-share.js');
class MemoryStorage{constructor(seed={}){this.m=new Map(Object.entries(seed));}getItem(k){return this.m.has(k)?this.m.get(k):null;}setItem(k,v){this.m.set(k,String(v));}removeItem(k){this.m.delete(k);}}
const storage=new MemoryStorage({
 'dr040_saved':JSON.stringify([{id:'qgis/QGIS',repo:'qgis/QGIS',name:'QGIS',description:'Desktop GIS'},{id:'anthropics/skills#skills/skill-creator/SKILL.md',repo:'anthropics/skills',name:'skill-creator',description:'Skill one'},{id:'anthropics/skills#skills/review/SKILL.md',repo:'anthropics/skills',name:'review',description:'Skill two'}]),
 'radar_proto1_toolbox_v1':JSON.stringify({'qgis/QGIS':{repo:'qgis/QGIS',desc:'legacy copy',url:'https://github.com/qgis/QGIS'},'localsend/localsend':{repo:'localsend/localsend',desc:'Send files',url:'https://github.com/localsend/localsend'}})
});
const rows=S.loadUnifiedSaved(storage);
assert.equal(rows.length,4,'legacy lab favorites should merge while distinct Skill files from one repo remain separate');
assert.equal(rows.filter(x=>x.repo==='anthropics/skills').length,2);
assert.equal(JSON.parse(storage.getItem('dr040_saved')).length,4);
assert.equal(Object.keys(JSON.parse(storage.getItem('radar_proto1_toolbox_v1'))).length,3);
const payload=S.buildSharePayload('我的工具箱','发给朋友',[
 {id:'qgis/QGIS',repo:'qgis/QGIS',name:'<QGIS>',description:'<script>alert(1)</script>',html_url:'javascript:alert(1)',homepage:'javascript:alert(1)',seen_repos:['private/repo'],hidden_repos:['secret/repo']},
 {id:'localsend/localsend',repo:'localsend/localsend',name:'LocalSend',description:'Local transfer',homepage:'https://localsend.org/'}
],'2026-11-30');
assert.equal(payload.items.length,2);
assert.ok(!JSON.stringify(payload).includes('seen_repos'));
assert.ok(!JSON.stringify(payload).includes('hidden_repos'));
assert.equal(payload.items[0].html_url,'https://github.com/qgis/QGIS');
assert.equal(payload.items[0].homepage,'');
const html=S.renderStandaloneHtml(payload);
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
assert.ok(!html.includes('<script>'));
assert.ok(html.includes('rel="noopener noreferrer"'));
assert.ok(html.includes('项目文档')===false,'non-skill repo exports do not add an unnecessary deep link');
const md=S.renderMarkdown(payload);
assert.ok(md.includes('https://github.com/qgis/QGIS'));
const imported=S.parseImportPayload(JSON.stringify(payload));
assert.equal(imported.length,2);
assert.throws(()=>S.parseImportPayload(JSON.stringify({...payload,privacy_scrubbed:false})),/无效/);
assert.equal(S.parseImportPayload(JSON.stringify({...payload,items:[{repo:'javascript:alert(1)'}]})).length,0,'unsafe repo identifiers are rejected');
const safe=S.parseImportPayload(JSON.stringify({...payload,items:[{repo:'evil/../../x',name:'bad'}]}));
assert.equal(safe.length,0,'invalid repo names are dropped');
const skillRows=S.mergeSaved([{id:'anthropics/skills#skills/a/SKILL.md',repo:'anthropics/skills',name:'A'},{id:'anthropics/skills#skills/b/SKILL.md',repo:'anthropics/skills',name:'B'}],[]);
assert.equal(skillRows.length,2,'same repository can contain separately saved skill files');
const skillPayload=S.buildSharePayload('Skills','',skillRows,'2026-11-30');
assert.equal(S.parseImportPayload(JSON.stringify(skillPayload)).length,2,'backup preserves distinct skill IDs');
console.log('PASS toolbox share: main/lab favorites unify, exports strip private state, HTML escapes untrusted text, JSON restore validates.');
