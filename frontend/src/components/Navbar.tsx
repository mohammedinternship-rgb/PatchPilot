"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Database, GitPullRequestDraft, LogOut, Play } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

interface NavbarProps {
  onTriggerDemo?: () => void;
  demoLoading?: boolean;
}

export function Navbar({ onTriggerDemo, demoLoading }: NavbarProps) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const initials = user
    ? (user.full_name || user.email).slice(0, 2).toUpperCase()
    : "PP";

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-950 text-white shadow-sm transition-transform group-hover:scale-[1.03]">
            <GitPullRequestDraft className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-base font-semibold tracking-tight text-zinc-950">
                PatchPilot
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                HITL Live
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              Autonomous bug-fixing with human-in-the-loop control.
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {onTriggerDemo && (
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={onTriggerDemo}
              disabled={demoLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-zinc-800 disabled:opacity-50 transition-colors"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {demoLoading ? "Running Agent..." : "Run Demo Bug"}
            </motion.button>
          )}

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pl-1 pr-2.5 text-xs font-medium text-zinc-700 shadow-sm hover:bg-zinc-50 transition-colors"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 font-mono text-[10px] font-semibold text-indigo-700 border border-indigo-200">
                  {initials}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">
                  {user.email}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-64 origin-top-right rounded-xl border border-zinc-200 bg-white p-2 shadow-lg"
                  >
                    <div className="border-b border-zinc-100 px-2.5 py-2">
                      <p className="truncate text-xs font-semibold text-zinc-950">
                        {user.full_name || "PatchPilot User"}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">{user.email}</p>
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-700">
                        <Database className="h-3 w-3" />
                        DB: {user.tenant_db_key}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
