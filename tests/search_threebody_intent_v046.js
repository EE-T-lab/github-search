const assert=require('node:assert/strict');
require('../search-index.js');
const S=RadarSearch;
const q='我想搞三体二创';
const intent=S.extractIntent(q);
assert.ok(intent.terms.includes('三体'),'must preserve subject');
assert.ok(intent.terms.includes('二创'),'must preserve creation intent');
assert.ok(!intent.terms.includes('搞'),'casual verb must not become a search concept');
const plan=S.compoundPlan(q);
assert.ok(plan,'must build a related discovery plan');
assert.equal(plan.queries[0], 'Liu Cixin');
for(const term of ['Liu Cixin','Remembrance of Earths Past','three body fanfiction','three body fan art','three body fan game','three body fan interactive'])
  assert.ok(plan.queries.includes(term),`missing related query: ${term}`);
assert.ok(!plan.queries.includes('three body problem'),'fan-work query must not be confused with classical three-body physics');
const fixtures=[
 {id:'x/threebody-fanfic',full_name:'x/threebody-fanfic',name:'threebody-fanfic',description:'Three Body fanfiction and fan-made stories',features:[],topics:['three-body','fanfiction'],stargazers_count:30},
 {id:'x/threebody-game',full_name:'x/threebody-game',name:'threebody-game',description:'An interactive Three Body Problem fan game',features:[],topics:['three-body','game'],stargazers_count:20},
 {id:'x/threebody-physics',full_name:'x/threebody-physics',name:'threebody-physics',description:'Numerical simulation of the classical three body gravitational system',features:[],topics:['physics','simulation'],stargazers_count:90000},
 {id:'x/unrelated',full_name:'x/unrelated',name:'unrelated',description:'A generic todo list',features:[],topics:['productivity'],stargazers_count:90000}
];
const ranked=S.rankLive(fixtures,new Set(),q,'smart',[],()=>null,{sort:'relevance'});
assert.ok(ranked.some(x=>x.item.id==='x/threebody-fanfic'));
assert.ok(ranked.some(x=>x.item.id==='x/threebody-game'));
const liveRanked=S.rankLive(fixtures,new Set(fixtures.map(x=>x.id)),'我想搞三体二创','smart',[],()=>null,{sort:'relevance'});
assert.ok(liveRanked.some(x=>x.item.id==='x/threebody-fanfic'),'verified fan work must remain visible');
assert.ok(liveRanked.some(x=>x.item.id==='x/threebody-game'),'verified fan game must remain visible');
assert.ok(!liveRanked.some(x=>x.item.id==='x/threebody-physics'),'physics-only three-body result must not leak into fan-work results');
assert.ok(!liveRanked.some(x=>x.item.id==='x/unrelated'),'unrelated metadata-only result must not leak into strict fan-work results');
const ordinary=S.rankLive([{id:'x/unverified',full_name:'x/unverified',name:'unverified',description:'A tool without visible detail'}],new Set(['x/unverified']),'screen recording','smart',[],()=>null,{sort:'relevance'});
assert.equal(ordinary.length,0,'unverified GitHub candidates must not enter default search results');
const unverified=S.rankLive([{id:'x/unverified',full_name:'x/unverified',name:'unverified',description:'A tool without visible detail'}],new Set(['x/unverified']),'screen recording','smart',[],()=>null,{sort:'relevance',includeUnverified:true});
assert.equal(unverified[0]?.tier,5,'unverified candidates remain available only through an explicit opt-in path');
console.log('PASS: subject + creation intent; strict evidence blocks physics-only and unrelated live candidates while preserving verified fan works and ordinary unverified candidates.');
