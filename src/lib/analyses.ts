import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type {
  AdminZohoConfig,
  AnalysisData,
  ExtractionMeta,
  GeminiAllowlistEntry,
  ResearchBrief,
  SavedPost,
  UserPreferences,
} from "../types";

export const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-3.5-sonnet";
export const ADMIN_EMAIL = "mishiva2021@gmail.com";

export function emailToDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, "_AT_")
    .replace(/\./g, "_DOT_")
    .replace(/\+/g, "_PLUS_");
}

function clampStr(value: unknown, maxLen: number): string {
  return String(value ?? "").slice(0, maxLen);
}

function clampBalance(value: unknown, fallback = 25): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function sanitizeHttpUrl(raw: unknown, maxLen: number, allowEmpty = false): string {
  const str = String(raw ?? "").trim();
  if (!str) return allowEmpty ? "" : "https://idk.social";
  if (/^https?:\/\//i.test(str)) {
    return str.slice(0, maxLen);
  }
  return allowEmpty ? "" : `https://${str}`.slice(0, maxLen);
}

export function sanitizeAnalysisId(rawId: string): string {
  const cleaned = String(rawId || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  return cleaned || `brief_${Date.now()}`;
}

export function sanitizeResearchBrief(brief?: ResearchBrief | null): ResearchBrief | null {
  if (!brief || typeof brief !== "object") return null;
  return {
    executiveBrief: clampStr(brief.executiveBrief, 4000),
    targetAudience: clampStr(brief.targetAudience, 2000),
    valueProposition: clampStr(brief.valueProposition, 2000),
    businessModel: clampStr(brief.businessModel, 2000),
    competitiveAngles: Array.isArray(brief.competitiveAngles)
      ? brief.competitiveAngles.slice(0, 12).map((s) => clampStr(s, 500))
      : [],
    opportunities: Array.isArray(brief.opportunities)
      ? brief.opportunities.slice(0, 12).map((s) => clampStr(s, 500))
      : [],
    risks: Array.isArray(brief.risks)
      ? brief.risks.slice(0, 12).map((s) => clampStr(s, 500))
      : [],
  };
}

export function sanitizeAnalysisData(input: AnalysisData): AnalysisData {
  const base: AnalysisData = {
    siteTitle: clampStr(input.siteTitle, 240),
    summary: clampStr(input.summary, 8000),
    keyTakeaways: Array.isArray(input.keyTakeaways)
      ? input.keyTakeaways.slice(0, 20).map((t) => clampStr(t, 500))
      : [],
    instagramCarousel: Array.isArray(input.instagramCarousel)
      ? input.instagramCarousel.slice(0, 20).map((s, idx) => ({
          slideNumber: Number.isFinite(Number(s?.slideNumber)) ? Number(s.slideNumber) : idx + 1,
          title: clampStr(s?.title, 300),
          content: clampStr(s?.content, 2000),
        }))
      : [],
    instagramCaption: {
      hook: clampStr(input.instagramCaption?.hook, 1500),
      body: clampStr(input.instagramCaption?.body, 5000),
      cta: clampStr(input.instagramCaption?.cta, 1500),
    },
    reelsScript: {
      visuals: clampStr(input.reelsScript?.visuals, 4000),
      hook: clampStr(input.reelsScript?.hook, 1500),
      script: clampStr(input.reelsScript?.script, 8000),
      audio: clampStr(input.reelsScript?.audio, 1500),
    },
    hashtags: Array.isArray(input.hashtags)
      ? input.hashtags.slice(0, 50).map((h) => clampStr(h, 500))
      : [],
  };

  if (input.purposeMode === "content" || input.purposeMode === "balanced" || input.purposeMode === "research") {
    base.purposeMode = input.purposeMode;
  }
  if (typeof input.purposeBalance === "number" && Number.isFinite(input.purposeBalance)) {
    base.purposeBalance = clampBalance(input.purposeBalance);
  }
  if (input.researchBrief !== undefined) {
    base.researchBrief = sanitizeResearchBrief(input.researchBrief);
  }
  if (typeof input.providerUsed === "string") {
    base.providerUsed = clampStr(input.providerUsed, 120);
  }
  return base;
}

export function sanitizeExtractionMeta(meta?: ExtractionMeta | null): ExtractionMeta | null {
  if (!meta || typeof meta !== "object") return null;
  const method = meta.method === "direct" ? "direct" : "url_context";
  const httpStatus =
    typeof meta.httpStatus === "number" && Number.isFinite(meta.httpStatus)
      ? meta.httpStatus
      : null;

  const cleaned: ExtractionMeta = {
    method,
    httpStatus,
    metaTitle: meta.metaTitle ? clampStr(meta.metaTitle, 500) : null,
    metaDescription: meta.metaDescription ? clampStr(meta.metaDescription, 1500) : null,
    contentLength:
      typeof meta.contentLength === "number" && Number.isFinite(meta.contentLength) && meta.contentLength >= 0
        ? meta.contentLength
        : 0,
    excerpt: meta.excerpt ? clampStr(meta.excerpt, 4000) : null,
    note: clampStr(meta.note, 500),
  };

  if (Array.isArray(meta.relatedPages)) {
    cleaned.relatedPages = meta.relatedPages
      .filter((p) => p && typeof p.url === "string" && /^https?:\/\//i.test(p.url))
      .slice(0, 10)
      .map((p) => ({
        url: clampStr(p.url, 2048),
        title: clampStr(p.title, 300),
        snippet: clampStr(p.snippet, 800),
      }));
  }

  return cleaned;
}

export function defaultUserPreferences(user: User): UserPreferences {
  const email = clampStr(user.email || "", 254);
  return {
    displayName: clampStr(user.displayName || email.split("@")[0] || "Creator", 120),
    email,
    photoURL: sanitizeHttpUrl(user.photoURL, 1000, true),
    welcomeEmailSent: false,
    onboardingCompleted: false,
    primaryPurpose: "content",
    purposeBalance: 20,
    brandContext: "",
    defaultRecipientEmail: email,
    preferredProvider: "gemini",
    openRouterModel: DEFAULT_OPENROUTER_MODEL,
  };
}

export async function ensureUserProfile(user: User): Promise<{ isNew: boolean; profile: UserPreferences }> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const defaults = defaultUserPreferences(user);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        ...defaults,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { isNew: true, profile: defaults };
    }

    const existing = snap.data();
    const merged: UserPreferences = {
      displayName: clampStr(existing.displayName ?? defaults.displayName, 120),
      email: clampStr(defaults.email || existing.email || "", 254),
      photoURL: sanitizeHttpUrl(defaults.photoURL || existing.photoURL, 1000, true),
      welcomeEmailSent: Boolean(existing.welcomeEmailSent),
      onboardingCompleted: Boolean(existing.onboardingCompleted),
      primaryPurpose: existing.primaryPurpose === "research" ? "research" : "content",
      purposeBalance: clampBalance(
        existing.purposeBalance,
        existing.primaryPurpose === "research" ? 80 : 20
      ),
      brandContext: clampStr(existing.brandContext || "", 500),
      defaultRecipientEmail: clampStr(existing.defaultRecipientEmail || defaults.email, 254),
      preferredProvider: existing.preferredProvider === "openrouter" ? "openrouter" : "gemini",
      openRouterModel: clampStr(existing.openRouterModel || DEFAULT_OPENROUTER_MODEL, 120),
    };

    const needsMigrationOrSync =
      existing.email !== merged.email ||
      existing.photoURL !== merged.photoURL ||
      existing.onboardingCompleted === undefined ||
      existing.primaryPurpose === undefined ||
      existing.purposeBalance === undefined ||
      existing.brandContext === undefined ||
      existing.defaultRecipientEmail === undefined ||
      existing.preferredProvider === undefined ||
      existing.openRouterModel === undefined;

    if (needsMigrationOrSync) {
      await updateDoc(ref, {
        ...merged,
        updatedAt: serverTimestamp(),
      });
    }

    return { isNew: false, profile: merged };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  userId: string,
  updates: Partial<UserPreferences>
): Promise<void> {
  const path = `users/${userId}`;
  const cleanUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.displayName !== undefined) {
    cleanUpdates.displayName = clampStr(updates.displayName, 120);
  }
  if (updates.welcomeEmailSent !== undefined) {
    cleanUpdates.welcomeEmailSent = Boolean(updates.welcomeEmailSent);
  }
  if (updates.onboardingCompleted !== undefined) {
    cleanUpdates.onboardingCompleted = Boolean(updates.onboardingCompleted);
  }
  if (updates.primaryPurpose !== undefined) {
    cleanUpdates.primaryPurpose = updates.primaryPurpose === "research" ? "research" : "content";
  }
  if (updates.purposeBalance !== undefined) {
    cleanUpdates.purposeBalance = clampBalance(updates.purposeBalance);
  }
  if (updates.brandContext !== undefined) {
    cleanUpdates.brandContext = clampStr(updates.brandContext, 500);
  }
  if (updates.defaultRecipientEmail !== undefined) {
    cleanUpdates.defaultRecipientEmail = clampStr(updates.defaultRecipientEmail, 254);
  }
  if (updates.preferredProvider !== undefined) {
    cleanUpdates.preferredProvider = updates.preferredProvider === "openrouter" ? "openrouter" : "gemini";
  }
  if (updates.openRouterModel !== undefined) {
    cleanUpdates.openRouterModel = clampStr(updates.openRouterModel.trim() || DEFAULT_OPENROUTER_MODEL, 120);
  }

  try {
    await updateDoc(doc(db, "users", userId), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markWelcomeEmailSent(userId: string): Promise<void> {
  return updateUserPreferences(userId, { welcomeEmailSent: true });
}

export async function loadUserAnalyses(userId: string): Promise<SavedPost[]> {
  const path = `users/${userId}/analyses`;
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", userId),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const updated = d.updatedAt as Timestamp | undefined;
      return {
        id: docSnap.id,
        url: String(d.url || ""),
        title: String(d.title || d.url || "Untitled brief"),
        createdAt: String(d.createdAtLabel || ""),
        data: d.data as AnalysisData,
        extractionMeta: (d.extractionMeta as ExtractionMeta | null) ?? null,
        durationMs: typeof d.durationMs === "number" ? d.durationMs : null,
        synced: true,
        updatedAtIso: updated?.toDate ? updated.toDate().toISOString() : undefined,
      };
    });
    return items.sort((a, b) => (b.updatedAtIso || "").localeCompare(a.updatedAtIso || ""));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnalysisInCloud(userId: string, post: SavedPost): Promise<SavedPost> {
  const safeId = sanitizeAnalysisId(post.id);
  const path = `users/${userId}/analyses/${safeId}`;
  const cleanUrl = sanitizeHttpUrl(post.url, 2048);
  const cleanTitle = clampStr(post.title || post.data?.siteTitle || cleanUrl, 240) || "Untitled brief";
  const cleanLabel =
    clampStr(
      post.createdAt ||
        new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
      40
    ) || "Today";
  const cleanData = sanitizeAnalysisData(post.data);
  const cleanMeta = sanitizeExtractionMeta(post.extractionMeta);
  const cleanDuration =
    typeof post.durationMs === "number" && Number.isFinite(post.durationMs) && post.durationMs >= 0
      ? Math.round(post.durationMs)
      : null;

  try {
    await setDoc(doc(db, "users", userId, "analyses", safeId), {
      ownerId: userId,
      url: cleanUrl,
      title: cleanTitle,
      createdAtLabel: cleanLabel,
      data: cleanData,
      extractionMeta: cleanMeta,
      durationMs: cleanDuration,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...post,
      id: safeId,
      url: cleanUrl,
      title: cleanTitle,
      createdAt: cleanLabel,
      data: cleanData,
      extractionMeta: cleanMeta,
      durationMs: cleanDuration,
      synced: true,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnalysisInCloud(userId: string, post: SavedPost): Promise<void> {
  const safeId = sanitizeAnalysisId(post.id);
  const path = `users/${userId}/analyses/${safeId}`;
  const cleanTitle = clampStr(post.title || post.data?.siteTitle || post.url, 240) || "Untitled brief";
  const cleanData = sanitizeAnalysisData(post.data);
  const cleanMeta = sanitizeExtractionMeta(post.extractionMeta);
  const cleanDuration =
    typeof post.durationMs === "number" && Number.isFinite(post.durationMs) && post.durationMs >= 0
      ? Math.round(post.durationMs)
      : null;

  try {
    await updateDoc(doc(db, "users", userId, "analyses", safeId), {
      title: cleanTitle,
      data: cleanData,
      extractionMeta: cleanMeta,
      durationMs: cleanDuration,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnalysisFromCloud(userId: string, postId: string): Promise<void> {
  const safeId = sanitizeAnalysisId(postId);
  const path = `users/${userId}/analyses/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", userId, "analyses", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadGeminiAllowlist(): Promise<GeminiAllowlistEntry[]> {
  const path = "geminiAllowlist";
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const items: GeminiAllowlistEntry[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const created = d.createdAt as Timestamp | undefined;
      const updated = d.updatedAt as Timestamp | undefined;
      return {
        email: String(d.email || "").toLowerCase(),
        emailKey: String(d.emailKey || docSnap.id),
        enabled: Boolean(d.enabled),
        note: String(d.note || ""),
        addedBy: String(d.addedBy || ""),
        createdAtIso: created?.toDate ? created.toDate().toISOString() : undefined,
        updatedAtIso: updated?.toDate ? updated.toDate().toISOString() : undefined,
      };
    });
    return items.sort((a, b) => (b.updatedAtIso || "").localeCompare(a.updatedAtIso || ""));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertGeminiAllowlistEntry(params: {
  email: string;
  note: string;
  enabled: boolean;
  adminEmail: string;
}): Promise<GeminiAllowlistEntry> {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (
    normalizedEmail.length < 3 ||
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    throw new Error("Please enter a valid email address.");
  }
  const emailKey = emailToDocId(normalizedEmail);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(emailKey)) {
    throw new Error("That email address contains unsupported characters.");
  }
  const note = clampStr(params.note.trim(), 240);
  const addedBy = clampStr(params.adminEmail.trim().toLowerCase(), 254);
  const path = `geminiAllowlist/${emailKey}`;
  const ref = doc(db, "geminiAllowlist", emailKey);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        enabled: Boolean(params.enabled),
        note,
        addedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: normalizedEmail,
        emailKey,
        enabled: Boolean(params.enabled),
        note,
        addedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      email: normalizedEmail,
      emailKey,
      enabled: Boolean(params.enabled),
      note,
      addedBy,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateGeminiAllowlistStatus(params: {
  emailKey: string;
  enabled: boolean;
  note: string;
  adminEmail: string;
}): Promise<void> {
  const path = `geminiAllowlist/${params.emailKey}`;
  try {
    await updateDoc(doc(db, "geminiAllowlist", params.emailKey), {
      enabled: Boolean(params.enabled),
      note: clampStr(params.note.trim(), 240),
      addedBy: clampStr(params.adminEmail.trim().toLowerCase(), 254),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGeminiAllowlistEntry(emailKey: string): Promise<void> {
  const path = `geminiAllowlist/${emailKey}`;
  try {
    await deleteDoc(doc(db, "geminiAllowlist", emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const DEFAULT_ZOHO_API_URL = "https://api.zeptomail.in/v1.1/email";
export const DEFAULT_ZOHO_SMTP_HOST = "smtp.zeptomail.in";
export const DEFAULT_ZOHO_SMTP_PORT = 587;
export const DEFAULT_ZOHO_SMTP_USER = "emailapikey";

export async function loadAdminZohoConfig(): Promise<AdminZohoConfig | null> {
  const path = "adminConfig/zoho";
  try {
    const snap = await getDoc(doc(db, "adminConfig", "zoho"));
    if (!snap.exists()) return null;
    const d = snap.data();
    const updated = d.updatedAt as Timestamp | undefined;
    const rawPort = Number(d.smtpPort);
    return {
      apiKey: String(d.apiKey || ""),
      fromEmail: String(d.fromEmail || ""),
      fromName: String(d.fromName || "SocialPulse AI"),
      apiUrl: String(d.apiUrl || DEFAULT_ZOHO_API_URL),
      transport: d.transport === "api" ? "api" : "smtp",
      smtpHost: String(d.smtpHost || DEFAULT_ZOHO_SMTP_HOST),
      smtpPort: rawPort === 465 || rawPort === 587 || rawPort === 2525 ? rawPort : DEFAULT_ZOHO_SMTP_PORT,
      smtpUser: String(d.smtpUser || DEFAULT_ZOHO_SMTP_USER),
      updatedBy: String(d.updatedBy || ""),
      updatedAtIso: updated?.toDate ? updated.toDate().toISOString() : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminZohoConfig(params: {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  apiUrl: string;
  transport: "smtp" | "api";
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  adminEmail: string;
}): Promise<AdminZohoConfig> {
  const normalizedKey = params.apiKey.trim().replace(/^Zoho-enczapikey\s+/i, "").trim();
  const fromEmail = params.fromEmail.trim();
  const fromName = clampStr(params.fromName.trim() || "SocialPulse AI", 120);
  const apiUrl = (params.apiUrl.trim() || DEFAULT_ZOHO_API_URL).slice(0, 300);
  const transport = params.transport === "api" ? "api" : "smtp";
  const smtpHost = (params.smtpHost.trim().toLowerCase() || DEFAULT_ZOHO_SMTP_HOST).slice(0, 253);
  const smtpPort =
    params.smtpPort === 465 || params.smtpPort === 587 || params.smtpPort === 2525
      ? params.smtpPort
      : DEFAULT_ZOHO_SMTP_PORT;
  const smtpUser = (params.smtpUser.trim() || DEFAULT_ZOHO_SMTP_USER).slice(0, 254);
  const updatedBy = clampStr(params.adminEmail.trim().toLowerCase(), 254);

  if (!normalizedKey || normalizedKey.length > 512) {
    throw new Error("Please enter a valid SMTP password or Zoho token.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) {
    throw new Error("Please enter a valid verified sender email address.");
  }
  if (!/^https:\/\/.+/.test(apiUrl)) {
    throw new Error("Zoho CPaaS API URL must start with https://");
  }
  if (!/^[a-zA-Z0-9.-]+$/.test(smtpHost)) {
    throw new Error("Enter a valid SMTP server hostname.");
  }

  const path = "adminConfig/zoho";
  const ref = doc(db, "adminConfig", "zoho");
  try {
    const existingSnap = await getDoc(ref);
    const payload = {
      apiKey: normalizedKey,
      fromEmail,
      fromName,
      apiUrl,
      transport,
      smtpHost,
      smtpPort,
      smtpUser,
      updatedBy,
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return {
      apiKey: normalizedKey,
      fromEmail,
      fromName,
      apiUrl,
      transport,
      smtpHost,
      smtpPort,
      smtpUser,
      updatedBy,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAdminZohoConfig(): Promise<void> {
  const path = "adminConfig/zoho";
  try {
    await deleteDoc(doc(db, "adminConfig", "zoho"));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
