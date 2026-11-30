/**
 * ORDER-048-GEMINI: Discovery Radar 持续生效的本地翻译调度器
 * - 独立模块，不修改主工程文件，供 GPT 审查整合。
 * - 支持 Edge/Chrome 内置 Translator API，也支持注入自定义异步翻译器便于离线测试。
 * - 核心特性：
 *   1. 开关状态持久化（开启后，换一批/切栏目/联网发现新项目自动翻译；关闭立即恢复原文）。
 *   2. 原文指纹缓存（避免重复翻译未变更项目，原文更新后自动失效重翻）。
 *   3. 可靠中文判定（原文已含足够比例中文且无英文要点时跳过翻译）。
 *   4. 并发队列 + inFlight 去重 + 单次失败重试 + epoch 竞态拦截 + 局部回调（不整页闪烁重绘）。
 */
(function (globalScope) {
  "use strict";

  const ENABLED_KEY = "dr048_auto_translate_enabled";
  const CACHE_KEY = "dr048_translations_v2";
  const MAX_CACHE_ENTRIES = 1500;

  function fnv1aHash(str) {
    let h = 0x811c9dc5;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16);
  }

  function needsTranslation(text) {
    const value = String(text || "").trim();
    if (!value) return false;
    const han = (value.match(/[\u3400-\u9fff]/g) || []).length;
    const latin = (value.match(/[A-Za-z]{2,}/g) || []).length;
    // 逐字段判断，避免中文简介把英文功能要点一并误判为已翻译。
    if (han >= 3 && (latin === 0 || han >= latin * 1.15)) return false;
    return latin > 0;
  }

  function hasReliableChinese(item) {
    if (!item) return false;
    const desc = String(item.raw_intro || item.description || "").trim();
    const features = Array.isArray(item.raw_features) && item.raw_features.length
      ? item.raw_features
      : (Array.isArray(item.features) ? item.features : []);
    const fields = [desc, ...features.map(x => String(x || "").trim())].filter(Boolean);
    return fields.length > 0 && fields.every(text => !needsTranslation(text));
  }

  function sourceSignature(item) {
    const desc = String(item.raw_intro || item.description || "").trim();
    const feats = Array.isArray(item.raw_features) && item.raw_features.length
      ? item.raw_features
      : (Array.isArray(item.features) ? item.features : []);
    return fnv1aHash(desc + "\n" + feats.join("\n"));
  }

  function createPersistentTranslator(options) {
    const opts = options || {};
    const readStore = opts.readStore || ((k, d) => {
      try {
        const raw = globalScope.localStorage ? globalScope.localStorage.getItem(k) : null;
        return raw ? JSON.parse(raw) : d;
      } catch (_) {
        return d;
      }
    });
    const writeStore = opts.writeStore || ((k, v) => {
      try {
        if (globalScope.localStorage) globalScope.localStorage.setItem(k, JSON.stringify(v));
      } catch (_) {}
    });

    const maxConcurrency = Math.max(1, Number(opts.concurrency) || 2);
    const maxRetries = Math.max(0, Number(opts.retries ?? 1));
    const onItemTranslated = typeof opts.onItemTranslated === "function" ? opts.onItemTranslated : () => {};
    const onStateChange = typeof opts.onStateChange === "function" ? opts.onStateChange : () => {};

    let enabled = !!readStore(ENABLED_KEY, false);
    let cache = readStore(CACHE_KEY, {}) || {};
    if (typeof cache !== "object" || Array.isArray(cache)) cache = {};

    let engine = opts.engine || null;
    let enginePromise = null;
    // 持久化开关不代表当前标签页已有模型会话；重开页面后需用户再次点击恢复。
    let ready = !!engine;
    let epoch = 0; // 每次关闭翻译时自增，拦截在途旧任务回写
    let activeCount = 0;
    const queue = [];
    const queuedIds = new Set();
    const inFlightIds = new Set();

    const stats = {
      apiCalls: 0,
      cacheHits: 0,
      skippedZh: 0,
      retries: 0,
      failures: 0,
    };

    function persistCache() {
      const entries = Object.entries(cache);
      if (entries.length > MAX_CACHE_ENTRIES) {
        entries.sort((a, b) => (a[1]?.updatedAt || 0) - (b[1]?.updatedAt || 0));
        cache = Object.fromEntries(entries.slice(-MAX_CACHE_ENTRIES));
      }
      writeStore(CACHE_KEY, cache);
    }

    async function ensureEngine() {
      if (engine) return engine;
      if (typeof opts.createEngine === "function") {
        if (!enginePromise) {
          enginePromise = Promise.resolve(opts.createEngine()).then((inst) => {
            engine = inst;
            ready = true;
            enginePromise = null;
            return inst;
          }).catch((err) => {
            enginePromise = null;
            throw err;
          });
        }
        return enginePromise;
      }
      if (typeof globalScope.Translator !== "undefined") {
        const pair = { sourceLanguage: "en", targetLanguage: "zh-Hans" };
        const avail = await globalScope.Translator.availability(pair);
        if (avail === "unavailable") throw new Error("当前浏览器语言对不可用");
        engine = await globalScope.Translator.create(pair);
        ready = true;
        return engine;
      }
      throw new Error("当前环境未提供 Translator API");
    }

    async function enable() {
      await ensureEngine();
      enabled = true;
      ready = true;
      writeStore(ENABLED_KEY, true);
      onStateChange({ enabled: true, ready: true });
      pump();
      return true;
    }

    function disable() {
      enabled = false;
      epoch += 1; // 作废所有尚未落盘的在途翻译
      queue.length = 0;
      queuedIds.clear();
      inFlightIds.clear();
      writeStore(ENABLED_KEY, false);
      onStateChange({ enabled: false, ready });
      return false;
    }

    function isEnabled() {
      return enabled;
    }

    function isReady() {
      return ready;
    }

    function getDisplayText(item) {
      const rawDesc = String(item.raw_intro || item.description || "");
      const rawFeatures = Array.isArray(item.raw_features) && item.raw_features.length
        ? item.raw_features
        : (Array.isArray(item.features) ? item.features : []);

      if (!enabled) {
        return {
          description: rawDesc,
          features: rawFeatures,
          translated: false,
          source: hasReliableChinese(item) ? "native_zh" : "original",
        };
      }
      if (hasReliableChinese(item)) {
        return { description: rawDesc, features: rawFeatures, translated: false, source: "native_zh" };
      }

      const sig = sourceSignature(item);
      const hit = cache[item.id];
      if (hit && hit.hash === sig) {
        return {
          description: hit.description || rawDesc,
          features: Array.isArray(hit.features) && hit.features.length ? hit.features : rawFeatures,
          translated: true,
          source: "cache",
        };
      }

      return { description: rawDesc, features: rawFeatures, translated: false, source: "pending" };
    }

    async function translateOne(item, jobEpoch) {
      const rawDesc = String(item.raw_intro || item.description || "").trim();
      const rawFeatures = Array.isArray(item.raw_features) && item.raw_features.length
        ? item.raw_features
        : (Array.isArray(item.features) ? item.features : []);
      const sig = sourceSignature(item);

      let attempt = 0;
      while (attempt <= maxRetries) {
        if (!enabled || !ready || jobEpoch !== epoch) return;
        try {
          const eng = await ensureEngine();
          const desc = rawDesc ? (needsTranslation(rawDesc) ? String(await eng.translate(rawDesc)) : rawDesc) : "";
          const features = [];
          for (const f of rawFeatures) {
            if (!enabled || jobEpoch !== epoch) return;
            const value = String(f || "");
            features.push(value ? (needsTranslation(value) ? String(await eng.translate(value)) : value) : "");
          }
          stats.apiCalls += 1;
          if (!enabled || jobEpoch !== epoch) return;

          cache[item.id] = {
            hash: sig,
            description: desc,
            features,
            updatedAt: Date.now(),
          };
          persistCache();
          onItemTranslated(item.id, cache[item.id]);
          return;
        } catch (err) {
          attempt += 1;
          if (attempt <= maxRetries) {
            stats.retries += 1;
          } else {
            stats.failures += 1;
            return;
          }
        }
      }
    }

    function pump() {
      while (enabled && ready && activeCount < maxConcurrency && queue.length > 0) {
        const job = queue.shift();
        queuedIds.delete(job.item.id);
        if (!enabled || job.epoch !== epoch) continue;
        if (inFlightIds.has(job.item.id)) continue;

        inFlightIds.add(job.item.id);
        activeCount += 1;
        translateOne(job.item, job.epoch).finally(() => {
          inFlightIds.delete(job.item.id);
          activeCount -= 1;
          pump();
        });
      }
    }

    /**
     * 在每次 render() 渲染可见批次后调用：
     * 自动过滤已有可靠中文、已有匹配缓存、以及正在队列/翻译中的项目，其余自动入队翻译。
     */
    function scheduleVisibleItems(items) {
      if (!enabled || !ready || !Array.isArray(items)) return 0;
      let scheduled = 0;
      const currentEpoch = epoch;
      for (const item of items) {
        if (!item || !item.id) continue;
        if (hasReliableChinese(item)) {
          stats.skippedZh += 1;
          continue;
        }
        const sig = sourceSignature(item);
        const hit = cache[item.id];
        if (hit && hit.hash === sig) {
          stats.cacheHits += 1;
          continue;
        }
        if (queuedIds.has(item.id) || inFlightIds.has(item.id)) {
          continue;
        }
        queuedIds.add(item.id);
        queue.push({ item, epoch: currentEpoch });
        scheduled += 1;
      }
      if (scheduled > 0) pump();
      return scheduled;
    }

    async function flush() {
      // 等待当前队列排空（用于自动化测试或交互等待）
      while (activeCount > 0 || queue.length > 0) {
        await new Promise((r) => setTimeout(r, 10));
      }
    }

    function getStats() {
      return {
        ...stats,
        enabled,
        ready,
        cachedCount: Object.keys(cache).length,
        queuedCount: queue.length,
        activeCount,
      };
    }

    return {
      enable,
      disable,
      isEnabled,
      isReady,
      getDisplayText,
      scheduleVisibleItems,
      flush,
      getStats,
      hasReliableChinese,
    };
  }

  const exported = {
    createPersistentTranslator,
    hasReliableChinese,
    sourceSignature,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.DiscoveryPersistentTranslator = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
