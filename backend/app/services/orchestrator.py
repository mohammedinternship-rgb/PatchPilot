"""Orchestrator bridging FastAPI routes/webhooks, LangGraph execution, and per-user tenant DB persistence."""

import uuid
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.graph import build_patchpilot_graph
from app.agents.state import AgentState
from app.config import get_settings
from app.db.database import get_checkpointer
from app.db.models import AuditLog, RunHistory
from app.services.notifications import send_slack_hitl_notification

settings = get_settings()


async def start_patchpilot_run(
    session: AsyncSession,
    tenant_db_key: str,
    source: str,
    repo: str,
    title: str,
    description: str = "",
    issue_number: int | None = None,
    repo_files: dict[str, str] | None = None,
    metadata: dict[str, Any] | None = None,
) -> RunHistory:
    """Create a RunHistory record in the user's tenant DB and execute LangGraph up to HITL gate."""
    run_id = uuid.uuid4().hex[:12]
    # Scope LangGraph thread_id strictly by tenant_db_key
    thread_id = f"{tenant_db_key}:{run_id}"

    run = RunHistory(
        id=run_id,
        thread_id=thread_id,
        source=source,
        repo=repo,
        issue_number=issue_number,
        title=title,
        description=description,
        status="running",
        current_step="context_gatherer",
        max_iterations=settings.max_patch_iterations,
        llm_provider=settings.llm_provider,
        metadata_json=metadata or {},
    )
    session.add(run)
    session.add(
        AuditLog(
            run_id=run_id,
            actor="system",
            action="run_triggered",
            detail=f"Triggered via {source} for {repo} (workspace: {tenant_db_key})",
        )
    )
    await session.commit()

    initial_state: AgentState = {
        "run_id": run_id,
        "thread_id": thread_id,
        "source": source,
        "repo": repo,
        "issue_number": issue_number,
        "title": title,
        "description": description,
        "repo_files": repo_files or {},
        "max_iterations": settings.max_patch_iterations,
        "llm_provider": settings.llm_provider,
        "audit_events": [],
    }

    config = {"configurable": {"thread_id": thread_id}}
    async with get_checkpointer() as checkpointer:
        graph = build_patchpilot_graph(checkpointer=checkpointer)
        result_state = await graph.ainvoke(initial_state, config=config)

    stmt = select(RunHistory).where(RunHistory.id == run_id)
    db_run = (await session.execute(stmt)).scalar_one()
    db_run.status = result_state.get("status", "awaiting_approval")
    db_run.current_step = "hitl_gate"
    db_run.iteration = int(result_state.get("iteration", 1))
    db_run.tests_passed = bool(result_state.get("tests_passed", False))
    db_run.repro_test_code = result_state.get("repro_test_code", "")
    db_run.git_diff = result_state.get("git_diff", "")
    db_run.test_logs = result_state.get("test_logs", "")
    db_run.sandbox_driver = result_state.get("sandbox_driver", "subprocess")

    for ev in result_state.get("audit_events", []):
        session.add(
            AuditLog(
                run_id=run_id,
                actor=ev.get("actor", "agent"),
                action=ev.get("action", "step"),
                detail=ev.get("detail", ""),
            )
        )
    session.add(
        AuditLog(
            run_id=run_id,
            actor="system",
            action="hitl_gate_paused",
            detail="Paused before pr_creator awaiting human approval.",
        )
    )
    await session.commit()
    await session.refresh(db_run)

    await send_slack_hitl_notification(
        run_id=f"{tenant_db_key}:{run_id}",
        repo=repo,
        title=title,
        git_diff=db_run.git_diff,
        test_logs=db_run.test_logs,
        tests_passed=db_run.tests_passed,
        iteration=db_run.iteration,
    )
    return db_run


async def approve_run(
    session: AsyncSession,
    run_id: str,
    reviewer: str = "dashboard-user",
    comment: str = "",
) -> RunHistory:
    """Resume the interrupted LangGraph thread after human approval and create Draft PR."""
    stmt = (
        select(RunHistory)
        .options(selectinload(RunHistory.audit_logs))
        .where(RunHistory.id == run_id)
    )
    db_run = (await session.execute(stmt)).scalar_one_or_none()
    if db_run is None:
        raise ValueError(f"Run {run_id} not found")
    thread_id = db_run.thread_id

    config = {"configurable": {"thread_id": thread_id}}
    async with get_checkpointer() as checkpointer:
        graph = build_patchpilot_graph(checkpointer=checkpointer)
        await graph.aupdate_state(
            config,
            {"hitl_approved": True, "hitl_reviewer": reviewer, "hitl_comment": comment},
        )
        final_state = await graph.ainvoke(None, config=config)

    db_run.status = "completed"
    db_run.current_step = "pr_creator"
    db_run.pr_url = final_state.get("pr_url")
    session.add(
        AuditLog(
            run_id=run_id,
            actor=f"human:{reviewer}",
            action="hitl_approved",
            detail=comment or "Approved patch and resumed graph to open Draft PR.",
        )
    )
    if db_run.pr_url:
        session.add(
            AuditLog(
                run_id=run_id,
                actor="agent",
                action="draft_pr_created",
                detail=f"Draft PR opened at {db_run.pr_url}",
            )
        )
    await session.commit()
    await session.refresh(db_run)
    return db_run


async def reject_run(
    session: AsyncSession,
    run_id: str,
    reviewer: str = "dashboard-user",
    reason: str = "",
) -> RunHistory:
    """Reject a proposed patch at the HITL gate without creating a PR."""
    stmt = (
        select(RunHistory)
        .options(selectinload(RunHistory.audit_logs))
        .where(RunHistory.id == run_id)
    )
    db_run = (await session.execute(stmt)).scalar_one_or_none()
    if db_run is None:
        raise ValueError(f"Run {run_id} not found")

    db_run.status = "rejected"
    db_run.current_step = "hitl_rejected"
    session.add(
        AuditLog(
            run_id=run_id,
            actor=f"human:{reviewer}",
            action="hitl_rejected",
            detail=reason or "Patch rejected at human-in-the-loop gate.",
        )
    )
    await session.commit()
    await session.refresh(db_run)
    return db_run


async def list_runs(session: AsyncSession, limit: int = 50) -> list[RunHistory]:
    stmt = (
        select(RunHistory)
        .options(selectinload(RunHistory.audit_logs))
        .order_by(desc(RunHistory.created_at))
        .limit(limit)
    )
    return list((await session.execute(stmt)).scalars().all())


async def get_run_by_id(session: AsyncSession, run_id: str) -> RunHistory | None:
    stmt = (
        select(RunHistory)
        .options(selectinload(RunHistory.audit_logs))
        .where(RunHistory.id == run_id)
    )
    return (await session.execute(stmt)).scalar_one_or_none()
