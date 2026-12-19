/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useMemo } from "react";
import { MotionConfig, motion, AnimatePresence } from "framer-motion";
import { onAuthStateChanged, type User } from "firebase/auth";
import { Loader2 } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { MountainBackdrop } from "./components/MountainBackdrop";
import { LandingPage } from "./components/LandingPage";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { OverviewView } from "./components/OverviewView";
import { ProcessingView } from "./components/ProcessingView";
import { StudioView } from "./components/StudioView";
import { LibraryView } from "./components/LibraryView";
import { SettingsView } from "./components/SettingsView";
import { AdminView } from "./components/AdminView";
import type {
  AccessStatus,
  AdvancedResearchConfig,
  AnalysisData,
  ExtractionMeta,
  PrimaryPurpose,
  ProcessingStageId,
  ProviderConfigStatus,
  SavedPost,
  StageLogEntry,
  UserPreferences,
  WorkspaceView,
} from "./types";
import { getStoredOpenRouterKey } from "./lib/openrouterKey";
import { normalizeUrlInput } from "./lib/export";
import {
  auth,
  getCurrentIdToken,
  signInWithGoogle,
  signOutUser,
} from "./lib/firebase";
import {
  ADMIN_EMAIL,
  DEFAULT_OPENROUTER_MODEL,
  createAnalysisInCloud,
  deleteAnalysisFromCloud,
  ensureUserProfile,
  loadUserAnalyses,
  markWelcomeEmailSent,
  updateAnalysisInCloud,
  updateUserPreferences,
} from "./lib/analyses";

const SIDEBAR_COLLAPSED_KEY = "socialpulse_sidebar_pinned_open";
const PENDING_URL_KEY = "socialpulse_pending_url";

function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) !== "1";
  } catch {
    return true;
  }
}

function isAdminPath(): boolean {
  try {
    return window.location.pathname === "/admin" || window.location.pathname === "/admin/";
  } catch {
    return false;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>(() =>
    isAdminPath() ? "admin" : "overview"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(loadSidebarCollapsed);

  // Firebase Auth & user preferences
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [replayingOnboarding, setReplayingOnboarding] = useState(false);
  const [providerStatus, setProviderStatus] = useState<ProviderConfigStatus | null>(null);
  const [accessStatus, setAccessStatus] = useState<AccessStatus | null>(null);
  const [hasBrowserOpenRouterKey, setHasBrowserOpenRouterKey] = useState<boolean>(() =>
    Boolean(getStoredOpenRouterKey())
  );
  const [isSyncing, setIsSyncing] = useState(false);

  // Ingestion form state
  const [urlInput, setUrlInput] = useState(() => {
    try {
      return sessionStorage.getItem(PENDING_URL_KEY) || "https://idk.social";
    } catch {
      return "https://idk.social";
    }
  });
  const [focusTopic, setFocusTopic] = useState("");
  const [purposeBalance, setPurposeBalance] = useState<number>(20);
  const [advancedResearchConfig, setAdvancedResearchConfig] = useState<AdvancedResearchConfig>({
    enabled: false,
    depth: "deep",
    maxSources: 20,
    includeNews: true,
    includeOfficialSources: true,
    includeFinancial: true,
    includeContradictory: true,
    dateRange: "12m",
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Live SSE processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [pipelineUrl, setPipelineUrl] = useState("");
  const [pipelineFocus, setPipelineFocus] = useState("");
  const [currentStage, setCurrentStage] = useState<ProcessingStageId>("queued");
  const [failedStage, setFailedStage] = useState<ProcessingStageId | null>(null);
  const [stageLogs, setStageLogs] = useState<StageLogEntry[]>([]);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [hasProcessingHistory, setHasProcessingHistory] = useState(false);

  // Active workspace result
  const [currentData, setCurrentData] = useState<AnalysisData | null>(null);
  const [currentUrl, setCurrentUrl] = useState("");
  const [currentExtraction, setCurrentExtraction] = useState<ExtractionMeta | null>(null);
  const [currentDurationMs, setCurrentDurationMs] = useState<number | null>(null);

  // Cloud saved library (forced login guarantees every user has a synced library)
  const [cloudPosts, setCloudPosts] = useState<SavedPost[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const updateDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? "0" : "1");
    } catch {
      // Ignore storage errors silently
    }
  }, [sidebarCollapsed]);

  const navigateTo = (nextView: WorkspaceView) => {
    setActiveView(nextView);
    try {
      const targetPath = nextView === "admin" ? "/admin" : "/";
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, "", targetPath);
      }
    } catch {
      // ignore history API failures
    }
  };

  useEffect(() => {
    const onPopState = () => {
      if (isAdminPath()) {
        setActiveView("admin");
      } else {
        setActiveView((prev) => (prev === "admin" ? "overview" : prev));
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const fetchProviderStatus = async (activeUser: User) => {
    try {
      const idToken = await activeUser.getIdToken();
      const [provRes, accessRes] = await Promise.all([
        fetch("/api/config/providers", {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
        fetch("/api/access/status", {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      ]);
      if (provRes.ok) {
        const json: ProviderConfigStatus = await provRes.json();
        setProviderStatus(json);
      }
      if (accessRes.ok) {
        const json: AccessStatus = await accessRes.json();
        setAccessStatus(json);
      }
    } catch {
      // Leave status null gracefully
    }
  };

  // Observe Firebase Auth state, hydrate preferences, and load synced analyses
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);

      if (!nextUser) {
        setPreferences(null);
        setCloudPosts([]);
        setProviderStatus(null);
        setAccessStatus(null);
        setReplayingOnboarding(false);
        setAuthReady(true);
        return;
      }

      setIsSyncing(true);
      try {
        const { profile } = await ensureUserProfile(nextUser);
        setPreferences(profile);
        setPurposeBalance(profile.purposeBalance);

        const remote = await loadUserAnalyses(nextUser.uid);
        setCloudPosts(remote);

        void fetchProviderStatus(nextUser);

        if (!profile.welcomeEmailSent && nextUser.emailVerified) {
          try {
            const idToken = await nextUser.getIdToken();
            const res = await fetch("/api/email/welcome", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
              },
            });
            if (res.ok) {
              const json = await res.json();
              if (json?.sent) {
                await markWelcomeEmailSent(nextUser.uid);
                setPreferences((prev) => (prev ? { ...prev, welcomeEmailSent: true } : prev));
              }
            }
          } catch {
            // Silently skip if Zoho CPaaS secrets are not configured yet
          }
        }
      } catch (err) {
        console.error("Failed to sync user account:", err);
        showToast("Signed in, but could not load your workspace preferences.");
      } finally {
        setIsSyncing(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (updateDebounceRef.current) clearTimeout(updateDebounceRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 2800);
  };

  const handleSignIn = async (queuedUrl?: string) => {
    if (queuedUrl) {
      const normalized = normalizeUrlInput(queuedUrl);
      if (normalized) {
        setUrlInput(normalized);
        try {
          sessionStorage.setItem(PENDING_URL_KEY, normalized);
        } catch {
          // ignore
        }
      }
    }
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      showToast("Signed in with Google");
    } catch (err: any) {
      if (
        err?.code === "auth/popup-closed-by-user" ||
        err?.code === "auth/cancelled-popup-request"
      ) {
        return;
      }
      showToast(err?.message || "Google sign-in failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      navigateTo("overview");
      setCurrentData(null);
      showToast("Signed out");
    } catch {
      showToast("Could not sign out right now.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCompleteOnboarding = async (payload: {
    primaryPurpose: PrimaryPurpose;
    purposeBalance: number;
    brandContext: string;
  }) => {
    if (!user) return;
    const updates: Partial<UserPreferences> = {
      onboardingCompleted: true,
      primaryPurpose: payload.primaryPurpose,
      purposeBalance: payload.purposeBalance,
      brandContext: payload.brandContext,
    };
    await updateUserPreferences(user.uid, updates);
    setPreferences((prev) => (prev ? { ...prev, ...updates } : prev));
    setPurposeBalance(payload.purposeBalance);
    setReplayingOnboarding(false);
    navigateTo(isAdminPath() ? "admin" : "overview");
    showToast("Workspace tailored to your goal");
  };

  const handleSavePreferences = async (updates: Partial<UserPreferences>) => {
    if (!user) return;
    await updateUserPreferences(user.uid, updates);
    setPreferences((prev) => (prev ? { ...prev, ...updates } : prev));
    if (typeof updates.purposeBalance === "number") {
      setPurposeBalance(updates.purposeBalance);
    }
    showToast("Preferences saved");
  };

  const handleAnalyze = async (rawUrl: string, topic?: string) => {
    if (!user) {
      void handleSignIn(rawUrl);
      return;
    }

    const normalized = normalizeUrlInput(rawUrl);
    if (!normalized) {
      setFormError("Enter a website or newsletter URL (for example, https://idk.social).");
      return;
    }

    const idToken = await getCurrentIdToken();
    if (!idToken) {
      showToast("Please sign in with Google again.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const chosenTopic = (topic ?? focusTopic).trim();

    setUrlInput(normalized);
    setPipelineUrl(normalized);
    setPipelineFocus(chosenTopic);
    setFormError(null);
    setPipelineError(null);
    setFailedStage(null);
    setStageLogs([]);
    setCurrentExtraction(null);
    setCurrentDurationMs(null);
    setCurrentStage("queued");
    setIsProcessing(true);
    setHasProcessingHistory(true);
    setActiveView("processing");

    try {
      sessionStorage.removeItem(PENDING_URL_KEY);
    } catch {
      // ignore
    }

    try {
      const browserOpenRouterKey = getStoredOpenRouterKey();
      const prefersOpenRouter = preferences?.preferredProvider === "openrouter";
      const hasGeminiAccess = Boolean(accessStatus?.hasFreeGeminiAccess);
      const effectiveProvider =
        prefersOpenRouter || (!hasGeminiAccess && Boolean(browserOpenRouterKey))
          ? "openrouter"
          : "gemini";

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${idToken}`,
      };
      if (effectiveProvider === "openrouter" && browserOpenRouterKey) {
        headers["X-OpenRouter-Key"] = browserOpenRouterKey;
      }

      const response = await fetch("/api/analyze-url?stream=1", {
        method: "POST",
        headers,
        body: JSON.stringify({
          url: normalized,
          focusTopic: chosenTopic,
          purposeBalance,
          brandContext: preferences?.brandContext || "",
          provider: effectiveProvider,
          openRouterModel: preferences?.openRouterModel || DEFAULT_OPENROUTER_MODEL,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const text = await response.text();
        let message = `Request failed (${response.status}).`;
        try {
          const parsed = JSON.parse(text);
          if (parsed?.error) message = parsed.error;
        } catch {
          // Keep status message
        }
        throw new Error(message);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completedPayload: any = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() || "";

        for (const chunk of chunks) {
          let eventName = "message";
          const dataLines: string[] = [];

          for (const line of chunk.split("\n")) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length === 0) continue;

          let payload: any;
          try {
            payload = JSON.parse(dataLines.join("\n"));
          } catch {
            continue;
          }

          if (eventName === "stage") {
            const stage = payload.stage as ProcessingStageId;
            if (stage === "failed") {
              setCurrentStage("failed");
              setFailedStage((payload.failedStage as ProcessingStageId) || "processing");
              setPipelineError(payload.message || "Analysis failed.");
              setStageLogs((prev) => [
                ...prev,
                {
                  stage: payload.failedStage || "processing",
                  failedStage: payload.failedStage,
                  message: payload.message || "Analysis failed.",
                  timestamp: payload.timestamp || new Date().toISOString(),
                  elapsedMs: Number(payload.elapsedMs) || 0,
                },
              ]);
            } else {
              setCurrentStage(stage);
              setStageLogs((prev) => [
                ...prev,
                {
                  stage,
                  message: payload.message || "",
                  timestamp: payload.timestamp || new Date().toISOString(),
                  elapsedMs: Number(payload.elapsedMs) || 0,
                  httpStatus: payload.httpStatus ?? null,
                },
              ]);
            }
          } else if (eventName === "extraction") {
            if (payload.extractionMeta) {
              setCurrentExtraction(payload.extractionMeta);
            }
            if (payload.message) {
              setStageLogs((prev) => [
                ...prev,
                {
                  stage: "extracting",
                  message: payload.message,
                  timestamp: payload.timestamp || new Date().toISOString(),
                  elapsedMs: Number(payload.elapsedMs) || 0,
                },
              ]);
            }
          } else if (eventName === "completed") {
            completedPayload = payload;
            setCurrentStage("completed");
            setStageLogs((prev) => [
              ...prev,
              {
                stage: "completed",
                message: "Generated brief, carousel, caption, and Reels script.",
                timestamp: payload.timestamp || new Date().toISOString(),
                elapsedMs: Number(payload.elapsedMs) || 0,
              },
            ]);
          }
        }
      }

      if (completedPayload?.data) {
        setCurrentData(completedPayload.data);
        setCurrentUrl(completedPayload.analyzedUrl || normalized);
        setCurrentExtraction(completedPayload.extractionMeta || null);
        setCurrentDurationMs(
          typeof completedPayload.durationMs === "number" ? completedPayload.durationMs : null
        );
        setTimeout(() => {
          setActiveView("studio");
        }, 420);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      const message = err?.message || "An unexpected error occurred during analysis.";
      setCurrentStage("failed");
      setFailedStage((prev) => prev || "fetching");
      setPipelineError(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const matchedSavedPost = useMemo(
    () =>
      currentData
        ? cloudPosts.find(
            (p) => p.url === currentUrl && p.data?.siteTitle === currentData.siteTitle
          ) || null
        : null,
    [currentData, currentUrl, cloudPosts]
  );
  const isCurrentSaved = Boolean(matchedSavedPost);

  const handleSaveCurrent = async () => {
    if (!currentData || !user) return;

    if (matchedSavedPost) {
      const updated: SavedPost = {
        ...matchedSavedPost,
        title: currentData.siteTitle || matchedSavedPost.title,
        data: currentData,
        extractionMeta: currentExtraction,
        durationMs: currentDurationMs,
      };
      setCloudPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      try {
        await updateAnalysisInCloud(user.uid, updated);
        showToast("Saved draft synced");
      } catch {
        showToast("Could not update cloud draft.");
      }
      return;
    }

    const entry: SavedPost = {
      id: Date.now().toString(),
      url: currentUrl,
      title: currentData.siteTitle || currentUrl,
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      data: currentData,
      extractionMeta: currentExtraction,
      durationMs: currentDurationMs,
      synced: false,
    };

    try {
      const saved = await createAnalysisInCloud(user.uid, entry);
      setCloudPosts((prev) => [saved, ...prev]);
      showToast("Saved & synced across devices");
    } catch {
      showToast("Could not save to cloud right now.");
    }
  };

  const handleUpdateCurrentData = (next: AnalysisData) => {
    setCurrentData(next);
    if (!matchedSavedPost || !user) return;

    const updated: SavedPost = {
      ...matchedSavedPost,
      data: next,
      title: next.siteTitle || matchedSavedPost.title,
      extractionMeta: currentExtraction,
      durationMs: currentDurationMs,
    };

    setCloudPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (updateDebounceRef.current) clearTimeout(updateDebounceRef.current);
    const uid = user.uid;
    updateDebounceRef.current = setTimeout(() => {
      void updateAnalysisInCloud(uid, updated).catch((err) => {
        console.error("Background cloud update failed:", err);
      });
    }, 1500);
  };

  const handleOpenSaved = (post: SavedPost) => {
    setCurrentData(post.data);
    setCurrentUrl(post.url);
    setCurrentExtraction(post.extractionMeta || null);
    setCurrentDurationMs(post.durationMs ?? null);
    setActiveView("studio");
  };

  const handleDeleteSaved = async (id: string) => {
    if (!user) return;
    const previous = cloudPosts;
    setCloudPosts((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteAnalysisFromCloud(user.uid, id);
      showToast("Removed from synced library");
    } catch {
      setCloudPosts(previous);
      showToast("Could not delete cloud draft.");
    }
  };

  const handleSendBriefEmail = async (
    recipient: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentData) return { ok: false, error: "No active brief to send." };
    const idToken = await getCurrentIdToken();
    if (!idToken) return { ok: false, error: "Please sign in with Google first." };

    try {
      const res = await fetch("/api/email/send-brief", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          to: recipient,
          url: currentUrl,
          data: currentData,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: json?.error || `Failed to send email (${res.status}).` };
      }
      showToast(`Brief emailed to ${recipient}`);
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error while sending email." };
    }
  };

  // Initial auth loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] text-[#17191D] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#727782]" />
      </div>
    );
  }

  // Forced sign-in hero landing page
  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <LandingPage authBusy={authBusy} onSignIn={handleSignIn} />
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-md bg-[#17191D] text-white text-[13px] font-medium shadow-sm"
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    );
  }

  // Onboarding wizard (first login or replayed from Settings)
  if (preferences && (!preferences.onboardingCompleted || replayingOnboarding)) {
    return (
      <MotionConfig reducedMotion="user">
        <OnboardingFlow
          initialPurpose={preferences.primaryPurpose}
          initialBalance={preferences.purposeBalance}
          initialBrandContext={preferences.brandContext}
          userName={(preferences.displayName || user.displayName || "there").split(" ")[0]}
          onComplete={handleCompleteOnboarding}
        />
      </MotionConfig>
    );
  }

  const isAdmin = Boolean(
    accessStatus?.isAdmin ||
      (user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL)
  );
  const accessLabel = isAdmin
    ? "Admin · Free Gemini"
    : accessStatus?.hasFreeGeminiAccess
    ? "Free Gemini"
    : hasBrowserOpenRouterKey
    ? "OpenRouter BYOK"
    : "Key required";

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F8F9FB] text-[#17191D] flex flex-col md:flex-row">
        <Sidebar
          activeView={activeView}
          onNavigate={navigateTo}
          hasStudioData={Boolean(currentData)}
          isProcessing={isProcessing}
          hasProcessingHistory={hasProcessingHistory}
          savedCount={cloudPosts.length}
          mobileMenuOpen={mobileMenuOpen}
          onToggleMobileMenu={setMobileMenuOpen}
          onNewAnalysis={() => {
            setFormError(null);
            navigateTo("overview");
            setMobileMenuOpen(false);
          }}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
          user={user}
          authReady={authReady}
          authBusy={authBusy}
          isAdmin={isAdmin}
          accessLabel={accessLabel}
          onSignIn={() => handleSignIn()}
          onSignOut={handleSignOut}
        />

        <MountainBackdrop sidebarCollapsed={sidebarCollapsed} />

        <main className="flex-1 min-w-0 relative z-10">
          <AnimatePresence mode="wait">
            {activeView === "overview" && (
              <motion.div
                key="overview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <OverviewView
                  urlInput={urlInput}
                  focusTopic={focusTopic}
                  purposeBalance={purposeBalance}
                  advancedResearch={advancedResearchConfig}
                  error={formError}
                  isProcessing={isProcessing}
                  savedPosts={cloudPosts}
                  onUrlChange={(val) => {
                    setUrlInput(val);
                    if (formError) setFormError(null);
                  }}
                  onFocusTopicChange={setFocusTopic}
                  onPurposeBalanceChange={setPurposeBalance}
                  onAdvancedResearchChange={setAdvancedResearchConfig}
                  onSubmit={handleAnalyze}
                  onOpenSaved={handleOpenSaved}
                  onNavigateLibrary={() => setActiveView("library")}
                />
              </motion.div>
            )}

            {activeView === "processing" && (
              <motion.div
                key="processing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <ProcessingView
                  targetUrl={pipelineUrl || urlInput}
                  focusTopic={pipelineFocus}
                  currentStage={currentStage}
                  failedStage={failedStage}
                  stageLogs={stageLogs}
                  extractionMeta={currentExtraction}
                  error={pipelineError}
                  isProcessing={isProcessing}
                  totalDurationMs={currentDurationMs}
                  onRetry={() => handleAnalyze(pipelineUrl || urlInput, pipelineFocus)}
                  onEditUrl={() => setActiveView("overview")}
                  onOpenWorkspace={() => setActiveView("studio")}
                  hasWorkspaceData={Boolean(currentData)}
                />
              </motion.div>
            )}

            {activeView === "studio" && currentData && (
              <motion.div
                key="studio"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <StudioView
                  url={currentUrl}
                  data={currentData}
                  extractionMeta={currentExtraction}
                  durationMs={currentDurationMs}
                  isSaved={isCurrentSaved}
                  onSave={handleSaveCurrent}
                  onRerun={() => handleAnalyze(currentUrl, pipelineFocus)}
                  onUpdateData={handleUpdateCurrentData}
                  onCopyError={showToast}
                  userEmail={preferences?.defaultRecipientEmail || user.email || null}
                  onSendEmail={handleSendBriefEmail}
                  onRequestSignIn={() => handleSignIn()}
                />
              </motion.div>
            )}

            {activeView === "library" && (
              <motion.div
                key="library"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <LibraryView
                  savedPosts={cloudPosts}
                  isSignedIn={Boolean(user)}
                  isSyncing={isSyncing}
                  unsyncedLocalCount={0}
                  onSyncLocal={() => {}}
                  onOpenPost={handleOpenSaved}
                  onDeletePost={handleDeleteSaved}
                  onNewAnalysis={() => setActiveView("overview")}
                />
              </motion.div>
            )}

            {activeView === "settings" && preferences && (
              <motion.div
                key="settings"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <SettingsView
                  preferences={preferences}
                  providerStatus={providerStatus}
                  accessStatus={accessStatus}
                  onSavePreferences={handleSavePreferences}
                  onOpenRouterKeyChange={setHasBrowserOpenRouterKey}
                  onReplayOnboarding={() => setReplayingOnboarding(true)}
                  onSignOut={handleSignOut}
                />
              </motion.div>
            )}

            {activeView === "admin" && (
              <motion.div
                key="admin"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <AdminView
                  isAdmin={isAdmin}
                  adminEmail={user.email || ADMIN_EMAIL}
                  onBackToIngest={() => navigateTo("overview")}
                  onNotify={showToast}
                  onZohoConfigChanged={() => {
                    void fetchProviderStatus(user);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Subtle status toast */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-md bg-[#17191D] text-white text-[13px] font-medium shadow-sm"
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
