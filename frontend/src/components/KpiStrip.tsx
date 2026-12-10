"use client";

import { Activity, CheckCircle2, Clock, GitPullRequest } from "lucide-react";
import type { DashboardMetrics } from "@/lib/api";

export function KpiStrip({ metrics }: { metrics: DashboardMetrics }) {
  const items = [
    {
      label: "Total Agent Runs",
      value: metrics.total_runs,
      icon: Activity,
      tint: "text-cyan-400 bg-cyan-500/10 border-cyan-500/25",
    },
    {
      label: "Awaiting HITL Gate",
      value: metrics.awaiting_approval,
      icon: Clock,
      tint: "text-amber-400 bg-amber-500/10 border-amber-500/25",
    },
    {
      label: "Draft PRs Opened",
      value: metrics.completed_prs,
      icon: GitPullRequest,
      tint: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
    },
    {
      label: "Sandbox Pass Rate",
      value: `${metrics.pass_rate}%`,
      icon: CheckCircle2,
      tint: "text-teal-300 bg-teal-500/10 border-teal-500/25",
    },
  ];

  return (
    <div className="grid grid-cols-1 divide-y divide-emerald-500/15 overflow-hidden rounded-xl border border-emerald-500/20 bg-[#0B1518]/90 backdrop-blur-sm sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="flex items-center justify-between px-5 py-4"
          >
            <div>
              <span className="text-xs font-medium text-zinc-400">
                {item.label}
              </span>
              <div className="mt-1 text-2xl font-semibold tracking-tight text-white">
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
