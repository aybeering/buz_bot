from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from langgraph.graph import END, START, StateGraph

from src.node.llm_summary_node import llm_summary_node
from src.node.tavily_news_node import tavily_news_node
from src.state import WorkflowState


def _load_env_files() -> None:
    project_root = Path(__file__).resolve().parents[2]
    load_dotenv(project_root / ".env", override=False)
    load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)


def _read_int_env(name: str, default_value: int) -> int:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default_value
    try:
        return int(raw)
    except ValueError:
        return default_value


def _default_output_path() -> Path:
    output_dir = Path(__file__).resolve().parents[1] / "output"
    output_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return output_dir / f"crypto_news_summary_{timestamp}.json"


def build_graph():
    builder = StateGraph(WorkflowState)
    builder.add_node("tavily_news", tavily_news_node)
    builder.add_node("llm_summary", llm_summary_node)

    builder.add_edge(START, "tavily_news")
    builder.add_edge("tavily_news", "llm_summary")
    builder.add_edge("llm_summary", END)
    return builder.compile()


def run_once(
    user_query: str = "总结近7天crypto新闻",
    output_path: str | None = None,
) -> dict[str, Any]:
    _load_env_files()

    model = os.getenv("OPENAI_MODEL", "gpt-4.1").strip() or "gpt-4.1"
    time_window_days = _read_int_env("CRYPTO_NEWS_DAYS", 7)
    max_results = _read_int_env("CRYPTO_NEWS_MAX_RESULTS", 10)

    resolved_output = Path(output_path).expanduser() if output_path else _default_output_path()
    resolved_output.parent.mkdir(parents=True, exist_ok=True)

    initial_state: WorkflowState = {
        "user_query": user_query,
        "time_window_days": time_window_days,
        "language": "中文",
        "model": model,
        "max_results": max_results,
        "tavily_results": [],
        "sources": [],
        "overall_summary": "",
        "key_points": [],
        "output_path": str(resolved_output),
    }

    app = build_graph()
    final_state = app.invoke(initial_state)

    payload: dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "query": user_query,
        "time_window_days": final_state.get("time_window_days", time_window_days),
        "model": final_state.get("model", model),
        "overall_summary": final_state.get("overall_summary", ""),
        "key_points": final_state.get("key_points", []),
        "sources": final_state.get("sources", []),
    }

    resolved_output.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload
