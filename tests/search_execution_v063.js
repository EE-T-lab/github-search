'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const C=require('../search-coordinator.js');
const Api=require('../public-api.js');
require('../search-index.js');
const S=globalThis.RadarSearch;
const terms=['first route','second route','third route'];
const item=(id,slug,rank=1,fields={})=>({id:'test/'+slug,repo:'test/'+slug,
 full_name:'test/'+slug,name:slug,github_id:id,githubRank:rank,...fields});
const page=(items,more=true,extra={})=>({r:{ok:true},j:{items,more,total:302,...extra}});
function setup(fetchJson,extra={}){
 const state={query:'中文任务',mode:'smart',liveSeq:0,live:[],liveTracks:[],pool:[]};
 const coordinator=C.createCoordinator({getState:()=>state,patchState:x=>Object.assign(state,x),
  canSearch:()=>true,searchKey:()=>state.mode+'|'+state.query,expand:()=>terms,nameIntent:S.nameIntent,
  isStrictQuery:()=>true,fetchJson,onNotice(){},onRender:()=>{state.pool=state.live;},onBusy(){},...extra});
 return {state,coordinator};
}

test('lane timeout preserves the cursor and other lanes still run and paginate',async()=>{
 const calls=[];
 const {state,coordinator}=setup(async(_,req)=>{
  calls.push([req.query,req.page]);
  const index=terms.indexOf(req.query);
  if(index===0&&calls.length<5)throw new Error('timeout fixture');
  return page([item(index+1,'repo-'+index)]);
 });
 await coordinator.search();
 assert.equal(state.live.length,2);
 assert.equal(state.liveTracks.find(t=>t.term===terms[0]).page,0);
 for(let i=0;i<4;i++)await coordinator.search(true);
 assert.deepEqual(calls.slice(3),[[terms[0],1],[terms[1],2],[terms[2],2],[terms[0],1]]);
 assert.equal(state.liveTracks.find(t=>t.term===terms[0]).page,1);
});

test('partial refresh preserves old route data, stops after 429, and all failures retain the prior view',async()=>{
 let round=0,requests=[];
 const {state,coordinator}=setup(async(_,req)=>{
  const index=terms.indexOf(req.query);requests.push(req.query);
  if(round===1&&index===1)return {r:{ok:false,status:429},j:{limited:true,status:'fixture'}};
  if(round===2)throw new Error('all routes unavailable');
  return page([item(index+1+round*10,'repo-'+index+'-'+round)]);
 });
 await coordinator.search();
 round=1;requests=[];
 await coordinator.search(false,null,true);
 assert.deepEqual(requests,terms.slice(0,2));
 assert.deepEqual(state.live.map(x=>x.github_id).sort((a,b)=>a-b),[2,3,11]);
 assert.equal(state.liveTracks.length,3);
 round=2;
 await coordinator.search(false,null,true);
 assert.equal(state.liveSource,'retained');
 assert.deepEqual(state.live.map(x=>x.github_id).sort((a,b)=>a-b),[2,3,11]);
});

test('partial page is retried; valid empty page ends the lane without clearing existing items',async()=>{
 const calls=[];
 const {state,coordinator}=setup(async(_,req)=>{
  calls.push(req.page);
  return calls.length===1?page([item(1,'one')],false,{incomplete:true}):page([],false);
 });
 await coordinator.search(false,'single route');
 assert.equal(state.liveTracks[0].page,0);
 assert.equal(state.liveMore,true);
 await coordinator.search(true);
 assert.deepEqual(calls,[1,1]);
 assert.equal(state.liveTracks[0].page,1);
 assert.equal(state.liveMore,false);
 assert.equal(state.live.length,1);
});

test('renamed repository retains one numeric identity and the original rank of each route',async()=>{
 let call=0;
 const {state,coordinator}=setup(async()=>{
  call++;
  return page([item(51,call===1?'OLD':'renamed',call+1),item(99,'shared',call+12)],false);
 });
 await coordinator.search();
 assert.equal(state.live.length,2);
 const picked=state.live.find(x=>x.github_id===51);
 assert.equal(picked.githubRank,2);
 assert.deepEqual(picked.githubHits.map(hit=>[hit.term,hit.page,hit.rank]),terms.map((term,index)=>[term,1,index+2]));
});

test('same in-flight query is coalesced and six reservations are shared across two clients',async()=>{
 const saved=new Map(),locks=new Map(),requests=[];
 const options={plans:{},read:k=>saved.get(k),write:(k,v)=>saved.set(k,v),wait:async()=>{},
  withBudgetLock:(key,fn)=>{
   const next=(locks.get(key)||Promise.resolve()).then(fn);
   locks.set(key,next.catch(()=>{}));return next;
  },
  fetcher:async url=>{
   requests.push(new URL(url));
   return new Response(JSON.stringify({items:[],total_count:0,incomplete_results:false}),{headers:{
    'x-ratelimit-limit':'10','x-ratelimit-resource':'search','x-ratelimit-remaining':'9'}});
  }};
 const first=Api.create(options),other=Api.create(options);
 const search=async(api,query,force=false)=>(await api.request('/api/search',{body:JSON.stringify({query,page:1,force})})).json();
 await Promise.all([search(first,'C# async_tool'),search(first,'C# async_tool',true)]);
 assert.equal(requests.length,1);
 assert.equal(requests[0].searchParams.get('q'),'C# async_tool');
 assert.equal((await search(first,'c# async_tool')).cached,true);
 for(let i=0;i<3;i++)await Promise.all([search(first,'term '+i),search(other,'other '+i)]);
 assert.equal(requests.length,6);
 assert.equal((await search(other,'limit check',true)).limited,true);
});

test('explicit owner/repo makes one official Core lookup, with a cached result and no page two',async()=>{
 const requests=[];
 const api=Api.create({plans:{},wait:async()=>{},fetcher:async url=>{
  requests.push(new URL(url).pathname);
  if(url.endsWith('/missing'))return new Response('{}',{status:404});
  return new Response(JSON.stringify({id:55,full_name:'org/my_repo',stargazers_count:10,forks_count:1}));
 }});
 const search=async(query,page=1,force=false)=>(await api.request('/api/search',{body:JSON.stringify({query,page,force})})).json();
 assert.equal((await search('ORG/my_repo')).items[0].repo,'org/my_repo');
 assert.equal((await search('org/my_repo')).cached,true);
 assert.deepEqual((await search('org/my_repo',2)).items,[]);
 assert.deepEqual((await search('org/missing')).items,[]);
 assert.equal((await search('org/missing')).cached,true);
 assert.equal((await search('org/my_repo',1,true)).cached,false);
 assert.deepEqual(requests,['/repos/ORG/my_repo','/repos/org/missing','/repos/org/my_repo']);
});

test('README enrichment starts after search results and stops on its separate rate hold',async()=>{
 let resume;
 const delayed=new Promise(resolve=>{resume=resolve;});
 let calls=0;
 const {state,coordinator}=setup(async(url)=>{
  if(url==='/api/search')return page([item(1,'a'),item(2,'b')],false);
  calls++;await delayed;
  return {r:{ok:true},j:{limited:true}};
 },{enrichCandidates:rows=>rows});
 const search=coordinator.search();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(state.liveBusy,false);
 assert.equal(state.live.length,2);
 assert.equal(calls,1);
 resume();await search;
 assert.equal(calls,1);
});

test('README metadata cannot replace the original rank or the per-route provenance',async()=>{
 let rank=49;
 const {state,coordinator}=setup(async(url)=>{
  if(url==='/api/details')return {r:{ok:true},j:{item:item(1,'a',49,{features:['README evidence']})}};
  return page([item(1,'a',rank--)],false);
 },{enrichCandidates:rows=>rows});
 await coordinator.search();
 assert.equal(state.live[0].githubRank,47);
 assert.deepEqual(state.live[0].githubHits.map(t=>t.rank),[49,48,47]);
 assert.deepEqual(state.live[0].features,['README evidence']);
 assert.deepEqual(state.liveTracks.map(track=>track.items[0].githubRank),[49,48,47]);
});

test('departing from a query releases busy state and never applies the stale response',async()=>{
 let resume;
 const delayed=new Promise(resolve=>{resume=resolve;});
 const {state,coordinator}=setup(async()=>{await delayed;return page([item(1,'a')],false);});
 const search=coordinator.search();
 state.query='second input';
 resume();await search;
 assert.equal(state.liveBusy,false);
 assert.equal(state.live.length,0);
 await coordinator.search();
 assert.equal(state.live.length,1);
});

test('execution keeps name and programming-language punctuation',()=>{
 assert.equal(C.sanitizeTerm('org/my_repo'),'org/my_repo');
 assert.equal(C.sanitizeTerm('C# async_tool'),'C# async_tool');
});

test('换一批 uses only existing candidates even when discovery reaches the end',()=>{
 const source=fs.readFileSync(require.resolve('../app.js'),'utf8');
 const start=source.indexOf("$('shuffleButton').onclick=");
 const end=source.indexOf("$('prevBatch').onclick=",start);
 assert.ok(start>=0&&end>start);
 const button={};
 const state={query:'',category:'daily',page:0,pool:Array.from({length:10},(_,i)=>({repo:'org/'+i}))};
 const messages=[];
 const context={state,$:()=>button,seenRepoIds:()=>[],render(){},notice:msg=>messages.push(msg),
  refreshDiscovery:()=>assert.fail('shuffle started upstream discovery')};
 vm.runInNewContext(source.slice(start,end),context);
 button.onclick();
 assert.equal(state.page,1);
 button.onclick();
 assert.equal(state.page,1);
 assert.match(messages[0],/刷新发现/);
});

test('discovery stops after four shared Search requests and Core retains six per minute and thirty per hour',async()=>{
 const storage=new Map(),requests=[];
 let now=Date.parse('2026-12-05T12:00:00Z');
 const api=Api.create({plans:{general:{slots:[[0,1]],queries:['test']}},clock:()=>now,wait:async()=>{},
  read:key=>storage.get(key),write:(key,value)=>storage.set(key,value),fetcher:async url=>{
   requests.push(new URL(url).pathname);
   if(url.includes('/search/repositories'))return new Response('{"items":[],"total_count":0}');
   return new Response('{"id":5,"full_name":"org/test","stargazers_count":10,"forks_count":1}');
  }});
 const request=async(url,body={})=>(await api.request(url,{body:JSON.stringify(body)})).json();
 for(let n=0;n<4;n++)assert.equal((await request('/api/feed')).limited,false);
 assert.equal((await request('/api/feed')).limited,true);
 for(let n=0;n<2;n++)assert.equal((await request('/api/search',{query:'other',page:1,force:true})).cached,false);
 assert.equal((await request('/api/search',{query:'other',page:1,force:true})).limited,true);
 for(let minute=0;minute<5;minute++){
  if(minute)now+=61000;
  for(let i=0;i<6;i++)assert.equal((await request('/api/repository',{repo:'org/test'})).item.repo,'org/test');
  assert.equal((await request('/api/repository',{repo:'org/test'})).limited,true);
 }
 now+=61000;
 assert.equal((await request('/api/repository',{repo:'org/test'})).limited,true);
 assert.equal(requests.filter(url=>url==='/search/repositories').length,6);
 assert.equal(requests.filter(url=>url==='/repos/org/test').length,30);
});
