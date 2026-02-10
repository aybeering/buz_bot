from __future__ import annotations

import csv
from pathlib import Path
from typing import Any, Iterable


CSV_FIELDS = [
    "run_date",
    "run_ts_utc",
    "topic_rank",
    "topic_query",
    "topic_search_count",
    "topic_news_token",
    "news_rank",
    "news_title",
    "news_source",
    "news_snippet",
    "news_link",
    "geo",
    "status",
    "error_code",
    "error_message",
]


def append_rows(output_csv: Path, rows: Iterable[dict[str, Any]]) -> int:
    output_csv.parent.mkdir(parents=True, exist_ok=True)
    should_write_header = not output_csv.exists() or output_csv.stat().st_size == 0

    written = 0
    with output_csv.open("a", encoding="utf-8", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=CSV_FIELDS)
        if should_write_header:
            writer.writeheader()

        for row in rows:
            normalized = {field: row.get(field, "") for field in CSV_FIELDS}
            writer.writerow(normalized)
            written += 1

    return written
