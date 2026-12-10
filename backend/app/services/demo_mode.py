"""Built-in zero-config end-to-end simulation mode for PatchPilot (tenant-isolated)."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ErrorLog, RunHistory
from app.services.orchestrator import start_patchpilot_run


async def trigger_demo_run(
    session: AsyncSession,
    tenant_db_key: str,
    scenario: str = "discount_overflow",
) -> RunHistory:
    """Seed a realistic ErrorLog entry in the user's tenant DB and run PatchPilot."""
    repo = "acme-corp/billing-service"
    if scenario == "discount_overflow":
        title = "calculate_total allows discount_pct > 100 causing negative invoice totals"
        description = (
            "Customers passing discount_pct=150 receive negative invoice totals instead of a ValueError. "
            "Observed in Sentry billing-worker."
        )
        stack_trace = (
            "Traceback (most recent call last):\n"
            "  File 'billing/calculator.py', line 5, in calculate_total\n"
            "    return price * (1 - discount_pct / 100)\n"
            "AssertionError: Invoice total must not be negative"
        )
    else:
        title = f"Simulated Sentry Bug: {scenario}"
        description = "Automated demo bug reproduction and patching run."
        stack_trace = "RuntimeError: Simulated exception in demo_mode"

    files = {
        "billing/calculator.py": (
            "def calculate_total(price: float, discount_pct: float) -> float:\n"
            "    if discount_pct < 0:\n"
            "        raise ValueError('Discount cannot be negative')\n"
            "    return price * (1 - discount_pct / 100)\n"
        )
    }

    session.add(
        ErrorLog(
            service="billing-api",
            repo=repo,
            level="ERROR",
            message=title,
            stack_trace=stack_trace,
            context_json={"scenario": scenario, "demo": True},
        )
    )
    await session.commit()

    return await start_patchpilot_run(
        session=session,
        tenant_db_key=tenant_db_key,
        source="demo",
        repo=repo,
        issue_number=42,
        title=title,
        description=description,
        repo_files=files,
        metadata={"scenario": scenario},
    )
