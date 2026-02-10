"""Runtime path policy for hard isolation.

All filesystem access in nanobot must stay inside:
1) bot root directory
2) parent workspace directory (..)
"""

from __future__ import annotations

from pathlib import Path
from typing import Iterable, Sequence


BOT_ROOT = Path(__file__).resolve().parent.parent.resolve()
WORKSPACE_ROOT = BOT_ROOT.parent.resolve()
DATA_ROOT = (WORKSPACE_ROOT / ".nanobot").resolve()
ALLOWED_ROOTS = (BOT_ROOT, WORKSPACE_ROOT)


def ensure_runtime_dirs() -> None:
    """Create required runtime directories inside allowed roots."""
    WORKSPACE_ROOT.mkdir(parents=True, exist_ok=True)
    DATA_ROOT.mkdir(parents=True, exist_ok=True)


def normalize_allowed_roots(allowed_roots: Sequence[Path] | None = None) -> tuple[Path, ...]:
    """Normalize and deduplicate allowed roots."""
    roots = allowed_roots or ALLOWED_ROOTS
    normalized: list[Path] = []
    seen: set[Path] = set()
    for root in roots:
        resolved = Path(root).expanduser().resolve()
        if resolved not in seen:
            seen.add(resolved)
            normalized.append(resolved)
    return tuple(normalized)


def is_within_allowed_roots(path: Path, allowed_roots: Sequence[Path] | None = None) -> bool:
    """Check whether path is inside one of allowed roots."""
    resolved = Path(path).expanduser().resolve()
    for root in normalize_allowed_roots(allowed_roots):
        try:
            resolved.relative_to(root)
            return True
        except ValueError:
            continue
    return False


def resolve_user_path(path: str | Path, base_dir: Path | None = None) -> Path:
    """Resolve user path with stable aliases and relative defaults.

    Supported aliases:
    - bot/... -> BOT_ROOT/...
    - workspace/... -> WORKSPACE_ROOT/...
    """
    raw = str(path).strip()
    if raw == "bot":
        candidate = BOT_ROOT
    elif raw == "workspace":
        candidate = WORKSPACE_ROOT
    elif raw.startswith("bot/"):
        candidate = BOT_ROOT / raw[len("bot/"):]
    elif raw.startswith("workspace/"):
        candidate = WORKSPACE_ROOT / raw[len("workspace/"):]
    else:
        p = Path(raw).expanduser()
        if p.is_absolute():
            candidate = p
        else:
            root = (base_dir or BOT_ROOT).expanduser().resolve()
            candidate = root / p
    return candidate.resolve()


def resolve_allowed_path(
    path: str | Path,
    allowed_roots: Sequence[Path] | None = None,
    base_dir: Path | None = None,
) -> Path:
    """Resolve path and enforce the hard allowlist roots."""
    resolved = resolve_user_path(path, base_dir=base_dir)
    if not is_within_allowed_roots(resolved, allowed_roots):
        raise PermissionError(f"Path {path} is outside allowed roots")
    return resolved


def resolve_allowed_paths(
    paths: Iterable[str | Path],
    allowed_roots: Sequence[Path] | None = None,
    base_dir: Path | None = None,
) -> list[Path]:
    """Resolve multiple paths with the same policy."""
    return [resolve_allowed_path(p, allowed_roots=allowed_roots, base_dir=base_dir) for p in paths]
