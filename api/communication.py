from __future__ import annotations

import ast
import importlib
import importlib.util
import inspect
import json
import runpy
import sys
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter
from typing import Any, Callable, Iterator
from uuid import uuid4

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_AGENT_DIR = PROJECT_ROOT / "agent"
DEFAULT_MONITOR_FILE = PROJECT_ROOT / "api" / "output" / "monitor_events.jsonl"


class AgentApiError(RuntimeError):
    """Base class for communication API errors."""


class AgentEntrypointNotFoundError(AgentApiError):
    """Raised when no callable `run_once` can be discovered in the agent directory."""


class AgentExecutionError(AgentApiError):
    """Raised when agent entrypoint execution fails."""


@dataclass(frozen=True)
class AgentEntrypoint:
    function: Callable[..., Any]
    module_name: str
    file_path: Path
    function_name: str = "run_once"


class ApiMonitor:
    def __init__(self, log_file: Path | str | None = None) -> None:
        self.log_file = Path(log_file) if log_file else DEFAULT_MONITOR_FILE

    def record(
        self,
        *,
        trace_id: str,
        status: str,
        user_input: str,
        duration_ms: float,
        entrypoint: AgentEntrypoint | None = None,
        error_type: str | None = None,
        error_message: str | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            "trace_id": trace_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": status,
            "duration_ms": round(duration_ms, 3),
            "input_preview": _truncate(user_input, 120),
        }
        if entrypoint is not None:
            payload["entrypoint"] = {
                "module": entrypoint.module_name,
                "file": str(entrypoint.file_path),
                "function": entrypoint.function_name,
            }
        if error_type or error_message:
            payload["error"] = {"type": error_type or "", "message": error_message or ""}

        self.log_file.parent.mkdir(parents=True, exist_ok=True)
        with self.log_file.open("a", encoding="utf-8") as writer:
            writer.write(json.dumps(payload, ensure_ascii=False))
            writer.write("\n")

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        if limit <= 0:
            return []
        if not self.log_file.exists():
            return []
        lines = self.log_file.read_text(encoding="utf-8").splitlines()
        picked = lines[-limit:]
        events: list[dict[str, Any]] = []
        for line in picked:
            if not line.strip():
                continue
            try:
                data = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(data, dict):
                events.append(data)
        return events


class AgentCommunicationAPI:
    _CANDIDATE_MODULES: tuple[str, ...] = (
        "src.graph",
        "graph",
        "workflow",
        "src.workflow",
        "main",
    )
    _INPUT_ARG_NAMES: tuple[str, ...] = (
        "user_query",
        "query",
        "user_input",
        "input_text",
        "prompt",
        "text",
        "input",
    )

    def __init__(
        self,
        agent_dir: Path | str | None = None,
        monitor: ApiMonitor | None = None,
    ) -> None:
        self.agent_dir = Path(agent_dir) if agent_dir else DEFAULT_AGENT_DIR
        self.monitor = monitor or ApiMonitor()

    def run(self, user_input: str) -> Any:
        if not isinstance(user_input, str):
            raise TypeError("`run` expects string input.")

        trace_id = str(uuid4())
        started_at = perf_counter()
        entrypoint: AgentEntrypoint | None = None

        try:
            entrypoint = self._resolve_entrypoint()
            result = self._invoke(entrypoint.function, user_input)
        except Exception as exc:  # pragma: no cover - covered by behavior tests below
            duration_ms = (perf_counter() - started_at) * 1000
            self.monitor.record(
                trace_id=trace_id,
                status="error",
                user_input=user_input,
                duration_ms=duration_ms,
                entrypoint=entrypoint,
                error_type=type(exc).__name__,
                error_message=str(exc),
            )
            if isinstance(exc, AgentApiError):
                raise
            raise AgentExecutionError(f"Agent execution failed: {exc}") from exc

        duration_ms = (perf_counter() - started_at) * 1000
        self.monitor.record(
            trace_id=trace_id,
            status="success",
            user_input=user_input,
            duration_ms=duration_ms,
            entrypoint=entrypoint,
        )
        return result

    def health_check(self) -> dict[str, Any]:
        try:
            entrypoint = self._resolve_entrypoint()
        except Exception as exc:
            return {
                "status": "error",
                "agent_dir": str(self.agent_dir),
                "error_type": type(exc).__name__,
                "error_message": str(exc),
            }
        return {
            "status": "ok",
            "agent_dir": str(self.agent_dir),
            "entrypoint": {
                "module": entrypoint.module_name,
                "file": str(entrypoint.file_path),
                "function": entrypoint.function_name,
            },
        }

    def _resolve_entrypoint(self) -> AgentEntrypoint:
        if not self.agent_dir.exists() or not self.agent_dir.is_dir():
            raise AgentEntrypointNotFoundError(f"Agent directory does not exist: {self.agent_dir}")

        errors: list[str] = []

        for module_name in self._CANDIDATE_MODULES:
            module_file = self.agent_dir.joinpath(*module_name.split(".")).with_suffix(".py")
            if not module_file.exists():
                continue
            entrypoint, error = self._load_entrypoint(module_file=module_file, module_name=module_name)
            if entrypoint:
                return entrypoint
            if error:
                errors.append(error)

        for module_file in self._find_run_once_files():
            module_name = _module_name_from_file(self.agent_dir, module_file)
            entrypoint, error = self._load_entrypoint(module_file=module_file, module_name=module_name)
            if entrypoint:
                return entrypoint
            if error:
                errors.append(error)

        detail = f" Details: {' | '.join(errors)}" if errors else ""
        raise AgentEntrypointNotFoundError(
            f"Could not find a callable `run_once` under {self.agent_dir}.{detail}"
        )

    def _load_entrypoint(
        self,
        *,
        module_file: Path,
        module_name: str | None,
    ) -> tuple[AgentEntrypoint | None, str | None]:
        errors: list[str] = []

        # Prefer runpy first to avoid import cache interference after refactors.
        try:
            with _temporary_sys_path(self.agent_dir):
                namespace = runpy.run_path(str(module_file))
            function = namespace.get("run_once")
            if callable(function):
                entry_module_name = module_name or str(module_file.relative_to(self.agent_dir))
                return (
                    AgentEntrypoint(
                        function=function,
                        module_name=entry_module_name,
                        file_path=module_file,
                    ),
                    None,
                )
        except Exception as exc:
            errors.append(f"{module_file}: runpy failed ({type(exc).__name__}: {exc})")

        if module_name:
            try:
                module = self._import_module_from_file(module_name=module_name, module_file=module_file)
                function = getattr(module, "run_once", None)
                if callable(function):
                    return (
                        AgentEntrypoint(function=function, module_name=module_name, file_path=module_file),
                        None,
                    )
            except Exception as exc:
                errors.append(f"{module_file}: import failed ({type(exc).__name__}: {exc})")

        if errors:
            return None, " ; ".join(errors)
        return None, None

    def _import_module_from_file(self, *, module_name: str, module_file: Path):
        spec = importlib.util.spec_from_file_location(module_name, module_file)
        if spec is None or spec.loader is None:
            raise ImportError(f"Cannot create import spec for {module_file}")

        module = importlib.util.module_from_spec(spec)
        importlib.invalidate_caches()

        with _temporary_sys_path(self.agent_dir):
            sys.modules[module_name] = module
            try:
                spec.loader.exec_module(module)
            except Exception:
                sys.modules.pop(module_name, None)
                raise
        return module

    def _find_run_once_files(self) -> list[Path]:
        matched: list[Path] = []
        for module_file in sorted(self.agent_dir.rglob("*.py")):
            relative = module_file.relative_to(self.agent_dir)
            if "__pycache__" in relative.parts or ".pytest_cache" in relative.parts:
                continue
            if "tests" in relative.parts:
                continue
            if _module_has_run_once(module_file):
                matched.append(module_file)
        return matched

    def _invoke(self, function: Callable[..., Any], user_input: str) -> Any:
        try:
            signature = inspect.signature(function)
        except (TypeError, ValueError):
            return function(user_input)

        parameters = signature.parameters
        if not parameters:
            return function()

        for arg_name in self._INPUT_ARG_NAMES:
            if arg_name in parameters:
                return function(**{arg_name: user_input})

        if any(param.kind is inspect.Parameter.VAR_POSITIONAL for param in parameters.values()):
            return function(user_input)

        positional_params = [
            param
            for param in parameters.values()
            if param.kind in (inspect.Parameter.POSITIONAL_ONLY, inspect.Parameter.POSITIONAL_OR_KEYWORD)
        ]
        if positional_params:
            return function(user_input)

        keyword_only_params = [
            param for param in parameters.values() if param.kind is inspect.Parameter.KEYWORD_ONLY
        ]
        if keyword_only_params:
            return function(**{keyword_only_params[0].name: user_input})

        raise AgentExecutionError("Unsupported `run_once` signature: no injectable input parameter found.")


_default_api: AgentCommunicationAPI | None = None


def _get_default_api() -> AgentCommunicationAPI:
    global _default_api
    if _default_api is None:
        _default_api = AgentCommunicationAPI()
    return _default_api


def run(user_input: str) -> Any:
    """
    Stable public interface used by external callers.

    Example:
        run("总结近7天crypto新闻")
    """
    return _get_default_api().run(user_input)


def health_check() -> dict[str, Any]:
    return _get_default_api().health_check()


def recent_events(limit: int = 20) -> list[dict[str, Any]]:
    return _get_default_api().monitor.recent(limit=limit)


@contextmanager
def _temporary_sys_path(path: Path) -> Iterator[None]:
    path_str = str(path)
    inserted = False
    if path_str not in sys.path:
        sys.path.insert(0, path_str)
        inserted = True
    try:
        yield
    finally:
        if inserted:
            try:
                sys.path.remove(path_str)
            except ValueError:
                pass


def _module_has_run_once(module_file: Path) -> bool:
    try:
        parsed = ast.parse(module_file.read_text(encoding="utf-8"))
    except (OSError, SyntaxError, UnicodeDecodeError):
        return False
    for node in parsed.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == "run_once":
            return True
    return False


def _module_name_from_file(base_dir: Path, module_file: Path) -> str | None:
    relative = module_file.relative_to(base_dir).with_suffix("")
    if not all(part.isidentifier() for part in relative.parts):
        return None
    return ".".join(relative.parts)


def _truncate(text: str, max_length: int) -> str:
    if len(text) <= max_length:
        return text
    return text[: max_length - 3] + "..."

