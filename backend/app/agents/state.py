"""LangGraph AgentState definition for PatchPilot."""

from typing import Any, TypedDict


class AgentState(TypedDict, total=False):
    run_id: str
    thread_id: str
    source: str
    repo: str
    issue_number: int | None
    title: str
    description: str

    # Context gathered via MCP / Fallbacks
    commits: list[dict[str, Any]]
    error_logs: list[dict[str, Any]]
    repo_files: dict[str, str]

    # Reproduction & Patching Loop
    repro_test_path: str
    repro_test_code: str
    patched_files: dict[str, str]
    git_diff: str
    test_logs: str
    tests_passed: bool
    iteration: int
    max_iterations: int
    sandbox_driver: str
    llm_provider: str

    # HITL & Delivery
    hitl_approved: bool | None
    hitl_reviewer: str | None
    hitl_comment: str | None
    pr_url: str | None
    status: str
    audit_events: list[dict[str, Any]]
