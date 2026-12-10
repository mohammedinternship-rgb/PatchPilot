"""MCP Client Manager connecting to GitHub MCP and Postgres/Logs MCP servers with API fallbacks."""

import logging
import shlex
from typing import Any

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from app.config import get_settings
from app.mcp_clients.fallbacks import DirectAPIFallback

logger = logging.getLogger(__name__)
settings = get_settings()


class MCPClientManager:
    """Manages connections to GitHub and Postgres/Logs MCP servers.

    If local MCP server commands are not configured or fail to spawn, it seamlessly
    falls back to DirectAPIFallback (PyGithub + SQLAlchemy) so PatchPilot remains resilient.
    """

    def __init__(self) -> None:
        self.fallback = DirectAPIFallback()

    async def _call_mcp_tool(
        self,
        command: str,
        args_str: str,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> dict[str, Any] | None:
        if not command:
            return None

        args = shlex.split(args_str) if args_str else []
        server_params = StdioServerParameters(command=command, args=args)
        try:
            async with stdio_client(server_params) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    result = await session.call_tool(tool_name, arguments=arguments)
                    content_text = "\n".join(
                        getattr(block, "text", str(block)) for block in (result.content or [])
                    )
                    return {"tool": tool_name, "output": content_text, "source": "mcp"}
        except Exception as exc:
            logger.warning("MCP server call (%s/%s) failed, using fallback: %s", command, tool_name, exc)
            return None

    async def get_github_context(self, repo: str, issue_number: int | None = None) -> dict[str, Any]:
        """Fetch repository context via GitHub MCP server or PyGithub fallback."""
        mcp_res = await self._call_mcp_tool(
            settings.github_mcp_command,
            settings.github_mcp_args,
            "get_issue" if issue_number else "list_commits",
            {"repo": repo, "issue_number": issue_number} if issue_number else {"repo": repo},
        )
        if mcp_res is not None:
            return mcp_res
        return await self.fallback.fetch_github_context(repo=repo, issue_number=issue_number)

    async def get_error_logs(self, repo: str, limit: int = 10) -> list[dict[str, Any]]:
        """Fetch recent error logs via Postgres/Logs MCP server or SQLAlchemy fallback."""
        mcp_res = await self._call_mcp_tool(
            settings.postgres_mcp_command,
            settings.postgres_mcp_args,
            "query_error_logs",
            {"repo": repo, "limit": limit},
        )
        if mcp_res is not None:
            return [{"message": mcp_res["output"], "source": "mcp"}]
        return await self.fallback.fetch_recent_error_logs(repo=repo, limit=limit)
