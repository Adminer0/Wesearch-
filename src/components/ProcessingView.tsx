import { motion } from "framer-motion";
import { Check, Loader2, XCircle, Circle, ArrowRight, RotateCcw } from "lucide-react";
import type { ExtractionMeta, ProcessingStageId, StageLogEntry } from "../types";
import { formatDuration, getHostname } from "../lib/export";

interface ProcessingViewProps {
  targetUrl: string;
  focusTopic: string;
  currentStage: ProcessingStageId;
  failedStage: ProcessingStageId | null;
  stageLogs: StageLogEntry[];
  extractionMeta: ExtractionMeta | null;
  error: string | null;
  isProcessing: boolean;
  totalDurationMs: number | null;
  onRetry: () => void;
  onEditUrl: () => void;
  onOpenWorkspace: () => void;
  hasWorkspaceData: boolean;
}

const ORDERED_STAGES: Array<{
  id: Exclude<ProcessingStageId, "failed">;
  label: string;
  description: string;
}> = [
  { id: "queued", label: "Queued", description: "URL validated and prepared for fetching." },
  { id: "fetching", label: "Fetching", description: "Requesting HTML from target website." },
  { id: "extracting", label: "Extracting", description: "Stripping markup into title, metadata, and body text." },
  { id: "processing", label: "Processing", description: "Structuring insights and Instagram deliverables." },
  { id: "completed", label: "Completed", description: "Editorial workspace ready for review and editing." },
];

export function ProcessingView({
  targetUrl,
  focusTopic,
  currentStage,
  failedStage,
  stageLogs,
  extractionMeta,
  error,
  isProcessing,
  totalDurationMs,
  onRetry,
  onEditUrl,
  onOpenWorkspace,
  hasWorkspaceData,
}: ProcessingViewProps) {
  const stageIndex = (stage: ProcessingStageId) =>
    ORDERED_STAGES.findIndex((s) => s.id === stage);

  const getRowStatus = (
    id: Exclude<ProcessingStageId, "failed">
  ): "done" | "active" | "failed" | "pending" => {
    if (currentStage === "completed") return "done";
    if (currentStage === "failed") {
      if (failedStage === id) return "failed";
      if (failedStage && stageIndex(id) < stageIndex(failedStage)) return "done";
      return "pending";
    }
    const activeIdx = stageIndex(currentStage);
    const rowIdx = stageIndex(id);
    if (rowIdx < activeIdx) return "done";
    if (rowIdx === activeIdx) return "active";
    return "pending";
  };

  const getLatestLogForStage = (id: ProcessingStageId) => {
    for (let i = stageLogs.length - 1; i >= 0; i--) {
      if (stageLogs[i].stage === id) return stageLogs[i];
    }
    return null;
  };

  const statusLabel =
    currentStage === "failed"
      ? "Failed"
      : currentStage === "completed"
      ? "Completed"
      : `${ORDERED_STAGES.find((s) => s.id === currentStage)?.label || "Running"}…`;

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-10 py-8 md:py-12">
      {/* Header row */}
      <div className="pb-6 border-b border-[#E7E9ED] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-[12.5px] text-[#727782]">
            <span
              className={`font-medium ${
                currentStage === "failed"
                  ? "text-[#D34C4C]"
                  : currentStage === "completed"
                  ? "text-[#16845B]"
                  : "text-[#2563EB]"
              }`}
            >
              {statusLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono truncate">{getHostname(targetUrl)}</span>
            {totalDurationMs !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatDuration(totalDurationMs)}</span>
              </>
            )}
          </div>
          <h1 className="text-[24px] md:text-[28px] font-semibold tracking-[-0.025em] text-[#17191D]">
            Ingestion pipeline
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onEditUrl}
            className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] whitespace-nowrap cursor-pointer transition-colors"
          >
            Edit URL
          </button>
          {currentStage === "failed" && (
            <button
              type="button"
              onClick={onRetry}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
          {currentStage === "completed" && hasWorkspaceData && (
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>Open workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Split layout: Stage timeline + Real source extraction panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8">
        {/* Left: Live vertical timeline */}
        <div className="lg:col-span-7 space-y-6">
          <ol className="divide-y divide-[#E7E9ED] bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg">
            {ORDERED_STAGES.map((stage) => {
              const status = getRowStatus(stage.id);
              const log = getLatestLogForStage(stage.id);
              return (
                <motion.li
                  key={stage.id}
                  initial={false}
                  animate={{ opacity: status === "pending" ? 0.55 : 1 }}
                  transition={{ duration: 0.2 }}
                  className="p-4 flex items-start gap-3.5"
                >
                  <div className="mt-0.5 shrink-0">
                    {status === "done" && (
                      <Check className="w-4 h-4 text-[#16845B]" aria-label="Done" />
                    )}
                    {status === "active" && (
                      <Loader2 className="w-4 h-4 text-[#2563EB] animate-spin" aria-label="In progress" />
                    )}
                    {status === "failed" && (
                      <XCircle className="w-4 h-4 text-[#D34C4C]" aria-label="Failed" />
                    )}
                    {status === "pending" && (
                      <Circle className="w-4 h-4 text-[#CBD0DA]" aria-label="Pending" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-[14px] font-medium ${
                          status === "failed"
                            ? "text-[#D34C4C]"
                            : status === "active"
                            ? "text-[#17191D]"
                            : status === "done"
                            ? "text-[#17191D]"
                            : "text-[#727782]"
                        }`}
                      >
                        {stage.label}
                      </span>
                      {log && (
                        <span className="font-mono text-[12px] text-[#727782] tabular-nums shrink-0">
                          {formatDuration(log.elapsedMs)}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-[#727782] mt-0.5 leading-relaxed">
                      {log ? log.message : stage.description}
                    </p>
                  </div>
                </motion.li>
              );
            })}
          </ol>

          {error && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-[#FDF2F2] border border-[#F5D0D0] text-[#D34C4C] space-y-1.5"
            >
              <p className="text-[13.5px] font-medium">
                Pipeline stopped during {failedStage || "analysis"}
              </p>
              <p className="text-[13px] leading-relaxed text-[#9B2C2C]">{error}</p>
            </div>
          )}

          {isProcessing && (
            <p className="text-[12.5px] text-[#727782]">
              Events stream live from the server as each step finishes. No progress percentages are estimated.
            </p>
          )}
        </div>

        {/* Right: Request metadata & live extracted preview */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="space-y-3 pb-6 border-b border-[#E7E9ED]">
            <h2 className="text-[12.5px] font-medium text-[#727782]">Request details</h2>
            <dl className="space-y-2.5 text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-[#727782] shrink-0">Target URL</dt>
                <dd className="font-mono text-[#17191D] truncate text-right">{targetUrl}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#727782] shrink-0">Focus angle</dt>
                <dd className="text-[#17191D] text-right truncate">
                  {focusTopic || "Default editorial summary"}
                </dd>
              </div>
              {extractionMeta && (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#727782] shrink-0">Extraction mode</dt>
                    <dd className="text-[#17191D] text-right">
                      {extractionMeta.method === "direct" ? "Direct HTML" : "URL context reader"}
                    </dd>
                  </div>
                  {extractionMeta.contentLength > 0 && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#727782] shrink-0">Readable length</dt>
                      <dd className="font-mono tabular-nums text-[#17191D] text-right">
                        {extractionMeta.contentLength.toLocaleString()} chars
                      </dd>
                    </div>
                  )}
                  {extractionMeta.relatedPages && extractionMeta.relatedPages.length > 0 && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#727782] shrink-0">Related pages</dt>
                      <dd className="font-mono tabular-nums text-[#16845B] text-right">
                        {extractionMeta.relatedPages.length} scraped
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-[12.5px] font-medium text-[#727782]">
              Raw extracted excerpt
            </h2>
            {extractionMeta?.excerpt ? (
              <div className="p-4 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] max-h-[260px] overflow-y-auto space-y-2">
                {extractionMeta.metaTitle && (
                  <p className="text-[13px] font-medium text-[#17191D]">
                    {extractionMeta.metaTitle}
                  </p>
                )}
                <p className="text-[12.5px] leading-[1.6] text-[#727782] font-mono whitespace-pre-wrap">
                  {extractionMeta.excerpt}
                  {extractionMeta.contentLength > extractionMeta.excerpt.length ? "…" : ""}
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[#FFFFFF] border border-[#E7E9ED] space-y-2">
                {isProcessing ? (
                  <>
                    <div className="h-3 w-2/3 rounded bg-[#F1F3F6]" />
                    <div className="h-3 w-full rounded bg-[#F1F3F6]" />
                    <div className="h-3 w-5/6 rounded bg-[#F1F3F6]" />
                  </>
                ) : (
                  <p className="text-[13px] text-[#727782]">
                    {extractionMeta?.note || "No raw HTML excerpt was captured for this run."}
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
