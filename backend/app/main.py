"""FastAPI application entry point for PatchPilot with Auth & Per-User Tenant DB Isolation."""

from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.db import init_auth_db
from app.auth.models import User
from app.auth.router import router as auth_router
from app.auth.security import get_current_user
from app.config import get_settings
from app.db.database import init_db
from app.db.models import UserIntegration
from app.db.tenant_manager import get_tenant_db
from app.services.demo_mode import trigger_demo_run
from app.services.orchestrator import (
    approve_run,
    get_run_by_id,
    list_runs,
    reject_run,
    start_patchpilot_run,
)
from app.webhooks.github import router as github_router
from app.webhooks.sentry import router as sentry_router
from app.webhooks.slack import router as slack_router

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_auth_db()
    await init_db()
    yield


app = FastAPI(
    title="PatchPilot API",
    description="Autonomous bug-fixing with human-in-the-loop control.",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(github_router)
app.include_router(sentry_router)
app.include_router(slack_router)


class HitlDecisionRequest(BaseModel):
    reviewer: str = "dashboard-engineer"
    comment: str = ""


class TriggerRunRequest(BaseModel):
    repo: str = "acme-corp/billing-service"
    title: str
    description: str = ""
    source: str = "manual"
    issue_number: int | None = None
    file_path: str = ""
    code_snippet: str = ""


class IntegrationSettingsRequest(BaseModel):
    provider: str
    config: dict[str, Any] = {}


def _serialize_run(run) -> dict[str, Any]:
    return {
        "id": run.id,
        "thread_id": run.thread_id,
        "source": run.source,
        "repo": run.repo,
        "issue_number": run.issue_number,
        "title": run.title,
        "description": run.description,
        "status": run.status,
        "current_step": run.current_step,
        "iteration": run.iteration,
        "max_iterations": run.max_iterations,
        "tests_passed": run.tests_passed,
        "repro_test_code": run.repro_test_code,
        "git_diff": run.git_diff,
        "test_logs": run.test_logs,
        "pr_url": run.pr_url,
        "sandbox_driver": run.sandbox_driver,
        "llm_provider": run.llm_provider,
        "created_at": run.created_at.isoformat() if run.created_at else None,
        "updated_at": run.updated_at.isoformat() if run.updated_at else None,
        "audit_logs": [
            {
                "id": log.id,
                "actor": log.actor,
                "action": log.action,
                "detail": log.detail,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in (run.audit_logs or [])
        ],
    }


@app.get("/", tags=["Health"])
async def root() -> dict[str, Any]:
    return {
        "name": "PatchPilot",
        "title": "PatchPilot API",
        "tagline": "Autonomous bug-fixing with human-in-the-loop control.",
        "version": settings.app_version,
        "status": "healthy",
        "docs_url": "/docs",
    }


@app.get("/health", tags=["Health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "PatchPilot API"}


@app.get("/api/runs", tags=["Runs"])
async def api_list_runs(
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> list[dict[str, Any]]:
    runs = await list_runs(session=tenant_db)
    return [_serialize_run(r) for r in runs]


@app.get("/api/runs/{run_id}", tags=["Runs"])
async def api_get_run(
    run_id: str,
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    run = await get_run_by_id(session=tenant_db, run_id=run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return _serialize_run(run)


@app.post("/api/runs", tags=["Runs"])
async def api_trigger_run(
    body: TriggerRunRequest,
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    repo_files = (
        {body.file_path.strip() or "app/module.py": body.code_snippet}
        if body.code_snippet.strip()
        else None
    )
    run = await start_patchpilot_run(
        session=tenant_db,
        tenant_db_key=current_user.tenant_db_key,
        source=body.source,
        repo=body.repo,
        issue_number=body.issue_number,
        title=body.title,
        description=body.description,
        repo_files=repo_files,
    )
    full_run = await get_run_by_id(session=tenant_db, run_id=run.id)
    return _serialize_run(full_run or run)


@app.post("/api/runs/{run_id}/approve", tags=["HITL"])
async def api_approve_run(
    run_id: str,
    body: HitlDecisionRequest,
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    try:
        run = await approve_run(
            session=tenant_db,
            run_id=run_id,
            reviewer=body.reviewer or current_user.email,
            comment=body.comment,
        )
        return _serialize_run(run)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/runs/{run_id}/reject", tags=["HITL"])
async def api_reject_run(
    run_id: str,
    body: HitlDecisionRequest,
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    try:
        run = await reject_run(
            session=tenant_db,
            run_id=run_id,
            reviewer=body.reviewer or current_user.email,
            reason=body.comment,
        )
        return _serialize_run(run)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/demo/trigger", tags=["Demo"])
async def api_trigger_demo(
    scenario: str = "discount_overflow",
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    run = await trigger_demo_run(
        session=tenant_db,
        tenant_db_key=current_user.tenant_db_key,
        scenario=scenario,
    )
    full_run = await get_run_by_id(session=tenant_db, run_id=run.id)
    return _serialize_run(full_run or run)


@app.get("/api/metrics", tags=["Metrics"])
async def api_metrics(
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    runs = await list_runs(session=tenant_db, limit=200)
    total = len(runs)
    awaiting = sum(1 for r in runs if r.status == "awaiting_approval")
    completed = sum(1 for r in runs if r.status == "completed")
    passed = sum(1 for r in runs if r.tests_passed)
    return {
        "total_runs": total,
        "awaiting_approval": awaiting,
        "completed_prs": completed,
        "pass_rate": round((passed / total) * 100, 1) if total else 0.0,
    }


@app.get("/api/settings/integrations", tags=["Settings"])
async def api_list_integrations(
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    rows = (await tenant_db.execute(select(UserIntegration))).scalars().all()
    return {
        "tenant_db_key": current_user.tenant_db_key,
        "webhooks": {
            "github": f"{settings.backend_url}/webhooks/github/{current_user.tenant_db_key}",
            "sentry": f"{settings.backend_url}/webhooks/sentry/{current_user.tenant_db_key}",
        },
        "integrations": [
            {"provider": r.provider, "config": r.config_json} for r in rows
        ],
    }


@app.post("/api/settings/integrations", tags=["Settings"])
async def api_upsert_integration(
    body: IntegrationSettingsRequest,
    current_user: User = Depends(get_current_user),
    tenant_db: AsyncSession = Depends(get_tenant_db),
) -> dict[str, Any]:
    stmt = select(UserIntegration).where(UserIntegration.provider == body.provider)
    existing = (await tenant_db.execute(stmt)).scalar_one_or_none()
    if existing is None:
        existing = UserIntegration(provider=body.provider, config_json=body.config)
        tenant_db.add(existing)
    else:
        existing.config_json = body.config
    await tenant_db.commit()
    return {"ok": True, "provider": body.provider}
