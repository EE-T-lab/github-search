(()=>{'use strict';
const $=id=>document.getElementById(id), E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=s=>{try{let u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};const local=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const state={
 snapshotMeta:null, snapshotReadState:'loading', snapshotReadError:'', snapshotRetryBusy:false,
 blockedRepos:new Set(), feedItems:[], onlineItems:[], feedBusy:false, feedContinuous:false,
 dailyFreshRepos:[], dailySeen:local('dr050_daily_seen',[]), dailyHistory:local('dr049_daily_history',{}), dailyDate:'',
 previewIds:new Set(), live:[], liveKey:'', liveTerm:'', liveTracks:[], liveMore:false, liveTotal:null, liveBusy:false, liveSeq:0,
 liveSource:'', liveCheckedAt:'', compareIds:local('dr0412_compare_ids',[]), compareOpen:false,
 scene:'everyday', sceneMatches:new Map(), explore:false, hiddenRepos:local('dr047_hidden_repos',[]),
 discoverySeen:local('dr046_discovery_seen',[]), seenAt:local('dr051_seen_at',{}), trendMode:'', category:'daily',
 resource:'all', mode:'smart', query:'', activeDiscoveryLane:'direct', activeDiscoveryQuery:'', sort:'relevance', matches:new Map(),
 page:0, pool:[], saved:RadarToolboxShare.loadUnifiedSaved(localStorage), usage:'all', translations:local('dr040_translations',{}),
 queryTranslations:local('dr044_query_translations',{}), resetSeenConfirmUntil:0, resetSeenTimer:null
};
let translator=null,queryTranslator=null;
const persistentTranslator=window.DiscoveryPersistentTranslator?window.DiscoveryPersistentTranslator.createPersistentTranslator({
 concurrency:2,
 retries:1,
 onItemTranslated:()=>{clearTimeout(window.__dr048RenderTimer);window.__dr048RenderTimer=setTimeout(()=>render(false),40);},
 onStateChange:({enabled})=>{
  const btn=$('translationToggle'),st=$('translationStatus'),ready=persistentTranslator?.isReady?.()===true;
  if(btn){btn.disabled=false;btn.setAttribute('aria-pressed',String(enabled&&ready));btn.textContent=enabled?(ready?'关闭中文自动翻译':'点击继续启用翻译'):'启用中文自动翻译';}
  if(st){st.textContent=enabled?(ready?'中文自动翻译已启用：高星精选、今日发现、搜索结果和换批内容都会继续翻译，译文保存在本机。':'上次已开启翻译，浏览器重新打开后需要点击一次，恢复本页的本地翻译会话。已缓存译文仍会直接显示。'):'已关闭自动翻译，当前显示原文，已保存的译文仍保留在本机。';}
  render(false);
 }
}):null;
function mergeCardDetails(old, incoming){
 const merged={...old,...incoming};
 for(const k of ['description','raw_intro','features','raw_features','card_content','capabilities','showcase','media','media_status','verified_image_url','usage_primary','usage_labels','release_assets']){
  const prev=old[k],next=incoming[k];
  if(next==null||next===''||Array.isArray(next)&&!next.length||typeof next==='object'&&!Array.isArray(next)&&!Object.keys(next).length)merged[k]=prev;
 }
 if(old.card_content){const cc=merged.card_content||{},base=old.card_content;merged.card_content={...base,...Object.fromEntries(Object.entries(cc).filter(([,v])=>v!=null&&v!==''&&(!Array.isArray(v)||v.length))),features:[...new Set([...(base.features||[]),...(cc.features||[])])],features_zh:cc.features_zh?.length?cc.features_zh:base.features_zh};if(/[\u3400-\u9fff]/.test(base.summary||'')&&!/[\u3400-\u9fff]/.test(cc.summary||''))merged.card_content.summary=base.summary;}
 for(const k of ['features','raw_features'])if(Array.isArray(old[k]))merged[k]=[...new Set([...old[k],...(merged[k]||[])])];
 if(typeof old.description==='string'&&/[\u3400-\u9fff]/.test(old.description)&&!/[\u3400-\u9fff]/.test(String(merged.description||'')))merged.description=old.description;
 if(old.media_status==='verified'&&(!incoming.verified_image_url||incoming.media_status!=='verified')){for(const k of ['media_status','verified_image_url','showcase','media','image_type','image_width','image_height','image_size_bytes','image_source_url','image_alt','media_origin'])if(old[k]!==undefined)merged[k]=old[k];}
 return merged;
}
for(const key of ['compareIds','dailySeen','discoverySeen','hiddenRepos','saved'])if(!Array.isArray(state[key]))state[key]=[];
state.hiddenRepos=state.hiddenRepos.map(repo=>String(repo).toLowerCase());
if(!state.seenAt||typeof state.seenAt!=='object'||Array.isArray(state.seenAt))state.seenAt={};
if(!local('dr054_seen_migrated',false)){
 for(const repo of [...state.discoverySeen,...state.dailySeen])if(repo)state.seenAt[String(repo).toLowerCase()]??=Date.now();
 store('dr054_seen_migrated',true);
}
try {
 for (const key of Object.keys(localStorage)) {
  if (key.startsWith('dr_public_') || ['dr040_catalog','dr058_card_detail_cache_v1','dr058_card_detail_budget_v1','dr041_query_cursor'].includes(key)) localStorage.removeItem(key);
 }
} catch {}
const displayedThisSession=new Set();
function seenRepoIds(){return [...new Set([...Object.keys(state.seenAt),...displayedThisSession])]}
function rememberSeen(items){
 if(!items.length)return;
 const now=Date.now();
 for(const x of items){
  const repo=String(x.repo||'').toLowerCase();
  if(repo){state.seenAt[repo]=now;displayedThisSession.add(repo)}
 }
 state.seenAt=Object.fromEntries(Object.entries(state.seenAt).sort((a,b)=>b[1]-a[1]).slice(0,10000));
 store('dr051_seen_at',state.seenAt);
}
const officialRepo=/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const officialApi='https://api.github.com';
const allowed=repo=>!state.blockedRepos.has(String(repo).toLowerCase());
const canonicalRepo=x=>typeof x?.repo==='string'&&officialRepo.test(x.repo)&&x.html_url==='https://github.com/'+x.repo;
const officialRecord=x=>canonicalRepo(x)&&allowed(x.repo)&&x.api_source===officialApi&&x.api_url===officialApi+'/repos/'+x.repo&&
 Number.isInteger(x.stargazers_count)&&x.stargazers_count>=0&&Number.isInteger(x.forks_count)&&x.forks_count>=0;
const apiSession=new Map();
const publicApi=RadarPublicApi.create({plans:RadarPublicPlans,media:false,allowed,
 read:key=>key==='seen'?seenRepoIds():key==='hidden'?state.hiddenRepos:apiSession.get(key),
 write:(key,value)=>apiSession.set(key,value)
});
const requestApi=(url,options)=>publicApi.request(url,options);
const searchSourceLabel=()=>({cache:'历史 API 查询缓存',live:'GitHub 实时搜索',retained:'此前取得的 GitHub 结果'}[state.liveSource]||'等待 GitHub 查询');
const formatTime=stamp=>Number.isFinite(Date.parse(stamp))?new Date(stamp).toLocaleString('zh-CN',{hour12:false}):'暂无更新时间';
const categories={scene:['按场景找工具','FIND BY USE CASE','选择生活、学习或创作场景，查看功能描述与场景相符的项目。'],daily:['今日发现','DAILY DISCOVERY','每天轮换展示不同领域的 GitHub 项目，优先选择功能说明清楚的项目。'],top:['高星精选','TOP STARS','按已核查仓库 Star 排序，网页近似值与 API 精确值均标明来源和日期。'],trending:['近期热门','TRENDING','优先按已记录的 Star 历史排序。数据不足时，改用标明核查日期的 GitHub Trending 页面记录。'],recent:['近期推送','RECENT PUSHES','过去30天有代码推送的项目，按推送时间排序，不代表近期涨星。'],funny:['趣味与互动项目','JUST FOR FUN','浏览创意网页、开源游戏、科学可视化和互动体验。'],saved:['我的收藏','ON THIS DEVICE','收藏存储在当前浏览器，可生成分享网页或跨设备备份。']};const types={skills:'AI 技能 / 工具',software:'软件应用',dev:'开发资源',data:'模型与数据'};
const extra={'地理':['gis','geospatial','mapping','map','qgis','cesium','remote sensing'],'无人机':['drone','uav','photogrammetry','odm','cad','robotics'],'论文':['paper','pdf','latex','document','citation'],'多ai':['agent','workflow','multi-agent'],'三维':['3d','3d modeling','cesium','point cloud'],'地图':['gis','map','geospatial'],'科研绘图':['plotting','visualization','matplotlib'],'数学建模':['simulation','optimization','scientific computing'],'图像生成':['image generation','comfyui','diffusion'],'视频':['video','recording','streaming'],'游戏':['game','sandbox'],'编程':['programming','development','code'],'技能':['skill','agent-skills']};const synonyms={...(window.GeminiTaxonomy?.zh_en_synonyms||{}),...extra};
const specificQueries=[
 [/(?:视频|影片).{0,4}生成|生成.{0,4}(?:视频|影片)/i,'video generation'],
 [/三维建模|3d建模/i,'3d modeling'],
 [/pdf(?:转|转换为|转成)(?:word|docx)/i,'pdf to docx'],
 [/电脑互传|局域网.*传文件/i,'local file transfer'],
 [/^三体$/i,'three body problem'],
 [/blender.{0,4}(?:插件|扩展)/i,'blender addon']
];
function expand(q){let a=[];let n=q.toLowerCase().replace(/\s/g,'');for(let [k,v] of Object.entries(synonyms))if(n.includes(k.toLowerCase().replace(/\s/g,'')))a.push(...v);let terms=RadarSearch.queryPlan(q,[...new Set(a)]).online;const compound=RadarSearch.compoundPlan(q),discovery=RadarSearch.discoveryPlan(q,state.queryTranslations[q]||'');if(compound)terms=[...compound.queries,...terms];if(discovery)terms=[discovery.primaryQuery,...(discovery.searchQueries||[]),...terms];let tr=state.queryTranslations[q];if(tr&&/^[a-z0-9]/i.test(tr)){let translated=RadarSearch.queryPlan(tr).online;terms=[...(discovery?[discovery.primaryQuery,...(discovery.searchQueries||[])]:[]),...(compound?.queries||[]),tr,...translated,...terms]}const precise=specificQueries.find(([pattern])=>pattern.test(n))?.[1];return [...new Set(precise?[precise,...terms]:terms)]}
function date(x){return x?String(x).slice(0,10):'尚未观测'}function stars(x){return Number.isInteger(x.stargazers_count)?x.stargazers_count.toLocaleString('zh-CN'):'尚未观测'}
function growth(x){let h=x.history||[];if(h.length<2)return null;let last=h[h.length-1],age=Date.now()-Date.parse(last[0]);if(age>3*864e5||age< -864e5)return null;let before=[...h].reverse().find(y=>{let d=(Date.parse(last[0])-Date.parse(y[0]))/864e5;return d>=7&&d<=8});return before?last[1]-before[1]:null}
function trendInfo(x){let g=growth(x);if(state.category==='trending'&&state.trendMode==='snapshot'&&x.trending_snapshot)return ' · 网页当日涨星 '+x.trending_snapshot.stars_today.toLocaleString('zh-CN')+'（'+x.trending_snapshot.checked_date+' 核查）';return state.category==='recent'?' · 推送 '+date(x.pushed_at):g!==null?' · 7–8日实测差 '+g:''}
function metricRecord(x){let parent=x.is_skill?state.feedItems.find(y=>!y.is_skill&&y.repo.toLowerCase()===x.repo.toLowerCase()):null;return parent||x}
function metricValue(x){x=metricRecord(x);if(Number.isInteger(x.stargazers_count))return x.stargazers_count;let t=x.trending_snapshot;if(t&&Number.isInteger(t.total_stars_displayed))return t.total_stars_displayed;let v=x.metrics_snapshot?.stars_display;if(!v)return -1;let m=String(v).match(/^([0-9.]+)([km]?)$/i);return m?Number(m[1])*(m[2].toLowerCase()==='k'?1000:m[2].toLowerCase()==='m'?1000000:1):-1}
function displayStars(x){x=metricRecord(x);if(Number.isInteger(x.stargazers_count))return stars(x)+'（'+date(x.metrics_observed_at||x.observed_at)+' API）';let z=x.trending_snapshot;if(z&&Number.isInteger(z.total_stars_displayed))return z.total_stars_displayed.toLocaleString('zh-CN')+'（'+z.checked_date+' Trending 页面）';let m=x.metrics_snapshot;return m?.stars_display?(m.stars_display.match(/[km]/i)?'约 ':'')+m.stars_display+'（'+m.checked_date+' 网页记录）':'暂未取得星数'}
function displayForks(x){x=metricRecord(x);if(Number.isInteger(x.forks_count))return x.forks_count.toLocaleString('zh-CN')+'（'+date(x.forks_observed_at||x.metrics_observed_at||x.observed_at)+' API）';let m=x.metrics_snapshot;return m?.forks_display?(m.forks_display.match(/[km]/i)?'约 ':'')+m.forks_display+'（'+m.checked_date+' 网页记录）':'未取得'}
function notice(text,kind='',owner='operation'){
 const el=$('noticeBar');el.className='notice-bar '+kind;el.title=text;el.textContent=text;el.dataset.owner=owner;
}
function clearSearchNotice(){
 state.liveSeq++;state.liveBusy=false;state.liveKey='';state.live=[];state.liveTracks=[];state.liveMore=false;
 state.liveTotal=null;state.liveSource='';state.liveCheckedAt='';state.activeDiscoveryLane='direct';state.activeDiscoveryQuery='';
 $('resultsGrid').removeAttribute('aria-busy');notice('');
}
function status(text,kind=''){
 const el=$('apiStatus');el.className='api-status'+(kind?' '+kind:'');
 const dot=el.querySelector('.status-dot');el.textContent=text;if(dot)el.prepend(dot);
}
async function readTakedowns(){
 try{
  const response=await fetch('data/takedown_blocklist.json',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)return false;
  const data=await response.json();
  if(!Array.isArray(data.blocked_repos)||data.blocked_repos.some(repo=>typeof repo!=='string'||!officialRepo.test(repo)))return false;
  state.blockedRepos=new Set(data.blocked_repos.map(repo=>repo.toLowerCase()));
  for(const field of ['feedItems','onlineItems','live','pool'])state[field]=state[field].filter(x=>allowed(x.repo));
  state.page=Math.min(state.page,Math.max(0,Math.ceil(state.pool.length/8)-1));
  return true;
 }catch{return false;}
}
async function readSnapshot(){
 const response=await fetch('data/live_feed_snapshot.json',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('项目数据 HTTP '+response.status);
 const snapshot=await response.json();
 const published=!!snapshot.count||snapshot.emptied_by_takedowns===true;
 if(snapshot.schema_version!=='discovery_radar.live_snapshot.v3'||snapshot.collector!=='github_actions'||snapshot.api_source!==officialApi||
  !Array.isArray(snapshot.items)||snapshot.count!==snapshot.items.length||
  (published&&(!/^[0-9a-f]{20}$/.test(snapshot.revision)||!Number.isFinite(Date.parse(snapshot.last_success_at))||
    snapshot.items.some(x=>!canonicalRepo(x)||x.api_source!==officialApi||x.api_url!==officialApi+'/repos/'+x.repo))))
  throw Error('项目数据来源或格式无法验证');
 const previous=state.snapshotMeta;
 if(previous?.last_success_at&&(!published||Date.parse(snapshot.last_success_at)<Date.parse(previous.last_success_at)))throw Error('项目数据早于已加载版本');
 const sameRevision=acceptSnapshotMetadata(snapshot);
 if(sameRevision)return {changed:false,fresh:[]};
 const known=new Set(state.feedItems.map(x=>x.repo.toLowerCase()));
 const rows=snapshot.items.filter(officialRecord).map(row=>({...row,discoverySource:'snapshot'}));
 const prior=new Map(state.feedItems.map(x=>[x.repo.toLowerCase(),x]));
 state.feedItems=mergeDiscovery(rows.map(x=>mergeCardDetails(prior.get(x.repo.toLowerCase())||{},x)),state.onlineItems);
 publicApi.register(state.feedItems);
 return {changed:true,fresh:rows.filter(x=>!known.has(x.repo.toLowerCase())).map(x=>x.repo.toLowerCase())};
}
function mergeDiscovery(cloud,online){
 const items=new Map(cloud.map(x=>[x.repo.toLowerCase(),x]));
 for(const row of online){
  const key=row.repo.toLowerCase(),existing=items.get(key);
  if(!existing||Date.parse(row.observed_at)>=Date.parse(existing.observed_at))items.set(key,mergeCardDetails(existing||{},row));
 }
 return [...items.values()];
}
function activeDiscoveryView(){
 return [state.category,state.explore,state.scene,state.resource,state.usage,state.dailyDate,state.query].join('|');
}
function acceptSnapshotMetadata(snapshot){
 const previous=state.snapshotMeta;
 state.snapshotMeta={...snapshot,items:undefined};
 state.snapshotReadState=snapshot.emptied_by_takedowns===true?'moderated':snapshot.count?'ready':'empty';
 state.snapshotReadError='';
 return !!previous&&previous.revision===snapshot.revision;
}
function relativeAge(age){
 const minutes=Math.floor(age/60000);
 if(minutes<1)return '刚刚';
 if(minutes<60)return minutes+'分钟前';
 const hours=Math.floor(minutes/60);
 if(hours<24)return hours+'小时前';
 return Math.floor(hours/24)+'天前';
}
function snapshotFreshness(now=Date.now()){
 if(state.snapshotReadState==='error')return {level:'error',updated:state.snapshotMeta?.count?'项目数据读取失败 · 仍显示此前已读取的内容':'项目数据读取失败',api:'数据 · 读取失败',notice:'项目数据读取失败 · 可重试，或直接搜索 GitHub 实时结果',kind:'error'};
 if(state.snapshotReadState==='loading'&&!state.snapshotMeta?.count)return {level:'loading',updated:'正在读取项目数据',api:'正在读取项目数据',notice:'正在读取项目数据…',kind:'loading'};
 if(state.snapshotMeta?.emptied_by_takedowns)return {level:'moderated',updated:'当前没有可展示的项目（已按规则下架）',api:'项目已按规则下架',notice:'项目已按规则下架 · 可以浏览 GitHub Trending，或搜索其他项目',kind:'warning'};
 const stamp=state.snapshotMeta?.last_success_at;
 if(!state.snapshotMeta?.count||!stamp)return {level:'empty',updated:'暂时还没有可显示的数据',api:'数据 · 尚未准备好',notice:'暂时没有可显示的数据 · 可以重新读取项目列表',kind:'warning'};
 const timestamp=Date.parse(stamp);
 if(!Number.isFinite(timestamp))return {level:'error',updated:'项目数据更新时间无法验证',api:'数据 · 时间无法验证',notice:'项目数据更新时间无法验证 · 可重试，或直接搜索 GitHub 实时结果',kind:'error'};
 const age=Math.max(0,now-timestamp),full=formatTime(stamp);
 const short=new Date(timestamp).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
 const relative=relativeAge(age);
 if(age>2*3600e3)return {level:'expired',updated:'数据可能已过期 · 上次成功更新于 '+full+'；仍可浏览，但可能不是最新',api:'官方数据 · 可能过期',notice:'数据可能已过期 · 上次成功更新于 '+short+'；仍可浏览，但可能不是最新',kind:'error'};
 if(age>45*60e3)return {level:'delayed',updated:'更新延迟 · 上次成功更新于 '+full+'；仍可浏览当前内容',api:'官方数据 · 更新延迟',notice:'更新延迟 · 上次成功更新于 '+short+'；仍可浏览当前内容',kind:'warning'};
 return {level:'fresh',updated:'数据更新于 '+full+'（'+relative+'）',api:'官方数据 · 更新于 '+short+'（'+relative+'）',notice:'数据更新于 '+short+'（'+relative+'）',kind:''};
}
function renderSnapshotStatePanel(info){
 const panel=$('snapshotStatePanel');
 if(!panel)return;
 if(state.query||state.category==='saved'||!['error','empty','moderated'].includes(info.level)){
  panel.hidden=true;panel.textContent='';return;
 }
 panel.hidden=false;
 const copy={
  error:{title:'项目数据读取失败',body:state.snapshotMeta?.count?'仍在显示此前已读取的项目；可以重试，或直接搜索 GitHub 实时结果。':'暂时无法读取项目列表；可以重试，或直接搜索 GitHub 实时结果。',actions:'<button type="button" class="secondary-button" data-retry-snapshot>重试</button><button type="button" class="secondary-button" data-focus-search>搜索 GitHub 实时结果</button>'},
  empty:{title:'暂时还没有可显示的数据',body:'当前还没有已同步的项目列表。可以重新读取项目列表。',actions:'<button type="button" class="secondary-button" data-retry-snapshot>重新读取项目列表</button>'},
  moderated:{title:'项目已按规则下架',body:'这一批项目已按规则下架，当前没有可展示的候选。你可以前往 GitHub Trending 浏览其他项目。',actions:'<a class="secondary-button" href="https://github.com/trending" target="_blank" rel="noopener noreferrer">浏览 GitHub Trending ↗</a>'}
 }[info.level];
 panel.className='snapshot-state-panel '+(info.level==='error'?'error':'warning');
 panel.innerHTML='<div class="snapshot-state-copy"><strong>'+copy.title+'</strong><p>'+copy.body+'</p></div><div class="snapshot-state-actions">'+copy.actions+'</div>';
}
function renderFreshness(forceNotice=false){
 if(state.query){
  $('updatedAt').textContent=state.liveSource?searchSourceLabel()+' · '+formatTime(state.liveCheckedAt):'等待 GitHub 查询';
  status(state.liveBusy?'正在搜索 GitHub':state.liveSource?searchSourceLabel():'等待 GitHub 查询',state.liveBusy?'loading':'');
  renderSnapshotStatePanel({level:'search'});return;
 }
 if(state.category==='saved'){
  $('updatedAt').textContent='本机收藏';status('本机收藏');renderSnapshotStatePanel({level:'saved'});return;
 }
 const info=snapshotFreshness();
 $('updatedAt').textContent=info.updated;status(info.api,info.kind);renderSnapshotStatePanel(info);
 const el=$('noticeBar');
 if(forceNotice||el.dataset.owner==='freshness'||!el.textContent.trim())notice(info.notice,info.kind,'freshness');
}
function renderDataTimestamp(){renderFreshness(false)}
function emptyStateMarkup(){
 if(state.liveBusy)return '<div class="empty-state"><div class="empty-icon">⌕</div><h3>正在搜索 GitHub</h3><p>正在查询公开仓库，请稍候。</p></div>';
 if(state.feedBusy||state.snapshotRetryBusy)return '<div class="empty-state"><div class="empty-icon">✳</div><h3>正在读取项目数据</h3><p>请稍候，也可以使用上方搜索。</p></div>';
 if(state.query)return '<div class="empty-state"><div class="empty-icon">⌕</div><h3>暂未找到匹配项目</h3><p>可以调整关键词，或打开 GitHub 原站继续搜索。</p></div>';
 if(state.category==='saved')return '<div class="empty-state"><div class="empty-icon">♡</div><h3>还没有收藏项目</h3><p>浏览项目时点击收藏，即可在这里查看。</p></div>';
 if(state.snapshotReadState==='error')return '<div class="empty-state"><div class="empty-icon">!</div><h3>项目数据读取失败</h3><p>可在上方重试，或直接搜索 GitHub 实时结果。</p></div>';
 if(state.snapshotMeta?.emptied_by_takedowns)return '<div class="empty-state"><div class="empty-icon">✓</div><h3>项目已按规则下架</h3><p>这一批项目已下架，当前没有可展示的候选。</p></div>';
 if(!state.snapshotMeta?.count)return '<div class="empty-state"><div class="empty-icon">✳</div><h3>暂时还没有可显示的数据</h3><p>可以在上方点击“重新读取项目列表”。</p></div>';
 return '<div class="empty-state"><div class="empty-icon">✳</div><h3>当前没有可展示的候选</h3><p>可以调整筛选或打开 GitHub 原站。</p></div>';
}
async function retrySnapshot(){
 if(state.snapshotRetryBusy)return;
 state.snapshotRetryBusy=true;
 if(!state.snapshotMeta?.count)state.snapshotReadState='loading';
 render();
 try{await readSnapshot();}
 catch(error){state.snapshotReadState='error';state.snapshotReadError=error?.message||'读取失败';}
 finally{state.snapshotRetryBusy=false;render(true);renderFreshness(true);}
}

function select({unseen=false,priority=[]}={}){
 const today=RadarDiscovery.localDay();
 const historicalDaily=state.category==='daily'&&state.dailyDate&&state.dailyDate!==today;
 const daily=!state.query&&!state.explore&&state.category==='daily'&&!historicalDaily;
 const hidden=new Set(state.hiddenRepos);
 let rows;
 if(state.query){
  rows=state.liveKey===searchKey()?state.live.filter(officialRecord):[];
 }else if(state.category==='saved'){
  const current=new Map([...state.feedItems,...state.live].map(x=>[x.repo.toLowerCase(),x]));
  rows=state.saved.filter(x=>canonicalRepo(x)&&allowed(x.repo)).map(x=>current.get(x.repo.toLowerCase())||x).filter(officialRecord);
 }else{
  rows=state.feedItems.filter(x=>!hidden.has(x.repo.toLowerCase())&&RadarDiscovery.feedEligible(x));
 }
 if(state.resource!=='all')rows=rows.filter(x=>x.category===state.resource);
 if(state.usage!=='all')rows=rows.filter(x=>RadarUsageModes.matches(x,state.usage));
 if(!state.query&&state.category!=='saved'&&(unseen||daily||state.explore)){
  const seen=new Set(seenRepoIds());
  rows=rows.filter(x=>!seen.has(x.repo.toLowerCase()));
 }
 state.trendMode='';
 if(state.query){
  const direction=state.activeDiscoveryLane!=='direct'?state.activeDiscoveryQuery:'';
  const terms=direction?[]:expand(state.query);
  const ranked=RadarSearch.rankLive(rows,new Set(rows.map(x=>x.id.toLowerCase())),direction||state.query,state.mode,terms,
   x=>({intro:state.translations[x.id]?.description||x.description,lines:x.features,zh:state.translations[x.id]?.features||[]}),
   {sort:state.sort,metric:(x,f)=>RadarSearch.metrics(metricRecord(x),f)},direction?'':state.queryTranslations[state.query]||'');
  state.matches=new Map(ranked.map(r=>[r.item.id,r]));
  const rankedIds=new Set(ranked.map(r=>r.item.id));
  return [...ranked.map(r=>r.item),...rows.filter(x=>!rankedIds.has(x.id))];
 }
 if(state.category==='saved')return rows;
 if(!state.explore&&state.category==='top')rows=rows.filter(x=>metricValue(x)>=1000).sort((a,b)=>metricValue(b)-metricValue(a));
 else if(!state.explore&&state.category==='scene'){
  const ranked=RadarDiscovery.sceneRank(rows,state.scene,metricValue,true);
  state.sceneMatches=new Map(ranked.map(r=>[r.item.id,r]));
  rows=ranked.map(r=>r.item);
 }else if(historicalDaily&&!state.explore){
  const recalled=RadarDiscovery.recallDaily(rows,state.dailyHistory,state.dailyDate);
  state.dailyWhy=recalled.why;
  return recalled.items;
 }else if(!state.explore&&state.category==='funny'){
  rows=rows.filter(x=>x.funny);
 }else if(!state.explore&&state.category==='recent'){
  const now=Date.now();
  rows=rows.filter(x=>Date.parse(x.pushed_at)<=now&&Date.parse(x.pushed_at)>=now-30*864e5).sort((a,b)=>Date.parse(b.pushed_at)-Date.parse(a.pushed_at));
 }else if(!state.explore&&state.category==='trending'){
  rows=rows.filter(x=>growth(x)!==null).sort((a,b)=>growth(b)-growth(a));
  state.trendMode=rows.length?'measured':'none';
 }else if(daily||state.explore){
  rows.sort((a,b)=>String(b.first_seen_at||b.observed_at||'').localeCompare(String(a.first_seen_at||a.observed_at||''))||a.repo.localeCompare(b.repo));
  rows=RadarDiscovery.balanceBatches(rows,{priority});
  if(daily)state.dailyWhy=Object.fromEntries(rows.map(x=>[x.id,x.discoverySource==='live'?'GitHub 实时发现':'GitHub 官方数据']));
 }
 const fresh=new Set(priority);
 return [...rows.filter(x=>fresh.has(x.repo.toLowerCase())),...rows.filter(x=>!fresh.has(x.repo.toLowerCase()))];
}
function usefulCardText(v){return typeof v==='string'&&v.trim()&&!/^(?:暂无|未提供|尚未|已获取).{0,80}$/i.test(v.trim())&&!/详细功能说明尚未|读取真实功能/.test(v);}
function cardSourceFields(x){
 const c=x?.card_content||{};
 const descriptions=[c.summary_zh,x.user_summary_zh,c.summary,x.description,x.raw_intro].filter(usefulCardText);
 const descriptionsZh=descriptions.filter(v=>/[\u3400-\u9fff]/.test(v));
 const summary=descriptionsZh.find(v=>v===c.summary_zh||v===x.user_summary_zh)||descriptions[0]||'';
 const featureLists=[c.features_zh,c.features,c.actions,x.features,x.raw_features];
 const features=[...new Set(featureLists.flatMap(v=>Array.isArray(v)?v:[]).filter(usefulCardText).map(v=>v.trim()))].slice(0,5);
 return {summary,features};
}
function translationInput(x){const f=cardSourceFields(x);return {...x,raw_intro:f.summary,raw_features:f.features,features:f.features,description:f.summary};}
function textBlock(x){
 if(persistentTranslator){
  // 翻译输入必须与卡片真正展示的字段一致，不能只翻 GitHub description 而漏掉 card_content。
  const d=persistentTranslator.getDisplayText(translationInput(x));
  return {features:d.features||[],desc:d.description||'',zh:d.source==='native_zh'||d.translated,translated:!!d.translated,source:d.source||'original'};
 }
 const t=state.translations[x.id];const features=t?.features||x.features||[];const desc=t?.description||x.description||'';return {features,desc,zh:x.zh||!!t,translated:!!t,source:t?'legacy_cache':'original'};
}
// Verified static images only; keep failed URLs suppressed for this page session.
const failedCardMedia=new Set();
function previewUrl(x){
 const media=x.media||x.card_content?.media||{},showcase=x.showcase||{};
 const status=String(media.status||media.media_status||x.media_status||showcase.media_status||'').toLowerCase();
 if(status!=='verified')return '';
 const candidate=x.verified_image_url||media.verified_image_url||showcase.verified_media_url||media.url||showcase.media_url||'';
 const value=safe(candidate);if(!value)return '';
 try{
  const u=new URL(value),path=u.pathname.toLowerCase();if(u.port)return '';
  const githubImageHost=['raw.githubusercontent.com','user-images.githubusercontent.com','images.githubusercontent.com','camo.githubusercontent.com'].includes(u.hostname);
  const attachment=u.hostname==='github.com'&&/^\/user-attachments\/assets\/[a-f0-9-]+$/i.test(u.pathname);
  const official=(()=>{try{const h=new URL(x.homepage||'');return h.protocol==='https:'&&!h.username&&!h.password&&!h.port&&h.hostname===u.hostname&&x.image_source_url===`https://github.com/${x.repo}#readme`&&x.media_origin==='official_homepage';}catch{return false}})();
  if(!githubImageHost&&!attachment&&!official)return '';
  const fmt=String(x.image_type||media.image_type||showcase.image_type||'').toLowerCase().replace(/^image\//,'');
  if(fmt&&!/^(png|jpe?g|webp|avif)$/.test(fmt))return '';
  if(/\.(svg|gif|mp4|webm)$/i.test(path))return '';
  if(!/\.(png|jpe?g|webp|avif)$/i.test(path)&&!fmt)return '';
  const bytes=Number(x.image_size_bytes||media.image_size_bytes||media.size_bytes||showcase.media_size_bytes||0);
  const width=Number(x.image_width||media.image_width||showcase.image_width||0),height=Number(x.image_height||media.image_height||showcase.image_height||0);
  if(bytes>5*1024*1024||(width&&height&&(width<320||height<180||width/height<.28||width/height>3.8)))return '';
  if(failedCardMedia.has(u.href))return '';
  return u.href;
 }catch{return ''}
}
function previewBlock(x){
 const u=previewUrl(x);if(!u)return '';
 const alt=x.image_alt||x.media?.image_alt||x.media?.alt||x.card_content?.media?.alt||x.showcase?.media_alt||`${x.name} 的项目界面或作品截图`;
 const source=safe(x.image_source_url||x.media?.image_source_url||x.media?.source_url||x.card_content?.media?.source_url||x.showcase?.source||x.source);
 return `<figure class="card-media"><img src="${E(u)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="${E(alt)}"><figcaption>项目原始展示图${source?` · <a href="${E(source)}" target="_blank" rel="noopener noreferrer">来源</a>`:''}</figcaption></figure>`;
}
function showcaseLinks(x){
 const verifiedDemo=safe(x.usage_public_demo_url);
 const documentedDemo=safe(x.showcase?.demo_url);
 const repo=String(x.repo||'');
 const release=x.capabilities?.release_assets||x.release_assets||{};
 const hasInstallers=release.status==='verified_desktop_installer'||release.status==='verified_portable_binary'||!!release.has_desktop_installer;
 const releases=hasInstallers&&/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)?`https://github.com/${repo}/releases`:'';
 const links=[...new Map([[verifiedDemo,'打开网页体验'],[!verifiedDemo&&documentedDemo?documentedDemo:'', '查看项目提到的演示入口'],[releases,'查看可下载版本']].filter(row=>row[0]).map(row=>[row[0],row[1]])).entries()];
 return links.length?`<div class="showcase-links">${links.map(([u,label])=>`<a href="${E(u)}" target="_blank" rel="noopener noreferrer">${E(label)} ↗</a>`).join('')}</div>`:'';
}
function accessClues(x){
 const hints=[];
 const mode=String(x.usage_primary||x.usage_mode||'unknown');
 const cap=x.capabilities||{};const release=cap.release_assets||x.release_assets||{};
 if(mode==='web')hints.push('网页可直接体验');
 if(mode==='desktop'||release.status==='verified_desktop_installer'||release.status==='verified_portable_binary'||release.has_desktop_installer)hints.push('有可下载版本');
 if(mode==='self_hosted'||mode==='developer')hints.push('需要自行配置');
 if(Array.isArray(x.usage_labels)){
  if(x.usage_labels.includes('desktop_app')&&!hints.includes('有可下载版本'))hints.push('有桌面版线索');
  if(x.usage_labels.includes('self_hosted')&&!hints.includes('需要自行配置'))hints.push('需要自行配置');
 }
 if(!hints.length)return '';
 return `<div class="access-clues"><strong>怎么使用</strong><span>${hints.map(E).join(' · ')}</span></div>`;
}
function cardContent(x,t){
 const c=x.card_content||{},caps=x.capabilities||{};
 const fields=cardSourceFields(x);
 const summary=String(t.desc||fields.summary||'').trim();
 const features=[...new Set((t.features?.length?t.features:fields.features).filter(usefulCardText).map(v=>v.trim()))].slice(0,5);
 const io=c.input_output||caps.input_output||x.input_output||{};
 const ioPair=Array.isArray(io.pairs)?io.pairs.find(v=>v&&v.input&&v.output):io.status==='verified_from_evidence'&&io.input&&io.output?{input:io.input,output:io.output}:null;
 const alternative=c.alternative_to||caps.alternative_to||x.alternative_to||{};
 const altTarget=Array.isArray(alternative)?alternative[0]?.target:Array.isArray(alternative.targets)?alternative.targets[0]?.target_software:'';
 const altNote=altTarget?`项目自述可替代 ${altTarget}，实际功能可能不同。`:'';
 const audience=String(c.audience_zh||c.audience||'').trim();
 return {summary,features,ioPair,altNote,audience,explanationStatus:c.explanation_status||'unknown'};
}
function sceneReason(x){if(state.category!=='scene'||state.explore||state.query)return '';let r=state.sceneMatches.get(x.id);return r?`<div class="search-evidence">${r.provisional?'简介匹配 · 功能待核查':'场景匹配依据'}：${E(r.evidence.join(' / '))}</div>`:''}
function renderScene(){let panel=$('scenePanel'),visible=state.category==='scene'&&!state.explore&&!state.query;panel.hidden=!visible;if(!visible)return;const refresh=$('sceneRefresh');refresh.hidden=true;refresh.disabled=true;let merged=new Map(state.feedItems.map(x=>[String(x.id||x.repo).toLowerCase(),x]));for(const x of state.feedItems){const k=String(x.id||x.repo).toLowerCase();if(!merged.has(k)&&RadarDiscovery.feedEligible(x))merged.set(k,x)}let candidates=[...merged.values()].filter(x=>state.resource==='all'||state.resource===x.category);$('sceneChoices').innerHTML=RadarDiscovery.scenes.map(c=>{let n=candidates.filter(x=>RadarDiscovery.sceneMatch(x,c.id,true)).length;return `<button type="button" data-scene="${E(c.id)}" class="scene-choice${state.scene===c.id?' active':''}" aria-pressed="${state.scene===c.id}"><strong>${E(c.title)} <span>${n}</span></strong><small>${E(c.desc)}</small></button>`}).join('')}
// Comparison is a local, evidence-only workspace. No inference about suitability or safety.
function compareItems(){const all=new Map([...state.saved,...state.live,...state.feedItems].filter(officialRecord).map(x=>[x.id,x]));return [...new Set(Array.isArray(state.compareIds)?state.compareIds:[])].filter(id=>typeof id==='string'&&all.has(id)).slice(0,3).map(id=>all.get(id))}
function setCompare(ids){state.compareIds=ids.slice(0,3);store('dr0412_compare_ids',state.compareIds);renderCompare();document.querySelectorAll('[data-compare]').forEach(b=>{let active=state.compareIds.includes(b.dataset.compare);b.textContent=active?'✓ 已加入对比':'加入对比';b.setAttribute('aria-pressed',String(active))})}
function bindCardMediaFallbacks(){document.querySelectorAll('.card-media img').forEach(img=>{const fail=()=>{failedCardMedia.add(img.src);img.closest('.card-media')?.remove();};img.addEventListener('error',fail,{once:true});if(img.complete&&!img.naturalWidth)fail();});}
function renderCompare(){const items=compareItems();$('compareBar').hidden=!items.length;$('compareCount').textContent=items.length+' / 3 个项目';$('compareNames').innerHTML=items.map(x=>`<button type="button" class="compare-chip" data-remove-compare="${E(x.id)}" aria-label="移除 ${E(x.name)}">${E(x.name)} ×</button>`).join('');$('compareShow').disabled=items.length<2;$('compareShow').textContent=state.compareOpen?'收起对比':'查看对比';$('compareShow').setAttribute('aria-expanded',String(state.compareOpen&&items.length>=2));$('comparePanel').hidden=!state.compareOpen||items.length<2;if($('comparePanel').hidden)return;
const rows=[['用途',x=>E(textBlock(x).desc)||'未记录'],['具体功能',x=>'<ul>'+textBlock(x).features.map(f=>`<li>${E(f)}</li>`).join('')+'</ul>'],['资源类型',x=>E(x.is_skill?'独立 Skill':types[x.category]||'项目')],['使用线索',x=>RadarDiscovery.accessHints(x).map(E).join(' · ')||'现有资料未注明'],['Stars',x=>E((x.is_skill?'所属仓库 · ':'')+displayStars(x))],['Forks',x=>E(displayForks(x))],['最近推送',x=>E(date(x.pushed_at))],['原始依据',x=>`<a href="${E(safe(x.source))}" target="_blank" rel="noopener noreferrer">GitHub 文档 ↗</a>`],['使用入口',x=>[safe(x.showcase?.demo_url)?`<a href="${E(safe(x.showcase.demo_url))}" target="_blank" rel="noopener noreferrer">文档演示 ↗</a>`:'',safe(x.homepage)?`<a href="${E(safe(x.homepage))}" target="_blank" rel="noopener noreferrer">项目官网 ↗</a>`:'',`<a href="${E(safe(x.html_url))}" target="_blank" rel="noopener noreferrer">GitHub 仓库 ↗</a>`].filter(Boolean).join('<br>')]];
$('compareTable').innerHTML='<table><thead><tr><th scope="col">项目资料</th>'+items.map(x=>`<th scope="col">${E(x.name)}<small>${E(x.full_name)}</small></th>`).join('')+'</tr></thead><tbody>'+rows.map(([label,fn])=>'<tr><th scope="row">'+E(label)+'</th>'+items.map(x=>'<td>'+fn(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
function shareItems(){return state.saved.map(x=>state.feedItems.find(y=>y.id===x.id)||x).filter(officialRecord)}
function sharePayload(){return RadarToolboxShare.buildSharePayload($('shareTitle').value,$('shareNote').value,shareItems(),RadarDiscovery.localDay())}
function downloadShare(content,filename,mime){const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportSaved(){if(!state.saved.length)return;$('shareStatus').textContent='当前收藏 '+state.saved.length+' 个项目。分享文件只包含公开项目资料，不包含浏览记录。';const dialog=$('toolboxShareDialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','')}
let verifyingFavorites=false;
const checkedFavoriteReferences=new Set();
async function verifyFavorites(){
 if(verifyingFavorites)return;
 const known=new Set([...state.feedItems,...state.live].map(x=>x.repo.toLowerCase()));
 const pending=state.saved.filter(x=>canonicalRepo(x)&&allowed(x.repo)&&!officialRecord(x)&&!known.has(x.repo.toLowerCase())&&!checkedFavoriteReferences.has(x.repo.toLowerCase()));
 if(!pending.length)return;
 verifyingFavorites=true;
 notice('正在通过 GitHub API 核对收藏中的未验证仓库。');
 try{
  for(const reference of pending.slice(0,6)){
   const response=await requestApi('/api/repository',{body:JSON.stringify({repo:reference.repo})});
   const result=await response.json();
   if(result.limited)break;
   checkedFavoriteReferences.add(reference.repo.toLowerCase());
   if(!result.item||!officialRecord(result.item))continue;
   state.saved=state.saved.map(x=>x.repo.toLowerCase()===reference.repo.toLowerCase()?result.item:x);
  }
  persistSaved();
  if(state.category==='saved'&&!state.query){
   render(true);
   if(state.saved.some(x=>canonicalRepo(x)&&allowed(x.repo)&&!officialRecord(x)&&!known.has(x.repo.toLowerCase())))
    notice('部分收藏等待 GitHub 核对。再次打开「我的收藏」可继续核对。','warning');
   else notice('收藏中的仓库已通过 GitHub 核对。');
  }
 }finally{verifyingFavorites=false;}
}
function persistSaved(){state.saved=RadarToolboxShare.saveUnifiedSaved(localStorage,state.saved)}
function importSavedBackup(text){const imported=RadarToolboxShare.parseImportPayload(text),known=new Set(state.saved.map(x=>x.id.toLowerCase()));let added=0;for(const item of imported){if(known.has(item.id.toLowerCase()))continue;const full=state.feedItems.find(x=>x.id.toLowerCase()===item.id.toLowerCase())||state.feedItems.find(x=>x.repo.toLowerCase()===item.repo.toLowerCase());state.saved.push(full||item);known.add(item.id.toLowerCase());added++;}persistSaved();render(true);return {added,total:state.saved.length};}
const TERM_GLOSSARY=[
 [/\bOCR\b/i,'OCR','从图片或扫描件中识别文字'],
 [/\bASR\b/i,'ASR','把语音识别成文字'],
 [/\bTTS\b/i,'TTS','把文字转换成语音'],
 [/\bLLM\b/i,'LLM','大语言模型，也就是能理解和生成文字的 AI 模型'],
 [/\bAPI\b/i,'API','让不同软件互相调用功能的接口'],
 [/\bSDK\b/i,'SDK','供开发者把某项功能集成进自己软件的工具包'],
 [/\bCLI\b/i,'CLI','通过输入命令来操作的软件方式'],
 [/\bGIS\b/i,'GIS','地理信息系统，用于处理地图和位置数据'],
 [/\bCAD\b/i,'CAD','计算机辅助设计，常用于绘图和工程设计'],
 [/\bNAS\b/i,'NAS','连接网络使用的文件存储设备'],
 [/\bMCP\b/i,'MCP','让 AI 应用连接外部工具和资料的一种协议'],
 [/\bDocker\b/i,'Docker','把软件及其运行环境打包，方便部署'],
 [/\bKubernetes\b|\bK8s\b/i,'Kubernetes','用于管理多台机器上运行的软件服务'],
 [/\bWebGL\b|\bWebGPU\b/i,'WebGL / WebGPU','让浏览器利用显卡绘制复杂图形的技术'],
 [/\bVAD\b/i,'VAD','自动判断一段录音里哪些部分有人说话'],
 [/自托管/,'自托管','软件由你自己部署和管理，而不是完全交给网站服务商'],
 [/量化/,'量化','用更少的数据精度存储模型，通常能降低内存占用'],
 [/向量数据库/,'向量数据库','按内容相似程度查找资料的数据库']
];
function glossaryBlock(x,t){const text=[t.desc,...(t.features||[])].join(' ');const rows=TERM_GLOSSARY.filter(([re])=>re.test(text)).slice(0,5);if(!rows.length)return '';return `<details class="term-glossary"><summary>这些技术词是什么意思？</summary><ul>${rows.map(([,name,desc])=>`<li><strong>${E(name)}</strong>：${E(desc)}</li>`).join('')}</ul></details>`;}
function renderSearchIntentSummary(){const panel=$('searchIntentSummary');if(!panel)return;const visible=!!state.query&&state.mode==='smart';const plan=visible?RadarSearch.discoveryPlan(state.query,state.queryTranslations[state.query]||''):null;if(!plan||(!plan.input&&!plan.output&&!plan.alternativeTo&&!plan.summary)){panel.hidden=true;panel.textContent='';return;}const constraints=plan.constraints?.length?`<span class="intent-conditions">筛选条件：${E(plan.constraints.join(' · '))}</span>`:'';const flow=plan.input&&plan.output?`<div class="intent-flow"><span><small>你提供</small><strong>${E(plan.input)}</strong></span><b aria-hidden="true">→</b><span><small>想得到</small><strong>${E(plan.output)}</strong></span></div>`:'';const alternative=plan.alternativeTo?`<strong class="intent-alternative">正在寻找 ${E(plan.alternativeTo)} 的替代工具</strong><small>会优先找用途相近的项目，但不代表功能完全相同。请按具体功能和许可证逐项比较。</small>`:'';panel.innerHTML=`<div class="intent-summary-head"><span>需求理解</span><strong>${E(plan.intent||'按任务查找')}</strong></div>${flow}${alternative}${plan.summary?`<p>${E(plan.summary)}</p>`:''}${constraints}`;panel.hidden=false;}
function card(x){
 const t=textBlock(x),content=cardContent(x,t),url=safe(x.html_url),source=safe(x.source),home=safe(x.homepage);
 const saved=state.saved.some(y=>y.id===x.id),match=state.query?state.matches.get(x.id):null;
 const matchText=match?`${match.layer==='tools'||state.activeDiscoveryQuery&&state.activeDiscoveryLane==='tools'?'辅助工具 · 非主题专属 · ':match.layer==='adjacent'||state.activeDiscoveryQuery&&state.activeDiscoveryLane==='adjacent'?'延伸方向 · 非主题专属 · ':''}${(state.mode==='name'?['名称精确匹配','名称部分匹配','拼写接近'][match.tier]:['名称精确匹配','功能匹配','部分需求匹配','关联结果','词组接近','原站候选 · 待核查'][match.tier])} · ${match.evidence.slice(0,3).join(' / ')}`:'';
 const daily=state.category==='daily'&&!state.explore&&!state.query,isToday=!state.dailyDate||state.dailyDate===RadarDiscovery.localDay();
 const lead=daily&&isToday&&state.page===0&&state.resource==='all'&&state.pool[0]?.id===x.id;
 const featureBlock=content.features.length?`<div class="repo-features"><strong class="features-label">它能帮你做什么</strong><ul>${content.features.map(f=>`<li>${E(f)}</li>`).join('')}</ul></div>`:'';
 const glossary=glossaryBlock(x,t);
 const ioBlock=content.ioPair?`<div class="card-io"><span>输入</span><strong>${E(content.ioPair.input)}</strong><b aria-hidden="true">→</b><span>输出</span><strong>${E(content.ioPair.output)}</strong></div>`:'';
 const altBlock=content.altNote?`<div class="card-alternative">${E(content.altNote)}</div>`:'';
 const audience=content.audience?`<div class="card-audience">适合：${E(content.audience)}</div>`:'';
 const summary=content.summary?`<p class="repo-description">${E(content.summary)}</p>`:'';
 const sourceLabel=state.category==='saved'?'本机收藏':state.query?searchSourceLabel():x.discoverySource==='live'?'GitHub 实时发现':'GitHub 官方数据';
 const access=accessClues(x),media=previewBlock(x),links=showcaseLinks(x);
 return `<article data-repository="${E(x.repo)}" class="repo-card${lead?' daily-lead':''}">
  ${daily?`<div class="daily-hook"><span>${lead?'今日主推 · ':''}${E(state.dailyWhy?.[x.id]||'技术发现')}</span></div>`:''}
  <div class="card-top"><div class="repo-glyph">◇</div><div class="repo-title"><a href="${E(url)}" target="_blank" rel="noopener noreferrer">${E(x.name)}</a><div class="repo-owner">${E(x.full_name)}</div></div><button class="save-button ${saved?'saved':''}" data-save="${E(x.id)}" type="button" aria-pressed="${saved}" aria-label="${saved?'取消收藏':'加入收藏'}：${E(x.name)}" title="${saved?'取消收藏':'加入收藏'}">${saved?'★':'☆'}</button></div>
  ${media}
  ${match?`<div class="search-evidence">${E(matchText)}</div>`:''}${sceneReason(x)}
  ${state.explore&&!state.query?`<div class="explore-reason">${E(RadarDiscovery.reason(x,[]))}</div>`:''}
  ${summary}
  ${featureBlock}${glossary}${ioBlock}${altBlock}${audience}${access}${links}
  <div class="card-source-note">${E(sourceLabel)} · <a href="${E(safe(x.api_url)||url)}" target="_blank" rel="noopener noreferrer">官方数据 ↗</a> · <a href="${E(source||url)}" target="_blank" rel="noopener noreferrer">查看项目来源 ↗</a></div>
  <div class="card-related"><button type="button" class="detail-toggle" data-related="${E(x.id)}" aria-expanded="false">找同类工具</button> <button type="button" class="detail-toggle" data-live-detail="${E(x.repo)}">读取 GitHub README</button> <button type="button" class="detail-toggle compare-add" data-compare="${E(x.id)}" aria-pressed="${state.compareIds.includes(x.id)}">${state.compareIds.includes(x.id)?'✓ 已加入对比':'加入对比'}</button><div class="related-results state-panel" hidden></div></div>
  <div class="card-tags"><span class="tag type">${E(x.is_skill?'独立 Skill':types[x.category]||'项目')}</span>${x.usage_primary==='web'?'<span class="tag usage-tag">网页体验</span>':x.usage_primary==='desktop'?'<span class="tag usage-tag">桌面应用</span>':x.usage_primary==='self_hosted'||x.usage_primary==='developer'?'<span class="tag usage-tag">需要配置</span>':x.usage_primary==='unknown'?'<span class="tag usage-tag muted">使用方式待核实</span>':''}${x.funny?'<span class="tag">趣味项目</span>':''}${x.archived?'<span class="tag archive-warning">已归档 · 只读</span>':x.disabled?'<span class="tag archive-warning">仓库已停用</span>':''}</div>
  <div class="card-footer"><div class="repo-stats">${x.is_skill?'所属仓库 ':''}★ ${E(displayStars(x))}<br>⑂ Fork ${E(displayForks(x))} ${E(trendInfo(x))}<br>更新 ${E(date(x.updated_at||x.pushed_at))}</div><span class="repo-links">${home?`<a class="repo-open" href="${E(home)}" target="_blank" rel="noopener noreferrer">项目官网 ↗</a>`:''}<a class="repo-open" href="${E(url)}" target="_blank" rel="noopener noreferrer">GitHub 仓库 ↗</a></span></div>
  ${!state.query&&state.category!=='saved'?`<button class="hide-discovery" type="button" data-hide-repo="${E(x.repo.toLowerCase())}">不感兴趣</button>`:''}
 </article>`;
}
function renderRelatedDiscovery(){
 const panel=$('relatedDiscovery');
 if(!panel)return;
 const plan=state.query&&state.mode==='smart'?RadarSearch.discoveryPlan(state.query,state.queryTranslations[state.query]||''):null;
 panel.hidden=!plan;
 if(!plan){panel.textContent='';return;}
 const active=plan.lanes.find(x=>x.id===state.activeDiscoveryLane)||plan.lanes[0];
 panel.innerHTML=`<div class="related-head"><div><div class="related-kicker">RELATED DISCOVERY</div><strong>${plan.alternativeTo?'寻找 '+E(plan.alternativeTo)+' 的替代方案':'围绕「'+E(plan.subject)+'」继续探索'}</strong><p>已识别主题：${E(plan.subject)} · 任务意图：${E(plan.intent)}${plan.input&&plan.output?' · '+E(plan.input)+' → '+E(plan.output):''}${plan.modality?' · 形式：'+E(plan.modality):''}${plan.constraints?.length?' · 保留条件：'+E(plan.constraints.join('、')):''}</p></div><span class="related-hint">${plan.alternativeTo?'按主要用途比较候选，不默认视为完全平替':plan.input&&plan.output?'先匹配能完成这项输入到输出任务的项目':'先找直接相关项目，再扩展到相邻方向与辅助工具'}</span></div><div class="related-lanes">${plan.lanes.map(lane=>`<section class="related-lane${lane.id===active.id?' active':''}"><div class="related-lane-title"><strong>${E(lane.title)}</strong><small>${E(lane.description)}</small></div><div class="related-chips">${lane.items.map(item=>`<button type="button" class="related-chip${lane.id===active.id&&item.query===state.activeDiscoveryQuery?' active':''}" data-discovery-lane="${E(lane.id)}" data-discovery-query="${E(item.query)}" aria-pressed="${String(lane.id===active.id&&item.query===state.activeDiscoveryQuery)}">${E(item.label)} <span>↗</span></button>`).join('')}</div></section>`).join('')}</div><p class="related-note">${E(active.note)} 点击某个方向后，会保留原始主题，并单独检索该方向。</p>`;
}
function render(reset=false){
 if(reset){state.pool=select();state.page=0}
 const rows=state.pool, shown=rows.slice(state.page*8,state.page*8+8);
 const dailyView=state.category==='daily'&&!state.explore&&!state.query,today=RadarDiscovery.localDay(),selectedDay=state.dailyDate||today;
 const discovering=!state.query&&state.category!=='saved'&&(!dailyView||selectedDay===today);
 if(dailyView&&selectedDay===today&&state.resource==='all'&&state.page===0&&shown.length){
  state.dailyHistory=RadarDiscovery.rememberDaily(state.dailyHistory,today,shown,state.dailyWhy||{});
  store('dr049_daily_history',state.dailyHistory);
 }
 $('dailyHistoryBar').hidden=!dailyView;
 if(dailyView){
  const days=[today,...Object.keys(state.dailyHistory).filter(d=>d<today).sort().reverse()];
  $('dailyDate').innerHTML=days.map(d=>`<option value="${E(d)}">${E(d===today?'今天 · '+d:d)}</option>`).join('');
  $('dailyDate').value=selectedDay;
  $('dailyHistoryNote').textContent=selectedDay===today?'优先展示尚未浏览的 GitHub 项目。':'回顾当天展示的首批项目。';
 }
 const [title,kicker,desc]=state.explore&&!state.query?['随便探索','DISCOVER SOMETHING NEW','按领域探索尚未浏览的 GitHub 项目。']:categories[state.category];
 $('resultTitle').textContent=state.query?`搜索：${state.query}`:title;
 $('resultKicker').textContent=state.query?'SEARCH RESULTS':kicker;
 $('resultDescription').textContent=state.query?'查询 GitHub 官方仓库，按名称、功能描述和关键词排序。':desc;
 document.querySelectorAll('[data-category]').forEach(b=>{
  const active=!state.explore&&!state.query&&b.dataset.category===state.category;
  b.classList.toggle('active',active);
  if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 });
 document.querySelectorAll('[data-resource]').forEach(b=>{
  const active=b.dataset.resource===state.resource;
  b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
 });
 $('resourceFilters').hidden=state.category==='saved';
 const usageCounts=RadarUsageModes.counts(state.query?state.live:state.feedItems);
 $('usageFilters').hidden=state.category==='saved'||!usageCounts.all;
 document.querySelectorAll('[data-usage]').forEach(b=>{
  const active=b.dataset.usage===state.usage;
  b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  const labels={all:'全部',easy:'简单上手',web:'网页体验',desktop:'桌面应用',configured:'需要配置',unknown:'方式待核实'};
  const count=usageCounts[b.dataset.usage];
  b.textContent=labels[b.dataset.usage]+(Number.isInteger(count)?' · '+count:'');
 });
 renderScene();
 $('searchSortBar').hidden=!state.query;
 $('queryTranslate').hidden=state.mode==='name'||!state.query||!/[\u3400-\u9fff]/.test(state.query);
 $('queryTranslate').textContent=state.queryTranslations[state.query]?'重新翻译搜索词':'扩展中文搜索（Edge）';
 $('searchSort').value=state.sort;
 const nameLike=!!state.query&&RadarSearch.nameIntent(state.query,state.mode);
 const exactCount=state.query?rows.filter(x=>RadarSearch.exactName(x,state.query)).length:0;
 $('searchMatchNotice').hidden=!state.query||(!exactCount&&!nameLike);
 $('searchMatchNotice').textContent=exactCount?`找到 ${exactCount} 个名称完全匹配的项目。`:'当前结果没有完全同名的仓库。';
 renderSearchIntentSummary();renderRelatedDiscovery();
 $('githubSearchLink').href='https://github.com/search?type=repositories&q='+encodeURIComponent(state.query);
 $('resultCount').textContent=`${rows.length} 项 · ${rows.length?state.page+1:0}/${Math.ceil(rows.length/8)} 批`;
 renderDataTimestamp();
 const hasNext=state.page+1<Math.ceil(rows.length/8);
 $('refreshButton').textContent=state.query?'↻ 重新搜索':state.category==='saved'?'↻ 检查收藏':'↻ 刷新发现';
 $('refreshButton').disabled=state.feedBusy||state.liveBusy;
 $('shuffleButton').disabled=state.feedBusy||(!hasNext&&!discovering);
 $('shuffleButton').textContent=hasNext||discovering?'⤨ 换一批':'已到最后一批';
 $('prevBatch').hidden=state.page===0;
 $('explorePreferences').hidden=!state.explore||!!state.query;
 $('feedMore').hidden=true;$('sceneRefresh').hidden=true;$('laneRefresh').hidden=true;
 $('feedContinuous').checked=state.feedContinuous;
 $('resultsGrid').classList.toggle('community-feed',state.explore&&state.feedContinuous);
 $('exploreStats').textContent=`当前候选 ${rows.length} 个 · 已看过 ${seenRepoIds().length} 个 · 已隐藏 ${state.hiddenRepos.length} 个`;
 $('restoreHidden').disabled=!state.hiddenRepos.length;
 $('resetSeen').disabled=!seenRepoIds().length;
 $('resetSeen').textContent=state.resetSeenConfirmUntil>Date.now()?'再次点击确认重置':'重置浏览记录';
 $('moreButton').hidden=!(state.query&&state.liveKey===searchKey()&&state.liveMore);
 $('moreButton').disabled=state.liveBusy;
 $('moreButton').textContent='从 GitHub 获取下一页（联网）';
 $('exploreButton').setAttribute('aria-pressed',String(state.explore));
 $('exploreButton').classList.toggle('active',state.explore);
 if(state.category!=='saved')rememberSeen(shown);
 $('resultsGrid').innerHTML=shown.length?shown.map(card).join(''):emptyStateMarkup();
 bindCardMediaFallbacks();renderCompare();
 $('exportSaved').hidden=state.category!=='saved';
 $('exportSaved').disabled=!state.saved.some(officialRecord);
 const terms=state.query&&state.mode==='smart'?expand(state.query):[];
 $('termChoices').innerHTML=terms.map(t=>`<button type="button" data-live-term="${E(t)}" class="secondary-button${state.liveTerm===t?' active':''}">${E(t)}</button>`).slice(0,8).join(' ');
 if(persistentTranslator?.isEnabled()&&persistentTranslator.isReady()&&shown.length)persistentTranslator.scheduleVisibleItems(shown.map(translationInput));
}
function searchKey(){return state.mode+'|'+state.query.trim().toLowerCase()+(state.activeDiscoveryQuery?'|'+state.activeDiscoveryLane+'|'+state.activeDiscoveryQuery:'')}
const searchCoordinator=RadarSearchCoordinator.createCoordinator({
 getState:()=>state, canSearch:()=>true, patchState:p=>Object.assign(state,p), searchKey, expand,
 nameIntent:(q,m)=>RadarSearch.nameIntent(q,m),
 fetchJson:async(url,body)=>{const r=await requestApi(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {r,j:await r.json()};},
 mergeDetail:mergeCardDetails,
 onNotice:(msg,kind)=>notice(msg,kind),
 onBusy:b=>{if(b)$('resultsGrid').setAttribute('aria-busy','true');else $('resultsGrid').removeAttribute('aria-busy');$('moreButton').disabled=b;},
 onRender:reset=>render(reset),
 onAfterDetail:item=>publicApi.register([item])

});
function liveSearch(next=false,variant=null){
 return searchCoordinator.search(next,variant||(!next&&state.activeDiscoveryQuery?state.activeDiscoveryQuery:null),true);
}
function liveDetail(repo,options={}){return searchCoordinator.loadDetails(repo,options)}
function refreshOutcome({summary,rows=[],fresh=[],failed='',limited=false,readError=false}){
 const freshSet=new Set(fresh.map(repo=>String(repo).toLowerCase()));
 const added=rows.slice(0,8).filter(item=>freshSet.has(String(item.repo||'').toLowerCase())).length;
 const incomplete=!!(failed||limited||readError);
 if(incomplete){
  const issue=limited?'GitHub 查询受到匿名请求限制，结果可能不完整。':failed||(readError?'项目列表读取失败。':'本轮更新未完整完成。');
  const visible=rows.length
   ?added?'已从 GitHub 实时查询取得部分新项目，本批展示 '+added+' 个。':'当前仅展示此前取得的未浏览项目。'
   :'当前没有可展示的候选。';
  return {message:[summary,issue,visible].filter(Boolean).join(' '),kind:'warning',added};
 }
 const outcome=rows.length
  ?added?'已取得新的官方项目，本批展示 '+added+' 个。':'本轮没有新项目，已展示此前取得的未浏览项目。'
  :'本轮没有新项目，当前没有更多可展示的候选。';
 return {message:[summary,outcome].filter(Boolean).join(' '),kind:'',added};
}
async function refreshDiscovery(){
 if(state.feedBusy)return;
 const view=activeDiscoveryView();
 const sameView=()=>activeDiscoveryView()===view;
 state.feedBusy=true;
 $('resultsGrid').setAttribute('aria-busy','true');
 $('refreshButton').disabled=true;$('shuffleButton').disabled=true;
 notice('正在读取最新项目数据…');
 let snapshot={changed:false,fresh:[]},readError=false,failed='',limited=false;
 try{
  const moderationOK=await readTakedowns();
  render();
  if(!sameView())return;
  if(state.query)return await liveSearch();
  if(state.category==='saved'){
   try{await verifyFavorites();}
   catch(error){notice('收藏核对未完成；已保留本机收藏。可稍后重试。','warning');}
   if(sameView()&&$('noticeBar').textContent==='正在读取最新项目数据…')
    notice('本次没有需要联网核对的收藏；收藏保存在当前浏览器。');
   return;
  }
  try{snapshot=await readSnapshot()}
  catch(error){
   readError=true;
   state.snapshotReadState='error';
   state.snapshotReadError=error?.message||'项目数据读取失败';
  }
  if(!sameView())return;
  const summary=snapshotFreshness().notice+(moderationOK?'':' 暂未能复核最新下架名单。');
  if(state.dailyDate&&state.dailyDate!==RadarDiscovery.localDay()){
   notice(summary,readError?'error':'');return;
  }
  let rows=select({unseen:true,priority:snapshot.fresh});
  let fresh=snapshot.fresh;
  if(!rows.length){
   notice(summary+' 正在查询 GitHub，补充下一批候选…',readError?'error':'');
   const scope=state.explore?{}:state.category==='scene'?{scene:state.scene}:state.category==='funny'?{scene:'fun'}:
    ['top','recent'].includes(state.category)?{lane:state.category}:{};
   const known=new Set(state.feedItems.map(x=>x.repo.toLowerCase()));
   try{
    const r=await requestApi('/api/feed',{body:JSON.stringify({...scope,expand:true})});
    const data=await r.json();
    limited=!!data.limited;
    if(limited||!r.ok||data.error||data.partial)failed=data.status||'本轮 GitHub 查询未完成。';
    const online=(data.items||[]).filter(officialRecord).map(x=>({...x,discoverySource:'live'}));
    state.onlineItems=mergeDiscovery(state.onlineItems,online).slice(-500);
    state.feedItems=mergeDiscovery(state.feedItems,online);
    publicApi.register(online);
    fresh=online.filter(x=>!known.has(x.repo.toLowerCase())).map(x=>x.repo.toLowerCase());
   }catch{failed='GitHub 查询未完成。'}
   if(!sameView())return;
   rows=select({unseen:true,priority:fresh});
  }
  if(rows.length){state.pool=rows;state.page=0;}
  const outcome=refreshOutcome({summary,rows,fresh,failed,limited,readError});
  notice(outcome.message,outcome.kind);
 }catch(error){
  state.snapshotReadState='error';
  state.snapshotReadError=error?.message||'刷新未完成';
  notice('项目数据刷新未完成 · 可重试，或直接搜索 GitHub 实时结果','error');
 }finally{
  state.feedBusy=false;
  if(!state.liveBusy)$('resultsGrid').removeAttribute('aria-busy');
  const bar=$('noticeBar');
  if(bar.dataset.owner==='operation'&&(bar.textContent==='正在读取最新项目数据…'||bar.textContent.includes('正在查询 GitHub，补充下一批候选…')))notice('','','freshness');
  render();
  renderFreshness(false);
 }
}
$('feedMore').onclick=refreshDiscovery;
$('sceneRefresh').onclick=refreshDiscovery;
$('feedContinuous').onchange=()=>{state.feedContinuous=$('feedContinuous').checked;render()};
$('moreButton').onclick=()=>liveSearch(true);$('termChoices').onclick=e=>{let b=e.target.closest('[data-live-term]');if(b&&!state.liveBusy){state.activeDiscoveryLane='direct';state.activeDiscoveryQuery='';liveSearch(false,b.dataset.liveTerm)}};
$('relatedDiscovery').onclick=e=>{let b=e.target.closest('[data-discovery-query]');if(!b||state.liveBusy)return;const lane=b.dataset.discoveryLane,query=b.dataset.discoveryQuery,plan=RadarSearch.discoveryPlan(state.query,state.queryTranslations[state.query]||''),meta=plan?.lanes.find(x=>x.id===lane);if(!meta)return;state.activeDiscoveryLane=lane;state.activeDiscoveryQuery=query;state.live=[];state.liveKey='';state.liveTerm='';state.liveTracks=[];state.liveTotal=null;state.liveMore=false;state.liveSource='';render(true);notice('正在沿「'+meta.title+'」方向查找：'+query+'。原始主题保持不变。');liveSearch(false,query)};
async function translate(x){if(!translator||!x||x.zh)return;try{let features=[];for(let f of x.features)features.push(await translator.translate(f));let description=x.description?await translator.translate(x.description):'';state.translations[x.id]={features,description};store('dr040_translations',state.translations);render()}catch(e){notice('翻译未完成，保留原文。','warning')}}
$('translationToggle').onclick=async()=>{
 if(persistentTranslator&&persistentTranslator.isEnabled()&&persistentTranslator.isReady()){persistentTranslator.disable();return;}
 if(!('Translator'in window)){notice('当前 Edge 未提供网页翻译 API；已保存的中文介绍仍可直接查看。','warning');return;}
 try{
  $('translationStatus').textContent='正在启用 Edge 语言包（可能需要下载）';
  if(persistentTranslator){await persistentTranslator.enable();return;}
  let opts={sourceLanguage:'en',targetLanguage:'zh-Hans'};
  let a=await Translator.availability(opts);if(a==='unavailable')throw Error('当前语言对不可用');
  translator=await Translator.create(opts);
  $('translationStatus').textContent='Edge 翻译已启用，译文已保存在本机。';
  render();
 }catch(e){notice('Edge 翻译暂不可用：'+e.message+'。仍可浏览原文。','warning');}
};
$('queryTranslate').onclick=async()=>{let q=state.query;if(!q||state.mode==='name'||!/[\u3400-\u9fff]/.test(q))return;if(!('Translator'in window)){notice('当前浏览器不支持本地翻译功能。原搜索结果仍可使用。','warning');return}let b=$('queryTranslate');b.disabled=true;try{let opts={sourceLanguage:'zh-Hans',targetLanguage:'en'};if(!queryTranslator){let a=await Translator.availability(opts);if(a==='unavailable')throw Error('当前语言对不可用');notice('正在准备中文转英文语言包。下载期间仍可浏览当前结果。');queryTranslator=await Translator.create(opts)}let translated=String(await queryTranslator.translate(q)).trim().slice(0,200);if(!translated||!/[a-z]/i.test(translated))throw Error('未生成有效英文');state.queryTranslations[q]=translated;store('dr044_query_translations',state.queryTranslations);if(state.query===q&&state.mode!=='name'){render(true);notice('已将英文译文加入检索：'+translated+'。原始中文查询仍保留。');liveSearch(false,translated)}}catch(e){notice('搜索词翻译暂不可用：'+e.message,'warning')}finally{b.disabled=false}};
$('sceneChoices').onclick=e=>{let b=e.target.closest('[data-scene]');if(b&&RadarDiscovery.scenes.some(x=>x.id===b.dataset.scene)){state.scene=b.dataset.scene;render(true)}};$('dailyDate').onchange=()=>{state.dailyDate=$('dailyDate').value;render(true)};$('searchSort').onchange=()=>{state.sort=$('searchSort').value;render(true)};$('exploreButton').onclick=()=>{clearSearchNotice();if(state.explore){state.explore=false;state.category='top';state.resource='all';state.query='';$('searchInput').value='';render(true);return}state.explore=true;state.category='top';state.resource='all';state.query='';$('searchInput').value='';render(true)};$('searchForm').onsubmit=e=>{e.preventDefault();clearSearchNotice();state.explore=false;state.query=$('searchInput').value.trim();state.activeDiscoveryLane='direct';if(state.category==='saved')state.category='top';state.resource='all';state.usage='all';render(true);liveSearch()} ;$('searchModes').onclick=e=>{let b=e.target.closest('[data-mode]');if(b){clearSearchNotice();state.mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(v=>{const active=v===b;v.classList.toggle('active',active);v.setAttribute('aria-pressed',String(active))});$('searchForm').querySelector('[type=submit]').textContent='搜索 ↗';$('searchInput').placeholder=state.mode==='name'?'输入项目名称或 owner/repo……':'输入中文关键词、功能或一个想法……';if(state.query){render(true);liveSearch()}}};$('categoryNav').onclick=e=>{let b=e.target.closest('[data-category]');if(b){clearSearchNotice();state.explore=false;state.category=b.dataset.category;state.dailyDate='';state.resource='all';state.query='';$('searchInput').value='';render(true);if(state.category==='saved')verifyFavorites();}};$('resourceFilters').onclick=e=>{let b=e.target.closest('[data-resource]');if(b){state.resource=b.dataset.resource;render(true)}};$('usageFilters').onclick=e=>{let b=e.target.closest('[data-usage]');if(b){state.usage=b.dataset.usage;render(true)}};document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>{clearSearchNotice();state.explore=false;$('searchInput').value=b.dataset.prompt;state.query=b.dataset.prompt;state.mode='smart';state.category='top';state.resource='all';document.querySelectorAll('[data-mode]').forEach(v=>{const active=v.dataset.mode==='smart';v.classList.toggle('active',active);v.setAttribute('aria-pressed',String(active))});render(true);liveSearch()});$('shuffleButton').onclick=()=>{
 const seen=new Set(seenRepoIds());
 let next=state.page+1;
 while(next*8<state.pool.length){
  const batch=state.pool.slice(next*8,next*8+8);
  if(state.query||state.category==='saved'||batch.some(x=>!seen.has(x.repo.toLowerCase()))){
   if(!state.query&&state.category!=='saved'){
    const remaining=state.pool.slice(next*8).filter(x=>!seen.has(x.repo.toLowerCase()));
    state.pool=[...state.pool.slice(0,next*8),...remaining];
   }
   state.page=next;render();return;
  }
  next++;
 }
 if(!state.query&&state.category!=='saved')refreshDiscovery();
};
$('prevBatch').onclick=()=>{if(state.page>0){state.page--;render()}};$('restoreHidden').onclick=()=>{state.hiddenRepos=[];store('dr047_hidden_repos',[]);render(true)};$('resetSeen').onclick=()=>{if(!(state.resetSeenConfirmUntil>Date.now())){state.resetSeenConfirmUntil=Date.now()+5000;$('resetSeen').textContent='再次点击确认重置';notice('5秒内再次点击，可清除本机浏览记录。');clearTimeout(state.resetSeenTimer);state.resetSeenTimer=setTimeout(()=>{if(Date.now()>=state.resetSeenConfirmUntil){state.resetSeenConfirmUntil=0;$('resetSeen').textContent='重置浏览记录'}},5000);return}clearTimeout(state.resetSeenTimer);state.resetSeenConfirmUntil=0;state.discoverySeen=[];state.dailySeen=[];state.seenAt={};displayedThisSession.clear();state.dailyHistory={};store('dr051_seen_at',{});store('dr046_discovery_seen',[]);store('dr050_daily_seen',[]);store('dr049_daily_history',{});render(true);notice('本机推荐浏览记录已清除。')};$('refreshButton').onclick=refreshDiscovery;$('laneRefresh').onclick=refreshDiscovery;$('compareShow').onclick=()=>{state.compareOpen=!state.compareOpen;renderCompare()};$('compareClear').onclick=()=>{state.compareOpen=false;setCompare([])};$('compareNames').onclick=e=>{let b=e.target.closest('[data-remove-compare]');if(b)setCompare(compareItems().map(x=>x.id).filter(id=>id!==b.dataset.removeCompare))};$('exportSaved').onclick=exportSaved;
$('shareHtml').onclick=()=>{const p=sharePayload();downloadShare(RadarToolboxShare.renderStandaloneHtml(p),'Discovery-Radar-我的工具箱.html','text/html;charset=utf-8');$('shareStatus').textContent='分享网页已生成，可直接发给朋友或放到静态网站。'};
$('shareMarkdown').onclick=()=>{const p=sharePayload();downloadShare(RadarToolboxShare.renderMarkdown(p),'Discovery-Radar-我的工具箱.md','text/markdown;charset=utf-8');$('shareStatus').textContent='Markdown 清单已生成。'};
$('shareJson').onclick=()=>{const p=sharePayload();downloadShare(JSON.stringify(p,null,2),'Discovery-Radar-收藏备份.json','application/json;charset=utf-8');$('shareStatus').textContent='跨设备备份已生成。请自行保存文件。'};
$('toolboxShareDialog').addEventListener('click',e=>{if(e.target===$('toolboxShareDialog'))$('toolboxShareDialog').close()});
$('shareImport').onclick=async()=>{const file=$('shareImportFile').files?.[0];if(!file){$('shareStatus').textContent='先选择一个 JSON 备份文件。';return;}if(file.size>1000000){$('shareStatus').textContent='备份文件超过 1 MB，请确认文件来源。';return;}try{const result=importSavedBackup(await file.text());$('shareStatus').textContent=`导入完成：新增 ${result.added} 个项目，当前共 ${result.total} 个收藏。`;$('shareImportFile').value='';}catch(e){$('shareStatus').textContent='导入失败：备份格式无效或文件内容不完整。';}};$('lightboxClose')?.addEventListener('click',()=>$('mediaLightbox')?.close());
$('mediaLightbox')?.addEventListener('click',e=>{if(e.target===$('mediaLightbox'))$('mediaLightbox').close();});
$('snapshotStatePanel').onclick=e=>{if(e.target.closest('[data-retry-snapshot]')){retrySnapshot();return;}if(e.target.closest('[data-focus-search]')){$('searchInput').focus();return;}};
$('resultsGrid').onclick=e=>{
if(e.target.closest('[data-retry-snapshot]')){retrySnapshot();return;}
if(e.target.closest('[data-focus-search]')){$('searchInput').focus();return;}
let pimg=e.target.closest('.card-media img');
if(pimg&&$('mediaLightbox')){
 $('lightboxImg').src=pimg.currentSrc||pimg.src;
 $('lightboxTitle').textContent=pimg.alt||'项目界面预览';
 const cardEl=pimg.closest('.repo-card');
 const srcLink=cardEl?.querySelector('.repo-links a[href^="https://github.com/"]');
 $('lightboxSource').href=srcLink?srcLink.href:'https://github.com';
 if(typeof $('mediaLightbox').showModal==='function')$('mediaLightbox').showModal();
 return;
}let pb=e.target.closest('[data-preview]');if(pb){let id=pb.dataset.preview;if(state.previewIds.has(id))state.previewIds.delete(id);else state.previewIds.add(id);render();return}let detail=e.target.closest('[data-live-detail]');if(detail){const label=detail.textContent;detail.disabled=true;detail.setAttribute('aria-busy','true');detail.textContent='正在读取 GitHub 文档…';liveDetail(detail.dataset.liveDetail).finally(()=>{detail.disabled=false;detail.removeAttribute('aria-busy');detail.textContent=label});return}let cb=e.target.closest('[data-compare]');if(cb){let ids=compareItems().map(x=>x.id),id=cb.dataset.compare;if(ids.includes(id))setCompare(ids.filter(x=>x!==id));else if(ids.length>=3)notice('对比清单最多保留3个项目。移除一个项目后即可继续添加。','warning');else setCompare([...ids,id]);return}let rb=e.target.closest('[data-related]');if(rb){let panel=rb.parentElement.querySelector('.related-results');if(!panel.hidden){panel.hidden=true;rb.setAttribute('aria-expanded','false');return}let x=state.pool.find(v=>v.id===rb.dataset.related),rows=RadarDiscovery.related(state.feedItems,x);panel.innerHTML=rows.length?'<div class="doc-gloss">按共同关键词与主题查找相近项目。</div>'+rows.map(r=>`<div class="related-item"><a href="${E(safe(r.item.html_url))}" target="_blank" rel="noopener noreferrer">${E(r.item.name)} ↗</a><span>★ ${E(displayStars(r.item))}</span><p>${E(r.item.description)}</p><small>共同词项：${E(r.evidence.join(' / '))}</small></div>`).join(''):'<div class="doc-gloss">当前官方候选中暂无足够相似的项目。</div>';panel.hidden=false;rb.setAttribute('aria-expanded','true');return}let hide=e.target.closest('[data-hide-repo]');if(hide&&!state.query&&state.category!=='saved'){let repo=hide.dataset.hideRepo;state.hiddenRepos=[...new Set([...state.hiddenRepos,repo])];store('dr047_hidden_repos',state.hiddenRepos);state.pool=state.pool.filter(v=>v.repo.toLowerCase()!==repo);state.page=Math.min(state.page,Math.max(0,Math.ceil(state.pool.length/8)-1));render();return}let b=e.target.closest('[data-save]');if(b){let id=b.dataset.save;let x=state.pool.find(v=>v.id===id);if(state.saved.some(v=>v.id===id))state.saved=state.saved.filter(v=>v.id!==id);else if(x)state.saved.push(x);persistSaved();render(state.category==='saved')}let t=e.target.closest('[data-translate]');if(t)translate(state.pool.find(v=>v.id===t.dataset.translate))};
(async()=>{
 const version=document.querySelector('meta[name="app-version"]')?.content||'';
 $('versionMark').textContent='V'+version+' · 在线版';
 $('footerVersion').textContent='DISCOVERY RADAR · V'+version;
 document.title='Discovery Radar V'+version;
 state.feedBusy=true;
 $('refreshButton').disabled=true;
 notice('正在读取最新项目数据…');
 await readTakedowns();
 try{await readSnapshot();}
 catch(error){state.snapshotReadState='error';state.snapshotReadError=error?.message||'读取失败';}
 state.feedBusy=false;
 render(true);
 renderFreshness(true);
 setInterval(()=>{if(!state.query&&state.category!=='saved')renderDataTimestamp();},30e3);
})();

})();
