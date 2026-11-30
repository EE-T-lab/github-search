# 第三方依赖与素材清单

- 网站使用原生 JavaScript、HTML 和 CSS，无 npm 或 CDN 运行时依赖。可选翻译由支持的浏览器提供。Python 采集与构建只使用 Python 标准库（PSF License）。
- 工作流使用 GitHub 官方 Actions，均固定到对应发布版本的完整提交 SHA。三个项目均使用 MIT 许可证，适用范围为各 Action 本身。 [checkout](https://github.com/actions/checkout/tree/11bd71901bbe5b1630ceea73d27597364c9af683) · [upload-pages-artifact](https://github.com/actions/upload-pages-artifact/tree/7b1f4a764d45c48632c6b24a0339c27f5614fb0b) · [deploy-pages](https://github.com/actions/deploy-pages/tree/d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e)
- 项目元数据及按需读取的 README 来自 GitHub 官方 REST API，并链接对应原仓库。各项目的版权与授权条款以原仓库为准。站点当前以文字卡片呈现 GitHub 项目。
- 整站许可证由项目维护者另行决定。
