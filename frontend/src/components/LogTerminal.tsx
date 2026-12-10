"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Terminal } from "lucide-react";

export function LogTerminal({
  logs,
  sandboxDriver,
}: {
  logs: string;
  sandboxDriver: string;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between border-b border-zinc-200 bg-zinc-50/70 px-4 py-3 text-left hover:bg-zinc-100/60 transition-colors"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
          <Terminal className="h-4 w-4 text-zinc-600" />
          Sandbox Test Execution Logs
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-600">
            driver: {sandboxDriver}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-zinc-500 transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <pre className="max-h-[28rem] overflow-auto bg-[#F8FAFC] p-4 font-mono text-xs leading-relaxed text-zinc-800 whitespace-pre-wrap">
              {logs || "No test logs captured."}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
