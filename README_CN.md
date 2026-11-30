# Discovery Radar 中文说明

在线访问入口、使用示例、最新截图及部署方法见 [项目首页](README.md)。

Discovery Radar 支持中文和英文智能搜索、按场景和分类探索、今日发现、随便探索、高星精选、近期项目、收藏、项目详情和工具箱。每条项目记录可以打开 GitHub 官方仓库，也可以查看对应的官方 API 数据。

- **搜索**直接请求 GitHub 仓库搜索接口。支持分页以及有相关词表时的英文扩展。每次主动提交或重新搜索都会绕过页面内缓存。
- **刷新发现**会重新读取 GitHub Pages 上的 Actions 快照，使用实际采集时间。优先展示未浏览候选，候选不足时再使用有限的匿名 GitHub 搜索。
- **更新与额度**由 GitHub Actions 计划每 15 分钟采集。匿名搜索和普通 REST 额度分开计算，GitHub 调度和额度均可能影响候选供应。
- **部署**以公开仓库的 GitHub Actions 为 Pages 发布源，首次手动运行 `Refresh and deploy` 生成非空官方快照。
- **隐私与版权**见 [隐私及来源](docs/compliance/PRIVACY_AND_ATTRIBUTION.md) 和 [第三方清单](docs/compliance/THIRD_PARTY_LICENSES.md)。本站与 GitHub 无隶属或背书关系。
