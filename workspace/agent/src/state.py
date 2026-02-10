from __future__ import annotations

from typing import Any, TypedDict


class SourceItem(TypedDict):
    title: str
    url: str
    published_at: str
    snippet: str


class WorkflowState(TypedDict):
    user_query: str
    time_window_days: int
    language: str
    model: str
    max_results: int
    tavily_results: list[dict[str, Any]]
    sources: list[SourceItem]
    overall_summary: str
    key_points: list[str]
    output_path: str
