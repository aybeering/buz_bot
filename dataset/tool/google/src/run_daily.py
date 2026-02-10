from __future__ import annotations

import argparse
from datetime import datetime, timezone
import logging
from pathlib import Path

from src.collector import collect_rows
from src.config import add_cli_args, load_config
from src.serpapi_client import SerpApiClient, SerpApiError
from src.writer import append_rows


def _setup_logging() -> None:
    log_dir = Path("logs")
    log_dir.mkdir(parents=True, exist_ok=True)

    root_logger = logging.getLogger()
    if root_logger.handlers:
        return

    root_logger.setLevel(logging.INFO)
    formatter = logging.Formatter("%(asctime)s %(levelname)s %(message)s")

    stream_handler = logging.StreamHandler()
    stream_handler.setFormatter(formatter)

    file_handler = logging.FileHandler(log_dir / "run_daily.log", encoding="utf-8")
    file_handler.setFormatter(formatter)

    root_logger.addHandler(stream_handler)
    root_logger.addHandler(file_handler)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Collect daily Google Trends topics and related news via SerpApi")
    add_cli_args(parser)
    return parser


def main() -> int:
    _setup_logging()
    parser = build_parser()
    args = parser.parse_args()

    try:
        config = load_config(args)
    except ValueError as exc:
        logging.error("Configuration error: %s", exc)
        return 1

    run_date = datetime.now().date().isoformat()
    run_ts_utc = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    logging.info(
        "Starting collection: topic_limit=%s news_per_topic=%s geo='%s' hours=%s output=%s force=%s",
        config.topic_limit,
        config.news_per_topic,
        config.geo,
        config.hours,
        config.output_csv,
        config.force,
    )

    client = SerpApiClient(
        api_key=config.api_key,
        timeout_seconds=config.timeout_seconds,
        max_retries=config.max_retries,
    )

    try:
        result = collect_rows(
            client,
            run_date=run_date,
            run_ts_utc=run_ts_utc,
            topic_limit=config.topic_limit,
            news_per_topic=config.news_per_topic,
            geo=config.geo,
            hours=config.hours,
        )
    except SerpApiError as exc:
        logging.error("Failed to fetch trending topics: %s", exc)
        return 1

    written = append_rows(config.output_csv, result.rows)
    logging.info("Rows written: %s", written)

    if result.had_topic_errors:
        logging.warning("Some topics failed during news collection")
    if result.topic_count < result.limit:
        logging.warning("Topic count less than expected: got=%s expected=%s", result.topic_count, result.limit)

    if result.had_topic_errors or result.topic_count < result.limit:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
