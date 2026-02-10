from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import argparse
import os

from dotenv import load_dotenv


@dataclass(frozen=True)
class AppConfig:
    api_key: str
    topic_limit: int
    news_per_topic: int
    geo: str
    hours: int
    output_csv: Path
    force: bool
    max_retries: int = 3
    timeout_seconds: int = 20


def add_cli_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--topic-limit", type=int, default=None, help="Number of trending topics to collect")
    parser.add_argument("--news-per-topic", type=int, default=None, help="Number of news items per topic")
    parser.add_argument("--geo", type=str, default=None, help="Google Trends geo code, empty for default behavior")
    parser.add_argument("--hours", type=int, default=None, help="Time window for trending now")
    parser.add_argument("--output-csv", type=str, default=None, help="CSV output path")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Reserved for compatibility with future idempotency flow; append behavior remains unchanged",
    )


def load_config(args: argparse.Namespace) -> AppConfig:
    project_root = Path(__file__).resolve().parents[3]
    load_dotenv(dotenv_path=project_root / ".env", override=False)

    api_key = os.getenv("SERPAPI_API_KEY", "").strip()
    if not api_key:
        raise ValueError("SERPAPI_API_KEY is required")

    topic_limit = args.topic_limit if args.topic_limit is not None else _read_int_env("TOPIC_LIMIT", 50)
    news_per_topic = args.news_per_topic if args.news_per_topic is not None else _read_int_env("NEWS_PER_TOPIC", 1)
    geo = args.geo if args.geo is not None else os.getenv("GEO", "")
    hours = args.hours if args.hours is not None else _read_int_env("HOURS", 24)
    output_csv_raw = args.output_csv if args.output_csv is not None else os.getenv("OUTPUT_CSV", "data/trends_news.csv")

    _ensure_positive(topic_limit, "TOPIC_LIMIT")
    _ensure_positive(news_per_topic, "NEWS_PER_TOPIC")
    _ensure_positive(hours, "HOURS")

    return AppConfig(
        api_key=api_key,
        topic_limit=topic_limit,
        news_per_topic=news_per_topic,
        geo=geo,
        hours=hours,
        output_csv=Path(output_csv_raw),
        force=args.force,
    )


def _read_int_env(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer") from exc


def _ensure_positive(value: int, name: str) -> None:
    if value <= 0:
        raise ValueError(f"{name} must be greater than 0")
