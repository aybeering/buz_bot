from __future__ import annotations

from dataclasses import dataclass
import logging
from typing import Any

from src.serpapi_client import SerpApiClient, SerpApiError


@dataclass
class CollectionResult:
    rows: list[dict[str, Any]]
    topic_count: int
    had_topic_errors: bool
    limit: int


def collect_rows(
    client: SerpApiClient,
    *,
    run_date: str,
    run_ts_utc: str,
    topic_limit: int,
    news_per_topic: int,
    geo: str,
    hours: int,
) -> CollectionResult:
    trending_payload = client.fetch_trending_now(geo=geo, hours=hours)
    raw_topics = trending_payload.get("trending_searches", [])
    if not isinstance(raw_topics, list):
        raw_topics = []

    topics = raw_topics[:topic_limit]
    rows: list[dict[str, Any]] = []
    had_topic_errors = False

    for index, topic in enumerate(topics, start=1):
        if not isinstance(topic, dict):
            rows.append(
                _build_row(
                    run_date=run_date,
                    run_ts_utc=run_ts_utc,
                    topic_rank=index,
                    topic_query="",
                    topic_search_count="",
                    topic_news_token="",
                    news_rank="",
                    news_title="",
                    news_source="",
                    news_snippet="",
                    news_link="",
                    geo=geo,
                    status="error",
                    error_code="invalid_topic",
                    error_message="Topic payload is not an object",
                )
            )
            had_topic_errors = True
            continue

        query = str(topic.get("query", ""))
        search_count = _topic_search_count(topic)
        news_token = str(topic.get("news_page_token", "")).strip()

        if not news_token:
            rows.append(
                _build_row(
                    run_date=run_date,
                    run_ts_utc=run_ts_utc,
                    topic_rank=index,
                    topic_query=query,
                    topic_search_count=search_count,
                    topic_news_token="",
                    news_rank="",
                    news_title="",
                    news_source="",
                    news_snippet="",
                    news_link="",
                    geo=geo,
                    status="no_news",
                    error_code="",
                    error_message="",
                )
            )
            continue

        try:
            news_payload = client.fetch_trending_news(news_page_token=news_token)
        except SerpApiError as exc:
            logging.error(
                "Topic news fetch failed: topic_rank=%s topic_query=%s error_code=%s error_message=%s",
                index,
                query,
                exc.code,
                exc.message,
            )
            rows.append(
                _build_row(
                    run_date=run_date,
                    run_ts_utc=run_ts_utc,
                    topic_rank=index,
                    topic_query=query,
                    topic_search_count=search_count,
                    topic_news_token=news_token,
                    news_rank="",
                    news_title="",
                    news_source="",
                    news_snippet="",
                    news_link="",
                    geo=geo,
                    status="error",
                    error_code=exc.code,
                    error_message=exc.message,
                )
            )
            had_topic_errors = True
            continue

        news_items = news_payload.get("news", [])
        if not isinstance(news_items, list) or not news_items:
            rows.append(
                _build_row(
                    run_date=run_date,
                    run_ts_utc=run_ts_utc,
                    topic_rank=index,
                    topic_query=query,
                    topic_search_count=search_count,
                    topic_news_token=news_token,
                    news_rank="",
                    news_title="",
                    news_source="",
                    news_snippet="",
                    news_link="",
                    geo=geo,
                    status="no_news",
                    error_code="",
                    error_message="",
                )
            )
            continue

        for news_rank, item in enumerate(news_items[:news_per_topic], start=1):
            if not isinstance(item, dict):
                rows.append(
                    _build_row(
                        run_date=run_date,
                        run_ts_utc=run_ts_utc,
                        topic_rank=index,
                        topic_query=query,
                        topic_search_count=search_count,
                        topic_news_token=news_token,
                        news_rank=news_rank,
                        news_title="",
                        news_source="",
                        news_snippet="",
                        news_link="",
                        geo=geo,
                        status="error",
                        error_code="invalid_news",
                        error_message="News payload is not an object",
                    )
                )
                had_topic_errors = True
                continue

            rows.append(
                _build_row(
                    run_date=run_date,
                    run_ts_utc=run_ts_utc,
                    topic_rank=index,
                    topic_query=query,
                    topic_search_count=search_count,
                    topic_news_token=news_token,
                    news_rank=news_rank,
                    news_title=str(item.get("title", "")),
                    news_source=str(item.get("source", "")),
                    news_snippet=str(item.get("snippet") or item.get("date") or ""),
                    news_link=str(item.get("link", "")),
                    geo=geo,
                    status="success",
                    error_code="",
                    error_message="",
                )
            )

    return CollectionResult(
        rows=rows,
        topic_count=len(topics),
        had_topic_errors=had_topic_errors,
        limit=topic_limit,
    )


def _topic_search_count(topic: dict[str, Any]) -> str:
    if "search_volume" in topic and topic.get("search_volume") is not None:
        return str(topic.get("search_volume"))
    if "search_count" in topic and topic.get("search_count") is not None:
        return str(topic.get("search_count"))
    if "traffic" in topic and topic.get("traffic") is not None:
        return str(topic.get("traffic"))
    return ""


def _build_row(
    *,
    run_date: str,
    run_ts_utc: str,
    topic_rank: int,
    topic_query: str,
    topic_search_count: str,
    topic_news_token: str,
    news_rank: int | str,
    news_title: str,
    news_source: str,
    news_snippet: str,
    news_link: str,
    geo: str,
    status: str,
    error_code: str,
    error_message: str,
) -> dict[str, Any]:
    return {
        "run_date": run_date,
        "run_ts_utc": run_ts_utc,
        "topic_rank": topic_rank,
        "topic_query": topic_query,
        "topic_search_count": topic_search_count,
        "topic_news_token": topic_news_token,
        "news_rank": news_rank,
        "news_title": news_title,
        "news_source": news_source,
        "news_snippet": news_snippet,
        "news_link": news_link,
        "geo": geo,
        "status": status,
        "error_code": error_code,
        "error_message": error_message,
    }
