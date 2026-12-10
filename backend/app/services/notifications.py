"""Branded PatchPilot Slack Block Kit builder and GitHub comment poster."""

import logging
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

BRAND_HEADER = "PatchPilot • Autonomous bug-fixing with human-in-the-loop control"


def build_slack_hitl_blocks(
    run_id: str,
    repo: str,
    title: str,
    git_diff: str,
    test_logs: str,
    tests_passed: bool,
    iteration: int,
) -> list[dict[str, Any]]:
    """Build a Slack Block Kit payload with interactive Approve/Reject buttons."""
    status_badge = ":white_check_mark: Tests Passed" if tests_passed else ":warning: Needs Review"
    diff_preview = (git_diff or "No diff generated")[:1200]
    logs_preview = (test_logs or "No test logs")[:800]
    raw_run_id = run_id.split(":", 1)[-1] if ":" in run_id else run_id
    dashboard_link = f"{settings.frontend_url}/runs/{raw_run_id}"

    return [
        {
            "type": "header",
            "text": {
                "type": "plain_text",
                "text": f"PatchPilot HITL Gate • {repo}",
                "emoji": True,
            },
        },
        {
            "type": "context",
            "elements": [
                {"type": "mrkdwn", "text": f"*{BRAND_HEADER}*"}
            ],
        },
        {
            "type": "section",
            "fields": [
                {"type": "mrkdwn", "text": f"*Issue:*\n{title}"},
                {"type": "mrkdwn", "text": f"*Status:*\n{status_badge} (Iter {iteration})"},
            ],
        },
        {
            "type": "section",
            "text": {"type": "mrkdwn", "text": f"*Proposed Git Diff:*\n```{diff_preview}```"},
        },
        {
            "type": "section",
            "text": {"type": "mrkdwn", "text": f"*Sandbox Test Logs:*\n```{logs_preview}```"},
        },
        {
            "type": "actions",
            "block_id": f"patchpilot_hitl_{run_id}",
            "elements": [
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "Approve & Open Draft PR", "emoji": True},
                    "style": "primary",
                    "action_id": "patchpilot_approve",
                    "value": run_id,
                },
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "Reject Patch", "emoji": True},
                    "style": "danger",
                    "action_id": "patchpilot_reject",
                    "value": run_id,
                },
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "Inspect in Dashboard", "emoji": True},
                    "url": dashboard_link,
                    "action_id": "patchpilot_open_dashboard",
                },
            ],
        },
        {
            "type": "context",
            "elements": [
                {"type": "mrkdwn", "text": BRAND_HEADER}
            ],
        },
    ]


async def send_slack_hitl_notification(
    run_id: str,
    repo: str,
    title: str,
    git_diff: str,
    test_logs: str,
    tests_passed: bool,
    iteration: int,
) -> bool:
    """Send interactive HITL approval message to Slack via Bot Token or Webhook URL."""
    blocks = build_slack_hitl_blocks(
        run_id=run_id,
        repo=repo,
        title=title,
        git_diff=git_diff,
        test_logs=test_logs,
        tests_passed=tests_passed,
        iteration=iteration,
    )

    if settings.slack_bot_token and settings.slack_channel_id:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://slack.com/api/chat.postMessage",
                headers={"Authorization": f"Bearer {settings.slack_bot_token}"},
                json={
                    "channel": settings.slack_channel_id,
                    "text": f"PatchPilot HITL Gate for {repo}: {title}",
                    "blocks": blocks,
                },
            )
            return resp.is_success and resp.json().get("ok", False)

    if settings.slack_webhook_url:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                settings.slack_webhook_url,
                json={"text": f"PatchPilot HITL Gate for {repo}: {title}", "blocks": blocks},
            )
            return resp.is_success

    logger.info("Slack credentials not configured; HITL gate ready on PatchPilot Dashboard for run %s", run_id)
    return False


async def post_github_issue_comment(repo: str, issue_number: int | None, body: str) -> bool:
    """Post a branded PatchPilot status comment on a GitHub Issue or PR."""
    if not settings.github_token or issue_number is None:
        return False

    branded_body = f"{body}\n\n---\n*{BRAND_HEADER}*"
    url = f"https://api.github.com/repos/{repo}/issues/{issue_number}/comments"
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            url,
            headers={
                "Authorization": f"Bearer {settings.github_token}",
                "Accept": "application/vnd.github+json",
            },
            json={"body": branded_body},
        )
        return resp.is_success
