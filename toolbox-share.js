/* Canonical anonymous favorites and privacy-safe toolbox export/import. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RadarToolboxShare=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const EXPORT_SCHEMA='dr-toolbox-v1';
 const REPO_RE=/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
 const text=v=>String(v??'').replace(/[\r\n\u0000-\u001f]+/g,' ').trim();
 function safeHttps(value){
  try{const u=new URL(String(value||''));return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}
 }
 function safeRepoUrl(value,repo){
  try{const u=new URL(String(value||''));return u.protocol==='https:'&&u.hostname==='github.com'&&!u.username&&!u.password&&!u.port&&(u.pathname.toLowerCase()==='/'+repo.toLowerCase()||u.pathname.toLowerCase().startsWith('/'+repo.toLowerCase()+'/'))?u.href:'';}catch{return '';}
 }
 function normalizeItem(raw){
  if(!raw||typeof raw!=='object')return null;
  const rawId=text(raw.id);
  const repo=text(raw.repo||raw.full_name||(rawId.includes('#')?rawId.split('#')[0]:rawId));
  if(!REPO_RE.test(repo))return null;
  const idValid=rawId===repo||(rawId.startsWith(repo+'#')&&/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#[A-Za-z0-9_./-]{1,300}$/.test(rawId)&&!rawId.split('#')[1].split('/').includes('..'));
  const id=idValid?rawId:repo;
  const html_url=safeRepoUrl(raw.html_url,repo)||'https://github.com/'+repo;
  const source=safeRepoUrl(raw.source,repo)||html_url+'#readme';
  const name=text(raw.name)||repo.split('/').pop();
  const description=text(raw.description||raw.desc);
  const homepage=safeHttps(raw.homepage);
  return {...raw,id,repo,full_name:repo,name,description,homepage,html_url,source};
 }
 function mergeSaved(mainItems,labItems){
  const rows=[],by=new Map();
  const add=raw=>{const item=normalizeItem(raw);if(!item)return;const key=item.id.toLowerCase();if(by.has(key)){const i=by.get(key),old=rows[i];rows[i]={...item,...old,description:old.description||item.description,homepage:old.homepage||item.homepage};return;}by.set(key,rows.length);rows.push(item);};
  for(const item of Array.isArray(mainItems)?mainItems:[])add(item);
  if(Array.isArray(labItems)){for(const item of labItems)add(item);}
  else if(labItems&&typeof labItems==='object'){for(const item of Object.values(labItems))add(item);}
  return rows;
 }
 function readJson(storage,key,fallback){try{const v=storage.getItem(key);return v==null?fallback:JSON.parse(v);}catch{return fallback;}}
 function toLabMap(items){const out={},seen=new Set();for(const x of mergeSaved(items,[])){const key=x.repo.toLowerCase();if(seen.has(key)&&x.id!==x.repo)continue;if(!seen.has(key)||x.id===x.repo){out[x.repo]={repo:x.repo,desc:x.description||'',url:x.html_url};seen.add(key);}}return out;}
 function saveUnifiedSaved(storage,items){
  const rows=mergeSaved(items,[]);
  try{
   storage.setItem('dr040_saved',JSON.stringify(rows));
   storage.setItem('radar_proto1_toolbox_v1',JSON.stringify(toLabMap(rows)));
   storage.setItem('dr_unified_saved_migrated_v1','1');
  }catch{}
  return rows;
 }
 function loadUnifiedSaved(storage){
  const main=readJson(storage,'dr040_saved',null);
  const lab=readJson(storage,'radar_proto1_toolbox_v1',{});
  const migrated=storage?.getItem?.('dr_unified_saved_migrated_v1')==='1';
  if(!migrated){return saveUnifiedSaved(storage,mergeSaved(Array.isArray(main)?main:[],lab));}
  if(Array.isArray(main))return mergeSaved(main,[]);
  return saveUnifiedSaved(storage,mergeSaved([],lab));
 }
 function escapeHtml(value){return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
 function buildSharePayload(title,note,items,exportedAt=new Date().toISOString().slice(0,10)){
  return {schema:EXPORT_SCHEMA,exported_at:text(exportedAt),title:text(title)||'我的开源工具箱',note:text(note),privacy_scrubbed:true,items:mergeSaved(items,[]).map(x=>({id:x.id,repo:x.repo,name:x.name,description:x.description,homepage:x.homepage,html_url:x.html_url,source:x.source}))};
 }
 function parseImportPayload(jsonText){
  const data=JSON.parse(String(jsonText||''));
  if(!data||data.schema!==EXPORT_SCHEMA||data.privacy_scrubbed!==true||!Array.isArray(data.items)||data.items.length>1000)throw new Error('无效的工具箱备份格式');
  return mergeSaved(data.items,[]);
 }
 function renderMarkdown(payload){
  const clean=s=>text(s).replace(/([\\`*_{}\[\]()#+.!|>~-])/g,'\\$1');
  const lines=['# '+clean(payload.title),''];
  if(payload.note)lines.push(clean(payload.note),'');
  for(const item of payload.items||[]){
   const repo=normalizeItem(item);if(!repo)continue;
   lines.push(`- **${clean(repo.name)}** (\`${repo.repo}\`): ${clean(repo.description)} ([GitHub](${repo.html_url}))${repo.source&&repo.source!==repo.html_url+'#readme'?` · [项目文档](${repo.source})`:''}${repo.homepage?` · [官网 / 演示](${repo.homepage})`:''}`);
  }
  lines.push('',`> 由 Discovery Radar 本地生成（${clean(payload.exported_at)}），不含个人浏览记录。`);
  return lines.join('\n');
 }
 function renderStandaloneHtml(payload){
  const cards=(payload.items||[]).map(raw=>{
   const item=normalizeItem(raw);if(!item)return '';
   return `<article class="card"><h2>${escapeHtml(item.name)}</h2><div class="repo">${escapeHtml(item.repo)}</div><p>${escapeHtml(item.description)}</p><div class="links">${item.homepage?`<a href="${escapeHtml(item.homepage)}" target="_blank" rel="noopener noreferrer">官网 / 演示 ↗</a>`:''}${item.source&&item.source!==item.html_url+'#readme'?`<a href="${escapeHtml(item.source)}" target="_blank" rel="noopener noreferrer">项目文档 ↗</a>`:''}<a href="${escapeHtml(item.html_url)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a></div></article>`;
  }).join('\n');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(payload.title)}</title><style>*{box-sizing:border-box}body{margin:0;background:#101820;color:#e8f0f2;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif}.wrap{max-width:1000px;margin:auto;padding:28px 18px 48px}h1{font-size:24px;margin:0 0 8px}.sub{color:#a9bbc2;margin:0 0 22px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px}.card{background:#17242d;border:1px solid #314650;border-radius:14px;padding:16px;min-width:0}.card h2{font-size:17px;margin:0}.repo{font-size:12px;color:#92a9b1;overflow-wrap:anywhere}.card p{color:#c0cdd1;min-height:3em}.links{display:flex;gap:14px;flex-wrap:wrap;border-top:1px solid #30424b;padding-top:10px;font-size:13px}.links a{color:#83d6bd}footer{margin-top:24px;color:#8da1a9;font-size:12px}</style></head><body><main class="wrap"><h1>${escapeHtml(payload.title)}</h1><p class="sub">${escapeHtml(payload.note||'由 Discovery Radar 免登录生成的开源工具箱。')}</p><section class="grid">${cards}</section><footer>导出日期：${escapeHtml(payload.exported_at)} · 静态 HTML，不包含个人浏览记录。</footer></main></body></html>`;
 }
 return {EXPORT_SCHEMA,normalizeItem,mergeSaved,toLabMap,saveUnifiedSaved,loadUnifiedSaved,buildSharePayload,parseImportPayload,renderMarkdown,renderStandaloneHtml,escapeHtml};
});
