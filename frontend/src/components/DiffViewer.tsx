"use client";

import { FileDiff } from "lucide-react";

export function DiffViewer({ diff }: { diff: string }) {
  const lines = (diff || "No diff generated yet.").split("\n");

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/60 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
          <FileDiff className="h-4 w-4 text-indigo-600" />
          Proposed Git Diff
        </div>
        <span className="font-mono text-[11px] text-zinc-500">
          {lines.length} lines
        </span>
      </div>
      <pre className="max-h-[28rem] overflow-auto bg-white p-4 font-mono text-xs leading-relaxed">
        {lines.map((line, i) => {
          let cls = "text-zinc-700 block px-2 -mx-2";
          if (line.startsWith("+") && !line.startsWith("+++")) {
            cls = "bg-[#ECFDF5] text-emerald-900 block px-2 -mx-2 border-l-2 border-emerald-500";
          } else if (line.startsWith("-") && !line.startsWith("---")) {
            cls = "bg-[#FFF1F2] text-rose-900 block px-2 -mx-2 border-l-2 border-rose-500";
          } else if (line.startsWith("@@")) {
            cls = "bg-indigo-50/60 text-indigo-700 block px-2 -mx-2 font-medium";
          } else if (line.startsWith("diff --git") || line.startsWith("index ")) {
            cls = "text-zinc-400 block px-2 -mx-2";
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
