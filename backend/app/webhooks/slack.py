"""Slack interactive button callback handler (Approve / Reject) with tenant routing."""

import hashlib
import hmac
import json
import time
from typing import Any

from fastapi import APIRouter, Form, Header, HTTPException, Request

from app.config import get_settings
from app.db.tenant_manager import open_tenant_session
from app.services.orchestrator import approve_run, reject_run

router = APIRouter(prefix="/webhooks/slack", tags=["Webhooks"])
settings = get_settings()


def verify_slack_signature(body: bytes, timestamp: str | None, signature: str | None, secret: str) -> bool:
    if not secret:
        return True
    if not timestamp or not signature:
        return False
    if abs(time.time() - int(timestamp)) > 300:
        return False
    basestring = f"v0:{timestamp}:{body.decode('utf-8')}".encode("utf-8")
    expected = "v0=" + hmac.new(secret.encode("utf-8"), basestring, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@router.post("/actions")
async def handle_slack_action(
    request: Request,
    payload: str = Form(...),
    x_slack_request_timestamp: str | None = Header(default=None),
    x_slack_signature: str | None = Header(default=None),
) -> dict[str, Any]:
    raw_body = await request.body()
    if not verify_slack_signature(
        raw_body, x_slack_request_timestamp, x_slack_signature, settings.slack_signing_secret
    ):
        raise HTTPException(status_code=401, detail="Invalid Slack signature")

    data = json.loads(payload)
    actions = data.get("actions", [])
    if not actions:
        return {"ok": True}

    action = actions[0]
    action_id = action.get("action_id")
    raw_value = action.get("value") or ""
    reviewer = data.get("user", {}).get("username", "slack-engineer")

    if ":" in raw_value:
        tenant_db_key, run_id = raw_value.split(":", 1)
    else:
        tenant_db_key, run_id = "tenant_default", raw_value

    async with open_tenant_session(tenant_db_key) as session:
        if action_id == "patchpilot_approve" and run_id:
            run = await approve_run(session=session, run_id=run_id, reviewer=f"slack:{reviewer}")
            return {
                "replace_original": False,
                "text": f":white_check_mark: Approved by @{reviewer}. Draft PR opened: {run.pr_url}\n_PatchPilot • Autonomous bug-fixing with human-in-the-loop control._",
            }

        if action_id == "patchpilot_reject" and run_id:
            await reject_run(session=session, run_id=run_id, reviewer=f"slack:{reviewer}")
            return {
                "replace_original": False,
                "text": f":x: Patch `{run_id}` rejected by @{reviewer}.\n_PatchPilot • Autonomous bug-fixing with human-in-the-loop control._",
            }

    return {"ok": True}
