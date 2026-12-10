"use client";

import { History } from "lucide-react";
import type { AuditLogEntry } from "@/lib/api";

export function AuditTimeline({ logs }: { logs: AuditLogEntry[] }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-zinc-900">
        <History className="h-4 w-4 text-indigo-600" />
        Audit Trail
      </div>
      {logs.length === 0 ? (
        <p className="text-xs text-zinc-500">No audit events recorded yet.</p>
      ) : (
        <ol className="space-y-4 border-l border-zinc-200 pl-4">
          {logs.map((entry) => {
            const isHuman = entry.actor.startsWith("human");
            return (
              <li key={entry.id} className="relative">
                <span
                  className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                    isHuman ? "bg-emerald-500" : "bg-indigo-500"
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-950">
                    {entry.action}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                      isHuman
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600"
                    }`}
                  >
                    {entry.actor}
                  </span>
                </div>
                {entry.detail && (
                  <p className="mt-1 text-xs text-zinc-500">{entry.detail}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
