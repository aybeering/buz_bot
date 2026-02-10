from pathlib import Path

from nanobot.agent.tools.filesystem import ListDirTool, ReadFileTool, WriteFileTool


async def test_filesystem_tools_allow_bot_and_workspace_roots(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    bot_root.mkdir()
    workspace_root.mkdir()

    read_tool = ReadFileTool(allowed_roots=[bot_root, workspace_root])
    write_tool = WriteFileTool(allowed_roots=[bot_root, workspace_root])
    list_tool = ListDirTool(allowed_roots=[bot_root, workspace_root])

    result1 = await write_tool.execute(str(bot_root / "a.txt"), "bot-file")
    result2 = await write_tool.execute(str(workspace_root / "b.txt"), "workspace-file")
    assert "Successfully wrote" in result1
    assert "Successfully wrote" in result2

    content1 = await read_tool.execute(str(bot_root / "a.txt"))
    content2 = await read_tool.execute(str(workspace_root / "b.txt"))
    assert content1 == "bot-file"
    assert content2 == "workspace-file"

    listing = await list_tool.execute(str(bot_root))
    assert "a.txt" in listing


async def test_filesystem_tools_reject_outside_and_traversal(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    outside = tmp_path / "outside"
    bot_root.mkdir()
    workspace_root.mkdir()
    outside.mkdir()
    (outside / "secret.txt").write_text("secret", encoding="utf-8")

    read_tool = ReadFileTool(allowed_roots=[bot_root, workspace_root])

    denied_abs = await read_tool.execute(str(outside / "secret.txt"))
    denied_traversal = await read_tool.execute("../outside/secret.txt")
    assert "outside allowed roots" in denied_abs
    assert "outside allowed roots" in denied_traversal


async def test_filesystem_tools_reject_symlink_escape(tmp_path: Path) -> None:
    bot_root = tmp_path / "bot"
    workspace_root = tmp_path / "workspace"
    outside = tmp_path / "outside"
    bot_root.mkdir()
    workspace_root.mkdir()
    outside.mkdir()
    (outside / "secret.txt").write_text("secret", encoding="utf-8")

    link_path = bot_root / "escaped-link"
    link_path.symlink_to(outside / "secret.txt")

    read_tool = ReadFileTool(allowed_roots=[bot_root, workspace_root])
    denied = await read_tool.execute(str(link_path))
    assert "outside allowed roots" in denied
