"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Cpu,
  Database,
  GitBranch,
  GitPullRequestDraft,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Terminal,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/AuthContext";
import { patchPilotApi } from "@/lib/api";

type Step = "email" | "otp" | "success";

const HERO_PILLS = [
  { icon: GitBranch, label: "GitHub, Sentry & n8n Triggers" },
  { icon: Terminal, label: "MCP Context & Sandbox Repro" },
  { icon: RefreshCw, label: "Cyclic LangGraph AI Patching" },
  { icon: UserCheck, label: "Human-in-the-Loop PR Gate" },
];

const FEATURE_CARDS = [
  {
    icon: Terminal,
    title: "Sandbox Bug Repro",
    desc: "Failing pytest in E2B & Docker",
  },
  {
    icon: Cpu,
    title: "Cyclic AI Patching",
    desc: "LangGraph + Gemini & Groq",
  },
  {
    icon: ShieldCheck,
    title: "HITL Approval Gate",
    desc: "Slack & UI Diff Review",
  },
  {
    icon: Database,
    title: "Multi-User Isolation",
    desc: "Email OTP + Per-User DB",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [inAppOtp, setInAppOtp] = useState<string | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    fetch(`${apiBase}/health`, { mode: "cors" }).catch(() => {});
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!email.trim()) return;
    setErrorMsg("");
    setInAppOtp(null);
    setSubmitting(true);
    try {
      const res = await patchPilotApi.auth.requestOtp(email.trim(), fullName.trim());
      setCooldown(res.cooldown_seconds || 60);
      setStep("otp");
      if (res.demo_otp) {
        setInAppOtp(res.demo_otp);
        toast.success(`Verification code ready: ${res.demo_otp}`);
      } else {
        toast.success(
          res.email_driver === "console"
            ? "6-digit code logged to backend console (dev mode)."
            : `Verification code sent to ${res.email}`
        );
      }
      setTimeout(() => inputRefs.current[0]?.focus(), 120);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send code";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const submitOtp = async (code: string) => {
    if (code.length !== 6 || submitting) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      await patchPilotApi.auth.verifyOtp(email.trim(), code, fullName.trim());
      await refreshUser();
      setStep("success");
      toast.success("Signed in • Isolated workspace ready");
      setTimeout(() => router.replace("/"), 900);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid verification code";
      setErrorMsg(msg);
      setShakeKey((k) => k + 1);
      setDigits(["", "", "", "", "", ""]);
      setTimeout(() => inputRefs.current[0]?.focus(), 80);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      pasted.forEach((ch, i) => {
        next[i] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(5, pasted.length - 1);
      inputRefs.current[focusIdx]?.focus();
      if (pasted.length === 6) submitOtp(next.join(""));
      return;
    }

    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
    const joined = next.join("");
    if (joined.length === 6) {
      submitOtp(joined);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    pasted.split("").forEach((ch, i) => {
      next[i] = ch;
    });
    setDigits(next);
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
    if (pasted.length === 6) submitOtp(next.join(""));
  };

  return (
    <div className="min-h-screen px-6 py-10 lg:py-14">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Left Hero & Key Features */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="space-y-8 lg:col-span-7"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.28)]">
              <GitPullRequestDraft className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Patch<span className="text-emerald-400">Pilot</span>
              </h1>
              <p className="text-sm font-medium text-zinc-400">
                Autonomous Bug-Fixing &amp; PR Agent
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xl font-semibold leading-snug text-zinc-100 sm:text-2xl">
              Turn bug reports into verified Draft PRs,{" "}
              <span className="text-emerald-400">with human control.</span>
            </h2>
            <p className="max-w-xl text-sm text-zinc-400">
              Reproduce, patch, and verify issues safely in isolated sandboxes before opening a Pull Request.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {HERO_PILLS.map((pill) => {
              const Icon = pill.icon;
              return (
                <div
                  key={pill.label}
                  className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-[#0B1619]/80 px-4 py-3 text-xs font-medium text-zinc-200 backdrop-blur-sm"
                >
                  <Icon className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{pill.label}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-3 pt-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400/90">
              Key Features
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {FEATURE_CARDS.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="flex items-start gap-3 rounded-xl border border-zinc-800/90 bg-[#0A1315]/90 p-3.5"
                  >
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2 text-emerald-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {feat.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        {feat.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-400">
            <span className="font-semibold text-zinc-300">Tech Stack:</span>
            {["LangGraph", "MCP", "FastAPI", "Gemini & Groq", "Neon Postgres"].map(
              (item) => (
                <span
                  key={item}
                  className="rounded-full border border-emerald-500/20 bg-[#0B1619] px-2.5 py-0.5 font-mono text-[10px] text-emerald-300"
                >
                  {item}
                </span>
              )
            )}
          </div>
        </motion.div>

        {/* Right Auth & OTP Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: "easeOut" }}
          className="lg:col-span-5"
        >
          <div className="overflow-hidden rounded-2xl border border-emerald-500/25 bg-[#0B1518]/95 shadow-[0_0_60px_-15px_rgba(16,185,129,0.28)] backdrop-blur-md">
            {/* Subtle macOS-style window bar */}
            <div className="flex items-center justify-between border-b border-emerald-500/15 bg-[#081012] px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <span className="font-mono text-[10px] text-zinc-400">
                patchpilot • isolated-auth
              </span>
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>

            <div className="p-7">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-400">
                  <GitPullRequestDraft className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-white">
                    PatchPilot
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Autonomous bug-fixing with human-in-the-loop control.
                  </p>
                </div>
              </div>

              <div className="my-5 border-t border-zinc-800/90" />

              <AnimatePresence mode="wait">
                {step === "email" && (
                  <motion.form
                    key="step-email"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                    onSubmit={handleRequestOtp}
                    className="space-y-4"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-white">
                        Sign in to your isolated workspace
                      </h4>
                      <p className="mt-1 text-xs text-zinc-400">
                        Each account gets a dedicated database &amp; LangGraph checkpoint namespace.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                          Work or Personal Email
                        </label>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                          <input
                            ref={emailInputRef}
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="w-full rounded-lg border border-zinc-700/80 bg-[#071012] py-2 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                          Name{" "}
                          <span className="text-zinc-500">
                            (optional for first-time sign-in)
                          </span>
                        </label>
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full rounded-lg border border-zinc-700/80 bg-[#071012] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                        />
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="text-xs font-medium text-rose-400">{errorMsg}</p>
                    )}

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2.5 text-xs font-semibold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 transition-all"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Sending Verification Code...
                        </>
                      ) : (
                        <>
                          Send Verification Code
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </motion.button>
                  </motion.form>
                )}

                {step === "otp" && (
                  <motion.div
                    key="step-otp"
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                    className="space-y-5"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-white">
                        Enter 6-digit verification code
                      </h4>
                      <p className="mt-1 text-xs text-zinc-400">
                        Sent to <span className="font-medium text-emerald-300">{email}</span>
                      </p>
                      {inAppOtp && (
                        <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                          <span className="text-emerald-200">Instant OTP:</span>
                          <span className="font-mono text-sm font-bold tracking-widest text-emerald-300">
                            {inAppOtp}
                          </span>
                        </div>
                      )}
                    </div>

                    <motion.div
                      key={shakeKey}
                      animate={shakeKey > 0 ? { x: [0, -8, 8, -6, 6, 0] } : {}}
                      transition={{ duration: 0.35 }}
                      className="flex items-center justify-between gap-2"
                    >
                      {digits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            inputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(idx, e)}
                          onPaste={handlePaste}
                          className="h-12 w-11 rounded-xl border border-zinc-700 bg-[#071012] text-center font-mono text-lg font-semibold text-emerald-300 shadow-sm focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/25 sm:w-12"
                        />
                      ))}
                    </motion.div>

                    {errorMsg && (
                      <p className="text-xs font-medium text-rose-400">{errorMsg}</p>
                    )}

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      disabled={submitting || digits.join("").length !== 6}
                      onClick={() => submitOtp(digits.join(""))}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2.5 text-xs font-semibold text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 transition-all"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verifying &amp; Provisioning DB...
                        </>
                      ) : (
                        "Verify & Enter Workspace"
                      )}
                    </motion.button>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStep("email");
                          setErrorMsg("");
                          setDigits(["", "", "", "", "", ""]);
                        }}
                        className="font-medium text-zinc-400 hover:text-white transition-colors"
                      >
                        Change email
                      </button>
                      <button
                        type="button"
                        disabled={cooldown > 0 || submitting}
                        onClick={() => handleRequestOtp()}
                        className="font-medium text-emerald-400 hover:text-emerald-300 disabled:text-zinc-600 transition-colors"
                      >
                        {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === "success" && (
                  <motion.div
                    key="step-success"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="py-6 text-center"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/15">
                      <svg
                        className="h-6 w-6 text-emerald-400"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <motion.path
                          d="M20 6L9 17l-5-5"
                          pathLength={1}
                          strokeDasharray="1"
                          initial={{ strokeDashoffset: 1, opacity: 0 }}
                          animate={{ strokeDashoffset: 0, opacity: 1 }}
                          transition={{ duration: 0.45, ease: "easeOut" }}
                        />
                      </svg>
                    </div>
                    <h4 className="mt-4 text-sm font-semibold text-white">
                      Verified • Isolated Workspace Ready
                    </h4>
                    <p className="mt-1 text-xs text-zinc-400">
                      Redirecting to your PatchPilot dashboard...
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Passwordless Email OTP • Per-User Database Isolation
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
