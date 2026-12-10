"""Sentry error alert webhook parser with per-user tenant DB routing."""

from typing import Any

from fastapi import APIRouter, HTTPException, Request

from app.db.models import ErrorLog
from app.db.tenant_manager import open_tenant_session, validate_tenant_key
from app.services.orchestrator import start_patchpilot_run

router = APIRouter(prefix="/webhooks/sentry", tags=["Webhooks"])


async def _process_sentry_webhook(request: Request, tenant_db_key: str) -> dict[str, Any]:
    try:
        key = validate_tenant_key(tenant_db_key)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    payload = await request.json()
    data = payload.get("data", {})
    issue = data.get("issue", {}) or payload.get("event", {}) or payload

    project_slug = payload.get("project_slug") or issue.get("project", {}).get("slug", "billing-service")
    repo = payload.get("repo") or f"org/{project_slug}"
    title = issue.get("title") or payload.get("message") or "Sentry Runtime Exception"
    culprit = issue.get("culprit") or ""
    stack_trace = payload.get("stack_trace") or f"Culprit: {culprit}"

    async with open_tenant_session(key) as session:
        session.add(
            ErrorLog(
                service=project_slug,
                repo=repo,
                level=issue.get("level", "ERROR").upper(),
                message=title,
                stack_trace=stack_trace,
                context_json=payload,
            )
        )
        await session.commit()

        run = await start_patchpilot_run(
            session=session,
            tenant_db_key=key,
            source="sentry",
            repo=repo,
            title=title,
            description=f"Triggered by Sentry alert.\n{stack_trace}",
            metadata={"sentry_issue_id": issue.get("id"), "culprit": culprit},
        )
        return {"run_id": run.id, "status": run.status, "tenant_db_key": key}


@router.post("/{tenant_db_key}")
async def handle_tenant_sentry_webhook(tenant_db_key: str, request: Request) -> dict[str, Any]:
    return await _process_sentry_webhook(request, tenant_db_key)


@router.post("")
async def handle_default_sentry_webhook(request: Request) -> dict[str, Any]:
    return await _process_sentry_webhook(request, "tenant_default")
