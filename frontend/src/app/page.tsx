"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Bug, GitPullRequestDraft, Loader2, Play, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/AuthContext";
import { KpiStrip } from "@/components/KpiStrip";
import { Navbar } from "@/components/Navbar";
import { patchPilotApi, type DashboardMetrics, type PatchRun } from "@/lib/api";

const STATUS_BADGE: Record<string, string> = {
  awaiting_approval: "border-amber-200 bg-amber-50 text-amber-700",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  running: "border-indigo-200 bg-indigo-50 text-indigo-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
};

const listVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.04 },
  },
};

const rowVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: "easeOut" } },
};

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [runs, setRuns] = useState<PatchRun[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    total_runs: 0,
    awaiting_approval: 0,
    completed_prs: 0,
    pass_rate: 0,
  });
  const [loading, setLoading] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);

  // Custom Bug Input Form State
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customRepo, setCustomRepo] = useState("acme-corp/billing-service");
  const [customTitle, setCustomTitle] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [customFilePath, setCustomFilePath] = useState("billing/calculator.py");
  const [customCode, setCustomCode] = useState("");
  const [customSubmitting, setCustomSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [runsRes, metricsRes] = await Promise.all([
        patchPilotApi.listRuns(),
        patchPilotApi.getMetrics(),
      ]);
      setRuns(runsRes);
      setMetrics(metricsRes);
    } catch {
      // Backend might not be running during static inspection
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    loadData();
    const timer = setInterval(loadData, 8000);
    return () => clearInterval(timer);
  }, [authLoading, user, loadData]);

  const handleTriggerDemo = async () => {
    setDemoLoading(true);
    try {
      const run = await patchPilotApi.triggerDemo("discount_overflow");
      toast.success(`PatchPilot run ${run.id} paused at HITL gate!`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to trigger demo");
    } finally {
      setDemoLoading(false);
    }
  };

  const handleSubmitCustomBug = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    setCustomSubmitting(true);
    try {
      const run = await patchPilotApi.triggerRun({
        repo: customRepo.trim() || "acme-corp/billing-service",
        title: customTitle.trim(),
        description: customDescription.trim(),
        file_path: customFilePath.trim(),
        code_snippet: customCode,
        source: "manual",
      });
      toast.success(`PatchPilot run ${run.id} ready for HITL review!`);
      setShowCustomForm(false);
      setCustomTitle("");
      setCustomDescription("");
      setCustomCode("");
      await loadData();
      router.push(`/runs/${run.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to run PatchPilot");
    } finally {
      setCustomSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB]">
      <Navbar onTriggerDemo={handleTriggerDemo} demoLoading={demoLoading} />

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          <KpiStrip metrics={metrics} />
        </motion.div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-sm font-semibold text-zinc-950">
              Submit a Bug or Inspect Runs
            </h1>
            <p className="text-xs text-zinc-500">
              Paste your own bug report &amp; code snippet, or trigger a demo simulation.
            </p>
          </div>
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-900 shadow-sm hover:bg-zinc-50 transition-colors"
          >
            {showCustomForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Fix Custom Bug
              </>
            )}
          </motion.button>
        </div>

        <AnimatePresence initial={false}>
          {showCustomForm && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: "easeInOut" }}
              onSubmit={handleSubmitCustomBug}
              className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
            >
              <div className="space-y-4 p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                      Repository (owner/repo)
                    </label>
                    <input
                      type="text"
                      required
                      value={customRepo}
                      onChange={(e) => setCustomRepo(e.target.value)}
                      placeholder="acme-corp/billing-service"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                      Target File Path <span className="text-zinc-400">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={customFilePath}
                      onChange={(e) => setCustomFilePath(e.target.value)}
                      placeholder="billing/calculator.py"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                    Bug Title
                  </label>
                  <input
                    type="text"
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. calculate_total crashes or returns negative amount when discount > 100"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                    Bug Description / Stack Trace
                  </label>
                  <textarea
                    rows={3}
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Describe expected vs actual behavior or paste a stack trace..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-700">
                    Buggy Code Snippet <span className="text-zinc-400">(optional Python source)</span>
                  </label>
                  <textarea
                    rows={5}
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    placeholder={"def calculate_total(price: float, discount_pct: float) -> float:\n    return price * (1 - discount_pct / 100)"}
                    className="w-full rounded-lg border border-zinc-200 bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-zinc-900 placeholder-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(false)}
                    className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={customSubmitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                  >
                    {customSubmitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Running Sandbox &amp; Agent...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Run PatchPilot on Bug
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {!loading && runs.length === 0 ? (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="rounded-xl border border-zinc-200 bg-white p-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
              <GitPullRequestDraft className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-zinc-950">
              Welcome to PatchPilot
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-500">
              Autonomous bug-fixing with human-in-the-loop control. Connect GitHub or Sentry webhooks, or launch a zero-config simulation to watch PatchPilot reproduce a bug, patch it in an isolated sandbox, and pause for your approval.
            </p>
            <div className="mt-6 flex justify-center">
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleTriggerDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-xs font-medium text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 transition-colors"
              >
                <Sparkles className="h-4 w-4" />
                {demoLoading ? "Simulating..." : "Launch Demo Bug Fix"}
              </motion.button>
            </div>
          </motion.section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950">
                  Autonomous Triage & Patch Queue
                </h2>
                <p className="text-xs text-zinc-500">
                  Select a run to inspect the git diff, sandbox logs, and HITL controls.
                </p>
              </div>
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleTriggerDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm hover:bg-zinc-50 disabled:opacity-50 transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                New Demo Run
              </motion.button>
            </div>

            <motion.div
              variants={listVariants}
              initial="hidden"
              animate="visible"
              className="divide-y divide-zinc-100"
            >
              {runs.map((run) => (
                <motion.div key={run.id} variants={rowVariants}>
                  <Link
                    href={`/runs/${run.id}`}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-zinc-50/80 transition-colors group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="mt-0.5 rounded-lg border border-zinc-200 bg-zinc-50 p-2 text-zinc-600 group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                        <Bug className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-zinc-950">
                            {run.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                          <span className="font-mono text-zinc-700">{run.repo}</span>
                          <span>•</span>
                          <span>source: {run.source}</span>
                          <span>•</span>
                          <span>sandbox: {run.sandbox_driver}</span>
                          <span>•</span>
                          <span>
                            iter {run.iteration}/{run.max_iterations}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          STATUS_BADGE[run.status] ||
                          "border-zinc-200 bg-zinc-50 text-zinc-700"
                        }`}
                      >
                        {run.status.replace("_", " ")}
                      </span>
                      <ArrowRight className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-600" />
                    </div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          </section>
        )}
      </main>
    </div>
  );
}
