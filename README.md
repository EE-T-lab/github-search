# ✳ Discovery Radar

### 用一句中文，找到能用的开源项目

输入你想做的事，比如「本地录音转文字」「把 PDF 转成图片」「Notion 的开源替代」，它会自动扩展成 GitHub 能识别的英文关键词，返回相关仓库，并附上 Star 数、最近更新时间和原仓库链接。

不用注册，不用安装，打开网页就能用。

![live](https://img.shields.io/badge/online-live-2f6f5e?style=flat-square)
![no signup](https://img.shields.io/badge/signup-not_required-2f6f5e?style=flat-square)
![chinese](https://img.shields.io/badge/search-中文需求-2f6f5e?style=flat-square)
[![CI](https://github.com/EE-T-lab/github-search/actions/workflows/ci.yml/badge.svg)](https://github.com/EE-T-lab/github-search/actions/workflows/ci.yml)

**[▶ 立即在线使用](https://ee-t-lab.github.io/github-search/)**　|　**[⬇ 下载 Windows 快捷入口](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip)**　|　[English](README_EN.md)

<a href="https://ee-t-lab.github.io/github-search/"><img src="docs/screenshots/home.jpg" width="100%" alt="Discovery Radar 首页：一个中文搜索框和项目卡片"></a>

> 首页最上方是搜索框：输入一句中文需求，下面就是可以点开的项目卡片。

## 它解决什么问题

- 知道想做什么，但不知道对应的英文关键词，搜不出来；
- 搜到一堆项目，不知道哪个还在维护、最近有没有更新；
- 想要某个商业软件的开源替代，不知道从哪找、哪些只是「有点像」。

它不是单纯的排行榜，也不是人工精选。所有结果都来自 GitHub 公开仓库，每张卡片都能跳回原仓库核对。

## 和直接在 GitHub 搜有什么不同

GitHub 自带的搜索更依赖准确的英文关键词，返回的是一串仓库。Discovery Radar 多做三件事：

- **先把中文意图翻译成英文关键词**：你说「本地录音转文字」，它去搜 `offline speech to text`；
- **按用途组织结果**：直接替代、相邻方案、配套工具放在一起，而不是一堆同名仓库；
- **给一个每天变化的发现流**：没有明确目标时，也能浏览今日发现和随机项目。

它仍然是 GitHub 搜索的入口层，不替代 GitHub，也不绕过 GitHub 的 API 限制。

## 30 秒上手

1. 打开 [ee-t-lab.github.io/github-search](https://ee-t-lab.github.io/github-search/)
2. 输入一句需求：`本地录音转文字` / `把 PDF 转成图片` / `找 Notion 的开源替代品`
3. 点开项目查看 Star、更新时间与原始仓库；点 ☆ 收藏，下次在「我的收藏」继续

## 一眼看懂

<table>
<tr>
<td width="33%"><img src="docs/screenshots/search.jpg" width="100%" alt="中文需求搜索"><br><b>说中文，也能搜</b><br>输入「本地录音转文字」，自动扩展 <code>offline speech to text</code> 等英文词。</td>
<td width="33%"><img src="docs/screenshots/alternative.jpg" width="100%" alt="商业软件平替"><br><b>找商业软件的开源替代</b><br>「找 Notion 的开源替代品」，给出直接替代、相邻方案与配套工具。</td>
<td width="33%"><img src="docs/screenshots/explore.jpg" width="100%" alt="随便探索"><br><b>没目标时，随便逛</b><br>随机浏览项目，点「换一批」继续，优先展示还没看过的。</td>
</tr>
</table>

## 适合谁，不适合谁

**适合**：知道要做什么、但卡在英文关键词的人；想找商业软件开源替代的人；没有明确目标、想随便逛的人。

**不适合**：需要安全审计或许可证合规结论的人；想搜索私有仓库的人；要求每个项目都能直接运行的人。

## 已上线功能

| 能力 | 状态 |
|---|---|
| 中文/英文需求搜索、仓库名搜索、英文关键词扩展 | ✅ 已上线 |
| 今日发现、场景分类、高星精选、近期热门、近期推送、趣味与互动 | ✅ 已上线 |
| 随便探索、换一批、连续浏览、隐藏不感兴趣 | ✅ 已上线 |
| 商业软件平替意图探索 | ✅ 已上线（按用途匹配，不承诺功能完全相同） |
| 收藏、对比、工具箱导出（网页 / Markdown / JSON） | ✅ 已上线 |
| 手机浏览器访问 | ✅ 已上线 |
| Edge / Chrome 创建桌面快捷方式 | ✅ 已上线（浏览器功能） |

## 三种打开方式

| 方式 | 状态 | 怎么做 |
|---|---|---|
| **在线使用**（推荐） | ✅ 已上线 | 点上方「立即在线使用」，浏览器直接打开，无需注册、无需安装 |
| **添加到桌面** | ✅ 浏览器自带功能 | Edge：`…` → **应用** → **将此站点安装为应用**；若没有该入口，用 **更多工具 → 创建快捷方式** 并勾选「在窗口中打开」。Chrome：`⋮` → **保存并分享 → 创建快捷方式**，勾选「在窗口中打开」 |
| **Windows 快捷入口** | ✅ 已发布 | 下载 [ZIP](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip) 解压后双击 `Discovery-Radar.url`；也可以直接下载 [单个 .url 文件](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar.url) 放到桌面 |

> **普通用户不需要安装 Python、Node.js 或任何运行环境。** 仓库页右侧的 **Source code (zip/tar.gz)** 是开发者源码，**不是**安装包，也不是本项目的用户版。

## 不是一次性热榜

- **今日发现每天换**：优先展示尚未浏览的项目，不是一成不变的热榜。
- **随便探索像逛社区**：没有明确需求时，也能遇到没见过的东西。
- **收藏能带走**：收藏、隐藏、对比，导出成网页 / Markdown / JSON。

## 数据从哪来

项目名称、简介、Star、Fork、更新时间和主题标签来自 GitHub 官方 REST API，每张卡片都能跳回原仓库核对。发现页读取 GitHub Actions 定时采集的云端快照。工作流计划每 15 分钟尝试一次，但 GitHub 可能延迟或跳过定时运行，不保证固定更新间隔；页面分别显示最近完整采集时间、任一路线最近成功时间，以及各路线的正常、部分成功或失败状态。判断数据新鲜度请以页面状态为准。主动搜索由浏览器直接请求 GitHub：匿名搜索通常按来源 IP 每分钟 10 次、通用 REST 每小时 60 次，达到限制后已加载内容仍可浏览。

本站不承诺无限额度，也不覆盖 GitHub 全部项目；推荐结果来自公开仓库的元数据匹配，**不代表安全审计、质量背书或对项目许可证的确认**。

## 隐私与版权

无需注册，无统计追踪。收藏、浏览记录、隐藏列表和设置只保存在当前浏览器。搜索词会直接发送给 GitHub；GitHub Pages 作为托管方也可能按常规记录访问者 IP 等网络信息。导出的网页 / Markdown / JSON 会包含你选择导出的项目资料。项目名称与简介版权归原仓库，授权条款以原仓库为准。错误、下架与安全问题请通过仓库 Issues 或 [SECURITY.md](SECURITY.md) 反馈。Discovery Radar 是独立项目，与 GitHub, Inc. 无隶属或背书关系。

## 下载

- Windows 快捷入口（ZIP，含快捷方式与使用说明）：[Discovery-Radar-Windows-Shortcut.zip](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip)
- 单个快捷方式文件：[Discovery-Radar.url](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar.url)
- 校验值：[SHA256SUMS.txt](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/SHA256SUMS.txt)
- 全部版本：[Releases](https://github.com/EE-T-lab/github-search/releases)

**说明**：上述文件是联网网页快捷入口，不是独立离线软件，也不是传统安装包；双击后由默认浏览器打开线上站点，断网时无法使用。

## 常见问题

**需要注册或安装吗？** 不需要。浏览器打开就能用；添加到桌面和 Windows 快捷方式只是入口，不是安装包。

**搜的是私有仓库吗？** 不是，只搜索 GitHub 公开仓库。

**数据多久更新一次？** 发现流由 GitHub Actions 定时采集，工作流计划每 15 分钟尝试一次，但不保证每次触发或固定更新间隔；页面显示最近完整采集时间和各路线状态。主动搜索是实时请求 GitHub。

**为什么有时结果变少或提示失败？** GitHub 匿名 API 有频率限制，通常按来源 IP 每分钟 10 次搜索、每小时 60 次 REST 请求；稍后再试即可，已加载内容仍可浏览。

**双击快捷方式为什么打不开？** 它只是网址快捷方式，需要联网和默认浏览器；断网、改了默认浏览器或文件被拦截时都会打不开。

## 官方入口

- 线上站点：<https://ee-t-lab.github.io/github-search/>
- GitHub 仓库：<https://github.com/EE-T-lab/github-search>
- 数据更新状态：<https://github.com/EE-T-lab/github-search/actions/workflows/refresh.yml>
- 安全与反馈：[SECURITY.md](SECURITY.md)

## 开发者

普通用户无需阅读本节。开发者请从源码开始，不要使用 Release 中的快捷方式包作为开发环境。

构建、测试与部署说明：

```sh
python tools/build_public_site.py --output _site
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

自行部署时，在仓库 **Settings → Pages → Build and deployment** 选择 **GitHub Actions**，运行一次 **Refresh and deploy**。首次发布需要 Actions 成功采集至少一个仓库。

## 许可证

本项目采用 [MIT License](LICENSE)。你可以自由使用、修改、分发，包括商业使用，只需保留版权声明和许可证声明。软件按“原样”提供，不附带担保。

---

<sub>Discovery Radar · 独立项目发现工具 · 非 GitHub 官方站点</sub>
