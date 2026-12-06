'use strict';
const assert=require('node:assert/strict');
require('../search-index.js');
const S=globalThis.RadarSearch;
const Api=require('../public-api.js');
async function main(){
 const candidates=[
  {id:'vendor/fork-bruno',full_name:'vendor/fork-bruno',name:'bruno',description:'Fork of Bruno',is_fork:true,stargazers_count:10,forks_count:1},
  {id:'usebruno/bruno',full_name:'usebruno/bruno',name:'bruno',description:'Open-source API client',is_fork:false,stargazers_count:12000,forks_count:500}
 ];
 const named=S.rank(candidates,'Bruno','name',[],()=>null,{sort:'stars'});
 assert.equal(named[0].item.id,'usebruno/bruno','the high-star exact-name repository should rank first');
 assert.equal(named[0].evidence[0],'仓库名完全匹配');
 const noEvidence=[{id:'x/no-evidence',full_name:'x/no-evidence',name:'no-evidence',description:'An unrelated project'}];
 assert.equal(S.rankLive(noEvidence,new Set(noEvidence.map(x=>x.id)),'download manager','smart',[],()=>null,{sort:'relevance'}).length,0);
 assert.equal(S.rankLive(noEvidence,new Set(noEvidence.map(x=>x.id)),'download manager','smart',[],()=>null,{sort:'relevance',includeUnverified:true}).length,0,'explicit unverified opt-in must not bypass a strict task intent');
 const included=S.rankLive(noEvidence,new Set(noEvidence.map(x=>x.id)),'screen recording','smart',[],()=>null,{sort:'relevance',includeUnverified:true});
 assert.equal(included[0]?.tier,5,'ordinary searches may expose unverified candidates only through explicit opt-in');
 const calls=[];
 const api=Api.create({plans:{},wait:async()=>{},read:()=>null,write:()=>{},fetcher:async raw=>{
  const u=new URL(raw);calls.push(u);
  return new Response(JSON.stringify({total_count:2,items:[
   {id:1,full_name:'usebruno/bruno',name:'bruno',fork:false,owner:{login:'usebruno'},description:'API client',stargazers_count:12000,forks_count:500,created_at:'2020-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z',pushed_at:'2026-01-01T00:00:00Z'},
   {id:2,full_name:'vendor/bruno',name:'bruno',fork:true,owner:{login:'vendor'},description:'Fork',stargazers_count:10,forks_count:1,created_at:'2021-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z',pushed_at:'2026-01-01T00:00:00Z'}
  ]}));
 }});
 const response=await api.request('/api/search',{body:JSON.stringify({query:'Bruno',page:1,name:true})});
 const data=await response.json();
 assert.equal(calls.length,1);
 assert.equal(calls[0].searchParams.get('q'),'Bruno in:name fork:false');
 assert.equal(calls[0].searchParams.get('sort'),'stars');
 assert.equal(calls[0].searchParams.get('order'),'desc');
 assert.equal(data.items[0].owner_login,'usebruno');
 assert.equal(data.items[0].is_fork,false);
 console.log('PASS name search: fork-excluding, Star-sorted GitHub query; precise repository-name evidence; unknown candidates excluded by default.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
