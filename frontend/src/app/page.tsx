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
  awaiting_approval: "border-amber-400/35 bg-amber-500/10 text-amber-300",
  completed: "border-emerald-400/35 bg-emerald-500/10 text-emerald-300",
  rejected: "border-rose-400/35 bg-rose-500/10 text-rose-300",
  running: "border-cyan-400/35 bg-cyan-500/10 text-cyan-300",
  failed: "border-rose-400/35 bg-rose-500/10 text-rose-300",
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
      // Backend might not be reachable yet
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
    <div className="min-h-screen">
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
            <h1 className="text-sm font-semibold text-white">
              Submit a Bug or Inspect Runs
            </h1>
            <p className="text-xs text-zinc-400">
              Paste your own bug report &amp; code snippet, or trigger a demo simulation.
            </p>
          </div>
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-[#0B1518] px-3.5 py-2 text-xs font-medium text-emerald-300 hover:border-emerald-400/60 hover:bg-emerald-500/10 transition-colors"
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
              className="overflow-hidden rounded-xl border border-emerald-500/25 bg-[#0B1518]/95 backdrop-blur-sm"
            >
              <div className="space-y-4 p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Repository (owner/repo)
                    </label>
                    <input
                      type="text"
                      required
                      value={customRepo}
                      onChange={(e) => setCustomRepo(e.target.value)}
                      placeholder="acme-corp/billing-service"
                      className="w-full rounded-lg border border-zinc-700 bg-[#071012] px-3 py-2 font-mono text-xs text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Target File Path <span className="text-zinc-500">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={customFilePath}
                      onChange={(e) => setCustomFilePath(e.target.value)}
                      placeholder="billing/calculator.py"
                      className="w-full rounded-lg border border-zinc-700 bg-[#071012] px-3 py-2 font-mono text-xs text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Bug Title
                  </label>
                  <input
                    type="text"
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. calculate_total crashes or returns negative amount when discount > 100"
                    className="w-full rounded-lg border border-zinc-700 bg-[#071012] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Bug Description / Stack Trace
                  </label>
                  <textarea
                    rows={3}
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Describe expected vs actual behavior or paste a stack trace..."
                    className="w-full rounded-lg border border-zinc-700 bg-[#071012] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Buggy Code Snippet <span className="text-zinc-500">(optional Python source)</span>
                  </label>
                  <textarea
                    rows={5}
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    placeholder={"def calculate_total(price: float, discount_pct: float) -> float:\n    return price * (1 - discount_pct / 100)"}
                    className="w-full rounded-lg border border-zinc-700 bg-[#060D0E] px-3 py-2 font-mono text-xs text-emerald-200 placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(false)}
                    className="rounded-lg border border-zinc-700 bg-transparent px-3.5 py-2 text-xs font-medium text-zinc-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={customSubmitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 transition-all"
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
            className="rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 p-12 text-center backdrop-blur-sm"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.2)]">
              <GitPullRequestDraft className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-xl font-semibold tracking-tight text-white">
              Welcome to Patch<span className="text-emerald-400">Pilot</span>
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-400">
              Autonomous bug-fixing with human-in-the-loop control. Connect GitHub or Sentry webhooks, or launch a zero-config simulation to watch PatchPilot reproduce a bug, patch it in an isolated sandbox, and pause for your approval.
            </p>
            <div className="mt-6 flex justify-center">
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleTriggerDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2.5 text-xs font-semibold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 transition-all"
              >
                <Sparkles className="h-4 w-4" />
                {demoLoading ? "Simulating..." : "Launch Demo Bug Fix"}
              </motion.button>
            </div>
          </motion.section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 backdrop-blur-sm">
            <div className="flex items-center justify-between border-b border-emerald-500/15 px-6 py-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Autonomous Triage &amp; Patch Queue
                </h2>
                <p className="text-xs text-zinc-400">
                  Select a run to inspect the git diff, sandbox logs, and HITL controls.
                </p>
              </div>
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleTriggerDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-[#071012] px-3 py-1.5 text-xs font-medium text-emerald-300 hover:border-emerald-400/50 disabled:opacity-50 transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                New Demo Run
              </motion.button>
            </div>

            <motion.div
              variants={listVariants}
              initial="hidden"
              animate="visible"
              className="divide-y divide-emerald-500/10"
            >
              {runs.map((run) => (
                <motion.div key={run.id} variants={rowVariants}>
                  <Link
                    href={`/runs/${run.id}`}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-emerald-500/[0.04] transition-colors group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="mt-0.5 rounded-lg border border-zinc-800 bg-[#071012] p-2 text-zinc-400 group-hover:border-emerald-500/35 group-hover:bg-emerald-500/10 group-hover:text-emerald-400 transition-colors">
                        <Bug className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-white">
                            {run.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                          <span className="font-mono text-emerald-300/90">{run.repo}</span>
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
                          "border-zinc-700 bg-zinc-800 text-zinc-300"
                        }`}
                      >
                        {run.status.replace("_", " ")}
                      </span>
                      <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400" />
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
