'use strict';
const assert=require('node:assert/strict');
require('../search-index.js');
const S=globalThis.RadarSearch;
function run(query,items){
 const ids=new Set(items.map(x=>x.id));
 return S.rankLive(items,ids,query,'smart',[],()=>null,{sort:'relevance'});
}
const longQuery='找一个能把长视频剪成竖屏高光并加字幕的工具';
const longPlan=S.discoveryPlan(longQuery);
assert.equal(longPlan.id,'long-video-highlights-captions');
assert.equal(longPlan.requiredEvidenceGroups.length,3);
const goodLong={id:'good/long-editor',full_name:'good/long-editor',name:'long-editor',description:'Long video editing software extracts video highlights, reframes clips into vertical 9:16 shorts and generates subtitles and captions.'};
const animation={id:'bad/manim',full_name:'bad/manim',name:'manim',description:'Mathematical animation engine for explanatory videos.'};
const partialLong={id:'partial/clipper',full_name:'partial/clipper',name:'clipper',description:'Long video editor that extracts highlights and generates captions.'};
const longResults=run(longQuery,[goodLong,animation,partialLong]);
assert.deepEqual(longResults.map(x=>x.item.id),['good/long-editor']);

const matlabQuery='找一个可以替代 MATLAB 的工具';
const matlabPlan=S.discoveryPlan(matlabQuery);
assert.equal(matlabPlan.id,'matlab-alternative');
assert.equal(matlabPlan.alternativeTo,'MATLAB');
const octave={id:'gnu/octave',full_name:'gnu/octave',name:'octave',description:'GNU Octave is a high-level interpreted language for numerical computations, matrix operations and scientific computing.'};
const matlabRepo={id:'mathworks/matlab',full_name:'mathworks/matlab',name:'matlab',description:'MATLAB programming tutorials, toolboxes and examples for engineering.'};
assert.deepEqual(run(matlabQuery,[octave,matlabRepo]).map(x=>x.item.id),['gnu/octave']);

const paperQuery='我想给论文做图表';
const paperPlan=S.discoveryPlan(paperQuery);
assert.equal(paperPlan.id,'academic-figure-tools');
const figure={id:'plot/scientific-figures',full_name:'plot/scientific-figures',name:'scientific-figures',description:'Tools for scientific plotting, academic figures, chart creation and diagrams for research papers.'};
const writing={id:'write/paper-assistant',full_name:'write/paper-assistant',name:'paper-assistant',description:'AI assistant for academic paper writing, proofreading and paraphrasing.'};
assert.deepEqual(run(paperQuery,[figure,writing]).map(x=>x.item.id),['plot/scientific-figures']);

const pdfQuery='Windows 离线 PDF 编辑器';
assert.equal(S.discoveryPlan(pdfQuery).id,'offline-pdf-editor');
const pdfEditor={id:'pdf/desktop-editor',full_name:'pdf/desktop-editor',name:'desktop-editor',description:'Offline PDF editor for Windows with PDF editing, annotation and form editing.'};
const markdown={id:'docs/markdown-export',full_name:'docs/markdown-export',name:'markdown-export',description:'Markdown editor that can export documents to PDF.'};
assert.deepEqual(run(pdfQuery,[pdfEditor,markdown]).map(x=>x.item.id),['pdf/desktop-editor']);

const downloadQuery='找一个能管理下载文件的软件';
assert.equal(S.discoveryPlan(downloadQuery).id,'download-manager');
const manager={id:'download/manager',full_name:'download/manager',name:'manager',description:'Download manager with download queue, task scheduling and file organization.'};
const random={id:'random/garbage',full_name:'random/garbage',name:'garbage',description:'A random starter template unrelated to downloading.'};
assert.deepEqual(run(downloadQuery,[manager,random]).map(x=>x.item.id),['download/manager']);

const kbQuery='无需编程 本地知识库 Windows';
assert.equal(S.discoveryPlan(kbQuery).id,'no-code-local-knowledge-base');
const kb={id:'kb/no-code',full_name:'kb/no-code',name:'no-code',description:'No-code local knowledge base with GUI document search for Windows.'};
const rag={id:'kb/dev-rag',full_name:'kb/dev-rag',name:'dev-rag',description:'Local knowledge base built with Python, LangChain and Chroma; requires coding.'};
assert.deepEqual(run(kbQuery,[kb,rag]).map(x=>x.item.id),['kb/no-code']);
console.log('PASS ORDER-109 intent fixtures: long-video outputs, MATLAB alternative, academic figures, offline PDF editor, download manager and no-code local knowledge base.');
