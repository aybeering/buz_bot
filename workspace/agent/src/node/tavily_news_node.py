from __future__ import annotations

import os
from typing import Any

from tavily import TavilyClient

from src.state import SourceItem, WorkflowState


def _normalize_source(item: dict[str, Any]) -> SourceItem:
    return {
        "title": str(item.get("title") or ""),
        "url": str(item.get("url") or ""),
        "published_at": str(
            item.get("published_date")
            or item.get("published_at")
            or item.get("date")
            or ""
        ),
        "snippet": str(item.get("content") or item.get("snippet") or ""),
    }


def _safe_search(
    client: TavilyClient,
    query: str,
    max_results: int,
    time_window_days: int,
) -> dict[str, Any]:
    attempts = [
        {
            "query": query,
            "max_results": max_results,
            "topic": "news",
            "days": time_window_days,
        },
        {
            "query": query,
            "max_results": max_results,
            "topic": "news",
        },
        {
            "query": query,
            "max_results": max_results,
        },
    ]

    for params in attempts:
        try:
            response = client.search(**params)
            if isinstance(response, dict):
                return response
            return {"results": []}
        except TypeError:
            continue

    return {"results": []}


def tavily_news_node(state: WorkflowState) -> dict[str, Any]:
    api_key = os.getenv("TAVILY_API_KEY", "").strip()
    if not api_key:
        return {"tavily_results": [], "sources": []}

    query = state.get("user_query", "总结近7天crypto新闻").strip()
    max_results = int(state.get("max_results", 10))
    time_window_days = int(state.get("time_window_days", 7))

    client = TavilyClient(api_key=api_key)
    raw_response = _safe_search(
        client=client,
        query=query,
        max_results=max_results,
        time_window_days=time_window_days,
    )

    raw_results = raw_response.get("results", [])
    if not isinstance(raw_results, list):
        raw_results = []

    sources: list[SourceItem] = []
    for item in raw_results:
        if isinstance(item, dict):
            sources.append(_normalize_source(item))

    return {
        "tavily_results": raw_results,
        "sources": sources,
    }
