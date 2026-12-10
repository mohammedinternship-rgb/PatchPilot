"use client";

import { Activity, CheckCircle2, Clock, GitPullRequest } from "lucide-react";
import type { DashboardMetrics } from "@/lib/api";

export function KpiStrip({ metrics }: { metrics: DashboardMetrics }) {
  const items = [
    {
      label: "Total Agent Runs",
      value: metrics.total_runs,
      icon: Activity,
      tint: "text-indigo-600 bg-indigo-50 border-indigo-200",
    },
    {
      label: "Awaiting HITL Gate",
      value: metrics.awaiting_approval,
      icon: Clock,
      tint: "text-amber-600 bg-amber-50 border-amber-200",
    },
    {
      label: "Draft PRs Opened",
      value: metrics.completed_prs,
      icon: GitPullRequest,
      tint: "text-emerald-600 bg-emerald-50 border-emerald-200",
    },
    {
      label: "Sandbox Pass Rate",
      value: `${metrics.pass_rate}%`,
      icon: CheckCircle2,
      tint: "text-zinc-700 bg-zinc-100 border-zinc-200",
    },
  ];

  return (
    <div className="grid grid-cols-1 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="flex items-center justify-between px-5 py-4"
          >
            <div>
              <span className="text-xs font-medium text-zinc-500">
                {item.label}
              </span>
              <div className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">
                {item.value}
              </div>
            </div>
            <span className={`rounded-lg border p-2 ${item.tint}`}>
              <Icon className="h-4 w-4" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
