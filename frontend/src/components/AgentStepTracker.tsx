"use client";

import { motion } from "framer-motion";
import { PauseCircle, XCircle } from "lucide-react";

const STEPS = [
  { key: "context_gatherer", label: "Context Gatherer", desc: "MCP GitHub & Logs" },
  { key: "test_writer", label: "Test Writer", desc: "Reproduce Bug" },
  { key: "patch_generator", label: "Patch Generator", desc: "Cyclic LLM Fix" },
  { key: "test_runner", label: "Sandbox Runner", desc: "E2B / Docker Pytest" },
  { key: "hitl_gate", label: "HITL Gate", desc: "Human Approval" },
  { key: "pr_creator", label: "Draft PR", desc: "GitHub Delivery" },
];

function AnimatedCheckmark() {
  return (
    <svg
      className="h-4 w-4 shrink-0 text-emerald-400"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <motion.path
        d="M20 6L9 17l-5-5"
        pathLength={1}
        strokeDasharray="1"
        initial={{ strokeDashoffset: 1, opacity: 0 }}
        animate={{ strokeDashoffset: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      />
    </svg>
  );
}

export function AgentStepTracker({
  status,
  currentStep,
}: {
  status: string;
  currentStep: string;
}) {
  const activeIdx = STEPS.findIndex((s) => s.key === currentStep);
  const completedCount =
    status === "completed"
      ? STEPS.length
      : activeIdx >= 0
      ? activeIdx
      : 0;
  const progressPct = Math.min(
    100,
    Math.max(8, Math.round((completedCount / (STEPS.length - 1)) * 100))
  );

  return (
    <div className="rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 p-5 backdrop-blur-sm">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">
          LangGraph Execution Pipeline
        </h3>
        <span className="font-mono text-xs font-medium text-emerald-300">
          {status === "completed"
            ? "6 / 6 steps complete"
            : `Step ${Math.max(1, activeIdx + 1)} of ${STEPS.length}`}
        </span>
      </div>

      <div className="relative mb-5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <motion.div
          className={`h-full rounded-full ${
            status === "rejected" || status === "failed"
              ? "bg-rose-500"
              : status === "awaiting_approval"
              ? "bg-amber-400"
              : status === "completed"
              ? "bg-emerald-400"
              : "bg-cyan-400"
          }`}
          initial={{ width: 0 }}
          animate={{ width: `${progressPct}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((step, idx) => {
          const isCompleted =
            status === "completed" || (activeIdx > idx && status !== "failed");
          const isPaused =
            step.key === "hitl_gate" && status === "awaiting_approval";
          const isRejected =
            step.key === "hitl_gate" && status === "rejected";
          const isCurrent =
            (activeIdx === idx && !isCompleted && !isPaused && !isRejected) ||
            (status === "running" && idx === 0 && activeIdx === -1);

          return (
            <div
              key={step.key}
              className={`relative rounded-lg border p-3 transition-colors ${
                isPaused
                  ? "border-amber-400/40 bg-amber-500/10"
                  : isRejected
                  ? "border-rose-400/40 bg-rose-500/10"
                  : isCompleted
                  ? "border-emerald-500/35 bg-emerald-500/10"
                  : isCurrent
                  ? "border-cyan-400/45 bg-cyan-500/10"
                  : "border-zinc-800 bg-[#071012]"
              }`}
            >
              <div className="flex items-center gap-2">
                {isPaused ? (
                  <PauseCircle className="h-4 w-4 shrink-0 text-amber-400" />
                ) : isRejected ? (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                ) : isCompleted ? (
                  <AnimatedCheckmark />
                ) : isCurrent ? (
                  <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                    <motion.span
                      className="absolute h-4 w-4 rounded-full bg-cyan-400"
                      animate={{ scale: [1, 1.7, 1], opacity: [0.5, 0, 0.5] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                    />
                    <span className="relative h-2 w-2 rounded-full bg-cyan-400" />
                  </span>
                ) : (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-zinc-600 bg-zinc-900" />
                )}
                <span className="truncate text-xs font-semibold text-white">
                  {step.label}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">{step.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
