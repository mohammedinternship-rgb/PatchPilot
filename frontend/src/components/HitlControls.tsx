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
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <h3 className="text-sm font-semibold text-emerald-300">
                  Approved &amp; Draft PR Opened
                </h3>
                <p className="mt-0.5 text-xs text-emerald-200/80">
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
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:from-emerald-400 hover:to-teal-300 transition-all"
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
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-5"
        >
          <div className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h3 className="text-sm font-semibold text-rose-300">
                Patch Rejected at HITL Gate
              </h3>
              <p className="mt-0.5 text-xs text-rose-200/80">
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
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-5"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-amber-200">
                Human-in-the-Loop Approval Required
              </h3>
              <p className="mt-1 text-xs text-amber-100/80">
                LangGraph execution is paused before{" "}
                <code className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] text-amber-200">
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
                  className="flex-1 rounded-lg border border-zinc-700 bg-[#071012] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                />
                <div className="flex items-center gap-2">
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleAction(onApprove)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 transition-all"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve &amp; Open PR
                  </motion.button>
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleAction(onReject)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50 transition-colors"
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
