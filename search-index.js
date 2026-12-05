/* Offline bilingual concept matching, evidence-ranked retrieval, relevance-tier sorting.
 * No network, external model, or fabricated project metadata. */
(function(root){'use strict';
const clean=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/^https?:\/\/github\.com\//,'').replace(/\.git$/,'').replace(/\/$/,'');
const norm=s=>clean(s).replace(/[^a-z0-9]/g,'');
function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let next=[i];for(let j=1;j<=b.length;j++)next.push(Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]!==b[j-1])));row=next;}return row[b.length];}
function nameScore(query,name){let q=clean(query),f=clean(name),s=f.split('/').pop(),n=norm(q),sn=norm(s);if(/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(q))return q===f?100:0;if(!n)return q===f?100:0;if(q===f||q===s)return 100;if(/[\u3400-\u9fff]/.test(q))return 0;if(n===norm(f)||n===sn)return 95;if(sn.startsWith(n)&&n.length>=2)return 82;if((f.includes(q)||sn.includes(n))&&n.length>=3)return 68;if(n.length>=4&&n.length<=80&&sn.length<=100){let d=distance(n,sn);if(d===2&&n.length===sn.length){for(let i=0;i<n.length-1;i++){if(n.slice(0,i)+n[i+1]+n[i]+n.slice(i+2)===sn){d=1;break;}}}if(d<=2&&d/Math.max(n.length,sn.length)<=.25)return 60-d*8;}return 0;}
// Synonyms denote the same or closely related task, not every technology in the field.
// Related directions are separate groups; they cannot satisfy a distinct requested concept.
const concepts=[
['地理','GIS','地理信息','地理空间','空间数据','地理数据','地理信息系统','geospatial','geography','spatial data','geographic information system','cartography','qgis','地图','map','maps','mapping'],
['遥感','卫星影像','卫星图像','遥感影像','remote sensing','satellite imagery','raster'],
['三维','3d','three-dimensional','立体','three dimensional'],
['三维地球','地球仪','3d globe','virtual globe','globe','地球渲染'],
['三维重建','摄影测量','航拍测绘','航拍','正射影像','点云','photogrammetry','3d reconstruction','aerial photography','orthophoto','point cloud','照片重建','照片生成三维模型','拍摄照片制作','航拍照片','航拍图像'],
['无人机','飞行器','无人驾驶飞行器','drone','uav','unmanned aerial vehicle'],
['飞控','飞行控制','flight controller','autopilot','flight control'],
['机器人','机械臂','robot','robotics','robot arm'],
['水下机器人','水下无人机','rov','auv','underwater robot','underwater vehicle'],
['地图制作','制图','专题地图','map making','cartography'],
['离线地图','离线导航','无网地图','offline maps','offline map','offline navigation'],
['城市道路','城市路网','道路网络','街道网络','路网','street network','road network','openstreetmap'],
['空间分析','空间统计','空间运算','地理分析','空间数据分析','地理空间分析','spatial analysis','spatial statistics','spatial geometry','geospatial analysis'],
['机械设计','参数化建模','零件设计','机械建模','cad','parametric modeling','mechanical design','computer aided design'],
['仿真','模拟','simulation','simulator','simulate'],
['论文','学术论文','科研论文','文献','academic paper','research paper','scholarly article','paper review','literature'],
['文献检索','找论文','文献搜索','literature search','paper search','scholarly search'],
['文档','办公文件','documents','document','office files'],
['文档转换','格式转换','文件格式转换','转换文件','转markdown','document conversion','file conversion','convert documents','markdown conversion','markitdown'],
['pdf','pdf文件','pdf document'],
['文字识别','光学字符识别','ocr','optical character recognition'],
['科研绘图','科学绘图','图表','数据可视化','可视化','scientific visualization','data visualization','plotting','charts','visualization'],
['流程图','图解','架构图','示意图','flowchart','diagram','diagrams'],
['长视频转短视频','长视频剪成短视频','长视频剪为短视频','长视频变短视频','剪成短视频','剪短视频','long video to short video','long videos into short clips','video repurposing'],
['视频剪辑','自动剪辑','短视频剪辑','video editing','video clipping','video editor','视频切片'],
['定时任务','定时工作流','任务调度','定时执行','scheduled tasks','scheduled workflows','cron workflow','cron workflows','job scheduling'],
['kubernetes','k8s'],
['字幕','自动字幕','语音转文字','subtitles','captions','transcription','speech to text'],
['录屏','屏幕录制','电脑录制','屏幕录像','screen recording','screen recorder','screencast','录制电脑屏幕','录制屏幕','录制电脑的屏幕','录电脑屏幕','录屏幕'],
['直播','live streaming','livestream','broadcasting'],
['视频','video','videos'],
['图像生成','图片生成','文生图','ai绘画','image generation','text to image','diffusion','stable diffusion'],
['目标检测','物体识别','计算机视觉','object detection','computer vision','yolo'],
['多ai协作','多智能体','多agent','多ai','multi-agent','multi agent','multiagent','agent orchestration'],
['智能体','agent','agents','ai agent','智能代理'],
['技能','技能包','skill','skills','agent skill','agent skills','skill.md'],
['技能开发','创建技能','生成skill','skill creator','skill-creator','create skills','创建skill'],
['测试驱动开发','测试驱动','tdd','test driven development','test-driven development'],
['代码审查','代码评审','code review','review code'],
['调试','排查错误','debug','debugging','troubleshooting'],
['工作流','流程自动化','自动化流程','workflow','workflows','workflow automation'],
['自动化','automation','automate'],
['mcp','model context protocol','模型上下文协议'],
['知识管理','知识库','个人知识库','知识整理','管理知识','管理自己的知识库','knowledge base','knowledge management','personal knowledge management','pkm'],
['笔记','记笔记','notes','note taking','note-taking'],
['白板','whiteboard','whiteboards'],
['网页开发','网站开发','网页编程','web development','frontend','web app'],
['游戏开发','做游戏','游戏引擎','game development','game engine'],
['游戏','game','games'],
['天文','星空','星图','天象','天文馆','astronomy','planetarium','night sky','stargazing'],
['物理模拟','落沙','物理沙盒','physics simulation','falling sand','physics sandbox'],
['大模型','语言模型','llm','language model','large language model'],
['模型训练','训练模型','model training','train models','training models'],
['模型推理','推理部署','inference','model deployment'],
['数据集','dataset','datasets','benchmark dataset'],
['文件传输','传文件','局域网快传','file transfer','file sharing','localsend','airdrop'],
['局域网','同一网络','local network','lan'],
['启动器','应用启动器','launcher','spotlight launcher'],
['文件搜索','快速搜索文件','file search','desktop search'],
['文本编辑','文本编辑器','text editor','text editing'],
['语音识别','speech recognition','automatic speech recognition','asr'],
['音频编辑','音频处理','audio editing','audio processing'],
['文件同步','自动同步文件','同步文件','跨设备同步','file synchronization','file sync','continuous file synchronization'],
['网络存储','nas','network attached storage'],
['批量重命名','批量改文件名','重命名文件','批量修改文件名','批量重命名文件','batch rename','bulk rename','powerrename'],
['滚动截图','长截图','网页长截图','截取滚动网页','scrolling screenshot','scrolling capture'],
['窗口布局','窗口排版','窗口排列','window layout','window tiling','fancyzones'],
['照片去重','重复照片','照片重复检测','摄影照片重复检测','检测重复照片','duplicate photos','photo deduplication'],
['备份','数据备份','backup','data backup'],
['图像识别','图像分类','image recognition','image classification'],
['图像分割','图像抠图','image segmentation','image matting'],
['医学影像','医疗图像','medical imaging','medical image'],
['财务记账','个人记账','expense tracker','personal finance','accounting'],
['电子书','阅读器','ebook','ebook reader','e-book'],
['思维导图','mind map','mind mapping'],
['翻译','机器翻译','translation','machine translation'],
['数据清洗','data cleaning','data preprocessing'],
['表格提取','表格识别','table extraction','table recognition'],
['数据库','database','databases'],
['网络爬虫','网页抓取','web scraping','web crawler'],
['科学计算','scientific computing','numerical analysis'],
['相册管理','照片管理','photo management','photo library'],
['时间管理','任务管理','task management','todo list','time management'],
['日历','calendar','calendar app'],
['文本摘要','文档摘要','text summarization','summarization'],
['语音合成','文字转语音','text to speech','speech synthesis','tts'],
['自然语言处理','nlp','natural language processing'],
['远程桌面','远程控制','remote desktop','remote control','rustdesk'],
['视频下载','音视频下载','video downloader','yt-dlp','youtube-dl'],
['浏览器自动化','网页自动化','browser automation','browser agent','playwright'],
['包管理','依赖管理','package manager','package management'],
['密码管理','密码库','password manager','password vault'],
['截图','屏幕截图','screenshot','screen capture'],
['压缩文件','解压缩','archive extraction','file compression'],
['系统监控','资源监控','system monitor','resource monitoring'],
['终端','命令行','terminal','command-line','cli','console'],
['服务器','反向代理','负载均衡','reverse proxy','load balancing','web server'],
['接口','api','application programming interface'],
['数学建模','数值计算','scientific computing','mathematical modeling','numerical computing'],
['优化算法','优化求解','optimization','optimizer'],
['编程','代码','programming','coding','software development'],
['趣味','好玩','创意','有趣','funny','creative','interactive art'],
];
// Additional concepts frequently expressed in informal Chinese search requests.
concepts.push(
 ['像素艺术','像素风','像素画','像素美术','pixel art','pixel-art','sprite art','sprite animation'],
 ['独立游戏','独立游戏开发','indie game','indie games'],
 ['黑洞','黑洞模拟','black hole','black holes'],
 ['科幻作品','科幻','science fiction','sci-fi'],
 ['互动小说','视觉小说','interactive fiction','visual novel'],
 ['本地AI绘图','本地AI画图','AI绘图','AI画图','本地图片生成','local image generation','offline image generation','stable diffusion','comfyui'],
 ['本地大模型对话','本地AI对话','离线AI对话','local llm','offline llm','ollama','llama.cpp','open-webui'],
 ['Minecraft','我的世界','minecraft'],
 ['流浪地球','the wandering earth','wandering earth'],
 ['星际穿越','interstellar'],
 ['黑神话悟空','黑神话：悟空','black myth wukong'],
 ['长视频','长播客视频','长视频素材','long video','podcast video'],
 ['电脑屏幕','屏幕录制对象','computer screen'],
 ['老照片','旧照片','模糊照片','old photo','old photos'],
 ['Figma','figma'],
 ['录音','录音文件','audio recording','voice recording'],
 ['3D打印','3d printing','3d printer'],
 ['数学动画','数学可视化','math animation','math visualization'],
 ['航拍照片','航拍影像','aerial photos'],
 ['LaTeX','latex'],
 ['数据库ER图','ER图','database ERD','entity relationship diagram'],
 ['科学计算笔记本','科学笔记本','scientific notebook','jupyter notebook'],
 ['鸟鸣','鸟鸣声','birdsong','bird calls'],
 ['气象数据','气象观测','weather data','meteorological data'],
 ['PDF扫描件','扫描PDF','scanned pdf'],
 ['电子书','电子书阅读','ebook','ebook reader'],
 ['密码与隐私','密码隐私','password privacy','privacy security'],
 ['家庭预算','家庭记账','budget tracking','personal budgeting'],
 ['浏览器工具','网页工具','web tools','browser utilities'],
 ['截图与剪贴板','剪贴板历史','screenshot clipboard','clipboard history'],
 ['U盘启动盘','启动U盘','bootable usb','usb boot drive'],
 ['体素沙盒','voxel sandbox','voxel game'],
 ['二维横版游戏','横版小游戏','2d platformer','side scrolling game'],
 ['终端字符动画','字符动画','终端彩蛋','命令行彩蛋','ASCII动画','ASCII字符动画','terminal animation','terminal easter eggs','terminal toys','CLI easter eggs','ascii art','matrix rain'],
 ['宇宙星空','星空探索','universe exploration','astronomy exploration'],
 ['代码编曲','现场编曲','编程音乐','音乐实验','程序化音乐','live coding music','algorithmic music','live coding'],
 ['动态桌面壁纸','动态壁纸','animated wallpaper','live wallpaper'],
 ['非线性视频剪辑','nonlinear video editing','non-linear video editor'],
 ['语音转文字','录音转文字','speech to text','transcription'],
 ['视频转码','video transcoding','video conversion'],
 ['科研可视化','科学可视化','scientific visualization','data visualization'],
 ['GIS路网分析','城市路网分析','road network analysis','gis network analysis'],
 ['文档排版','文档类型排版','document typesetting','latex typesetting'],
 ['图表绘制','图表设计','chart drawing','diagram drawing'],
 ['自然科学分析','鸟鸣分析','bioacoustics','birdsong analysis'],
 ['手写批注','PDF手写批注','handwritten annotation','pdf handwriting'],
 ['个人阅读','个人电子阅读','personal reading','rss reader'],
 ['化学与生物信息','化学信息学','生物信息学','cheminformatics','bioinformatics'],
 ['离线导航','offline navigation'],
 ['隐私安全','隐私保护','privacy security'],
 ['相册备份','照片备份','私有照片备份','家庭照片备份','自托管相册','photo backup','photo cloud backup','self hosted photo backup','self-hosted photo backup','photo backup server','private photo cloud'],
 ['家庭预算记账','家庭记账','budget tracking'],
 ['免安装网页工具','浏览器免安装工具','portable web tools'],
 ['桌面效率','桌面效率工具','desktop productivity'],
 ['启动盘制作','U盘启动盘制作','bootable drive creator','multiboot usb'],
 ['游戏模组开发','Lua模组开发','game modding','game mod'],
 ['游戏开发','游戏引擎','game development','game engine','游戏引擎工具','引擎'],
 ['图像超分','高清放大','图片放大','image upscaling','super resolution'],
 ['界面原型','UI原型','界面设计','UI prototyping','interface design'],
 ['录音转成文字','录音转文字','speech to text','audio transcription'],
 ['打印切片','3D打印切片','3d printer slicer','slicer'],
 ['视频转码','video transcoding','video conversion'],
 ['科研可视化','科学可视化','scientific visualization'],
 ['GIS分析','地理信息分析','GIS analysis','geospatial analysis'],
 ['文档排版','LaTeX排版','document typesetting','latex typesetting'],
 ['图表绘制','流程图绘制','diagram drawing','flowchart'],
 ['鸟鸣识别','鸟鸣录音识别','birdsong recognition','bioacoustics'],
 ['手写批注','PDF手写批注','handwritten annotation','pdf handwriting'],
 ['个人阅读','电子书阅读','RSS阅读','personal reading','rss reader'],
 ['文档转换','PDF转Markdown','scanned document conversion'],
 ['化学与生物信息','生物信息学','cheminformatics','bioinformatics'],
 ['离线导航','offline navigation'],
 ['隐私安全','privacy security'],
 ['相册备份','照片备份','photo backup'],
 ['家庭预算记账','家庭记账','budget tracking','personal budgeting'],
 ['免安装网页工具','浏览器免安装工具','web utilities','browser tools'],
 ['桌面效率','桌面效率工具','desktop productivity'],
 ['启动盘制作','U盘启动盘制作','bootable usb creator','multiboot usb'],
 ['终端字符动画','字符动画','终端彩蛋','命令行彩蛋','ASCII动画','ASCII字符动画','terminal animation','terminal easter eggs','terminal toys','CLI easter eggs','ascii art','matrix rain'],
 ['天文探索','宇宙探索','astronomy exploration','universe exploration'],
 ['音乐创作','程序化音乐','music composition','live coding music'],
 ['动态桌面壁纸','动态壁纸','animated wallpaper','live wallpaper'],
 ['非线性视频剪辑','nonlinear video editing','non-linear video editor'],
 ['长视频转短视频','长播客视频剪辑','long video repurposing','podcast clips']
);
const noise=/管理自己|我自己的|自己的|帮我找|能把|能将|把|将|制作|绘制|做|画|我想要|我想|我需要|想用|想在|想给|想找|想看|想玩|有没有|能不能|可以帮我|帮我|请帮我|什么软件|什么工具|的软件|的工具|的项目|的软件|用来|用于|能够|可以|实现|支持|查找|寻找|找一个|找个|一下|一个|一些|相关的|有关的|这种|那种|如何|怎么|进行|做一个|做个|搞|整|弄|推荐|项目|软件|工具|功能|平台|开源|免费|最好|使用|相关|我|个|找|查|跑|的方式|方式|好玩的|好玩|点|里|或|并|的|了|吗|呢|啊|和|及|与|或者|并且/g;
const generic=new Set(['分析','处理','数据','生成','开发','研究','管理','设计','编辑','转换','功能','输出','输入','系统','应用','模型','科研','analysis','data','processing','generate','development','management','design','model','system','research','convert','ai']);
const stop=new Set('a an the and to of for in on is are with by from or how can i want need find tool tools software app apps project projects open source free github use using support supports create make help'.split(' '));
function canon(s){return clean(s).replace(/[\u2010-\u2015_-]+/g,' ').replace(/\s+/g,' ').trim()}
function tokens(s){s=canon(s);let a=(s.match(/[a-z0-9][a-z0-9.+#]*/g)||[]).filter(t=>!stop.has(t));for(let c of s.match(/[\u3400-\u9fff]+/g)||[]){for(let i=0;i<c.length-1;i++)a.push(c.slice(i,i+2));}return a;}
function contains(text,term){term=canon(term);if(!term)return false;if(/[\u3400-\u9fff]/.test(term))return text.includes(term);let pattern=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(?:^|[^a-z0-9])'+pattern+'(?:$|[^a-z0-9])','i').test(text);}
// Convert natural-language requests into a compact intent before ranking.
const intentFillers=/(?:我想(?:要|在|用|给|做|找|看|玩|搞)?|我准备(?:要|想)?|我打算|我希望|就是|请问|请帮我|帮我|麻烦|请你|给我|想用|想在|想给|想找|想看|想玩|想做|想要|需要|有没有|有无|能不能|可不可以|想(?=免费|开源|替代|要|做|找|用|在|给|玩|看)|能(?=\s|在|局域网|传|用|离线|本地|打开)|能在|就能|能够|周末|今天|明天|现在|目前|最近|平时|每天|打开|做一个|做个|做点|搞一个|搞点|搞|整一个|整点|整|弄一个|弄个|弄|找一个|找个|找一些|找点|玩|好玩的|制作|创作|开发|搭建|运行|使用|用来|用于|实现|做|找|查|跑|给|把|将|工具|软件|个|一下|啥的|什么的|这种|那种|一个|一些)/g;
const functionalIntentKeys=new Set(['长视频转短视频','视频剪辑','游戏开发','游戏','游戏模组开发','物理模拟','文件传输','文字识别','图像生成','本地AI绘图','本地大模型对话','科研绘图','录屏','文档转换','文献检索','离线地图','科学计算','音频编辑','语音识别','备份','财务记账','密码管理','远程桌面','网络爬虫','数据库','流程图','高清放大','界面原型','录音转成文字','打印切片','视频转码','转码','科研可视化','三维重建','GIS分析','文档排版','图表绘制','自然科学分析','鸟鸣识别','手写批注','个人阅读','化学与生物信息','离线导航','隐私安全','相册备份','家庭预算记账','免安装网页工具','桌面效率','启动盘制作','终端字符动画','天文探索','音乐创作','动态桌面壁纸','非线性视频剪辑','语音转文字','游戏开发','游戏模组开发','终端字符动画','代码编曲']);
const constraintRules=[
 {key:'免费',re:/(?:免费|不花钱|不要付费|不付费|免付费|不要(?:开|买)?(?:云端)?会员|不想买会员|\bfree(?:ware)?\b)/i,aliases:['free','freeware','no-cost']},
 {key:'开源',re:/(?:开源|源码开放|开放源代码|\bopen[- ]source\b)/i,aliases:['open source','open-source']},
 {key:'离线',re:/(?:离线|无网|断网|\boffline\b)/i,aliases:['offline','no internet']},
 {key:'本地',re:/(?:本地|自己电脑|本机|自托管|家里搭|局域网|\blocal\b|\bself-hosted\b)/i,aliases:['local','self-hosted']},
 {key:'免登录',re:/(?:免登录|不用登录|无需登录|免注册|无需注册)/i,aliases:['no login','no account']},
 {key:'免安装',re:/(?:免安装|不用安装|无需安装|不用装软件)/i,aliases:['portable','no install']},
 {key:'浏览器',re:/(?:浏览器|网页直接|打开网页|web browser)/i,aliases:['web','browser']},
 {key:'Windows',re:/(?:\bwindows\b|\bwin\b|Windows系统)/i,aliases:['windows']},
 {key:'macOS',re:/(?:\bmacos\b|\bmac\b)/i,aliases:['macos']},
 {key:'Linux',re:/(?:\blinux\b)/i,aliases:['linux']},
 {key:'中文',re:/(?:中文|简体中文|繁体中文|汉化)/i,aliases:['chinese','中文']},
 {key:'无广告',re:/(?:无广告|没有广告|不要广告)/i,aliases:['no ads','ad-free']},
 {key:'跨平台',re:/(?:跨平台|多平台|cross[- ]platform)/i,aliases:['cross platform','cross-platform']}
];
const exclusionRules=[
 {key:'video-downloader',re:/(?:不要|不需要|不想要|不想用|排除|避免|不含|不包括|别要|without|exclude|excluding|not|no).{0,12}(?:视频下载器|视频下载工具|youtube downloader|video downloader)(?:.{0,8}(?:或|和|以及|、|or|and).{0,6}(?:BT\s*客户端|BT\s*下载客户端|torrent client|bittorrent client))?/i},
 {key:'torrent-client',re:/(?:不要|不需要|不想要|不想用|排除|避免|不含|不包括|别要|without|exclude|excluding|not|no).{0,12}(?:BT\s*客户端|BT\s*下载客户端|种子客户端|磁力链接客户端|torrent client|bittorrent client)/i},
 {key:'video-editing',re:/(?:不要|不需要|不想要|不想用|排除|避免|不含|不包括|别要|without|exclude|excluding|not|no).{0,10}(?:视频剪辑|剪辑|video editing|video editor)/i}
];
function extractConstraints(raw){const text=String(raw||'');return constraintRules.filter(x=>x.re.test(text)).map(x=>x.key);}
function extractExclusions(raw){const text=String(raw||'');return exclusionRules.filter(x=>x.re.test(text)).map(x=>x.key);}
function stripConstraints(text){let out=String(text||'');for(const c of constraintRules)out=out.replace(c.re,' ');for(const x of exclusionRules)out=out.replace(x.re,' ');return out.replace(/(?:不要|不想|不需要|无需|不用)(?:开|买|付费)?(?:云端)?会员/g,' ');}
function cleanIntentText(text){let out=String(text||'');out=stripConstraints(out).replace(intentFillers,' ').replace(/[《》「」『』“”"'`，。！？；,.!?;、了呢吧啊嘛]/g,' ').replace(/\s+/g,' ').trim();out=out.replace(/^\s*用(?=\s|[\u3400-\u9fffA-Za-z0-9])/,' ').replace(/^想(?=\s|替代|做|找|用|在|给|玩|看)/,' ').replace(/^(?:的|了|呢|吧|啊|嘛)+/,' ').replace(/(^|\s)(?:的|了|呢|吧|啊|嘛)(?=\s|$)/g,' ');return out.replace(/\s+/g,' ').trim();}
function isSentenceQuery(raw){return /[，。！？；,.!?;]|我想|我准备|我打算|想用|想在|想给|想找|想做|想玩|想看|帮我|请问|需要|有没有|能不能|做个|做一个|搞|整|弄|离线|本地|免费|开源|跨平台|多平台|家里|搭建|部署|家庭影院|照片备份|批量转码|现场编曲|字符动画/i.test(raw);}
function extractIntent(query){
 const raw=canon(query),sentence=isSentenceQuery(raw),constraints=extractConstraints(raw),core=cleanIntentText(raw);
 const structured=discoveryPlan(query);
 const terms=[],weightedTerms=[],matchedConceptAliases=[];
 const add=(term,weight=1)=>{term=String(term||'').trim();if(term.length<2||terms.includes(term))return;terms.push(term);weightedTerms.push({term,weight});};
 if(structured){
  const subjectAliases=[...new Set([structured.subjectTerm,...(structured.subjectAliases||[])])];
  const intentAliases=[...new Set([...(structured.intentAliases||[]),structured.intentTerm])];
  add(subjectAliases[0],3);
  add(intentAliases[0],2);
  for(const a of subjectAliases.slice(1,3))add(a,3);
  for(const a of intentAliases.slice(1,3))add(a,2);
  for(const a of (structured.modalityAliases||structured.modalityTerms||[]).slice(0,2))add(a,1.2);
 }
 let residual=core,matchedConcepts=[];
 if(structured){
  for(const a of [...(structured.subjectAliases||[]),...(structured.intentAliases||[]),...(structured.modalityAliases||[])])if(a)residual=residual.replace(new RegExp(String(a).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'ig'),' ');
 }
 // Match the longest dictionary phrase first. This prevents a broad alias such as “游戏”
 // from consuming the tail of a more specific subject such as “二维横版小游戏”.
 const conceptAliases=concepts.flatMap((group,i)=>group.map(alias=>({i,alias:canon(alias)}))).sort((a,b)=>b.alias.length-a.alias.length);
 const matchedGroups=new Set();
 for(const entry of conceptAliases){const group=concepts[entry.i],a=entry.alias;if(!a||matchedGroups.has(entry.i)||!contains(residual,a))continue;matchedGroups.add(entry.i);matchedConcepts.push(group[0]);matchedConceptAliases.push({key:group[0],alias:a});for(const alias of group){const v=canon(alias);if(v)residual=residual.replaceAll(v,' ');}}
 const taskConcept=matchedConcepts.find(x=>functionalIntentKeys.has(x))||'';
 const subjectConcept=matchedConcepts.find(x=>!functionalIntentKeys.has(x))||'';
 const subjectInput=matchedConceptAliases.find(x=>x.key===subjectConcept)?.alias||subjectConcept;const intentInput=matchedConceptAliases.find(x=>x.key===taskConcept)?.alias||taskConcept;
 if(!structured){if(subjectConcept)add(subjectInput,3);if(taskConcept)add(intentInput,2);}
 for(const key of matchedConcepts){if(key!==subjectConcept&&key!==taskConcept)add(key,1.1);}
 residual=cleanIntentText(residual).replace(noise,' ').replace(/\s+/g,' ').trim();
 for(const part of residual.match(/[\u3400-\u9fff]{2,}|[a-z0-9][a-z0-9.+#-]*/g)||[]){
  if(stop.has(part)||generic.has(part)||terms.includes(part))continue;
  add(part,0.8);
 }
 // Preserve a compact, meaningful subject span when no dictionary entry covers it.
 if(!terms.length&&core){const chunks=core.match(/[\u3400-\u9fff]{2,}|[a-z0-9][a-z0-9.+#-]*/g)||[];for(const c of chunks.slice(0,3))if(!stop.has(c)&&!generic.has(c))add(c,0.8);}
 const inferredIntent=taskConcept==='游戏'?( /(?:想玩|玩.*游戏|经营策略|即时战略)/.test(raw)?'游戏探索':'游戏开发'):taskConcept==='界面原型'?'界面设计与原型':taskConcept==='录屏'?'屏幕录制':taskConcept==='长视频转短视频'?'长视频转短视频':taskConcept;
 return {raw,core,terms:terms.slice(0,10),weightedTerms:weightedTerms.slice(0,10),isSentence:sentence,confidence:structured?0.95:terms.length?Math.min(0.85,terms.length/4):0,subject:structured?.subject||subjectConcept||'',intent:structured?.intent||inferredIntent||'',subjectKey:structured?structured.subjectTerm:subjectConcept,intentKey:structured?structured.intentTerm:taskConcept,subjectInput:structured?.subjectTerm||subjectInput,intentInput:structured?.intentTerm||intentInput,weights:structured?.weights||((subjectConcept||taskConcept)?{subject:3,intent:2,modality:1.2}:null),constraints,structured:!!structured};
}
function queryPlan(query,extraTerms=[]){
 const intent=extractIntent(query),q=canon(query),groups=[],structured=discoveryPlan(query);
 const addGroup=g=>{if(!groups.some(x=>x.key===g.key))groups.push(g);};
 if(structured){
  const subjectAliases=[...new Set(structured.subjectAliases||[structured.subjectTerm||structured.subject])];
  const intentAliases=[...new Set(structured.intentAliases||[])];
  const modalityAliases=[...new Set(structured.modalityAliases||[])];
  addGroup({key:subjectAliases[0]||structured.subjectTerm||structured.subject,input:subjectAliases[0]||structured.subjectTerm||structured.subject,aliases:subjectAliases,known:true,weight:3,slot:'subject'});
  if(intentAliases.length)addGroup({key:intentAliases[0],input:intentAliases[0],aliases:intentAliases,known:true,weight:2,slot:'intent'});
  if(modalityAliases.length)addGroup({key:modalityAliases[0],input:modalityAliases[0],aliases:modalityAliases,known:true,weight:1.2,slot:'modality'});
 } else {
  const subjectGroup=intent.subjectKey?concepts.find(g=>g[0]===intent.subjectKey):null;
  const intentGroup=intent.intentKey?concepts.find(g=>g[0]===intent.intentKey):null;
  if(subjectGroup)addGroup({key:'主题:'+intent.subject,input:intent.subjectInput||subjectGroup[0],aliases:subjectGroup.map(canon),known:true,weight:3,slot:'subject'});
  if(intentGroup)addGroup({key:'意图:'+intent.intent,input:intent.intentInput||intentGroup[0],aliases:intentGroup.map(canon),known:true,weight:2,slot:'intent'});
 }
 let rest=cleanIntentText((intent.isSentence||structured)?intent.core:q).replace(/(医学影像|医疗图像)分割/g,'$1 图像分割');
 if(structured){for(const a of [...(structured.subjectAliases||[]),...(structured.intentAliases||[]),...(structured.modalityAliases||[])])if(a)rest=rest.replace(new RegExp(String(a).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'ig'),' ');}
 let aliases=[];concepts.forEach((g,i)=>g.forEach(a=>aliases.push({i,a:canon(a)})));aliases.sort((a,b)=>b.a.length-a.a.length);let used=new Set();if(!structured){for(const k of [intent.subjectKey,intent.intentKey]){const i=concepts.findIndex(g=>g[0]===k);if(i>=0)used.add(i);}}
 for(let {i,a} of aliases){if(contains(rest,a)){if(!used.has(i)){addGroup({key:concepts[i][0],input:a,aliases:concepts[i].map(canon),known:true,weight:1,slot:'concept'});used.add(i);}rest=rest.replaceAll(a,' ');}}
 rest=cleanIntentText(rest).replace(noise,' ');
 for(let chunk of rest.match(/[\u3400-\u9fff]{2,}/g)||[])addGroup({key:chunk,input:chunk,aliases:[chunk],known:false,weight:0.8,slot:'residual'});
 for(let t of rest.match(/[a-z0-9][a-z0-9.+#]*/g)||[])if(!stop.has(t)&&t.length>=2)addGroup({key:t,input:t,aliases:[t],known:false,weight:0.8,slot:'residual'});
 if(!groups.length&&q)groups.push({key:q,input:q,aliases:[q],known:false,weight:1,slot:'query'});
 // Explicit constraints are soft evidence: they boost repositories that document the property,
 // but missing metadata never excludes a candidate or implies that the property is satisfied.
 for(const key of intent.constraints){const c=constraintRules.find(x=>x.key===key);if(c)addGroup({key:'限制:'+key,input:key,aliases:[key,...c.aliases],known:true,weight:0.45,optional:true,slot:'constraint'});}
 let online=[];const add=s=>{s=canon(s);if(s&&/^[a-z0-9][a-z0-9 .+#/-]*$/i.test(s)&&!stop.has(s)&&!online.includes(s))online.push(s);};
 for(let g of groups.filter(x=>!x.optional)){g.aliases.filter(x=>/^[a-z]/.test(x)).slice(0,3).forEach(add);}
 for(const key of intent.constraints){const c=constraintRules.find(x=>x.key===key);c?.aliases.slice(0,1).forEach(add);}
 extraTerms.forEach(add);
 if(/(?:医学影像|医疗图像)分割/.test(q)){online=['medical imaging image segmentation',...online.filter(x=>x!=='medical imaging'&&x!=='image segmentation')];}
 return {groups:groups.slice(0,16),online:online.slice(0,24),query:q,intent};
}
// Smart mode is functional search, even for unfamiliar English terms. Explicit owner/repo is the only exception.
const exactNameQualifier=/(?:官方(?:仓库|项目|版本|版|原版|上游)?|原项目|原仓库|上游仓库|上游项目|不是\s*fork|不要\s*(?:fork|镜像|克隆)|非\s*fork|official\s+(?:repo|repository|project)|upstream\s+(?:repo|repository|project)|original\s+(?:repo|repository|project)|not\s+(?:a\s+)?fork|no\s+mirrors?)/i;
function exactNameQuery(query){
 let q=clean(query);if(/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(q))return q;
 q=q.replace(/(?:官方(?:仓库|项目|版本|版|原版|上游)?|原项目|原仓库|上游仓库|上游项目|不是\s*fork|不要\s*(?:fork|镜像|克隆)|非\s*fork|official|upstream|original|repository|repo|project|fork|mirror|clone|copied|copy|not|no|the|a|an|please|find|search|look|want|need|for|me)/gi,' ');
 const words=(q.match(/[a-z0-9][a-z0-9_.-]*/ig)||[]).filter(Boolean);
 const ignored=new Set(['fork','mirror','mirrors','clone','copied','copy','official','upstream','original','repository','repo','project','source','not','no','the','and','or','please','find','search','look','want','need','for','me','github']);
 const kept=[...new Set(words.filter(x=>!ignored.has(x.toLowerCase())))];
 return kept.filter(word=>!kept.some(other=>other.length>word.length&&other.toLowerCase().includes(word.toLowerCase()))).join(' ').trim();
}
function nameIntent(query,mode='smart'){let q=clean(query);return mode==='name'||/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(q)||(exactNameQualifier.test(q)&&!!exactNameQuery(q));}
function exactName(item,query){const q=exactNameQuery(query)||clean(query);return Math.max(nameScore(q,item.full_name),nameScore(q,item.name))>=95;}
function nameLookup(query){let q=clean(query);if(/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(q))return q;const anchor=exactNameQuery(q);return (anchor||q).replace(/\s+/g,' ')+' in:name';}
function isAlternativeTarget(item,target){const key=norm(target);if(!key)return false;return [item?.name,item?.repo,item?.full_name].some(value=>norm(String(value||'').split('/').pop())===key);}
function primaryUseText(item){return [item?.name,item?.repo,item?.full_name,item?.description,...(item?.topics||[])].filter(Boolean).join(' ').toLowerCase();}
function isPrimaryVideoDownloader(item){const t=primaryUseText(item),generic=/(?:download manager|download accelerator|下载管理器|下载管理)/i.test(t);return !generic&&/(?:yt-dlp|youtube-dl|video downloader|youtube downloader|视频下载器|视频下载工具)/i.test(t);}
function isPrimaryTorrentClient(item){const t=primaryUseText(item),generic=/(?:download manager|download accelerator|下载管理器|下载管理)/i.test(t);return !generic&&/(?:bittorrent client|torrent client|bt client|种子客户端|磁力链接客户端)/i.test(t);}
function metrics(x,field){let v=x[field==='forks'?'forks_count':'stargazers_count'];if(Number.isFinite(v))return v;let raw=x.metrics_snapshot?.[field==='forks'?'forks_display':'stars_display'];let m=String(raw||'').match(/^([0-9.]+)([km]?)$/i);if(m)return Number(m[1])*(m[2].toLowerCase()==='k'?1000:m[2].toLowerCase()==='m'?1000000:1);if(field==='stars'&&Number.isFinite(x.trending_snapshot?.total_stars_displayed))return x.trending_snapshot.total_stars_displayed;return -1;}
// Corpus-aware lexical fallback: rare overlapping Chinese character pairs and English inflections.
// It is intentionally weaker than a documented concept match, not semantic AI.
function stem(t){if(t.length<5)return t;if(t.endsWith('ies')&&t.length>5)return t.slice(0,-3)+'y';if(t.endsWith('ing')&&t.length>6)return t.slice(0,-3);if(t.endsWith('ed')&&t.length>5)return t.slice(0,-2);if(t.endsWith('s')&&!t.endsWith('ss'))return t.slice(0,-1);return t;}
function corpusTokens(text){return new Set(tokens(text).map(t=>/^[a-z]/.test(t)?stem(t):t).filter(t=>!generic.has(t)));}
function cardEvidenceText(item){const c=item.card_content||{},caps=item.capabilities||{},io=c.input_output||caps.input_output||item.input_output||{},alts=c.alternative_to||caps.alternative_to||item.alternative_to||[];const validPair=p=>p&&p.input&&p.output&&p.input!=='unknown'&&p.output!=='unknown';const pairs=Array.isArray(io.pairs)?io.pairs.filter(p=>validPair(p)&&!!(p.evidence_snippet||p.evidence||p.evidence_url||io.status==='verified_from_evidence')):io.status==='verified_from_evidence'&&validPair(io)?[io]:[];const targets=(Array.isArray(alts)?alts:Array.isArray(alts.targets)?alts.targets:[]).filter(a=>a&&typeof a==='object'&&(a.evidence_snippet||a.evidence_url||a.evidence)).map(a=>a.target||a.target_software||'');return [c.summary_zh,c.summary,...(Array.isArray(c.features_zh)?c.features_zh:[]),...(Array.isArray(c.features)?c.features:[]),...pairs.map(p=>`${p.input} ${p.output}`),...targets].filter(v=>typeof v==='string'&&v.trim()&&!/^(?:unknown|暂无可靠)/i.test(v.trim()));}
function corpusEvidence(items,docFor){const documents=new Map(),df=new Map();for(const item of items){let d=docFor(item)||{};const ts=corpusTokens([item.name,item.full_name,item.description,item.raw_intro,d.intro,...(item.features||[]),...(item.raw_features||[]),...cardEvidenceText(item),...(d.lines||[]),...(d.zh||[])].join(' '));documents.set(item.id,ts);for(const t of ts)df.set(t,(df.get(t)||0)+1);}return {documents,weight:t=>Math.log(1+(items.length+1)/((df.get(t)||0)+1)),rare:t=>(df.get(t)||0)<=Math.max(2,Math.ceil(items.length*.25))};}
function weakMatch(group,item,corpus){const ts=[...corpusTokens(group.input)];if(!ts.length)return null;const doc=corpus.documents.get(item.id);if(!doc)return null;let overlap=ts.filter(t=>doc.has(t)),weight=ts.reduce((a,t)=>a+corpus.weight(t),0),matched=overlap.reduce((a,t)=>a+corpus.weight(t),0);if(/^[a-z]/i.test(group.input)){if(ts.length!==1||overlap.length!==1||!corpus.rare(overlap[0]))return null;return {score:.65,terms:overlap};}if(ts.length<3||overlap.length<2||!overlap.some(corpus.rare)||matched/weight<.60)return null;return {score:matched/weight,terms:overlap};}
function rank(items,query,mode,terms=[],docFor=()=>null,options={}){if(!query.trim())return items.map(item=>({item,tier:0,score:0,evidence:[]}));const plan=queryPlan(query,terms),out=[],named=nameIntent(query,mode),explicitRepo=/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(clean(query)),corpus=mode==='name'?null:corpusEvidence(items,docFor);for(const item of items){let r=docFor(item)||{};let nm=canon([item.name,item.full_name,item.repo].join(' ')),topic=canon((item.topics||[]).join(' ')),intro=canon([item.description,r.intro,item.raw_intro].join(' ')),features=canon([...(r.lines||[]),...(r.zh||[]),...(item.features||[]),...(item.raw_features||[]),...cardEvidenceText(item)].join(' '));let fields=[{text:nm,w:5},{text:topic,w:2},{text:intro,w:4},{text:features,w:4}];const nameQuery=exactNameQuery(query)||clean(query);let name=Math.max(nameScore(nameQuery,item.full_name),nameScore(nameQuery,item.name));if(mode==='name'||explicitRepo||named){if(name)out.push({item,tier:name>=95?0:name>=68?1:2,score:name,evidence:[name>=95?'名称完全匹配':name>=68?'名称部分匹配':'名称拼写接近']});continue;}
let hits=0,score=0,weak=0,anchorHits=0,evidence=[],weightedHits=0,requiredWeight=0;const requiredGroups=plan.groups.filter(g=>!g.optional);const subjectRequired=!!plan.intent.structured&&requiredGroups.some(g=>g.slot==='subject');const needsAnchor=subjectRequired||requiredGroups.some(g=>!generic.has(g.key));for(let g of plan.groups){if(!g.optional)requiredWeight+=g.weight||1;let best=0,matched='',fieldCount=0;for(let field of fields){let found=false;for(let a of g.aliases){if(contains(field.text,a)){found=true;let v=field.w+(a===g.input?1:0);if(v>best){best=v;matched=a}}}if(found)fieldCount++;}if(best){if(!g.optional){hits++;weightedHits+=g.weight||1;if(g.slot==='subject'||(!subjectRequired&&!generic.has(g.key)))anchorHits++;}score+=(best+Math.min(1.2,(fieldCount-1)*.4))*(g.weight||1);evidence.push((g.optional?'限制条件匹配：':'')+g.key+(matched===g.key?'':' · '+matched));}else if(!g.known&&!g.optional){let hit=weakMatch(g,item,corpus);if(hit){weak++;weightedHits+=g.weight||1;if(g.slot==='subject'||(!subjectRequired&&!generic.has(g.key)))anchorHits++;score+=hit.score*(g.weight||1);evidence.push('近似词组：'+hit.terms.slice(0,4).join('、'));}}}
let total=requiredGroups.length;if(name>=95){out.push({item,tier:0,score:100,evidence:['名称完全匹配',...evidence]});continue;}if((!hits&&!weak)||(needsAnchor&&!anchorHits))continue;let coverage=hits/Math.max(1,total),weightedCoverage=weightedHits/Math.max(.01,requiredWeight);if(named&&(hits+weak)<Math.max(1,total)){if(name>=68)out.push({item,tier:1,score:name,evidence:['名称部分匹配']});continue;}let effectiveCoverage=plan.intent.weights?weightedCoverage:coverage;let tier=coverage===1?1:effectiveCoverage>=.58?2:effectiveCoverage>=.36?3:hits?4:5;let phrase=plan.query.length>=3&&fields.some(f=>contains(f.text,plan.query))?2:0;let archivePenalty=item.archived?1.8:item.disabled?2.4:0;if(item.archived)evidence.push('仓库已归档 · 可能只读');else if(item.disabled)evidence.push('仓库已停用');out.push({item,tier,score:score+phrase+weak/Math.max(1,total)-archivePenalty,evidence,coverage,weightedCoverage});}
// First order by coverage tier. Anchor score bands to the best remaining result, not pairwise comparator thresholds (which are non-transitive).
const forkBias=(a,b)=>named?(Number(!!a.item.fork)-Number(!!b.item.fork)):0;out.sort((a,b)=>a.tier-b.tier||forkBias(a,b)||b.score-a.score||a.item.full_name.localeCompare(b.item.full_name));let groups=[];for(let x of out){let last=groups.at(-1);if(!last||last[0].tier!==x.tier||last[0].score-x.score>Math.max(.8,last[0].score*.15))groups.push([x]);else last.push(x);}
const sort=options.sort||'stars';let metric=options.metric||metrics;const byDate=(x,key)=>Date.parse(x[key]||'')||-1;let val=x=>sort==='forks'?metric(x,'forks'):sort==='updated'?byDate(x,'pushed_at'):sort==='created'?byDate(x,'created_at'):metric(x,'stars');for(let group of groups)group.sort((a,b)=>forkBias(a,b)||(sort==='relevance'?0:val(b.item)-val(a.item))||b.score-a.score||a.item.full_name.localeCompare(b.item.full_name));return groups.flat();}
function bilingualRank(items,query,mode,terms,docFor,options={},translated=''){const original=rank(items,query,mode,terms,docFor,options);if(nameIntent(query,mode)||original.some(x=>x.tier===0)||!translated||clean(translated)===clean(query))return original;const alternate=rank(items,translated,mode,[],docFor,options);const merged=new Map(original.map(x=>[x.item.id,x]));for(const a of alternate){if(a.tier>2||(a.tier===2&&(a.coverage||0)<.66))continue;const x={...a,tier:Math.min(4,a.tier+1),score:a.score*.8,evidence:['译文匹配：'+translated,...a.evidence]};let old=merged.get(a.item.id);if(!old||x.tier<old.tier)merged.set(a.item.id,x);}const out=[...merged.values()].sort((a,b)=>a.tier-b.tier||b.score-a.score||a.item.full_name.localeCompare(b.item.full_name));const groups=[];for(let x of out){let g=groups.at(-1);if(!g||g[0].tier!==x.tier||g[0].score-x.score>Math.max(.8,g[0].score*.15))groups.push([x]);else g.push(x);}let sort=options.sort||'stars',metric=options.metric||metrics;const val=x=>sort==='forks'?metric(x,'forks'):sort==='updated'?Date.parse(x.pushed_at||'')||-1:sort==='created'?Date.parse(x.created_at||'')||-1:metric(x,'stars');for(let g of groups)g.sort((a,b)=>(sort==='relevance'?0:val(b.item)-val(a.item))||b.score-a.score||a.item.full_name.localeCompare(b.item.full_name));return groups.flat();}
// Genuine sparse word/concept vectors, NOT neural sentence embeddings. Built per candidate pool.
function sparseSimilarity(items,query,terms=[],translated=''){
  const q=String(query),plan=queryPlan(q),weights=new Map(),docs=new Map(),df=new Map();
  function counts(text){let m=new Map();for(let t of corpusTokens(text))m.set(t,1);return m;}
  function add(text,w){for(let t of corpusTokens(text))weights.set(t,Math.max(weights.get(t)||0,w));}
  const intent=extractIntent(q);
  if(intent.weightedTerms?.length){for(const x of intent.weightedTerms)add(x.term,x.weight);}
  else if(intent.isSentence){for(let i=0;i<intent.terms.length;i++)add(intent.terms[i],i===0?2.2:i===1?1.7:1.1);}
  else add(q,2);
  if(translated)add(translated,1.5);
  for(let g of plan.groups)if(g.known){for(let a of g.aliases)add(a,0.8);weights.set('concept:'+g.key,2.4);}
  for(let t of terms.slice(0,5))add(t,0.65);
  for(let x of items){let text=canon([x.name,x.full_name,x.description,x.raw_intro,...(x.topics||[]),...(x.features||[]),...(x.raw_features||[]),...cardEvidenceText(x)].join(' '));let m=counts(text);for(let g of plan.groups)if(g.known&&g.aliases.some(a=>contains(text,a)))m.set('concept:'+g.key,2);docs.set(x.id,m);for(let t of m.keys())df.set(t,(df.get(t)||0)+1);}
  let idf=t=>1+Math.log((1+items.length)/(1+(df.get(t)||0))),qn=Math.sqrt([...weights].reduce((n,[t,w])=>n+(w*idf(t))**2,0));
  return new Map(items.map(x=>{let m=docs.get(x.id),dn=Math.sqrt([...m].reduce((n,[t,w])=>n+(w*idf(t))**2,0)),dot=0;for(let [t,w] of weights)if(m.has(t))dot+=w*m.get(t)*idf(t)**2;return [x.id,qn&&dn?dot/(qn*dn):0]}));
}
// ORDER-007: compound intent rules adapted from Gemini; lexical, not neural embeddings.
const compoundRules=[[["照片|图片|图像|航拍","三维|3d|模型|重建"],["photogrammetry","3d reconstruction"],["photogrammetry","3d-reconstruction","gaussian-splatting","nerf","odm"]],[["三介质|跨介质|水陆|水空|两栖","无人机|飞行器|uav|vtol"],["amphibious drone","amphibious uav"],["amphibious","evtol","uav","drone","autopilot"]],[["三体|三颗恒星","互动|网站|网页|模拟|演示|轨道"],["three body simulation","three body webgl"],["three-body","webgl","threejs","simulation","canvas"]],[["三体|三体二创|三体同人|liu cixin|remembrance of earths past","二创|同人|粉丝创作|创作|游戏|互动|网站|网页|作品|故事|小说|画|视频|动画"],["Liu Cixin","Remembrance of Earths Past","three body fanfiction","three body fan project","three body fan art","three body fan game","three body fan interactive"],["liu-cixin","fanfiction","fan-made","fanart","fan-game","interactive-fiction","creative-writing"]],[["流体|液体","物理|模拟|仿真|网页|互动|webgl|webgpu"],["fluid simulation webgl","webgpu fluid"],["fluid-simulation","webgl","webgpu","physics","glsl"]],[["五线谱|乐谱|吉他谱","排版|打谱|渲染|协作|试听"],["music notation","sheet music editor"],["music-notation","sheet-music","musicxml","musescore","vexflow"]],[["电路|原理图|线路板|面包板","pcb|设计|布线|原型"],["pcb schematic","electronics cad"],["pcb","schematic","electronics","eda","cad","fritzing"]],[["markdown|纯文本|html","ppt|幻灯片|演示"],["markdown slides","markdown presentation"],["presentation","slides","markdown","slidev","reveal","marp"]],[["像素|精灵","画|动画|编辑|帧"],["pixel art editor","sprite animation"],["pixel-art","sprite","animation","aseprite","pixelorama"]],[["天文|星空|夜空|星座|宇宙|行星","馆|星图|可视化|漫游|轨道"],["astronomy planetarium","star map"],["astronomy","planetarium","sky-map","star-map","space","stellarium"]],[["重复|旧照片|去重","照片|图片|清理|硬盘"],["duplicate photo finder","image deduplication"],["duplicate","cleaner","czkawka"]],[["空格|快速","预览"],["quicklook windows"],["quicklook","preview","windows"]],[["启动盘|镜像","u盘|iso"],["bootable usb","multiboot iso"],["ventoy","rufus","bootable-usb","iso"]],[["键鼠|键盘鼠标","多台|跨系统|控制"],["keyboard mouse sharing","software kvm"],["deskflow","kvm","keyboard","mouse"]],[["任务栏","透明|亚克力|美化"],["transparent taskbar"],["translucenttb","taskbar","windows"]],[["动态","壁纸"],["animated wallpaper"],["lively","wallpaper","windows"]],[["er|实体关系","数据库|sql"],["database erd","sql diagram"],["drawdb","erd","database","sql"]],[["流程图|时序图|思维导图","文本|markdown|自动"],["markdown flowchart","mermaid diagram"],["mermaid","flowchart","diagram"]],[["本地|离线","大模型|大语言模型|llm"],["local llm","offline llm"],["ollama","llm","open-webui"]],[["拖拽|可视化","智能体|工作流|知识库"],["ai workflow builder","visual agent builder"],["dify","n8n","workflow","agent"]],[["加密","相册|2fa|验证器"],["encrypted photos","e2ee photos"],["ente","e2ee","photos","2fa"]],[["影音|媒体","服务器|家庭|plex"],["media server","self hosted media"],["jellyfin","media","self-hosted"]],[["局域网|跨设备|免安装","传文件|互传|原图"],["local file sharing","cross platform file transfer"],["localsend","pairdrop","file-sharing"]],[["三体|三体二创|三体同人","二创|同人|粉丝创作"],["Liu Cixin","Remembrance of Earths Past","three body fanfiction","three body fan project","three body fan art","three body fan game","three body fan interactive"],["liu-cixin","fanfiction","fan-made","fanart","fan-game","interactive-fiction","creative-writing"]]];

// Structured topic + creation-intent + associative-discovery plan.
// Direct/adjacent/tool lanes are intentionally separate so generic tools are never
// presented as projects belonging to the searched fictional work or topic.
const discoveryEntities=[
 {key:'openmodelica',label:'OpenModelica 仿真平台',aliases:['OpenModelica','Open Modelica','Modelica simulation environment'],subject:'OpenModelica',direct:[['OpenModelica 官方项目','OpenModelica'],['OpenModelica 建模与仿真','OpenModelica simulation'],['Modelica 仿真环境','Modelica simulation environment']],adjacent:[['Modelica 标准库','Modelica Standard Library'],['FMI 联合仿真工具','Functional Mock-up Interface FMI']],information:[['OpenModelica 项目资料','OpenModelica documentation']]},
 {key:'three-body-franchise',label:'三体作品',aliases:['三体系列','三体小说','三体','three body','three-body','remembrance of earths past','liu cixin'],subject:'Liu Cixin',direct:[['刘慈欣与原著相关','Liu Cixin'],['《三体》英文原名','Remembrance of Earths Past'],['三体主题粉丝项目','three body fan project']],adjacent:[['同人小说与粉丝创作','three body fanfiction'],['粉丝艺术与角色创作','three body fan art'],['粉丝游戏','three body fan game'],['互动衍生作品','three body fan interactive'],['宇宙与天体模拟','astronomy planetarium',['planetarium','solar system','star','constellation','宇宙','行星','恒星','星空','天文馆']],['太空可视化','space visualization',['space visualization','astronomical visualization','宇宙可视化','天文可视化']],['多体运动模拟','n-body simulation',['n-body','orbital simulation','gravity simulation','多体运动','轨道模拟']]],information:[['作品背景与资料','Remembrance of Earths Past lore'],['作者与作品资料','Liu Cixin bibliography'],['作品相关数据库','Three Body Problem wiki']]},
 {key:'wandering-earth',label:'流浪地球作品',aliases:['流浪地球','the wandering earth','wandering earth'],subject:'The Wandering Earth',direct:[['《流浪地球》相关项目','The Wandering Earth'],['原作与改编资料','The Wandering Earth project']],adjacent:[['同人短片与粉丝创作','The Wandering Earth fan film'],['粉丝艺术','The Wandering Earth fan art'],['衍生游戏','The Wandering Earth fan game'],['宇宙与天体模拟','astronomy planetarium']],information:[['作品背景与资料','The Wandering Earth lore'],['科幻世界观资料','The Wandering Earth universe']]},
 {key:'black-myth-wukong',label:'黑神话：悟空',aliases:['黑神话悟空','黑神话：悟空','black myth wukong'],subject:'Black Myth Wukong',direct:[['《黑神话：悟空》相关项目','Black Myth Wukong'],['游戏与技术项目','Black Myth Wukong game']],adjacent:[['粉丝艺术与场景创作','Black Myth Wukong fan art'],['三维场景与模组','Black Myth Wukong 3D scene'],['游戏模组与工具','Black Myth Wukong mod']]},
 {key:'interstellar',label:'星际穿越作品',aliases:['星际穿越','interstellar','interstellar film'],subject:'Interstellar',direct:[['《星际穿越》相关项目','Interstellar film'],['电影与原作资料','Interstellar movie']],adjacent:[['黑洞与引力可视化','black hole visualization'],['天文与宇宙探索','astronomy planetarium'],['电影科学模拟','Interstellar black hole simulation'],['粉丝艺术与衍生创作','Interstellar fan art']],information:[['黑洞科学资料','black hole science'],['电影科学顾问与资料','Interstellar science']]},
 {key:'harry-potter',label:'哈利·波特作品',aliases:['哈利波特','哈利·波特','harry potter'],subject:'Harry Potter',direct:[['哈利·波特相关项目','Harry Potter']],adjacent:[['同人小说','Harry Potter fanfiction'],['粉丝艺术','Harry Potter fan art'],['游戏与模组','Harry Potter game'],['互动作品','Harry Potter interactive']]},
 {key:'star-wars',label:'星球大战作品',aliases:['星球大战','星战','star wars'],subject:'Star Wars',direct:[['星战相关项目','Star Wars']],adjacent:[['同人创作','Star Wars fan project'],['粉丝艺术','Star Wars fan art'],['游戏与模组','Star Wars game'],['互动作品','Star Wars interactive']]},
 {key:'minecraft',label:'Minecraft',aliases:['我的世界','minecraft'],subject:'Minecraft',direct:[['Minecraft 相关项目','Minecraft']],adjacent:[['模组与资源包','Minecraft mod'],['地图与玩法','Minecraft map'],['服务器与插件','Minecraft server plugin'],['粉丝创作','Minecraft fan project'],['体素世界与游戏引擎','voxel game engine']]},
 {key:'pokemon',label:'宝可梦作品',aliases:['宝可梦','精灵宝可梦','pokemon','pokémon'],subject:'Pokemon',direct:[['宝可梦相关项目','Pokemon']],adjacent:[['图鉴与数据项目','Pokemon pokedex'],['粉丝游戏','Pokemon fan game'],['粉丝艺术','Pokemon fan art'],['互动作品','Pokemon interactive']]},
 {key:'marvel',label:'漫威作品',aliases:['漫威','marvel'],subject:'Marvel',direct:[['漫威相关项目','Marvel']],adjacent:[['同人创作','Marvel fan project'],['粉丝艺术','Marvel fan art'],['游戏项目','Marvel game'],['互动作品','Marvel interactive']]}
];
const creationMarkers=[
 {id:'fanwork',label:'二次创作',terms:['二次创作','粉丝创作','同人','二创','fanfiction','fan fiction','fan art','fan-made','fan project'],aliases:['二创','二次创作','同人','粉丝创作','fanfiction','fan art','fan project','fan game','fan interactive','fan-made','fan-game','fanart']},
 {id:'game',label:'游戏创作',terms:['游戏开发','独立游戏','游戏','game development','game','mod','模组'],aliases:['游戏开发','游戏引擎','独立游戏','game development','game engine','indie game','mod']},
 {id:'interactive',label:'互动作品',terms:['互动网站','互动作品','互动','interactive','web app'],aliases:['互动作品','互动网站','interactive','web app','interactive fiction']},
 {id:'simulation',label:'科学模拟与可视化',terms:['模拟','仿真','simulation','simulator','可视化模拟'],aliases:['模拟','仿真','simulation','simulator','scientific visualization']},
 {id:'video',label:'视频与动画',terms:['视频剪辑','剪辑','字幕','双语字幕','字幕制作','短片','短视频','视频','动画','animation','video editing','video','subtitle'],aliases:['视频剪辑','剪辑','字幕','双语字幕','字幕制作','短片','短视频','视频','动画','animation','video editing','video','subtitle']},
 {id:'writing',label:'故事与写作',terms:['小说','故事','剧本','写作','novel','story','screenplay','writing'],aliases:['小说','故事','剧本','写作','novel','story','screenplay','writing']},
 {id:'art',label:'视觉创作',terms:['角色设计','绘画','插画','美术','海报','像素画','像素风','像素动画','三维场景','3D场景','3d scene','3d environment','三维建模','artwork','illustration','digital art','pixel art'],aliases:['绘画','插画','美术','海报','像素画','像素风','像素动画','三维场景','3d scene','3d environment','三维建模','digital art','pixel art','illustration']},
 {id:'music',label:'音乐创作与编曲',terms:['编曲','打谱','乐谱','配乐','音乐创作','music composition','music notation'],aliases:['编曲','打谱','乐谱','配乐','music composition','music notation','midi']}
];
const requestFillers=/(?:我想(?:要|在|用|给|做|找|看|玩|搞)?|我准备(?:要|想)?|我打算|我希望|就是|请问|请帮我|帮我|麻烦|请你|给我|想用|想在|想给|想找|想看|想玩|想做|想要|需要|有没有|有无|能不能|可不可以|想(?=免费|开源|替代|要|做|找|用|在|给|玩|看)|能(?=\s|在|局域网|传|用|离线|本地|打开)|能在|就能|能够|周末|今天|明天|现在|目前|最近|平时|每天|打开|做一个|做个|做点|搞一个|搞点|搞|整一个|整点|整|弄一个|弄个|弄|找一个|找个|找一些|找点|玩|好玩的|制作|创作|开发|搭建|运行|使用|用来|用于|实现|做|找|查|跑|给|把|将|工具|软件|个|一下|啥的|什么的|这种|那种|一个|一些)/g;
const taskBridges=[
 {id:'csv-excel-library',prefer:true,strictDirectEvidence:true,re:/(?:csv|excel|xlsx|spreadsheet|电子表格).{0,36}(?:python|导入|导出|读写|库|library|项目)|(?:导入|导出|读写).{0,20}(?:csv|excel|xlsx)/i,subject:'Python CSV 与 Excel 工具库',subjectTerm:'Python CSV Excel library',subjectAliases:['Python CSV Excel library','CSV Excel library','spreadsheet library','tablib','XlsxWriter','CSV import Excel export'],intent:'CSV 数据导入与 Excel 文件导出',intentTerm:'CSV import and Excel export',intentAliases:['CSV import','import CSV','read CSV','Excel export','export Excel','write Excel','spreadsheet import export','导入 CSV','导出 Excel'],modality:'Python 数据交换与表格文件',modalityTerms:['Python spreadsheet library'],modalityAliases:['Python library','spreadsheet','XLSX'],input:'CSV 数据 / Python 数据表',output:'可导入的数据集与 Excel 工作簿',summary:'寻找能处理 CSV 与 Excel 文件的 Python 项目；导入和导出能力必须分别核对 README。',primaryQuery:'CSV Excel Python library',searchQueries:['XlsxWriter','tablib','Python CSV Excel library'],direct:[['XlsxWriter Excel 写入库','XlsxWriter',['xlsxwriter','excel','xlsx']],['Tablib 表格导入导出','tablib',['tablib','csv','excel']],['Python CSV Excel 工具库','Python CSV Excel library',['python','csv','excel']]],adjacent:[['CSV 数据处理库','Python CSV library',['csv','python']],['Excel 工作簿处理','Python XLSX library',['xlsx','excel']]],tools:[['电子表格格式转换','spreadsheet format conversion',['spreadsheet','conversion']]]},
 {id:'offline-speech-transcription',prefer:true,re:/(?:本地|离线|自己电脑|本机).{0,16}(?:录音|音频|语音).{0,14}(?:转成文字|转文字|转录|识别|字幕)|(?:录音|音频|语音).{0,14}(?:转成文字|转文字|转录|识别|字幕).{0,16}(?:本地|离线|不要联网)/i,subject:'本地语音转文字',intent:'离线语音识别与字幕制作',subjectTerm:'offline speech to text',subjectAliases:['offline speech to text','local audio transcription','Whisper local transcription','本地语音转文字','离线录音转写'],intentTerm:'speech recognition',intentAliases:['speech recognition','audio transcription','subtitle generation','语音识别','录音转写'],modality:'录音转写与字幕',modalityTerms:['audio transcription','subtitle'],modalityAliases:['audio transcription','subtitle','speech to text'],primaryQuery:'offline speech to text',direct:[['离线语音转文字','offline speech to text',['speech to text','transcription','语音转文字','转录']],['本地 Whisper 转录','Whisper local transcription',['whisper','speech recognition','transcription']],['语音识别与字幕生成','speech recognition subtitle generation',['speech recognition','subtitle','transcription']]],adjacent:[['字幕编辑与校对','subtitle editing software',['subtitle editor','字幕编辑','subtitle']],['音频转写工作流','audio transcription workflow',['audio transcription','speech to text','转写']]],tools:[['字幕编辑器','open source subtitle editor',['subtitle editor','subtitle editing','字幕']],['离线语音识别工具','offline speech recognition',['speech recognition','speech to-text','语音识别']],['音频处理工具','audio editing software',['audio editing','audio processing','音频处理']]]},
 {id:'pdf-table-to-excel',prefer:true,strictDirectEvidence:true,re:/(?:pdf|扫描件|扫描文档).{0,24}(?:表格|表格数据).{0,18}(?:提取|识别|导出|转换|转成|转为|无损).{0,18}(?:excel|xlsx|csv|表格)|(?:表格|表格数据).{0,18}(?:从|在)?(?:pdf|扫描件).{0,14}(?:提取|导出|转换|转成)/i,subject:'PDF 表格提取',subjectTerm:'extract tables from PDF',subjectAliases:['extract tables from PDF','PDF table extraction','PDF to Excel','PDF表格提取','扫描件表格提取'],intent:'把 PDF 表格提取为电子表格',intentTerm:'PDF to Excel table extraction',intentAliases:['PDF to Excel','table extraction','spreadsheet export','表格提取','导出 Excel'],modality:'表格识别与转换',modalityTerms:['PDF table extraction','spreadsheet conversion'],modalityAliases:['PDF table extraction','spreadsheet conversion','OCR table extraction'],input:'PDF / 扫描件中的表格',output:'Excel / CSV 表格',summary:'从 PDF 或扫描件中提取表格，整理成可编辑的电子表格。',primaryQuery:'extract tables from PDF to Excel',searchQueries:['PDF table extraction','PDF to Excel converter','Camelot PDF tables'],direct:[['PDF 表格提取','extract tables from PDF',[],['pdf','table','export to excel']],['PDF 转 Excel','PDF to Excel converter',[],['pdf','table','export to excel']],['扫描件表格识别','OCR scanned PDF tables',['ocr'],['scanned pdf','table','export to excel']]],adjacent:[['扫描 PDF 文字识别','OCR scanned PDF extraction',['ocr','scanned pdf','text recognition']],['文档表格提取','document table extraction',['table extraction','document parsing','pdf']]],tools:[['Camelot 表格提取','Camelot PDF table extraction',['camelot','pdf table']],['Tabula 表格提取','Tabula PDF tables',['tabula','pdf table']],['电子表格处理','spreadsheet processing tools',['spreadsheet','excel','csv']]]},
 {id:'subtitle-only',prefer:true,strictDirectEvidence:true,re:/(?:只要|仅要|只需要|仅需要|只想要|只生成|仅生成|only|just).{0,10}(?:字幕|srt|subtitles?)|(?:字幕|srt|subtitles?).{0,12}(?:不要|不需要|不想要|不需要做|无需|without|no).{0,8}(?:剪辑|视频剪辑|editing)/i,subject:'字幕生成与导出',subjectTerm:'subtitle generation and SRT export',subjectAliases:['subtitle generation','automatic subtitles','SRT subtitles','subtitle generator','speech to text transcription','Whisper','WhisperX','字幕生成','自动字幕','SRT 字幕'],intent:'从音频或视频语音生成时间轴字幕',intentTerm:'speech recognition and timestamped subtitle export',intentAliases:['speech recognition','audio transcription','word-level timestamps','SRT export','VTT export','ASR','语音识别','录音转写','时间轴字幕'],modality:'字幕识别与时间轴导出',modalityTerms:['speech to text','SRT','VTT'],modalityAliases:['speech to text','SRT subtitles','VTT subtitles','word-level timestamps'],input:'录音 / 视频音轨',output:'带时间轴的 SRT / VTT 字幕',summary:'只寻找语音识别和字幕导出工具，不把视频剪辑、竖屏重构或高光切片当作必要功能。',primaryQuery:'subtitle generation SRT speech recognition',searchQueries:['WhisperX word level timestamps SRT','automatic subtitles from audio speech to text','faster-whisper subtitle transcription'],direct:[['自动字幕生成','automatic subtitle generation SRT',['subtitle generation','speech recognition','SRT']],['Whisper 语音转写','Whisper speech to text subtitles',['whisper','speech recognition','subtitle']],['词级时间戳字幕','WhisperX word level timestamps SRT',['whisperx','word-level timestamps','SRT']]],adjacent:[['离线语音转写','offline speech transcription',['offline','speech recognition','transcription']],['字幕格式导出','SRT VTT subtitle export',['SRT','VTT','subtitle export']]],tools:[['Whisper 语音识别','Whisper speech recognition',['whisper','speech recognition']],['WhisperX 词级对齐','WhisperX word timestamps',['whisperx','word-level timestamps']],['faster-whisper','faster-whisper transcription',['faster-whisper','transcription']]]},
 {id:'speech-to-text-subtitles',prefer:true,re:/(?:录音|音频|语音|视频里的声音|视频音轨).{0,22}(?:转成文字|转文字|提取成文字|转录|识别|字幕|生成文字)|(?:转成文字|转文字|提取成文字|转录|识别|字幕).{0,22}(?:录音|音频|语音|视频音轨)/i,subject:'录音与视频声音转文字',subjectTerm:'speech to text transcription',subjectAliases:['speech to text transcription','audio transcription','video audio transcription','录音转文字','语音转文字','视频音轨转文字'],intent:'语音识别与字幕生成',intentTerm:'speech recognition and subtitle generation',intentAliases:['speech recognition','audio transcription','subtitle generation','语音识别','录音转写','字幕生成'],modality:'音频转写',modalityTerms:['speech to text','subtitle'],modalityAliases:['speech to text','audio transcription','subtitle','ASR'],input:'录音 / 视频中的声音',output:'文字稿 / 字幕',summary:'把录音或视频里的讲话识别成文字，也可继续整理成字幕。',primaryQuery:'speech to text transcription',searchQueries:['audio transcription subtitles','video audio transcription','Whisper speech recognition'],direct:[['录音转文字','speech to text transcription',['speech to text','transcription','whisper','asr']],['视频声音转字幕','video audio to subtitles',['subtitle','transcription'],['video audio','subtitle']],['语音识别','automatic speech recognition',['speech recognition','asr']]],adjacent:[['字幕编辑与校对','subtitle editing software',['subtitle editor','subtitle editing']],['音频转写工作流','audio transcription workflow',['audio transcription','speech to text']]],tools:[['Whisper 语音识别','Whisper speech recognition',['whisper','speech recognition']],['字幕编辑器','open source subtitle editor',['subtitle editor','subtitle editing']],['音视频处理','FFmpeg audio video tools',['ffmpeg','audio processing','video processing']]]},
 {id:'webpage-to-markdown',prefer:true,re:/(?:网页|网站|网页内容|文章页面).{0,22}(?:保存|转换|转成|转为|导出|剪藏).{0,22}(?:markdown|md|笔记)|(?:markdown|md).{0,18}(?:保存|剪藏|转换|网页|网站)/i,subject:'网页内容转 Markdown',subjectTerm:'webpage to Markdown',subjectAliases:['webpage to Markdown','website to Markdown','web clipper Markdown','网页转 Markdown','网页剪藏','网页保存为 Markdown'],intent:'把网页内容保存为可编辑笔记',intentTerm:'web clipping and Markdown export',intentAliases:['web clipping','Markdown export','网页剪藏','网页内容提取','保存网页笔记'],modality:'网页剪藏与文本转换',modalityTerms:['web clipper','Markdown'],modalityAliases:['web clipper','Markdown','browser extension'],input:'网页 / 在线文章',output:'Markdown 笔记',summary:'把网页文章整理成 Markdown，方便保存、编辑和归档。',primaryQuery:'webpage to Markdown',searchQueries:['website to Markdown converter','web clipper Markdown','save web page as Markdown'],direct:[['网页转 Markdown','webpage to Markdown',['webpage','website','web clipper'],['markdown']],['网页剪藏工具','web clipper Markdown',['web clipper'],['markdown']],['网页文章导出','save web page as Markdown',['web page','clipper'],['markdown']]],adjacent:[['网页正文提取','web article extraction',['web extraction','article extraction','readability']],['浏览器阅读与剪藏','browser reading clipper',['browser extension','web clipper']]],tools:[['Markdown 编辑器','Markdown editor',['markdown editor']],['网页正文提取库','readability article parser',['readability','article parser']]]},
 {id:'pdf-to-markdown',prefer:true,re:/(?:pdf|扫描件|扫描文档).{0,20}(?:转成|转换|转为|提取|导出|保存).{0,18}(?:markdown|md)|(?:markdown|md).{0,18}(?:pdf|扫描件)/i,subject:'PDF 转 Markdown',subjectTerm:'PDF to Markdown converter',subjectAliases:['PDF to Markdown converter','scanned PDF to Markdown','PDF转Markdown','扫描件转Markdown'],intent:'把 PDF / 扫描件转换为 Markdown',intentTerm:'document conversion and OCR',intentAliases:['document conversion','OCR','PDF extraction','文档转换','文字识别'],modality:'文档转换',modalityTerms:['PDF','Markdown','OCR'],modalityAliases:['PDF','Markdown','OCR'],input:'PDF / 扫描件',output:'Markdown 文档',summary:'把 PDF 或扫描文档提取成 Markdown 文本，便于继续编辑和检索。',primaryQuery:'PDF to Markdown converter',searchQueries:['scanned PDF OCR to Markdown','document to Markdown converter','MarkItDown PDF'],direct:[['PDF 转 Markdown','PDF to Markdown converter',['pdf','markdown']],['扫描 PDF 文字提取','scanned PDF OCR to Markdown',['scanned pdf','ocr','markdown']],['多格式文档转换','document to Markdown converter',['document conversion','markdown']]],adjacent:[['PDF 表格与版面提取','PDF table extraction',['pdf','table extraction']],['OCR 文字识别','OCR document extraction',['ocr','text extraction']]],tools:[['MarkItDown 文档转换','MarkItDown document conversion',['markitdown','markdown']],['OCR 工具','open source OCR tool',['ocr','text recognition']]]},
 {id:'lossless-image-compression',prefer:true,re:/(?:图片|照片|图像).{0,22}(?:压缩|减小体积|变小|优化).{0,22}(?:无损|不损失|保留画质|尽量不损失|画质)|(?:无损|不损失画质|保留画质|尽量不损失).{0,22}(?:图片|照片|图像).{0,18}(?:压缩|优化)/i,subject:'图片压缩与体积优化',subjectTerm:'lossless image compression',subjectAliases:['lossless image compression','image optimization','图片无损压缩','图片体积优化','图片压缩'],intent:'减小图片文件体积并尽量保留画质',intentTerm:'image compression and optimization',intentAliases:['image compression','image optimization','lossless compression','图片压缩','图像优化'],modality:'图片优化',modalityTerms:['image compression','image optimization'],modalityAliases:['image compression','image optimization','lossless'],input:'PNG / JPEG / WebP 图片',output:'体积更小的图片文件',summary:'减小图片文件体积，同时尽量保留视觉质量。',primaryQuery:'lossless image compression',searchQueries:['image optimizer reduce file size','PNG JPEG lossless compression','Squoosh image optimization'],direct:[['图片无损压缩','lossless image compression',['lossless','image compression','image optimizer']],['图片体积优化','image optimizer reduce file size',['image optimizer','image compression','squoosh']],['PNG / JPEG 优化','PNG JPEG optimization',['pngquant','oxipng','jpegoptim','png']]],adjacent:[['图片格式转换','image format conversion',['image format','webp','avif']],['批量图片处理','batch image processing',['batch image','image processing']]],tools:[['PNG 无损优化','oxipng pngquant',['oxipng','pngquant']],['网页图片优化','Squoosh image optimizer',['squoosh','image compression']],['图片批量处理','ImageMagick batch image processing',['imagemagick','image processing']]]},
 {id:'photo-to-3d-model',prefer:true,re:/(?:照片|图片|图像|航拍照片).{0,22}(?:变成|转换成|生成|制作|做成|重建|建成).{0,18}(?:三维模型|3d模型|点云|三维场景)|(?:三维模型|3d模型|点云).{0,18}(?:照片|图片|图像|航拍)/i,subject:'照片生成三维模型',subjectTerm:'photogrammetry 3D reconstruction',subjectAliases:['photogrammetry','3D reconstruction from photos','photo to 3D model','照片三维重建','图片生成三维模型'],intent:'从多张照片重建三维模型',intentTerm:'3D reconstruction',intentAliases:['3D reconstruction','photogrammetry','point cloud generation','三维重建','点云生成'],modality:'摄影测量与三维重建',modalityTerms:['photogrammetry','point cloud'],modalityAliases:['photogrammetry','point cloud','3D reconstruction'],input:'多张照片 / 航拍影像',output:'三维模型 / 点云',summary:'用多张照片重建物体或场景的三维模型，也可生成点云。',primaryQuery:'photogrammetry 3D reconstruction from photos',searchQueries:['photo to 3D model photogrammetry','point cloud from images','OpenDroneMap 3D reconstruction'],direct:[['照片三维重建','photogrammetry 3D reconstruction',['photogrammetry','3d reconstruction']],['图片生成点云','point cloud from images',['point cloud','photogrammetry']],['航拍影像建模','aerial image 3D mapping',['aerial imagery','3d mapping','odm']]],adjacent:[['三维模型查看与处理','3D model processing',['3d model','mesh processing']],['点云处理','point cloud processing',['point cloud','lidar']]],tools:[['摄影测量工具','open source photogrammetry software',['photogrammetry']],['点云处理工具','point cloud processing software',['point cloud']]]},
 {id:'download-manager',prefer:true,strictDirectEvidence:true,re:/(?:下载管理器|下载管理|批量下载|下载队列|下载任务(?:列表|队列)?|断点续传|多线程下载|下载.{0,18}(?:排队|队列|失败重试|断点|续传|并发|多连接)|(?:排队|队列).{0,18}下载|download manager|download client|download queue|download accelerator)/i,subject:'下载管理工具',subjectTerm:'download manager',subjectAliases:['download manager','download client','download accelerator','下载管理器','下载管理'],intent:'下载任务排队、续传与多连接管理',intentTerm:'download queue and resume',intentAliases:['download queue','resume interrupted downloads','resume broken downloads','resume downloads where they left off','multi connection downloads','multiple connections','split downloads across multiple connections','download scheduling','下载队列','断点续传','多线程下载'],modality:'桌面与命令行下载管理',modalityTerms:['desktop download manager','command line download'],modalityAliases:['desktop download manager','command line download','browser download management'],input:'多个文件 / 下载链接 / 下载任务',output:'可排队、续传和管理的下载任务',summary:'寻找能够管理下载队列、断点续传和多连接下载的工具；浏览器扩展、视频下载器和 BT 客户端不默认视为同一类。',primaryQuery:'download manager',searchQueries:['desktop download manager','download queue resume interrupted downloads','aria2 download manager'],direct:[['下载管理器','open source download manager',['download manager','download client','download queue']],['多线程与断点续传','multi connection download resume',['multi connection','resume interrupted downloads','download queue']],['命令行下载管理','aria2 download manager',['aria2','download manager']]],adjacent:[['浏览器下载管理','browser download manager',['browser download','browser extension','download manager']],['下载任务调度','download scheduling queue',['download queue','scheduler','queue']]],tools:[['aria2 下载引擎','aria2 download tool',['aria2','download']],['Motrix 桌面下载','Motrix download manager',['motrix','download manager']],['JDownloader 下载管理','JDownloader download manager',['jdownloader','download manager']]]},
 {id:'matlab-alternative',prefer:true,strictDirectEvidence:true,alternativeTo:'MATLAB',re:/(?:matlab).{0,24}(?:替代|平替|替换|代替|类似|相似|开源替代|alternative|replacement|replace|similar|like)|(?:替代|平替|替换|代替|类似|相似|开源替代|alternative|replacement|replace|similar|like).{0,24}(?:matlab)/i,subject:'MATLAB 替代工具',subjectTerm:'open source MATLAB alternative',subjectAliases:['open source MATLAB alternative','MATLAB alternative','alternative to MATLAB','replacement for MATLAB','MATLAB compatible','compatible with MATLAB','MATLAB-compatible','MATLAB-like','MATLAB replacement','MATLAB替代','MATLAB平替','MATLAB代替','类似 MATLAB','兼容 MATLAB','GNU Octave','Octave','Scilab'],intent:'科学计算、矩阵运算与数值分析',intentTerm:'scientific computing and numerical analysis',intentAliases:['scientific computing','numerical analysis','numerical computing','numerical computation','numerical computations','numerical solutions','linear and nonlinear problems','matrix computation','matrix operations','technical computing','scientific programming','numerical methods','scientific plotting','mathematical functions','mathematical operations','data analysis','engineering simulation','statistics','signal processing','statistical computing'],modality:'科学计算与工程分析',modalityTerms:['numerical computing','scientific visualization'],modalityAliases:['numerical visualization','scientific visualization','engineering analysis','2-D visualization','3-D visualization'],input:'MATLAB 脚本 / 矩阵运算 / 数值分析任务',output:'可替代的科学计算环境与工具链',summary:'寻找能够承担 MATLAB 常见科学计算、矩阵运算和绘图任务的替代方案；语言兼容性与工具箱差异需要逐项核对。',primaryQuery:'MATLAB alternative',searchQueries:['GNU Octave','Scilab','Julia language','Python NumPy SciPy scientific computing'],direct:[['GNU Octave 科学计算','GNU Octave MATLAB compatible scientific computing',['octave','matlab compatible','scientific computing']],['Scilab 数值计算','Scilab numerical computing',['scilab','numerical computing','scientific computing']],['Julia 科学计算','Julia scientific computing',['julia','scientific computing','numerical computing']],['Python NumPy / SciPy','Python NumPy SciPy numerical computing',['numpy','scipy','numerical computing']],['R 统计计算','R statistical computing',['statistical computing','r language','data analysis']]],adjacent:[['科学绘图与可视化','scientific plotting visualization',['scientific plotting','visualization','matplotlib']],['符号数学计算','symbolic mathematics computation',['symbolic mathematics','sympy','computer algebra']]],tools:[['Jupyter 科学计算环境','Jupyter scientific computing',['jupyter','notebook','scientific computing']],['SymPy 符号计算','SymPy symbolic mathematics',['sympy','symbolic mathematics']],['Matplotlib 绘图','Matplotlib scientific plotting',['matplotlib','plotting']]]},
 {id:'long-video-highlights-vertical',prefer:true,strictDirectEvidence:true,re:/(?:长视频|长播客|长课程视频|课程视频|课程录像|讲座视频|直播回放|长片).{0,32}(?:高光|精彩片段|短视频|短片|竖屏|切片|片段)|(?:高光|精彩片段|竖屏短视频|短视频|视频切片|竖屏片段).{0,32}(?:长视频|长播客|长课程视频|课程视频|课程录像|讲座视频|直播回放|长片)|播客.{0,32}(?:高光|精彩片段|短视频|短片|竖屏|切片)|(?:高光|精彩片段|竖屏短视频|短视频|视频切片).{0,32}播客|(?:long[- ]form video|long video|podcast|live stream replay|stream VOD|lecture video|course video|game stream replay).{0,32}(?:highlight|shorts|short clips|short videos?|short-form video|clips|vertical|repurpose)|(?:highlight|shorts|short clips|short videos?|short-form video|clips|vertical|repurpose).{0,32}(?:long[- ]form video|long video|podcast|live stream replay|stream VOD|lecture video|course video|game stream replay)/i,subject:'长视频高光切片与竖屏短视频',subjectTerm:'long video highlight clips vertical video',subjectAliases:['long video repurposing','long-form video repurposing','long form video repurposing','long video to shorts','long videos to shorts','long videos to ready-to-post shorts','long video to short clips','podcast highlights to shorts','podcast highlight clips','podcast short clips','shorts from podcasts','long-form to short-form video','long-form to short-form','long-form video clipper','long-form to vertical clips','long-form to short clips','video repurposing','long video highlight clips','video highlight detection','video clipper','YouTube video to shorts','YouTube link to short clips','9:16 short clips','long videos to vertical clips','vertical video clips','podcast clips','podcast to shorts','podcast repurposing','live stream highlights','stream VOD clips','lecture video clips','course video clips','YouTube Shorts Generator','shorts generator','AI YouTube Shorts','长视频高光切片','竖屏高光短视频','直播回放切片'],intent:'自动识别精彩片段并重构为竖屏短视频',intentTerm:'AI video highlight detection and vertical reframing',intentAliases:['highlight detection','video highlights','highlight extraction','AI highlight selection','automatic highlight selection','key moment detection','moment selection','best moments','most compelling moments','moments worth sharing','compelling moments','finds the best moments','finds highlights from podcasts','highlights from podcasts','podcast highlight selection','highlight extraction from podcasts','podcast highlights','key moments','key points','clip selection','vertical video reframing','automatic clip generation','automatic clipping','clip extraction','short-form clips','automatic subtitle generation','short form video editing','高光识别','识别重点','关键片段识别','竖屏重构','自动字幕生成'],modality:'高光检测、竖屏重构与字幕',modalityTerms:['video highlights','vertical reframing','subtitles'],modalityAliases:['video highlights','vertical video','subtitles','captions'],input:'长视频 / 播客 / 直播回放',output:'多个竖屏高光短视频 + 字幕',summary:'从长视频中识别精彩片段，自动裁切或重构为竖屏短视频，并生成字幕；人脸跟踪、说话人识别和字幕校对能力需分别核实。',primaryQuery:'long video highlight clips vertical video subtitles',searchQueries:['AI video highlight detection','long form video repurposing','podcast clips vertical video subtitles'],direct:[['长视频高光切片','long video highlight clips',['highlight','short clips','shorts']],['AI 精彩片段识别','AI video highlight detection',['highlight detection','highlights','clips']],['播客转短视频','podcast to shorts',['podcast','shorts','clips']]],adjacent:[['自动竖屏重构','automatic vertical video reframing',['vertical video','portrait','reframing']],['自动字幕生成','automatic subtitle generation',['subtitles','captions','transcription']]],tools:[['PySceneDetect 场景检测','PySceneDetect video scene detection',['pyscenedetect','scene detection']],['FFmpeg 视频处理','FFmpeg video processing',['ffmpeg','video processing']],['Whisper 语音识别','Whisper subtitle transcription',['whisper','speech recognition','transcription']]]},
 {id:'photoshop-alternative',prefer:true,alternativeTo:'Photoshop',re:/(?:photoshop|ps修图软件).{0,22}(?:替代|平替|替换|开源替代)|(?:替代|平替|替换|开源替代).{0,22}(?:photoshop|ps修图软件)/i,subject:'Photoshop 替代工具',subjectTerm:'open source Photoshop alternative',subjectAliases:['open source Photoshop alternative','Photoshop alternative','raster image editor','Photoshop替代','PS平替'],intent:'寻找图像编辑与修图替代品',intentTerm:'image editing and photo retouching',intentAliases:['image editing','photo editing','raster graphics editor','图像编辑','照片修图'],modality:'图像编辑',modalityTerms:['raster graphics','photo editing'],modalityAliases:['raster graphics','photo editing','digital painting'],input:'Photoshop 常见修图 / 图像编辑需求',output:'可替代的开源图像编辑工具',summary:'寻找能承担常见修图、图层和图像编辑工作的开源替代工具；具体功能需逐项比较。',primaryQuery:'open source Photoshop alternative',searchQueries:['GIMP image editor open source','Krita digital painting image editor','open source raster graphics editor'],direct:[['Photoshop 开源替代','open source Photoshop alternative',['photoshop alternative','image editor','raster graphics']],['GIMP 图像编辑','GIMP',['gimp']],['Krita 数字绘画','Krita',['krita']]],adjacent:[['矢量图形编辑','open source vector graphics editor',['vector graphics','inkscape']],['在线图像编辑','browser based image editor',['browser image editor','web image editor']]],tools:[['图片批处理','image batch processing',['image processing','batch image']],['图像格式优化','image optimization tools',['image optimization','image compression']]]},
 {id:'figma-alternative',prefer:true,alternativeTo:'Figma',re:/(?:figma).{0,22}(?:替代|平替|替换|开源替代)|(?:替代|平替|替换|开源替代).{0,22}(?:figma)/i,subject:'Figma 替代工具',subjectTerm:'open source Figma alternative',subjectAliases:['open source Figma alternative','Figma alternative','UI prototyping tool','Figma替代','Figma平替'],intent:'寻找界面设计与原型协作工具',intentTerm:'UI design and prototyping',intentAliases:['UI design','interface prototyping','design collaboration','界面设计','原型设计'],modality:'界面原型与协作设计',modalityTerms:['UI prototyping','vector design'],modalityAliases:['UI prototyping','vector design','design collaboration'],input:'Figma 中的界面设计 / 原型协作需求',output:'可替代的界面设计与原型工具',summary:'寻找用于界面设计、组件整理和原型协作的替代工具；协作与导入兼容性需单独核对。',primaryQuery:'open source Figma alternative',searchQueries:['Penpot Figma alternative','open source UI design prototyping tool','vector interface design editor'],direct:[['Figma 开源替代','open source Figma alternative',['figma alternative','ui design','prototype']],['Penpot 原型设计','Penpot',['penpot']],['开源界面设计工具','open source UI design tool',['ui design','interface design']]],adjacent:[['矢量图形编辑','open source vector design',['vector design','vector graphics']],['设计协作与交付','design collaboration handoff',['design collaboration','handoff']]],tools:[['原型预览工具','interactive prototyping tools',['prototyping']],['设计系统工具','design system tools',['design system']]]},
 {id:'notion-alternative',prefer:true,alternativeTo:'Notion',re:/(?:notion).{0,22}(?:替代|平替|替换|开源替代)|(?:替代|平替|替换|开源替代).{0,22}(?:notion)/i,subject:'Notion 替代工具',subjectTerm:'open source Notion alternative',subjectAliases:['open source Notion alternative','Notion alternative','Notion替代','Notion平替'],intent:'寻找笔记、知识库与协作工作空间',intentTerm:'notes knowledge base workspace',intentAliases:['note taking','knowledge management','collaborative workspace','笔记','知识库','协作工作空间'],modality:'文档与知识管理',modalityTerms:['notes','knowledge base','workspace'],modalityAliases:['notes','knowledge base','workspace'],input:'Notion 中的笔记 / 知识库 / 协作需求',output:'可替代的笔记与工作空间工具',summary:'寻找笔记、知识库、文档和协作空间的替代工具；数据导入与同步能力需单独核对。',primaryQuery:'open source Notion alternative',searchQueries:['AppFlowy Notion alternative','AFFiNE Notion alternative','open source knowledge management workspace'],direct:[['Notion 开源替代','open source Notion alternative',['notion alternative','knowledge base','workspace']],['AppFlowy 工作空间','AppFlowy',['appflowy']],['AFFiNE 知识工作空间','AFFiNE',['affine']]],adjacent:[['Markdown 笔记','open source Markdown note taking',['markdown notes','note taking']],['自托管知识库','self hosted knowledge base',['self hosted','knowledge base']]],tools:[['笔记同步工具','open source notes sync',['notes sync','synchronization']],['文档导入工具','workspace import tools',['import','markdown']]]},
 {id:'cyberpunk-city-map-art',prefer:true,re:/(?:赛博朋克|cyberpunk).{0,18}(?:城市|city).{0,12}(?:地图|路网|map)|(?:城市地图|城市路网|city map).{0,18}(?:二创|艺术|创作|生成|赛博朋克|cyberpunk)/i,subject:'赛博朋克城市地图',intent:'城市地图艺术与可视化创作',subjectTerm:'cyberpunk city map art',subjectAliases:['cyberpunk city map art','procedural city map','city road map art','赛博朋克城市地图','城市路网艺术'],intentTerm:'map art creation',intentAliases:['map art','procedural map generation','cartography','地图创作','路网可视化'],modality:'地图设计与城市可视化',modalityTerms:['map design','city visualization'],modalityAliases:['map design','city visualization','GIS'],primaryQuery:'cyberpunk city map art',direct:[['赛博朋克地图创作','cyberpunk map art',['cyberpunk','赛博朋克','cyberpunk map']]],adjacent:[['城市道路艺术地图','city roads map art',['city roads','road network','street map','城市道路','路网']],['程序化城市地图生成','procedural city map generator',['city map','procedural','map generator','城市地图']],['城市路网可视化','city road network visualization',['road network','street map','路网','道路']],['开放地图数据与样式','open map data styling',['maplibre','openstreetmap','cartography','地图']],['程序化城市与地形','procedural city generation',['procedural city','city generation','城市生成']]],tools:[['GIS 地图编辑','QGIS GIS map editor',['gis','qgis','geospatial','地理信息']],['三维城市场景制作','Blender 3D modeling',['3d modeling','3d scene','blender','三维建模']],['交互式地图可视化','interactive map visualization',['interactive map','map visualization','kepler','maplibre','地图可视化']]]},
 {id:'pixel-indie-game',re:/(?:像素风|像素画|pixel art).{0,12}(?:独立游戏|游戏)|(?:独立游戏|游戏).{0,12}(?:像素风|像素画|pixel art)/i,subject:'像素风独立游戏',intent:'像素游戏开发',subjectTerm:'pixel art indie game',subjectAliases:['pixel art indie game','pixel art game','像素风独立游戏','像素游戏'],intentTerm:'game development',intentAliases:['game development','indie game','game engine','游戏开发'],modality:'像素美术与游戏开发',modalityTerms:['pixel art','sprite animation'],modalityAliases:['pixel art','sprite animation','game assets'],primaryQuery:'pixel art indie game',direct:[['像素风独立游戏项目','pixel art indie game'],['开源像素游戏','open source pixel game'],['独立游戏模板','indie game template']],adjacent:[['游戏引擎与框架','open source game engine'],['像素美术与精灵动画','pixel art sprite animation']],tools:[['游戏引擎','Godot game engine'],['像素画编辑器','open source pixel art editor'],['游戏素材工具','game asset creation tools']]},
 {id:'pixel-sprite-creation',re:/(?:独立游戏|游戏).{0,12}(?:像素精灵|逐帧动画)|(?:像素精灵|精灵动画).{0,12}(?:游戏|逐帧|动画)/i,subject:'像素精灵与逐帧动画',intent:'像素美术制作',subjectTerm:'pixel sprite animation',subjectAliases:['pixel sprite animation','pixel art sprite editor','像素精灵','逐帧动画'],intentTerm:'sprite animation',intentAliases:['sprite animation','pixel art','像素动画'],modality:'精灵绘制与动画',modalityTerms:['sprite','animation'],modalityAliases:['sprite','animation','pixel art'],primaryQuery:'pixel sprite animation',direct:[['像素精灵编辑器','pixel sprite editor'],['逐帧像素动画','pixel art animation editor'],['开源像素美术项目','open source pixel art']],adjacent:[['精灵动画工作流','sprite animation workflow'],['游戏美术资源','game art assets']],tools:[['像素画编辑器','open source pixel art editor'],['逐帧动画工具','sprite animation software'],['游戏素材工具','game asset tools']]},
 {id:'local-llm-chat',re:/(?:本地|离线|自己电脑|本机).{0,12}(?:跑|运行|用|使用).{0,10}(?:\bai\b|大模型|llm).{0,10}(?:对话|聊天)|(?:本地|离线).{0,10}(?:ai对话|大模型对话)|(?:ai对话|大模型聊天).{0,10}(?:本地|离线)/i,subject:'本地 AI 对话',intent:'本地运行与对话',subjectTerm:'local LLM chat',subjectAliases:['local LLM','offline AI chat','本地AI对话','大模型对话','ollama','llama.cpp'],intentTerm:'local inference',intentAliases:['local inference','offline chat','self-hosted AI','本地运行','离线对话'],modality:'对话',modalityTerms:['chat','conversation'],modalityAliases:['chat','conversation','对话'],primaryQuery:'local LLM chat',direct:[['本地大模型运行','local LLM runtime'],['离线 AI 对话','offline AI chat'],['模型本地推理','local model inference']],adjacent:[['自托管模型服务','self-hosted LLM server'],['本地模型管理','local model manager']],tools:[['模型运行工具','Ollama llama.cpp'],['对话界面','Open WebUI AnythingLLM']]},
 {id:'local-image-generation',re:/(?:本地|离线|自己电脑|本机).{0,14}(?:ai绘图|ai画图|画图|图片生成|图像生成)|(?:ai绘图|ai画图|图片生成|图像生成).{0,14}(?:本地|离线|不要.{0,5}会员)/i,subject:'本地 AI 绘图',intent:'本地图像生成',subjectTerm:'local AI image generation',subjectAliases:['local AI image generation','offline image generation','本地AI绘图','本地AI画图','stable diffusion','comfyui'],intentTerm:'local image generation',intentAliases:['local image generation','offline image generation','本地生成','本地推理'],modality:'图像生成',modalityTerms:['image generation','text to image'],modalityAliases:['image generation','text to image','AI绘图'],primaryQuery:'local AI image generation',searchQueries:['Stable Diffusion local image generation','ComfyUI image generation'],direct:[['本地 AI 图像生成','local AI image generation'],['Stable Diffusion 本地绘图','Stable Diffusion local'],['ComfyUI 工作流','ComfyUI image generation']],adjacent:[['图生图与控制网络','image to image ControlNet'],['本地模型管理','local diffusion model manager']],tools:[['图像增强与放大','AI image upscaling'],['图片后期处理','open source image editor']]},
 {id:'terminal-fun',re:/(?:终端|命令行|terminal|cli).{0,18}(?:字符动画|ascii动画|ascii彩蛋|彩蛋|整活|好玩)|(?:字符动画|ascii动画|ascii彩蛋|终端彩蛋|cli彩蛋).{0,18}(?:终端|命令行|terminal|cli)/i,subject:'终端趣味与字符动画',intent:'终端动画与彩蛋探索',subjectTerm:'terminal ASCII animation',subjectAliases:['terminal ASCII animation','terminal easter eggs','terminal toys','ASCII aquarium','终端字符动画','字符动画','终端彩蛋','命令行彩蛋','matrix rain'],intentTerm:'CLI toys',intentAliases:['CLI toys','terminal easter eggs','ASCII animation','终端动画'],modality:'终端交互',modalityTerms:['terminal','CLI'],modalityAliases:['terminal','CLI','ASCII'],primaryQuery:'terminal ASCII animation',searchQueries:['terminal easter eggs','CLI toys'],direct:[['终端字符动画','terminal ASCII animation'],['终端趣味彩蛋','terminal easter eggs'],['ASCII 水族馆与字符画','terminal ASCII art']],adjacent:[['命令行趣味小工具','CLI toys'],['终端信息与天气展示','terminal dashboard']],tools:[['终端模拟器','terminal emulator'],['Shell 与命令行工具','shell utilities']]},
 {id:'live-coding-music',re:/(?:写代码|编程|代码).{0,18}(?:现场编曲|编曲|音乐实验|音乐创作)|(?:现场编曲|代码编曲|编程音乐|live coding music|algorithmic music)/i,subject:'代码编曲与音乐实验',intent:'用代码创作音乐',subjectTerm:'live coding music',subjectAliases:['live coding music','algorithmic music','现场编曲','代码编曲','编程音乐','程序化音乐'],intentTerm:'music composition',intentAliases:['music composition','live coding','algorithmic composition','代码创作音乐'],modality:'代码驱动音乐',modalityTerms:['code-based music','live coding'],modalityAliases:['code-based music','live coding','algorithmic composition'],primaryQuery:'live coding music',searchQueries:['Sonic Pi music coding','algorithmic music composition'],direct:[['现场代码编曲','live coding music'],['编程音乐创作','code music composition'],['Sonic Pi 现场音乐编程','Sonic Pi live coding']],adjacent:[['程序化音乐生成','algorithmic music composition'],['音乐合成与声音实验','music synthesis experiment']],tools:[['代码音乐环境','music programming environment'],['数字音频工作站','open source digital audio workstation']]},
 {id:'cross-platform-video-editor',re:/(?:跨平台|多平台|免费|开源|非线性|多轨).{0,18}(?:视频剪辑|视频编辑|剪辑软件|视频编辑器)|(?:视频剪辑|视频编辑|剪辑软件|视频编辑器).{0,18}(?:跨平台|多平台|非线性|多轨|免费|开源)/i,subject:'跨平台视频剪辑',intent:'非线性视频编辑',subjectTerm:'open source cross platform video editor',subjectAliases:['open source cross platform video editor','cross platform video editor','nonlinear video editor','跨平台视频编辑','非线性视频剪辑','视频剪辑软件'],intentTerm:'video editing',intentAliases:['video editing','video editor','nonlinear editing','非线性编辑'],modality:'桌面视频编辑',modalityTerms:['desktop video editor','nonlinear editor'],modalityAliases:['desktop video editor','nonlinear editor'],primaryQuery:'open source cross platform video editor',searchQueries:['nonlinear video editor','Kdenlive Shotcut video editor'],direct:[['跨平台开源视频编辑器','open source cross platform video editor'],['非线性视频剪辑软件','nonlinear video editor']],adjacent:[['无损视频裁剪','lossless video cutter'],['开源三维与视频后期','open source video post production']],tools:[['视频转码与处理','FFmpeg video processing'],['字幕制作','open source subtitle editor']]},
 {id:'home-media-library',re:/(?:批量|本地|电影|视频|影音|转码).{0,30}(?:家庭影院|媒体服务器|电影库|影音库|媒体库)|(?:家庭影院|媒体服务器|电影库|影音库|媒体库).{0,30}(?:转码|电影|视频|影音|批量)/i,subject:'家庭影音与媒体库',intent:'视频转码与家庭媒体服务',subjectTerm:'self hosted home media server',subjectAliases:['self hosted home media server','home media library','家庭影院','家庭媒体库','私有电影库'],intentTerm:'video transcoding',intentAliases:['video transcoding','media server','视频批量转码','家庭影音服务'],modality:'本地影音管理',modalityTerms:['self hosted media','local media'],modalityAliases:['self hosted media','local media','自托管'],primaryQuery:'video transcoding',searchQueries:['self hosted media server','Jellyfin home media library'],direct:[['视频批量转码','video transcoding'],['自托管家庭媒体服务器','self hosted media server']],adjacent:[['开源媒体播放器','open source media player'],['家庭媒体中心','home theater media center']],tools:[['媒体格式处理','FFmpeg media processing'],['本地媒体播放','mpv media player']]},
 {id:'self-hosted-photo-backup',re:/(?:家里|本地|自己电脑|私有|自托管|离线|家庭).{0,20}(?:照片|相册|图片).{0,14}(?:备份|同步|云|服务器|管理)|(?:照片|相册|图片).{0,14}(?:备份|云|服务器|同步).{0,20}(?:家里|本地|自己电脑|私有|自托管|离线|家庭)/i,subject:'私有照片备份',intent:'自托管相册与照片备份',subjectTerm:'self hosted photo backup',subjectAliases:['self hosted photo backup','private photo cloud','家庭照片备份','私有照片备份','自托管相册','照片备份服务器'],intentTerm:'photo backup server',intentAliases:['photo backup server','self hosted photo management','相册备份','照片云备份'],modality:'本地优先与自托管',modalityTerms:['self hosted','local first'],modalityAliases:['self hosted','local first','本地','自托管'],primaryQuery:'self hosted photo backup',searchQueries:['Immich self hosted photo management','PhotoPrism private photo cloud'],direct:[['自托管照片备份','self hosted photo backup'],['Immich 照片管理','Immich photo backup'],['PhotoPrism 私有相册','PhotoPrism self hosted']],adjacent:[['桌面照片管理','desktop photo management'],['跨设备文件同步','Syncthing photo sync']],tools:[['重复照片清理','duplicate photo finder'],['照片同步与备份','photo backup synchronization']]}
];
function cleanSubjectPrefix(text){return cleanIntentText(text).replace(/(?:开源|免费|离线|本地|Windows|Linux|macOS|浏览器|免登录|免安装|云端|会员|软件|工具|项目|平台|相关|方面|风格的|风格|一个|一些)/gi,' ').replace(/\s+/g,' ').trim();}
function aliasesForEntity(entity,raw=''){const matched=entity.aliases.find(a=>contains(raw,canon(a)));return [...new Set([matched,entity.subject,...entity.aliases].filter(Boolean))];}
function taskSearchQueries(task,raw){
 const q=String(raw||'').toLowerCase();
 if(task.id==='download-manager'){
  if(/linux|服务器|命令行|nas|无头|headless|cli/.test(q))return ['aria2 download tool','pyLoad download manager','command line download manager'];
  return ['desktop download manager','download queue resume interrupted downloads','aria2 download manager'];
 }
 if(task.id==='matlab-alternative'){
  if(/julia|微分方程|differential equation|技术计算/.test(q))return ['Julia language','GNU Octave','Scilab'];
  if(/python|numpy|scipy|曲线拟合|误差分析|论文用图|scientific plotting/.test(q))return ['Python NumPy SciPy','Matplotlib','GNU Octave'];
  if(/simulink|modelica|框图|动态系统/.test(q))return ['OpenModelica','Scilab','GNU Octave'];
  if(/控制|传递函数|状态空间|阶跃响应|control system/.test(q))return ['python-control','GNU Octave','Scilab'];
  return ['GNU Octave','Scilab','Julia language'];
 }
 if(task.id==='csv-excel-library')return ['XlsxWriter','tablib','Python CSV Excel library'];
 return task.searchQueries||[];
}
function discoveryPlan(query,translated=''){
 const raw=canon(query),tr=canon(translated);if(!raw)return null;
 // Keep the classical three-body physics problem separate from the Three Body franchise.
 if((/三体问题/.test(raw)||(/三体/.test(raw)&&/(?:模拟|仿真|轨道|引力|物理|simulation|orbit|gravity)/i.test(raw)))&&!/(?:二创|二次创作|同人|粉丝创作|fanfiction|fan art|fan-made)/i.test(raw))return null;
 const constraints=extractConstraints(raw);
 const exclusions=extractExclusions(raw);
 const videoDownloaderIntent=/(?:视频下载(?:器|工具|管理器)?|下载视频|(?:youtube|bilibili|b站|哔哩哔哩|抖音).{0,12}下载|下载.{0,12}(?:youtube|bilibili|b站|哔哩哔哩|抖音)|\b(?:video|youtube|bilibili)\s+(?:download(?:er| manager)?|downloader)\b|\b(?:youtube|bilibili)\s+video\s+download(?:er| manager)?\b)/i.test(raw)&&!exclusions.includes('video-downloader');
 const torrentClientIntent=/(?:\b(?:bt|bittorrent|torrent)\s*(?:client|downloader|download manager)\b|\bmagnet(?:\s+link)?\s+(?:client|downloader|download manager)\b|(?:bt|bittorrent|torrent).{0,8}(?:客户端|下载器|下载管理器|下载管理)|(?:种子|磁力链接).{0,8}(?:客户端|下载器|下载管理器|下载管理|工具))/i.test(raw)&&!exclusions.includes('torrent-client');
 // Keep these distinct from general download management; otherwise the generic
 // "视频" creation marker could turn them into an unrelated custom-topic plan.
 if(videoDownloaderIntent||torrentClientIntent)return null;
 const task=taskBridges.find(x=>x.re.test(raw));
 const entity=discoveryEntities.find(e=>e.aliases.some(a=>contains(raw,canon(a))||(tr&&contains(tr,canon(a)))));
 if(task&&!entity){const laneItems=rows=>(rows||[]).map(([label,query,requiredAny,requiredAll])=>({label,query,requiredAny,requiredAll}));const lanes=[
  {id:'direct',title:'直接解决当前需求',description:'优先寻找能够完成这项任务的项目。',note:'使用形态、系统兼容性和部署要求以项目文档为准。',items:laneItems(task.direct)},
  {id:'adjacent',title:'相邻方案与相关项目',description:'寻找同类实现、替代方案和相关工作流。',note:'这些项目与当前任务相邻，具体能力以项目文档为准。',items:laneItems(task.adjacent)},
  {id:'tools',title:'配套工具与工作流',description:'补充完成任务所需的工具和开发框架。',note:'配套工具不一定独立完成全部任务。',items:laneItems(task.tools)}
 ];return {id:task.id,subject:task.subject,subjectTerm:task.subjectTerm,subjectAliases:task.subjectAliases,intent:task.intent,intentTerm:task.intentTerm,intentAliases:task.intentAliases,modality:task.modality,modalityTerms:task.modalityTerms,modalityAliases:task.modalityAliases,input:task.input||'',output:task.output||'',summary:task.summary||'',alternativeTo:task.alternativeTo||'',strictDirectEvidence:!!task.strictDirectEvidence,weights:{subject:3,intent:2,modality:1.2},constraints,exclusions:extractExclusions(raw),primaryQuery:task.primaryQuery,searchQueries:taskSearchQueries(task,raw),lanes};}
 const markers=[];for(const group of creationMarkers)for(const term of group.terms){const t=canon(term),at=raw.indexOf(t);if(at>=0)markers.push({group,term:t,at});}
 if(task&&entity&&!markers.some(x=>x.group.id==='art'))markers.push({group:{id:'art',label:task.modality||'创作工具',aliases:task.modalityAliases||[]},term:task.modality||'创作工具',at:raw.length});
 const infoIntent=/(?:资料|背景|世界观|设定集|了解|介绍|相关项目|信息检索|研究一下|学习一下|想研究|想了解|想找)/i.test(raw);
 if(!markers.length&&!entity)return null;
 const topicOnly=!!entity&&!markers.length&&!infoIntent;
 markers.sort((a,b)=>a.at-b.at||b.term.length-a.term.length);
 const fan=markers.find(x=>x.group.id==='fanwork');
 // Do not turn ordinary functional tool requests (e.g. “把长视频剪成短视频”)
 // into fictional-theme discovery journeys. Custom topics need an explicit creative/theme cue.
 const priority=['fanwork','simulation','game','interactive','video','writing','art'];
 const chosen=fan||priority.map(id=>markers.find(x=>x.group.id===id)).find(Boolean)||markers[0];
 let subject='';
 if(entity)subject=entity.subject;
 else if(chosen){let at=chosen.at;subject=cleanSubjectPrefix(raw.slice(0,at));}
 if(!subject||subject.length<2)return null;
 const genericSubjects=new Set(['游戏','视频','剪辑','视频剪辑','互动','互动网站','小说','写作','动画','绘画','模拟','仿真','开发','设计','制作','创作','工具','软件','网站','网页','音乐','编曲']);
 if(!entity&&!fan&&!infoIntent&&genericSubjects.has(subject))return null;
 const modalitySet=new Set(markers.map(x=>x.group.id));
 const intentLabel=infoIntent&&!markers.length?'资料探索':topicOnly?'主题探索':fan?'二次创作':chosen?.group.label||task?.intent||'主题探索';
 const intentAliases=infoIntent&&!markers.length?['资料','背景','世界观','wiki','documentation','reference']:topicOnly?[]:fan?fan.group.aliases:chosen?.group.aliases||task?.intentAliases||[];
 let toolRows=[];
 if(task&&entity){toolRows=[...task.direct,...task.adjacent,...task.tools].map(([label,q])=>[label+'（辅助工具）',q]);}
 else if(infoIntent&&!markers.length)toolRows=[['知识库与资料整理','knowledge management tools'],['文献与引用管理','reference manager'],['数字图书馆与资料检索','digital library search']];
 else if(topicOnly)toolRows=[['互动叙事工具','interactive fiction engine'],['游戏开发工具','game development engine'],['视觉创作工具','digital art software'],['视频制作工具','video editing software']];
 else if(fan&&!modalitySet.has('game')&&!modalitySet.has('video')&&!modalitySet.has('art')&&!modalitySet.has('writing')&&!modalitySet.has('music'))toolRows=[
  ['三维场景与建模','3d modeling software',['3d modeling','3d scene','blender','三维建模']],
  ['视频剪辑与后期','video editing software',['video editor','video editing','timeline','视频剪辑']],
  ['动画与逐帧制作','2d animation software',['animation','sprite','逐帧','动画']],
  ['数字绘画与概念设计','digital painting software',['digital painting','illustration','concept art','绘画','像素画']],
  ['游戏与互动作品开发','game development engine',['game engine','game development','游戏引擎','游戏开发']],
  ['音乐与声音设计','digital audio workstation',['audio workstation','music production','audio editing','音频','编曲']]
 ];
 else {
  if(modalitySet.has('game'))toolRows.push(['游戏引擎','game development engine'],['视觉小说引擎','visual novel engine'],['3D 游戏开发','3d game engine'],['游戏素材制作','game asset creation tools']);
  if(modalitySet.has('simulation'))toolRows.push(['科学计算与物理仿真','scientific computing physics simulation'],['交互式科学可视化','interactive scientific visualization'],['3D 场景可视化','3d visualization tools']);
  if(modalitySet.has('video'))toolRows.push(['视频剪辑','video editing software'],['2D 动画制作','2d animation software'],['3D 动画制作','3d animation software'],['动效与合成','motion graphics compositing']);
  if(/字幕|subtitle/i.test(raw))toolRows.push(['字幕编辑与校对','subtitle editing software'],['语音识别与转录','speech recognition transcription'],['双语字幕制作','bilingual subtitle tools']);
  if(modalitySet.has('writing'))toolRows.push(['小说写作工具','creative writing software'],['互动小说引擎','interactive fiction engine'],['剧本与故事结构','screenwriting software'],['知识与资料整理','research writing tools']);
  if(modalitySet.has('art'))toolRows.push(['数字绘画','digital painting software'],['3D 建模','3d modeling software'],['像素画与精灵动画','pixel art editor'],['角色与概念设计','concept art tools']);
  if(modalitySet.has('music'))toolRows.push(['数字音频工作站','digital audio workstation'],['乐谱与打谱工具','music notation editor'],['MIDI 编曲','MIDI music composition'],['音频后期处理','audio editing software']);
  if(modalitySet.has('interactive'))toolRows.push(['互动网页开发','interactive web development'],['WebGL 与 3D 网页','WebGL three.js'],['互动叙事工具','interactive fiction engine'],['可视化与原型','web prototyping tools']);
  if(!toolRows.length)toolRows=[['互动小说与叙事','interactive fiction engine'],['游戏开发','game development engine'],['动画制作','2d animation software'],['数字绘画','digital art software'],['视频剪辑','video editing software']];
 }
 toolRows=[...new Map(toolRows.map(x=>[x[1],x])).values()];
 let directRows,adjacentRows;
 if(entity){directRows=entity.direct;adjacentRows=infoIntent&&!markers.length?(entity.information||entity.adjacent):entity.adjacent;}
 else {directRows=[[subject+' 相关项目',subject]];adjacentRows=fan?[[subject+' 同人创作',subject+' fanfiction'],[subject+' 粉丝艺术',subject+' fan art'],[subject+' 粉丝游戏',subject+' fan game'],[subject+' 互动作品',subject+' fan interactive']]:[[subject+' 同类创作',subject+' creative project'],[subject+' 相关应用',subject+' application']];}
 const subjectAliases=entity?aliasesForEntity(entity,raw):[subject];
 const modalityAliases=[...new Set(markers.filter(x=>x.group.id!==chosen?.group.id).flatMap(x=>x.group.aliases))];
 const direct=directRows.map(([label,q,requiredAny])=>({label,query:q,requiredAny})),adjacent=adjacentRows.map(([label,q,requiredAny])=>({label,query:q,requiredAny})),tools=toolRows.map(([label,q,requiredAny])=>({label,query:q,requiredAny}));
 const lanes=[
  {id:'direct',title:infoIntent&&!markers.length?'主题与原始资料':'主题直接相关',description:'先寻找作品、主题本身及有直接证据的项目。',note:'直接相关需要项目名称、说明或文档提供主题证据。',items:direct},
  {id:'adjacent',title:infoIntent&&!markers.length?'相关资料与延伸内容':'相邻创作与衍生作品',description:infoIntent&&!markers.length?'扩展到背景、资料库、设定与相关研究。':'寻找同人、粉丝艺术、游戏、模组和互动作品。',note:'这些内容与主题有关联，但不一定是官方或专属项目。',items:adjacent},
  {id:'tools',title:infoIntent&&!markers.length?'资料整理与研究工具':'可以用来创作的工具',description:'发现能帮助完成任务的通用工具和开发框架。',note:'这些是辅助工具，不代表它们本身与该作品有关。',items:tools}
 ];
 const modalityLabel=[...modalitySet].filter(x=>x!==chosen?.group.id).map(id=>creationMarkers.find(x=>x.id===id)?.label||id).join('、')||(task?.modality||'');
 const intentTerm=fan?'二创':topicOnly?'主题':chosen?.term||task?.intentTerm||'资料';
 let primaryQuery=direct[0]?.query||subject;
 const searchQueries=[...(task?.searchQueries||[])];
 if(fan){
  const wanted=modalitySet.has('video')?/(?:fan film|fan video)/i:modalitySet.has('game')?/(?:fan game)/i:modalitySet.has('art')?/(?:fan art)/i:modalitySet.has('writing')?/(?:fanfiction|fan fiction)/i:null;
  const preferred=wanted?adjacent.find(x=>wanted.test(x.query)):null;
  const explicitFan=direct.find(x=>/fan project/i.test(x.query));
  const modalityQuery=modalitySet.has('game')?subjectAliases[0]+' fan game':modalitySet.has('art')?subjectAliases[0]+' fan art':modalitySet.has('writing')?subjectAliases[0]+' fanfiction':'';
  primaryQuery=preferred?.query||modalityQuery||explicitFan?.query||adjacent.find(x=>/fanfiction|fan project/i.test(x.query))?.query||primaryQuery;
  searchQueries.push(...direct.map(x=>x.query).filter(x=>x!==primaryQuery),...adjacent.map(x=>x.query).filter(x=>x!==primaryQuery));
 }
 else if(infoIntent)searchQueries.push(subject+' lore',subject+' bibliography');
 else if(topicOnly)searchQueries.push(...adjacent.slice(0,2).map(x=>x.query));
 return {id:entity?.key||task?.id||'custom-topic',subject:entity?.label||subject,subjectTerm:entity?.subject||subject,subjectAliases,intent:intentLabel,intentTerm,intentAliases,modality:modalityLabel,modalityTerms:[...modalitySet].filter(x=>x!==chosen?.group.id),modalityAliases:[...modalityAliases,...(task?.modalityAliases||[])],weights:{subject:3,intent:2,modality:modalityAliases.length||task?.modalityAliases?.length?1.2:0},constraints,primaryQuery,searchQueries:[...new Set(searchQueries)].slice(0,6),lanes};
}
function compoundPlan(q){q=String(q||'').toLowerCase();if(!/[\u3400-\u9fff]/.test(q))return null;const has=t=>/^[a-z0-9]+$/i.test(t)?new RegExp('(?:^|[^a-z0-9])'+t+'(?:$|[^a-z0-9])','i').test(q):q.includes(t);for(const [groups,queries,boosts] of compoundRules){if(groups.every(g=>g.split('|').some(has)))return {queries,boosts};}return null;}
function rankLive(items,liveIds,query,mode,terms=[],docFor=()=>null,options={},translated=''){
  const plan=mode==='smart'&&!nameIntent(query,mode)?discoveryPlan(query,translated):null;
  const alternativeTo=plan?.alternativeTo||options.excludeAlternativeTo||'';
  if(alternativeTo)items=items.filter(item=>!isAlternativeTarget(item,alternativeTo));
  const exclusions=[...(plan?.exclusions||[]),...(options.exclusions||[])];
  if(exclusions.includes('video-downloader'))items=items.filter(item=>!isPrimaryVideoDownloader(item));
  if(exclusions.includes('torrent-client'))items=items.filter(item=>!isPrimaryTorrentClient(item));
  let base=bilingualRank(items,query,mode,terms,docFor,options,translated);
  const compound=mode==='smart'&&!nameIntent(query,mode)?compoundPlan(query):null;
  if(compound){
    // A compound expansion is a recall aid, not permission to drop the user's topic anchor.
    // Every expanded candidate must also pass the original structured query (subject + intent).
    const rows=new Map(base.map(r=>[r.item.id,r]));
    const originalEvidence=new Map(rank(items,query,'smart',terms,docFor,{...options,sort:'relevance'}).map(r=>[r.item.id,r]));
    for(const variant of compound.queries){
      for(const r of rank(items,variant,'smart',[],docFor,{...options,sort:'relevance'})){
        if(!(r.tier===0||r.tier===1||(r.tier===2&&r.coverage>=.66)))continue;
        const anchor=originalEvidence.get(r.item.id);if(!anchor)continue;
        const old=rows.get(r.item.id);
        const alt={...anchor,evidence:[...anchor.evidence,'复合需求检索词：'+variant]};
        if(!old||alt.tier<old.tier||(alt.tier===old.tier&&alt.score>old.score))rows.set(r.item.id,alt);
      }
    }
    base=[...rows.values()].sort((a,b)=>a.tier-b.tier||b.score-a.score);
  }
  // Tier-5 phrase matches still carry explicit lexical evidence. Keep them below
  // stronger matches; only raw GitHub hits with no ranking evidence stay hidden.
  if(plan?.strictDirectEvidence){
    const subjectKey=plan.subjectAliases?.[0]||plan.subjectTerm||plan.subject;
    const intentKey=plan.intentAliases?.[0]||plan.intentTerm||plan.intent;
    const direct=[],partial=[];
    for(const row of base){
      const subjectHit=row.evidence?.some(value=>value.startsWith(subjectKey));
      const intentHit=row.evidence?.some(value=>value.startsWith(intentKey));
      if(subjectHit&&intentHit)direct.push(row);
      else if(subjectHit)partial.push({...row,tier:5,score:Math.min(row.score||0,1.2),
        evidence:[...row.evidence,'主题匹配 · 关键功能证据待核查']});
    }
    base=[...direct,...partial.slice(0,10)];
  }
  const weakBase=base.filter(r=>r.tier===5);
  base=base.filter(r=>r.tier<5);
  if(!liveIds.size&&!compound)return [...base,...weakBase];
  const sims=sparseSimilarity(items,query,terms,translated),by=new Map([...base,...weakBase].map(r=>[r.item.id,r]));
  const named=nameIntent(query,mode);
  // Unverified GitHub hits are opt-in and capped; they never fill the default results list.
  const unverifiedLimit=Number.isInteger(options.unverifiedLimit)?Math.max(0,Math.min(10,options.unverifiedLimit)):0;
  if(!named&&unverifiedLimit>0){
    const candidates=items.filter(item=>liveIds.has(item.id.toLowerCase())&&!by.has(item.id))
      .map(item=>({item,tier:5,score:sims.get(item.id)||0,evidence:['GitHub 原站检索命中，功能相关性待核查']}));
    let added=0;for(const candidate of candidates){if(by.has(candidate.item.id))continue;by.set(candidate.item.id,candidate);if(++added>=unverifiedLimit)break;}
  }
  const rows=[...by.values()].map(r=>({...r,vector:sims.get(r.item.id)||0,combined:r.score+(sims.get(r.item.id)||0)*1.2}));
  rows.sort((a,b)=>a.tier-b.tier||b.combined-a.combined||(a.item.githubRank??Infinity)-(b.item.githubRank??Infinity)||a.item.full_name.localeCompare(b.item.full_name));
  let groups=[];for(let r of rows){let g=groups.at(-1);if(!g||g[0].tier!==r.tier||g[0].combined-r.combined>Math.max(.15,g[0].combined*.10))groups.push([r]);else g.push(r);}
  const sort=options.sort||'stars',metric=options.metric||metrics,val=x=>sort==='forks'?metric(x,'forks'):sort==='updated'?Date.parse(x.pushed_at||'')||-1:sort==='created'?Date.parse(x.created_at||'')||-1:metric(x,'stars');
  for(let g of groups)g.sort((a,b)=>(named?(Number(!!a.item.fork)-Number(!!b.item.fork)):0)||(sort==='relevance'?0:val(b.item)-val(a.item))||b.combined-a.combined||(a.item.githubRank??Infinity)-(b.item.githubRank??Infinity)||a.item.full_name.localeCompare(b.item.full_name));
  const ranked=groups.flat();
  if(!named&&/^pdf\s*(?:转换为|转为|转成|转|to|2)\s*(?:word|docx)\s*$/i.test(query.trim())){
    const forward=/pdf[\s_.-]*(?:转换为|转为|转成|转|to|2)[\s_.-]*(?:word|docx)/i;
    const reverse=/(?:word|docx)[\s_.-]*(?:转换为|转为|转成|转|to|2)[\s_.-]*pdf/i;
    const direction=row=>{
      const text=[row.item.name,row.item.description,...(row.item.topics||[])].join(' ');
      return forward.test(text)?0:reverse.test(text)?2:1;
    };
    return ranked.sort((a,b)=>direction(a)-direction(b));
  }
  return ranked;
}
// Evidence-backed lane previews: only when the direct lane is sparse; never
// promote a generic tool to a work-specific hit. No extra network requests.
function rankAssociative(items,liveIds,query,mode,terms=[],docFor=()=>null,options={},translated=''){
 const plan=mode==='smart'&&!nameIntent(query,mode)?discoveryPlan(query,translated):null;
 const alternativeTo=plan?.alternativeTo||options.excludeAlternativeTo||'';
 if(alternativeTo)items=items.filter(item=>!isAlternativeTarget(item,alternativeTo));
 const exclusions=[...(plan?.exclusions||[]),...(options.exclusions||[])];
 if(exclusions.includes('video-downloader'))items=items.filter(item=>!isPrimaryVideoDownloader(item));
 if(exclusions.includes('torrent-client'))items=items.filter(item=>!isPrimaryTorrentClient(item));
 const direct=rankLive(items,liveIds,query,mode,terms,docFor,options,translated);
 if(!plan)return direct;
 const strong=r=>r.tier<=1||(r.tier===2&&r.coverage>=.66);
 const verified=(plan.strictDirectEvidence?[]:direct.filter(strong)).map(r=>({...r,layer:'direct'}));
 const metadata=direct.filter(r=>r.tier===5);
 if(verified.length>=5)return [...verified,...metadata];
 const used=new Set(verified.map(r=>r.item.id.toLowerCase()));
 const lanes={direct:[],adjacent:[],tools:[]};
 const limits={direct:5,adjacent:3,tools:7};
 const evidenceText=item=>canon([item.id,item.repo,item.name,item.description,...(item.features||[]),...cardEvidenceText(item),...(item.topics||[])].filter(Boolean).join(' '));
 for(const lane of plan.lanes){
  if(!lanes[lane.id])continue;
  let count=0;
  for(const direction of lane.items.slice(0,10)){
   if(count>=limits[lane.id])break;
   const rows=rank(items,direction.query,'smart',[],docFor,{...options,sort:'relevance'});
   for(const r of rows){
    if(!strong(r))continue;
    if(Array.isArray(direction.requiredAny)&&direction.requiredAny.length&&!direction.requiredAny.some(term=>evidenceText(r.item).includes(canon(term))))continue;
    if(Array.isArray(direction.requiredAll)&&direction.requiredAll.length&&!direction.requiredAll.every(term=>evidenceText(r.item).includes(canon(term))))continue;
    const key=r.item.id.toLowerCase();if(used.has(key))continue;
    used.add(key);
    lanes[lane.id].push({...r,layer:lane.id,evidence:['发现方向：'+direction.label,...r.evidence]});
    if(++count>=limits[lane.id])break;
   }
  }
 }
 return [...verified,...lanes.direct,...lanes.adjacent,...lanes.tools,...metadata.filter(r=>!used.has(r.item.id.toLowerCase()))];
}
function search(...args){return rank(...args).map(x=>x.item)}
root.RadarSearch={search,rank,bilingualRank,rankLive,rankAssociative,sparseSimilarity,nameScore,nameIntent,exactName,nameLookup,tokens,queryPlan,extractIntent,discoveryPlan,compoundPlan,metrics};})(typeof window==='undefined'?globalThis:window);
