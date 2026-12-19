import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, SlidersHorizontal, Globe, AlertCircle, Sparkles, ShieldCheck } from "lucide-react";
import type { AdvancedResearchConfig, SavedPost } from "../types";
import { purposeModeFromBalance } from "../types";
import { formatDuration, getHostname } from "../lib/export";

interface OverviewViewProps {
  urlInput: string;
  focusTopic: string;
  purposeBalance: number;
  advancedResearch: AdvancedResearchConfig;
  error: string | null;
  isProcessing: boolean;
  savedPosts: SavedPost[];
  onUrlChange: (val: string) => void;
  onFocusTopicChange: (val: string) => void;
  onPurposeBalanceChange: (val: number) => void;
  onAdvancedResearchChange: (next: AdvancedResearchConfig) => void;
  onSubmit: (url: string, topic?: string) => void;
  onOpenSaved: (post: SavedPost) => void;
  onNavigateLibrary: () => void;
}

const PRESETS = [
  { label: "idk.social", url: "https://idk.social" },
  { label: "techcrunch.com", url: "https://techcrunch.com" },
  { label: "substack.com", url: "https://substack.com" },
];

export function OverviewView({
  urlInput,
  focusTopic,
  purposeBalance,
  advancedResearch,
  error,
  isProcessing,
  savedPosts,
  onUrlChange,
  onFocusTopicChange,
  onPurposeBalanceChange,
  onAdvancedResearchChange,
  onSubmit,
  onOpenSaved,
  onNavigateLibrary,
}: OverviewViewProps) {
  const [showParams, setShowParams] = useState(Boolean(focusTopic || advancedResearch.enabled));
  const recentPosts = savedPosts.slice(0, 5);
  const mode = purposeModeFromBalance(purposeBalance);

  const modeBadgeLabel = advancedResearch.enabled
    ? `Advanced Research (${advancedResearch.depth === "deep" ? "Deep" : "Standard"} · ${advancedResearch.maxSources} sources)`
    : mode === "research"
    ? "Business Research"
    : mode === "balanced"
    ? "Balanced"
    : "Content Creation";

  return (
    <div className="max-w-[880px] mx-auto px-5 md:px-10 py-10 md:py-14">
      {/* Focused editorial ingestion workspace */}
      <div className="space-y-7 pb-12 border-b border-[#E7E9ED]">
        <div className="space-y-3 max-w-[60ch]">
            <h1 className="text-[28px] md:text-[36px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#17191D]">
              {advancedResearch.enabled
                ? "Multi-source research & claim verification engine."
                : mode === "research"
                ? "Turn any website into a structured business brief."
                : mode === "balanced"
                ? "Turn any website into strategy and social copy."
                : "Turn any website into ready-to-edit Instagram copy."}
            </h1>
            <p className="text-[15px] leading-[1.6] text-[#727782]">
              {advancedResearch.enabled
                ? "Wesearch uses the submitted URL as a starting point, discovers independent sources, cross-references claims, and builds a comprehensive verification matrix."
                : mode === "research"
                ? "Wesearch fetches the target URL, scans related pages (about, pricing, product, archives), and builds a grounded business intelligence brief plus social assets."
                : "Paste a webpage or newsletter URL. Wesearch fetches the page text, extracts the core points, and drafts a carousel, caption, Reels script, and strategy summary."}
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit(urlInput, focusTopic);
            }}
            className="space-y-3"
          >
            <div className="bg-[#FFFFFF] border border-[#E7E9ED] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/12 rounded-lg p-1.5 flex flex-col sm:flex-row sm:items-center gap-2 transition-all">
              <div className="flex items-center gap-2.5 px-3 flex-1 min-w-0">
                <Globe className="w-4 h-4 text-[#727782] shrink-0" />
                <label htmlFor="ingest-url-input" className="sr-only">
                  Website or newsletter URL
                </label>
                <input
                  id="ingest-url-input"
                  type="text"
                  inputMode="url"
                  value={urlInput}
                  onChange={(e) => onUrlChange(e.target.value)}
                  placeholder="https://idk.social"
                  className="w-full h-10 bg-transparent text-[14px] font-mono text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none min-w-0"
                />
              </div>
              <button
                type="submit"
                disabled={isProcessing}
                className="h-10 px-5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                <span>{isProcessing ? "Running…" : advancedResearch.enabled ? "Run Advanced Research" : "Analyze URL"}</span>
                {!isProcessing && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>

            {/* Additional parameters toggle (includes Purpose slider + Advanced Mode toggle) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
              <button
                type="button"
                onClick={() => setShowParams((v) => !v)}
                className="text-[13px] text-[#727782] hover:text-[#17191D] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showParams ? "Hide parameters" : "Advanced options & parameters"}</span>
                <span className="font-mono text-[11.5px] text-[#2563EB] tabular-nums ml-1">
                  · {modeBadgeLabel}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                <span className="text-[#8B909B]">Quick input:</span>
                {PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      onUrlChange(preset.url);
                      onSubmit(preset.url, focusTopic);
                    }}
                    className="font-mono text-[12.5px] text-[#17191D] hover:text-[#2563EB] underline underline-offset-4 decoration-[#D6DAE2] hover:decoration-[#2563EB] transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {showParams && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-1 p-4 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] space-y-5">
                    {/* Advanced Research Mode Toggle */}
                    <div className="p-4 rounded-lg bg-[#F8F9FB] border border-[#E7E9ED] space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#2563EB]" />
                            <span className="text-[14px] font-semibold text-[#17191D]">
                              Advanced Multi-Source Research Mode
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[#727782]">
                            Discovers independent sources, cross-references claims, and generates a claim verification matrix.
                          </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={advancedResearch.enabled}
                            onChange={(e) =>
                              onAdvancedResearchChange({
                                ...advancedResearch,
                                enabled: e.target.checked,
                              })
                            }
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-[#E7E9ED] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D6DAE2] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]"></div>
                        </label>
                      </div>

                      {advancedResearch.enabled && (
                        <div className="space-y-4 pt-3 border-t border-[#E7E9ED]">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="block text-[12px] font-medium text-[#454A54]">
                                Research depth
                              </label>
                              <select
                                value={advancedResearch.depth}
                                onChange={(e) =>
                                  onAdvancedResearchChange({
                                    ...advancedResearch,
                                    depth: e.target.value as "standard" | "deep",
                                  })
                                }
                                className="w-full h-9 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] text-[13px] text-[#17191D] focus:outline-none focus:border-[#2563EB]"
                              >
                                <option value="standard">Standard (Fast discovery)</option>
                                <option value="deep">Deep (Thorough cross-referencing)</option>
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="block text-[12px] font-medium text-[#454A54]">
                                Maximum sources
                              </label>
                              <select
                                value={advancedResearch.maxSources}
                                onChange={(e) =>
                                  onAdvancedResearchChange({
                                    ...advancedResearch,
                                    maxSources: Number(e.target.value) as 5 | 10 | 20 | 30,
                                  })
                                }
                                className="w-full h-9 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] text-[13px] text-[#17191D] focus:outline-none focus:border-[#2563EB]"
                              >
                                <option value={5}>5 sources</option>
                                <option value={10}>10 sources</option>
                                <option value={20}>20 sources</option>
                                <option value={30}>30 sources</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                            <label className="inline-flex items-center gap-2 text-[12px] text-[#454A54] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={advancedResearch.includeNews}
                                onChange={(e) =>
                                  onAdvancedResearchChange({
                                    ...advancedResearch,
                                    includeNews: e.target.checked,
                                  })
                                }
                                className="rounded border-[#D6DAE2] accent-[#2563EB]"
                              />
                              <span>Recent news</span>
                            </label>

                            <label className="inline-flex items-center gap-2 text-[12px] text-[#454A54] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={advancedResearch.includeOfficialSources}
                                onChange={(e) =>
                                  onAdvancedResearchChange({
                                    ...advancedResearch,
                                    includeOfficialSources: e.target.checked,
                                  })
                                }
                                className="rounded border-[#D6DAE2] accent-[#2563EB]"
                              />
                              <span>Official docs</span>
                            </label>

                            <label className="inline-flex items-center gap-2 text-[12px] text-[#454A54] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={advancedResearch.includeFinancial}
                                onChange={(e) =>
                                  onAdvancedResearchChange({
                                    ...advancedResearch,
                                    includeFinancial: e.target.checked,
                                  })
                                }
                                className="rounded border-[#D6DAE2] accent-[#2563EB]"
                              />
                              <span>Financial data</span>
                            </label>

                            <label className="inline-flex items-center gap-2 text-[12px] text-[#454A54] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={advancedResearch.includeContradictory}
                                onChange={(e) =>
                                  onAdvancedResearchChange({
                                    ...advancedResearch,
                                    includeContradictory: e.target.checked,
                                  })
                                }
                                className="rounded border-[#D6DAE2] accent-[#2563EB]"
                              />
                              <span>Contradictions</span>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>

                    {!advancedResearch.enabled && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                          <label
                            htmlFor="overview-purpose-slider"
                            className="font-medium text-[#17191D]"
                          >
                            Purpose slider
                          </label>
                          <span className="font-mono text-[12px] text-[#2563EB] tabular-nums">
                            {modeBadgeLabel} · {purposeBalance}/100
                          </span>
                        </div>
                        <input
                          id="overview-purpose-slider"
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={purposeBalance}
                          onChange={(e) => onPurposeBalanceChange(Number(e.target.value))}
                          className="w-full accent-[#2563EB] cursor-pointer"
                        />
                        <div className="flex items-center justify-between text-[11.5px] text-[#727782]">
                          <span>Content Creation</span>
                          <span>Balanced</span>
                          <span>Business Research</span>
                        </div>
                      </div>
                    )}

                    {/* Focus / research angle */}
                    <div className="pt-3 border-t border-[#E7E9ED] space-y-1.5">
                      <label
                        htmlFor="focus-topic-input"
                        className="block text-[12.5px] font-medium text-[#17191D]"
                      >
                        {mode === "research" ? "Research focus angle" : "Editorial focus angle"}
                      </label>
                      <input
                        id="focus-topic-input"
                        type="text"
                        value={focusTopic}
                        onChange={(e) => onFocusTopicChange(e.target.value)}
                        placeholder={
                          advancedResearch.enabled
                            ? "e.g. verify funding claims, founders, product roadmap"
                            : mode === "research"
                            ? "e.g. pricing model, target segment, differentiation vs alternatives"
                            : "e.g. highlight builder workshops, keep tone concise and practical"
                        }
                        className="w-full h-10 px-3.5 rounded-md bg-[#F8F9FB] border border-[#E7E9ED] focus:bg-[#FFFFFF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-md bg-[#FDF2F2] border border-[#F5D0D0] text-[#D34C4C] text-[13px]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </form>
      </div>

      {/* Recent analyses compact table */}
      <section className="pt-8 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[14px] font-semibold text-[#17191D]">
            Saved analyses
          </h2>
          {savedPosts.length > 5 && (
            <button
              type="button"
              onClick={onNavigateLibrary}
              className="text-[13px] text-[#2563EB] hover:text-[#1D4ED8] font-medium cursor-pointer"
            >
              View all ({savedPosts.length})
            </button>
          )}
        </div>

        {recentPosts.length === 0 ? (
          <div className="py-10 px-6 border border-dashed border-[#D6DAE2] rounded-lg bg-[#FFFFFF] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[14px] font-medium text-[#17191D]">
                No saved analyses yet
              </p>
              <p className="text-[13px] text-[#727782]">
                Run an analysis on <span className="font-mono text-[#17191D]">idk.social</span> or any URL, then save the draft to sync it across devices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSubmit("https://idk.social", focusTopic)}
              className="h-9 px-4 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] whitespace-nowrap cursor-pointer transition-colors"
            >
              Run idk.social
            </button>
          </div>
        ) : (
          <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg overflow-hidden">
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E9ED] text-[12px] text-[#727782]">
                    <th className="py-2.5 px-4 font-medium">Source</th>
                    <th className="py-2.5 px-4 font-medium">Title</th>
                    <th className="py-2.5 px-4 font-medium">Mode</th>
                    <th className="py-2.5 px-4 font-medium text-right">Duration</th>
                    <th className="py-2.5 px-4 font-medium text-right">Saved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E9ED] text-[13.5px]">
                  {recentPosts.map((post) => (
                    <tr
                      key={post.id}
                      onClick={() => onOpenSaved(post)}
                      className="hover:bg-[#F8F9FB] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-[12.5px] text-[#727782] whitespace-nowrap">
                        {getHostname(post.url)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#17191D] max-w-[340px] truncate">
                        {post.title}
                      </td>
                      <td className="py-3 px-4 text-[12.5px] text-[#727782] whitespace-nowrap capitalize">
                        {post.data?.purposeMode || "content"}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12.5px] text-[#727782] text-right tabular-nums">
                        {formatDuration(post.durationMs)}
                      </td>
                      <td className="py-3 px-4 text-[12.5px] text-[#727782] text-right tabular-nums whitespace-nowrap">
                        {post.createdAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden divide-y divide-[#E7E9ED]">
              {recentPosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => onOpenSaved(post)}
                  className="w-full text-left p-4 hover:bg-[#F8F9FB] space-y-1 transition-colors"
                >
                  <div className="text-[14px] font-medium text-[#17191D] truncate">
                    {post.title}
                  </div>
                  <div className="flex items-center gap-2 text-[12px] text-[#727782] tabular-nums">
                    <span className="font-mono">{getHostname(post.url)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{post.data?.purposeMode || "content"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.createdAt}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
