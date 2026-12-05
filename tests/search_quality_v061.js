'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const S=(require('../search-index.js'),globalThis.RadarSearch);
const Api=require('../public-api.js');

function item(id,name,description,extra={}){
  return {id,repo:id,full_name:id,name,description,topics:[],features:[],stargazers_count:100,forks_count:10,...extra};
}
const live=rows=>new Set(rows.map(x=>x.id.toLowerCase()));
const doc=()=>null;

async function main(){
  const downloadPlan=S.discoveryPlan('下载管理');
  assert.equal(downloadPlan.id,'download-manager');
  assert.equal(downloadPlan.primaryQuery,'open source download manager');
  assert.equal(S.discoveryPlan('下载管理器支持断点续传')?.id,'download-manager');
  const a02Query='我想在 Windows 桌面上下载很多大文件，希望能排队、断点续传，还能多连接加速，不要视频下载器或 BT 客户端';
  const a02Plan=S.discoveryPlan(a02Query);
  assert.equal(a02Plan?.id,'download-manager','negative exclusions must not cancel the positive download-manager intent');
  assert.deepEqual(a02Plan.exclusions,['video-downloader','torrent-client']);
  assert.equal(S.discoveryPlan('需要给几十个下载链接排队，失败自动重试并保留断点，最好有桌面界面')?.id,'download-manager',
    'download links queued with retry/resume should be recognized even without the literal term 下载管理器');
  assert.equal(S.discoveryPlan('输入一组 HTTP/FTP 链接，输出可暂停继续、并发数可调的下载任务列表，支持桌面和命令行')?.id,'download-manager',
    'download task-list phrasing should resolve to download management');
  for(const q of ['视频下载管理器','YouTube 视频下载器','video download manager','youtube downloader',
    'BT 下载客户端','BT下载管理器','torrent download manager','种子下载管理','磁力链接下载器']){
    assert.equal(S.discoveryPlan(q),null,q+' must not be routed to generic download management');
  }
  const subtitleOnly=S.discoveryPlan('只要字幕，不要剪辑');
  assert.equal(subtitleOnly?.id,'subtitle-only');
  assert.deepEqual(subtitleOnly.exclusions,['video-editing']);
  assert.notEqual(S.discoveryPlan('播客剪辑软件')?.id,'long-video-highlights-vertical');
  const manager=item('acme/download-manager','download-manager','Open source download manager with a download queue, resume interrupted downloads and multi-connection support.');
  const unrelated=item('acme/weather','weather','Weather forecasts and climate visualization for desktop users.');
  const downloadRank=S.rankLive([manager,unrelated],live([manager,unrelated]),'下载管理','smart',['open source download manager'],doc,{sort:'relevance'});
  assert.ok(downloadRank.some(x=>x.item.id===manager.id&&x.tier<5));
  assert.ok(!downloadRank.some(x=>x.item.id===unrelated.id));
  const queueOnly=item('acme/queue-only','queue-only','A generic download queue scheduler for media and files.');
  const strictDownload=S.rankLive([manager,queueOnly],live([manager,queueOnly]),'下载管理器','smart',
    ['open source download manager'],doc,{sort:'relevance'});
  assert.ok(strictDownload.some(x=>x.item.id===manager.id));
  assert.ok(!strictDownload.some(x=>x.item.id===queueOnly.id),
    'a download queue feature alone must not prove a general download manager');
  const motrix=item('agalwood/Motrix','Motrix','A full-featured desktop download manager.');
  const ytDlp=item('yt-dlp/yt-dlp','yt-dlp','A command-line program to download videos from YouTube and other sites.');
  const torrentClient=item('qbittorrent/qBittorrent','qBittorrent','A free and reliable P2P BitTorrent client.');
  const a02Rank=S.rankLive([motrix,ytDlp,torrentClient],live([motrix,ytDlp,torrentClient]),
    a02Query,'smart',[],doc,{sort:'relevance'});
  assert.ok(a02Rank.some(x=>x.item.id===motrix.id&&x.tier===5),
    'subject-only download-manager candidates should remain visible as pending README verification');
  assert.ok(!a02Rank.some(x=>x.item.id===ytDlp.id),'a primary video downloader must respect the negative constraint');
  assert.ok(!a02Rank.some(x=>x.item.id===torrentClient.id),'a primary torrent client must respect the negative constraint');
  const a02Lane=S.rankLive([motrix,ytDlp,torrentClient],live([motrix,ytDlp,torrentClient]),
    'download queue resume interrupted downloads','smart',[],doc,{sort:'relevance',exclusions:a02Plan.exclusions});
  assert.ok(!a02Lane.some(x=>x.item.id===ytDlp.id||x.item.id===torrentClient.id),
    'negative constraints must carry into related search lanes');

  const hidden=S.rankLive([unrelated],live([unrelated]),'下载管理','smart',[],doc,{sort:'relevance'});
  assert.equal(hidden.length,0,'unverified live API hits must be hidden by default');
  const expanded=S.rankLive([unrelated],live([unrelated]),'下载管理','smart',[],doc,{sort:'relevance',unverifiedLimit:1});
  assert.equal(expanded.length,1,'unverified hits may be exposed only by an explicit capped opt-in');
  assert.equal(expanded[0].tier,5);

  const weakCandidate=item('acme/space-pulse','space-pulse','A toolkit for 星际脉冲编排 workflows.');
  const weakRank=S.rankLive([weakCandidate],live([weakCandidate]),
    '星际脉冲编排器','smart',[],doc,{sort:'relevance'});
  assert.ok(weakRank.some(x=>x.item.id===weakCandidate.id&&x.tier===5),
    'evidence-backed near-phrase matches must remain visible below stronger matches');
  assert.ok(weakRank.find(x=>x.item.id===weakCandidate.id).evidence.some(x=>x.startsWith('近似词组：')),
    'weak matches must retain the lexical evidence explaining their lower confidence');

  const matlabPlan=S.discoveryPlan('替代 MATLAB');
  assert.equal(matlabPlan.id,'matlab-alternative');
  assert.equal(matlabPlan.alternativeTo,'MATLAB');
  for(const q of ['Python 代替 MATLAB','有没有能代替 MATLAB 的软件','类似 MATLAB 的科学计算软件',
    'MATLAB replacement','open source software similar to MATLAB','MATLAB-like scientific computing']){
    assert.equal(S.discoveryPlan(q)?.id,'matlab-alternative',q+' should be recognized as MATLAB alternative intent');
  }
  const octave=item('gnu-octave/octave','octave','GNU Octave is a MATLAB compatible high-level language for scientific computing and numerical analysis.');
  const matlab=item('mathworks/matlab','matlab','MATLAB is a numerical computing environment.');
  const matlabRank=S.rankLive([octave,matlab],live([octave,matlab]),'替代 MATLAB','smart',['open source MATLAB alternative scientific computing'],doc,{sort:'relevance'});
  assert.ok(matlabRank.some(x=>x.item.id===octave.id),'a documented MATLAB-compatible alternative should remain');
  assert.ok(!matlabRank.some(x=>x.item.id===matlab.id),'the product being replaced must not appear as its own alternative');
  const genericScientific=item('acme/science-suite','science-suite','Scientific computing environment with numerical analysis, matrix computation and scientific plotting.');
  const strictMatlab=S.rankLive([octave,genericScientific],live([octave,genericScientific]),
    'MATLAB 平替','smart',['open source MATLAB alternative scientific computing'],doc,{sort:'relevance'});
  assert.ok(strictMatlab.some(x=>x.item.id===octave.id));
  assert.ok(!strictMatlab.some(x=>x.item.id===genericScientific.id),
    'generic scientific computing evidence alone must not prove MATLAB alternative status');
  const scilab=item('scilab/scilab','scilab','Scilab includes hundreds of mathematical functions. A high-level programming language for engineering and science applications, mathematical operations, data analysis, optimization, statistics, signal processing and 2-D & 3-D visualization.');
  const scilabRank=S.rankLive([scilab],live([scilab]),'MATLAB 平替','smart',
    ['open source MATLAB alternative scientific computing'],doc,{sort:'relevance'});
  assert.ok(scilabRank.some(x=>x.item.id===scilab.id),
    'named scientific-computing alternatives should remain discoverable when their README documents the relevant capabilities');
  const matlabLaneRank=S.rankLive([octave,matlab],live([octave,matlab]),
    'GNU Octave MATLAB compatible scientific computing','smart',[],doc,
    {sort:'relevance',excludeAlternativeTo:'MATLAB'});
  assert.ok(matlabLaneRank.some(x=>x.item.id===octave.id));
  assert.ok(!matlabLaneRank.some(x=>x.item.id===matlab.id),
    'related discovery lane queries must preserve the original alternative target exclusion');

  const videoQuery='长视频剪竖屏高光+字幕';
  const videoPlan=S.discoveryPlan(videoQuery);
  assert.equal(videoPlan.id,'long-video-highlights-vertical');
  assert.match(videoPlan.primaryQuery,/long video.*highlight.*vertical/i);
  assert.match(videoPlan.output,/竖屏高光短视频/);
  const video=item('acme/video-shorts','video-shorts','Long video repurposing with video highlight detection, automatic vertical video reframing and subtitle generation.');
  const videoRank=S.rankLive([video,unrelated],live([video,unrelated]),videoQuery,'smart',['long video highlight clips vertical video subtitles'],doc,{sort:'relevance'});
  assert.ok(videoRank.some(x=>x.item.id===video.id&&x.tier<5));
  assert.ok(!videoRank.some(x=>x.item.id===unrelated.id));
  const verticalOnly=item('acme/vertical-only','vertical-only','Automatic vertical video reframing and subtitle generation for uploaded clips.');
  const strictVideo=S.rankLive([video,verticalOnly],live([video,verticalOnly]),videoQuery,'smart',
    ['long video highlight clips vertical video subtitles'],doc,{sort:'relevance'});
  assert.ok(strictVideo.some(x=>x.item.id===video.id));
  assert.ok(!strictVideo.some(x=>x.item.id===verticalOnly.id),
    'vertical reframing and subtitles alone must not prove long-video highlight extraction');
  assert.equal(S.discoveryPlan('把播客剪成短视频并加字幕')?.id,'long-video-highlights-vertical');
  assert.notEqual(S.discoveryPlan('播客剪辑软件')?.id,'long-video-highlights-vertical',
    'generic podcast editing must not be conflated with podcast-to-shorts');
  assert.notEqual(S.discoveryPlan('长视频剪辑软件')?.id,'long-video-highlights-vertical',
    'generic long-video editing must not be conflated with highlight-to-shorts');
  assert.equal(S.discoveryPlan('long video to short videos')?.id,'long-video-highlights-vertical');
  const podcast=item('acme/podcast-shorts','podcast-shorts','Podcast to shorts repurposing with automatic clip generation, vertical video reframing and subtitles.');
  const podcastRank=S.rankLive([podcast],live([podcast]),'把播客剪成短视频并加字幕','smart',
    ['long video highlight clips vertical video subtitles'],doc,{sort:'relevance'});
  assert.ok(podcastRank.some(x=>x.item.id===podcast.id),
    'podcast-to-shorts projects with explicit clip-generation evidence should be discoverable');
  const whisper=item('openai/whisper','whisper','Multilingual speech recognition model for transcription and translation.');
  const whisperX=item('m-bain/whisperX','whisperX','Automatic speech recognition with word-level timestamps and speaker diarization.');
  const videoEditor=item('acme/video-editor','video-editor','Video editing software with timeline, effects and transitions.');
  const subtitleRank=S.rankLive([whisper,whisperX,videoEditor],live([whisper,whisperX,videoEditor]),
    '只要字幕，不要剪辑','smart',[],doc,{sort:'relevance'});
  assert.ok(subtitleRank.some(x=>x.item.id===whisper.id));
  assert.ok(subtitleRank.some(x=>x.item.id===whisperX.id));
  assert.ok(!subtitleRank.some(x=>x.item.id===videoEditor.id),
    'subtitle-only intent must not surface a generic video editor');

  const official=item('upstream/rnote','rnote','The official Rnote application.',{fork:false,stargazers_count:80});
  const fork=item('someone/rnote','rnote','A fork of Rnote with extra changes.',{fork:true,stargazers_count:50000});
  const nameRank=S.rankLive([fork,official],live([fork,official]),'Rnote','name',[],doc,{sort:'stars'});
  assert.equal(nameRank[0].item.id,official.id,'the upstream repository must rank ahead of a higher-star fork');

  const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8').replace(/\r\n/g,'\n');
  const selectStart=app.indexOf('function select('),selectEnd=app.indexOf('function usefulCardText',selectStart);
  assert.ok(selectStart>=0&&selectEnd>selectStart);
  const selectSource=app.slice(selectStart,selectEnd);
  assert.match(selectSource,/return ranked\.map\(r=>r\.item\);/);
  assert.doesNotMatch(selectSource,/rows\.filter\(x=>!rankedIds\.has/,'unranked live results must not be appended after relevance ranking');

  const requests=[];
  const api=Api.create({plans:{},wait:async()=>{},read:()=>null,write:()=>{},fetcher:async(raw)=>{
    const url=new URL(raw);requests.push(url);
    return new Response(JSON.stringify({total_count:1,items:[{
      id:7,full_name:'upstream/rnote',html_url:'https://github.com/upstream/rnote',private:false,fork:false,
      stargazers_count:80,forks_count:10,description:'Rnote official application',topics:[]
    }]}));
  }});
  const response=await api.request('/api/search',{body:JSON.stringify({query:'Rnote',page:1,name:true,force:true})});
  const result=await response.json();
  assert.equal(requests[0].searchParams.get('q'),'Rnote in:name');
  assert.doesNotMatch(requests[0].searchParams.get('q'),/fork:false|fork:true|fork:only/,
    'name search should rely on GitHub default fork exclusion rather than an undocumented qualifier');
  assert.equal(result.items[0].fork,false,'API normalization must retain fork metadata');

  const readmeRequests=[];
  const readmeText='## Features\n- Supports a download queue and resumes interrupted downloads.\n- Provides multi-connection downloads.';
  const detailApi=Api.create({plans:{},media:false,wait:async()=>{},read:()=>null,write:()=>{},fetcher:async(raw)=>{
    const url=new URL(raw);readmeRequests.push(url.pathname);
    if(url.pathname==='/search/repositories')return new Response(JSON.stringify({total_count:1,items:[{
      id:8,full_name:'org/download-manager',html_url:'https://github.com/org/download-manager',
      private:false,fork:false,stargazers_count:40,forks_count:4,
      description:'Open source download manager',topics:[]
    }]}));
    if(url.pathname==='/repos/org/download-manager/readme')return new Response(JSON.stringify({
      path:'README.md',content:Buffer.from(readmeText,'utf8').toString('base64')
    }));
    throw new Error('unexpected GitHub path '+url.pathname);
  }});
  await detailApi.request('/api/search',{body:JSON.stringify({query:'download manager',page:1,force:true})});
  const firstDetail=await detailApi.request('/api/details',{body:JSON.stringify({repo:'org/download-manager'})});
  const secondDetail=await detailApi.request('/api/details',{body:JSON.stringify({repo:'org/download-manager'})});
  assert.ok((await firstDetail.json()).item.features.length>0,'README feature bullets should be extracted');
  assert.ok((await secondDetail.json()).item.features.length>0,'cached README evidence should remain available');
  assert.equal(readmeRequests.filter(x=>x==='/repos/org/download-manager/readme').length,1,
    'recent README evidence should not consume another Core API request');

  console.log('PASS: unverified results default-hidden; negative download constraints; subtitle-only intent; multi-query recall; README evidence cache; upstream-first name search.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
