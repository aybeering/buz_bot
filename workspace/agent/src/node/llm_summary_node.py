from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

from langchain_openai import ChatOpenAI

from src.state import WorkflowState

PROMPT_PATH = Path(__file__).resolve().parents[1] / "pormpt" / "llm_summary_prompt.txt"


def _load_prompt_template() -> str:
    return PROMPT_PATH.read_text(encoding="utf-8")


def _content_to_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        chunks: list[str] = []
        for part in content:
            if isinstance(part, dict):
                text = part.get("text")
                if text:
                    chunks.append(str(text))
            else:
                chunks.append(str(part))
        return "".join(chunks)
    return str(content)


def _extract_json_block(text: str) -> dict[str, Any] | None:
    candidate_texts: list[str] = [text.strip()]
    if "```" in text:
        cleaned = re.sub(r"^```(?:json)?", "", text.strip(), flags=re.IGNORECASE)
        cleaned = cleaned.replace("```", "").strip()
        candidate_texts.append(cleaned)

    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if match:
        candidate_texts.append(match.group(0))

    for candidate in candidate_texts:
        try:
            parsed = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            return parsed
    return None


def llm_summary_node(state: WorkflowState) -> dict[str, Any]:
    sources = state.get("sources", [])
    if not sources:
        return {
            "overall_summary": "近7天未检索到有效 crypto 新闻，无法生成可靠趋势结论。",
            "key_points": [
                "未获取到可用新闻来源。",
                "请检查 TAVILY_API_KEY 或调整搜索查询词。",
                "建议稍后重试或扩大时间窗口。",
            ],
        }

    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return {
            "overall_summary": "未配置 OPENAI_API_KEY，无法执行 LLM 总结。",
            "key_points": [
                "请在 .env 中配置 OPENAI_API_KEY。",
                "可选配置 OPENAI_BASE_URL 以使用自定义网关。",
                "配置后重新运行工作流。",
            ],
        }

    model = state.get("model") or os.getenv("OPENAI_MODEL", "gpt-4.1")
    base_url = os.getenv("OPENAI_BASE_URL", "").strip()

    llm_kwargs: dict[str, Any] = {
        "model": model,
        "temperature": 0,
        "api_key": api_key,
    }
    if base_url:
        llm_kwargs["base_url"] = base_url

    llm = ChatOpenAI(**llm_kwargs)

    prompt_template = _load_prompt_template()
    prompt = prompt_template.format(
        user_query=state.get("user_query", "总结近7天crypto新闻"),
        time_window_days=state.get("time_window_days", 7),
        language=state.get("language", "中文"),
        sources_json=json.dumps(sources, ensure_ascii=False),
    )

    response = llm.invoke(prompt)
    raw_text = _content_to_text(getattr(response, "content", response))
    parsed = _extract_json_block(raw_text)

    if not parsed:
        return {
            "overall_summary": raw_text.strip() or "LLM 未返回可解析内容。",
            "key_points": ["LLM 输出不是合法 JSON，已回退为原始文本。"],
        }

    overall_summary = str(parsed.get("overall_summary") or "").strip()
    key_points_raw = parsed.get("key_points")

    key_points: list[str] = []
    if isinstance(key_points_raw, list):
        key_points = [str(point).strip() for point in key_points_raw if str(point).strip()]
    elif isinstance(key_points_raw, str) and key_points_raw.strip():
        key_points = [key_points_raw.strip()]

    if not overall_summary:
        overall_summary = "LLM 未提供总结文本。"
    if not key_points:
        key_points = ["LLM 未提供结构化要点，请检查提示词与模型输出。"]

    return {
        "overall_summary": overall_summary,
        "key_points": key_points,
    }
