# ✳ Discovery Radar

### Describe it in Chinese. Find an open-source project that does it.

Type what you need in Chinese — `本地录音转文字`, `把 PDF 转成图片`, `Notion 的开源替代`. Discovery Radar expands it into English keywords GitHub understands, returns matching repositories, and shows stars, last update and a link to the original repo.

No account. No install. Open the site and use it.

![live](https://img.shields.io/badge/online-live-2f6f5e?style=flat-square)
![no signup](https://img.shields.io/badge/signup-not_required-2f6f5e?style=flat-square)
[![CI](https://github.com/EE-T-lab/github-search/actions/workflows/ci.yml/badge.svg)](https://github.com/EE-T-lab/github-search/actions/workflows/ci.yml)

**[▶ Open Discovery Radar](https://ee-t-lab.github.io/github-search/)**　|　**[⬇ Download Windows shortcut](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip)**　|　[中文说明](README.md)

<a href="https://ee-t-lab.github.io/github-search/"><img src="docs/screenshots/home.jpg" width="100%" alt="Discovery Radar home: a Chinese search box and project cards"></a>

> The search box sits at the top: type a Chinese task, and the cards below are projects you can open.

## What it solves

- You know the task, but not the English keywords, so nothing comes up.
- You get too many repositories and cannot tell which are still maintained.
- You want an open-source alternative to commercial software, but do not know where to start.

It is not just a leaderboard, and not a hand-picked list. Every result comes from public GitHub repositories, and every card links back to the source.

## How it differs from searching GitHub directly

GitHub's own search depends on precise English keywords and returns a list of repositories. Discovery Radar adds three things:

- **Turns a Chinese task into English keywords**: 「本地录音转文字」 becomes `offline speech to text`.
- **Groups results by use case**: direct matches, adjacent tools and supporting tools, not a pile of same-named repositories.
- **Gives you a changing discovery feed**: browse daily picks and random projects when you have no target.

It is an entry layer for GitHub search. It does not replace GitHub or bypass its API limits.

## Start in 30 seconds

1. Open [ee-t-lab.github.io/github-search](https://ee-t-lab.github.io/github-search/)
2. Type a task: `本地录音转文字` / `把 PDF 转成图片` / `找 Notion 的开源替代品`
3. Open a project to check stars and last update; click ☆ to keep it in your local toolbox.

## What you get

<table>
<tr>
<td width="33%"><img src="docs/screenshots/search.jpg" width="100%" alt="Chinese task search"><br><b>Search in Chinese</b><br>Type 「本地录音转文字」 and it expands to terms such as <code>offline speech to text</code>.</td>
<td width="33%"><img src="docs/screenshots/alternative.jpg" width="100%" alt="Open-source alternatives"><br><b>Find an open-source alternative</b><br>Ask for 「Notion 的开源替代品」 and get direct matches, adjacent tools and supporting tools.</td>
<td width="33%"><img src="docs/screenshots/explore.jpg" width="100%" alt="Random explore"><br><b>Browse with no goal</b><br>Explore random projects; "another batch" keeps going and prioritises ones you have not seen.</td>
</tr>
</table>

## Who it is for

**Good for**: people who know the task but not the English keywords; people looking for an open-source alternative to commercial software; people who want to browse with no goal.

**Not for**: security audits or licence-compliance conclusions; searching private repositories; expecting every project to run out of the box.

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

## Three ways to open it

| Way | Status | How |
|---|---|---|
| **Online** (recommended) | ✅ Live | Click "Open Discovery Radar". No account, no install. |
| **Add to desktop** | ✅ Browser feature | Edge: `…` → **Apps** → **Install this site as an app**; if unavailable, **More tools → Create shortcut** and enable "Open as window". Chrome: `⋮` → **Save and share → Create shortcut**, enable "Open as window". |
| **Windows shortcut** | ✅ Published | Download the [ZIP](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip), unzip and double-click `Discovery-Radar.url`; you can also download the [single .url file](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar.url). |

> End users do **not** need Python, Node.js or any runtime. **Source code (zip/tar.gz)** on the repository page is developer source — not an installer and not the user package.

## Not a one-off leaderboard

- **Daily discovery rotates** and prioritises projects you have not viewed.
- **Random explore feels like browsing a community**, not running a query.
- **Your toolbox is portable**: export bookmarks as HTML, Markdown or JSON.

## Data and limits

Metadata (name, description, stars, forks, last update, topics) comes from the official GitHub REST API; every card links back to the original repository. The discovery feed reads a snapshot collected by GitHub Actions. The workflow attempts to run every 15 minutes, but GitHub may delay or skip scheduled runs, so a fixed refresh interval is not guaranteed. The page distinguishes the last complete collection time, the last successful collection on any route, and each route's health. Use the on-page status to judge data freshness. Live search is sent directly to GitHub from your browser, with anonymous quotas of roughly 10 searches per minute and 60 REST requests per hour per IP; already loaded content remains available after a limit is hit.

There is no unlimited quota and not every GitHub repository is covered. Recommendations are metadata matches — not a security audit, quality endorsement, or confirmation of a project's licence.

## Privacy and copyright

No account and no analytics. Bookmarks, history, hidden repositories and settings stay in your browser. Search terms go to GitHub; GitHub Pages, as the hosting provider, may also log visitor IP and standard network information. Exported HTML / Markdown / JSON files contain the project data you choose to export. Project names and descriptions belong to their original repositories and their licences apply. Report bugs, takedowns and security issues through Issues or [SECURITY.md](SECURITY.md). Discovery Radar is independent of GitHub, Inc. and is not endorsed by it.

## Download

- Windows shortcut (ZIP with the shortcut and a short guide): [Discovery-Radar-Windows-Shortcut.zip](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar-Windows-Shortcut.zip)
- Single shortcut file: [Discovery-Radar.url](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/Discovery-Radar.url)
- Checksums: [SHA256SUMS.txt](https://github.com/EE-T-lab/github-search/releases/download/v0.4.65-user.1/SHA256SUMS.txt)
- All versions: [Releases](https://github.com/EE-T-lab/github-search)

**Note**: these files are internet shortcuts to the live website. They are not standalone offline software and not a traditional installer; the default browser opens the site, and they cannot be used without network access.

## FAQ

**Do I need an account or an install?** No. Open it in a browser. The desktop shortcut and Windows shortcut are entry points, not installers.

**Does it search private repositories?** No. Only public GitHub repositories.

**How often is data refreshed?** The discovery feed is collected by GitHub Actions, which attempts a run every 15 minutes but does not guarantee every scheduled trigger or a fixed refresh interval. The page shows the last complete collection time and per-route health. Live search queries GitHub directly.

**Why do results sometimes shrink or fail?** GitHub's anonymous API is rate-limited, typically about 10 searches per minute and 60 REST requests per hour per IP. Try again later; already loaded content stays available.

**Why does the shortcut not open?** It is only a URL shortcut and needs network access and a default browser. Being offline, changing the default browser, or file blocking will stop it.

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

## Licence

Released under the [MIT License](LICENSE). You may use, modify and distribute it, including commercially, provided the copyright and permission notices are retained. The software is provided "as is", without warranty.
