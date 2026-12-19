import { useState, useMemo } from "react";
import { Search, Download, Trash2, ArrowUpRight, CloudUpload } from "lucide-react";
import type { SavedPost } from "../types";
import { buildMarkdownBrief, downloadMarkdownFile, formatDuration, getHostname } from "../lib/export";

interface LibraryViewProps {
  savedPosts: SavedPost[];
  isSignedIn: boolean;
  isSyncing: boolean;
  unsyncedLocalCount: number;
  onSyncLocal: () => void;
  onOpenPost: (post: SavedPost) => void;
  onDeletePost: (id: string) => void;
  onNewAnalysis: () => void;
}

export function LibraryView({
  savedPosts,
  isSignedIn,
  isSyncing,
  unsyncedLocalCount,
  onSyncLocal,
  onOpenPost,
  onDeletePost,
  onNewAnalysis,
}: LibraryViewProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedPosts;
    return savedPosts.filter(
      (post) =>
        post.title.toLowerCase().includes(q) ||
        post.url.toLowerCase().includes(q) ||
        (post.data?.summary || "").toLowerCase().includes(q)
    );
  }, [savedPosts, query]);

  const handleExport = (e: React.MouseEvent, post: SavedPost) => {
    e.stopPropagation();
    const md = buildMarkdownBrief(post.url, post.data, post.extractionMeta);
    const slug = getHostname(post.url).replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    downloadMarkdownFile(`socialpulse-${slug}.md`, md);
  };

  return (
    <div className="max-w-[1120px] mx-auto px-5 md:px-10 py-8 md:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E9ED]">
        <div className="space-y-1">
          <h1 className="text-[24px] md:text-[28px] font-semibold tracking-[-0.025em] text-[#17191D]">
            Saved library
          </h1>
          <p className="text-[14px] text-[#727782] tabular-nums">
            {savedPosts.length} {savedPosts.length === 1 ? "saved brief" : "saved briefs"}{" "}
            {isSignedIn
              ? "synced to your Google account across devices."
              : "stored locally in this browser. Sign in with Google to sync across devices."}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {isSignedIn && unsyncedLocalCount > 0 && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onSyncLocal}
              className="h-9 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[12.5px] font-medium text-[#17191D] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <CloudUpload className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>
                {isSyncing
                  ? "Syncing…"
                  : `Sync ${unsyncedLocalCount} local ${unsyncedLocalCount === 1 ? "draft" : "drafts"}`}
              </span>
            </button>
          )}

          <div className="relative w-full sm:w-[260px]">
            <Search className="w-4 h-4 text-[#727782] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by title or domain…"
              aria-label="Filter saved analyses"
              className="w-full h-9 pl-9 pr-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none transition-all"
            />
          </div>
        </div>
      </div>

      {savedPosts.length === 0 ? (
        <div className="py-16 px-6 bg-[#FFFFFF] border border-dashed border-[#D6DAE2] rounded-lg text-center space-y-3">
          <p className="text-[15px] font-medium text-[#17191D]">Your library is empty</p>
          <p className="text-[13.5px] text-[#727782] max-w-sm mx-auto">
            Analyze a website URL and save the editorial draft from the workspace to revisit, edit, or export it later.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onNewAnalysis}
              className="h-9 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium cursor-pointer transition-colors"
            >
              Run first analysis
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-[13.5px] text-[#727782]">
          No saved briefs match “{query}”.
        </div>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg overflow-hidden">
          {/* Desktop compact data table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E9ED] text-[12px] text-[#727782]">
                  <th className="py-2.5 px-4 font-medium">Title</th>
                  <th className="py-2.5 px-4 font-medium">Source</th>
                  <th className="py-2.5 px-4 font-medium text-right">Slides</th>
                  <th className="py-2.5 px-4 font-medium text-right">Tags</th>
                  <th className="py-2.5 px-4 font-medium text-right">Time</th>
                  <th className="py-2.5 px-4 font-medium text-right">Saved</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9ED] text-[13.5px]">
                {filtered.map((post) => (
                  <tr
                    key={post.id}
                    onClick={() => onOpenPost(post)}
                    className="hover:bg-[#F8F9FB] transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-4 font-medium text-[#17191D] max-w-[300px] truncate">
                      {post.title}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12.5px] text-[#727782] whitespace-nowrap">
                      {getHostname(post.url)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12.5px] text-[#727782] text-right tabular-nums">
                      {post.data?.instagramCarousel?.length || 0}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12.5px] text-[#727782] text-right tabular-nums">
                      {post.data?.hashtags?.length || 0}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12.5px] text-[#727782] text-right tabular-nums">
                      {formatDuration(post.durationMs)}
                    </td>
                    <td className="py-3 px-4 text-[12.5px] text-[#727782] text-right tabular-nums whitespace-nowrap">
                      {post.createdAt}
                    </td>
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleExport(e, post)}
                          title="Export Markdown"
                          aria-label={`Export ${post.title}`}
                          className="h-8 w-8 rounded-md inline-flex items-center justify-center text-[#727782] hover:text-[#17191D] hover:bg-[#F1F3F6] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePost(post.id);
                          }}
                          title="Delete"
                          aria-label={`Delete ${post.title}`}
                          className="h-8 w-8 rounded-md inline-flex items-center justify-center text-[#727782] hover:text-[#D34C4C] hover:bg-[#FDF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked list */}
          <div className="md:hidden divide-y divide-[#E7E9ED]">
            {filtered.map((post) => (
              <div key={post.id} className="p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => onOpenPost(post)}
                  className="w-full text-left space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[14.5px] font-medium text-[#17191D] leading-snug">
                      {post.title}
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#727782] shrink-0 mt-0.5" />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#727782] tabular-nums">
                    <span className="font-mono">{getHostname(post.url)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.data?.instagramCarousel?.length || 0} slides</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.createdAt}</span>
                  </div>
                </button>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={(e) => handleExport(e, post)}
                    className="h-9 px-3 rounded-md border border-[#E7E9ED] text-[12.5px] font-medium text-[#17191D] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePost(post.id)}
                    className="h-9 px-3 rounded-md text-[12.5px] font-medium text-[#D34C4C] hover:bg-[#FDF2F2]"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
