# ✳ Discovery Radar

### A Chinese-first radar for GitHub projects

**Describe a task in plain language. Find related software, AI tools and overlooked projects on GitHub.**

![live](https://img.shields.io/badge/online-live-2f6f5e?style=flat-square)
![no signup](https://img.shields.io/badge/signup-not_required-2f6f5e?style=flat-square)

**[▶ Open Discovery Radar](https://ee-t-lab.github.io/github-search/)**　|　**[Add to desktop](#three-ways-to-open-it)**　|　**[⬇ Download Windows shortcut](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip)**　|　[中文说明](README.md)

<a href="https://ee-t-lab.github.io/github-search/"><img src="docs/screenshots/home.jpg" width="100%" alt="Discovery Radar home with Chinese search and daily picks"></a>

> Screenshots show the page as captured at that moment; project counts and picks change as data is refreshed.

## Three ways to open it

| Way | Status | How |
|---|---|---|
| **Online** (recommended) | ✅ Live | Click the button above. No account, no install. |
| **Add to desktop** | ✅ Browser feature | Edge: `…` → **Apps** → **Install this site as an app**; if unavailable, **More tools → Create shortcut** and enable "Open as window". Chrome: `⋮` → **Save and share → Create shortcut**, enable "Open as window". |
| **Windows shortcut** | ✅ Published | Download the [ZIP](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip), unzip and double-click `Discovery-Radar.url`; you can also download the [single .url file](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar.url). |

> End users do **not** need Python, Node.js or any runtime. **Source code (zip/tar.gz)** on the repository page is developer source — not an installer and not the user package.

## Start in 30 seconds

1. Open [ee-t-lab.github.io/github-search](https://ee-t-lab.github.io/github-search/)
2. Type a task: `本地录音转文字` / `convert PDF to images` / `open-source Notion alternative`
3. Open a project to check stars and last update; bookmark it to keep it in your local toolbox.

## What you get

<table>
<tr>
<td width="33%"><img src="docs/screenshots/search.jpg" width="100%" alt="Chinese task search"><br><b>Task search</b><br>Chinese queries are expanded with English terms such as <code>offline speech to text</code> and matched to repositories on GitHub.</td>
<td width="33%"><img src="docs/screenshots/alternative.jpg" width="100%" alt="Open-source alternatives"><br><b>Software alternatives</b><br>Ask for "an open-source Notion alternative" and get direct matches, adjacent tools and supporting tools, with a "not feature-identical" note.</td>
<td width="33%"><img src="docs/screenshots/explore.jpg" width="100%" alt="Random explore"><br><b>Random explore</b><br>Browse with no goal; "another batch" keeps going and prioritises projects you have not viewed.</td>
</tr>
</table>

## Live features

| Capability | Status |
|---|---|
| Chinese/English task search, repository-name search, keyword expansion | ✅ Live |
| Daily discovery, use-case categories, top stars, trending, recent, fun projects | ✅ Live |
| Random explore, another batch, continuous browsing, hide items | ✅ Live |
| Alternatives to commercial software | ✅ Live (matched by use case, not feature-identical) |
| Bookmarks, comparison, toolbox export (HTML / Markdown / JSON) | ✅ Live |
| Mobile browser layout | ✅ Live |
| Edge / Chrome desktop shortcut | ✅ Live (browser feature) |

## Why people come back

- **Daily discovery rotates** and prioritises projects you have not viewed.
- **Random explore feels like browsing a community**, not running a query.
- **Your toolbox is portable**: export bookmarks as HTML, Markdown or JSON.

## Data and limits

Metadata (name, description, stars, forks, last update, topics) comes from the official GitHub REST API; every card links back to the original repository. The discovery feed reads a snapshot collected by GitHub Actions, scheduled every 15 minutes (cron configured; actual runs depend on GitHub's scheduler records). GitHub scheduling can be delayed, and the page shows the last successful collection time. Live search is sent directly to GitHub from your browser, with anonymous quotas of roughly 10 searches per minute and 60 REST requests per hour per IP; already loaded content remains available after a limit is hit.

There is no unlimited quota and not every GitHub repository is covered. Recommendations are metadata matches — not a security audit, quality endorsement, or confirmation of a project's licence.

## Privacy and copyright

No account and no analytics. Bookmarks, history, hidden repositories and settings stay in your browser. Search terms go to GitHub; GitHub Pages, as the hosting provider, may also log visitor IP and standard network information. Exported HTML / Markdown / JSON files contain the project data you choose to export. Project names and descriptions belong to their original repositories and their licences apply. Report bugs, takedowns and security issues through Issues or [SECURITY.md](SECURITY.md). Discovery Radar is independent of GitHub, Inc. and is not endorsed by it.

## Download

- Windows shortcut (ZIP with the shortcut and a short guide): [Discovery-Radar-Windows-Shortcut.zip](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip)
- Single shortcut file: [Discovery-Radar.url](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar.url)
- Checksums: [SHA256SUMS.txt](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/SHA256SUMS.txt)
- All versions: [Releases](https://github.com/EE-T-lab/github-search/releases)

**Note**: these files are internet shortcuts to the live website. They are not standalone offline software and not a traditional installer; the default browser opens the site, and they cannot be used without network access.

## Official links

- Live site: <https://ee-t-lab.github.io/github-search/>
- Repository: <https://github.com/EE-T-lab/github-search>
- Data refresh status: <https://github.com/EE-T-lab/github-search/actions/workflows/refresh.yml>
- Security: [SECURITY.md](SECURITY.md)

## For developers

End users do not need this section. Developers should start from the source code, not from the shortcut package in Releases.

```sh
python tools/build_public_site.py --output _site
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

For self-deployment, choose **GitHub Actions** in **Settings → Pages → Build and deployment** and run **Refresh and deploy** once. The first publish needs at least one successful collection.

## Licence status

This repository has not chosen an open-source licence. GitHub users retain the rights to view and fork permitted by GitHub's platform terms; no additional general open-source licence is granted.
