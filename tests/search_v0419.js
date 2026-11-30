const assert=require('node:assert/strict');require('../search-index.js');const S=RadarSearch;
assert.equal(S.compoundPlan('把照片变成三维模型').queries[0],'photogrammetry');assert.equal(S.compoundPlan('清理重复照片').queries[0],'duplicate photo finder');assert.equal(S.compoundPlan('我想做三介质无人机').queries[0],'amphibious drone');assert.equal(S.compoundPlan('三体互动网站').queries[0],'three body simulation');assert.equal(S.compoundPlan('量子拓扑超导冰激凌制作机'),null);assert.equal(S.compoundPlan('voicebox'),null);
const item=(name,description,stars)=>({id:'fixture/'+name,repo:'fixture/'+name,full_name:'fixture/'+name,name,description,features:[],topics:[],stargazers_count:stars});
const a=item('reconstruct','Photogrammetry and 3D reconstruction',42),b=item('cleaner','Duplicate photo finder and cleaner',99999);
const results=S.rankLive([a,b],new Set([a.id,b.id]),'把照片变成三维模型','smart',S.compoundPlan('把照片变成三维模型').queries);assert.equal(results[0].item.id,a.id);
console.log('PASS compound planning; photo reconstruction vs duplicate photo; explicit English names unchanged');
