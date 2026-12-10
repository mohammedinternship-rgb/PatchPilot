"""Pytest suite for PatchPilot backend, sandbox, LangGraph HITL, Email OTP, and Tenant Isolation."""

import pytest
from httpx import ASGITransport, AsyncClient
from langgraph.checkpoint.memory import MemorySaver

from app.agents.graph import build_patchpilot_graph
from app.auth.db import init_auth_db
from app.db.database import init_db
from app.main import app
from app.sandbox.manager import SandboxManager
from app.sandbox.runner import SandboxRunner


@pytest.mark.asyncio
async def test_root_and_health_branding():
    await init_auth_db()
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/")
        assert resp.status_code == 200
        data = resp.json()
        assert data["name"] == "PatchPilot"
        assert data["title"] == "PatchPilot API"
        assert data["tagline"] == "Autonomous bug-fixing with human-in-the-loop control."

        health = await client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"


def test_sandbox_runner_executes_tests_and_git_diff():
    with SandboxManager(e2b_api_key="") as sbx:
        runner = SandboxRunner(sbx)
        runner.init_repo_from_files(
            {
                "calc.py": "def add(a, b):\n    return a - b\n",
                "test_calc.py": "from calc import add\n\ndef test_add():\n    assert add(2, 3) == 5\n",
            }
        )
        fail_res = runner.run_tests("python -m pytest -q")
        assert fail_res.exit_code != 0

        runner.apply_files({"calc.py": "def add(a, b):\n    return a + b\n"})
        pass_res = runner.run_tests("python -m pytest -q")
        assert pass_res.exit_code == 0

        diff = runner.extract_git_diff()
        assert "return a + b" in diff


@pytest.mark.asyncio
async def test_langgraph_hitl_interrupt_and_resume():
    saver = MemorySaver()
    graph = build_patchpilot_graph(checkpointer=saver)
    config = {"configurable": {"thread_id": "tenant_test:run123456789"}}

    initial = {
        "run_id": "run123456789",
        "thread_id": "tenant_test:run123456789",
        "source": "demo",
        "repo": "acme-corp/billing-service",
        "issue_number": 42,
        "title": "Discount > 100%",
        "description": "Should raise ValueError",
        "max_iterations": 3,
        "audit_events": [],
    }

    paused = await graph.ainvoke(initial, config=config)
    assert paused["tests_passed"] is True
    assert paused["status"] == "awaiting_approval"
    assert "pr_url" not in paused or paused["pr_url"] is None

    await graph.aupdate_state(config, {"hitl_approved": True, "hitl_reviewer": "alice"})
    resumed = await graph.ainvoke(None, config=config)
    assert resumed["status"] == "completed"
    assert resumed["pr_url"].startswith("https://github.com/acme-corp/billing-service/pull/")


@pytest.mark.asyncio
async def test_otp_auth_and_strict_tenant_isolation(monkeypatch):
    await init_auth_db()
    await init_db()

    captured_otps: dict[str, str] = {}

    async def fake_send_otp_email(to_email: str, otp: str, full_name: str = "") -> str:
        captured_otps[to_email] = otp
        return "mock"

    monkeypatch.setattr("app.auth.router.send_otp_email", fake_send_otp_email)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Unauthenticated request must be rejected
        unauth = await client.get("/api/runs")
        assert unauth.status_code == 401

        # 1. Authenticate User A
        import uuid as _uuid
        suffix = _uuid.uuid4().hex[:8]
        email_a = f"alice.{suffix}@example.com"
        req_a = await client.post("/api/auth/request-otp", json={"email": email_a, "full_name": "Alice"})
        assert req_a.status_code == 200
        otp_a = captured_otps[email_a]

        # Wrong OTP fails
        bad_verify = await client.post("/api/auth/verify-otp", json={"email": email_a, "otp": "000000"})
        assert bad_verify.status_code == 400

        # Correct OTP succeeds and provisions User A's isolated DB
        ver_a = await client.post("/api/auth/verify-otp", json={"email": email_a, "otp": otp_a})
        assert ver_a.status_code == 200
        token_a = ver_a.json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # Trigger demo run as User A
        demo_a = await client.post(
            "/api/demo/trigger?scenario=discount_overflow",
            headers=headers_a,
        )
        assert demo_a.status_code == 200
        run_a = demo_a.json()
        run_id_a = run_a["id"]
        assert run_a["status"] == "awaiting_approval"

        # 2. Authenticate User B
        email_b = f"bob.{suffix}@example.com"
        req_b = await client.post("/api/auth/request-otp", json={"email": email_b, "full_name": "Bob"})
        assert req_b.status_code == 200
        otp_b = captured_otps[email_b]

        ver_b = await client.post("/api/auth/verify-otp", json={"email": email_b, "otp": otp_b})
        assert ver_b.status_code == 200
        token_b = ver_b.json()["access_token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        assert ver_a.json()["user"]["tenant_db_key"] != ver_b.json()["user"]["tenant_db_key"]

        # 3. Verify User B sees 0 runs and cannot access or approve User A's run
        runs_b = await client.get("/api/runs", headers=headers_b)
        assert runs_b.status_code == 200
        assert runs_b.json() == []

        get_a_as_b = await client.get(f"/api/runs/{run_id_a}", headers=headers_b)
        assert get_a_as_b.status_code == 404

        approve_a_as_b = await client.post(
            f"/api/runs/{run_id_a}/approve",
            json={"reviewer": "bob", "comment": "hijack"},
            headers=headers_b,
        )
        assert approve_a_as_b.status_code == 404

        # 4. User A can still approve their own run
        approve_a = await client.post(
            f"/api/runs/{run_id_a}/approve",
            json={"reviewer": "alice", "comment": "LGTM"},
            headers=headers_a,
        )
        assert approve_a.status_code == 200
        assert approve_a.json()["status"] == "completed"
