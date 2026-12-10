export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  tenant_db_key: string;
  is_verified: boolean;
  created_at?: string | null;
  last_login_at?: string | null;
}

export interface AuditLogEntry {
  id: number;
  actor: string;
  action: string;
  detail: string;
  created_at: string | null;
}

export interface PatchRun {
  id: string;
  thread_id: string;
  source: string;
  repo: string;
  issue_number: number | null;
  title: string;
  description: string;
  status: "queued" | "running" | "awaiting_approval" | "completed" | "rejected" | "failed" | string;
  current_step: string;
  iteration: number;
  max_iterations: number;
  tests_passed: boolean;
  repro_test_code: string;
  git_diff: string;
  test_logs: string;
  pr_url: string | null;
  sandbox_driver: string;
  llm_provider: string;
  created_at: string | null;
  updated_at: string | null;
  audit_logs: AuditLogEntry[];
}

export interface DashboardMetrics {
  total_runs: number;
  awaiting_approval: number;
  completed_prs: number;
  pass_rate: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "patchpilot_access_token";

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `API error ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) message = String(data.detail);
    } catch {
      const text = await res.text();
      if (text) message = text;
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const patchPilotApi = {
  auth: {
    requestOtp: (email: string, full_name = "") =>
      request<{
        ok: boolean;
        email: string;
        cooldown_seconds: number;
        email_driver: string;
        demo_otp?: string;
      }>(
        "/api/auth/request-otp",
        {
          method: "POST",
          body: JSON.stringify({ email, full_name }),
        }
      ),
    verifyOtp: async (email: string, otp: string, full_name = "") => {
      const res = await request<{ ok: boolean; access_token: string; user: AuthUser }>(
        "/api/auth/verify-otp",
        {
          method: "POST",
          body: JSON.stringify({ email, otp, full_name }),
        }
      );
      if (res.access_token) setStoredToken(res.access_token);
      return res;
    },
    me: () => request<{ user: AuthUser }>("/api/auth/me"),
    logout: async () => {
      setStoredToken(null);
      return request<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
    },
  },
  listRuns: () => request<PatchRun[]>("/api/runs"),
  getRun: (id: string) => request<PatchRun>(`/api/runs/${id}`),
  getMetrics: () => request<DashboardMetrics>("/api/metrics"),
  triggerRun: (payload: {
    repo: string;
    title: string;
    description?: string;
    file_path?: string;
    code_snippet?: string;
    source?: string;
  }) =>
    request<PatchRun>("/api/runs", {
      method: "POST",
      body: JSON.stringify({ source: "manual", ...payload }),
    }),
  triggerDemo: (scenario = "discount_overflow") =>
    request<PatchRun>(`/api/demo/trigger?scenario=${encodeURIComponent(scenario)}`, {
      method: "POST",
    }),
  approveRun: (id: string, reviewer = "dashboard-engineer", comment = "") =>
    request<PatchRun>(`/api/runs/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ reviewer, comment }),
    }),
  rejectRun: (id: string, reviewer = "dashboard-engineer", comment = "") =>
    request<PatchRun>(`/api/runs/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ reviewer, comment }),
    }),
};
