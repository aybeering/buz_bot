from __future__ import annotations

from datetime import datetime, timezone
import argparse
import sys

from config import add_cli_args, load_config
from pipeline import process_csv
from polymarket_agent import PolymarketQuestionAgent


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Generate Polymarket-style questions from CSV news_title rows")
    add_cli_args(parser)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        config = load_config(args)
    except ValueError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 1

    agent = PolymarketQuestionAgent(
        api_key=config.api_key,
        model=config.model,
        base_url=config.base_url,
    )

    run_ts_utc = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    try:
        result = process_csv(
            input_csv=config.input_csv,
            output_csv=config.output_csv,
            agent=agent,
            model_name=config.model,
            run_ts_utc=run_ts_utc,
        )
    except ValueError as exc:
        print(f"Input error: {exc}", file=sys.stderr)
        return 1

    print(f"Total rows: {result.total_rows}")
    print(f"Success rows: {result.success_rows}")
    print(f"Error rows: {result.error_rows}")
    print(f"Written rows: {result.written_rows}")
    print(f"Output CSV: {result.output_csv}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

