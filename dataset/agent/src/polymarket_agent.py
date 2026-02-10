from __future__ import annotations

from dataclasses import dataclass

from openai import OpenAI


SYSTEM_PROMPT = (
    "You transform a news headline into one concise Polymarket-style prediction question.\n"
    "Rules:\n"
    "- Output in English.\n"
    "- Use one binary, objectively verifiable Yes/No market question.\n"
    "- Do not include any deadline or date in the question.\n"
    "- Return only the question text and nothing else."
)


@dataclass
class PolymarketQuestionAgent:
    api_key: str
    model: str
    base_url: str

    def __post_init__(self) -> None:
        self._client = OpenAI(api_key=self.api_key, base_url=self.base_url)

    def to_question(self, news_title: str) -> str:
        title = (news_title or "").strip()
        if not title:
            raise ValueError("news_title is empty")

        completion = self._client.chat.completions.create(
            model=self.model,
            temperature=0.2,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"News title: {title}"},
            ],
        )

        try:
            content = completion.choices[0].message.content
        except (AttributeError, IndexError) as exc:
            raise ValueError("Model response missing content") from exc

        question = (content or "").strip().replace("\n", " ")
        if not question:
            raise ValueError("Model returned empty question")
        if not question.endswith("?"):
            question = f"{question}?"
        return question

