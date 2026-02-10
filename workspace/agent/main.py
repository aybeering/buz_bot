from __future__ import annotations

import argparse
import json
from typing import Sequence

from src.graph import run_once


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run crypto news LangGraph workflow once.")
    parser.add_argument(
        "--query",
        default="总结近7天crypto新闻",
        help="User query used as search intent.",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Optional output json path. Defaults to test_agent/output/crypto_news_summary_<timestamp>.json",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    result = run_once(user_query=args.query, output_path=args.output)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
