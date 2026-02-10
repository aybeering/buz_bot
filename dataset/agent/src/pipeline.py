from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
import csv

from polymarket_agent import PolymarketQuestionAgent


EXTRA_FIELDS = [
    "polymarket_question",
    "agent_status",
    "agent_error_message",
    "agent_run_ts_utc",
    "agent_model",
]


@dataclass(frozen=True)
class PipelineResult:
    total_rows: int
    success_rows: int
    error_rows: int
    written_rows: int
    output_csv: Path


def process_csv(
    *,
    input_csv: Path,
    output_csv: Path,
    agent: PolymarketQuestionAgent,
    model_name: str,
    run_ts_utc: str | None = None,
) -> PipelineResult:
    if not input_csv.exists():
        raise ValueError(f"Input CSV does not exist: {input_csv}")

    run_ts_value = run_ts_utc or datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    total_rows = 0
    success_rows = 0
    error_rows = 0
    written_rows = 0

    with input_csv.open("r", encoding="utf-8", newline="") as in_fp:
        reader = csv.DictReader(in_fp)
        input_fields = reader.fieldnames or []
        if "news_title" not in input_fields:
            raise ValueError("Input CSV is missing required column: news_title")

        output_fields = [*input_fields, *EXTRA_FIELDS]
        output_csv.parent.mkdir(parents=True, exist_ok=True)
        should_write_header = not output_csv.exists() or output_csv.stat().st_size == 0

        with output_csv.open("a", encoding="utf-8", newline="") as out_fp:
            writer = csv.DictWriter(out_fp, fieldnames=output_fields)
            if should_write_header:
                writer.writeheader()

            for row in reader:
                total_rows += 1
                output_row = dict(row)
                output_row["agent_run_ts_utc"] = run_ts_value
                output_row["agent_model"] = model_name

                title = (row.get("news_title") or "").strip()
                if not title:
                    output_row["polymarket_question"] = ""
                    output_row["agent_status"] = "error"
                    output_row["agent_error_message"] = "news_title is empty"
                    error_rows += 1
                else:
                    try:
                        output_row["polymarket_question"] = agent.to_question(title)
                        output_row["agent_status"] = "success"
                        output_row["agent_error_message"] = ""
                        success_rows += 1
                    except Exception as exc:  # pylint: disable=broad-except
                        output_row["polymarket_question"] = ""
                        output_row["agent_status"] = "error"
                        output_row["agent_error_message"] = str(exc)
                        error_rows += 1

                normalized = {field: output_row.get(field, "") for field in output_fields}
                writer.writerow(normalized)
                written_rows += 1

    return PipelineResult(
        total_rows=total_rows,
        success_rows=success_rows,
        error_rows=error_rows,
        written_rows=written_rows,
        output_csv=output_csv,
    )

