from pathlib import Path

from nanobot.agent.tools.shell import ExecTool


async def test_exec_allows_shell_pipeline_in_allowed_dir(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    bot_root.mkdir()
    workspace_root.mkdir()

    tool = ExecTool(
        timeout=5,
        working_dir=str(workspace_root),
        allowed_roots=[bot_root, workspace_root],
    )

    out = await tool.execute("printf hi | cat")
    assert out.strip() == "hi"


async def test_exec_rejects_outside_path_and_traversal(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    outside_root = tmp_path / "outside"
    bot_root.mkdir()
    workspace_root.mkdir()
    outside_root.mkdir()

    inside = workspace_root / "inside.md"
    outside = outside_root / "secret.txt"
    inside.write_text("ok", encoding="utf-8")
    outside.write_text("no", encoding="utf-8")

    tool = ExecTool(
        timeout=5,
        working_dir=str(workspace_root),
        allowed_roots=[bot_root, workspace_root],
    )

    ok_out = await tool.execute("cat inside.md")
    denied_abs = await tool.execute(f"cat {outside}")
    denied_rel = await tool.execute("cat ../outside/secret.txt")

    assert "ok" in ok_out
    assert "outside allowed roots" in denied_abs
    assert "outside allowed roots" in denied_rel


async def test_exec_rejects_outside_redirection_target(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    outside_root = tmp_path / "outside"
    bot_root.mkdir()
    workspace_root.mkdir()
    outside_root.mkdir()

    tool = ExecTool(
        timeout=5,
        working_dir=str(workspace_root),
        allowed_roots=[bot_root, workspace_root],
    )

    denied_abs = await tool.execute(f"echo x > {outside_root / 'out.txt'}")
    denied_rel = await tool.execute("echo x > ../outside/out.txt")
    assert "outside allowed roots" in denied_abs
    assert "outside allowed roots" in denied_rel


async def test_exec_allows_redirection_inside_workspace(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    bot_root.mkdir()
    workspace_root.mkdir()

    tool = ExecTool(
        timeout=5,
        working_dir=str(workspace_root),
        allowed_roots=[bot_root, workspace_root],
    )

    out = await tool.execute("echo ok > out.txt")
    read_back = await tool.execute("cat ./out.txt")

    assert "outside allowed roots" not in out
    assert "ok" in read_back


async def test_exec_rejects_working_dir_outside_roots(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    outside_root = tmp_path / "outside"
    bot_root.mkdir()
    workspace_root.mkdir()
    outside_root.mkdir()

    tool = ExecTool(
        timeout=5,
        working_dir=str(workspace_root),
        allowed_roots=[bot_root, workspace_root],
    )

    denied = await tool.execute("pwd", working_dir=str(outside_root))
    assert "working_dir outside allowed roots" in denied


async def test_exec_accepts_allow_commands_for_backward_compat(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    bot_root.mkdir()
    workspace_root.mkdir()

    tool = ExecTool(
        timeout=5,
        working_dir=str(workspace_root),
        allow_commands={"this-should-not-fail-construction"},
        allowed_roots=[bot_root, workspace_root],
    )

    out = await tool.execute("printf compat")
    assert out.strip() == "compat"
