"""LangGraph node implementations for PatchPilot's cyclic bug-fixing workflow."""

import json
import logging
import re
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from app.agents.llm import get_llm
from app.agents.state import AgentState
from app.config import get_settings
from app.mcp_clients.fallbacks import DirectAPIFallback
from app.mcp_clients.manager import MCPClientManager
from app.sandbox.manager import SandboxManager
from app.sandbox.runner import SandboxRunner

logger = logging.getLogger(__name__)
settings = get_settings()


def _extract_code_block(text: str) -> str:
    match = re.search(r"```(?:python)?\n(.*?)```", text, re.DOTALL)
    return match.group(1).strip() if match else text.strip()


async def context_gatherer(state: AgentState) -> dict[str, Any]:
    """Gather recent commits, source files, and error logs via MCP clients."""
    mcp = MCPClientManager()
    repo = state["repo"]
    issue_number = state.get("issue_number")

    gh_ctx = await mcp.get_github_context(repo=repo, issue_number=issue_number)
    error_logs = await mcp.get_error_logs(repo=repo, limit=5)

    repo_files = dict(state.get("repo_files") or gh_ctx.get("files") or {})
    if not repo_files:
        repo_files = {
            "billing/calculator.py": (
                "def calculate_total(price: float, discount_pct: float) -> float:\n"
                "    if discount_pct < 0:\n"
                "        raise ValueError('Discount cannot be negative')\n"
                "    return price * (1 - discount_pct / 100)\n"
            )
        }

    events = list(state.get("audit_events") or [])
    events.append(
        {
            "actor": "agent",
            "action": "context_gathered",
            "detail": f"Fetched {len(gh_ctx.get('recent_commits', []))} commits and {len(error_logs)} error logs.",
        }
    )
    return {
        "commits": gh_ctx.get("recent_commits", []),
        "error_logs": error_logs,
        "repo_files": repo_files,
        "status": "running",
        "audit_events": events,
    }


async def test_writer(state: AgentState) -> dict[str, Any]:
    """Write a failing unit test that reproduces the reported bug."""
    llm = get_llm(state.get("llm_provider"))
    repo_files = state.get("repo_files") or {}
    repro_path = state.get("repro_test_path") or "tests/test_repro_bug.py"

    test_code = ""
    if llm is not None:
        try:
            prompt = (
                f"Issue Title: {state.get('title')}\n"
                f"Description: {state.get('description')}\n"
                f"Files:\n{json.dumps(repo_files, indent=2)}\n\n"
                "Write a concise pytest unit test that reproduces this bug and fails on the current code. "
                "Return only Python code in a ```python block."
            )
            resp = await llm.ainvoke(
                [
                    SystemMessage(content="You are PatchPilot's test reproduction agent."),
                    HumanMessage(content=prompt),
                ]
            )
            test_code = _extract_code_block(str(resp.content))
        except Exception as exc:
            logger.warning("LLM test_writer failed (%s); using deterministic fallback", exc)

    if not test_code:
        test_code = (
            "import pytest\n"
            "from billing.calculator import calculate_total\n\n"
            "def test_discount_cannot_exceed_100_percent():\n"
            "    with pytest.raises(ValueError, match='exceed 100'):\n"
            "        calculate_total(100.0, 150.0)\n"
        )

    events = list(state.get("audit_events") or [])
    events.append(
        {
            "actor": "agent",
            "action": "repro_test_written",
            "detail": f"Generated reproduction test at {repro_path}",
        }
    )
    return {
        "repro_test_path": repro_path,
        "repro_test_code": test_code,
        "iteration": 0,
        "audit_events": events,
    }


async def patch_generator(state: AgentState) -> dict[str, Any]:
    """Generate a minimal, targeted patch to fix the bug."""
    iteration = int(state.get("iteration", 0)) + 1
    llm = get_llm(state.get("llm_provider"))
    repo_files = dict(state.get("repo_files") or {})
    patched_files = dict(state.get("patched_files") or repo_files)

    llm_patched = False
    if llm is not None:
        try:
            prompt = (
                f"Iteration {iteration}. Fix the failing test below.\n"
                f"Issue: {state.get('title')}\n"
                f"Test ({state.get('repro_test_path')}):\n{state.get('repro_test_code')}\n"
                f"Last test logs:\n{state.get('test_logs', 'Initial run')}\n"
                f"Current files:\n{json.dumps(patched_files, indent=2)}\n\n"
                "Return JSON mapping file_path -> full updated file content."
            )
            resp = await llm.ainvoke(
                [
                    SystemMessage(content="You are PatchPilot's autonomous patch generator. Return valid JSON only."),
                    HumanMessage(content=prompt),
                ]
            )
            raw = str(resp.content).strip()
            parsed = json.loads(_extract_code_block(raw))
            if isinstance(parsed, dict):
                patched_files.update({str(k): str(v) for k, v in parsed.items()})
                llm_patched = True
        except Exception as exc:
            logger.warning("LLM patch_generator failed (%s); using fallback", exc)

    if not llm_patched:
        target_file = "billing/calculator.py"
        if target_file in patched_files or not patched_files:
            patched_files[target_file] = (
                "def calculate_total(price: float, discount_pct: float) -> float:\n"
                "    if discount_pct < 0:\n"
                "        raise ValueError('Discount cannot be negative')\n"
                "    if discount_pct > 100:\n"
                "        raise ValueError('Discount cannot exceed 100')\n"
                "    return price * (1 - discount_pct / 100)\n"
            )

    events = list(state.get("audit_events") or [])
    events.append(
        {
            "actor": "agent",
            "action": "patch_generated",
            "detail": f"Generated candidate patch (iteration {iteration}/{state.get('max_iterations', 3)})",
        }
    )
    return {
        "iteration": iteration,
        "patched_files": patched_files,
        "audit_events": events,
    }


async def test_runner(state: AgentState) -> dict[str, Any]:
    """Run the reproduction test against the patched code inside an isolated sandbox."""
    base_files = dict(state.get("repo_files") or {})
    patched_files = dict(state.get("patched_files") or {})
    repro_path = state.get("repro_test_path") or "tests/test_repro_bug.py"
    repro_code = state.get("repro_test_code") or ""

    with SandboxManager() as sbx:
        runner = SandboxRunner(sbx)
        # Ensure packages are importable in pytest
        init_files = dict(base_files)
        for fpath in list(base_files.keys()) + list(patched_files.keys()):
            if "/" in fpath:
                pkg = fpath.split("/", 1)[0]
                init_files.setdefault(f"{pkg}/__init__.py", "")
        init_files.setdefault("tests/__init__.py", "")
        runner.init_repo_from_files(init_files)

        apply_map = dict(patched_files)
        apply_map[repro_path] = repro_code
        runner.apply_files(apply_map)

        exec_res = runner.run_tests("python -m pytest -v")
        git_diff = runner.extract_git_diff()
        driver_name = sbx.driver_name

    passed = exec_res.exit_code == 0
    combined_logs = "\n".join(part for part in [exec_res.stdout.strip(), exec_res.stderr.strip()] if part)

    events = list(state.get("audit_events") or [])
    events.append(
        {
            "actor": "agent",
            "action": "tests_executed",
            "detail": f"Sandbox ({driver_name}) tests {'PASSED' if passed else 'FAILED'} on iteration {state.get('iteration', 1)}",
        }
    )

    next_status = "awaiting_approval" if (passed or int(state.get("iteration", 1)) >= int(state.get("max_iterations", 3))) else "running"
    return {
        "tests_passed": passed,
        "test_logs": combined_logs,
        "git_diff": git_diff,
        "sandbox_driver": driver_name,
        "status": next_status,
        "audit_events": events,
    }


async def pr_creator(state: AgentState) -> dict[str, Any]:
    """Create a Draft Pull Request on GitHub after human-in-the-loop approval."""
    fallback = DirectAPIFallback()
    repo = state["repo"]
    run_id = state["run_id"]
    branch_name = f"patchpilot/fix-{run_id[:8]}"
    pr_title = f"[PatchPilot] Fix: {state.get('title', 'Automated bug fix')}"
    pr_body = (
        f"## PatchPilot Autonomous Fix\n\n"
        f"**Issue:** {state.get('title')}\n"
        f"**Approved By:** {state.get('hitl_reviewer') or 'Engineer'}\n"
        f"**Iterations:** {state.get('iteration', 1)}\n\n"
        f"### Diff\n```diff\n{state.get('git_diff', '')}\n```\n\n"
        f"---\n*PatchPilot • Autonomous bug-fixing with human-in-the-loop control.*"
    )

    pr_url = await fallback.create_draft_pr(
        repo=repo,
        branch_name=branch_name,
        title=pr_title,
        body=pr_body,
    )

    events = list(state.get("audit_events") or [])
    events.append(
        {
            "actor": "agent",
            "action": "draft_pr_created",
            "detail": f"Opened Draft PR: {pr_url}",
        }
    )
    return {
        "pr_url": pr_url,
        "status": "completed",
        "audit_events": events,
    }
