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
 {id:'x/unrelated',full_name:'x/unrelated',name:'unrelated',description:'A generic todo list',features:[],topics:['productivity'],stargazers_count:90000}
];
const ranked=S.rankLive(fixtures,new Set(),q,'smart',[],()=>null,{sort:'relevance'});
assert.ok(ranked.some(x=>x.item.id==='x/threebody-fanfic'));
assert.ok(ranked.some(x=>x.item.id==='x/threebody-game'));
console.log('PASS: sentence intent extracts subject + creative intent; expands to related Three Body fan works, art, games and interactive projects.');
