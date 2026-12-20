'use strict';
const assert=require('node:assert/strict');
const C=require('../search-coordinator.js');

const sanitize=C.sanitizeTerm;
assert.deepEqual(
  C.buildSearchTerms('MATLAB 平替','MATLAB 平替',false,null,()=>[
    'open source MATLAB alternative','GNU Octave MATLAB compatible',
    'Scilab scientific computing','Julia numerical computing'
  ],sanitize,()=>true),
  ['open source MATLAB alternative','GNU Octave MATLAB compatible','Scilab scientific computing'],
  'Chinese task queries should use up to three English search lanes instead of sending the raw Chinese sentence'
);
assert.deepEqual(
  C.buildSearchTerms('download manager','download manager',false,null,()=>[
    'download manager','desktop download manager','download queue resume'
  ],sanitize),
  ['download manager','desktop download manager','download queue resume'],
  'English queries should retain the original query and add two distinct recall variants'
);
assert.deepEqual(
  C.buildSearchTerms('屏幕录制','屏幕录制',false,null,()=>['screen recording','screen capture','desktop recorder'],sanitize,()=>false),
  ['屏幕录制','screen recording','screen capture'],
  'broad Chinese exploration should preserve the raw phrase and add English expansion'
);
assert.deepEqual(
  C.buildSearchTerms('Rnote','Rnote',true,null,()=>['Rnote app','Rnote notes'],sanitize),
  ['Rnote'],
  'name lookup must remain a single exact-name query'
);
assert.deepEqual(
  C.buildSearchTerms('MATLAB 平替','GNU Octave MATLAB compatible',false,'GNU Octave MATLAB compatible',
    ()=>['open source MATLAB alternative','Scilab scientific computing'],sanitize),
  ['GNU Octave MATLAB compatible'],
  'a selected related-search lane must remain a single lane query'
);

async function main(){
  const state={query:'MATLAB 平替',mode:'smart',liveSeq:0,liveBusy:false,liveKey:'',
    live:[],liveTracks:[],pool:[]};
  const calls=[],enriched=[];
  let searchNo=0;
  const coordinator=C.createCoordinator({
    getState:()=>state,
    canSearch:()=>true,
    patchState:patch=>Object.assign(state,patch),
    searchKey:()=>state.mode+'|'+state.query,
    expand:()=>[
      'open source MATLAB alternative',
      'GNU Octave MATLAB compatible',
      'Scilab scientific computing',
      'Julia numerical computing'
    ],
    nameIntent:()=>false,
    isStrictQuery:()=>true,
    fetchJson:async(url,body)=>{
      calls.push({url,body});
      if(url==='/api/search'){
        const n=++searchNo,repo='org/repo-'+n;
        return {r:{ok:true},j:{items:[{
          id:repo,repo,full_name:repo,name:'repo-'+n,
          description:'MATLAB compatible scientific computing',
          topics:[],features:[],githubRank:1
        }],page:1,total:1,more:false,cached:false,checked_at:'2026-12-05T00:00:00.000Z'}};
      }
      if(url==='/api/details'){
        return {r:{ok:true},j:{item:{
          id:body.repo,repo:body.repo,full_name:body.repo,name:body.repo.split('/')[1],
          features:['README evidence: scientific computing and numerical analysis'],
          raw_features:['README evidence: scientific computing and numerical analysis'],
          readme_details_checked_at:'2026-12-05T00:00:00.000Z',
          readme_details_status:'extracted'
        }}};
      }
      throw new Error('unexpected endpoint '+url);
    },
    enrichCandidates:items=>items.slice(0,1),
    onAfterDetail:item=>enriched.push(item.repo),
    onNotice:()=>{},
    onBusy:()=>{},
    onRender:()=>{}
  });
  await coordinator.search(false,null,false);
  const searchCalls=calls.filter(x=>x.url==='/api/search');
  const detailCalls=calls.filter(x=>x.url==='/api/details');
  assert.deepEqual(searchCalls.map(x=>x.body.query),[
    'open source MATLAB alternative','GNU Octave MATLAB compatible','Scilab scientific computing'
  ]);
  assert.equal(detailCalls.length,1,'README enrichment should be bounded to two candidates at most');
  assert.equal(state.live.length,3,'results from all search lanes should be unioned');
  assert.equal(state.liveTracks.length,3,'pagination state should be retained independently per query lane');
  assert.ok(state.live.find(x=>x.id==='org/repo-1').features[0].includes('README evidence'));
  assert.deepEqual(enriched,['org/repo-1']);
  assert.equal(state.liveBusy,false);
  console.log('PASS: three-lane recall, exact-name and lane isolation, candidate union, bounded README enrichment.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
