"""Shell execution tool."""

import asyncio
import os
import re
import shlex
from pathlib import Path
from typing import Any, Iterable, Sequence

from nanobot.agent.tools.base import Tool
from nanobot.runtime_paths import ALLOWED_ROOTS, normalize_allowed_roots, resolve_allowed_path


class ExecTool(Tool):
    """Tool to execute shell commands."""
    RAW_PATH_PATTERN = re.compile(
        r"(?P<path>(?:~|/|\./|\.\./|bot/|workspace/)[^\s<>()|;&'\"`]+|[A-Za-z]:[\\/][^\s<>()|;&'\"`]+)"
    )
    REDIRECT_TARGET_PATTERN = re.compile(
        r"(?:^|[\s;|&()])\d*(?:>>?|<<?)\s*(?P<target>[^\s;|&()]+)"
    )
    COMMAND_OPERATORS = {"|", "||", "&&", ";", "(", ")"}

    def __init__(
        self,
        timeout: int = 60,
        working_dir: str | None = None,
        allow_commands: Iterable[str] | None = None,
        allowed_roots: Sequence[Path] | None = None,
    ):
        self.timeout = timeout
        self.working_dir = working_dir
        _ = allow_commands  # Deprecated/no-op: command allowlist is intentionally disabled.
        self.allowed_roots = normalize_allowed_roots(allowed_roots or ALLOWED_ROOTS)

    @property
    def name(self) -> str:
        return "exec"

    @property
    def description(self) -> str:
        return "Execute a shell command and return its output. Use with caution."

    @property
    def parameters(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "command": {
                    "type": "string",
                    "description": "The shell command to execute"
                },
                "working_dir": {
                    "type": "string",
                    "description": "Optional working directory for the command"
                }
            },
            "required": ["command"]
        }

    async def execute(self, command: str, working_dir: str | None = None, **kwargs: Any) -> str:
        guard_error, cwd = self._guard_command(command, working_dir)
        if guard_error:
            return guard_error

        try:
            process = await asyncio.create_subprocess_shell(
                command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(cwd),
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=self.timeout
                )
            except asyncio.TimeoutError:
                process.kill()
                return f"Error: Command timed out after {self.timeout} seconds"

            output_parts = []

            if stdout:
                output_parts.append(stdout.decode("utf-8", errors="replace"))

            if stderr:
                stderr_text = stderr.decode("utf-8", errors="replace")
                if stderr_text.strip():
                    output_parts.append(f"STDERR:\n{stderr_text}")

            if process.returncode != 0:
                output_parts.append(f"\nExit code: {process.returncode}")

            result = "\n".join(output_parts) if output_parts else "(no output)"

            # Truncate very long output
            max_len = 10000
            if len(result) > max_len:
                result = result[:max_len] + f"\n... (truncated, {len(result) - max_len} more chars)"

            return result

        except Exception as e:
            return f"Error executing command: {str(e)}"

    def _guard_command(
        self,
        command: str,
        requested_working_dir: str | None,
    ) -> tuple[str | None, Path]:
        """Validate command for hard-isolated path access.

        NOTE: This is a static path visibility check. Runtime-expanded paths
        (e.g. via env vars/command substitution) are not fully analyzable
        without disabling shell features, which we intentionally keep enabled.
        """
        cmd = command.strip()
        if not cmd:
            return "Error: Command blocked by safety guard (empty command)", Path(os.getcwd())

        base_cwd = Path(self.working_dir).resolve() if self.working_dir else Path(os.getcwd()).resolve()
        try:
            cwd_path = (
                resolve_allowed_path(requested_working_dir, allowed_roots=self.allowed_roots, base_dir=base_cwd)
                if requested_working_dir
                else resolve_allowed_path(base_cwd, allowed_roots=self.allowed_roots)
            )
        except PermissionError:
            return "Error: Command blocked by safety guard (working_dir outside allowed roots)", base_cwd

        path_error = self._guard_path_arguments(cmd, cwd_path)
        if path_error:
            return path_error, cwd_path

        return None, cwd_path

    def _guard_path_arguments(self, command: str, cwd_path: Path) -> str | None:
        """Validate statically visible command paths stay in allowed roots."""
        for candidate in self._collect_path_candidates(command):
            try:
                resolve_allowed_path(candidate, allowed_roots=self.allowed_roots, base_dir=cwd_path)
            except PermissionError:
                return "Error: Command blocked by safety guard (path outside allowed roots)"
        return None

    def _collect_path_candidates(self, command: str) -> list[str]:
        """Collect statically visible path candidates from tokens and raw command."""
        candidates: list[str] = []
        seen: set[str] = set()

        def add_candidate(value: str, force: bool = False) -> None:
            v = value.strip().strip("'\"")
            if not v:
                return
            if not force and not self._looks_like_path(v):
                return
            if v not in seen:
                seen.add(v)
                candidates.append(v)

        try:
            tokens = shlex.split(command, posix=os.name != "nt")
        except ValueError:
            tokens = []

        for token in tokens:
            if token in self.COMMAND_OPERATORS:
                continue
            for value in self._extract_candidates_from_token(token):
                add_candidate(value)

        for m in self.RAW_PATH_PATTERN.finditer(command):
            add_candidate(m.group("path"))

        # Redirection targets are path-like even when written as plain filenames.
        for m in self.REDIRECT_TARGET_PATTERN.finditer(command):
            add_candidate(m.group("target"), force=True)

        return candidates

    @staticmethod
    def _extract_candidates_from_token(token: str) -> list[str]:
        """Extract possible path values from one shell token."""
        if token in {">", ">>", "<", "<<"}:
            return []

        # Handle merged redirect tokens like "2>/tmp/out.log" or ">>workspace/x.txt".
        redirect_match = re.match(r"^\d*(?:>>?|<<?)(.+)$", token)
        if redirect_match:
            value = redirect_match.group(1).strip()
            return [value] if value else []

        if token.startswith("--") and "=" in token:
            _, value = token.split("=", 1)
            return [value] if value else []
        if token.startswith("-"):
            return []
        return [token]

    @staticmethod
    def _looks_like_path(value: str) -> bool:
        """Heuristic for path-like CLI arguments."""
        if value in {".", "..", "~", "bot", "workspace"}:
            return True
        if value.startswith(("~", "/", "./", "../", ".\\", "..\\", "bot/", "workspace/")):
            return True
        if "\\" in value or "/" in value:
            return True
        if re.match(r"^[A-Za-z]:[\\/]", value):
            return True
        return False
