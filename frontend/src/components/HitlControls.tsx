"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CheckCircle2, ExternalLink, ShieldAlert, X, XCircle } from "lucide-react";

interface HitlControlsProps {
  status: string;
  prUrl: string | null;
  onApprove: (comment: string) => Promise<void>;
  onReject: (comment: string) => Promise<void>;
}

export function HitlControls({
  status,
  prUrl,
  onApprove,
  onReject,
}: HitlControlsProps) {
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleAction = async (fn: (c: string) => Promise<void>) => {
    setSubmitting(true);
    try {
      await fn(comment);
      setComment("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence mode="wait">
      {status === "completed" && prUrl ? (
        <motion.div
          key="hitl-completed"
          initial={{ opacity: 0, y: 6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <h3 className="text-sm font-semibold text-emerald-900">
                  Approved & Draft PR Opened
                </h3>
                <p className="mt-0.5 text-xs text-emerald-700">
                  LangGraph resumed from Postgres checkpoint and created the Draft Pull Request.
                </p>
              </div>
            </div>
            <motion.a
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              href={prUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-700 transition-colors"
            >
              View Draft PR
              <ExternalLink className="h-3.5 w-3.5" />
            </motion.a>
          </div>
        </motion.div>
      ) : status === "rejected" ? (
        <motion.div
          key="hitl-rejected"
          initial={{ opacity: 0, y: 6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <div className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-sm font-semibold text-rose-900">
                Patch Rejected at HITL Gate
              </h3>
              <p className="mt-0.5 text-xs text-rose-700">
                Execution halted. No pull request was opened.
              </p>
            </div>
          </div>
        </motion.div>
      ) : status === "awaiting_approval" ? (
        <motion.div
          key="hitl-awaiting"
          initial={{ opacity: 0, y: 6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-amber-950">
                Human-in-the-Loop Approval Required
              </h3>
              <p className="mt-1 text-xs text-amber-800">
                LangGraph execution is paused before{" "}
                <code className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono text-[11px] text-amber-900">
                  pr_creator
                </code>
                . Review the git diff and sandbox test logs, then approve or reject.
              </p>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Optional review note (e.g. LGTM, ship draft PR)..."
                  className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 placeholder-zinc-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                />
                <div className="flex items-center gap-2">
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleAction(onApprove)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve & Open PR
                  </motion.button>
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleAction(onReject)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 shadow-sm hover:bg-rose-50 disabled:opacity-50 transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </motion.button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
