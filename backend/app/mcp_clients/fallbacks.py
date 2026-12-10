"""Direct API fallbacks for GitHub REST (PyGithub) and Postgres/Logs (SQLAlchemy)."""

import logging
from typing import Any

from github import Github
from sqlalchemy import desc, select

from app.config import get_settings
from app.db.database import AsyncSessionLocal
from app.db.models import ErrorLog

logger = logging.getLogger(__name__)
settings = get_settings()


class DirectAPIFallback:
    """Fallback data access when MCP servers are not spawned."""

    def __init__(self, github_token: str | None = None) -> None:
        self.github_token = github_token or settings.github_token

    async def fetch_github_context(
        self,
        repo: str,
        issue_number: int | None = None,
    ) -> dict[str, Any]:
        """Fetch recent commits, issue/PR details, and relevant files via PyGithub."""
        if not self.github_token:
            logger.info("No GITHUB_TOKEN configured; returning simulated GitHub context for %s", repo)
            return {
                "repo": repo,
                "issue_number": issue_number,
                "recent_commits": [
                    {
                        "sha": "a1b2c3d",
                        "message": "fix: handle edge case in discount calculation",
                        "author": "alex-dev",
                    },
                    {
                        "sha": "e4f5g6h",
                        "message": "refactor: extract pricing helper into billing/calculator.py",
                        "author": "sam-eng",
                    },
                ],
                "files": {
                    "billing/calculator.py": (
                        "def calculate_total(price: float, discount_pct: float) -> float:\n"
                        "    if discount_pct < 0:\n"
                        "        raise ValueError('Discount cannot be negative')\n"
                        "    # BUG: missing upper bound check for discount_pct > 100\n"
                        "    return price * (1 - discount_pct / 100)\n"
                    )
                },
                "source": "fallback_simulated",
            }

        try:
            gh = Github(self.github_token)
            gh_repo = gh.get_repo(repo)
            commits = [
                {
                    "sha": c.sha[:7],
                    "message": c.commit.message.splitlines()[0],
                    "author": c.commit.author.name if c.commit.author else "unknown",
                }
                for c in gh_repo.get_commits()[:5]
            ]

            issue_data: dict[str, Any] = {}
            if issue_number is not None:
                issue = gh_repo.get_issue(number=issue_number)
                issue_data = {
                    "title": issue.title,
                    "body": issue.body or "",
                    "labels": [lbl.name for lbl in issue.labels],
                    "state": issue.state,
                }

            return {
                "repo": repo,
                "issue_number": issue_number,
                "issue": issue_data,
                "recent_commits": commits,
                "files": {},
                "source": "pygithub_rest",
            }
        except Exception as exc:
            logger.warning("GitHub lookup failed for %s (%s); using fallback context", repo, exc)
            return {
                "repo": repo,
                "issue_number": issue_number,
                "recent_commits": [],
                "files": {},
                "source": "fallback_after_error",
            }

    async def fetch_recent_error_logs(self, repo: str, limit: int = 10) -> list[dict[str, Any]]:
        """Query ErrorLog table directly via SQLAlchemy."""
        async with AsyncSessionLocal() as session:
            stmt = (
                select(ErrorLog)
                .where(ErrorLog.repo == repo)
                .order_by(desc(ErrorLog.created_at))
                .limit(limit)
            )
            result = await session.execute(stmt)
            rows = result.scalars().all()
            return [
                {
                    "id": row.id,
                    "service": row.service,
                    "level": row.level,
                    "message": row.message,
                    "stack_trace": row.stack_trace,
                    "created_at": row.created_at.isoformat() if row.created_at else None,
                }
                for row in rows
            ]

    async def create_draft_pr(
        self,
        repo: str,
        branch_name: str,
        title: str,
        body: str,
        base: str = "main",
    ) -> str:
        """Open a Draft Pull Request on GitHub via PyGithub, or return a simulated URL in demo mode."""
        if not self.github_token:
            return f"https://github.com/{repo}/pull/999-draft"

        try:
            gh = Github(self.github_token)
            gh_repo = gh.get_repo(repo)
            pr = gh_repo.create_pull(
                title=title,
                body=body,
                head=branch_name,
                base=base,
                draft=True,
            )
            return pr.html_url
        except Exception as exc:
            logger.warning("GitHub Draft PR creation failed for %s (%s); returning simulated URL", repo, exc)
            return f"https://github.com/{repo}/pull/999-draft"
