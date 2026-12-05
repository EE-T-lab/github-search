'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const start=source.indexOf('function acceptSnapshotMetadata(');
const end=source.indexOf('function select(',start);
assert.ok(start>=0&&end>start,'freshness helpers must be present');
let now=Date.parse('2026-12-05T08:00:00Z');
const nodes={
 updatedAt:{textContent:''},
 apiStatus:{textContent:'',className:''},
 noticeBar:{textContent:'',className:'',dataset:{owner:'freshness'},title:''},
 snapshotStatePanel:{hidden:true,textContent:'',innerHTML:'',className:''},
 searchInput:{focus(){this.focused=true}}
};
const state={snapshotReadState:'ready',snapshotReadError:'',snapshotMeta:{revision:'abc',last_success_at:'2026-12-05T07:50:00Z',count:10},feedItems:[{}],query:'',category:'daily',liveSource:'',liveCheckedAt:'',liveBusy:false,feedBusy:false,snapshotRetryBusy:false};
const FakeDate=class extends Date{static now(){return now}};
const context=vm.createContext({
 state,Date:FakeDate,formatTime:value=>'LOCAL '+value,searchSourceLabel:()=>'GitHub 实时搜索',
 $:id=>nodes[id],
 status:(text,kind='')=>{nodes.apiStatus.textContent=text;nodes.apiStatus.className='api-status'+(kind?' '+kind:'')},
 notice:(text,kind='',owner='operation')=>{nodes.noticeBar.textContent=text;nodes.noticeBar.className='notice-bar '+kind;nodes.noticeBar.dataset.owner=owner}
});
vm.runInContext(source.slice(start,end),context);
function age(ms){state.snapshotMeta.last_success_at=new Date(now-ms).toISOString();state.snapshotReadState='ready';vm.runInContext('renderFreshness(true)',context)}
age(45*60*1000);
assert.match(nodes.updatedAt.textContent,/数据更新于/);
assert.equal(nodes.apiStatus.className,'api-status');
age(45*60*1000+1);
assert.match(nodes.updatedAt.textContent,/更新延迟/);
assert.match(nodes.noticeBar.textContent,/仍可浏览当前内容/);
assert.match(nodes.apiStatus.textContent,/更新延迟/);
assert.equal(nodes.apiStatus.className,'api-status warning');
age(120*60*1000);
assert.match(nodes.updatedAt.textContent,/更新延迟/);
age(120*60*1000+1);
assert.match(nodes.updatedAt.textContent,/数据可能已过期/);
assert.equal(nodes.apiStatus.className,'api-status error');
state.snapshotReadState='error';vm.runInContext('renderFreshness(true)',context);
assert.match(nodes.snapshotStatePanel.innerHTML,/项目数据读取失败/);
assert.match(nodes.snapshotStatePanel.innerHTML,/data-retry-snapshot/);
assert.match(nodes.snapshotStatePanel.innerHTML,/data-focus-search/);
assert.match(nodes.snapshotStatePanel.innerHTML,/data-retry-snapshot/);
assert.match(nodes.apiStatus.textContent,/读取失败/);
state.snapshotReadState='empty';state.snapshotMeta=null;vm.runInContext('renderFreshness(true)',context);
const emptyMarkup=nodes.snapshotStatePanel.innerHTML;
assert.match(emptyMarkup,/暂时还没有可显示的数据/);
assert.match(emptyMarkup,/data-retry-snapshot/);
assert.doesNotMatch(emptyMarkup,/data-focus-search/);
state.snapshotMeta={revision:'empty',count:0,emptied_by_takedowns:true};state.snapshotReadState='moderated';vm.runInContext('renderFreshness(true)',context);
const moderatedMarkup=nodes.snapshotStatePanel.innerHTML;
assert.match(moderatedMarkup,/项目已按规则下架/);
assert.match(moderatedMarkup,/github.com\/trending/);
assert.doesNotMatch(moderatedMarkup,/data-retry-snapshot|data-focus-search/);
assert.notEqual(emptyMarkup,moderatedMarkup);
assert.doesNotMatch(source,/\bsnapshotMessage\s*\(/);
state.snapshotMeta={revision:'abc',last_success_at:'2026-12-05T07:50:00Z',count:10};state.snapshotReadState='ready';
const same=context.acceptSnapshotMetadata({revision:'abc',last_success_at:'2026-12-05T07:59:00Z',count:10,items:[]});
assert.equal(same,true);
assert.equal(state.snapshotMeta.last_success_at,'2026-12-05T07:59:00Z');
state.snapshotMeta.last_success_at=new Date(now-(45*60*1000-10000)).toISOString();
nodes.noticeBar.dataset.owner='freshness';nodes.noticeBar.textContent='初始新鲜状态';
vm.runInContext('renderDataTimestamp()',context);
now+=31000;vm.runInContext('renderDataTimestamp()',context);
assert.equal(nodes.apiStatus.className,'api-status warning');
assert.match(nodes.updatedAt.textContent,/更新延迟/);
assert.match(nodes.noticeBar.textContent,/更新延迟/);
nodes.noticeBar.dataset.owner='operation';nodes.noticeBar.textContent='正在执行用户操作';
now+=31000;vm.runInContext('renderDataTimestamp()',context);
assert.equal(nodes.noticeBar.textContent,'正在执行用户操作','freshness refresh must not overwrite an active operation notice');
state.query='pdf';state.liveSource='live';state.liveCheckedAt='2026-12-05T08:00:00Z';
vm.runInContext('renderDataTimestamp()',context);
assert.match(nodes.updatedAt.textContent,/GitHub 实时搜索/);
state.query='';state.category='saved';vm.runInContext('renderDataTimestamp()',context);
assert.equal(nodes.updatedAt.textContent,'本机收藏');
console.log('PASS: freshness thresholds, synchronized status, distinct empty states, retry action, same-revision timestamp refresh, and query/saved preservation');

// Refresh outcome must never describe a failed or partial refresh as "no new projects".
const outcomeStart=source.indexOf('function refreshOutcome(');
const outcomeEnd=source.indexOf('async function refreshDiscovery(',outcomeStart);
assert.ok(outcomeStart>=0&&outcomeEnd>outcomeStart,'refresh outcome helper must be present');
const outcomeContext=vm.createContext({});
vm.runInContext(source.slice(outcomeStart,outcomeEnd),outcomeContext);
const makeOutcome=vm.runInContext('refreshOutcome',outcomeContext);
const oldRows=[{repo:'owner/previous-project'}];
const failedWithOld=makeOutcome({
 summary:'项目数据读取失败。',rows:oldRows,fresh:[],failed:'GitHub 查询未完成。',readError:true
});
assert.match(failedWithOld.message,/GitHub 查询未完成/);
assert.match(failedWithOld.message,/此前取得的未浏览项目/);
assert.doesNotMatch(failedWithOld.message,/本轮没有新项目/);
const failedEmpty=makeOutcome({
 summary:'项目数据读取失败。',rows:[],fresh:[],failed:'GitHub 查询未完成。'
});
assert.match(failedEmpty.message,/GitHub 查询未完成/);
assert.doesNotMatch(failedEmpty.message,/本轮没有新项目/);
const limited=makeOutcome({summary:'数据可能过期。',rows:oldRows,fresh:[],limited:true});
assert.match(limited.message,/匿名请求限制/);
assert.doesNotMatch(limited.message,/本轮没有新项目/);
const recovered=makeOutcome({
 summary:'项目列表读取失败。',rows:[{repo:'owner/new-project'}],
 fresh:['owner/new-project'],readError:true
});
assert.match(recovered.message,/项目列表读取失败/);
assert.match(recovered.message,/取得部分新项目/);
assert.doesNotMatch(recovered.message,/本轮没有新项目/);
const normalNoNew=makeOutcome({summary:'数据更新正常。',rows:oldRows,fresh:[]});
assert.match(normalNoNew.message,/本轮没有新项目/);
assert.equal(normalNoNew.kind,'');
assert.match(source,/本次没有需要联网核对的收藏；收藏保存在当前浏览器。/);
assert.match(source,/↻ 检查收藏/);
assert.match(source,/重新读取项目列表/);
