import { useState, useEffect, useCallback } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Plus,
  Send,
  Shield,
  Trash2,
} from "lucide-react";
import type { AdminZohoStatus, EmailTransport, GeminiAllowlistEntry } from "../types";
import {
  ADMIN_EMAIL,
  DEFAULT_ZOHO_API_URL,
  DEFAULT_ZOHO_SMTP_HOST,
  DEFAULT_ZOHO_SMTP_PORT,
  DEFAULT_ZOHO_SMTP_USER,
  deleteAdminZohoConfig,
  deleteGeminiAllowlistEntry,
  loadAdminZohoConfig,
  loadGeminiAllowlist,
  saveAdminZohoConfig,
  updateGeminiAllowlistStatus,
  upsertGeminiAllowlistEntry,
} from "../lib/analyses";
import { getCurrentIdToken } from "../lib/firebase";

interface AdminViewProps {
  isAdmin: boolean;
  adminEmail: string;
  onBackToIngest: () => void;
  onNotify: (msg: string) => void;
  onZohoConfigChanged: () => void;
}

const ZOHO_REGIONS = [
  { label: "India (.in)", url: "https://api.zeptomail.in/v1.1/email", smtp: "smtp.zeptomail.in" },
  { label: "US / Global (.com)", url: "https://api.zeptomail.com/v1.1/email", smtp: "smtp.zeptomail.com" },
  { label: "Europe (.eu)", url: "https://api.zeptomail.eu/v1.1/email", smtp: "smtp.zeptomail.eu" },
  { label: "Australia (.com.au)", url: "https://api.zeptomail.com.au/v1.1/email", smtp: "smtp.zeptomail.com.au" },
];

export function AdminView({
  isAdmin,
  adminEmail,
  onBackToIngest,
  onNotify,
  onZohoConfigChanged,
}: AdminViewProps) {
  // Gemini Allowlist state
  const [entries, setEntries] = useState<GeminiAllowlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [emailInput, setEmailInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Zoho CPaaS SMTP / API configuration state
  const [zohoStatus, setZohoStatus] = useState<AdminZohoStatus | null>(null);
  const [zohoLoading, setZohoLoading] = useState(true);
  const [transport, setTransport] = useState<EmailTransport>("smtp");
  const [smtpHost, setSmtpHost] = useState(DEFAULT_ZOHO_SMTP_HOST);
  const [smtpPort, setSmtpPort] = useState<number>(DEFAULT_ZOHO_SMTP_PORT);
  const [smtpUser, setSmtpUser] = useState(DEFAULT_ZOHO_SMTP_USER);
  const [zohoApiKey, setZohoApiKey] = useState("");
  const [showZohoKey, setShowZohoKey] = useState(false);
  const [zohoFromEmail, setZohoFromEmail] = useState("");
  const [zohoFromName, setZohoFromName] = useState("SocialPulse AI");
  const [zohoApiUrl, setZohoApiUrl] = useState(DEFAULT_ZOHO_API_URL);
  const [zohoTestEmail, setZohoTestEmail] = useState(adminEmail || ADMIN_EMAIL);
  const [zohoSaving, setZohoSaving] = useState(false);
  const [zohoTesting, setZohoTesting] = useState(false);
  const [zohoClearing, setZohoClearing] = useState(false);
  const [zohoError, setZohoError] = useState<string | null>(null);
  const [zohoSavedOk, setZohoSavedOk] = useState(false);
  const [zohoTestResult, setZohoTestResult] = useState<string | null>(null);

  const fetchAllAdminData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      setZohoLoading(false);
      return;
    }
    setLoading(true);
    setZohoLoading(true);
    setError(null);
    setZohoError(null);

    try {
      const list = await loadGeminiAllowlist();
      setEntries(list);
    } catch (err: any) {
      setError(err?.message || "Could not load the Gemini access allowlist.");
    } finally {
      setLoading(false);
    }

    try {
      const [cloudZoho, idToken] = await Promise.all([
        loadAdminZohoConfig().catch(() => null),
        getCurrentIdToken(),
      ]);

      if (cloudZoho) {
        setTransport(cloudZoho.transport || "smtp");
        setSmtpHost(cloudZoho.smtpHost || DEFAULT_ZOHO_SMTP_HOST);
        setSmtpPort(cloudZoho.smtpPort || DEFAULT_ZOHO_SMTP_PORT);
        setSmtpUser(cloudZoho.smtpUser || DEFAULT_ZOHO_SMTP_USER);
        setZohoApiKey(cloudZoho.apiKey);
        setZohoFromEmail(cloudZoho.fromEmail);
        setZohoFromName(cloudZoho.fromName || "SocialPulse AI");
        setZohoApiUrl(cloudZoho.apiUrl || DEFAULT_ZOHO_API_URL);
      }

      if (idToken) {
        const res = await fetch("/api/admin/zoho-config", {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (res.ok) {
          const status: AdminZohoStatus = await res.json();
          setZohoStatus(status);
          if (!cloudZoho && status.configured) {
            setTransport(status.transport || "smtp");
            setSmtpHost(status.smtpHost || DEFAULT_ZOHO_SMTP_HOST);
            setSmtpPort(status.smtpPort || DEFAULT_ZOHO_SMTP_PORT);
            setSmtpUser(status.smtpUser || DEFAULT_ZOHO_SMTP_USER);
            setZohoFromEmail(status.fromEmail || "");
            setZohoFromName(status.fromName || "SocialPulse AI");
            setZohoApiUrl(status.apiUrl || DEFAULT_ZOHO_API_URL);
          }
        }
      }
    } catch (err: any) {
      setZohoError(err?.message || "Could not load transactional email settings.");
    } finally {
      setZohoLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void fetchAllAdminData();
  }, [fetchAllAdminData]);

  if (!isAdmin) {
    return (
      <div className="max-w-[640px] mx-auto px-5 md:px-10 py-16">
        <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-7 space-y-4">
          <div className="w-9 h-9 rounded-md bg-[#F8F9FB] border border-[#E7E9ED] flex items-center justify-center text-[#727782]">
            <Shield className="w-4 h-4" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#17191D]">
              Access restricted
            </h1>
            <p className="text-[14px] text-[#727782] leading-relaxed">
              Only the workspace administrator can manage free Gemini 3.5 model access and Zoho
              CPaaS email settings. You can still run analyses with your own OpenRouter key in
              Settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToIngest}
            className="h-9 px-4 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to workspace</span>
          </button>
        </div>
      </div>
    );
  }

  // ---- Allowlist Handlers ----
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setError("Enter a valid Google account email address.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const saved = await upsertGeminiAllowlistEntry({
        email: cleaned,
        note: noteInput,
        enabled: true,
        adminEmail: adminEmail || ADMIN_EMAIL,
      });
      setEntries((prev) => {
        const rest = prev.filter((item) => item.emailKey !== saved.emailKey);
        return [saved, ...rest];
      });
      setEmailInput("");
      setNoteInput("");
      onNotify(`Granted free Gemini access to ${saved.email}`);
    } catch (err: any) {
      setError(err?.message || "Could not save allowlist entry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (entry: GeminiAllowlistEntry) => {
    setBusyKey(entry.emailKey);
    setError(null);
    const nextEnabled = !entry.enabled;
    try {
      await updateGeminiAllowlistStatus({
        emailKey: entry.emailKey,
        enabled: nextEnabled,
        note: entry.note,
        adminEmail: adminEmail || ADMIN_EMAIL,
      });
      setEntries((prev) =>
        prev.map((item) =>
          item.emailKey === entry.emailKey
            ? { ...item, enabled: nextEnabled, updatedAtIso: new Date().toISOString() }
            : item
        )
      );
      onNotify(
        nextEnabled
          ? `Re-enabled Gemini access for ${entry.email}`
          : `Paused Gemini access for ${entry.email}`
      );
    } catch (err: any) {
      setError(err?.message || "Could not update entry status.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (entry: GeminiAllowlistEntry) => {
    setBusyKey(entry.emailKey);
    setError(null);
    try {
      await deleteGeminiAllowlistEntry(entry.emailKey);
      setEntries((prev) => prev.filter((item) => item.emailKey !== entry.emailKey));
      onNotify(`Removed ${entry.email} from allowlist`);
    } catch (err: any) {
      setError(err?.message || "Could not remove allowlist entry.");
    } finally {
      setBusyKey(null);
    }
  };

  // ---- Zoho CPaaS SMTP / API Handlers ----
  const handleSaveZoho = async (e: React.FormEvent) => {
    e.preventDefault();
    setZohoSaving(true);
    setZohoError(null);
    setZohoSavedOk(false);
    setZohoTestResult(null);

    try {
      const idToken = await getCurrentIdToken();
      if (!idToken) {
        throw new Error("Please sign in again to save email settings.");
      }

      const res = await fetch("/api/admin/zoho-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          transport,
          smtpHost,
          smtpPort,
          smtpUser,
          apiKey: zohoApiKey,
          fromEmail: zohoFromEmail,
          fromName: zohoFromName,
          apiUrl: zohoApiUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `Server rejected email settings (${res.status}).`);
      }

      await saveAdminZohoConfig({
        transport: json.transport || transport,
        smtpHost: json.smtpHost || smtpHost,
        smtpPort: json.smtpPort || smtpPort,
        smtpUser: json.smtpUser || smtpUser,
        apiKey: zohoApiKey,
        fromEmail: zohoFromEmail,
        fromName: zohoFromName,
        apiUrl: json.apiUrl || zohoApiUrl,
        adminEmail: adminEmail || ADMIN_EMAIL,
      });

      setZohoStatus(json as AdminZohoStatus);
      setZohoApiUrl(json.apiUrl || zohoApiUrl);
      setSmtpHost(json.smtpHost || smtpHost);
      setZohoSavedOk(true);
      onZohoConfigChanged();
      onNotify(`Zoho CPaaS ${transport.toUpperCase()} settings saved & active`);
      setTimeout(() => setZohoSavedOk(false), 3000);
    } catch (err: any) {
      setZohoError(err?.message || "Could not save transactional email settings.");
    } finally {
      setZohoSaving(false);
    }
  };

  const handleTestZoho = async () => {
    setZohoTesting(true);
    setZohoError(null);
    setZohoTestResult(null);
    try {
      const idToken = await getCurrentIdToken();
      if (!idToken) {
        throw new Error("Please sign in again.");
      }
      const res = await fetch("/api/admin/zoho-test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          to: zohoTestEmail.trim() || adminEmail || ADMIN_EMAIL,
          transport,
          smtpHost,
          smtpPort,
          smtpUser,
          apiKey: zohoApiKey,
          fromEmail: zohoFromEmail,
          fromName: zohoFromName,
          apiUrl: zohoApiUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `Test email failed (${res.status}).`);
      }
      setZohoTestResult(`Test email sent to ${json.to} via ${String(json.transport || transport).toUpperCase()}.`);
      onNotify(`Test email sent to ${json.to}`);
    } catch (err: any) {
      setZohoError(err?.message || "Could not send test email.");
    } finally {
      setZohoTesting(false);
    }
  };

  const handleClearZoho = async () => {
    setZohoClearing(true);
    setZohoError(null);
    setZohoTestResult(null);
    try {
      await deleteAdminZohoConfig();
      const idToken = await getCurrentIdToken();
      if (idToken) {
        await fetch("/api/admin/zoho-config", {
          method: "DELETE",
          headers: { Authorization: `Bearer ${idToken}` },
        });
      }
      setTransport("smtp");
      setSmtpHost(DEFAULT_ZOHO_SMTP_HOST);
      setSmtpPort(DEFAULT_ZOHO_SMTP_PORT);
      setSmtpUser(DEFAULT_ZOHO_SMTP_USER);
      setZohoApiKey("");
      setZohoFromEmail("");
      setZohoFromName("SocialPulse AI");
      setZohoApiUrl(DEFAULT_ZOHO_API_URL);
      setZohoStatus({
        configured: false,
        source: "none",
        transport: "smtp",
        fromEmail: "",
        fromName: "SocialPulse AI",
        apiUrl: DEFAULT_ZOHO_API_URL,
        smtpHost: DEFAULT_ZOHO_SMTP_HOST,
        smtpPort: DEFAULT_ZOHO_SMTP_PORT,
        smtpUser: DEFAULT_ZOHO_SMTP_USER,
        keyHint: "",
      });
      onZohoConfigChanged();
      onNotify("Cleared saved Zoho CPaaS credentials");
    } catch (err: any) {
      setZohoError(err?.message || "Could not clear Zoho CPaaS configuration.");
    } finally {
      setZohoClearing(false);
    }
  };

  const zohoStatusLabel = zohoLoading
    ? "Checking…"
    : zohoStatus?.configured
    ? `${zohoStatus.transport.toUpperCase()} active (${
        zohoStatus.source === "admin" ? "Admin" : "Server Secret"
      }${zohoStatus.keyHint ? ` · ${zohoStatus.keyHint}` : ""})`
    : "Not configured";

  return (
    <div className="max-w-[900px] mx-auto px-5 md:px-10 py-8 md:py-12 space-y-12">
      {/* Header */}
      <div className="pb-6 border-b border-[#E7E9ED] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-[24px] md:text-[28px] font-semibold tracking-[-0.025em] text-[#17191D]">
            Admin controls
          </h1>
          <p className="text-[14px] text-[#727782] max-w-[62ch]">
            Manage who has access to the default free Gemini 3.5 model and configure Zoho CPaaS SMTP
            credentials for transactional emails.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToIngest}
          className="h-9 px-3.5 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Workspace</span>
        </button>
      </div>

      {/* Section 1: Gemini 3.5 Access Allowlist */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#17191D]">
              Gemini 3.5 access
            </h2>
            <p className="text-[13px] text-[#727782] mt-0.5">
              Approved verified Google accounts can use the default free Gemini 3.5 model. Everyone
              else can bring their own OpenRouter key in Settings.
            </p>
          </div>
          <span className="text-[12px] font-mono text-[#727782] tabular-nums">
            {entries.filter((e) => e.enabled).length + 1} active
          </span>
        </div>

        <form
          onSubmit={handleAdd}
          className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 space-y-1.5">
              <label
                htmlFor="admin-allow-email"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Google account email
              </label>
              <input
                id="admin-allow-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="teammate@gmail.com"
                className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="admin-allow-note"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Note (optional)
              </label>
              <input
                id="admin-allow-note"
                type="text"
                maxLength={240}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="e.g. Early tester"
                className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Add</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3 py-2 rounded-md bg-[#FDF2F2] border border-[#F5D0D0] text-[#D34C4C] text-[13px]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </form>

        <div className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E9ED] text-[12px] text-[#727782]">
                  <th className="py-2.5 px-4 font-medium">Email</th>
                  <th className="py-2.5 px-4 font-medium">Note</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9ED] text-[13.5px]">
                <tr className="bg-[#FAFBFC]">
                  <td className="py-3 px-4 font-mono text-[12.5px] text-[#17191D]">
                    {ADMIN_EMAIL}
                  </td>
                  <td className="py-3 px-4 text-[#727782]">Workspace admin (always enabled)</td>
                  <td className="py-3 px-4">
                    <span className="text-[12px] font-mono text-[#16845B]">Admin</span>
                  </td>
                  <td className="py-3 px-4 text-right text-[12px] text-[#8B909B]">Permanent</td>
                </tr>

                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-[#727782]">
                      <span className="inline-flex items-center gap-2 text-[13px]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading allowlist…
                      </span>
                    </td>
                  </tr>
                ) : entries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-[13px] text-[#727782]">
                      No additional accounts added yet. Add an email above to grant free Gemini 3.5
                      access.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry) => {
                    const isBusy = busyKey === entry.emailKey;
                    return (
                      <tr key={entry.emailKey} className="hover:bg-[#F8F9FB] transition-colors">
                        <td className="py-3 px-4 font-mono text-[12.5px] text-[#17191D]">
                          {entry.email}
                        </td>
                        <td className="py-3 px-4 text-[#5C626E] max-w-[260px] truncate">
                          {entry.note || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[12px] font-mono ${
                              entry.enabled ? "text-[#16845B]" : "text-[#727782]"
                            }`}
                          >
                            {entry.enabled ? "Enabled" : "Paused"}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggle(entry)}
                              className="h-8 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[12px] font-medium text-[#17191D] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              {entry.enabled ? "Pause" : "Enable"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(entry)}
                              aria-label={`Remove ${entry.email}`}
                              title="Remove account"
                              className="h-8 w-8 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#FDF2F2] hover:border-[#F5D0D0] hover:text-[#D34C4C] flex items-center justify-center text-[#727782] disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 2: Zoho CPaaS SMTP / API Transactional Email */}
      <section className="pt-8 border-t border-[#E7E9ED] space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#17191D] inline-flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#727782]" />
              <span>Transactional email (Zoho CPaaS)</span>
            </h2>
            <p className="text-[13px] text-[#727782]">
              Pre-configured for <span className="font-mono text-[12px]">smtp.zeptomail.in</span>{" "}
              (<span className="font-mono text-[12px]">@nebulium.in</span>). Stored strictly in{" "}
              <code className="font-mono text-[12px]">adminConfig/zoho</code> for{" "}
              <span className="font-mono text-[12px]">{ADMIN_EMAIL}</span>.
            </p>
          </div>
          <span
            className={`text-[12px] font-mono ${
              zohoStatus?.configured ? "text-[#16845B]" : "text-[#C58A28]"
            }`}
          >
            {zohoStatusLabel}
          </span>
        </div>

        <form
          onSubmit={handleSaveZoho}
          className="bg-[#FFFFFF] border border-[#E7E9ED] rounded-lg p-5 space-y-5"
        >
          {/* Transport toggle: SMTP vs HTTPS API */}
          <div className="space-y-2">
            <p className="text-[12.5px] font-medium text-[#454A54]">Delivery method</p>
            <div className="inline-flex p-0.5 rounded-md bg-[#F4F5F8] border border-[#E7E9ED]">
              <button
                type="button"
                onClick={() => setTransport("smtp")}
                className={`h-8 px-3.5 rounded-[5px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                  transport === "smtp"
                    ? "bg-[#FFFFFF] text-[#17191D] shadow-xs"
                    : "text-[#5C626E] hover:text-[#17191D]"
                }`}
              >
                SMTP (Recommended)
              </button>
              <button
                type="button"
                onClick={() => setTransport("api")}
                className={`h-8 px-3.5 rounded-[5px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                  transport === "api"
                    ? "bg-[#FFFFFF] text-[#17191D] shadow-xs"
                    : "text-[#5C626E] hover:text-[#17191D]"
                }`}
              >
                HTTPS API
              </button>
            </div>
          </div>

          {/* Region presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-[#727782] mr-1">Region:</span>
            {ZOHO_REGIONS.map((region) => {
              const selected =
                transport === "smtp" ? smtpHost === region.smtp : zohoApiUrl === region.url;
              return (
                <button
                  key={region.url}
                  type="button"
                  onClick={() => {
                    setSmtpHost(region.smtp);
                    setZohoApiUrl(region.url);
                  }}
                  className={`h-7 px-2.5 rounded-md border text-[11.5px] transition-colors cursor-pointer ${
                    selected
                      ? "border-[#2563EB] bg-[#F8FAFF] text-[#2563EB] font-medium"
                      : "border-[#E7E9ED] bg-[#F8F9FB] text-[#454A54] hover:border-[#D6DAE2]"
                  }`}
                >
                  {region.label}
                </button>
              );
            })}
          </div>

          {transport === "smtp" ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-5 space-y-1.5">
                <label
                  htmlFor="admin-smtp-host"
                  className="block text-[12.5px] font-medium text-[#454A54]"
                >
                  SMTP server
                </label>
                <input
                  id="admin-smtp-host"
                  type="text"
                  required
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.zeptomail.in"
                  className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3 space-y-1.5">
                <label
                  htmlFor="admin-smtp-port"
                  className="block text-[12.5px] font-medium text-[#454A54]"
                >
                  Port / TLS
                </label>
                <select
                  id="admin-smtp-port"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none cursor-pointer"
                >
                  <option value={587}>587 (TLS)</option>
                  <option value={465}>465 (SSL)</option>
                  <option value={2525}>2525 (TLS)</option>
                </select>
              </div>

              <div className="sm:col-span-4 space-y-1.5">
                <label
                  htmlFor="admin-smtp-user"
                  className="block text-[12.5px] font-medium text-[#454A54]"
                >
                  Username
                </label>
                <input
                  id="admin-smtp-user"
                  type="text"
                  required
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="emailapikey"
                  className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="admin-zoho-api-url"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Zoho CPaaS / ZeptoMail endpoint URL
              </label>
              <input
                id="admin-zoho-api-url"
                type="url"
                required
                maxLength={300}
                value={zohoApiUrl}
                onChange={(e) => setZohoApiUrl(e.target.value)}
                placeholder="https://api.zeptomail.in/v1.1/email"
                className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none"
              />
            </div>
          )}

          {/* Password / Token */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-zoho-key"
              className="block text-[12.5px] font-medium text-[#454A54]"
            >
              {transport === "smtp" ? "SMTP Password (Password 1)" : "Send Mail Token / API key"}
            </label>
            <div className="relative">
              <input
                id="admin-zoho-key"
                type={showZohoKey ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                required
                value={zohoApiKey}
                onChange={(e) => setZohoApiKey(e.target.value)}
                placeholder={
                  transport === "smtp"
                    ? "Paste Password 1 from Zoho CPaaS SMTP/API tab"
                    : "Paste token with or without Zoho-enczapikey prefix"
                }
                className="w-full h-10 pl-3 pr-10 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[13.5px] font-mono text-[#17191D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowZohoKey((v) => !v)}
                aria-label={showZohoKey ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#727782] hover:text-[#17191D] cursor-pointer p-1"
              >
                {showZohoKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Sender details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-zoho-from-email"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Sender address (From email)
              </label>
              <input
                id="admin-zoho-from-email"
                type="email"
                required
                maxLength={254}
                value={zohoFromEmail}
                onChange={(e) => setZohoFromEmail(e.target.value)}
                placeholder="noreply@nebulium.in"
                className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-zoho-from-name"
                className="block text-[12.5px] font-medium text-[#454A54]"
              >
                Sender display name
              </label>
              <input
                id="admin-zoho-from-name"
                type="text"
                required
                maxLength={120}
                value={zohoFromName}
                onChange={(e) => setZohoFromName(e.target.value)}
                placeholder="SocialPulse AI"
                className="w-full h-10 px-3 rounded-md bg-[#FFFFFF] border border-[#E7E9ED] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 text-[14px] text-[#17191D] focus:outline-none"
              />
            </div>
          </div>

          {zohoError && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3 py-2 rounded-md bg-[#FDF2F2] border border-[#F5D0D0] text-[#D34C4C] text-[13px]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{zohoError}</span>
            </div>
          )}

          {zohoTestResult && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-[#F4FBF7] border border-[#C6EBD7] text-[#16845B] text-[13px]">
              <Check className="w-4 h-4 shrink-0" />
              <span>{zohoTestResult}</span>
            </div>
          )}

          {/* Save & clear bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E7E9ED]">
            <div className="flex flex-wrap items-center gap-2">
              {zohoStatus?.source === "admin" && (
                <button
                  type="button"
                  disabled={zohoClearing}
                  onClick={handleClearZoho}
                  className="h-9 px-3 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#FDF2F2] hover:border-[#F5D0D0] hover:text-[#D34C4C] text-[12.5px] font-medium text-[#5C626E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
              {zohoSavedOk && (
                <span className="text-[13px] text-[#16845B] inline-flex items-center gap-1 font-medium">
                  <Check className="w-4 h-4" />
                  Saved
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={zohoSaving}
              className="h-10 px-5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13.5px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              {zohoSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save {transport.toUpperCase()} settings</span>
            </button>
          </div>

          {/* Send test email row */}
          <div className="pt-4 border-t border-[#EFF1F4] flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 min-w-0 space-y-1.5">
              <label
                htmlFor="admin-zoho-test-recipient"
                className="block text-[12px] font-medium text-[#727782]"
              >
                Send a quick test email
              </label>
              <input
                id="admin-zoho-test-recipient"
                type="email"
                value={zohoTestEmail}
                onChange={(e) => setZohoTestEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full h-9 px-3 rounded-md bg-[#F8F9FB] border border-[#E7E9ED] focus:bg-[#FFFFFF] focus:border-[#2563EB] text-[13.5px] text-[#17191D] focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={zohoTesting || !zohoFromEmail.trim()}
              onClick={handleTestZoho}
              className="h-9 px-4 rounded-md border border-[#E7E9ED] bg-[#FFFFFF] hover:bg-[#F8F9FB] text-[13px] font-medium text-[#17191D] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {zohoTesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send test</span>
            </button>
          </div>

          <p className="text-[12px] leading-relaxed text-[#727782]">
            Saved settings persist in your admin-only Firestore record and activate immediately on
            the server. For zero-cold-start SMTP delivery to all users before an admin signs in, you
            can also set <code className="font-mono text-[11.5px]">ZOHO_SMTP_HOST</code>,{" "}
            <code className="font-mono text-[11.5px]">ZOHO_SMTP_PORT</code>,{" "}
            <code className="font-mono text-[11.5px]">ZOHO_SMTP_USER</code>,{" "}
            <code className="font-mono text-[11.5px]">ZOHO_SMTP_PASS</code>, and{" "}
            <code className="font-mono text-[11.5px]">ZOHO_CPAAS_FROM_EMAIL</code> in{" "}
            <strong>Settings &gt; Secrets</strong>.
          </p>
        </form>
      </section>
    </div>
  );
}
