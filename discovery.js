/* Diversity-first discovery. No model, network or personal profiling. */
(function(root){'use strict';
const TYPES=['skills','software','dev','data'];
function hash(s){let n=2166136261;for(let c of String(s)){n^=c.charCodeAt(0);n=Math.imul(n,16777619)}return n>>>0}
function valid(x){return x&&x.id&&x.repo&&Array.isArray(x.features)&&x.features.some(f=>typeof f==='string'&&f.trim().length>0)&&x.source&&(/^https:\/\/github\.com\//i).test(x.source)}
// Evidence-based recommendation heuristic, not a claim that a project is verified or easy to use.
function quality(x){
 const text=String(x.description||x.raw_intro||'').trim();
 const terms=(text.toLowerCase().match(/[a-z][a-z0-9-]+|[\u3400-\u9fff]{2,}/g)||[]);
 const distinct=new Set(terms.filter(t=>!['project','repository','awesome','the','and','for','with','this','that','open','source'].includes(t))).size;
 const functional=/\b(?:edit(?:or|ing)?|convert|creat(?:e|or|ing)|visualiz\w*|manag\w*|simulat\w*|automat\w*|record\w*|organiz\w*|analy\w*|draw|learn|play|track\w*|search|translat\w*|sync\w*|design|render\w*|reader|viewer|generator|app|tool)\b|编辑|转换|生成|绘制|模拟|管理|自动|搜索|学习|识别|设计|游戏|工具/i.test(text);
 let score=(distinct>=5?2:distinct>=2?1:0)+Number(functional)+Math.min(2,(x.features||[]).length)+Number(!!x.showcase?.demo_url)+Number(!!x.funny);
 if(/^(?:my (?:first )?(?:project|repo)|test(?:ing)?(?: repository)?|hello world|wip|work in progress|todo|练习项目|测试仓库)[.! ]*$/i.test(text))score-=4;
 // Bounded evidence bonus: a small useful project can outrank a much bigger one.
 if(Number.isInteger(x.stargazers_count)&&x.stargazers_count>=30)score+=.5;
 if(x.archived)score-=3;
 if(x.disabled)score-=4;
 return score;
}
function order(items,{day=localDay(),seed=day,seen=[],hidden=[],allowMetadata=false}={}){
 const hiddenIds=new Set(hidden.map(x=>String(x).toLowerCase())),seenIds=new Set(seen.map(x=>String(x).toLowerCase())),repos=new Set(),unique=[];
 const wasSeen=x=>seenIds.has(x.id.toLowerCase())||seenIds.has(x.repo.toLowerCase());
 const scored=new Map();for(let x of items)if(x?.id)scored.set(x.id,quality(x));
 const q=x=>scored.get(x.id)||0;
 // Keep broad quality tiers, but rotate projects within a two-point band for each new
 // recommendation visit. Search ranking never calls this function.
 const tier=x=>Math.floor(q(x)/2),seedKey=String(seed??day);
 const rank=(a,b)=>tier(b)-tier(a)||hash(seedKey+'|'+a.id)-hash(seedKey+'|'+b.id)||q(b)-q(a)||a.id.localeCompare(b.id);
 const ranked=items.filter(x=>(valid(x)||(allowMetadata&&x?.origin==='live_metadata'&&x.repo&&String(x.description||'').trim()&&/^https:\/\/github\.com\//i.test(x.source)))&&!hiddenIds.has(x.repo.toLowerCase())).sort((a,b)=>Number(wasSeen(a))-Number(wasSeen(b))||rank(a,b));
 for(let x of ranked){let r=x.repo.toLowerCase();if(repos.has(r))continue;repos.add(r);unique.push(x)}
 const result=[];
 for(let old of [false,true]){
   const groups=new Map(TYPES.map(t=>[t,[]]));
   for(let x of unique.filter(x=>wasSeen(x)===old)){let key=groups.has(x.category)?x.category:'dev';groups.get(key).push(x)}
   for(let g of groups.values())g.sort(rank);
   const recent=[];
   const topicSet=x=>new Set((x.topics||[]).map(t=>String(t).toLowerCase()));
   while([...groups.values()].some(g=>g.length)){
     for(let t of TYPES){const g=groups.get(t);if(!g.length)continue;
       const counts=new Map();for(const ts of recent)for(const topic of ts)counts.set(topic,(counts.get(topic)||0)+1);
       const overlap=x=>[...topicSet(x)].reduce((sum,k)=>sum+(counts.get(k)||0),0);
       const window=g.slice(0,12).filter(x=>q(x)>=q(g[0])-2);
       const chosen=window.reduce((best,x)=>overlap(x)<overlap(best)?x:best,window[0]);
       g.splice(g.indexOf(chosen),1);result.push(chosen);recent.push(topicSet(chosen));if(recent.length>4)recent.shift();
     }
   }
 }
 return result;
}
// Soft diversity within each displayed batch. Never manufacture missing evidence,
// fetch data, or replace an eligible candidate with an ineligible one.
function balanceBatches(items,{size=8,priority=[]}={}){
 const pending=items.slice(),result=[],preferred=new Set(priority.map(x=>String(x).toLowerCase()));
 const owner=x=>String(x.repo||'').toLowerCase().split('/')[0];
 const niche=x=>/^d(?:_|$)/i.test(String(x.discovery_lane||''));
 const visual=x=>x.media_status==='verified'&&!!x.showcase?.media_url;
 const web=x=>x.usage_primary==='web'&&Array.isArray(x.usage_labels)&&x.usage_labels.includes('web_demo')&&!!x.usage_public_demo_url;
 const topics=x=>new Set((x.topics||[]).map(t=>String(t).toLowerCase()).filter(Boolean));
 const scores=new Map(items.map(x=>[x,quality(x)]));
 while(pending.length){
  const batch=[];
  while(batch.length<size&&pending.length){
   const first=pending[0],base=scores.get(first),preferredFirst=preferred.has(String(first.repo).toLowerCase());
   const recentTopics=new Set(batch.flatMap(x=>[...topics(x)]));
   const rank=x=>{
    const count=batch.filter(y=>y.category===x.category).length;
    const repeatedOwner=batch.some(y=>owner(y)===owner(x));
    const overlap=[...topics(x)].filter(t=>recentTopics.has(t)).length;
    return -count*0.8-Number(repeatedOwner)*2-Math.min(3,overlap)*0.3
      +Number(niche(x)&&!batch.some(niche))*0.7
      +Number(visual(x)&&!batch.some(visual))*0.4
      +Number(web(x)&&!batch.some(web))*0.4;
   };
   let index=0,best=rank(first);
   for(let i=1;i<Math.min(24,pending.length);i++){
    const x=pending[i];if(preferredFirst!==preferred.has(String(x.repo).toLowerCase())||scores.get(x)<base-2)continue;
    const value=rank(x)-i*0.025;
    if(value>best){index=i;best=value;}
   }
   batch.push(pending.splice(index,1)[0]);
  }
  result.push(...batch);
 }
 return result;
}
// Keep newly obtained but previously viewed candidates behind the current unseen pool.
// Explicit low-information repositories stay searchable, but do not fill the discovery feed.
function feedEligible(x){
 if(!x?.id||!x.repo||!/^https:\/\/github\.com\//i.test(x.source||''))return false;
 if(x.archived||x.disabled)return false;
 const repoName=String(x.repo||'').split('/')[1]||'';
 const text=String(x.description||x.raw_intro||'').trim();
 const minLen=/[\u3400-\u9fff]/.test(text)?5:8;if(text.length<minLen)return false;
 // 过滤低质/空壳 skill（无足够星数且无实质工具能力的纯提示词壳）
 if(x.is_skill&&(Number(x.stargazers_count)||0)<200)return false;
 if(/^(?:awesome-|dotfiles|leetcode|interview-|homework|my-first-|test-repo)/i.test(repoName))return false;
 if(/^(?:my (?:first )?(?:project|repo|repository)|test(?:ing)?(?: repository| repo| project)?|hello world|wip|work in progress|todo|curated list of|a collection of|claude[- ]?code[- ]?skills?|cursor[- ]?rules?|练习项目|测试仓库|测试项目)[.! ]*$/i.test(text))return false;
 if(Number.isInteger(x.stargazers_count)&&x.stargazers_count<20&&!(x.features&&x.features.length))return false;
 return true;
}
// Keep visible cards fixed; mix live unseen items with remaining unseen items, then revisits.
// This prevents a single new search topic from dominating dozens of consecutive cards.
function mergeFeed(pool,incoming,{seen=[],boundary=0,first=false}={}){
 const ids=new Set(pool.map(x=>x.repo.toLowerCase())),old=new Set(seen.map(x=>String(x).toLowerCase()));
 const wasSeen=x=>old.has(x.repo.toLowerCase())||old.has(x.id.toLowerCase());
 const fresh=[],revisited=[];
 for(const x of incoming){const k=x.repo.toLowerCase();if(ids.has(k))continue;ids.add(k);(wasSeen(x)?revisited:fresh).push(x)}
 const at=first?0:Math.min(pool.length,boundary),tail=pool.slice(at),unseen=tail.filter(x=>!wasSeen(x)),seenTail=tail.filter(wasSeen),mixed=[];
 let i=0,j=0;
 while(i<fresh.length||j<unseen.length){for(let n=0;n<2&&i<fresh.length;n++)mixed.push(fresh[i++]);if(j<unseen.length)mixed.push(unseen[j++]);}
 return [...pool.slice(0,at),...mixed,...seenTail,...revisited];
}
// Reuse only recent feed-specific search snapshots; never substitute them for live searching.
function cachedFeed(db,clock=Date.now()/1000){
 const map=new Map();
 for(const x of Array.isArray(db.discovery_pool)?db.discovery_pool:[])if(feedEligible(x))map.set(x.repo.toLowerCase(),x);
 const entries=Object.entries(db.live_search_cache||{}).filter(([key,v])=>/^100\|topic:[^|]+ fork:false archived:false\|[1-3]$/.test(key)&&Number.isFinite(v?.at)&&clock-v.at>=0&&clock-v.at<=86400&&Array.isArray(v.result?.items));
 entries.sort((a,b)=>a[1].at-b[1].at);
 for(const [,v] of entries)for(const x of v.result.items)if(feedEligible(x))map.set(x.repo.toLowerCase(),{...map.get(x.repo.toLowerCase()),...x,feed_cached:true});
 return [...map.values()].slice(-2000);
}
function reason(x,seen=[]){const types={skills:'AI 技能与工具',software:'实用软件',dev:'开发资源',data:'模型与数据'};const visited=seen.includes(x.id)||seen.includes(x.repo.toLowerCase());return [visited?'曾展示过':'本机未展示过',types[x.category]||'开源项目',x.funny?'创意 / 趣味':null].filter(Boolean).join(' · ')}
// Daily editorial-like ranking: deterministic for unchanged catalog and local calendar day.
// No generated claims, network, or star thresholds masquerading as quality.
function localDay(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function daily(items,{day=localDay(),hidden=[],recentRepos=[]}={}){
 const unique=new Map(),blocked=new Set(hidden.map(x=>String(x).toLowerCase())),recent=new Set(recentRepos.map(x=>String(x).toLowerCase()));
 const labels={software:'实用软件',skills:'AI 能力',funny:'趣味创意',recent:'新近发布',cross:'跨领域技术'};
 const base=items.filter(x=>valid(x)&&!blocked.has(x.repo.toLowerCase()));
 function quality(x){return (x.zh?2:0)+Math.min(4,x.features.length)+(x.showcase?.demo_url?1:0)+(x.showcase?.media_url?1:0)-(x.archived?3:0)-(x.disabled?4:0);}
 base.sort((a,b)=>Number(!!a.is_skill)-Number(!!b.is_skill)||quality(b)-quality(a)||a.id.localeCompare(b.id));
 for(const x of base){let k=x.repo.toLowerCase();if(!unique.has(k))unique.set(k,x)}
 const pool=[...unique.values()],result=[],why={},used=new Set();
 const today=Date.parse(day+'T23:59:59Z');
 const eligible=(x,k)=>k==='funny'?!!x.funny:k==='recent'?!!x.created_at&&Number.isFinite(Date.parse(x.created_at))&&today-Date.parse(x.created_at)>=0&&today-Date.parse(x.created_at)<90*864e5:k==='cross'?['dev','data'].includes(x.category)&&!x.funny:x.category===k&&!x.funny;
 const slots=['funny','software','skills','software','cross','skills','recent','software'];
 const topics=x=>new Set((x.topics||[]).map(v=>String(v).toLowerCase()));
 function choose(k,slot){const remaining=pool.filter(x=>!used.has(x.repo.toLowerCase())); const unseen=remaining.filter(x=>!recent.has(x.repo.toLowerCase())); const candidates=(unseen.length?unseen:remaining).filter(x=>eligible(x,k));if(!candidates.length)return;
   let recentTopics=new Set(result.slice(-3).flatMap(x=>[...topics(x)]));
   // Rotate via a daily hash, and penalize repeated domains within a batch; quality is only a bounded signal.
   const value=x=>quality(x)*0.045+(hash(day+'|'+slot+'|'+x.id)/4294967296)*0.7-[...topics(x)].filter(t=>recentTopics.has(t)).length*0.18;
   const fresh=candidates.filter(x=>!recent.has(x.repo.toLowerCase()));const group=fresh.length?fresh:candidates;const x=group.reduce((best,x)=>value(x)>value(best)||(value(x)===value(best)&&x.id.localeCompare(best.id)<0)?x:best,group[0]);used.add(x.repo.toLowerCase());result.push(x);why[x.id]=labels[k];
 }
 let slot=0;
 while(used.size<pool.length){let n=result.length;for(let k of slots)choose(k,slot++);
  // Missing categories are honestly filled from other categories, not labeled as new.
  while(result.length<Math.min(n+8,pool.length)){let old=result.length;for(let k of ['software','skills','cross','funny','recent']){choose(k,slot++);if(result.length>=Math.min(n+8,pool.length))break}if(result.length===old)break}
  if(result.length===n){const remaining=pool.filter(x=>!used.has(x.repo.toLowerCase()));const x=remaining.find(x=>!recent.has(x.repo.toLowerCase()))||remaining[0];used.add(x.repo.toLowerCase());result.push(x);why[x.id]='其他技术发现'}
 }
 return {items:result,why};
}
// Retain only real first batches that the visitor has actually opened.
function dailyHistory(items,history={},day=localDay()){
 const current=history[day],prior=Object.keys(history).filter(k=>k<day).sort().slice(-3);
 const recentRepos=prior.flatMap(k=>Array.isArray(history[k]?.repos)?history[k].repos:[]);
 const ranked=daily(items,{day,recentRepos});
 if(!Array.isArray(current?.ids))return ranked;
 const map=new Map(ranked.items.map(x=>[x.id,x])),front=[],repos=new Set();
 for(let id of current.ids){let x=map.get(id);if(x&&!repos.has(x.repo.toLowerCase())){front.push(x);repos.add(x.repo.toLowerCase())}}
 return {items:[...front,...ranked.items.filter(x=>!repos.has(x.repo.toLowerCase()))],why:{...ranked.why,...(current.why||{})}};
}
function rememberDaily(history,day,items,why){
 if(history[day]||!items.length)return history;
 let first=items.slice(0,8),next={...history,[day]:{ids:first.map(x=>x.id),repos:first.map(x=>x.repo.toLowerCase()),why:Object.fromEntries(first.map(x=>[x.id,why[x.id]||'技术发现']))}};
 return Object.fromEntries(Object.keys(next).sort().slice(-30).map(k=>[k,next[k]]));
}
function recallDaily(items,history,day){let entry=history[day];if(!Array.isArray(entry?.ids))return {items:[],why:{}};let map=new Map(items.map(x=>[x.id,x]));return {items:entry.ids.map(id=>map.get(id)).filter(Boolean),why:entry.why||{}}}
// Sparse term vector retrieval; deliberately not neural semantic search.
function tokens(s){let a=String(s||'').normalize('NFKC').toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}|[\u3400-\u9fff]+/g)||[];const stop=new Set(['the','and','for','with','from','that','this','open','source','using','project','github','tool','tools','software','application','support','supports','can','you','your','based','支持','可以','用于','提供','功能','工具','项目','开源','软件','使用','实现','一个','通过','进行','能够','用户','系统','自动','多种','以及','包括','相关','数据']);let result=[];for(let t of a){if(/^[\u3400-\u9fff]+$/.test(t)){for(let i=0;i<t.length-1;i++){let u=t.slice(i,i+2);if(!stop.has(u))result.push(u)}}else if(!stop.has(t))result.push(t)}return result;}
function related(items,target,limit=4){
 if(!target)return [];const rows=items.filter(valid),df=new Map(),maps=new Map();
 function words(x){let m=new Map();const add=(v,w)=>{for(let t of tokens(v))m.set(t,(m.get(t)||0)+w)};add(x.description,2);for(let f of x.features||[])add(f,1);for(let t of x.topics||[])add(t,3);return m}
 for(let x of rows){let m=words(x);maps.set(x.id,m);for(let t of m.keys())df.set(t,(df.get(t)||0)+1)}
 const vector=m=>new Map([...m].map(([t,n])=>[t,(1+Math.log(n))*Math.log(1+rows.length/(1+(df.get(t)||0)))]));const v=vector(words(target)),norm=m=>Math.sqrt([...m.values()].reduce((s,n)=>s+n*n,0));let nv=norm(v);if(!nv)return [];
 const found=[];for(let x of rows){if(x.repo.toLowerCase()===target.repo.toLowerCase())continue;let w=vector(maps.get(x.id)),nw=norm(w);if(!nw)continue;let common=[...v.keys()].filter(t=>w.has(t)),dot=common.reduce((s,t)=>s+v.get(t)*w.get(t),0),score=dot/(nv*nw);let tags=(x.topics||[]).filter(t=>(target.topics||[]).some(y=>String(y).toLowerCase()===String(t).toLowerCase()));if(common.length<2&&!tags.length||score<0.09&&!tags.length)continue;let evidence=[...new Set([...tags,...common.sort((a,b)=>v.get(b)*w.get(b)-v.get(a)*w.get(a))])].slice(0,5);found.push({item:x,score:score+Math.min(tags.length,3)*0.05,evidence})}
 found.sort((a,b)=>b.score-a.score||a.item.id.localeCompare(b.item.id));let seen=new Set();return found.filter(r=>{let k=r.item.repo.toLowerCase();if(seen.has(k))return false;seen.add(k);return true}).slice(0,limit);
}
// Scene navigation: evidence-based multi-label matching on actual stored text.
// Terms are deliberately specific; generic "AI", "software", "data" do not count.
const scenes=[
 {id:'everyday',title:'日常与办公',desc:'文件、文档、笔记、电脑效率',terms:['局域网','传文件','文件传输','文件同步','跨设备同步','文件名','窗口布局','窗口管理','快捷键','剪贴板','截图','PDF','Markdown','笔记','知识管理','相册管理','备份','OCR','file transfer','file sync','window layout','batch rename','screenshot','photo management','backup','productivity','optical character recognition']},
 {id:'learning',title:'学习与科研',desc:'论文、图表、地理、科学与工程',terms:['科研绘图','论文','文献','引文','遥感','空间分析','地理','测绘','航拍','无人机','科学计算','统计分析','物理模拟','自然科学','天文','地形','参数化建模','GIS','geospatial','photogrammetry','astronomy','physics','scientific computing','CAD','citation','diagram','simulation']},
 {id:'creative',title:'创作与设计',desc:'视频、图像、三维、艺术表达',terms:['视频剪辑','录屏','直播','字幕','短视频','视频下载','图像生成','图像标注','艺术地图','三维建模','三维重建','流程图','白板','游戏开发','音频','video editing','recording','streaming','image generation','image annotation','3d modeling','photogrammetry','diagram','graphic design','game engine','audio downloader']},
 {id:'ai',title:'AI 与自动化',desc:'技能、智能体、模型与工作流',terms:['智能体','Agent','agent-skills','AI Skills','技能集合','独立技能','MCP','工作流','软件自动化','大语言模型','语言模型','模型训练','模型推理','目标检测','计算机视觉','LLM','model deployment','inference','workflow','orchestration','computer vision','automation']},
 {id:'fun',title:'娱乐与好奇心',desc:'互动创意、小游戏、科学体验',terms:['艺术地图','沙盒','游戏','虚拟天文馆','星空','天文','创意工具','互动体验','sandbox','game','astronomy','planetarium','creative coding','falling sand']},
 {id:'build',title:'编程与工程',desc:'开发网站、应用、程序与技术原型',terms:['编程','代码审查','测试驱动','程序库','JavaScript','TypeScript','Python','框架','API','服务器','软件开发','插件开发','机械','CAD','Kubernetes','SDK','library','framework','webgl','developer tools','programming','server','parametric']}
];
function matchTerm(text,term){const t=String(term).toLowerCase();if(/[\u3400-\u9fff]/.test(t))return text.includes(t);const esc=t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(?:^|[^a-z0-9])'+esc+'(?:$|[^a-z0-9])','i').test(text)}
function sceneMatch(x,id,allowMetadata=false){const scene=scenes.find(s=>s.id===id);if(!scene||(!valid(x)&&!(allowMetadata&&feedEligible(x))))return null;
 const provisional=!valid(x);
 const topics=(x.topics||[]).map(t=>String(t).toLowerCase()).join(' | '),description=String(x.description||'').toLowerCase(),features=(x.features||[]).map(String).join(' | ').toLowerCase();
 let evidence=[],score=0;for(let term of scene.terms){let w=matchTerm(topics,term)?3:matchTerm(description,term)?2:matchTerm(features,term)?1:0;if(w){evidence.push({term,w});score+=w}}
 if(id==='fun'&&x.funny){score+=3;evidence.push({term:'已有趣味项目标记',w:3})}
 if(!score)return null;evidence.sort((a,b)=>b.w-a.w);return {item:x,score,provisional,evidence:evidence.slice(0,4).map(e=>e.term)};
}
function sceneRank(items,id,metric=()=>0,allowMetadata=false){return items.map(x=>sceneMatch(x,id,allowMetadata)).filter(Boolean).sort((a,b)=>Number(a.provisional)-Number(b.provisional)||b.score-a.score||Number(!!b.item.zh)-Number(!!a.item.zh)||metric(b.item)-metric(a.item)||a.item.id.localeCompare(b.item.id));}
// Show only explicit evidence. No invented installation steps, pricing, or compatibility.
function accessHints(x){if(root.RadarUsageModes)return root.RadarUsageModes.hints(x);const text=[x.description,...(x.features||[])].filter(Boolean).join(' | ').toLowerCase();const out=[];
 if(x.showcase?.demo_url)out.push('文档列有演示入口');
 for(let [label,terms] of [['Windows',['windows']],['浏览器',['浏览器','网页上','browser-based','in the browser']],['命令行',['命令行','command line','command-line']],['Python',['python']],['自行部署',['自行部署','自托管','self-hosted','self hosting']],['Android',['android']],['iOS',['ios']],['Linux',['linux']],['macOS',['macos']]]){if(terms.some(t=>matchTerm(text,t)))out.push(label+'（资料提及）')}
 return out.slice(0,5);
}
const api={order,balanceBatches,quality,mergeFeed,feedEligible,cachedFeed,valid,reason,daily,localDay,dailyHistory,rememberDaily,recallDaily,related,scenes,sceneMatch,sceneRank,accessHints};if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarDiscovery=api;
})(typeof window!=='undefined'?window:globalThis);
