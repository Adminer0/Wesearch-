import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Globe, Loader2, PenLine, Search } from "lucide-react";
import { MountainBackdrop } from "./MountainBackdrop";

interface LandingPageProps {
  authBusy: boolean;
  onSignIn: (queuedUrl?: string) => void;
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function LandingPage({ authBusy, onSignIn }: LandingPageProps) {
  const [urlDraft, setUrlDraft] = useState("https://idk.social");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSignIn(urlDraft.trim());
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#17191D] relative overflow-x-hidden flex flex-col">
      {/* Crisp minimal header */}
      <header className="relative z-20 h-16 border-b border-[#E7E9ED]/90 bg-[#FFFFFF]/85 backdrop-blur-xs">
        <div className="max-w-[1160px] mx-auto h-full px-5 md:px-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <span className="text-[16px] font-semibold tracking-[-0.025em] text-[#17191D]">
              Wesearch
            </span>
            <nav className="hidden sm:flex items-center gap-5 text-[13.5px] text-[#727782]">
              <a href="#modes" className="hover:text-[#17191D] transition-colors">
                Modes
              </a>
              <a href="#workflow" className="hover:text-[#17191D] transition-colors">
                Workflow
              </a>
            </nav>
          </div>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => onSignIn()}
            className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#727782]" /> : <GoogleMark />}
            <span>Sign in</span>
          </button>
        </div>
      </header>

      {/* Main editorial hero */}
      <main className="relative z-10 flex-1">
        <section className="relative overflow-hidden">
          <MountainBackdrop sidebarCollapsed={false} fullWidth positioning="absolute" />
          <div className="relative z-10 max-w-[800px] mx-auto px-5 md:px-10 pt-16 md:pt-24 pb-40 md:pb-56">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-7"
            >
              <h1 className="text-[36px] sm:text-[46px] md:text-[54px] font-semibold tracking-[-0.035em] leading-[1.06] text-[#17191D] max-w-[16ch]">
                Turn any website into content or research.
              </h1>

              <p className="text-[16px] md:text-[17px] leading-[1.65] text-[#5B606B] max-w-[54ch]">
                Paste a webpage or newsletter URL. Wesearch extracts the live text, scans related pages for deeper context, and produces either ready-to-edit Instagram copy or a structured business research brief.
              </p>

              {/* Interactive URL entry that gates behind Google Sign-In */}
              <form onSubmit={handleSubmit} className="space-y-3 max-w-[600px]">
                <div className="bg-[#FFFFFF] border border-[#DCE0E6] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/12 rounded-lg p-1.5 flex flex-col sm:flex-row sm:items-center gap-2 transition-all shadow-[0_1px_2px_rgba(23,25,29,0.03)]">
                  <div className="flex items-center gap-2.5 px-3 flex-1 min-w-0">
                    <Globe className="w-4 h-4 text-[#727782] shrink-0" />
                    <label htmlFor="hero-url-input" className="sr-only">
                      Website URL
                    </label>
                    <input
                      id="hero-url-input"
                      type="text"
                      inputMode="url"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      placeholder="https://idk.social"
                      className="w-full h-10 bg-transparent text-[14px] font-mono text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none min-w-0"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="h-10 px-5 rounded-md bg-[#17191D] hover:bg-[#2A2D34] disabled:opacity-60 text-white text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {authBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Continue with Google</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[12.5px] text-[#727782]">
                  Sign in with Google to analyze sites, customize your workspace purpose, and keep briefs synced across devices.
                </p>
              </form>
            </motion.div>
          </div>
        </section>

        {/* Two modes split section (hairline editorial layout, zero card clutter) */}
        <section
          id="modes"
          className="relative z-10 border-t border-[#E7E9ED] bg-[#FFFFFF]"
        >
          <div className="max-w-[1160px] mx-auto px-5 md:px-10 py-14 md:py-18 grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-14">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#2563EB]">
                <PenLine className="w-3.5 h-3.5" />
                <span>Content Creation</span>
              </div>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#17191D]">
                Editorial drafts built for Instagram.
              </h2>
              <p className="text-[14.5px] leading-[1.65] text-[#5B606B] max-w-[46ch]">
                Turns daily articles, newsletters, and product updates into a 5–7 slide carousel preview, caption with hashtags, and a 30-second Reels script ready to refine and publish.
              </p>
            </div>

            <div className="space-y-3 md:border-l md:border-[#E7E9ED] md:pl-14">
              <div className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#16845B]">
                <Search className="w-3.5 h-3.5" />
                <span>Business Research</span>
              </div>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#17191D]">
                Multi-page competitive and market briefs.
              </h2>
              <p className="text-[14.5px] leading-[1.65] text-[#5B606B] max-w-[46ch]">
                Automatically follows high-signal pages like pricing, about, product, and archives on the target domain to surface audience focus, value proposition, opportunities, and gaps.
              </p>
            </div>
          </div>
        </section>

        {/* Minimal 3-step horizontal workflow */}
        <section id="workflow" className="border-t border-[#E7E9ED]">
          <div className="max-w-[1160px] mx-auto px-5 md:px-10 py-14 md:py-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
              <div className="space-y-2">
                <span className="font-mono text-[12px] text-[#727782]">01</span>
                <h3 className="text-[15px] font-semibold text-[#17191D]">Set your primary goal</h3>
                <p className="text-[13.5px] leading-relaxed text-[#5B606B]">
                  Choose Content Creation or Business Research during onboarding, and adjust the balance slider on any run.
                </p>
              </div>
              <div className="space-y-2">
                <span className="font-mono text-[12px] text-[#727782]">02</span>
                <h3 className="text-[15px] font-semibold text-[#17191D]">Live page extraction</h3>
                <p className="text-[13.5px] leading-relaxed text-[#5B606B]">
                  Watch real server stages stream in as Wesearch fetches the page, scans related links, and drafts your brief.
                </p>
              </div>
              <div className="space-y-2">
                <span className="font-mono text-[12px] text-[#727782]">03</span>
                <h3 className="text-[15px] font-semibold text-[#17191D]">Edit, sync, and email</h3>
                <p className="text-[13.5px] leading-relaxed text-[#5B606B]">
                  Keep your library synced across devices, export files in multiple formats, or send formatted summaries via email.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
