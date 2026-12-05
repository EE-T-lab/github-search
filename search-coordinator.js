(function (root) {
  'use strict';

  function sanitizeTerm(raw, fallback) {
    return String(raw || fallback || '').normalize('NFKC').replace(/[^\p{L}\p{N} .+#_\-/]/gu, ' ').replace(/\s+/g,' ').trim().slice(0, 200);
  }

  function candidateKey(item) {
    return Number.isSafeInteger(item.github_id) && item.github_id > 0
      ? 'github:'+item.github_id : String(item.id).toLowerCase();
  }

  function mergeCandidates(existing, incoming, merge = (old, item) => ({...old,...item})) {
    if (!Array.isArray(incoming) || !incoming.length) return existing;
    const map = new Map(existing.map(x => [candidateKey(x), x]));
    for (const x of incoming) {
      if (!x?.id) continue;
      const key = candidateKey(x), previous = map.get(key);
      if (!previous) {map.set(key,x);continue;}
      const rank=Math.min(previous?.githubRank??Infinity,x.githubRank??Infinity);
      const hits = new Map((previous.githubHits || []).map(hit => [JSON.stringify([hit.term,hit.page,hit.rank]),hit]));
      for (const hit of x.githubHits || []) hits.set(JSON.stringify([hit.term,hit.page,hit.rank]),hit);
      const newer = (Date.parse(x.observed_at)||0) >= (Date.parse(previous.observed_at)||0);
      const item = newer ? merge(previous,x) : merge(x,previous);
      if (Number.isFinite(rank)) item.githubRank=rank;
      if (hits.size) item.githubHits=[...hits.values()];
      map.set(key,item);
    }
    return [...map.values()];
  }

  function buildSearchTerms(query, raw, named, variant, expand, sanitizeTerm, isStrictQuery) {
    if (named || variant) return [raw];
    const expanded = (typeof expand === 'function' ? expand(query) : [])
      .map(term => sanitizeTerm(term, '')).filter(Boolean);
    const chinese = /[\u3400-\u9fff]/.test(query);
    const strict = typeof isStrictQuery === 'function' && isStrictQuery(query);
    // Keep the raw Chinese phrase for broad exploration; strict task plans spend
    // their bounded request budget on the English subject/function search lanes.
    const candidates = chinese && !strict ? [raw, ...expanded] : chinese ? expanded : [raw, ...expanded];
    const seen = new Set(), terms = [];
    for (const term of candidates) {
      const key = term.toLowerCase();
      if (!term || seen.has(key)) continue;
      seen.add(key);
      terms.push(term);
      if (terms.length >= 3) break;
    }
    return terms.length ? terms : [raw];
  }

  function createCoordinator(deps) {
    const {
      getState,
      canSearch,
      patchState,
      searchKey,
      expand,
      nameIntent,
      fetchJson,
      enrichCandidates,
      isStrictQuery,
      onNotice,
      onBusy,
      onRender,
      onAfterDetail,
      mergeDetail = (old, incoming) => ({...old,...incoming}),
      staticModeNotice,
    } = deps;

    async function search(next = false, variant = null, force = false) {
      const st = getState();
      if (!st.query || st.liveBusy) return;
      if (!(canSearch ? canSearch() : st.localServer)) {
        onNotice(staticModeNotice || '暂时无法连接 GitHub 官方搜索。', 'warning');
        return;
      }

      const key = searchKey(), seq = st.liveSeq + 1, q = st.query.trim();
      const named = nameIntent(q, st.mode) || st.mode === 'name' || /^https?:\/\/github\.com\//i.test(q);
      const raw = sanitizeTerm(variant || (named ? q.replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/i, '') : q), q);
      const terms = buildSearchTerms(q, raw, named, variant, expand, sanitizeTerm, isStrictQuery);
      if (next && st.liveKey !== key) return;
      const planKey = next ? st.livePlanKey : JSON.stringify([terms,named && !variant]);
      const samePlan = st.liveKey === key && st.livePlanKey === planKey;
      const previous = samePlan ? st.live : [];
      const saved = samePlan ? st.liveTracks || [] : [];
      const initial = terms.map(term => ({term,page:0,more:true,name:named&&!variant,items:[]}));
      let progress = next ? [...saved] : initial.map(track => saved.find(t => t.term === track.term) || track);
      const attempts = next ? progress.filter(t => t.more).slice(0,1) : initial;
      if (!attempts.length) return;

      patchState({liveSeq:seq,liveBusy:true,liveKey:key,livePlanKey:planKey,live:previous});
      onBusy(true);
      onRender(true);
      onNotice('正在检索 GitHub 公开仓库……');
      const current = () => getState().liveSeq === seq && searchKey() === key;
      const successful = [];
      let failed = '';
      let limited = false;
      try {
        for (const track of attempts) {
          const cachedTrack = progress.find(t => t.term === track.term);
          let response;
          try {
            response = await fetchJson('/api/search',{query:track.term,page:track.page+1,name:track.name,force});
          } catch {
            if (!current()) return;
            failed = '部分 GitHub 查询未完成，可稍后重试。';
          }
          if (!current()) return;
          const {r,j} = response || {};
          let updated = cachedTrack;
          if (!r?.ok || j?.error || j?.limited || !Array.isArray(j?.items)) {
            failed = j?.status || failed || 'GitHub 查询未完成。';
            limited = !!j?.limited || r?.status===429;
          } else {
            const page = track.page+1;
            const hits = j.items.map(item => {
              if (!Number.isFinite(item?.githubRank)) return item;
              return {...item,githubHits:[{term:track.term,page,rank:item.githubRank}]};
            });
            const oldItems = (next || j.incomplete) ? cachedTrack.items : [];
            updated = {...track,items:mergeCandidates(oldItems,hits,mergeDetail),
              page:j.incomplete ? (next ? track.page : 0) : page,
              more:!!j.incomplete||!!j.more,total:j.total??0};
            successful.push({...j,page,term:track.term});
          }
          progress = [...progress.filter(t => t.term !== track.term),updated];
          if (limited) break;
        }
      } finally {
        if (current()) {
          const latest = successful.at(-1);
          if (latest) {
            const items=progress.reduce((all,track)=>mergeCandidates(all,track.items,mergeDetail),[]);
            patchState({live:items, liveTracks:progress, liveTerm:latest.term, livePage:latest.page,
              liveTotal:items.length, liveMore:progress.some(t => t.more), liveCheckedAt:latest.checked_at,
              liveSource:successful.every(t => t.cached) ? 'cache' : 'live'});
          } else if (previous.length) {
            patchState({liveSource:'retained',liveTracks:progress,liveMore:progress.some(t=>t.more)});
          } else {
            patchState({liveTracks:[],livePage:0,liveTotal:null,liveMore:false,liveSource:'',liveCheckedAt:''});
          }
          patchState({liveBusy:false});
          onBusy(false);
          onRender(true);
          if (next && successful.length) {
            const previousKeys = new Set(previous.map(candidateKey));
            const index = getState().pool.findIndex(x => !previousKeys.has(candidateKey(x)));
            if (index >= 0) {
              patchState({page:Math.floor(index/8)});
              onRender(false);
            }
          }
          const queries = successful.map(t => t.term).join(' / ');
          const message = successful.length
            ? (successful.every(t => t.cached) ? '历史 API 查询缓存' : 'GitHub 实时搜索') +
              ' · ' + queries + ' · ' + (successful.some(t => t.incomplete) ? 'GitHub 返回部分结果' : getState().live.length+' 个不同仓库')
            : '';
          const retained = failed&&previous.length ? '未完成路线的已有结果已保留。' : '';
          onNotice([message,failed,retained].filter(Boolean).join('。') || 'GitHub 查询结束。',failed?'warning':'');
        } else if (getState().liveSeq===seq) {
          patchState({liveBusy:false});
          onBusy(false);
        }
      }
      if (!current() || limited || next || variant || named || !successful.length || typeof enrichCandidates !== 'function') return;
      const targets = (enrichCandidates(getState().live,q)||[]).filter(item=>item?.repo).slice(0,2);
      for (const candidate of targets) {
        if (!current()) return;
        const item=await loadDetails(candidate.repo,{silent:true,searchOnly:true});
        if (item?.limited) break;
      }
    }

    async function loadDetails(repo, options = {}) {
      const key = searchKey();
      const seq = getState().liveSeq;
      const silent = options.silent === true;
      try {
        const { j } = await fetchJson('/api/details', { repo });
        if (options.searchOnly && (seq!==getState().liveSeq || key!==searchKey())) return null;
        if (options.searchOnly && j.limited) return {limited:true};
        if (j.item) {
          const cur = getState();
          const low = String(repo).toLowerCase();
          const replace = (rows) => (Array.isArray(rows) ? rows : []).map(x => {
            if(String(x.repo || '').toLowerCase()!==low||x.is_skill)return x;
            return {...mergeDetail(x,j.item),githubRank:x.githubRank,githubHits:x.githubHits};
          });
          const patch = {
            live: replace(cur.live),
            liveTracks: (cur.liveTracks||[]).map(track=>({...track,items:replace(track.items)})),
            feedItems: replace(cur.feedItems),
            pool: replace(cur.pool),
          };
          // README 补充资料属于项目本身，不应因用户切栏目导致异步结果被丢弃。
          if (Array.isArray(cur.db?.items)) {
            const exists = cur.db.items.some(x => String(x.repo || '').toLowerCase() === low && !x.is_skill);
            if (exists) patch.db = { ...cur.db, items: replace(cur.db.items) };
          }
          patchState(patch);
          if (onAfterDetail) await onAfterDetail(j.item);
          const current = getState();
          const stillVisible = (current.pool || []).some(x => String(x.repo || '').toLowerCase() === low);
          if (stillVisible && onRender) onRender(false);
          if (!silent && seq === getState().liveSeq) onNotice(j.status || 'README 读取完成', '');
          return j.item;
        }
        if (!silent && seq === getState().liveSeq) onNotice(j.status || '暂未取得 README 功能说明，仍显示项目简介。', 'warning');
        return null;
      } catch {
        if (!silent && seq === getState().liveSeq) onNotice('未能读取该仓库的 README，因此继续显示仓库简介。', 'warning');
        return null;
      }
    }

    return { search, loadDetails, sanitizeTerm, mergeCandidates };
  }

  const api = { createCoordinator, sanitizeTerm, mergeCandidates, buildSearchTerms };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RadarSearchCoordinator = api;
})(typeof window !== 'undefined' ? window : globalThis);
