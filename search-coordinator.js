(function (root) {
  'use strict';

  function sanitizeTerm(raw, fallback) {
    return String(raw || fallback || '').replace(/[^\p{L}\p{N} .+\-/]/gu, ' ').trim().slice(0, 200);
  }

  function mergeCandidates(existing, incoming) {
    if (!Array.isArray(incoming) || !incoming.length) return existing;
    const map = new Map(existing.map(x => [String(x.id).toLowerCase(), x]));
    for (const x of incoming) {
      if (!x?.id) continue;
      const key = String(x.id).toLowerCase(), previous = map.get(key);
      const rank=Math.min(previous?.githubRank??Infinity,x.githubRank??Infinity);
      map.set(key,Number.isFinite(rank)?{...x,githubRank:rank}:x);
    }
    return [...map.values()];
  }

  function createCoordinator(deps) {
    const {
      getState,
      canSearch,
      patchState,
      searchKey,
      expand,
      nameIntent,
      shouldExpand = async () => false,
      fetchJson,
      onNotice,
      onBusy,
      onRender,
      onAfterDetail,
      mergeDetail = (old, incoming) => ({...old,...incoming}),
      staticModeNotice,
    } = deps;

    async function search(next = false, variant = null, force = true) {
      const st = getState();
      if (!st.query || st.liveBusy) return;
      if (!(canSearch ? canSearch() : st.localServer)) {
        onNotice(staticModeNotice || '暂时无法连接 GitHub 官方搜索。', 'warning');
        return;
      }

      const key = searchKey(), seq = st.liveSeq + 1, q = st.query.trim();
      const named = nameIntent(q, st.mode) || st.mode === 'name' || /^https?:\/\/github\.com\//i.test(q);
      const raw = sanitizeTerm(variant || (named ? q.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/$/, '') : q), q);
      const expandedTerms = !variant && !named && /[\u3400-\u9fff]/.test(q)
        ? [...new Set(expand(q).map(t => sanitizeTerm(t, '')).filter(t => /^[a-z0-9]/i.test(t) && !/[\u3400-\u9fff]/.test(t) && t.toLowerCase() !== raw.toLowerCase()))]
        : [];
      const primary = expandedTerms[0] || raw;
      const fallback = expandedTerms[1] || (primary !== raw ? raw : '');
      const previous = st.liveKey === key ? st.live : [];
      const tracks = next && st.liveKey === key ? (st.liveTracks || []).filter(t => t.more).slice(0,1)
        : [{term:primary,page:0,name:named&&!variant}];
      if (!tracks.length) return;

      patchState({liveSeq:seq, liveBusy:true, liveKey:key, live:previous});
      onBusy(true);
      onRender(true);
      onNotice('正在检索 GitHub 公开仓库……');
      const current = () => getState().liveSeq === seq && searchKey() === key;
      let items = next ? previous : [];
      let progress = next ? [...(st.liveTracks || [])] : [];
      const successful = [];
      let failed = '';
      try {
        for (const track of tracks) {
          const {r,j} = await fetchJson('/api/search', {query:track.term, page:track.page+1, name:track.name, force:next||force});
          if (!current()) return;
          if (!r.ok || j.limited || !Array.isArray(j.items)) {
            failed = j.status || 'GitHub 查询未完成。';
            if (j.limited) break;
            continue;
          }
          items = mergeCandidates(items,j.items);
          progress = progress.filter(t => t.term !== track.term);
          progress.push({...track, page:j.page || track.page+1, more:!!j.more, total:j.total ?? 0});
          successful.push({term:track.term,...j});
          // A second query is a conditional recall fallback, not an automatic parallel track.
          if(!next&&!variant&&!named&&fallback&&track.term===primary&&!j.incomplete){
            let expandAgain=false;
            try{expandAgain=await shouldExpand({query:q,mode:st.mode,items:j.items,expandedTerm:fallback,liveSeq:seq});}catch{}
            if(!current())return;
            if(expandAgain){
              const second=await fetchJson('/api/search',{query:fallback,page:1,name:false,force:false});
              if(!current())return;
              if(!second.r.ok||second.j.limited||!Array.isArray(second.j.items)){
                failed=second.j.status||'GitHub 补充检索未完成。';
                if(second.j.limited)break;
              }else{
                items=mergeCandidates(items,second.j.items);
                progress=progress.filter(t=>t.term!==fallback);
                progress.push({term:fallback,page:second.j.page||1,more:!!second.j.more,total:second.j.total??0});
                successful.push({term:fallback,...second.j});
              }
            }
          }
        }
      } catch {
        failed = 'GitHub 查询未完成，请稍后重试。';
      } finally {
        if (current()) {
          const latest = successful.at(-1);
          if (latest) {
            patchState({live:items, liveTracks:progress, liveTerm:latest.term, livePage:latest.page,
              liveTotal:latest.total, liveMore:progress.some(t => t.more), liveCheckedAt:latest.checked_at,
              liveSource:successful.every(t => t.cached) ? 'cache' : 'live'});
          } else if (previous.length) {
            patchState({liveSource:'retained'});
          } else {
            patchState({liveTracks:[],livePage:0,liveTotal:null,liveMore:false,liveSource:'',liveCheckedAt:''});
          }
          patchState({liveBusy:false});
          onBusy(false);
          onRender(true);
          if (next && successful.length) {
            const previousKeys = new Set(previous.map(x => String(x.id).toLowerCase()));
            const index = getState().pool.findIndex(x => !previousKeys.has(String(x.id).toLowerCase()));
            if (index >= 0) {
              patchState({page:Math.floor(index/8)});
              onRender(false);
            }
          }
          const queries = successful.map(t => t.term).join(' / ');
          const message = successful.length
            ? (successful.every(t => t.cached) ? '历史 API 查询缓存' : 'GitHub 实时搜索') +
              ' · ' + queries + ' · ' + (successful.some(t => t.incomplete) ? 'GitHub 返回部分结果' : items.length+' 个不同仓库')
            : '';
          onNotice([message,failed].filter(Boolean).join('。') || 'GitHub 查询结束。',failed?'warning':'');
        }
      }
    }

    async function loadDetails(repo, options = {}) {
      const key = searchKey();
      const seq = getState().liveSeq;
      const silent = options.silent === true;
      try {
        const { j } = await fetchJson('/api/details', { repo });
        if (j.item) {
          const cur = getState();
          const low = String(repo).toLowerCase();
          const replace = (rows) => (Array.isArray(rows) ? rows : []).map(x =>
            String(x.repo || '').toLowerCase() === low && !x.is_skill ? mergeDetail(x, j.item) : x
          );
          const patch = {
            live: replace(cur.live),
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

  const api = { createCoordinator, sanitizeTerm, mergeCandidates };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RadarSearchCoordinator = api;
})(typeof window !== 'undefined' ? window : globalThis);
