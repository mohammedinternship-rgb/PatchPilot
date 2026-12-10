"""GitHub Issue/PR webhook handler with HMAC-SHA256 signature verification and per-user tenant routing."""

import hashlib
import hmac
from typing import Any

from fastapi import APIRouter, Header, HTTPException, Request

from app.config import get_settings
from app.db.tenant_manager import open_tenant_session, validate_tenant_key
from app.services.notifications import post_github_issue_comment
from app.services.orchestrator import start_patchpilot_run

router = APIRouter(prefix="/webhooks/github", tags=["Webhooks"])
settings = get_settings()


def verify_github_signature(payload_body: bytes, signature_header: str | None, secret: str) -> bool:
    """Verify X-Hub-Signature-256 HMAC signature."""
    if not secret:
        return True
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = "sha256=" + hmac.new(secret.encode("utf-8"), payload_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)


async def _process_github_webhook(
    request: Request,
    tenant_db_key: str,
    x_github_event: str,
    x_hub_signature_256: str | None,
) -> dict[str, Any]:
    try:
        key = validate_tenant_key(tenant_db_key)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    raw_body = await request.body()
    if not verify_github_signature(raw_body, x_hub_signature_256, settings.github_webhook_secret):
        raise HTTPException(status_code=401, detail="Invalid GitHub webhook signature")

    payload = await request.json()
    repo = payload.get("repository", {}).get("full_name", "unknown/repo")
    action = payload.get("action", "")

    async with open_tenant_session(key) as session:
        if x_github_event == "issues":
            issue = payload.get("issue", {})
            labels = [lbl.get("name", "").lower() for lbl in issue.get("labels", [])]
            if "bug" not in labels and action != "labeled":
                return {"ignored": True, "reason": "Issue does not have 'bug' label"}

            issue_number = issue.get("number")
            run = await start_patchpilot_run(
                session=session,
                tenant_db_key=key,
                source="github_issue",
                repo=repo,
                issue_number=issue_number,
                title=issue.get("title", "GitHub Bug Issue"),
                description=issue.get("body") or "",
                metadata={"action": action, "labels": labels},
            )
            await post_github_issue_comment(
                repo,
                issue_number,
                f"PatchPilot reproduced this bug and paused at the HITL approval gate (Run `{run.id}`).",
            )
            return {"run_id": run.id, "status": run.status, "tenant_db_key": key}

        if x_github_event == "pull_request":
            pr = payload.get("pull_request", {})
            pr_number = pr.get("number")
            run = await start_patchpilot_run(
                session=session,
                tenant_db_key=key,
                source="github_pr",
                repo=repo,
                issue_number=pr_number,
                title=pr.get("title", "GitHub PR Review"),
                description=pr.get("body") or "",
                metadata={"action": action, "head_ref": pr.get("head", {}).get("ref")},
            )
            return {"run_id": run.id, "status": run.status, "tenant_db_key": key}

    return {"ignored": True, "event": x_github_event}


@router.post("/{tenant_db_key}")
async def handle_tenant_github_webhook(
    tenant_db_key: str,
    request: Request,
    x_github_event: str = Header(default="issues"),
    x_hub_signature_256: str | None = Header(default=None),
) -> dict[str, Any]:
    return await _process_github_webhook(request, tenant_db_key, x_github_event, x_hub_signature_256)


@router.post("")
async def handle_default_github_webhook(
    request: Request,
    x_github_event: str = Header(default="issues"),
    x_hub_signature_256: str | None = Header(default=None),
) -> dict[str, Any]:
    return await _process_github_webhook(request, "tenant_default", x_github_event, x_hub_signature_256)
