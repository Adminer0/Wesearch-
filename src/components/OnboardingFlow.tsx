import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, KeyRound, Loader2, PenLine, Search, ShieldCheck } from "lucide-react";
import type { PrimaryPurpose } from "../types";
import { MountainBackdrop } from "./MountainBackdrop";
import { saveOpenRouterKey } from "../lib/openrouterKey";

interface OnboardingFlowProps {
  initialPurpose: PrimaryPurpose;
  initialBalance: number;
  initialBrandContext: string;
  userName: string;
  onComplete: (prefs: {
    primaryPurpose: PrimaryPurpose;
    purposeBalance: number;
    brandContext: string;
  }) => Promise<void>;
}

export function OnboardingFlow({
  initialPurpose,
  initialBalance,
  initialBrandContext,
  userName,
  onComplete,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [purpose, setPurpose] = useState<PrimaryPurpose>(initialPurpose);
  const [balance, setBalance] = useState<number>(initialBalance);
  const [brandContext, setBrandContext] = useState<string>(initialBrandContext);
  const [onboardingKey, setOnboardingKey] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const selectPurpose = (next: PrimaryPurpose) => {
    setPurpose(next);
    setBalance(next === "research" ? 80 : 20);
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const trimmedKey = onboardingKey.trim();
      if (trimmedKey) {
        // Save strictly to sessionStorage transiently (not local device storage or database)
        saveOpenRouterKey(trimmedKey, false);
      }
      await onComplete({
        primaryPurpose: purpose,
        purposeBalance: balance,
        brandContext: brandContext.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const balanceLabel =
    balance <= 35
      ? "Content-focused"
      : balance >= 65
      ? "Research-focused"
      : "Balanced";

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#17191D] relative flex items-center justify-center p-5 overflow-hidden">
      <MountainBackdrop sidebarCollapsed={false} fullWidth />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[560px] bg-[#FFFFFF] border border-[#E7E9ED] rounded-xl p-6 sm:p-8 shadow-[0_4px_24px_rgba(23,25,29,0.04)]"
      >
        {/* Minimal step progress bar */}
        <div className="flex items-center justify-between gap-4 mb-7">
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-[#17191D]">
            Wesearch AI
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-mono text-[#727782] tabular-nums">
              Step {step + 1} of 3
            </span>
            <div className="flex items-center gap-1">
              <span className="h-1 w-5 rounded-full bg-[#2563EB]" />
              <span
                className={`h-1 w-5 rounded-full transition-colors duration-200 ${
                  step >= 1 ? "bg-[#2563EB]" : "bg-[#E7E9ED]"
                }`}
              />
              <span
                className={`h-1 w-5 rounded-full transition-colors duration-200 ${
                  step === 2 ? "bg-[#2563EB]" : "bg-[#E7E9ED]"
                }`}
              />
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {step === 0 ? (
            <motion.div
              key="step-0"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-tight text-[#17191D]">
                  Welcome, {userName}. What’s your primary goal?
                </h1>
                <p className="text-[14px] leading-relaxed text-[#727782]">
                  We’ll shape every future analysis around this choice. You can fine-tune it on any run using the purpose slider.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => selectPurpose("content")}
                  className={`p-4 rounded-lg border text-left transition-all cursor-pointer space-y-2.5 ${
                    purpose === "content"
                      ? "border-[#2563EB] bg-[#F8FAFF] ring-2 ring-[#2563EB]/12"
                      : "border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <PenLine
                      className={`w-4 h-4 ${
                        purpose === "content" ? "text-[#2563EB]" : "text-[#727782]"
                      }`}
                    />
                    {purpose === "content" && <Check className="w-4 h-4 text-[#2563EB]" />}
                  </div>
                  <div className="space-y-1">
                    <p className="text-[14.5px] font-semibold text-[#17191D]">
                      Content creation
                    </p>
                    <p className="text-[12.5px] leading-relaxed text-[#727782]">
                      Instagram carousels, captions, hashtags, and 30s Reels scripts built from live site updates.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => selectPurpose("research")}
                  className={`p-4 rounded-lg border text-left transition-all cursor-pointer space-y-2.5 ${
                    purpose === "research"
                      ? "border-[#16845B] bg-[#F4FBF7] ring-2 ring-[#16845B]/12"
                      : "border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Search
                      className={`w-4 h-4 ${
                        purpose === "research" ? "text-[#16845B]" : "text-[#727782]"
                      }`}
                    />
                    {purpose === "research" && <Check className="w-4 h-4 text-[#16845B]" />}
                  </div>
                  <div className="space-y-1">
                    <p className="text-[14.5px] font-semibold text-[#17191D]">
                      Business research
                    </p>
                    <p className="text-[12.5px] leading-relaxed text-[#727782]">
                      Deeper multi-page scraping for audience, value proposition, business model signals, and gaps.
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="h-10 px-5 rounded-md bg-[#17191D] hover:bg-[#2A2D34] text-white text-[13.5px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          ) : step === 1 ? (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-tight text-[#17191D]">
                  Tune your default balance
                </h1>
                <p className="text-[14px] leading-relaxed text-[#727782]">
                  Slide between creative social copy and deeper competitive analysis. Add optional context so outputs match your voice or market.
                </p>
              </div>

              {/* Tactile purpose balance slider */}
              <div className="space-y-3 p-4 rounded-lg bg-[#F8F9FB] border border-[#E7E9ED]">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#17191D]">Purpose slider</span>
                  <span className="font-mono text-[12px] text-[#2563EB] tabular-nums">
                    {balanceLabel} · {balance}/100
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={balance}
                  onChange={(e) => setBalance(Number(e.target.value))}
                  aria-label="Default purpose balance"
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11.5px] text-[#727782]">
                  <span>Content Creation</span>
                  <span>Balanced</span>
                  <span>Business Research</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-brand-context"
                  className="block text-[13px] font-medium text-[#17191D]"
                >
                  Brand, niche, or research focus{" "}
                  <span className="font-normal text-[#8B909B]">(optional)</span>
                </label>
                <textarea
                  id="onboarding-brand-context"
                  rows={2}
                  maxLength={500}
                  value={brandContext}
                  onChange={(e) => setBrandContext(e.target.value)}
                  placeholder={
                    purpose === "research"
                      ? "e.g. Evaluating B2B creator tools for pricing, moat, and positioning"
                      : "e.g. Daily Instagram digests for founders following idk.social, concise tone"
                  }
                  className="w-full p-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="h-10 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#454A54] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="h-10 px-5 rounded-md bg-[#17191D] hover:bg-[#2A2D34] text-white text-[13.5px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="step-2"
              onSubmit={handleFinish}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[#2563EB]">
                  <KeyRound className="w-5 h-5" />
                  <span className="text-[12px] font-mono uppercase tracking-wider">BYOK Option</span>
                </div>
                <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-tight text-[#17191D]">
                  Connect OpenRouter API key <span className="text-[#8B909B] font-normal">(skippable)</span>
                </h1>
                <p className="text-[14px] leading-relaxed text-[#727782]">
                  If you prefer using OpenRouter models or don't have free Gemini access, you can enter your OpenRouter key here.
                </p>
              </div>

              <div className="space-y-3">
                <label htmlFor="onboarding-openrouter-key" className="block text-[13px] font-medium text-[#17191D]">
                  OpenRouter API Key <span className="text-[#8B909B] font-normal">(Optional)</span>
                </label>
                <input
                  id="onboarding-openrouter-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={onboardingKey}
                  onChange={(e) => setOnboardingKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="w-full h-11 px-3.5 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] font-mono text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none"
                />

                <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-[#F4FBF7] border border-[#16845B]/20 text-[12.5px] text-[#136343]">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Secure & Transient:</strong> Your key is kept strictly in this browser session memory only. It is <strong>never saved</strong> to local device storage or the site’s database.
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep(1)}
                  className="h-10 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#454A54] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 px-4 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#727782] cursor-pointer"
                  >
                    Skip
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 px-5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13.5px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Enter workspace</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
