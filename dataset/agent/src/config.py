from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import argparse
import os

from dotenv import load_dotenv


@dataclass(frozen=True)
class AppConfig:
    api_key: str
    model: str
    base_url: str
    input_csv: Path
    output_csv: Path


def add_cli_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--input-csv",
        type=str,
        default="tool/google/data/trends_news.csv",
        help="Input CSV containing news_title",
    )
    parser.add_argument(
        "--output-csv",
        type=str,
        default="agent/data/polymarket_questions.csv",
        help="Output CSV for generated polymarket questions",
    )


def load_config(args: argparse.Namespace) -> AppConfig:
    project_root = Path(__file__).resolve().parents[2]
    load_dotenv(dotenv_path=project_root / ".env", override=False)

    api_key = _require_env("OPENAI_API_KEY")
    model = _require_env("OPENAI_MODEL")
    base_url = _require_env("OPENAI_BASE_URL")

    input_csv = _resolve_path(project_root, args.input_csv)
    output_csv = _resolve_path(project_root, args.output_csv)

    return AppConfig(
        api_key=api_key,
        model=model,
        base_url=base_url,
        input_csv=input_csv,
        output_csv=output_csv,
    )


def _require_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise ValueError(f"{name} is required")
    return value


def _resolve_path(project_root: Path, raw_path: str) -> Path:
    path = Path(raw_path)
    if path.is_absolute():
        return path
    return (project_root / path).resolve()

