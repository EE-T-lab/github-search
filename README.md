# Discovery Radar

Discovery Radar 帮你持续探索 GitHub 上有趣、实用、小众和有新意的项目。用中文描述想做的事，或者从今日发现、场景、高星精选和近期推送开始浏览。

**[打开 Discovery Radar](https://ee-t-lab.github.io/github-search/)** · [首次采集与部署通过](https://github.com/EE-T-lab/github-search/actions/runs/46425441712) · [查看更新状态](https://github.com/EE-T-lab/github-search/actions/workflows/refresh.yml)

![Discovery Radar 正式站点首页](docs/screenshots/homepage.jpg)

## 你可以做什么

- 用中文、英文、项目名或 `owner/repo` 搜索。可以试试「本地录音转文字」「把 PDF 转成图片」或 `screen recording`。
- 查看 GitHub 提供的项目简介、Stars、Forks 和更新时间，并打开原仓库或读取 README。
- 从今日发现、场景、项目分类和随便探索浏览。点击「刷新发现」优先看新版快照和未浏览项目，点「换一批」继续探索。
- 使用支持的浏览器把项目介绍翻译成中文，收藏、隐藏和对比项目，也能导出自己的工具箱。

## 数据与更新

每个项目来自 `https://api.github.com`，项目页指向 `https://github.com/{owner}/{repo}`。GitHub Actions 使用仓库自动提供的 `GITHUB_TOKEN`，按新创建、近期开源活动、成熟项目、小众领域分路线采集。计划每 15 分钟运行一轮，GitHub 调度可能延迟。页面显示最近一次成功采集时间。

主动搜索通过浏览器请求 GitHub 官方 REST API。中文搜索会提交原词，并在有英文扩展时再提交一次。获取下一页会继续请求 GitHub。刷新发现先从 Pages 读取已发布的快照，候选用完才发起有限的官方仓库查询。浏览现有候选无需 GitHub 登录，也不会消耗搜索额度。

匿名仓库搜索通常按来源 IP 每分钟最多 10 次，通用匿名 REST 额度通常为每小时 60 次，两者分别计算。网站另设短时请求预算，共享网络和 GitHub 的次级限制也可能使搜索暂时不可用。达到限制后，仍可继续浏览已加载的内容。 [GitHub 搜索 API](https://docs.github.com/en/rest/search/search) · [GitHub REST API 限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)

## 本地运行与自行部署

用 Python 3.11 或更新版运行以下命令，然后打开 [本地预览](http://127.0.0.1:8000)。

```sh
python tools/build_public_site.py --output _site
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

自行部署时，在 GitHub 仓库的 **Settings → Pages → Build and deployment** 选择 **GitHub Actions**，到 **Actions → Refresh and deploy** 运行一次 **Run workflow**。首次发布需要 Actions 成功采集至少一个仓库。免费 GitHub Pages 对公开仓库可用。 [GitHub Pages 部署说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 隐私、版权与反馈

站点无需注册，无统计追踪。收藏、浏览记录、隐藏列表和设置保存在当前浏览器。搜索词直接发送到 GitHub，GitHub 可收到 IP 等常规网络信息。分享文件会包含你选择分享的项目资料。

项目名称和简介来自各 GitHub 仓库，版权与授权条款以原仓库为准。代码或元数据的公开可见性由其各自的权利状态决定。错误、安全问题和下架请求可通过本仓库 Issues 或 [安全说明](SECURITY.md) 反馈。Discovery Radar 是独立项目，与 GitHub 无隶属或背书关系。

## English

Discovery Radar helps you discover useful, unusual, and creative GitHub projects. Browse the scheduled GitHub Actions snapshot or search public repositories directly with GitHub’s REST API. Discovery refresh checks Pages first, with a bounded live search when new candidates run out. Bookmarks, history, hidden repositories, and settings stay in your browser. Discovery Radar is independent of GitHub.
