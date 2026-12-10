"use client";

import { History } from "lucide-react";
import type { AuditLogEntry } from "@/lib/api";

export function AuditTimeline({ logs }: { logs: AuditLogEntry[] }) {
  return (
    <div className="rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 p-5">
      <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-white">
        <History className="h-4 w-4 text-emerald-400" />
        Audit Trail
      </div>
      {logs.length === 0 ? (
        <p className="text-xs text-zinc-500">No audit events recorded yet.</p>
      ) : (
        <ol className="space-y-4 border-l border-emerald-500/20 pl-4">
          {logs.map((entry) => {
            const isHuman = entry.actor.startsWith("human");
            return (
              <li key={entry.id} className="relative">
                <span
                  className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[#0B1518] ${
                    isHuman ? "bg-emerald-400" : "bg-cyan-400"
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {entry.action}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                      isHuman
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-zinc-700 bg-zinc-800/80 text-zinc-300"
                    }`}
                  >
                    {entry.actor}
                  </span>
                </div>
                {entry.detail && (
                  <p className="mt-1 text-xs text-zinc-400">{entry.detail}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
