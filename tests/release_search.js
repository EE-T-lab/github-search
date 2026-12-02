'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const Api=require('../public-api.js');
const Coordinator=require('../search-coordinator.js');
const sample=(name,id=1)=>({id,full_name:'testing/'+name,html_url:'https://github.com/testing/'+name,
 description:'Useful recording and editing features',stargazers_count:80,forks_count:7,updated_at:'2026-11-27T12:00:00Z'});

test('official search endpoint, anonymous, true page 2, cache reuse, forced bypass and cooldown',async()=>{
 const network=[], state=new Map();
 const api=Api.create({plans:{},wait:async()=>{},read:k=>state.get(k),write:(k,v)=>state.set(k,v),
  fetcher:async(raw,options)=>{
   const url=new URL(raw);network.push(url);
   assert.equal(url.origin,'https://api.github.com');assert.equal(url.pathname,'/search/repositories');
   assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.headers.Authorization,undefined);
   if(url.searchParams.get('q')==='limited')return new Response('{}',{status:429,headers:{'retry-after':'120'}});
   const page=url.searchParams.get('page');
   return new Response(JSON.stringify({total_count:200,items:page==='1'?[sample('a'),sample('A')]:[sample('b',2)]}),{
    headers:page==='1'?{Link:'<https://api.github.com/search/repositories?page=2>; rel="next"'}:{}});
  }});
 async function search(query,page=1,force=false){
  return (await api.request('/api/search',{body:JSON.stringify({query,page,force})})).json();
 }
 const first=await search('音频剪辑');
 assert.equal(first.items.length,1);assert.equal(first.items[0].api_url,'https://api.github.com/repos/testing/a');
 assert.equal(first.items[0].updated_at,'2026-11-27T12:00:00Z');assert.equal(first.more,true);
 assert.equal((await search('音频剪辑')).cached,true);assert.equal(network.length,1);
 await search('音频剪辑',1,true);assert.equal(network.length,2);
 assert.equal((await search('音频剪辑',2,true)).items[0].name,'b');
 assert.equal(network.at(-1).searchParams.get('page'),'2');
 assert.equal((await search('limited',1,true)).limited,true);
 assert.equal((await search('next',1,true)).limited,true);
 assert.equal(network.length,4);
});

test('actively submits both Chinese and English terms; advances and deduplicates each result track',async()=>{
 const calls=[];
 const state={query:'屏幕录制',mode:'smart',liveSeq:0,live:[],pool:[]};
 const mock=Coordinator.createCoordinator({
  getState:()=>state,canSearch:()=>true,patchState:p=>Object.assign(state,p),searchKey:()=>state.query,
  expand:()=>['screen recording'],nameIntent:()=>false,shouldExpand:async()=>true,onBusy:()=>{},onNotice:()=>{},
  onRender:()=>{state.pool=state.live;},
  fetchJson:async(url,body)=>{
   calls.push(body);
   return {r:{ok:true},j:{items:[{id:'testing/common'},{id:'testing/'+body.query+body.page}],
    page:body.page,more:body.page<2,total:10,status:'success'}};
  }
 });
 await mock.search();
 assert.deepEqual(calls.map(c=>[c.query,c.page,c.force]),[['screen recording',1,true],['屏幕录制',1,false]]);
 assert.equal(state.live.length,3);assert.equal(state.liveSource,'live');
 await mock.search(true);await mock.search(true);
 assert.deepEqual(calls.slice(2).map(c=>[c.query,c.page]),[['screen recording',2],['屏幕录制',2]]);
 assert.equal(state.live.length,5);assert.equal(state.liveMore,false);
 await mock.search();
 assert.equal(calls.length,6);
});

test('an exact bilingual need ranks the relevant official candidates first',()=>{
 require('../search-index.js');
 const candidates=[
  {id:'sample/screens',repo:'sample/screens',full_name:'sample/screens',name:'screens',description:'Record the computer screen and export video.',topics:['screen-recording']},
  {id:'sample/weather',repo:'sample/weather',full_name:'sample/weather',name:'weather',description:'Weather forecasts in a terminal.',topics:['weather']},
  {id:'sample/local-recorder',repo:'sample/local-recorder',full_name:'sample/local-recorder',name:'local-recorder',description:'本地屏幕录制和视频导出工具',topics:['video']}
 ];
 const liveIds=new Set(candidates.map(x=>x.id));
 const ranked=globalThis.RadarSearch.rankLive(candidates,liveIds,'屏幕录制','smart',['screen recording'],()=>null,{sort:'relevance'});
 assert.notEqual(ranked[0].item.name,'weather');
 assert(ranked.slice(0,2).some(x=>x.item.name==='local-recorder'));
});

test('search uses the official remaining window without inheriting the core limit',async()=>{
 const state=new Map(), started=Date.parse('2026-11-30T12:00:00Z');
 let now=started,calls=0;
 const api=Api.create({plans:{},wait:async()=>{},clock:()=>now,read:k=>state.get(k),write:(k,v)=>state.set(k,v),
  fetcher:async()=> new Response(JSON.stringify({total_count:1,items:[sample('valid')]}),{headers:{
   'x-ratelimit-resource':'search','x-ratelimit-limit':'10','x-ratelimit-remaining':String(Math.max(0,8-calls++)),
   'x-ratelimit-reset':String((now+15000)/1000)}})});
 const query=async()=> (await api.request('/api/search',{body:JSON.stringify({query:'limit',page:1,force:true})})).json();
 for(let i=0;i<9;i++)assert.equal((await query()).items.length,1);
 assert.equal((await query()).limited,true);
 assert.equal(calls,9);
 now+=61000;
 assert.equal((await query()).items.length,1);
 assert.equal(calls,10);
});

test('new takedown suppresses cached hits and details during API hold',async()=>{
 const state=new Map(),blocked=new Set();
 let calls=0;
 const api=Api.create({plans:{},wait:async()=>{},read:k=>state.get(k),write:(k,v)=>state.set(k,v),
  allowed:repo=>!blocked.has(repo.toLowerCase()),fetcher:async()=>{
   calls++;return new Response(JSON.stringify({total_count:2,items:[sample('hide'),sample('keep',2)]}));
  }});
 const query=async()=> (await api.request('/api/search',{body:JSON.stringify({query:'projects',page:1})})).json();
 assert.equal((await query()).items.length,2);
 blocked.add('testing/hide');
 state.set('hold:search',Date.now()+30000);
 assert.deepEqual((await query()).items.map(x=>x.repo),['testing/keep']);
 const detail=await api.request('/api/details',{body:JSON.stringify({repo:'testing/hide'})});
 assert.equal((await detail.json()).item,undefined);
 assert.equal(calls,1);
});

test('directional PDF search prioritizes PDF-to-Word evidence',()=>{
 require('../search-index.js');
 const rows=[
  {id:'sample/word-to-pdf',repo:'sample/word-to-pdf',full_name:'sample/word-to-pdf',name:'word-to-pdf',description:'Convert Word to PDF'},
  {id:'sample/pdf2docx',repo:'sample/pdf2docx',full_name:'sample/pdf2docx',name:'pdf2docx',description:'Convert PDF to DOCX'}
 ];
 const ranked=globalThis.RadarSearch.rankLive(rows,new Set(rows.map(x=>x.id)),'PDF转Word','smart',['pdf to docx'],()=>null,{sort:'relevance'});
 assert.equal(ranked[0].item.name,'pdf2docx');
});

test('coordinator skips the fallback query when relevance is sufficient',async()=>{
 const calls=[];
 const state={query:'WebGPU着色器调试',mode:'smart',liveSeq:0,live:[],pool:[]};
 const mock=Coordinator.createCoordinator({
  getState:()=>state,canSearch:()=>true,patchState:p=>Object.assign(state,p),searchKey:()=>state.query,
  expand:()=>['WebGPU shader debugger','WGSL shader debugging'],nameIntent:()=>false,
  shouldExpand:async()=>false,onBusy:()=>{},onNotice:()=>{},onRender:()=>{},
  fetchJson:async(url,body)=>{calls.push(body);return {r:{ok:true},j:{items:[{id:'sample/one'}],page:1,more:false,total:1}};}
 });
 await mock.search();
 assert.equal(calls.length,1);
 assert.equal(calls[0].query,'WebGPU shader debugger');
});

test('coordinator never attempts fallback after rate limit',async()=>{
 const calls=[];
 const state={query:'Rust异步运行时可视化',mode:'smart',liveSeq:0,live:[],pool:[]};
 const mock=Coordinator.createCoordinator({
  getState:()=>state,canSearch:()=>true,patchState:p=>Object.assign(state,p),searchKey:()=>state.query,
  expand:()=>['Rust async runtime','Tokio runtime visualization'],nameIntent:()=>false,
  shouldExpand:async()=>true,onBusy:()=>{},onNotice:()=>{},onRender:()=>{},
  fetchJson:async(url,body)=>{calls.push(body);return {r:{ok:true},j:{limited:true,status:'cooldown',items:[]}};}
 });
 await mock.search();
 assert.equal(calls.length,1);
});

test('technical anchors and product alternatives produce focused discovery plans',()=>{
 require('../search-index.js');
 const cases=[
  ['WebGPU着色器调试','webgpu-shader-debugging','WebGPU shader'],
  ['Rust异步运行时可视化','rust-async-runtime-visualization','Rust async runtime'],
  ['高斯泼溅三维重建','gaussian-splatting-reconstruction','3D Gaussian Splatting'],
  ['ChatGPT平替','chatgpt-alternative','ChatGPT alternative'],
  ['微信平替','wechat-alternative','WeChat alternative']
 ];
 for(const [query,id,primary] of cases){
  const plan=globalThis.RadarSearch.discoveryPlan(query);
  assert.equal(plan?.id,id,query);
  assert.equal(plan?.primaryQuery,primary,query);
  assert(globalThis.RadarSearch.queryPlan(query).online.includes(primary.toLowerCase()),query);
 }
});

test('existing Notion, MCP, GIS and exact-name paths remain recognized',()=>{
 require('../search-index.js');
 const notion=globalThis.RadarSearch.discoveryPlan('Notion平替');
 assert.equal(notion?.id,'notion-alternative');
 assert(globalThis.RadarSearch.queryPlan('MCP').online.includes('mcp'));
 assert(globalThis.RadarSearch.queryPlan('GIS').online.includes('gis'));
 assert.equal(globalThis.RadarSearch.nameIntent('ripgrep','name'),true);
 assert.equal(globalThis.RadarSearch.nameIntent('BurntSushi/ripgrep','smart'),true);
});

test('search budget preflight exposes remaining budget, cache and cooldown without spending requests',async()=>{
 const state=new Map();let calls=0;
 const api=Api.create({plans:{},wait:async()=>{},read:k=>state.get(k),write:(k,v)=>state.set(k,v),
  fetcher:async()=>{calls++;return new Response(JSON.stringify({total_count:1,items:[sample('budget')]}));}});
 const before=api.searchBudgetStatus('budget-query',1,false,false);
 assert.equal(before.limit,6);assert.equal(before.used,0);assert.equal(before.remaining,6);
 assert.equal(before.canRequest,true);
 await api.request('/api/search',{body:JSON.stringify({query:'budget-query',page:1,force:true})});
 const cached=api.searchBudgetStatus('budget-query',1,false,false);
 assert.equal(cached.cached,true);assert.equal(cached.canRequest,true);
 assert.equal(cached.used,1);assert.equal(cached.remaining,5);
 state.set('hold:search',Date.now()+30000);
 const cooling=api.searchBudgetStatus('other-query',1,false,false);
 assert.equal(cooling.cooldown,true);assert.equal(cooling.canRequest,false);
 assert.equal(calls,1);
});
