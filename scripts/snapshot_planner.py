#!/usr/bin/env python3
"""
ORDER-049: 四路线轮换采集规划器（A 新项目 / B 活跃项目 / C 成熟项目 / D 小众宝藏）
- 所有日期窗口基于当前 UTC 日期动态滚动计算，绝不写死年份。
- 持久化每条查询的分页游标（next_page）与路线轮换游标（route_cursor），避免每次都扫第 1 页。
"""

from __future__ import annotations

import datetime as dt
import hashlib
from typing import Dict, List, Tuple

QUERY_PLAN_VERSION = "order049.four_lanes.v1"

# D 路线小众宝藏主题池（跨领域：地图、科研、创意编程、游戏、音乐、机器人等）
NICHE_TOPICS = (
    "gis",
    "astronomy",
    "science",
    "creative-coding",
    "generative-art",
    "game",
    "audio",
    "music",
    "3d-printing",
    "robotics",
    "photogrammetry",
    "simulation",
    "visualization",
    "education",
)

# C 路线成熟项目主题池
MATURE_TOPICS = (
    "productivity",
    "desktop-app",
    "developer-tools",
    "automation",
    "self-hosted",
    "note-taking",
    "multimedia",
    "pdf",
)

# B 路线活跃项目主题池
ACTIVE_TOPICS = (
    "cli",
    "webapp",
    "opensource",
    "utility",
    "terminal",
    "privacy",
    "local-first",
    "open-data",
)


def build_four_lane_queries(today: dt.date | None = None) -> List[Dict[str, str]]:
    """根据当前日期动态生成 A/B/C/D 四条路线的候选查询池。"""
    ref = today or dt.datetime.now(dt.timezone.utc).date()
    d_new_45 = (ref - dt.timedelta(days=45)).isoformat()
    d_new_90 = (ref - dt.timedelta(days=90)).isoformat()
    d_active_14 = (ref - dt.timedelta(days=14)).isoformat()
    d_active_30 = (ref - dt.timedelta(days=30)).isoformat()

    pool: List[Dict[str, str]] = []

    # 路线 A：新项目（滚动窗口内创建，降低 Star 门槛）
    for topic in ("productivity", "desktop-app", "visualization", "creative-coding", "science", "developer-tools"):
        pool.append(
            {
                "lane": "A_new",
                "query_id": f"A_new:{topic}:45d",
                "q": f"topic:{topic} created:>={d_new_45} stars:15..2500 fork:false archived:false",
                "sort": "stars",
            }
        )
    pool.append(
        {
            "lane": "A_new",
            "query_id": "A_new:global:90d",
            "q": f"created:>={d_new_90} stars:30..3000 fork:false archived:false",
            "sort": "stars",
        }
    )

    # 路线 B：活跃项目（近期有持续推送或更新）
    for topic in ACTIVE_TOPICS:
        pool.append(
            {
                "lane": "B_active",
                "query_id": f"B_active:{topic}:14d",
                "q": f"topic:{topic} pushed:>={d_active_14} stars:25..20000 fork:false archived:false",
                "sort": "updated",
            }
        )
    pool.append(
        {
            "lane": "B_active",
            "query_id": "B_active:global:30d",
            "q": f"pushed:>={d_active_30} stars:50..15000 fork:false archived:false",
            "sort": "updated",
        }
    )

    # 路线 C：成熟项目（一定用户基础，功能较完整）
    for topic in MATURE_TOPICS:
        pool.append(
            {
                "lane": "C_mature",
                "query_id": f"C_mature:{topic}",
                "q": f"topic:{topic} stars:300..50000 fork:false archived:false",
                "sort": "stars",
            }
        )

    # 路线 D：小众宝藏（跨领域低星高价值项目）
    for topic in NICHE_TOPICS:
        pool.append(
            {
                "lane": "D_niche",
                "query_id": f"D_niche:{topic}",
                "q": f"topic:{topic} stars:15..5000 fork:false archived:false",
                "sort": "stars",
            }
        )

    return pool


def select_batch_slots(
    state: dict,
    budget: int = 8,
    today: dt.date | None = None,
) -> Tuple[List[Dict[str, object]], dict]:
    """
    按 A -> B -> C -> D 交替挑选本轮要执行的 6~8 个查询槽位，
    并使用 state['pages'] 持久化每条查询的分页位置，避免反复抓取第 1 页。
    """
    pool = build_four_lane_queries(today=today)
    by_lane: Dict[str, List[Dict[str, str]]] = {
        "A_new": [],
        "B_active": [],
        "C_mature": [],
        "D_niche": [],
    }
    for item in pool:
        by_lane[item["lane"]].append(item)

    lane_order = ["A_new", "B_active", "C_mature", "D_niche"]
    lane_cursors = state.setdefault("lane_cursors", {k: 0 for k in lane_order})
    pages = state.setdefault("pages", {})
    round_idx = int(state.get("round_index", 0))

    selected: List[Dict[str, object]] = []
    for i in range(max(1, min(int(budget), 10))):
        lane = lane_order[(round_idx + i) % len(lane_order)]
        candidates = by_lane[lane]
        cur = int(lane_cursors.get(lane, 0)) % len(candidates)
        spec = candidates[cur]
        lane_cursors[lane] = (cur + 1) % len(candidates)

        qid = spec["query_id"]
        # A rolling date window changes the exact Search URL. Keep its page cursor
        # separate from previous query text so a new window starts at page 1.
        query_hash = hashlib.sha256(spec["q"].encode("utf-8")).hexdigest()[:16]
        page_key = f"{qid}|q:{query_hash}"
        page = max(1, min(10, int(pages.get(page_key, 1))))
        selected.append(
            {
                "lane": lane,
                "query_id": qid,
                "page_key": page_key,
                "q": spec["q"],
                "sort": spec["sort"],
                "page": page,
                "lane_position": cur,
            }
        )

    state["round_index"] = round_idx + 1
    return selected, state


def advance_page_cursor(
    state: dict,
    query_id: str,
    current_page: int,
    returned_count: int,
    total_count: int,
    per_page: int = 100,
) -> int:
    """根据本页实际返回数与 total_count（Search 上限 1000 条即 10 页）推进并持久化下一页游标。"""
    pages = state.setdefault("pages", {})
    max_reachable_page = max(1, min(10, (min(1000, max(0, int(total_count))) + per_page - 1) // per_page))
    if returned_count < per_page or current_page >= max_reachable_page:
        nxt = 1
    else:
        nxt = current_page + 1
    pages[query_id] = nxt
    return nxt
