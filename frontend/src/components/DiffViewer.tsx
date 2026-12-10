"use client";

import { FileDiff } from "lucide-react";

export function DiffViewer({ diff }: { diff: string }) {
  const lines = (diff || "No diff generated yet.").split("\n");

  return (
    <div className="overflow-hidden rounded-xl border border-emerald-500/20 bg-[#071012]">
      <div className="flex items-center justify-between border-b border-emerald-500/15 bg-[#0B1518] px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <FileDiff className="h-4 w-4 text-emerald-400" />
          Proposed Git Diff
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          {lines.length} lines
        </span>
      </div>
      <pre className="max-h-[28rem] overflow-auto p-4 font-mono text-xs leading-relaxed">
        {lines.map((line, i) => {
          let cls = "text-zinc-300 block px-2 -mx-2";
          if (line.startsWith("+") && !line.startsWith("+++")) {
            cls = "bg-emerald-500/15 text-emerald-300 block px-2 -mx-2 border-l-2 border-emerald-400";
          } else if (line.startsWith("-") && !line.startsWith("---")) {
            cls = "bg-rose-500/15 text-rose-300 block px-2 -mx-2 border-l-2 border-rose-400";
          } else if (line.startsWith("@@")) {
            cls = "bg-cyan-500/10 text-cyan-300 block px-2 -mx-2 font-medium";
          } else if (line.startsWith("diff --git") || line.startsWith("index ")) {
            cls = "text-zinc-500 block px-2 -mx-2";
          }
          return (
            <span key={i} className={cls}>
              {line}
            </span>
          );
        })}
      </pre>
    </div>
  );
}
