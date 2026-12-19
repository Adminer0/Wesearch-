import { useState, useEffect } from "react";
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  PenLine,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import type {
  AccessStatus,
  AIProvider,
  PrimaryPurpose,
  ProviderConfigStatus,
  UserPreferences,
} from "../types";
import {
  clearOpenRouterKey,
  getStoredOpenRouterKey,
  isOpenRouterKeyRemembered,
  saveOpenRouterKey,
} from "../lib/openrouterKey";

interface SettingsViewProps {
  preferences: UserPreferences;
  providerStatus: ProviderConfigStatus | null;
  accessStatus: AccessStatus | null;
  onSavePreferences: (updates: Partial<UserPreferences>) => Promise<void>;
  onOpenRouterKeyChange: (hasKey: boolean) => void;
  onReplayOnboarding: () => void;
  onSignOut: () => void;
}

const OPENROUTER_PRESETS = [
  "nvidia/nemotron-3.5-super-vl:free",
  "z-ai/glm-latest:free",
  "anthropic/claude-3.5-sonnet",
  "openai/gpt-4o-mini",
  "google/gemini-2.0-flash-001",
  "deepseek/deepseek-chat",
];

export function SettingsView({
  preferences,
  providerStatus,
  accessStatus,
  onSavePreferences,
  onOpenRouterKeyChange,
  onReplayOnboarding,
  onSignOut,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [primaryPurpose, setPrimaryPurpose] = useState<PrimaryPurpose>(preferences.primaryPurpose);
  const [purposeBalance, setPurposeBalance] = useState<number>(preferences.purposeBalance);
  const [brandContext, setBrandContext] = useState(preferences.brandContext);
  const [defaultRecipientEmail, setDefaultRecipientEmail] = useState(
    preferences.defaultRecipientEmail || preferences.email
  );
  const [preferredProvider, setPreferredProvider] = useState<AIProvider>(
    preferences.preferredProvider
  );
  const [openRouterModel, setOpenRouterModel] = useState(preferences.openRouterModel);

  // Browser-only BYOK OpenRouter key state (never persisted to Firestore or server DB)
  const [byokKey, setByokKey] = useState<string>(() => getStoredOpenRouterKey());
  const [showKey, setShowKey] = useState(false);
  const [rememberOnDevice, setRememberOnDevice] = useState<boolean>(() =>
    isOpenRouterKeyRemembered()
  );
  const [hasSavedBrowserKey, setHasSavedBrowserKey] = useState<boolean>(() =>
    Boolean(getStoredOpenRouterKey())
  );
  const [keyNotice, setKeyNotice] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDisplayName(preferences.displayName);
    setPrimaryPurpose(preferences.primaryPurpose);
    setPurposeBalance(preferences.purposeBalance);
    setBrandContext(preferences.brandContext);
    setDefaultRecipientEmail(preferences.defaultRecipientEmail || preferences.email);
    setPreferredProvider(preferences.preferredProvider);
    setOpenRouterModel(preferences.openRouterModel);
  }, [preferences]);

  const handleSaveBrowserKey = () => {
    const trimmed = byokKey.trim();
    if (!trimmed) {
      handleClearBrowserKey();
      return;
    }
    saveOpenRouterKey(trimmed, rememberOnDevice);
    setHasSavedBrowserKey(true);
    onOpenRouterKeyChange(true);
    setKeyNotice(
      rememberOnDevice ? "Saved in this browser (localStorage)." : "Saved for this tab session."
    );
    setTimeout(() => setKeyNotice(null), 2600);
  };

  const handleClearBrowserKey = () => {
    clearOpenRouterKey();
    setByokKey("");
    setHasSavedBrowserKey(false);
    onOpenRouterKeyChange(false);
    setKeyNotice("Removed from this browser.");
    setTimeout(() => setKeyNotice(null), 2200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      // Also persist any edited BYOK OpenRouter key in the browser only
      const trimmedKey = byokKey.trim();
      if (trimmedKey) {
        saveOpenRouterKey(trimmedKey, rememberOnDevice);
        setHasSavedBrowserKey(true);
        onOpenRouterKeyChange(true);
      }
      await onSavePreferences({
        displayName: displayName.trim() || preferences.displayName,
        primaryPurpose,
        purposeBalance,
        brandContext: brandContext.trim(),
        defaultRecipientEmail: defaultRecipientEmail.trim() || preferences.email,
        preferredProvider,
        openRouterModel: openRouterModel.trim() || "anthropic/claude-3.5-sonnet",
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2400);
    } finally {
      setSaving(false);
    }
  };

  const balanceLabel =
    purposeBalance <= 35
      ? "Content Creation"
      : purposeBalance >= 65
      ? "Business Research"
      : "Balanced";

  const geminiStatusLabel =
    accessStatus === null || providerStatus === null
      ? "…"
      : !providerStatus.geminiConfigured
      ? "Server key missing"
      : accessStatus.isAdmin
      ? "Admin access"
      : accessStatus.hasFreeGeminiAccess
      ? "Approved"
      : "Invite-only";

  const geminiStatusColor =
    accessStatus?.hasFreeGeminiAccess && providerStatus?.geminiConfigured
      ? "text-[#16845B]"
      : "text-[#C58A28]";

  const openRouterReady = hasSavedBrowserKey || Boolean(providerStatus?.openRouterConfigured);

  return (
    <div className="max-w-[820px] mx-auto px-5 md:px-10 py-8 md:py-12 space-y-8">
      <div className="pb-6 border-b border-[#E7E9ED] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] md:text-[28px] font-semibold tracking-[-0.025em] text-[#17191D]">
            Settings
          </h1>
          <p className="text-[14px] text-[#727782]">
            Manage your account profile, default analysis focus, and model provider preferences.
          </p>
        </div>

        <button
          type="button"
          onClick={onReplayOnboarding}
          className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Replay onboarding</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Account */}
        <section className="space-y-4">
          <h2 className="text-[13px] font-semibold text-[#17191D]">Account</h2>
          <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-display-name"
                  className="block text-[12.5px] font-medium text-[#454A54]"
                >
                  Display name
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-account-email"
                  className="block text-[12.5px] font-medium text-[#454A54]"
                >
                  Google account
                </label>
                <input
                  id="settings-account-email"
                  type="email"
                  readOnly
                  value={preferences.email}
                  className="w-full h-10 px-3 rounded-md bg-[#F8F9FB] border border-[#E7E9ED] text-[14px] text-[#727782] focus:outline-none cursor-default"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-default-recipient"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Default recipient for emailed briefs
              </label>
              <input
                id="settings-default-recipient"
                type="email"
                maxLength={254}
                value={defaultRecipientEmail}
                onChange={(e) => setDefaultRecipientEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] focus:outline-none"
              />
              <p className="text-[12px] text-[#727782]">
                Email delivery:{" "}
                <span
                  className={
                    providerStatus?.zohoConfigured
                      ? "text-[#16845B] font-medium"
                      : "text-[#C58A28] font-medium"
                  }
                >
                  {providerStatus === null
                    ? "Checking…"
                    : providerStatus.zohoConfigured
                    ? "Configured on server"
                    : "Pending server configuration"}
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Analysis Defaults */}
        <section className="space-y-4">
          <h2 className="text-[13px] font-semibold text-[#17191D]">Analysis defaults</h2>
          <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPrimaryPurpose("content");
                  setPurposeBalance(20);
                }}
                className={`p-3.5 rounded-md border text-left transition-all cursor-pointer flex items-center gap-3 ${
                  primaryPurpose === "content"
                    ? "border-[#2563EB] bg-[#F8FAFF]"
                    : "border-[#E7E9ED] hover:bg-[#F8F9FB]"
                }`}
              >
                <PenLine
                  className={`w-4 h-4 shrink-0 ${
                    primaryPurpose === "content" ? "text-[#2563EB]" : "text-[#727782]"
                  }`}
                />
                <div>
                  <p className="text-[13.5px] font-medium text-[#17191D]">Content creation</p>
                  <p className="text-[12px] text-[#727782]">Carousels, captions, Reels</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryPurpose("research");
                  setPurposeBalance(80);
                }}
                className={`p-3.5 rounded-md border text-left transition-all cursor-pointer flex items-center gap-3 ${
                  primaryPurpose === "research"
                    ? "border-[#16845B] bg-[#F4FBF7]"
                    : "border-[#E7E9ED] hover:bg-[#F8F9FB]"
                }`}
              >
                <Search
                  className={`w-4 h-4 shrink-0 ${
                    primaryPurpose === "research" ? "text-[#16845B]" : "text-[#727782]"
                  }`}
                />
                <div>
                  <p className="text-[13.5px] font-medium text-[#17191D]">Business research</p>
                  <p className="text-[12px] text-[#727782]">Deep web-enriched briefs</p>
                </div>
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="settings-purpose-slider" className="font-medium text-[#454A54]">
                  Default purpose slider
                </label>
                <span className="font-mono text-[12px] text-[#2563EB] tabular-nums">
                  {balanceLabel} · {purposeBalance}/100
                </span>
              </div>
              <input
                id="settings-purpose-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                value={purposeBalance}
                onChange={(e) => setPurposeBalance(Number(e.target.value))}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11.5px] text-[#727782]">
                <span>0 · Content Creation</span>
                <span>50 · Balanced</span>
                <span>100 · Business Research</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-brand-context"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Brand or research context
              </label>
              <textarea
                id="settings-brand-context"
                rows={3}
                maxLength={500}
                value={brandContext}
                onChange={(e) => setBrandContext(e.target.value)}
                placeholder="Describe your brand voice, audience, or what business signals matter most."
                className="w-full p-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none resize-none"
              />
            </div>
          </div>
        </section>

        {/* Model Provider + BYOK OpenRouter key */}
        <section className="space-y-4">
          <h2 className="text-[13px] font-semibold text-[#17191D]">Model provider</h2>
          <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPreferredProvider("gemini")}
                className={`p-3.5 rounded-md border text-left transition-all cursor-pointer space-y-1 ${
                  preferredProvider === "gemini"
                    ? "border-[#2563EB] bg-[#F8FAFF]"
                    : "border-[#E7E9ED] hover:bg-[#F8F9FB]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[#17191D]">
                    Gemini 3.5 (default)
                  </span>
                  <span className={`text-[11.5px] font-mono ${geminiStatusColor}`}>
                    {geminiStatusLabel}
                  </span>
                </div>
                <p className="text-[12px] text-[#727782]">
                  Fast structured extraction. Free access is managed by the workspace admin.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPreferredProvider("openrouter")}
                className={`p-3.5 rounded-md border text-left transition-all cursor-pointer space-y-1 ${
                  preferredProvider === "openrouter"
                    ? "border-[#2563EB] bg-[#F8FAFF]"
                    : "border-[#E7E9ED] hover:bg-[#F8F9FB]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[#17191D]">
                    OpenRouter (BYOK)
                  </span>
                  <span
                    className={`text-[11.5px] font-mono ${
                      openRouterReady ? "text-[#16845B]" : "text-[#C58A28]"
                    }`}
                  >
                    {hasSavedBrowserKey
                      ? "Key saved locally"
                      : providerStatus?.openRouterConfigured
                      ? "Server ready"
                      : "Add your key"}
                  </span>
                </div>
                <p className="text-[12px] text-[#727782]">
                  Bring your own OpenRouter key to run any supported model slug directly.
                </p>
              </button>
            </div>

            {accessStatus && !accessStatus.hasFreeGeminiAccess && !hasSavedBrowserKey && (
              <div className="px-3.5 py-2.5 rounded-md bg-[#FFFBEB] border border-[#F5E0A3] text-[12.5px] text-[#8A5A10]">
                Free Gemini 3.5 access is invite-only on this public app. Select{" "}
                <strong>OpenRouter (BYOK)</strong> below and paste your own API key to start
                analyzing websites right away.
              </div>
            )}

            {/* OpenRouter BYOK Key & Model Controls */}
            <div className="pt-4 border-t border-[#E7E9ED] space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#727782]" />
                <h3 className="text-[13px] font-medium text-[#17191D]">
                  Your OpenRouter API key (browser-only)
                </h3>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <label htmlFor="settings-openrouter-key" className="sr-only">
                      OpenRouter API key
                    </label>
                    <input
                      id="settings-openrouter-key"
                      type={showKey ? "text" : "password"}
                      autoComplete="off"
                      spellCheck={false}
                      value={byokKey}
                      onChange={(e) => setByokKey(e.target.value)}
                      placeholder="sk-or-v1-..."
                      className="w-full h-10 pl-3 pr-10 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? "Hide API key" : "Show API key"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#727782] hover:text-[#17191D] cursor-pointer p-1"
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveBrowserKey}
                      className="h-10 px-4 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] cursor-pointer whitespace-nowrap"
                    >
                      Save key
                    </button>
                    {hasSavedBrowserKey && (
                      <button
                        type="button"
                        onClick={handleClearBrowserKey}
                        aria-label="Remove saved OpenRouter key"
                        title="Remove saved key"
                        className="h-10 w-10 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#FDF2F2] hover:border-[#F5D0D0] hover:text-[#D34C4C] flex items-center justify-center text-[#727782] cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[12.5px] text-[#454A54] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberOnDevice}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRememberOnDevice(checked);
                        if (hasSavedBrowserKey && byokKey.trim()) {
                          saveOpenRouterKey(byokKey.trim(), checked);
                          setKeyNotice(
                            checked
                              ? "Key moved to local device storage."
                              : "Key moved to this tab session only."
                          );
                          setTimeout(() => setKeyNotice(null), 2400);
                        }
                      }}
                      className="rounded border-[#D6DAE2] accent-[#2563EB]"
                    />
                    <span>Remember on this device</span>
                  </label>

                  {keyNotice && (
                    <span className="text-[12px] text-[#16845B] font-medium">{keyNotice}</span>
                  )}
                </div>

                <p className="text-[12px] leading-relaxed text-[#727782]">
                  Stored exclusively in your browser ({rememberOnDevice ? "localStorage" : "sessionStorage"}
                  ) and forwarded only for your requests. Never saved to the database, logs, or
                  shared with other users.
                </p>
              </div>

              {/* OpenRouter Model slug selector */}
              <div className="space-y-2.5 pt-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-openrouter-model"
                    className="block text-[12.5px] font-medium text-[#454A54]"
                  >
                    OpenRouter model slug
                  </label>
                  <input
                    id="settings-openrouter-model"
                    type="text"
                    maxLength={120}
                    value={openRouterModel}
                    onChange={(e) => setOpenRouterModel(e.target.value)}
                    placeholder="anthropic/claude-3.5-sonnet"
                    className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {OPENROUTER_PRESETS.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => setOpenRouterModel(slug)}
                      className={`h-7 px-2.5 rounded-md border text-[11.5px] font-mono transition-colors cursor-pointer ${
                        openRouterModel === slug
                          ? "border-[#2563EB] bg-[#F8FAFF] text-[#2563EB]"
                          : "border-[#E7E9ED] bg-[#F8F9FB] text-[#454A54] hover:border-[#D6DAE2]"
                      }`}
                    >
                      {slug}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#E7E9ED]">
          <button
            type="button"
            onClick={onSignOut}
            className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#FDF2F2] hover:border-[#F5D0D0] hover:text-[#D34C4C] text-[13px] font-medium text-[#454A54] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>

          <div className="flex items-center gap-3">
            {savedNotice && (
              <span className="text-[13px] text-[#16845B] inline-flex items-center gap-1 font-medium">
                <Check className="w-4 h-4" />
                Saved
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13.5px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save preferences</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
