"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ChevronDown, FileCode2, FileDiff, History, Terminal } from "lucide-react";
import { toast } from "sonner";

import { AgentStepTracker } from "@/components/AgentStepTracker";
import { useAuth } from "@/components/AuthContext";
import { AuditTimeline } from "@/components/AuditTimeline";
import { DiffViewer } from "@/components/DiffViewer";
import { HitlControls } from "@/components/HitlControls";
import { LogTerminal } from "@/components/LogTerminal";
import { Navbar } from "@/components/Navbar";
import { patchPilotApi, type PatchRun } from "@/lib/api";

type WorkspaceTab = "diff" | "logs" | "audit";

const WORKSPACE_TABS: { id: WorkspaceTab; label: string; icon: typeof FileDiff }[] = [
  { id: "diff", label: "Diff View", icon: FileDiff },
  { id: "logs", label: "Sandbox Logs", icon: Terminal },
  { id: "audit", label: "Audit Trail", icon: History },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.04 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: "easeOut" } },
};

export default function RunDetailPage() {
  const { user, loading: authLoading } = useAuth();
  const params = useParams<{ id: string }>();
  const runId = params.id;
  const [run, setRun] = useState<PatchRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("diff");
  const [showReproTest, setShowReproTest] = useState(false);

  const loadRun = useCallback(async () => {
    try {
      const data = await patchPilotApi.getRun(runId);
      setRun(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load run");
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    if (authLoading || !user) return;
    loadRun();
  }, [authLoading, user, loadRun]);

  const handleApprove = async (comment: string) => {
    try {
      const updated = await patchPilotApi.approveRun(runId, "dashboard-engineer", comment);
      setRun(updated);
      toast.success("Approved! Draft PR created.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Approval failed");
    }
  };

  const handleReject = async (comment: string) => {
    try {
      const updated = await patchPilotApi.rejectRun(runId, "dashboard-engineer", comment);
      setRun(updated);
      toast.info("Patch rejected at HITL gate.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rejection failed");
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-emerald-300 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to PatchPilot Dashboard
          </Link>
        </div>

        {loading || !run ? (
          <div className="rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 p-10 text-center text-sm text-zinc-400">
            {loading ? "Loading run details..." : "Run not found."}
          </div>
        ) : (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-5"
          >
            <motion.div
              variants={cardVariants}
              className="rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 p-6 backdrop-blur-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-xs font-medium text-emerald-400">
                    RUN #{run.id} • {run.repo}
                  </span>
                  <h1 className="mt-1 text-lg font-semibold tracking-tight text-white">
                    {run.title}
                  </h1>
                  {run.description && (
                    <p className="mt-1.5 text-sm text-zinc-400">{run.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-md border border-emerald-500/25 bg-[#071012] px-2.5 py-1 font-mono text-zinc-200">
                    LLM: {run.llm_provider}
                  </span>
                  <span className="rounded-md border border-emerald-500/25 bg-[#071012] px-2.5 py-1 font-mono text-zinc-200">
                    Iter: {run.iteration}/{run.max_iterations}
                  </span>
                </div>
              </div>
            </motion.div>

            <motion.div variants={cardVariants}>
              <HitlControls
                status={run.status}
                prUrl={run.pr_url}
                onApprove={handleApprove}
                onReject={handleReject}
              />
            </motion.div>

            <motion.div variants={cardVariants}>
              <AgentStepTracker status={run.status} currentStep={run.current_step} />
            </motion.div>

            {run.repro_test_code && (
              <motion.div
                variants={cardVariants}
                className="overflow-hidden rounded-xl border border-emerald-500/20 bg-[#0B1518]/90"
              >
                <button
                  type="button"
                  onClick={() => setShowReproTest((prev) => !prev)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-emerald-500/[0.04] transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <FileCode2 className="h-4 w-4 text-emerald-400" />
                    Generated Reproduction Test
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-zinc-400 transition-transform duration-200 ${
                      showReproTest ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {showReproTest && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: "easeInOut" }}
                      className="overflow-hidden border-t border-emerald-500/15"
                    >
                      <pre className="overflow-auto bg-[#071012] p-4 font-mono text-xs leading-relaxed text-emerald-200">
                        {run.repro_test_code}
                      </pre>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            <motion.div variants={cardVariants} className="space-y-4">
              <div className="inline-flex rounded-xl border border-emerald-500/20 bg-[#071012] p-1">
                {WORKSPACE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? "text-emerald-300"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="workspace-tab-pill"
                          transition={{ type: "spring", stiffness: 380, damping: 30 }}
                          className="absolute inset-0 rounded-lg border border-emerald-500/35 bg-emerald-500/15"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {activeTab === "diff" && (
                  <motion.div
                    key="tab-diff"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    <DiffViewer diff={run.git_diff} />
                  </motion.div>
                )}
                {activeTab === "logs" && (
                  <motion.div
                    key="tab-logs"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    <LogTerminal logs={run.test_logs} sandboxDriver={run.sandbox_driver} />
                  </motion.div>
                )}
                {activeTab === "audit" && (
                  <motion.div
                    key="tab-audit"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                  >
                    <AuditTimeline logs={run.audit_logs} />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
