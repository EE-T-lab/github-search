/* Evidence-backed usage modes. This module never infers a run mode from repo category. */
(function(root){
 'use strict';
 const LABELS={web:'网页体验入口已核验',desktop:'有桌面安装线索',self_hosted:'需要自行部署',developer:'命令行 / Python 环境',unknown:'使用方式待核实'};
 const has=(item,label)=>Array.isArray(item?.usage_labels)&&item.usage_labels.includes(label);
 function primary(item){
  const v=String(item?.usage_primary||'unknown');
  return Object.prototype.hasOwnProperty.call(LABELS,v)?v:'unknown';
 }
 function matches(item,filter){
  if(!filter||filter==='all')return true;
  if(filter==='web')return primary(item)==='web'&&has(item,'web_demo')&&!!item.usage_public_demo_url;
  if(filter==='desktop')return has(item,'desktop_app');
  if(filter==='configured')return has(item,'self_hosted')||has(item,'developer_env');
  if(filter==='unknown')return primary(item)==='unknown';
  if(filter==='easy')return matches(item,'web')||matches(item,'desktop');
  return true;
 }
 function hints(item){
  const out=[],p=primary(item),access=String(item?.usage_account_requirement||'unknown');
  if(p==='web'){
   if(access==='not_required')out.push('网页可直接体验 · 无需注册（入口已核验）');
   else if(access==='not_required_for_free_editor')out.push('网页可体验 · 免费编辑无需账号（入口已核验）');
   else if(access==='required_for_editing')out.push('网页可体验 · 编辑需登录（入口已核验）');
   else out.push('网页体验入口已核验 · 登录要求待核实');
  }
  if(has(item,'web_candidate_unverified'))out.push('文档提及网页 / 浏览器使用 · 入口待核实');
  if(has(item,'desktop_app'))out.push('文档提及桌面版本 · 可查看发布页');
  if(has(item,'self_hosted'))out.push('支持自托管 / Docker 线索');
  if(has(item,'developer_env'))out.push('涉及命令行 / Python / SDK');
  if(has(item,'browser_extension'))out.push('浏览器扩展');
  if(has(item,'mobile_app'))out.push('有移动端版本线索');
  if(!out.length)out.push('运行方式待核实');
  return [...new Set(out)].slice(0,5);
 }
 function label(item){return LABELS[primary(item)];}
 function counts(items){
  const out={all:items.length,easy:0,web:0,desktop:0,configured:0,unknown:0};
  for(const item of items){
   if(matches(item,'easy'))out.easy++;
   if(matches(item,'web'))out.web++;
   if(matches(item,'desktop'))out.desktop++;
   if(matches(item,'configured'))out.configured++;
   if(matches(item,'unknown'))out.unknown++;
  }
  return out;
 }
 const api={LABELS,primary,has,matches,hints,label,counts};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RadarUsageModes=api;
})(typeof window!=='undefined'?window:globalThis);
