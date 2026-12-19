import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  Activity,
  FileText,
  FolderOpen,
  Menu,
  X,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Loader2,
  Settings,
  Shield,
  ArrowUpRight,
} from "lucide-react";
import type { User } from "firebase/auth";
import type { WorkspaceView } from "../types";

interface SidebarProps {
  activeView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  hasStudioData: boolean;
  isProcessing: boolean;
  hasProcessingHistory: boolean;
  savedCount: number;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: (open: boolean) => void;
  onNewAnalysis: () => void;
  collapsed: boolean; // true = auto-collapse mode (unpinned), false = pinned open
  onToggleCollapsed: () => void;
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  isAdmin: boolean;
  accessLabel: string;
  onSignIn: () => void;
  onSignOut: () => void;
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0">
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

function UserAvatar({ user }: { user: User }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (user.displayName || user.email || "U").trim().charAt(0).toUpperCase();

  if (user.photoURL && !imgFailed) {
    return (
      <img
        src={user.photoURL}
        alt={user.displayName || "Account avatar"}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-8 h-8 rounded-md object-cover border border-[#E7E9ED] shrink-0"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-md bg-[#17191D] text-white text-[12px] font-medium flex items-center justify-center shrink-0">
      {initial}
    </div>
  );
}

interface NavItem {
  id: WorkspaceView;
  label: string;
  icon: typeof Globe;
  disabled?: boolean;
  meta?: string;
}

export function Sidebar({
  activeView,
  onNavigate,
  hasStudioData,
  isProcessing,
  hasProcessingHistory,
  savedCount,
  mobileMenuOpen,
  onToggleMobileMenu,
  onNewAnalysis,
  collapsed,
  onToggleCollapsed,
  user,
  authReady,
  authBusy,
  isAdmin,
  accessLabel,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  // Auto-expand smoothly only on real desktop mouse hover (never fighting touch/tap navigation)
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!collapsed) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setHoverExpanded(false);
    }
  }, [collapsed]);

  const isOverlayExpanded = collapsed && hoverExpanded;
  const isVisuallyCollapsed = collapsed && !hoverExpanded;

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (!collapsed || e.pointerType !== "mouse") return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setHoverExpanded(true);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    if (!collapsed || e.pointerType !== "mouse") return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setHoverExpanded(false);
    }, 150);
  };

  const workspaceItems: NavItem[] = [
    { id: "overview", label: "Ingest", icon: Globe },
    {
      id: "processing",
      label: "Pipeline",
      icon: Activity,
      disabled: !isProcessing && !hasProcessingHistory,
      meta: isProcessing ? "Live" : undefined,
    },
    {
      id: "studio",
      label: "Workspace",
      icon: FileText,
      disabled: !hasStudioData,
    },
    {
      id: "library",
      label: "Library",
      icon: FolderOpen,
      meta: savedCount > 0 ? String(savedCount) : undefined,
    },
  ];

  const manageItems: NavItem[] = [
    { id: "settings", label: "Settings", icon: Settings },
    ...(isAdmin ? [{ id: "admin" as WorkspaceView, label: "Admin", icon: Shield }] : []),
  ];

  const allItems = [...workspaceItems, ...manageItems];

  const handleSelect = (id: WorkspaceView, disabled?: boolean) => {
    if (disabled) return;
    onNavigate(id);
    onToggleMobileMenu(false);
    if (collapsed) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setHoverExpanded(false);
    }
  };

  const renderDesktopNavGroup = (label: string, items: NavItem[]) => (
    <div className="space-y-1">
      {!isVisuallyCollapsed && (
        <p className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#8B909B] whitespace-nowrap">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              title={isVisuallyCollapsed ? item.label : undefined}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              onClick={() => handleSelect(item.id, item.disabled)}
              className={`group relative w-full rounded-[7px] flex items-center text-[13.5px] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563EB] ${
                isVisuallyCollapsed
                  ? "h-[38px] justify-center px-0"
                  : "h-[34px] justify-between px-2.5"
              } ${
                isActive
                  ? "bg-[#F3F5F8] border border-[#E4E7EC] text-[#17191D] font-medium cursor-pointer"
                  : item.disabled
                  ? "border border-transparent text-[#B8BDC7] cursor-not-allowed"
                  : "border border-transparent text-[#5C626E] hover:text-[#17191D] hover:bg-[#F4F5F8] cursor-pointer"
              }`}
            >
              {isActive && !isVisuallyCollapsed && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#2563EB]"
                />
              )}
              <span
                className={`flex items-center gap-2.5 ${
                  !isVisuallyCollapsed && isActive ? "pl-1" : ""
                }`}
              >
                <Icon
                  className={`w-[16px] h-[16px] shrink-0 transition-colors ${
                    isActive
                      ? "text-[#2563EB]"
                      : item.disabled
                      ? "text-[#C4C9D2]"
                      : "text-[#727782] group-hover:text-[#17191D]"
                  }`}
                />
                {!isVisuallyCollapsed && <span>{item.label}</span>}
              </span>
              {!isVisuallyCollapsed && item.meta && (
                <span
                  className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-[4px] ${
                    item.meta === "Live"
                      ? "text-[#2563EB] bg-[#EFF6FF]"
                      : "text-[#727782] bg-[#F4F5F8]"
                  }`}
                >
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop spacer reserves layout width (64px in auto-collapse mode, 248px when pinned open) */}
      <div
        aria-hidden="true"
        className={`hidden md:block md:shrink-0 transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          collapsed ? "md:w-[64px]" : "md:w-[248px]"
        }`}
      />

      {/* Desktop auto-collapsing fixed left rail (no layoutId animation so width shifts never glitch icons) */}
      <aside
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        className={`hidden md:flex md:flex-col fixed top-0 left-0 bottom-0 z-30 border-r border-[#E7E9ED] bg-[#FFFFFF] transition-[width,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
          isVisuallyCollapsed ? "w-[64px]" : "w-[248px]"
        } ${isOverlayExpanded ? "shadow-[6px_0_24px_rgba(23,25,29,0.07)]" : ""}`}
      >
        {/* Brand header */}
        <div
          className={`h-[58px] flex items-center border-b border-[#E7E9ED] shrink-0 ${
            isVisuallyCollapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          {!isVisuallyCollapsed && (
            <button
              type="button"
              onClick={() => handleSelect("overview")}
              className="flex items-center text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] rounded-sm min-w-0"
            >
              <span className="min-w-0 leading-tight">
                <span className="block text-[14.5px] font-semibold tracking-[-0.02em] text-[#17191D] whitespace-nowrap">
                  Wesearch
                </span>
                <span className="block text-[10.5px] text-[#8B909B] whitespace-nowrap">
                  Content &amp; Research
                </span>
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
              setHoverExpanded(false);
              onToggleCollapsed();
            }}
            aria-label={collapsed ? "Pin sidebar open" : "Collapse sidebar"}
            title={collapsed ? "Pin sidebar open" : "Collapse sidebar"}
            className="h-8 w-8 rounded-[6px] flex items-center justify-center text-[#727782] hover:text-[#17191D] hover:bg-[#F3F5F8] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563EB]"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-[16px] h-[16px]" />
            ) : (
              <PanelLeftClose className="w-[16px] h-[16px]" />
            )}
          </button>
        </div>

        {/* Navigation body */}
        <div
          className={`py-3.5 flex-1 flex flex-col gap-5 overflow-y-auto overflow-x-hidden ${
            isVisuallyCollapsed ? "px-2.5" : "px-3"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onNewAnalysis();
              if (collapsed) {
                if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
                setHoverExpanded(false);
              }
            }}
            title={isVisuallyCollapsed ? "New analysis" : undefined}
            aria-label="New analysis"
            className={`w-full rounded-[7px] bg-[#17191D] hover:bg-[#262930] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-[0_1px_2px_rgba(23,25,29,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] shrink-0 ${
              isVisuallyCollapsed ? "h-[38px] px-0" : "h-9 px-3"
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!isVisuallyCollapsed && <span>New analysis</span>}
          </button>

          <nav aria-label="Primary workspace navigation" className="space-y-5">
            {renderDesktopNavGroup("Workspace", workspaceItems)}
            <div className="border-t border-[#EFF1F4] pt-4">
              {renderDesktopNavGroup("Manage", manageItems)}
            </div>
          </nav>

          {/* Bottom source & account section */}
          <div className="mt-auto space-y-2.5 pt-3 border-t border-[#E7E9ED]">
            {!isVisuallyCollapsed && (
              <button
                type="button"
                onClick={() => {
                  onNewAnalysis();
                  if (collapsed) {
                    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
                    setHoverExpanded(false);
                  }
                }}
                className="w-full px-2.5 py-2 rounded-[7px] bg-[#F8F9FB] hover:bg-[#F3F5F8] border border-[#ECEEF2] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <span className="min-w-0">
                  <span className="block text-[10.5px] uppercase tracking-[0.05em] text-[#8B909B] font-medium">
                    Primary source
                  </span>
                  <span className="block text-[12.5px] font-mono text-[#17191D] truncate mt-0.5">
                    idk.social
                  </span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#8B909B] shrink-0" />
              </button>
            )}

            {!authReady ? (
              <div className="h-10 flex items-center justify-center text-[#727782]">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
            ) : user ? (
              isVisuallyCollapsed ? (
                <div className="flex flex-col items-center gap-2 pb-1">
                  <div title={user.email || user.displayName || "Signed in"}>
                    <UserAvatar user={user} />
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    disabled={authBusy}
                    aria-label="Sign out"
                    title="Sign out"
                    className="h-8 w-8 rounded-md flex items-center justify-center text-[#727782] hover:text-[#17191D] hover:bg-[#F1F3F6] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="rounded-[8px] border border-[#E7E9ED] bg-[#FFFFFF] p-2.5 space-y-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar user={user} />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="text-[12.5px] font-medium text-[#17191D] truncate">
                        {user.displayName || "Creator"}
                      </p>
                      <p className="text-[11px] text-[#727782] truncate mt-0.5">
                        {user.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFF1F4]">
                    <span className="text-[11px] font-mono text-[#5C626E] truncate">
                      {accessLabel}
                    </span>
                    <button
                      type="button"
                      onClick={onSignOut}
                      disabled={authBusy}
                      className="text-[11.5px] font-medium text-[#5C626E] hover:text-[#D34C4C] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )
            ) : isVisuallyCollapsed ? (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                aria-label="Sign in with Google"
                title="Sign in with Google"
                className="w-full h-9 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] flex items-center justify-center cursor-pointer transition-colors"
              >
                {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#727782]" /> : <GoogleMark />}
              </button>
            ) : (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authBusy}
                  className="w-full h-9 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[12.5px] font-medium text-[#17191D] flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {authBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#727782]" />
                  ) : (
                    <GoogleMark />
                  )}
                  <span>Sign in with Google</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile compact header + slide-over menu */}
      <header className="md:hidden sticky top-0 z-40 h-14 px-4 bg-[#FFFFFF] border-b border-[#E7E9ED] flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleSelect("overview")}
          className="text-[15px] font-semibold tracking-[-0.02em] text-[#17191D] whitespace-nowrap"
        >
          Wesearch
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNewAnalysis}
            className="h-9 px-3 rounded-md bg-[#17191D] text-white text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            onClick={() => onToggleMobileMenu(!mobileMenuOpen)}
            className="h-10 w-10 rounded-md flex items-center justify-center text-[#17191D] hover:bg-[#F1F3F6]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => onToggleMobileMenu(false)}
              className="md:hidden fixed inset-0 z-40 bg-[#17191D]/25"
            />
            <motion.nav
              aria-label="Mobile workspace navigation"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden fixed top-14 inset-x-0 z-50 bg-[#FFFFFF] border-b border-[#E7E9ED] p-3 space-y-1 shadow-sm"
            >
              {allItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => handleSelect(item.id, item.disabled)}
                    className={`w-full h-11 px-3 rounded-md flex items-center justify-between text-[14px] ${
                      isActive
                        ? "bg-[#F3F5F8] border border-[#E4E7EC] text-[#17191D] font-medium"
                        : item.disabled
                        ? "text-[#B1B6C0]"
                        : "text-[#5C626E]"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? "text-[#2563EB]" : ""}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.meta && (
                      <span className="text-[12px] font-mono tabular-nums text-[#727782]">
                        {item.meta}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="pt-2 mt-2 border-t border-[#E7E9ED]">
                {user ? (
                  <div className="flex items-center justify-between gap-3 px-2 py-1.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar user={user} />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#17191D] truncate">
                          {user.displayName || "Creator"}
                        </p>
                        <p className="text-[11.5px] text-[#727782] truncate">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMobileMenu(false);
                        onSignOut();
                      }}
                      className="h-9 px-3 rounded-md border border-[#E7E9ED] text-[12.5px] font-medium text-[#454A54] shrink-0"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => {
                      onToggleMobileMenu(false);
                      onSignIn();
                    }}
                    className="w-full h-11 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] text-[13.5px] font-medium text-[#17191D] flex items-center justify-center gap-2"
                  >
                    <GoogleMark />
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
