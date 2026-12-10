"""SQLAlchemy ORM models for PatchPilot."""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class RunHistory(Base):
    """Tracks each autonomous bug-fixing run and its HITL state."""

    __tablename__ = "run_history"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    thread_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    source: Mapped[str] = mapped_column(String(32), default="github")  # github_issue | github_pr | sentry | demo
    repo: Mapped[str] = mapped_column(String(255))
    issue_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    title: Mapped[str] = mapped_column(String(500))
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(
        String(32),
        default="queued",
        index=True,
    )  # queued | running | awaiting_approval | approved | rejected | completed | failed
    current_step: Mapped[str] = mapped_column(String(64), default="queued")
    iteration: Mapped[int] = mapped_column(Integer, default=0)
    max_iterations: Mapped[int] = mapped_column(Integer, default=3)
    tests_passed: Mapped[bool] = mapped_column(default=False)
    repro_test_code: Mapped[str] = mapped_column(Text, default="")
    git_diff: Mapped[str] = mapped_column(Text, default="")
    test_logs: Mapped[str] = mapped_column(Text, default="")
    pr_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    sandbox_driver: Mapped[str] = mapped_column(String(32), default="subprocess")
    llm_provider: Mapped[str] = mapped_column(String(32), default="gemini")
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    audit_logs: Mapped[list["AuditLog"]] = relationship(
        back_populates="run",
        cascade="all, delete-orphan",
        order_by="AuditLog.created_at",
    )


class AuditLog(Base):
    """Immutable audit trail of agent steps and human-in-the-loop decisions."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(ForeignKey("run_history.id", ondelete="CASCADE"), index=True)
    actor: Mapped[str] = mapped_column(String(64))  # agent | system | human:slack | human:dashboard
    action: Mapped[str] = mapped_column(String(128))
    detail: Mapped[str] = mapped_column(Text, default="")
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    run: Mapped[RunHistory] = relationship(back_populates="audit_logs")


class ErrorLog(Base):
    """Application/Sentry error logs queried by the Postgres/Logs MCP server or fallback."""

    __tablename__ = "error_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    service: Mapped[str] = mapped_column(String(128), index=True)
    repo: Mapped[str] = mapped_column(String(255), index=True)
    level: Mapped[str] = mapped_column(String(32), default="ERROR")
    message: Mapped[str] = mapped_column(Text)
    stack_trace: Mapped[str] = mapped_column(Text, default="")
    context_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class UserIntegration(Base):
    """Per-user integration settings stored inside the user's isolated tenant database."""

    __tablename__ = "user_integrations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    config_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
