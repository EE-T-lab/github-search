/* Public website transport: read-only GitHub REST, anonymous, bounded, no local Python. */
(function(root){'use strict';
 const repoRE=/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 function create({plans,read=()=>null,write=()=>{},fetcher=(...args)=>fetch(...args),clock=()=>Date.now(),wait=ms=>new Promise(r=>setTimeout(r,ms)),withBudgetLock=(_,fn)=>fn(),media:mediaEnabled=true,allowed=()=>true}){
  const pending={search:null,core:null},last={search:0,core:0},cache=new Map(),known=new Map(),searchInFlight=new Map(),detailsInFlight=new Map();
  let reportedSearchLimit=0;
  const pause=(text)=>({limited:true,status:text,items:[],total:0,more:false});
  function cleanMeta(m){
   if(!m||!repoRE.test(m.full_name)||!allowed(m.full_name)||m.private||!Number.isInteger(m.stargazers_count)||!Number.isInteger(m.forks_count)||m.stargazers_count<0||m.forks_count<0)return null;
   const repo=m.full_name,description=String(m.description||'').slice(0,2000),topics=Array.isArray(m.topics)?m.topics.filter(x=>typeof x==='string').slice(0,30):[],text=[repo,description,...topics].join(' '),now=new Date(clock()).toISOString();
   let category=/\b(skills?|mcp|agents?)\b/i.test(text)?'skills':/\b(datasets?|model weights|llm|machine.learning|models?)\b/i.test(text)?'data':/\b(library|framework|sdk|developer.tools|api)\b/i.test(text)?'dev':/\b(app|application|desktop|editor|game|gui|software|gis)\b/i.test(text)?'software':'dev';
   return {id:repo,repo,full_name:repo,name:repo.split('/')[1],html_url:'https://github.com/'+repo,source:'https://github.com/'+repo+'#readme',api_source:'https://api.github.com',api_url:'https://api.github.com/repos/'+repo,github_id:m.id??null,fork:!!m.fork,homepage:typeof m.homepage==='string'?m.homepage:'',archived:!!m.archived,disabled:!!m.disabled,description,raw_intro:description,features:[],raw_features:[],topics,category,funny:/\b(game|creative|funny|joke|sandbox|generative.art|visualization|simulation)\b/i.test(text),is_skill:false,origin:'live_metadata',zh:/[\u3400-\u9fff]/.test(description),stargazers_count:m.stargazers_count,forks_count:m.forks_count,created_at:m.created_at||null,updated_at:m.updated_at||null,pushed_at:m.pushed_at||null,default_branch:m.default_branch||'HEAD',metrics_observed_at:now,forks_observed_at:now,observed_at:now,history:[]};
  }
  async function get(path,kind){
   // Search 与 Core 使用独立的并发槽位和节流时钟；README 补充不能阻塞用户主动搜索，反之亦然。
   const resource=path.startsWith('/repos/')?'core':'search';
   if(pending[resource]){
    if(kind==='feed')return pause('正在处理另一项 GitHub 搜索，请稍后继续。');
    await pending[resource].catch(()=>{});
    if(pending[resource])return pause('正在读取其他项目，请稍后重试。');
   }
   const holdKey='hold:'+resource;
   const resourceLabel=resource==='search'?'搜索':'README 读取';
   const run=(async()=>{
    await wait(Math.max(0,1200-(clock()-last[resource])));
    const blocked=await withBudgetLock(resource,()=>{
     const now=clock();
     const holdUntil=Math.max(Number(read(holdKey))||0,resource==='search'?(Number(read('hold'))||0):0);
     if(holdUntil>now)return pause('GitHub '+resourceLabel+'请求冷却中，约 '+Math.ceil((holdUntil-now)/1000)+' 秒后可再试。');
     const historyKey=resource==='core'?'history_core':'history',saved=read(historyKey);
     const windowMs=resource==='core'?3600000:60000;
     const history=(Array.isArray(saved)?saved:[]).filter(t=>Number.isFinite(t)&&now-t>=0&&now-t<windowMs);
     const minute=history.filter(t=>now-t<60000).length;
     const searchLimit=Math.min(6,reportedSearchLimit||6);
     const minuteLimit=resource==='core'?6:kind==='feed'?Math.min(4,searchLimit):searchLimit;
     if((resource==='core'&&history.length>=30)||minute>=minuteLimit)return pause('GitHub '+resourceLabel+'请求预算暂时用完，已有内容仍可浏览。');
     last[resource]=now;
     write(historyKey,[...history,now]);
     return null;
    });
    if(blocked)return blocked;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try{
     const r=await fetcher('https://api.github.com'+path,{method:'GET',headers:{Accept:'application/vnd.github+json'},credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});
     const remaining=r.headers.get('x-ratelimit-remaining');
     const advertised=Number(r.headers.get('x-ratelimit-limit'));
     if(resource==='search'&&r.headers.get('x-ratelimit-resource')==='search'&&Number.isInteger(advertised)&&advertised>0)
      reportedSearchLimit=advertised;
     const reset=Number(r.headers.get('x-ratelimit-reset'))*1000;
     const retryHeader=r.headers.get('retry-after');
     const retry=retryHeader&&(/^\d+$/.test(retryHeader)?clock()+Number(retryHeader)*1000:Date.parse(retryHeader));
     if(r.status===403||r.status===429||remaining==='0'){
      const limited=r.status===403||r.status===429;
      const responseAt=clock();
      const advised=Math.max(remaining==='0'&&Number.isFinite(reset)?reset:0,Number.isFinite(retry)?retry:0);
      const until=advised>responseAt?advised:responseAt+60000;
      await withBudgetLock(resource,()=>write(holdKey,Math.max(Number(read(holdKey))||0,until)));
      if(limited)return pause('GitHub 官方 API 暂时限流，约 '+Math.ceil((until-clock())/1000)+' 秒后可再试。');
     }
     if(!r.ok)return {error:true,http_status:r.status,status:'GitHub 返回 HTTP '+r.status};
     return {payload:await r.json(),link:r.headers.get('link')||''};
    }catch{return {error:true,status:'GitHub 暂时无法连接，保留已有内容。'};}finally{clearTimeout(timer);}
   })();pending[resource]=run;try{return await run;}finally{if(pending[resource]===run)pending[resource]=null;}
  }
  async function search(q,page,kind='search',force=false,name=false){
   const exact=repoRE.test(q);
   const lookup=exact?'repo:'+q:name?q+' in:name':q;
   const path='/search/repositories?'+new URLSearchParams({q:lookup,per_page:100,page:String(page)});
   const key=JSON.stringify([lookup.toLowerCase(),page]),old=cache.get(key);
   const permitted=value=>({...value,items:value.items?.filter(x=>allowed(x.repo))});
   if(!force&&old&&clock()>=old.at&&clock()-old.at<120000)
    return permitted({...old.value,cached:true,status:'历史 API 查询缓存 · '+new Date(old.at).toLocaleString('zh-CN')});
   if(searchInFlight.has(key))return permitted(await searchInFlight.get(key));
   const active=exact?searchExact(q,page,key):searchPage(path,page,kind,key);
   searchInFlight.set(key,active);
   try{return permitted(await active);}finally{searchInFlight.delete(key);}
  }
  function saveSearch(key,value){
   if(!value.incomplete){cache.delete(key);cache.set(key,{at:clock(),value});}
   while(cache.size>24)cache.delete(cache.keys().next().value);
   return value;
  }
  async function searchExact(repo,page,key){
   if(page!==1||!allowed(repo))return {items:[],page,total:0,more:false,status:'此 GitHub 仓库暂不可展示。'};
   const result=await get('/repos/'+repo,'detail');
   if(!result.payload&&result.http_status!==404)return {...result,page};
   const item=result.payload?cleanMeta(result.payload):null;
   if(result.payload&&(!item||item.repo.toLowerCase()!==repo.toLowerCase()))return {error:true,status:'没有取得可确认的 GitHub 公开仓库。'};
   if(item)known.set(item.repo.toLowerCase(),item);
   return saveSearch(key,{items:item?[item]:[],page,total:item?1:0,more:false,incomplete:false,cached:false,
    checked_at:new Date(clock()).toISOString(),
    status:item?'已直接核对 GitHub 官方仓库。':'未找到此公开 GitHub 仓库。'});
  }
  async function searchPage(path,page,kind,key){
   const result=await get(path,kind);
   if(!result.payload)return {...result,page};
   const data=result.payload;
   if(!Array.isArray(data.items)||!Number.isInteger(data.total_count))return {error:true,status:'GitHub 返回的数据格式无效。'};
   const raw=data.items,unique=new Map();
   raw.forEach((meta,i)=>{
    const item=cleanMeta(meta);if(!item)return;
    const id=Number.isSafeInteger(item.github_id)&&item.github_id>0?'github:'+item.github_id:item.repo.toLowerCase();
    if(!unique.has(id))unique.set(id,{...item,githubRank:(page-1)*100+i+1});
   });
   const items=[...unique.values()];
   for(const x of items)if(!known.has(x.repo.toLowerCase()))known.set(x.repo.toLowerCase(),x);
   while(known.size>5000)known.delete(known.keys().next().value);
   const total=data.total_count;
   const value={items,page,total,more:page<10&&(/rel="next"/.test(result.link)||raw.length===100&&page*100<Math.min(1000,total)),
    incomplete:!!data.incomplete_results,cached:false,checked_at:new Date(clock()).toISOString(),
    status:data.incomplete_results?'GitHub 实时搜索返回部分结果。':items.length?'已完成 GitHub 实时搜索。':'已查询 GitHub，未取得匹配的公开仓库。'};
   return saveSearch(key,value);
  }
  async function feed(body){
   const scene=typeof body.scene==='string'&&/^[a-z0-9_-]{1,32}$/i.test(body.scene)?body.scene:'';
   const lane=typeof body.lane==='string'&&/^(top|recent)$/.test(body.lane)?body.lane:'';
   const scope=scene?'scene:'+scene:lane?'lane:'+lane:'general';
   const plan=plans[scope];
   if(!Array.isArray(plan?.slots)||!plan.slots.length||!Array.isArray(plan.queries)||!plan.queries.length)return {error:true,status:'未知发现栏目。'};
   let cursor=Math.max(0,Math.floor(Number(read('cursor:'+scope))||0));
   let limits=read('limits:'+scope)||{};
   if(typeof limits!=='object'||Array.isArray(limits))limits={};
   const initialKnown=new Set(known.keys());
   const seen=new Set((Array.isArray(read('seen'))?read('seen'):[]).map(x=>String(x).toLowerCase()));
   const hidden=new Set((Array.isArray(read('hidden'))?read('hidden'):[]).map(x=>String(x).toLowerCase()));
   const collected=new Map(),topics=[],checked=[];
   const maxAttempts=body.expand===true?2:1;
   let total=0,allCached=true,incomplete=false,limited=false,failed=false,more=false,lastStatus='';
   const countNew=()=>[...collected.values()].filter(x=>!initialKnown.has(x.repo.toLowerCase())&&!seen.has(x.repo.toLowerCase())&&!hidden.has(x.repo.toLowerCase())).length;
   for(let attempt=0;attempt<maxAttempts;attempt++){
    let selected=null;
    for(let i=0;i<plan.slots.length;i++){
     const slotIndex=cursor%plan.slots.length,[qi,slotPage]=plan.slots[slotIndex]||[];
     const q=plan.queries[qi];
     if(typeof q!=='string'||!q.trim()){cursor++;continue;}
     const previous=limits[q];
     if(slotPage===1||!previous||clock()-Number(previous.at||0)>=21600000||slotPage<=Number(previous.max||0)){
      selected={slotIndex,query:q,page:Math.max(1,Math.floor(Number(slotPage)||1))};break;
     }
     cursor++;
    }
    if(!selected)break;
    const cutoff=new Date(clock()-30*86400000).toISOString().slice(0,10);
    const query=selected.query+(scope==='lane:recent'?' pushed:>='+cutoff:'')+' fork:false archived:false';
    const result=await search(query,selected.page,'feed',true);
    if(result.limited){limited=true;lastStatus=result.status||'GitHub 请求额度暂时不足。';break;}
    if(result.error){failed=true;lastStatus=result.status||'GitHub 在线发现暂时失败。';break;}
    cursor=selected.slotIndex+1;
    write('cursor:'+scope,cursor);
    if(!result.cached&&!result.incomplete){
     limits[selected.query]={at:clock(),max:Math.max(1,Math.min(10,Math.ceil((result.total||0)/100),result.more?10:selected.page))};
     write('limits:'+scope,Object.fromEntries(Object.entries(limits).sort((a,b)=>Number(b[1]?.at||0)-Number(a[1]?.at||0)).slice(0,500)));
    }
    for(const item of result.items||[])if(item?.repo)collected.set(item.repo.toLowerCase(),item);
    topics.push(selected.query.split(' ')[0]);
    checked.push({query:selected.query,page:selected.page,returned:(result.items||[]).length,cached:!!result.cached});
    total+=Number(result.total)||0;
    allCached=allCached&&!!result.cached;
    incomplete=incomplete||!!result.incomplete;
    more=more||!!result.more;
    lastStatus=result.status||lastStatus;
    if(countNew()>=8||!body.expand||result.incomplete)break;
   }
   const items=[...collected.values()];
   const freshCount=countNew();
   const checkedAt=new Date(clock()).toISOString();
   const status=(limited||failed)?lastStatus:checked.length&&allCached?'已读取此前从 GitHub 获取的短时查询缓存。':items.length?'已完成 GitHub 在线仓库发现。':lastStatus||'本轮没有取得新的 GitHub 项目。';
   return {items,page:checked.at(-1)?.page||1,total,more,incomplete,limited,error:failed&&!checked.length,partial:checked.length>0&&(failed||limited),cached:checked.length>0&&allCached,status,topic:topics[0]||'',topics,queries_checked:checked,fresh_count:freshCount,checked_at:checkedAt,source:'github_rest_api'};
  }
  // Optional image verification after the existing README lookup. No Search request,
  // no proxy/CDN, no authentication, one bounded static image fetch.
  async function verifyReadmeImage(candidate,item={}){
   let u;try{u=new URL(candidate);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return null;
    const gh=['raw.githubusercontent.com','user-images.githubusercontent.com','images.githubusercontent.com','camo.githubusercontent.com'].includes(u.hostname)||(u.hostname==='github.com'&&/^\/user-attachments\/assets\/[a-f0-9-]+$/i.test(u.pathname));
    let official=false;try{const h=new URL(item.homepage||'');official=h.protocol==='https:'&&!h.username&&!h.password&&!h.port&&h.hostname===u.hostname;}catch{}
    if(!gh&&!official)return null;
    if(/\.(gif|svg|mp4|webm)$/i.test(u.pathname)||typeof root.createImageBitmap!=='function')return null;
   }catch{return null;}
   const max=5*1024*1024,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5500);
   try{
    const r=await fetcher(u.href,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
    const mime=String(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(),length=Number(r.headers.get('content-length')||0);
    if(!r.ok||!['image/png','image/jpeg','image/webp'].includes(mime)||length>max||!r.body?.getReader)return null;
    const reader=r.body.getReader();let size=0,parts=[];
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return null;}parts.push(value);}
    if(size<20)return null;
    const bytes=new Uint8Array(size);let at=0;for(const v of parts){bytes.set(v,at);at+=v.length;}
    const four=i=>String.fromCharCode(...bytes.subarray(i,i+4));
    const png=bytes[0]===137&&four(1)==='PNG\r'&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10;
    const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    const webp=four(0)==='RIFF'&&four(8)==='WEBP';
    if(mime==='image/png'&&!png||mime==='image/jpeg'&&!jpg||mime==='image/webp'&&!webp)return null;
    if(png){const view=new DataView(bytes.buffer);for(let i=8;i+12<=size;){const n=view.getUint32(i);if(n>size-i-12)return null;if(four(i+4)==='acTL')return null;i+=12+n;}}
    if(webp&&four(12)==='VP8X'&&(bytes[20]&2))return null;
    const bitmap=await root.createImageBitmap(new Blob([bytes],{type:mime}));const width=bitmap.width,height=bitmap.height;bitmap.close();
    if(width<320||height<180||width/height<.28||width/height>3.8)return null;
    return {media_status:'verified',verified_image_url:u.href,image_type:mime.split('/')[1],image_width:width,image_height:height,image_size_bytes:size,media_rights_status:'not_assessed',media_origin:['raw.githubusercontent.com','user-images.githubusercontent.com','images.githubusercontent.com','camo.githubusercontent.com','github.com'].includes(u.hostname)?'github':'official_homepage'};
   }catch{return null;}finally{clearTimeout(timer);}
  }
  async function repository(repo){
   if(!repoRE.test(repo)||!allowed(repo))return {error:true,status:'此 GitHub 仓库暂不可展示。'};
   const result=await get('/repos/'+repo,'detail');
   if(!result.payload)return result;
   const item=cleanMeta(result.payload);
   if(!item)return {error:true,status:'没有取得可确认的 GitHub 公开仓库。'};
   known.set(item.repo.toLowerCase(),item);
   return {item,status:'已核对 GitHub 官方仓库。'};
  }
  async function detail(repo){
   const key=repo.toLowerCase();
   if(detailsInFlight.has(key))return detailsInFlight.get(key);
   const active=loadReadme(repo);
   detailsInFlight.set(key,active);
   try{return await active;}finally{detailsInFlight.delete(key);}
  }
  async function loadReadme(repo){
   if(!repoRE.test(repo)||!allowed(repo))return {error:true,status:'此 GitHub 仓库暂不可展示。'};
   const item=known.get(repo.toLowerCase());if(!item)return {status:'可打开 GitHub 原文查看项目说明。'};
   const priorCheck=Date.parse(item.readme_details_checked_at||'');
   const detailTtl=item.readme_details_status==='extracted'?7*86400000:6*3600000;
   if(Number.isFinite(priorCheck)&&clock()>=priorCheck&&clock()-priorCheck<detailTtl)
    return {item,status:'已使用缓存的 README 功能证据。'};
   const branch=item.default_branch||'HEAD';
   const rawUrl='https://raw.githubusercontent.com/'+repo+'/'+encodeURIComponent(branch)+'/README.md';
   let text='',readmePath='README.md',rawStatus=0,rawFallback=false;
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
   try{
    // Simple anonymous GET only: no custom headers, cookies, token, or preflight-triggering options.
    const raw=await fetcher(rawUrl,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});
    rawStatus=Number(raw.status)||0;
    if(raw.status===403||raw.status===429||raw.status>=500)
     return {item,status:'README 原始文件暂时受限，未缓存失败结果。'};
    if(raw.ok)text=String(await raw.text()||'').slice(0,200000);
    else rawFallback=true;
   }catch{rawFallback=true;}finally{clearTimeout(timer);}
   if(rawFallback){
    const result=await get('/repos/'+repo+'/readme','detail');
    if(!result.payload){
     if(result.http_status===404){
      const checkedAt=new Date(clock()).toISOString(),existing=Array.isArray(item.features)?item.features:[];
      const updated={...item,readme_details_checked_at:checkedAt,
       readme_details_status:existing.length?'extracted':'not_found',
       readme_details_path:'',features:existing,
       raw_features:Array.isArray(item.raw_features)?item.raw_features:existing};
      known.set(repo.toLowerCase(),updated);
      return {item:updated,status:existing.length?'已保留已有功能证据。':'GitHub 未提供可读取的 README 文件，已短期缓存。'};
     }
     return result;
    }
    if(!allowed(repo))return {error:true,status:'此 GitHub 仓库暂不可展示。'};
    const doc=result.payload;readmePath=String(doc.path||'README.md');
    try{const bytes=Uint8Array.from(atob(String(doc.content||'').replace(/\s/g,'')),c=>c.charCodeAt(0));text=new TextDecoder().decode(bytes).slice(0,200000);}catch{}
   }
   if(!allowed(repo))return {error:true,status:'此 GitHub 仓库暂不可展示。'};
   if(!text){
    const checkedAt=new Date(clock()).toISOString(),existing=Array.isArray(item.features)?item.features:[];
    const updated={...item,readme_details_checked_at:checkedAt,
     readme_details_status:existing.length?'extracted':'no_evidence',
     readme_details_path:readmePath,features:existing,
     raw_features:Array.isArray(item.raw_features)?item.raw_features:existing};
    known.set(repo.toLowerCase(),updated);
    return {item:updated,status:existing.length?'已保留已有功能证据。':'README 暂无可读取文字，已短期缓存。'};
   }
   const doc={path:readmePath};
   // Evidence-only README extraction: prefer functional sections and action-oriented bullets.
   // Never invent features; if the README has no usable evidence, return an empty list.
   const featureLines=[];let heading='',seenFeature=new Set(),headingStack=[],fence='';
   const goodHeading=/feature|capabilit|what (?:it|you)|functionality|use cases?|highlights?|supported|功能|特点|用途|能力|亮点/i;
   const badHeading=/install|setup|contribut|licen[cs]e|sponsor|changelog|roadmap|planned|future|limitations|known issues|faq|benchmark|安装|贡献|许可|日志|致谢|目录|路线图|计划|限制/i;
   const action=/\b(supports?|provides?|allows?|enables?|creates?|generates?|imports?|exports?|renders?|automates?|search(?:es)?|analy[sz]es?|extracts?|builds?|manages?|converts?|detects?|translates?|processes?|visuali[sz]es?|edits?|downloads?|saves?|syncs?|compares?|combines?|records?|organizes?|compresses?|merges?|splits?|tracks?|inspects?|runs?|filters?|captures?)\b|支持|实现|生成|导入|导出|搜索|分析|提取|识别|转换|编辑|自动|绘制|管理|连接|处理|同步|合并|拆分|录制|筛选|压缩/i;
   for(const line of text.replace(/<!--.*?(?:-->|$)/gs,'').split(/\r?\n/)){
    const marker=line.match(/^\s*(`{3,}|~{3,})/);if(marker){const token=marker[1];if(!fence)fence=token;else if(token[0]===fence[0]&&token.length>=fence.length)fence='';continue;}
    if(fence||/^(?: {4}|\t)/.test(line))continue;
    const h=line.match(/^\s{0,3}(#{1,6})\s+(.+)/);if(h){headingStack=headingStack.filter(v=>v.level<h[1].length);headingStack.push({level:h[1].length,title:h[2]});heading=headingStack.map(v=>v.title).join(' / ');continue;}
    if(badHeading.test(heading)||!/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)||/coming soon|not yet|not supported|does not support|\b(?:does not|do not|cannot|can not)\s+(?:convert|transform|export|import|generate|create|provide|allow|enable|process|edit|detect|render|support|translate|search|sync)\b|unsupported|work in progress|\bTODO\b|\bplanned\b|\bwill (?:add|support|implement)\b|尚未|暂不支持|不支持|未实现|计划(?:支持|实现|增加)|即将推出/i.test(line))continue;
    let value=line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/,'').replace(/\*\*/g,'').replace(/`/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').trim();
    if(value.length<12||value.length>240||/https?:|\[!|badge|license|installation|npm install|pip install|docker compose/i.test(value))continue;
    if(!action.test(value))continue;
    const key=value.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,'');if(!key||seenFeature.has(key))continue;
    seenFeature.add(key);featureLines.push({value,priority:(goodHeading.test(heading)?3:0)+(action.test(value)?2:0)});
   }
   const features=featureLines.sort((a,b)=>b.priority-a.priority).slice(0,5).map(x=>x.value);
   let media='',mediaCandidates=[];const branch=item.default_branch||'HEAD';
   if(mediaEnabled&&root.DiscoveryDynamicMedia&&typeof root.DiscoveryDynamicMedia.parseDynamicRepoMedia==='function'){
    try{const parsed=root.DiscoveryDynamicMedia.parseDynamicRepoMedia({ownerRepo:repo,defaultBranch:branch,readmePath:String(doc.path||'README.md'),readmeMarkdown:text});mediaCandidates=(parsed?.candidates||[]).filter(v=>!v.isAnimated&&v.rawUrl&&v.score>=80).map(v=>v.rawUrl);if(mediaCandidates.length)media=mediaCandidates[0];}catch{}
   }
   if(mediaEnabled&&!media){for(const m of text.matchAll(/!\[[^\]]*\]\(([^\s)]+)\)/g)){const v=m[1];if(!/\.(png|jpe?g|webp|gif)$/i.test(v)||/badge|logo|icon|shields/i.test(v))continue;try{const u=new URL(v,'https://raw.githubusercontent.com/'+repo+'/'+encodeURIComponent(branch)+'/'+(String(doc.path||'README.md').includes('/')?String(doc.path).split('/').slice(0,-1).join('/')+'/':''));if(u.protocol==='https:'&&u.hostname==='raw.githubusercontent.com'&&u.pathname.toLowerCase().startsWith('/'+repo.toLowerCase()+'/')&&!u.username&&!u.password&&!u.port){media=u.href;break;}}catch{}}}
   const checkedAt=new Date(clock()).toISOString();
   const existingFeatures=Array.isArray(item.features)&&item.features.length?item.features:[];
   const updated={...item,
    features:existingFeatures.length?existingFeatures:features,
    raw_features:Array.isArray(item.raw_features)&&item.raw_features.length?item.raw_features:(features.length?features:existingFeatures),
    readme_details_checked_at:checkedAt,
    readme_details_status:existingFeatures.length||features.length?'extracted':'no_evidence',
     readme_details_path:readmePath,
    preview_checked_at:checkedAt,
    showcase:media?{...item.showcase,media_url:media,source:item.source}:item.showcase
   };
   if(mediaEnabled&&!(item.media_status==='verified'&&item.verified_image_url)){updated.media_checked_at=checkedAt;updated.media_status=media?'candidate_found':'none_found';const candidates=[...new Set([media,...mediaCandidates].filter(Boolean))],offset=candidates.length?Math.max(0,Number(item.media_next_cursor)||0)%candidates.length:0,count=Math.min(3,candidates.length);updated.media_candidate_count=candidates.length;updated.media_next_cursor=candidates.length?(offset+count)%candidates.length:0;for(const candidate of candidates.slice(offset).concat(candidates.slice(0,offset)).slice(0,count)){const verified=await verifyReadmeImage(candidate,item);if(verified){Object.assign(updated,verified,{image_source_url:'https://github.com/'+repo+'#readme',media_checked_at:checkedAt});break;}}}
   known.set(repo.toLowerCase(),updated);
   return {item:updated,status:features.length?'已从 README 提取可核实的功能要点。':existingFeatures.length?'已保留已有功能说明。':'README 未提供可可靠提取的功能要点，继续显示仓库简介。'};
  }
  return {async request(url,options={}){let b;try{b=JSON.parse(options.body||'{}');}catch{return reply({status:'请求格式无效。'},400);}if(!b||typeof b!=='object'||Array.isArray(b))return reply({status:'请求格式无效。'},400);let r;if(url==='/api/search'){let q=String(b.query||'').trim();const p=Number(b.page);if(!q||q.length>200||!/^[\p{L}\p{N} .+#_\-/]+$/u.test(q.replace(/ in:name$/,''))||!Number.isInteger(p)||p<1||p>10)return reply({status:'搜索条件无效。'},400);r=await search(q,p,'search',b.force===true,b.name===true&&!repoRE.test(q));}else if(url==='/api/feed')r=await feed(b);else if(url==='/api/repository')r=await repository(String(b.repo||''));else if(url==='/api/details')r=await detail(String(b.repo||''));else return reply({status:'此操作需要独立服务。'},400);return reply(r,r.error?502:200);},register(items){for(const x of items||[])if(x?.repo&&repoRE.test(x.repo)&&allowed(x.repo)&&!x.is_skill)known.set(x.repo.toLowerCase(),x);}};
 }
 const api={create};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarPublicApi=api;
})(typeof window==='undefined'?globalThis:window);
