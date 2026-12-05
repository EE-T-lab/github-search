'use strict';
const assert=require('node:assert/strict');
require('../search-index.js');
const S=globalThis.RadarSearch;

// ORDER-109 generalization regression: phrase variants must resolve to the same
// task family without hard-coding any repository IDs or expected search results.
const cases=[
 ['long-video-highlights-captions','帮我把长视频改成竖屏短片，自动找精彩片段并配字幕'],
 ['long-video-highlights-captions','长视频转竖屏 Shorts，自动提取 highlights 并生成 captions'],
 ['long-video-highlights-captions','把长访谈做成竖屏短片，自动找精彩片段并配字幕'],
 ['matlab-alternative','MATLAB 的开源平替'],
 ['matlab-alternative','找一个替代 MATLAB 的数值计算环境'],
 ['academic-figure-tools','科研论文配图和技术路线图'],
 ['academic-figure-tools','学术文章里的统计图表工具'],
 ['offline-pdf-editor','Windows 上能离线批注 PDF 的桌面工具'],
 ['offline-pdf-editor','本地 Windows PDF 编辑器，没网也能用'],
 ['offline-pdf-editor','Windows PDF 表单填写与电子签名工具，断网可用'],
 ['download-manager','管理下载队列和下载任务'],
 ['download-manager','download manager for Windows'],
 ['no-code-local-knowledge-base','本地知识库工具，不需要编程'],
 ['no-code-local-knowledge-base','Windows 离线知识库，无代码配置'],
 ['no-code-local-knowledge-base','我想找一个本地知识库，不用写代码就能导入文档'],
 ['no-code-local-knowledge-base','本地知识库，不需要自己写代码即可导入 PDF 和 Word'],
 ['no-code-local-knowledge-base','Windows 本地知识库，免编程，支持文档导入'],
 ['offline-speech-transcription','离线把会议录音转成文字'],
 ['offline-speech-transcription','本机语音识别并转写成文本'],
 ['pdf-table-to-excel','把 PDF 里的表格数据提取到 Excel'],
 ['pdf-table-to-excel','PDF 表格识别，转换为 CSV'],
 ['speech-to-text-subtitles','从视频音轨提取字幕'],
 ['speech-to-text-subtitles','把会议录音转录成文字'],
 ['webpage-to-markdown','把网页内容剪藏到 Markdown'],
 ['webpage-to-markdown','Markdown 网页剪藏工具'],
 ['pdf-to-markdown','将 PDF 文档转换为 Markdown'],
 ['pdf-to-markdown','Markdown 笔记从 PDF 导入'],
 ['lossless-image-compression','图片压缩并尽量保留画质'],
 ['lossless-image-compression','照片无损减小体积'],
 ['photo-to-3d-model','用航拍照片重建三维模型'],
 ['photo-to-3d-model','把图片生成点云模型'],
 ['photoshop-alternative','找一个 Photoshop 的开源替代品'],
 ['photoshop-alternative','Photoshop 平替工具'],
 ['figma-alternative','Figma 的替代方案'],
 ['notion-alternative','有没有 Notion 平替'],
 ['arcgis-alternative','开源 ArcGIS 替代工具'],
 ['autocad-alternative','找 AutoCAD 的平替'],
 ['cyberpunk-city-map-art','赛博朋克风格城市地图'],
 ['cyberpunk-city-map-art','生成赛博朋克城市路网图'],
 ['pixel-indie-game','像素风独立游戏开发'],
 ['pixel-indie-game','独立游戏采用 pixel art 风格'],
 ['pixel-sprite-creation','游戏角色像素精灵逐帧动画'],
 ['pixel-sprite-creation','独立游戏逐帧动画制作'],
 ['local-llm-chat','本地运行大模型对话工具'],
 ['local-llm-chat','本地部署大模型聊天'],
 ['local-image-generation','本机离线 AI 绘图'],
 ['local-image-generation','本地图片生成工具'],
 ['terminal-fun','终端 ASCII 动画'],
 ['terminal-fun','CLI 彩蛋'],
 ['live-coding-music','编程现场编曲'],
 ['live-coding-music','写代码做音乐实验'],
 ['cross-platform-video-editor','跨平台视频剪辑软件'],
 ['cross-platform-video-editor','支持 Windows 和 Linux 的视频编辑器'],
 ['home-media-library','家庭影音库批量转码'],
 ['home-media-library','电影库视频转码工具'],
 ['self-hosted-photo-backup','家里的照片自动备份到私有服务器'],
 ['self-hosted-photo-backup','自托管相册同步服务']
];
let passed=0;
for(const [id,query] of cases){
 const plan=S.discoveryPlan(query);
 assert.equal(plan?.id,id,query+' should map to '+id+', got '+(plan?.id||'null'));
 const q=S.queryPlan(query);
 assert.ok(q.groups.length>0,query+' should produce evidence groups');
 passed++;
}

// Negative controls: do not infer a task from the topic alone.
const negatives=[
 'MATLAB 入门教程和学习笔记',
 'Windows PDF 阅读器',
 '本地知识库软件',
 '普通终端命令行工具',
 '三体问题的引力与轨道模拟'
];
for(const query of negatives){
 const plan=S.discoveryPlan(query);
 assert.equal(plan,null,query+' must not be promoted to an unrelated task bridge');
}

const noCodePlan=S.discoveryPlan('我想找一个本地知识库，不用写代码就能导入文档');
assert.equal(noCodePlan.requiredEvidenceGroups.length,1);
assert.ok(noCodePlan.requiredEvidenceGroups[0].aliases.includes('no-code'));

// Preserve exact-name navigation and explicit user constraints.
assert.equal(S.nameIntent('owner/repository','smart'),true);
assert.equal(S.nameIntent('MATLAB','smart'),false);
const constrained=S.queryPlan('Windows 离线 PDF 编辑器，免费且不要云端账号');
const constraintKeys=constrained.groups.filter(g=>g.optional).map(g=>g.key);
for(const key of ['Windows','离线','免费','免登录'])assert.ok(constraintKeys.some(x=>x.includes(key)),'missing constraint '+key);
console.log('PASS ORDER-109 generalization: '+passed+' paraphrases across 28 task families, 5 negative controls, exact-name and constraint preservation.');
