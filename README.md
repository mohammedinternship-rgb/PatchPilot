# PatchPilot

> **Autonomous bug-fixing with human-in-the-loop control.**

PatchPilot is a 100% free-tier-deployable **Autonomous PR Review, Bug Reproduction & Patch Agent** with a flagship Next.js 15 SaaS dashboard. It triages GitHub Issues, Pull Requests, and Sentry error alerts, reproduces bugs in an isolated sandbox, iterates on patches with free-tier LLMs (Google Gemini or Groq), pauses at a durable PostgreSQL checkpoint for human approval (via Slack or the Web Dashboard), and opens a Draft Pull Request upon approval.

---

## Architecture

1. **Trigger Layer:** FastAPI webhooks for GitHub (`issues` labeled `bug`, `pull_request`), Sentry alerts, and an importable `n8n/patchpilot_workflow.json`.
2. **Context Gathering (MCP + Fallbacks):** `MCPClientManager` connects to GitHub and Postgres/Logs MCP servers via the `mcp` Python SDK, with automatic fallback to PyGithub and SQLAlchemy.
3. **Cyclic LangGraph Agent:**
   - `context_gatherer` -> `test_writer` -> `patch_generator` -> `test_runner` (max 3 iterations)
   - Mandatory HITL pause (`interrupt_before=["pr_creator"]`) backed by `AsyncPostgresSaver` (or `MemorySaver` in local SQLite mode).
4. **Dual-Driver SandboxManager:** Uses **E2B (`e2b-code-interpreter`)** when `E2B_API_KEY` is set, with automatic fallback to **Local Docker** or isolated subprocess execution.
5. **HITL Delivery:** Sends interactive Block Kit messages to Slack and renders real-time diffs, sandbox logs, and audit trails in the PatchPilot Web Dashboard.

---

## Quickstart (Zero-Config Local Dev)

### 1. Backend (FastAPI + LangGraph)
```bash
cd patchpilot/backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open Swagger docs at `http://localhost:8000/docs`.

### 2. Frontend (Next.js 15 Dashboard)
```bash
cd patchpilot/frontend
npm install
npm run dev
```
Open `http://localhost:3000` and click **Run Demo Simulation** to test the full reproduction, patching, sandbox testing, and HITL approval flow without any external API keys.

### 3. Docker Compose (Full Stack + Postgres)
```bash
cd patchpilot
docker compose up --build
```

---

## Email OTP Setup (100% Free)

PatchPilot supports passwordless 6-digit Email OTP login with per-user isolated databases (`tenant_<id>` Postgres schemas or `user_<id>.db` SQLite files).

### Option A: Console Mode (Default Zero-Config)
Leave `EMAIL_PROVIDER=console` in `.env`. The 6-digit OTP is printed directly in the backend terminal.

### Option B: Free Gmail App Password SMTP (3 Steps)
1. Enable **2-Step Verification** on your Google Account and generate an **App Password** under *Security -> App Passwords*.
2. Set in `.env`:
   ```env
   EMAIL_PROVIDER=smtp
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your.name@gmail.com
   SMTP_PASSWORD=your-16-char-app-password
   EMAIL_FROM=PatchPilot <your.name@gmail.com>
   ```
3. Restart the backend — PatchPilot will send branded HTML OTP emails to any recipient for free.

### Option C: Resend Free Tier
Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=re_...`, and `EMAIL_FROM=PatchPilot <onboarding@resend.dev>`.

---

## 100% Free-Tier Production Hosting Guide

1. **Database (Free):** Create a free PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the `postgresql+asyncpg://...` connection string to `DATABASE_URL`.
2. **LLM (Free):** Get a free API key from [Google AI Studio (Gemini)](https://aistudio.google.com) or [Groq](https://console.groq.com).
3. **Sandbox (Free Tier):** Sign up for [E2B](https://e2b.dev) and set `E2B_API_KEY`.
4. **Backend (Free):** Deploy `backend/` on [Render](https://render.com) using the included `render.yaml` blueprint (or Hugging Face Spaces Docker).
5. **Frontend (Free):** Deploy `frontend/` on [Vercel](https://vercel.com) with `NEXT_PUBLIC_API_URL` pointing to your Render backend URL.
