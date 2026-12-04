"""The fable-arena power package matches the Agent Plugins 1.0.0 shape Kiro loads."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pytest

from backend.core.config import REPO_ROOT

POWER = REPO_ROOT / "power" / "fable-arena"
TOOLS = {
    "list_fable_scenarios",
    "run_fable_crash_test",
    "mutate_scenario",
    "compare_agent_reliability",
}
REQUIRED_KEYWORDS = {"crash-test agent", "fable", "agent reliability"}
PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"
MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json"


def frontmatter(path: Path) -> dict[str, str]:
    match = re.match(r"---\n(.*?)\n---\n", path.read_text(encoding="utf-8"), re.DOTALL)
    assert match, f"{path} has no frontmatter"
    return dict(line.split(": ", 1) for line in match.group(1).splitlines())


@pytest.fixture(scope="module")
def plugin() -> dict[str, Any]:
    return json.loads((POWER / "plugin.json").read_text(encoding="utf-8"))


def test_manifest_uses_only_fields_the_schema_allows(plugin: dict[str, Any]) -> None:
    allowed = {
        "$schema",
        "name",
        "version",
        "description",
        "author",
        "homepage",
        "repository",
        "license",
        "keywords",
        "extensions",
    }
    assert set(plugin) <= allowed
    assert plugin["$schema"] == PLUGIN_SCHEMA
    assert re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?", plugin["name"])
    assert "--" not in plugin["name"]
    assert plugin["author"]["name"]


def test_keywords_cover_the_required_activation_phrases(plugin: dict[str, Any]) -> None:
    assert set(plugin["keywords"]) >= REQUIRED_KEYWORDS
    power_md = frontmatter(POWER / "POWER.md")["keywords"]
    for keyword in REQUIRED_KEYWORDS:
        assert f'"{keyword}"' in power_md


def test_mcp_config_is_a_closed_stdio_entry_that_launches_server_py() -> None:
    config = json.loads((POWER / "mcp.json").read_text(encoding="utf-8"))
    assert set(config) == {"$schema", "mcpServers"}
    assert config["$schema"] == MCP_SCHEMA
    [(name, server)] = config["mcpServers"].items()
    assert name == "fable-arena"
    assert set(server) <= {"type", "command", "args", "env", "cwd"}
    assert server["type"] == "stdio"
    assert server["command"] == "uv"
    assert server["args"][-1] == "${PLUGIN_ROOT}/server.py"
    assert (POWER / "server.py").is_file()
    assert "PLUGIN_ROOT" not in server.get("env", {})


def test_skill_name_matches_its_directory_and_it_activates_on_the_keywords() -> None:
    [skill] = sorted((POWER / "skills").glob("*/SKILL.md"))
    meta = frontmatter(skill)
    assert meta["name"] == skill.parent.name
    for keyword in REQUIRED_KEYWORDS:
        assert keyword in meta["description"]


@pytest.mark.parametrize("doc", ["POWER.md", "skills/crash-test/SKILL.md"])
def test_docs_name_every_tool_and_no_tool_that_does_not_exist(doc: str) -> None:
    text = (POWER / doc).read_text(encoding="utf-8")
    assert all(tool in text for tool in TOOLS)
    mentioned = set(re.findall(r"`((?:list_fable|run_fable|mutate|compare_agent)_[a-z_]+)`", text))
    assert mentioned <= TOOLS
