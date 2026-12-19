import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Bookmark,
  ChevronDown,
  Mail,
  Loader2,
  X,
} from "lucide-react";
import type { AnalysisData, ExtractionMeta, StudioTab } from "../types";
import {
  buildMarkdownBrief,
  countWords,
  downloadMarkdownFile,
  downloadTextFile,
  downloadWordDocument,
  downloadJsonFile,
  printBrandedPdf,
  formatDuration,
  formatFullCaption,
  getHostname,
} from "../lib/export";

interface StudioViewProps {
  url: string;
  data: AnalysisData;
  extractionMeta: ExtractionMeta | null;
  durationMs: number | null;
  isSaved: boolean;
  onSave: () => void;
  onRerun: () => void;
  onUpdateData: (next: AnalysisData) => void;
  onCopyError: (msg: string) => void;
  userEmail?: string | null;
  onSendEmail?: (recipient: string) => Promise<{ ok: boolean; error?: string }>;
  onRequestSignIn?: () => void;
}

const BASE_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: "overview", label: "Summary & Source" },
  { id: "research", label: "Research Brief" },
  { id: "carousel", label: "Carousel" },
  { id: "caption", label: "Caption & Hashtags" },
  { id: "reels", label: "Reels Script" },
];

export function StudioView({
  url,
  data,
  extractionMeta,
  durationMs,
  isSaved,
  onSave,
  onRerun,
  onUpdateData,
  onCopyError,
  userEmail,
  onSendEmail,
  onRequestSignIn,
}: StudioViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>(
    data.purposeMode === "research" && data.researchBrief ? "research" : "overview"
  );
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sourceExpanded, setSourceExpanded] = useState(true);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [recipientDraft, setRecipientDraft] = useState(userEmail || "");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [hashtagDraft, setHashtagDraft] = useState(
    (data.hashtags || []).join(" ")
  );
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const handleSaveAs = (format: "pdf" | "md" | "txt" | "doc" | "json") => {
    setExportMenuOpen(false);
    const slug = getHostname(url).replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "wesearch-brief";
    const mdContent = buildMarkdownBrief(url, data, extractionMeta);
    if (format === "pdf") {
      printBrandedPdf(url, data);
    } else if (format === "md") {
      downloadMarkdownFile(`${slug}.md`, mdContent);
    } else if (format === "txt") {
      downloadTextFile(`${slug}.txt`, mdContent);
    } else if (format === "doc") {
      downloadWordDocument(`${slug}.doc`, mdContent);
    } else if (format === "json") {
      downloadJsonFile(`${slug}.json`, { url, data, extractionMeta });
    }
  };

  // Keep hashtag input and default tab synced when a different post opens
  const [lastTitleRef, setLastTitleRef] = useState(`${url}::${data.siteTitle}`);
  if (`${url}::${data.siteTitle}` !== lastTitleRef) {
    setLastTitleRef(`${url}::${data.siteTitle}`);
    setHashtagDraft((data.hashtags || []).join(" "));
    setActiveSlideIndex(0);
    setActiveTab(data.purposeMode === "research" && data.researchBrief ? "research" : "overview");
  }

  const visibleTabs = data.researchBrief
    ? BASE_TABS
    : BASE_TABS.filter((t) => t.id !== "research");
  const relatedPages = extractionMeta?.relatedPages || [];

  const slides = Array.isArray(data.instagramCarousel) ? data.instagramCarousel : [];
  const takeaways = Array.isArray(data.keyTakeaways) ? data.keyTakeaways : [];
  const hashtags = Array.isArray(data.hashtags) ? data.hashtags : [];
  const safeSlideIndex = Math.min(activeSlideIndex, Math.max(slides.length - 1, 0));
  const activeSlide = slides[safeSlideIndex] || null;
  const fullCaption = formatFullCaption(data);
  const voiceoverWords = countWords(data.reelsScript?.script || "");
  const estSeconds = voiceoverWords > 0 ? Math.round((voiceoverWords / 2.5)) : 0;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onCopyError("Could not copy to clipboard. Please select and copy the text manually.");
    }
  };

  const handleExport = () => {
    const md = buildMarkdownBrief(url, data, extractionMeta);
    const slug = getHostname(url).replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    downloadMarkdownFile(`socialpulse-${slug}.md`, md);
  };

  const openEmailModal = () => {
    if (!userEmail) {
      onRequestSignIn?.();
      return;
    }
    setRecipientDraft(userEmail);
    setEmailStatus(null);
    setEmailModalOpen(true);
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendEmail) return;
    const target = recipientDraft.trim();
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setEmailStatus({ kind: "error", text: "Enter a valid recipient email address." });
      return;
    }
    setSendingEmail(true);
    setEmailStatus(null);
    const res = await onSendEmail(target);
    setSendingEmail(false);
    if (res.ok) {
      setEmailStatus({ kind: "success", text: `Brief sent to ${target}.` });
      setTimeout(() => {
        setEmailModalOpen(false);
        setEmailStatus(null);
      }, 900);
    } else {
      setEmailStatus({ kind: "error", text: res.error || "Unable to send email." });
    }
  };

  const updateSlide = (idx: number, field: "title" | "content", value: string) => {
    const updated = slides.map((s, i) => (i === idx ? { ...s, [field]: value } : s));
    onUpdateData({ ...data, instagramCarousel: updated });
  };

  const handleHashtagBlur = () => {
    const parsed = hashtagDraft
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));
    onUpdateData({ ...data, hashtags: parsed });
    setHashtagDraft(parsed.join(" "));
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Crisp workspace header & tab bar */}
      <div className="bg-[#FFFFFF] border-b border-[#E7E9ED] px-5 md:px-10 pt-6">
        <div className="max-w-[1160px] mx-auto space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#727782]">
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[#17191D] hover:text-[#2563EB] inline-flex items-center gap-1 transition-colors"
                >
                  <span>{getHostname(url)}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {extractionMeta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {extractionMeta.method === "direct"
                        ? "Direct HTML extraction"
                        : "URL context reader"}
                    </span>
                    {extractionMeta.contentLength > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {extractionMeta.contentLength.toLocaleString()} chars
                        </span>
                      </>
                    )}
                  </>
                )}
                {durationMs !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(durationMs)}</span>
                  </>
                )}
                {data.purposeMode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">
                      {data.purposeMode === "research"
                        ? "Business Research"
                        : data.purposeMode === "balanced"
                        ? "Balanced"
                        : "Content Creation"}
                    </span>
                  </>
                )}
                {relatedPages.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#16845B] tabular-nums">
                      {relatedPages.length} related pages
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-[22px] md:text-[26px] font-semibold tracking-[-0.025em] text-[#17191D] leading-tight">
                {data.siteTitle}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onSave}
                className={`h-9 px-3.5 rounded-md border text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isSaved
                    ? "border-[#CBE5DA] bg-[#F2FAF6] text-[#16845B]"
                    : "border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[#17191D]"
                }`}
              >
                {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                <span>{isSaved ? "Saved" : "Save"}</span>
              </button>

              <button
                type="button"
                onClick={openEmailModal}
                className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email brief</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save as</span>
                  <ChevronDown className="w-3 h-3 text-[#727782]" />
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg shadow-lg py-1 z-50">
                    <button
                      type="button"
                      onClick={() => handleSaveAs("pdf")}
                      className="w-full text-left px-4 py-2 text-[13px] text-[#17191D] hover:bg-[#F8F9FB] font-medium flex items-center justify-between cursor-pointer"
                    >
                      <span>Branded PDF</span>
                      <span className="font-mono text-[11px] text-[#2563EB]">PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveAs("md")}
                      className="w-full text-left px-4 py-2 text-[13px] text-[#17191D] hover:bg-[#F8F9FB] flex items-center justify-between cursor-pointer"
                    >
                      <span>Markdown</span>
                      <span className="font-mono text-[11px] text-[#727782]">.md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveAs("txt")}
                      className="w-full text-left px-4 py-2 text-[13px] text-[#17191D] hover:bg-[#F8F9FB] flex items-center justify-between cursor-pointer"
                    >
                      <span>Plain text</span>
                      <span className="font-mono text-[11px] text-[#727782]">.txt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveAs("doc")}
                      className="w-full text-left px-4 py-2 text-[13px] text-[#17191D] hover:bg-[#F8F9FB] flex items-center justify-between cursor-pointer"
                    >
                      <span>Word document</span>
                      <span className="font-mono text-[11px] text-[#727782]">.doc</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveAs("json")}
                      className="w-full text-left px-4 py-2 text-[13px] text-[#17191D] hover:bg-[#F8F9FB] flex items-center justify-between cursor-pointer"
                    >
                      <span>JSON data</span>
                      <span className="font-mono text-[11px] text-[#727782]">.json</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onRerun}
                className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-run</span>
              </button>
            </div>
          </div>

          {/* Underline tab bar */}
          <div
            role="tablist"
            aria-label="Content workspace sections"
            className="flex items-center gap-6 overflow-x-auto -mb-px"
          >
            {visibleTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative pb-3 text-[13.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? "text-[#17191D] font-medium"
                      : "text-[#727782] hover:text-[#17191D]"
                  }`}
                >
                  {tab.label}
                  {tab.id === "carousel" && slides.length > 0 && (
                    <span className="ml-1.5 font-mono text-[12px] text-[#8B909B] tabular-nums">
                      {slides.length}
                    </span>
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="studio-tab-underline"
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2563EB]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main workspace body */}
      <div className="flex-1 px-5 md:px-10 py-8 md:py-10">
        <div className="max-w-[1160px] mx-auto">
          <AnimatePresence mode="wait">
            {activeTab === "overview" && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-10"
              >
                {/* Processed editorial content */}
                <div className="lg:col-span-7 space-y-8">
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[12.5px] font-medium text-[#727782]">
                        Processed summary
                      </h2>
                      <button
                        type="button"
                        onClick={() => copyText(data.summary, "summary")}
                        className="text-[12.5px] text-[#727782] hover:text-[#17191D] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === "summary" ? (
                          <Check className="w-3.5 h-3.5 text-[#16845B]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === "summary" ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <textarea
                      value={data.summary}
                      onChange={(e) => onUpdateData({ ...data, summary: e.target.value })}
                      rows={5}
                      aria-label="Editable summary"
                      className="w-full p-4 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[15px] leading-[1.68] text-[#17191D] focus:outline-none resize-none transition-all"
                    />
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-[12.5px] font-medium text-[#727782]">
                      Extracted takeaways
                    </h2>
                    <ol className="divide-y divide-[#E7E9ED] border-t border-b border-[#E7E9ED]">
                      {takeaways.map((point, idx) => (
                        <li key={idx} className="py-3.5 flex items-start gap-3.5">
                          <span className="font-mono text-[12.5px] text-[#727782] tabular-nums mt-0.5 shrink-0">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <p className="text-[14.5px] leading-[1.6] text-[#17191D]">{point}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                </div>

                {/* Clear distinction: Raw Extracted Source Content */}
                <aside className="lg:col-span-5 space-y-5 lg:border-l lg:border-[#E7E9ED] lg:pl-8">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSourceExpanded((v) => !v)}
                      className="w-full flex items-center justify-between text-left cursor-pointer"
                    >
                      <h2 className="text-[12.5px] font-medium text-[#727782]">
                        Source extraction
                      </h2>
                      <ChevronDown
                        className={`w-4 h-4 text-[#727782] transition-transform duration-150 ${
                          sourceExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <p className="text-[12.5px] text-[#8B909B]">
                      Unprocessed text retrieved from the website before drafting.
                    </p>
                  </div>

                  {sourceExpanded && (
                    <div className="space-y-4">
                      {extractionMeta?.metaTitle && (
                        <div className="space-y-1">
                          <p className="text-[12px] text-[#727782]">Page title</p>
                          <p className="text-[13.5px] font-medium text-[#17191D]">
                            {extractionMeta.metaTitle}
                          </p>
                        </div>
                      )}

                      {extractionMeta?.metaDescription && (
                        <div className="space-y-1">
                          <p className="text-[12px] text-[#727782]">Meta description</p>
                          <p className="text-[13px] leading-[1.55] text-[#454A54]">
                            {extractionMeta.metaDescription}
                          </p>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <p className="text-[12px] text-[#727782]">Excerpt</p>
                        <div className="p-3.5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] max-h-[300px] overflow-y-auto">
                          {extractionMeta?.excerpt ? (
                            <p className="text-[12.5px] leading-[1.65] font-mono text-[#454A54] whitespace-pre-wrap">
                              {extractionMeta.excerpt}
                              {extractionMeta.contentLength > extractionMeta.excerpt.length
                                ? "…"
                                : ""}
                            </p>
                          ) : (
                            <p className="text-[13px] text-[#727782] leading-relaxed">
                              {extractionMeta?.note ||
                                "Source excerpt is not available for this saved entry."}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="pt-5 border-t border-[#E7E9ED] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[12.5px] font-medium text-[#727782]">
                        Deliverables generated
                      </h3>
                    </div>
                    <div className="space-y-1 text-[13.5px]">
                      <button
                        type="button"
                        onClick={() => setActiveTab("carousel")}
                        className="w-full py-2 flex items-center justify-between text-[#17191D] hover:text-[#2563EB] cursor-pointer transition-colors"
                      >
                        <span>Carousel slides</span>
                        <span className="font-mono text-[12.5px] text-[#727782] tabular-nums">
                          {slides.length} slides →
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("caption")}
                        className="w-full py-2 flex items-center justify-between text-[#17191D] hover:text-[#2563EB] cursor-pointer transition-colors"
                      >
                        <span>Caption & hashtags</span>
                        <span className="font-mono text-[12.5px] text-[#727782] tabular-nums">
                          {hashtags.length} tags →
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("reels")}
                        className="w-full py-2 flex items-center justify-between text-[#17191D] hover:text-[#2563EB] cursor-pointer transition-colors"
                      >
                        <span>Reels script</span>
                        <span className="font-mono text-[12.5px] text-[#727782] tabular-nums">
                          {voiceoverWords} words →
                        </span>
                      </button>
                    </div>
                  </div>
                </aside>
              </motion.div>
            )}

            {activeTab === "research" && data.researchBrief && (
              <motion.div
                key="research"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-10"
              >
                <div className="lg:col-span-7 space-y-8">
                  <section className="space-y-2.5">
                    <h2 className="text-[12.5px] font-medium text-[#727782]">
                      Executive brief
                    </h2>
                    <div className="p-5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED]">
                      <p className="text-[15px] leading-[1.68] text-[#17191D] whitespace-pre-wrap">
                        {data.researchBrief.executiveBrief || data.summary}
                      </p>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <section className="space-y-2">
                      <h3 className="text-[12.5px] font-medium text-[#727782]">Target audience</h3>
                      <p className="text-[14px] leading-[1.6] text-[#17191D]">
                        {data.researchBrief.targetAudience || "Not specified on the fetched pages."}
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-[12.5px] font-medium text-[#727782]">Value proposition</h3>
                      <p className="text-[14px] leading-[1.6] text-[#17191D]">
                        {data.researchBrief.valueProposition || "Not specified on the fetched pages."}
                      </p>
                    </section>
                  </div>

                  <section className="space-y-2 pt-4 border-t border-[#E7E9ED]">
                    <h3 className="text-[12.5px] font-medium text-[#727782]">
                      Business model &amp; pricing signals
                    </h3>
                    <p className="text-[14px] leading-[1.65] text-[#17191D]">
                      {data.researchBrief.businessModel ||
                        "No public pricing or monetization model details were found on the fetched pages."}
                    </p>
                  </section>

                  {data.researchBrief.competitiveAngles.length > 0 && (
                    <section className="space-y-3 pt-4 border-t border-[#E7E9ED]">
                      <h3 className="text-[12.5px] font-medium text-[#727782]">
                        Competitive angles
                      </h3>
                      <ul className="divide-y divide-[#E7E9ED] border-t border-b border-[#E7E9ED]">
                        {data.researchBrief.competitiveAngles.map((item, idx) => (
                          <li key={idx} className="py-3 text-[14px] leading-[1.6] text-[#17191D] flex gap-3">
                            <span className="font-mono text-[12px] text-[#727782] tabular-nums mt-0.5 shrink-0">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>

                <aside className="lg:col-span-5 lg:border-l lg:border-[#E7E9ED] lg:pl-8 space-y-7">
                  {data.researchBrief.opportunities.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="text-[12.5px] font-medium text-[#16845B]">
                        Growth opportunities
                      </h3>
                      <ul className="space-y-2.5 text-[13.5px] leading-[1.6] text-[#17191D]">
                        {data.researchBrief.opportunities.map((item, idx) => (
                          <li key={idx} className="pl-3.5 border-l-2 border-[#CBE5DA]">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {data.researchBrief.risks.length > 0 && (
                    <section className="space-y-2.5 pt-5 border-t border-[#E7E9ED]">
                      <h3 className="text-[12.5px] font-medium text-[#C58A28]">
                        Risks &amp; gaps
                      </h3>
                      <ul className="space-y-2.5 text-[13.5px] leading-[1.6] text-[#17191D]">
                        {data.researchBrief.risks.map((item, idx) => (
                          <li key={idx} className="pl-3.5 border-l-2 border-[#F0E1C0]">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {relatedPages.length > 0 && (
                    <section className="space-y-3 pt-5 border-t border-[#E7E9ED]">
                      <div className="space-y-0.5">
                        <h3 className="text-[12.5px] font-medium text-[#727782]">
                          Related pages scraped ({relatedPages.length})
                        </h3>
                        <p className="text-[12px] text-[#8B909B]">
                          Additional same-origin pages crawled to ground this brief.
                        </p>
                      </div>
                      <ul className="divide-y divide-[#E7E9ED] border border-[#E7E9ED] rounded-lg bg-[#FFFFFF]">
                        {relatedPages.map((page, idx) => (
                          <li key={idx} className="p-3 space-y-1">
                            <a
                              href={page.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[13px] font-medium text-[#17191D] hover:text-[#2563EB] inline-flex items-center gap-1 break-all"
                            >
                              <span>{page.title || getHostname(page.url)}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                            <p className="text-[12px] text-[#727782] line-clamp-2 leading-relaxed">
                              {page.snippet}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </aside>
              </motion.div>
            )}

            {activeTab === "carousel" && (
              <motion.div
                key="carousel"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
              >
                {/* Left: Editable slide deck outline */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[12.5px] font-medium text-[#727782] tabular-nums">
                      Slide copy editor ({slides.length} slides)
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          slides
                            .map((s) => `Slide ${s.slideNumber}: ${s.title}\n${s.content}`)
                            .join("\n\n"),
                          "all_slides"
                        )
                      }
                      className="text-[12.5px] font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === "all_slides" ? (
                        <Check className="w-3.5 h-3.5 text-[#16845B]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === "all_slides" ? "Copied all" : "Copy all slides"}</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[#E7E9ED] bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg">
                    {slides.length === 0 ? (
                      <p className="p-6 text-[13.5px] text-[#727782]">
                        No carousel slides were returned for this analysis.
                      </p>
                    ) : (
                      slides.map((slide, idx) => {
                        const selected = idx === safeSlideIndex;
                        return (
                          <div
                            key={idx}
                            onClick={() => setActiveSlideIndex(idx)}
                            className={`p-4 space-y-2.5 transition-colors cursor-pointer ${
                              selected ? "bg-[#F8FAFF]" : "hover:bg-[#F8F9FB]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span
                                className={`font-mono text-[12px] tabular-nums ${
                                  selected ? "text-[#2563EB] font-medium" : "text-[#727782]"
                                }`}
                              >
                                Slide {String(slide.slideNumber).padStart(2, "0")}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyText(`${slide.title}\n\n${slide.content}`, `slide_${idx}`);
                                }}
                                className="text-[12px] text-[#727782] hover:text-[#17191D] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedKey === `slide_${idx}` ? (
                                  <Check className="w-3 h-3 text-[#16845B]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedKey === `slide_${idx}` ? "Copied" : "Copy"}</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              value={slide.title}
                              onFocus={() => setActiveSlideIndex(idx)}
                              onChange={(e) => updateSlide(idx, "title", e.target.value)}
                              aria-label={`Slide ${slide.slideNumber} title`}
                              className="w-full bg-transparent text-[15px] font-semibold text-[#17191D] focus:outline-none border-b border-transparent focus:border-[#2563EB] pb-0.5 transition-colors"
                            />
                            <textarea
                              value={slide.content}
                              onFocus={() => setActiveSlideIndex(idx)}
                              onChange={(e) => updateSlide(idx, "content", e.target.value)}
                              rows={2}
                              aria-label={`Slide ${slide.slideNumber} body`}
                              className="w-full bg-transparent text-[13.5px] leading-[1.55] text-[#454A54] focus:outline-none resize-none"
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Right: Art-directed 4:5 Instagram frame preview */}
                <aside className="lg:col-span-5 lg:sticky lg:top-8 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-medium text-[#727782]">
                      Preview · 4:5 portrait
                    </span>
                    <span className="font-mono text-[12px] text-[#727782] tabular-nums">
                      {slides.length > 0 ? `${safeSlideIndex + 1} / ${slides.length}` : "0 / 0"}
                    </span>
                  </div>

                  {activeSlide && (
                    <div
                      className={`aspect-[4/5] w-full max-w-[380px] mx-auto rounded-lg border p-8 flex flex-col justify-between transition-colors ${
                        safeSlideIndex === 0
                          ? "bg-[#17191D] border-[#17191D] text-[#FFFFFF]"
                          : "bg-[#FFFFFF] border-[#E7E9ED] text-[#17191D]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[12px] font-mono tabular-nums opacity-65">
                        <span>{getHostname(url)}</span>
                        <span>
                          {String(activeSlide.slideNumber).padStart(2, "0")} /{" "}
                          {String(slides.length).padStart(2, "0")}
                        </span>
                      </div>

                      <div className="space-y-4">
                        <h3 className="text-[24px] font-semibold tracking-[-0.025em] leading-[1.18]">
                          {activeSlide.title}
                        </h3>
                        <p
                          className={`text-[15px] leading-[1.6] ${
                            safeSlideIndex === 0 ? "text-[#D1D5DB]" : "text-[#454A54]"
                          }`}
                        >
                          {activeSlide.content}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-4 border-t border-current/12 text-[12px] opacity-65">
                        <span>{data.siteTitle}</span>
                        <span>
                          {safeSlideIndex < slides.length - 1 ? "Next slide →" : "Save for later"}
                        </span>
                      </div>
                    </div>
                  )}

                  {slides.length > 1 && (
                    <div className="flex items-center justify-between max-w-[380px] mx-auto">
                      <button
                        type="button"
                        disabled={safeSlideIndex === 0}
                        onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
                        className="h-9 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] disabled:opacity-40 text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        {slides.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            aria-label={`Go to slide ${idx + 1}`}
                            onClick={() => setActiveSlideIndex(idx)}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === safeSlideIndex
                                ? "w-5 bg-[#2563EB]"
                                : "w-1.5 bg-[#D6DAE2] hover:bg-[#B1B6C0]"
                            }`}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={safeSlideIndex >= slides.length - 1}
                        onClick={() =>
                          setActiveSlideIndex((i) => Math.min(slides.length - 1, i + 1))
                        }
                        className="h-9 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] disabled:opacity-40 text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </aside>
              </motion.div>
            )}

            {activeTab === "caption" && (
              <motion.div
                key="caption"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
              >
                {/* Left: Editorial caption fields */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="caption-hook"
                      className="block text-[12.5px] font-medium text-[#727782]"
                    >
                      Opening hook
                    </label>
                    <textarea
                      id="caption-hook"
                      rows={2}
                      value={data.instagramCaption.hook}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          instagramCaption: { ...data.instagramCaption, hook: e.target.value },
                        })
                      }
                      className="w-full p-3.5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14.5px] font-medium leading-[1.55] text-[#17191D] focus:outline-none resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="caption-body"
                      className="block text-[12.5px] font-medium text-[#727782]"
                    >
                      Body copy
                    </label>
                    <textarea
                      id="caption-body"
                      rows={6}
                      value={data.instagramCaption.body}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          instagramCaption: { ...data.instagramCaption, body: e.target.value },
                        })
                      }
                      className="w-full p-3.5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14.5px] leading-[1.65] text-[#17191D] focus:outline-none resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="caption-cta"
                      className="block text-[12.5px] font-medium text-[#727782]"
                    >
                      Call to action
                    </label>
                    <textarea
                      id="caption-cta"
                      rows={2}
                      value={data.instagramCaption.cta}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          instagramCaption: { ...data.instagramCaption, cta: e.target.value },
                        })
                      }
                      className="w-full p-3.5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14.5px] leading-[1.55] text-[#17191D] focus:outline-none resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="caption-hashtags"
                        className="block text-[12.5px] font-medium text-[#727782]"
                      >
                        Hashtags (space-separated)
                      </label>
                      <button
                        type="button"
                        onClick={() => copyText(hashtags.join(" "), "hashtags")}
                        className="text-[12px] text-[#727782] hover:text-[#17191D] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === "hashtags" ? (
                          <Check className="w-3 h-3 text-[#16845B]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === "hashtags" ? "Copied" : "Copy tags"}</span>
                      </button>
                    </div>
                    <textarea
                      id="caption-hashtags"
                      rows={3}
                      value={hashtagDraft}
                      onChange={(e) => setHashtagDraft(e.target.value)}
                      onBlur={handleHashtagBlur}
                      className="w-full p-3.5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono leading-[1.6] text-[#17191D] focus:outline-none resize-none"
                    />
                  </div>
                </div>

                {/* Right: Clean Instagram caption preview */}
                <aside className="lg:col-span-5 lg:sticky lg:top-8 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-medium text-[#727782]">
                      Combined caption preview
                    </span>
                    <span
                      className={`font-mono text-[12px] tabular-nums ${
                        fullCaption.length > 2200 ? "text-[#D34C4C]" : "text-[#727782]"
                      }`}
                    >
                      {fullCaption.length.toLocaleString()} / 2,200 chars
                    </span>
                  </div>

                  <div className="p-5 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] space-y-4">
                    <p className="text-[14px] leading-[1.65] text-[#17191D] whitespace-pre-wrap">
                      {fullCaption || "Add caption copy to see the preview."}
                    </p>
                    <div className="pt-4 border-t border-[#E7E9ED] flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#727782] tabular-nums">
                        {hashtags.length} hashtags · {countWords(fullCaption)} words
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(fullCaption, "full_caption")}
                        className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        {copiedKey === "full_caption" ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === "full_caption" ? "Copied" : "Copy caption"}</span>
                      </button>
                    </div>
                  </div>
                </aside>
              </motion.div>
            )}

            {activeTab === "reels" && (
              <motion.div
                key="reels"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="max-w-[820px] space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[12.5px] text-[#727782] tabular-nums">
                    Production sheet · {voiceoverWords} voiceover words
                    {estSeconds > 0 ? ` · ~${estSeconds}s read at 150 wpm` : ""}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `0–3s Hook:\n${data.reelsScript.hook}\n\nVisual Cues:\n${data.reelsScript.visuals}\n\nVoiceover Script:\n${data.reelsScript.script}\n\nAudio:\n${data.reelsScript.audio}`,
                        "reels_script"
                      )
                    }
                    className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedKey === "reels_script" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === "reels_script" ? "Copied" : "Copy script"}</span>
                  </button>
                </div>

                {/* Editorial production table */}
                <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg divide-y divide-[#E7E9ED]">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 p-5">
                    <label
                      htmlFor="reels-hook"
                      className="md:col-span-3 text-[13px] font-medium text-[#727782] pt-1"
                    >
                      0–3s hook
                    </label>
                    <textarea
                      id="reels-hook"
                      rows={2}
                      value={data.reelsScript.hook}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          reelsScript: { ...data.reelsScript, hook: e.target.value },
                        })
                      }
                      className="md:col-span-9 bg-transparent text-[15px] font-medium leading-[1.6] text-[#17191D] focus:outline-none border-b border-transparent focus:border-[#2563EB] pb-1 resize-y"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 p-5">
                    <label
                      htmlFor="reels-visuals"
                      className="md:col-span-3 text-[13px] font-medium text-[#727782] pt-1"
                    >
                      Visual cues
                    </label>
                    <textarea
                      id="reels-visuals"
                      rows={3}
                      value={data.reelsScript.visuals}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          reelsScript: { ...data.reelsScript, visuals: e.target.value },
                        })
                      }
                      className="md:col-span-9 bg-transparent text-[14.5px] leading-[1.65] text-[#17191D] focus:outline-none border-b border-transparent focus:border-[#2563EB] pb-1 resize-y"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 p-5">
                    <label
                      htmlFor="reels-script"
                      className="md:col-span-3 text-[13px] font-medium text-[#727782] pt-1"
                    >
                      Voiceover script
                    </label>
                    <textarea
                      id="reels-script"
                      rows={5}
                      value={data.reelsScript.script}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          reelsScript: { ...data.reelsScript, script: e.target.value },
                        })
                      }
                      className="md:col-span-9 bg-transparent text-[14.5px] leading-[1.68] text-[#17191D] focus:outline-none border-b border-transparent focus:border-[#2563EB] pb-1 resize-y"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 p-5">
                    <label
                      htmlFor="reels-audio"
                      className="md:col-span-3 text-[13px] font-medium text-[#727782] pt-1"
                    >
                      Audio direction
                    </label>
                    <textarea
                      id="reels-audio"
                      rows={2}
                      value={data.reelsScript.audio}
                      onChange={(e) =>
                        onUpdateData({
                          ...data,
                          reelsScript: { ...data.reelsScript, audio: e.target.value },
                        })
                      }
                      className="md:col-span-9 bg-transparent text-[14.5px] leading-[1.6] text-[#17191D] focus:outline-none border-b border-transparent focus:border-[#2563EB] pb-1 resize-y"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Transactional email brief modal (Zoho CPaaS) */}
      <AnimatePresence>
        {emailModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => !sendingEmail && setEmailModalOpen(false)}
              className="absolute inset-0 bg-[#17191D]/25"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="email-brief-title"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-md bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-6 shadow-sm space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2
                    id="email-brief-title"
                    className="text-[16px] font-semibold tracking-[-0.015em] text-[#17191D]"
                  >
                    Email content brief
                  </h2>
                  <p className="text-[13px] text-[#727782]">
                    Sends the formatted summary, carousel copy, caption, and Reels script via Zoho CPaaS.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={() => setEmailModalOpen(false)}
                  aria-label="Close dialog"
                  className="h-8 w-8 rounded-md flex items-center justify-center text-[#727782] hover:text-[#17191D] hover:bg-[#F1F3F6] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitEmail} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="brief-recipient-email"
                    className="block text-[12.5px] font-medium text-[#454A54]"
                  >
                    Recipient email
                  </label>
                  <input
                    id="brief-recipient-email"
                    type="email"
                    required
                    value={recipientDraft}
                    onChange={(e) => setRecipientDraft(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                </div>

                {emailStatus && (
                  <p
                    className={`text-[12.5px] leading-relaxed ${
                      emailStatus.kind === "success" ? "text-[#16845B]" : "text-[#D34C4C]"
                    }`}
                  >
                    {emailStatus.text}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={sendingEmail}
                    onClick={() => setEmailModalOpen(false)}
                    className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#454A54] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sendingEmail}
                    className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {sendingEmail && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{sendingEmail ? "Sending…" : "Send brief"}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
