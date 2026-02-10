from __future__ import annotations

from dataclasses import dataclass
import time
from typing import Any

import requests


BASE_URL = "https://serpapi.com/search.json"


@dataclass
class SerpApiError(Exception):
    code: str
    message: str

    def __str__(self) -> str:
        return f"{self.code}: {self.message}"


class SerpApiClient:
    def __init__(
        self,
        api_key: str,
        timeout_seconds: int = 20,
        max_retries: int = 3,
        backoff_seconds: tuple[int, ...] = (1, 2, 4),
    ) -> None:
        self.api_key = api_key
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds

    def fetch_trending_now(self, geo: str, hours: int) -> dict[str, Any]:
        params: dict[str, Any] = {
            "engine": "google_trends_trending_now",
            "hours": hours,
        }
        if geo is not None:
            params["geo"] = geo
        return self._request(params)

    def fetch_trending_news(self, news_page_token: str) -> dict[str, Any]:
        params: dict[str, Any] = {
            "engine": "google_trends_news",
            "page_token": news_page_token,
        }
        return self._request(params)

    def _request(self, params: dict[str, Any]) -> dict[str, Any]:
        final_params = dict(params)
        final_params["api_key"] = self.api_key

        for attempt in range(1, self.max_retries + 1):
            try:
                response = requests.get(BASE_URL, params=final_params, timeout=self.timeout_seconds)
                if response.status_code != 200:
                    if attempt == self.max_retries:
                        raise SerpApiError(
                            code=f"http_{response.status_code}",
                            message=f"HTTP {response.status_code}: {response.text[:300]}",
                        )
                    self._sleep_before_retry(attempt)
                    continue

                data = response.json()
                if data.get("error"):
                    if attempt == self.max_retries:
                        raise SerpApiError(code="api_error", message=str(data.get("error")))
                    self._sleep_before_retry(attempt)
                    continue
                return data
            except requests.RequestException as exc:
                if attempt == self.max_retries:
                    raise SerpApiError(code="request_exception", message=str(exc)) from exc
                self._sleep_before_retry(attempt)
            except ValueError as exc:
                if attempt == self.max_retries:
                    raise SerpApiError(code="invalid_json", message=str(exc)) from exc
                self._sleep_before_retry(attempt)

        raise SerpApiError(code="unknown", message="Exceeded retry attempts")

    def _sleep_before_retry(self, attempt: int) -> None:
        index = min(attempt - 1, len(self.backoff_seconds) - 1)
        time.sleep(self.backoff_seconds[index])
