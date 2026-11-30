/**
 * ORDER-047-F2: Discovery Radar 前端动态图片解析与三级降级挂载模块
 * - 零外部依赖，不修改主站刷新、搜索或随机推荐逻辑。
 * - 支持任意新发现的 GitHub 仓库：实时解析 README 相对路径、剔除徽章与 Logo、识别动图与比例。
 * - 三级降级：CDN 主链 -> GitHub 原链 -> 静默移除图片容器，退回清爽文字卡片（零破图、零抖动）。
 * - 浏览器端运行 100% 匿名，绝不携带任何 Token 或 Cookie，图片请求统一带 referrerpolicy="no-referrer"。
 */
(function (globalScope) {
  "use strict";

  const EXCLUDE_URL_RE =
    /(shields\.io|badgen\.net|img\.shields|codecov\.io|coveralls\.io|travis-ci|circleci\.com|star-history\.com|contrib\.rocks|repobeats\.axiom|workflows\/.+\/badge|opencollective\.com|patreon\.com|ko-fi\.com|buymeacoffee\.com|sponsor|donate|badges?\/|\/badge\.|app-?store|google-?play|f-?droid|flathub\.org\/assets\/badges|avatars\.githubusercontent\.com|opengraph\.githubassets\.com|gravatar\.com|favicon)/i;

  const LOGO_HINT_RE =
    /(^|[/_\-\s])(logo|icon|wordmark|logotype|brand|mascot|emblem|avatar|banner[-_]?text|header[-_]?logo)([/_\-\.\s]|$)/i;

  const POSITIVE_SECTION_RE =
    /(screenshot|preview|demo|showcase|gallery|feature|usage|interface|ui|gui|example|result|output|gameplay|in action|tour|overview|截图|界面|效果|演示|预览|作品|运行)/i;

  const NEGATIVE_SECTION_RE =
    /(sponsor|backers?|donat|contribut|acknowledge|credit|license|install|badge|support us|赞助|致谢|许可)/i;

  const POSITIVE_ALT_RE =
    /(screenshot|screen[-_]?shot|preview|demo|ui|gui|interface|dashboard|editor|canvas|workspace|workflow|result|before[-_]?after|compare|map|3d|render|gameplay|window|app[-_]?view|截图|界面|效果|对比|实机|演示)/i;

  function normalizePosixPath(pathStr) {
    const parts = pathStr.split("/");
    const out = [];
    for (const part of parts) {
      if (!part || part === ".") continue;
      if (part === "..") {
        if (out.length === 0) return null;
        out.pop();
      } else {
        out.push(part);
      }
    }
    return out.join("/");
  }

  function resolveRepoMediaUrl(rawRef, ownerRepo, defaultBranch = "main", readmePath = "README.md") {
    let ref = (rawRef || "").trim();
    if (!ref || /^(data:|mailto:|javascript:|#)/i.test(ref)) {
      return { rawUrl: "", cdnUrl: "", isRepoHosted: false };
    }
    if (ref.startsWith("//")) ref = "https:" + ref;

    const blobMatch = ref.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\/([^/]+)\/(.+?)(?:\?.*)?$/i);
    if (blobMatch) {
      const [, rRepo, rBranch, rPath] = blobMatch;
      return {
        rawUrl: `https://raw.githubusercontent.com/${rRepo}/${rBranch}/${rPath}`,
        cdnUrl: `https://cdn.jsdelivr.net/gh/${rRepo}@${rBranch}/${rPath}`,
        isRepoHosted: true,
      };
    }

    const rawMatch = ref.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(.+?)(?:\?.*)?$/i);
    if (rawMatch) {
      const [, rRepo, rBranch, rPath] = rawMatch;
      return {
        rawUrl: ref,
        cdnUrl: `https://cdn.jsdelivr.net/gh/${rRepo}@${rBranch}/${rPath}`,
        isRepoHosted: true,
      };
    }

    if (/^https:\/\//i.test(ref)) {
      return { rawUrl: ref, cdnUrl: "", isRepoHosted: false };
    }
    if (/^http:\/\//i.test(ref)) {
      // 非 HTTPS 外部链接默认拒绝
      return { rawUrl: "", cdnUrl: "", isRepoHosted: false };
    }

    let cleanRef = ref.split("?")[0].split("#")[0];
    try { cleanRef = decodeURIComponent(cleanRef); } catch (_) { return { rawUrl: "", cdnUrl: "", isRepoHosted: false }; }
    const baseDir = readmePath.includes("/") ? readmePath.slice(0, readmePath.lastIndexOf("/")) : "";
    const joined = cleanRef.startsWith("/") ? cleanRef.slice(1) : baseDir ? `${baseDir}/${cleanRef}` : cleanRef;
    const norm = normalizePosixPath(joined);
    if (!norm) return { rawUrl: "", cdnUrl: "", isRepoHosted: false };

    const encoded = norm.split("/").map((seg) => encodeURIComponent(seg)).join("/");
    return {
      rawUrl: `https://raw.githubusercontent.com/${ownerRepo}/${defaultBranch}/${encoded}`,
      cdnUrl: `https://cdn.jsdelivr.net/gh/${ownerRepo}@${defaultBranch}/${encoded}`,
      isRepoHosted: true,
    };
  }

  function classifyCategory(ctx) {
    if (/(before[-_]?after|upscale|workflow|node|comfy|prompt|diffusion|llm|rag|ai)/i.test(ctx)) return "ai_output";
    if (/(map|gis|geo|road|3d|cad|mesh|voxel|chart|graph|plot|diagram|visualiz)/i.test(ctx)) return "viz_map_3d";
    if (/(gameplay|game|sandbox|planet|sky|star|rpg|tower|level|physics|interactive)/i.test(ctx)) return "game_interactive";
    if (/(artwork|pixel|render|output|example|gallery|animation|manim|flowchart|export)/i.test(ctx)) return "created_work";
    return "software_ui";
  }

  function parseDynamicRepoMedia(input) {
    const ownerRepo = (input.ownerRepo || "").trim();
    const defaultBranch = (input.defaultBranch || "main").trim();
    const readmePath = (input.readmePath || "README.md").trim();
    const readmeMarkdown = input.readmeMarkdown || "";
    const codeLicense = input.codeLicense || "UNKNOWN";

    const refDefs = Object.create(null);
    const lines = readmeMarkdown.split(/\r?\n/);
    for (const line of lines) {
      const mDef = line.match(/^\s*\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+["'(].*["')])?\s*$/);
      if (mDef) refDefs[mDef[1].trim().toLowerCase()] = mDef[2].trim();
    }

    const candidates = [];
    const rejected = [];
    const seen = new Set();

    function pushRaw(section, alt, rawRef, widthAttr, heightAttr) {
      const resolved = resolveRepoMediaUrl(rawRef, ownerRepo, defaultBranch, readmePath);
      if (!resolved.rawUrl) {
        rejected.push({ ref: rawRef, reason: "非 HTTPS 或无效路径", section });
        return;
      }
      if (seen.has(resolved.rawUrl)) return;

      let pathOnly = resolved.rawUrl;
      try {
        pathOnly = new URL(resolved.rawUrl).pathname.toLowerCase();
      } catch (_) {}

      if (EXCLUDE_URL_RE.test(resolved.rawUrl) || EXCLUDE_URL_RE.test(alt)) {
        rejected.push({ ref: rawRef, url: resolved.rawUrl, reason: "徽章/头像/赞助等装饰图", section });
        return;
      }
      if (pathOnly.endsWith(".svg")) {
        rejected.push({ ref: rawRef, url: resolved.rawUrl, reason: "SVG 矢量徽章或图标", section });
        return;
      }
      if (LOGO_HINT_RE.test(pathOnly) || LOGO_HINT_RE.test(alt)) {
        rejected.push({ ref: rawRef, url: resolved.rawUrl, reason: "项目 Logo 或图标", section });
        return;
      }
      if ((widthAttr && widthAttr < 220) || (heightAttr && heightAttr < 120)) {
        rejected.push({ ref: rawRef, url: resolved.rawUrl, reason: `HTML 标注尺寸过小(${widthAttr || "?"}x${heightAttr || "?"})`, section });
        return;
      }

      seen.add(resolved.rawUrl);
      const isAnimated = /\.(gif|mp4|webm)(\?|$)/i.test(resolved.rawUrl) || /\bgif\b/i.test(alt);

      let score = 65;
      const reasons = ["来源:README"];
      if (POSITIVE_SECTION_RE.test(section)) {
        score += 22;
        reasons.push(`高价值章节(${section})`);
      } else if (NEGATIVE_SECTION_RE.test(section)) {
        score -= 25;
        reasons.push(`低价值章节(${section})`);
      }
      if (POSITIVE_ALT_RE.test(alt) || POSITIVE_ALT_RE.test(resolved.rawUrl)) {
        score += 15;
        reasons.push("命名/描述指向真实界面或效果");
      }
      if (resolved.isRepoHosted || /user-images\.githubusercontent\.com|github\.com\/user-attachments\//i.test(resolved.rawUrl)) {
        score += 8;
        reasons.push("GitHub 原生托管");
      }
      if (isAnimated) {
        score -= 8;
        reasons.push("动图默认禁播(点击才加载)");
      }

      candidates.push({
        repo: ownerRepo,
        section,
        altText: alt,
        originalRef: rawRef,
        rawUrl: resolved.rawUrl,
        cdnUrl: resolved.isRepoHosted && !isAnimated ? resolved.cdnUrl : "",
        visualCategory: classifyCategory(`${section} ${alt} ${resolved.rawUrl}`),
        isAnimated,
        defaultAutoplay: false,
        requiresClickToLoad: isAnimated,
        score,
        reasons,
        codeLicense,
        rightsNotice: `代码许可证 ${codeLicense} 仅覆盖源码；图片版权独立，待核验且不转存。`,
      });
    }

    let currentSection = "README 顶部";
    const inlineRe = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;
    const refRe = /!\[([^\]]*)\]\[([^\]]*)\]/g;
    const imgTagRe = /<img\b([^>]+)>/gi;

    let fence = "";
    for (const line of lines) {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) { if (!fence) fence = marker[1]; else if (fence[0] === marker[1][0] && marker[1].length >= fence.length) fence = ""; continue; }
      if (fence) continue;
      const mHead = line.match(/^\s*(#{1,4})\s+(.+?)\s*#*\s*$/);
      if (mHead) {
        currentSection = mHead[2].trim();
        continue;
      }
      for (const m of line.matchAll(inlineRe)) {
        pushRaw(currentSection, (m[1] || "").trim(), (m[2] || "").trim());
      }
      for (const m of line.matchAll(refRe)) {
        const key = ((m[2] || m[1] || "").trim()).toLowerCase();
        if (refDefs[key]) pushRaw(currentSection, (m[1] || "").trim(), refDefs[key]);
      }
      for (const m of line.matchAll(imgTagRe)) {
        const attrs = m[1] || "";
        const src = (attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || [])[1] ||
                    (attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || [])[2] ||
                    (attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || [])[3] || "";
        const alt = (attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i) || [])[1] || "";
        const w = parseInt(((attrs.match(/\bwidth\s*=\s*["']?(\d+)/i) || [])[1] || ""), 10) || null;
        const h = parseInt(((attrs.match(/\bheight\s*=\s*["']?(\d+)/i) || [])[1] || ""), 10) || null;
        if (src) pushRaw(currentSection, alt.trim(), src.trim(), w, h);
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const primary = candidates[0] || null;
    const displayDecision = primary
      ? {
          mode: primary.requiresClickToLoad ? "click_to_load" : "lazy_thumbnail",
          primaryUrl: primary.cdnUrl || primary.rawUrl,
          fallbackUrl: primary.cdnUrl ? primary.rawUrl : "",
          fallbackRepoUrl: `https://github.com/${ownerRepo}`,
          isAnimated: primary.isAnimated,
          defaultAutoplay: false,
          rightsNotice: primary.rightsNotice,
        }
      : {
          mode: "text_only",
          reason: "未检测到符合条件的真实截图，自动保持清爽文字卡片",
          fallbackRepoUrl: `https://github.com/${ownerRepo}`,
        };

    return {
      schemaVersion: "order047f2.dynamic_media.v1",
      repo: ownerRepo,
      defaultBranch,
      codeLicense,
      displayDecision,
      primaryCandidate: primary,
      candidates,
      rejected,
    };
  }

  /**
   * 将解析结果安全挂载到卡片容器：
   * - 三级回退：primaryUrl (CDN) -> fallbackUrl (GitHub raw) -> 移除图片容器并通知回调。
   * - 图片加载完成后根据 naturalWidth / naturalHeight 自动判断尺寸与 cover/contain 适配。
   */
  function mountDynamicMediaSlot(containerEl, decision, opts) {
    const options = opts || {};
    containerEl.innerHTML = "";
    if (!decision || decision.mode === "text_only") {
      if (typeof options.onFallbackTextOnly === "function") {
        options.onFallbackTextOnly("text_only");
      }
      return;
    }

    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.alt = options.alt || "项目真实界面预览";

    let triedFallback = false;
    img.onload = function () {
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      if (w > 0 && h > 0) {
        const ratio = w / h;
        // 运行时二次拦截：加载后若发现实际尺寸过小或极端横幅，立即静默退回纯文字卡
        if (w < 280 || h < 150 || ratio > 3.8 || ratio < 0.28) {
          containerEl.innerHTML = "";
          if (typeof options.onFallbackTextOnly === "function") {
            options.onFallbackTextOnly(`runtime_dimension_rejected:${w}x${h}`);
          }
          return;
        }
        img.style.objectFit = ratio < 0.78 || ratio > 2.25 ? "contain" : "cover";
        img.style.objectPosition = "center top";
      }
      if (typeof options.onLoaded === "function") {
        options.onLoaded({ src: img.src, width: w, height: h, usedFallback: triedFallback });
      }
    };

    img.onerror = function () {
      if (!triedFallback && decision.fallbackUrl && img.src !== decision.fallbackUrl) {
        triedFallback = true;
        if (typeof options.onSwitchFallback === "function") {
          options.onSwitchFallback(decision.fallbackUrl);
        }
        img.src = decision.fallbackUrl;
        return;
      }
      containerEl.innerHTML = "";
      if (typeof options.onFallbackTextOnly === "function") {
        options.onFallbackTextOnly("all_urls_failed");
      }
    };

    img.src = decision.primaryUrl;
    containerEl.appendChild(img);
  }

  const api = {
    resolveRepoMediaUrl,
    parseDynamicRepoMedia,
    mountDynamicMediaSlot,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.DiscoveryDynamicMedia = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
