import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import {
  initializeApp as initAdminApp,
  getApps as getAdminApps,
  getApp as getAdminApp,
} from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import nodemailer from "nodemailer";
import firebaseConfig from "./firebase-applet-config.json" with { type: "json" };

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "10mb" }));

// Initialize Firebase Admin SDK with projectId only for stateless ID token verification (no IAM required)
const adminProjectId = firebaseConfig?.projectId;
const adminApp =
  adminProjectId && adminProjectId !== "remixed-project-id"
    ? getAdminApps().length > 0
      ? getAdminApp()
      : initAdminApp({ projectId: adminProjectId })
    : null;

// Initialize GoogleGenAI server-side client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_OPENROUTER_MODEL =
  (process.env.OPENROUTER_DEFAULT_MODEL || "anthropic/claude-3.5-sonnet").trim();
const ADMIN_EMAIL = "mishiva2021@gmail.com";
const FIRESTORE_DATABASE_ID = (firebaseConfig as any)?.firestoreDatabaseId || "(default)";

function emailToDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, "_AT_")
    .replace(/\./g, "_DOT_")
    .replace(/\+/g, "_PLUS_");
}

// Helper to validate and normalize user-supplied URLs (SSRF-safe)
function normalizeAndValidateUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("URL is required");
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("Please enter a valid website URL (e.g. https://idk.social)");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host) ||
    host === "0.0.0.0"
  ) {
    throw new Error("Private or local network URLs are not allowed");
  }
  return parsed.toString();
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : " ";
    });
}

function extractMeta(html: string): { title: string; description: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descDouble = html.match(
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content="([^"]*)"/i
  );
  const descSingle = html.match(
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content='([^']*)'/i
  );
  return {
    title: decodeHtmlEntities((titleMatch?.[1] || "").replace(/\s+/g, " ").trim()),
    description: decodeHtmlEntities(
      (descDouble?.[1] || descSingle?.[1] || "").replace(/\s+/g, " ").trim()
    ),
  };
}

function htmlToPlainText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ")
      .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

const HIGH_SIGNAL_PATH_RE =
  /\/(about|pricing|plans|product|products|features|blog|newsletter|issues|archive|company|team|customers|case-studies|manifesto|docs|faq|why)/i;

function discoverRelatedLinks(html: string, baseUrl: string, maxLinks = 4): string[] {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return [];
  }

  const hrefRegex = /href\s*=\s*["']([^"'#]+)["']/gi;
  const candidates = new Map<string, number>();
  let match: RegExpExecArray | null;

  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    if (
      !rawHref ||
      rawHref.startsWith("mailto:") ||
      rawHref.startsWith("tel:") ||
      rawHref.startsWith("javascript:")
    ) {
      continue;
    }

    let resolved: URL;
    try {
      resolved = new URL(rawHref, base);
    } catch {
      continue;
    }

    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") continue;
    if (resolved.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
    if (/\.(css|js|png|jpe?g|gif|svg|webp|ico|pdf|zip|xml|json|woff2?|mp4|mp3)$/i.test(resolved.pathname)) {
      continue;
    }

    resolved.hash = "";
    const normalized = resolved.toString().replace(/\/$/, "");
    const baseNormalized = base.toString().replace(/\/$/, "");
    if (normalized === baseNormalized) continue;

    // Prioritize high-signal business research pages (about, pricing, blog, newsletter, product)
    const score = HIGH_SIGNAL_PATH_RE.test(resolved.pathname) ? 2 : 1;
    const existingScore = candidates.get(normalized) || 0;
    if (score > existingScore) {
      candidates.set(normalized, score);
    }
  }

  return Array.from(candidates.entries())
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
    .slice(0, maxLinks)
    .map(([url]) => url);
}

interface ScrapedRelatedPage {
  url: string;
  title: string;
  snippet: string;
  fullText: string;
}

async function scrapeRelatedPages(urls: string[]): Promise<ScrapedRelatedPage[]> {
  const results = await Promise.allSettled(
    urls.map(async (rawUrl): Promise<ScrapedRelatedPage | null> => {
      let safeUrl: string;
      try {
        safeUrl = normalizeAndValidateUrl(rawUrl);
      } catch {
        return null;
      }
      const response = await fetch(safeUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return null;
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/html")) return null;
      const html = await response.text();
      const meta = extractMeta(html);
      const text = htmlToPlainText(html).slice(0, 3500);
      if (text.length < 100) return null;
      return {
        url: safeUrl,
        title: (meta.title || new URL(safeUrl).pathname).slice(0, 300),
        snippet: text.slice(0, 400),
        fullText: text,
      };
    })
  );

  return results
    .filter((r): r is PromiseFulfilledResult<ScrapedRelatedPage | null> => r.status === "fulfilled")
    .map((r) => r.value)
    .filter((p): p is ScrapedRelatedPage => Boolean(p));
}

const CONTENT_SCHEMA = {
  type: "object",
  properties: {
    siteTitle: { type: "string", description: "Name of the website, brand, or newsletter" },
    summary: { type: "string", description: "1-2 paragraphs summarizing the core content and updates" },
    keyTakeaways: {
      type: "array",
      items: { type: "string" },
      description: "3 to 5 concise key takeaways",
    },
    instagramCarousel: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slideNumber: { type: "integer" },
          title: { type: "string" },
          content: { type: "string" },
        },
        required: ["slideNumber", "title", "content"],
      },
      description: "5 to 7 Instagram carousel slides",
    },
    instagramCaption: {
      type: "object",
      properties: {
        hook: { type: "string" },
        body: { type: "string" },
        cta: { type: "string" },
      },
      required: ["hook", "body", "cta"],
    },
    reelsScript: {
      type: "object",
      properties: {
        visuals: { type: "string" },
        hook: { type: "string" },
        script: { type: "string" },
        audio: { type: "string" },
      },
      required: ["visuals", "hook", "script", "audio"],
    },
    hashtags: {
      type: "array",
      items: { type: "string" },
      description: "12 to 15 targeted hashtags starting with #",
    },
    researchBrief: {
      type: "object",
      description: "Structured business & market intelligence brief grounded in scraped pages",
      properties: {
        executiveBrief: { type: "string" },
        targetAudience: { type: "string" },
        valueProposition: { type: "string" },
        businessModel: { type: "string" },
        competitiveAngles: { type: "array", items: { type: "string" } },
        opportunities: { type: "array", items: { type: "string" } },
        risks: { type: "array", items: { type: "string" } },
      },
      required: [
        "executiveBrief",
        "targetAudience",
        "valueProposition",
        "businessModel",
        "competitiveAngles",
        "opportunities",
        "risks",
      ],
    },
  },
  required: [
    "siteTitle",
    "summary",
    "keyTakeaways",
    "instagramCarousel",
    "instagramCaption",
    "reelsScript",
    "hashtags",
    "researchBrief",
  ],
};

function parseModelJson(raw: string): Record<string, any> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("The AI response could not be parsed as valid JSON. Please try again.");
  }
}

function getPurposeMode(balance: number): "content" | "balanced" | "research" {
  if (balance <= 35) return "content";
  if (balance >= 65) return "research";
  return "balanced";
}

function normalizeAnalysisData(
  raw: Record<string, any>,
  fallbackTitle: string,
  meta: {
    purposeMode: "content" | "balanced" | "research";
    purposeBalance: number;
    providerUsed: string;
  }
) {
  const carousel = Array.isArray(raw.instagramCarousel)
    ? raw.instagramCarousel
        .filter((s) => s && typeof s === "object")
        .slice(0, 12)
        .map((s, idx) => ({
          slideNumber: Number(s.slideNumber) || idx + 1,
          title: String(s.title || `Slide ${idx + 1}`).slice(0, 300),
          content: String(s.content || "").slice(0, 2000),
        }))
    : [];

  const rb = raw.researchBrief && typeof raw.researchBrief === "object" ? raw.researchBrief : null;
  const researchBrief = rb
    ? {
        executiveBrief: String(rb.executiveBrief || "").slice(0, 4000),
        targetAudience: String(rb.targetAudience || "").slice(0, 2000),
        valueProposition: String(rb.valueProposition || "").slice(0, 2000),
        businessModel: String(rb.businessModel || "").slice(0, 2000),
        competitiveAngles: Array.isArray(rb.competitiveAngles)
          ? rb.competitiveAngles.slice(0, 10).map((s: unknown) => String(s).slice(0, 500)).filter(Boolean)
          : [],
        opportunities: Array.isArray(rb.opportunities)
          ? rb.opportunities.slice(0, 10).map((s: unknown) => String(s).slice(0, 500)).filter(Boolean)
          : [],
        risks: Array.isArray(rb.risks)
          ? rb.risks.slice(0, 10).map((s: unknown) => String(s).slice(0, 500)).filter(Boolean)
          : [],
      }
    : null;

  return {
    siteTitle: String(raw.siteTitle || fallbackTitle).slice(0, 240),
    summary: String(raw.summary || "No summary was returned for this page.").slice(0, 8000),
    keyTakeaways: Array.isArray(raw.keyTakeaways)
      ? raw.keyTakeaways.slice(0, 10).map((t) => String(t).slice(0, 500)).filter(Boolean)
      : [],
    instagramCarousel: carousel,
    instagramCaption: {
      hook: String(raw.instagramCaption?.hook || "").slice(0, 1500),
      body: String(raw.instagramCaption?.body || "").slice(0, 5000),
      cta: String(raw.instagramCaption?.cta || "").slice(0, 1500),
    },
    reelsScript: {
      visuals: String(raw.reelsScript?.visuals || "").slice(0, 4000),
      hook: String(raw.reelsScript?.hook || "").slice(0, 1500),
      script: String(raw.reelsScript?.script || "").slice(0, 8000),
      audio: String(raw.reelsScript?.audio || "").slice(0, 1500),
    },
    hashtags: Array.isArray(raw.hashtags)
      ? raw.hashtags
          .slice(0, 30)
          .map((h) => String(h).trim().slice(0, 100))
          .filter(Boolean)
          .map((h) => (h.startsWith("#") ? h : `#${h}`))
      : [],
    purposeMode: meta.purposeMode,
    purposeBalance: meta.purposeBalance,
    researchBrief,
    providerUsed: meta.providerUsed.slice(0, 120),
  };
}

function formatApiError(err: any): { status: number; message: string } {
  if (typeof err?.status === "number" && err?.message && err.status >= 400 && err.status < 600) {
    return { status: err.status, message: String(err.message) };
  }
  const code = err?.status || err?.statusCode || err?.error?.code;
  const rawMsg = String(err?.error?.message || err?.message || "Unexpected server error");
  if (code === 400 || code === 403 || /api[_\s-]?key|permission_denied/i.test(rawMsg)) {
    return {
      status: 500,
      message: "API key is missing or invalid. Please check it in Settings > Secrets.",
    };
  }
  if (code === 429 || /quota|rate[_\s-]?limit|resource_exhausted/i.test(rawMsg)) {
    return {
      status: 429,
      message: "Rate limit or quota reached for the AI provider. Please wait a moment and try again.",
    };
  }
  if (code === 503 || /high demand|service_unavailable|overloaded/i.test(rawMsg)) {
    return {
      status: 503,
      message: "The AI service is temporarily busy. Please try again in a few seconds.",
    };
  }
  if (/timed out/i.test(rawMsg)) {
    return {
      status: 504,
      message: "The analysis request timed out. Please try again.",
    };
  }
  return { status: 500, message: rawMsg };
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getBearerToken(req: express.Request): string {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) {
    throw { status: 401, message: "Please sign in with Google to continue." };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    throw { status: 401, message: "Missing authentication token." };
  }
  return idToken;
}

async function verifyBearerToken(req: express.Request) {
  if (!adminApp) {
    throw { status: 500, message: "Firebase authentication is not initialized on the server." };
  }
  const idToken = getBearerToken(req);
  try {
    return await getAdminAuth(adminApp).verifyIdToken(idToken);
  } catch {
    throw { status: 401, message: "Your session expired. Please sign in with Google again." };
  }
}

async function checkGeminiAccess(
  decoded: { email?: string; email_verified?: boolean },
  idToken: string
): Promise<{ isAdmin: boolean; hasFreeGeminiAccess: boolean }> {
  const email = (decoded.email || "").trim().toLowerCase();
  const verified = decoded.email_verified === true;
  if (!email || !verified) {
    return { isAdmin: false, hasFreeGeminiAccess: false };
  }
  if (email === ADMIN_EMAIL) {
    return { isAdmin: true, hasFreeGeminiAccess: true };
  }
  const emailKey = emailToDocId(email);
  if (!adminProjectId || !/^[a-zA-Z0-9_-]{1,128}$/.test(emailKey)) {
    return { isAdmin: false, hasFreeGeminiAccess: false };
  }
  try {
    const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      adminProjectId
    )}/databases/${encodeURIComponent(
      FIRESTORE_DATABASE_ID
    )}/documents/geminiAllowlist/${encodeURIComponent(emailKey)}`;
    const resp = await fetch(restUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) {
      return { isAdmin: false, hasFreeGeminiAccess: false };
    }
    const docJson: any = await resp.json();
    const enabled = docJson?.fields?.enabled?.booleanValue === true;
    return { isAdmin: false, hasFreeGeminiAccess: enabled };
  } catch {
    return { isAdmin: false, hasFreeGeminiAccess: false };
  }
}

function readByokOpenRouterKey(req: express.Request): string {
  const raw = req.headers["x-openrouter-key"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (trimmed.length < 10 || trimmed.length > 256) return "";
  return trimmed;
}

async function runOpenRouterCompletion(
  prompt: string,
  requestedModel?: string,
  apiKeyOverride?: string
): Promise<{ text: string; modelUsed: string }> {
  const apiKey = (apiKeyOverride || process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    throw {
      status: 400,
      message:
        "No OpenRouter API key provided. Add your own OpenRouter key in Settings, or request free Gemini access.",
    };
  }
  const candidateModel = (requestedModel || DEFAULT_OPENROUTER_MODEL).trim();
  const safeModel = /^[a-zA-Z0-9._:/-]+$/.test(candidateModel)
    ? candidateModel.slice(0, 120)
    : DEFAULT_OPENROUTER_MODEL;

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL || "https://socialpulse.app",
      "X-Title": "SocialPulse AI",
    },
    body: JSON.stringify({
      model: safeModel,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are SocialPulse AI. Always return strictly valid JSON matching all requested keys with no markdown code fences.",
        },
        {
          role: "user",
          content: `${prompt}\n\nRequired JSON keys: siteTitle (string), summary (string), keyTakeaways (string[]), instagramCarousel ({slideNumber,title,content}[]), instagramCaption ({hook,body,cta}), reelsScript ({visuals,hook,script,audio}), hashtags (string[]), researchBrief ({executiveBrief,targetAudience,valueProposition,businessModel,competitiveAngles,opportunities,risks}).`,
        },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error("OpenRouter API error:", response.status, errText.slice(0, 300));
    throw {
      status: response.status >= 400 && response.status < 600 ? response.status : 502,
      message:
        response.status === 401
          ? "Your OpenRouter API key was rejected (HTTP 401). Check your key in Settings."
          : `OpenRouter returned HTTP ${response.status}. Verify your OpenRouter key and model slug (${safeModel}).`,
    };
  }

  const json: any = await response.json();
  const content = json?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("OpenRouter returned an empty response. Please try again.");
  }
  return { text: content, modelUsed: `openrouter:${safeModel}` };
}

// GET /api/config/providers - authenticated boolean readiness check (NEVER returns secrets)
app.get("/api/config/providers", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    const zoho = await resolveZohoConfig(decoded, idToken);
    res.json({
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
      openRouterConfigured: Boolean((process.env.OPENROUTER_API_KEY || "").trim()),
      zohoConfigured: zoho.configured,
      openRouterDefaultModel: DEFAULT_OPENROUTER_MODEL,
    });
  } catch (err: any) {
    res.status(err?.status || 401).json({ error: err?.message || "Unauthorized" });
  }
});

// GET /api/access/status - checks whether the signed-in verified user is admin or on the free Gemini allowlist
app.get("/api/access/status", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    const access = await checkGeminiAccess(decoded, idToken);
    res.json(access);
  } catch (err: any) {
    res.status(err?.status || 401).json({ error: err?.message || "Unauthorized" });
  }
});

// POST /api/analyze-url - requires authenticated Firebase user, streams real SSE stages
app.post("/api/analyze-url", async (req, res) => {
  const wantsStream =
    req.query.stream === "1" ||
    String(req.headers.accept || "").includes("text/event-stream");

  const startTime = Date.now();
  let streamClosed = false;

  const sendEvent = (event: string, payload: Record<string, any>) => {
    if (!wantsStream || streamClosed || res.writableEnded) return;
    res.write(
      `event: ${event}\ndata: ${JSON.stringify({
        ...payload,
        timestamp: new Date().toISOString(),
        elapsedMs: Date.now() - startTime,
      })}\n\n`
    );
  };

  if (wantsStream) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    res.on("close", () => {
      if (!res.writableEnded) streamClosed = true;
    });
  }

  let currentStage: "queued" | "fetching" | "extracting" | "processing" = "queued";

  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);

    const requestedProvider = req.body?.provider === "openrouter" ? "openrouter" : "gemini";
    const openRouterModel =
      typeof req.body?.openRouterModel === "string"
        ? req.body.openRouterModel.trim()
        : DEFAULT_OPENROUTER_MODEL;
    const byokOpenRouterKey = requestedProvider === "openrouter" ? readByokOpenRouterKey(req) : "";

    if (requestedProvider === "gemini") {
      const access = await checkGeminiAccess(decoded, idToken);
      if (!access.hasFreeGeminiAccess) {
        throw {
          status: 403,
          message:
            "Free Gemini 3.5 access is restricted to approved accounts. Add your own OpenRouter API key in Settings to run analyses, or request access from the admin.",
        };
      }
      if (!process.env.GEMINI_API_KEY) {
        throw {
          status: 500,
          message: "Gemini API key is not configured. Please check Settings > Secrets.",
        };
      }
    }

    const rawBalance = Number(req.body?.purposeBalance);
    const purposeBalance = Number.isFinite(rawBalance)
      ? Math.max(0, Math.min(100, Math.round(rawBalance)))
      : 20;
    const purposeMode = getPurposeMode(purposeBalance);

    const focusTopic =
      typeof req.body?.focusTopic === "string" ? req.body.focusTopic.trim().slice(0, 500) : "";
    const brandContext =
      typeof req.body?.brandContext === "string"
        ? req.body.brandContext.trim().slice(0, 500)
        : "";

    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeAndValidateUrl(String(req.body?.url || ""));
    } catch (validationErr: any) {
      throw { status: 400, message: validationErr.message || "Invalid URL" };
    }

    sendEvent("stage", {
      stage: "queued",
      message: `Validated ${new URL(normalizedUrl).hostname} (${
        purposeMode === "research"
          ? "Business Research"
          : purposeMode === "balanced"
          ? "Balanced"
          : "Content Creation"
      } · ${purposeBalance}/100).`,
      url: normalizedUrl,
    });

    // Stage: Fetching
    currentStage = "fetching";
    sendEvent("stage", {
      stage: "fetching",
      message: `Requesting HTML from ${normalizedUrl}...`,
    });

    let rawHtml = "";
    let rawText = "";
    let metaTitle = "";
    let metaDescription = "";
    let httpStatus: number | null = null;
    let fetchSuccessful = false;
    let fetchNote = "";
    let scrapedRelated: ScrapedRelatedPage[] = [];

    try {
      const response = await fetch(normalizedUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(10000),
      });
      httpStatus = response.status;
      if (response.ok) {
        rawHtml = await response.text();
        currentStage = "extracting";
        sendEvent("stage", {
          stage: "extracting",
          message: `Received HTTP ${httpStatus}. Parsing title, metadata, and visible body text...`,
          httpStatus,
        });

        const meta = extractMeta(rawHtml);
        metaTitle = meta.title;
        metaDescription = meta.description;
        rawText = htmlToPlainText(rawHtml).slice(0, 15000);
        fetchSuccessful = rawText.length >= 150;
        fetchNote = fetchSuccessful
          ? `Extracted ${rawText.length.toLocaleString()} characters directly from HTML.`
          : `HTML returned only ${rawText.length} readable characters; falling back to URL context reader.`;
      } else {
        currentStage = "extracting";
        fetchNote = `Direct fetch returned HTTP ${httpStatus}; switching to URL context reader.`;
        sendEvent("stage", {
          stage: "extracting",
          message: fetchNote,
          httpStatus,
        });
      }
    } catch (err: any) {
      currentStage = "extracting";
      fetchNote = `Direct fetch unavailable (${err?.message || "network error"}); switching to URL context reader.`;
      sendEvent("stage", {
        stage: "extracting",
        message: fetchNote,
      });
    }

    // For Business Research or Balanced runs, crawl related same-origin pages (about/pricing/blog/product)
    if (fetchSuccessful && purposeBalance >= 50 && rawHtml) {
      const candidateLinks = discoverRelatedLinks(
        rawHtml,
        normalizedUrl,
        purposeMode === "research" ? 4 : 2
      );
      if (candidateLinks.length > 0) {
        sendEvent("stage", {
          stage: "extracting",
          message: `Research mode: scanning ${candidateLinks.length} related pages on ${new URL(normalizedUrl).hostname} for extra business context...`,
        });
        scrapedRelated = await scrapeRelatedPages(candidateLinks);
        if (scrapedRelated.length > 0) {
          fetchNote = `${fetchNote} Scraped ${scrapedRelated.length} related page${
            scrapedRelated.length === 1 ? "" : "s"
          }.`;
        }
      }
    }

    const extractionMeta = {
      method: fetchSuccessful ? ("direct" as const) : ("url_context" as const),
      httpStatus,
      metaTitle: metaTitle || null,
      metaDescription: metaDescription || null,
      contentLength: rawText.length,
      excerpt: fetchSuccessful ? rawText.slice(0, 1400) : null,
      note: fetchNote,
      relatedPages: scrapedRelated.map((p) => ({
        url: p.url,
        title: p.title,
        snippet: p.snippet,
      })),
    };

    if (fetchSuccessful || scrapedRelated.length > 0) {
      sendEvent("extraction", {
        message: fetchNote,
        extractionMeta,
      });
    }

    // Stage: Processing
    currentStage = "processing";
    sendEvent("stage", {
      stage: "processing",
      message:
        requestedProvider === "openrouter"
          ? `Generating ${purposeMode} brief via OpenRouter (${openRouterModel})...`
          : purposeMode === "research"
          ? "Synthesizing scraped site & related pages into business intelligence and social brief..."
          : "Structuring extracted content into editorial summary, carousel, caption, and Reels script...",
    });

    const relatedContext =
      scrapedRelated.length > 0
        ? `\n\nRelated Same-Origin Pages Scraped:\n${scrapedRelated
            .map((p, idx) => `--- Page ${idx + 1}: ${p.title} (${p.url}) ---\n${p.fullText}`)
            .join("\n\n")}`
        : "";

    const contextBlock = fetchSuccessful
      ? `Page Title: ${metaTitle || "Unknown"}\nMeta Description: ${metaDescription || "N/A"}\n\nPrimary Webpage Content:\n${rawText}${relatedContext}`
      : `Please read and analyze the live content at ${normalizedUrl} using the URL context tool.`;

    const modeDirective =
      purposeMode === "research"
        ? `MODE: BUSINESS RESEARCH (${purposeBalance}/100). Prioritize deep analytical insight over fluff. Extract sharp strategic signals into researchBrief: executiveBrief, targetAudience, valueProposition, businessModel (pricing/monetization signals found on the site or explicitly note if absent), 3-5 competitiveAngles, 3-5 actionable growth opportunities, and 2-4 concrete risks/gaps. Also produce a sharp, executive-grade Instagram carousel, caption, and Reels script translating those business insights.`
        : purposeMode === "balanced"
        ? `MODE: BALANCED (${purposeBalance}/100). Combine clear business positioning insights (fill out researchBrief concisely and accurately from source evidence) with highly engaging, ready-to-publish Instagram creative copy.`
        : `MODE: CONTENT CREATION (${purposeBalance}/100). Prioritize scroll-stopping Instagram storytelling, punchy 5-7 slide carousel pacing, relatable caption hook/CTA, targeted hashtags, and a natural 30s Reels script. Fill out researchBrief concisely as supporting strategy notes strictly grounded in the scraped content.`;

    const prompt = `You are SocialPulse AI, an expert content strategist and business intelligence analyst.
Target Website URL: ${normalizedUrl}
${brandContext ? `User Brand / Market Context: ${brandContext}` : ""}
${focusTopic ? `Specific Focus Parameters: ${focusTopic}` : ""}
${modeDirective}

${contextBlock}

Strict grounding rule: Base every claim strictly on the extracted/scraped text. Never invent revenue figures, funding rounds, or testimonials not present in the source; if pricing/business model details are not published, state that plainly.

Return strictly valid JSON matching the schema.`;

    let outputText = "";
    let providerUsed = `gemini:${DEFAULT_MODEL}`;

    if (requestedProvider === "openrouter") {
      const result = await withTimeout(
        runOpenRouterCompletion(prompt, openRouterModel, byokOpenRouterKey),
        48000,
        "OpenRouter analysis"
      );
      outputText = result.text;
      providerUsed = result.modelUsed;
    } else {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: DEFAULT_MODEL,
          input: prompt,
          ...(fetchSuccessful ? {} : { tools: [{ type: "url_context" }] }),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: CONTENT_SCHEMA,
          },
          store: false,
        }),
        45000,
        "URL analysis"
      );
      outputText = interaction.output_text?.trim() || "";
    }

    if (!outputText) {
      throw new Error("The AI model returned an empty response. Please try again.");
    }

    const parsed = parseModelJson(outputText);
    const data = normalizeAnalysisData(parsed, metaTitle || new URL(normalizedUrl).hostname, {
      purposeMode,
      purposeBalance,
      providerUsed,
    });
    const durationMs = Date.now() - startTime;

    const resultPayload = {
      success: true,
      data,
      analyzedUrl: normalizedUrl,
      extractionMeta,
      durationMs,
    };

    if (wantsStream) {
      sendEvent("completed", resultPayload);
      res.end();
      return;
    }

    res.json(resultPayload);
  } catch (error: any) {
    const formatted = formatApiError(error);
    console.error("Error analyzing URL:", formatted.status, formatted.message);
    if (wantsStream) {
      sendEvent("stage", {
        stage: "failed",
        failedStage: currentStage,
        message: formatted.message,
      });
      res.end();
      return;
    }
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// POST /api/custom-generate - requires authenticated Firebase user
app.post("/api/custom-generate", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    const access = await checkGeminiAccess(decoded, idToken);
    if (!access.hasFreeGeminiAccess) {
      return res.status(403).json({
        error:
          "Free Gemini 3.5 access is restricted to approved accounts. Add your own OpenRouter API key in Settings, or request access from the admin.",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "Gemini API key is not configured. Please check Settings > Secrets.",
      });
    }

    const promptText = typeof req.body?.promptText === "string" ? req.body.promptText.trim() : "";
    const platformStyle =
      typeof req.body?.platformStyle === "string" ? req.body.platformStyle.trim() : "";

    if (!promptText) {
      return res.status(400).json({ error: "Prompt text is required" });
    }

    const interaction = await withTimeout(
      ai.interactions.create({
        model: DEFAULT_MODEL,
        input: `Create an Instagram content pack and brief research note based on this request: "${promptText}". Style preference: ${platformStyle || "Professional & Engaging"}. Return strictly valid JSON matching the schema.`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: CONTENT_SCHEMA,
        },
        store: false,
      }),
      45000,
      "Content generation"
    );

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      throw new Error("The AI agent returned an empty response. Please try again.");
    }

    const parsed = parseModelJson(outputText);
    const data = normalizeAnalysisData(parsed, "Custom Content", {
      purposeMode: "content",
      purposeBalance: 20,
      providerUsed: `gemini:${DEFAULT_MODEL}`,
    });
    res.json({ success: true, data });
  } catch (error: any) {
    const formatted = formatApiError(error);
    console.error("Error in custom generate:", formatted.status, formatted.message);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ---- Transactional Email Helpers (Zoho CPaaS / ZeptoMail) ----
function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmailAddress(email: string): boolean {
  return email.length > 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

type EmailTransport = "smtp" | "api";

const DEFAULT_ZOHO_API_URL = "https://api.zeptomail.in/v1.1/email";
const DEFAULT_ZOHO_SMTP_HOST = "smtp.zeptomail.in";
const DEFAULT_ZOHO_SMTP_PORT = 587;
const DEFAULT_ZOHO_SMTP_USER = "emailapikey";

interface ZohoConfigValue {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  apiUrl: string;
  transport: EmailTransport;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
}

// In-memory cache synced by the verified admin (persisted permanently in /adminConfig/zoho)
let runtimeZohoConfig: ZohoConfigValue | null = null;

function isAdminToken(decoded: { email?: string; email_verified?: boolean }): boolean {
  return (
    decoded.email_verified === true &&
    (decoded.email || "").trim().toLowerCase() === ADMIN_EMAIL
  );
}

function normalizeZohoApiKey(rawKey: string): string {
  return rawKey.trim().replace(/^Zoho-enczapikey\s+/i, "").trim();
}

function normalizeTransport(raw: unknown): EmailTransport {
  return raw === "api" ? "api" : "smtp";
}

function normalizeSmtpPort(raw: unknown): number {
  const port = Number(raw);
  if (port === 465 || port === 587 || port === 2525) return port;
  return DEFAULT_ZOHO_SMTP_PORT;
}

function validateSmtpHost(rawHost: string): string {
  const host = (rawHost || DEFAULT_ZOHO_SMTP_HOST).trim().toLowerCase();
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) {
    throw { status: 400, message: "Enter a valid SMTP server hostname (e.g. smtp.zeptomail.in)." };
  }
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host === "0.0.0.0" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    throw { status: 400, message: "Private or local SMTP hostnames are not allowed." };
  }
  return host;
}

function validateZohoEndpointUrl(rawUrl: string): string {
  const safe = normalizeAndValidateUrl(rawUrl || DEFAULT_ZOHO_API_URL);
  const parsed = new URL(safe);
  if (parsed.protocol !== "https:") {
    throw { status: 400, message: "Zoho CPaaS API URL must use https://." };
  }
  const host = parsed.hostname.toLowerCase();
  const isAllowedZohoHost =
    /(^|\.)zeptomail\.(com|in|eu|com\.au|jp)$/.test(host) ||
    /(^|\.)zoho\.(com|in|eu|com\.au|jp)$/.test(host);
  if (!isAllowedZohoHost) {
    throw {
      status: 400,
      message:
        "API URL must be a valid Zoho CPaaS / ZeptoMail HTTPS endpoint (for example, https://api.zeptomail.in/v1.1/email).",
    };
  }
  return parsed.toString();
}

function maskApiKeyHint(apiKey: string): string {
  const cleaned = normalizeZohoApiKey(apiKey);
  if (!cleaned) return "";
  if (cleaned.length <= 8) return "••••";
  return `${cleaned.slice(0, 4)}…${cleaned.slice(-4)}`;
}

async function fetchAdminZohoConfigFromFirestore(idToken: string): Promise<ZohoConfigValue | null> {
  if (!adminProjectId) return null;
  try {
    const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      adminProjectId
    )}/databases/${encodeURIComponent(
      FIRESTORE_DATABASE_ID
    )}/documents/adminConfig/zoho`;
    const resp = await fetch(restUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    const json: any = await resp.json();
    const fields = json?.fields;
    if (!fields) return null;
    const apiKey = normalizeZohoApiKey(String(fields.apiKey?.stringValue || ""));
    const fromEmail = String(fields.fromEmail?.stringValue || "").trim();
    const fromName = String(fields.fromName?.stringValue || "SocialPulse AI").trim();
    const apiUrl = String(fields.apiUrl?.stringValue || DEFAULT_ZOHO_API_URL).trim();
    const transport = normalizeTransport(fields.transport?.stringValue);
    const smtpHost = validateSmtpHost(String(fields.smtpHost?.stringValue || DEFAULT_ZOHO_SMTP_HOST));
    const smtpPort = normalizeSmtpPort(
      fields.smtpPort?.integerValue ?? fields.smtpPort?.doubleValue ?? DEFAULT_ZOHO_SMTP_PORT
    );
    const smtpUser = String(fields.smtpUser?.stringValue || DEFAULT_ZOHO_SMTP_USER).trim();
    if (!apiKey || !isValidEmailAddress(fromEmail)) return null;
    const validatedUrl = validateZohoEndpointUrl(apiUrl);
    const hydrated: ZohoConfigValue = {
      apiKey,
      fromEmail,
      fromName,
      apiUrl: validatedUrl,
      transport,
      smtpHost,
      smtpPort,
      smtpUser: smtpUser || DEFAULT_ZOHO_SMTP_USER,
    };
    runtimeZohoConfig = hydrated;
    return hydrated;
  } catch {
    return null;
  }
}

function getEnvZohoConfig(): ZohoConfigValue | null {
  const apiKey = normalizeZohoApiKey(
    process.env.ZOHO_SMTP_PASS || process.env.ZOHO_CPAAS_API_KEY || ""
  );
  const fromEmail = (process.env.ZOHO_CPAAS_FROM_EMAIL || "").trim();
  const fromName = (process.env.ZOHO_CPAAS_FROM_NAME || "SocialPulse AI").trim();
  const apiUrl = (process.env.ZOHO_CPAAS_API_URL || DEFAULT_ZOHO_API_URL).trim();
  const smtpHost = (process.env.ZOHO_SMTP_HOST || DEFAULT_ZOHO_SMTP_HOST).trim();
  const smtpPort = normalizeSmtpPort(process.env.ZOHO_SMTP_PORT || DEFAULT_ZOHO_SMTP_PORT);
  const smtpUser = (process.env.ZOHO_SMTP_USER || DEFAULT_ZOHO_SMTP_USER).trim();
  const transport: EmailTransport =
    process.env.ZOHO_EMAIL_TRANSPORT === "api" ||
    (!process.env.ZOHO_SMTP_HOST && !process.env.ZOHO_SMTP_PASS && Boolean(process.env.ZOHO_CPAAS_API_KEY))
      ? "api"
      : "smtp";

  if (!apiKey || !fromEmail) return null;
  return { apiKey, fromEmail, fromName, apiUrl, transport, smtpHost, smtpPort, smtpUser };
}

async function resolveZohoConfig(
  decoded?: { email?: string; email_verified?: boolean },
  idToken?: string
): Promise<
  ZohoConfigValue & {
    source: "admin" | "env" | "none";
    configured: boolean;
  }
> {
  if (runtimeZohoConfig?.apiKey && runtimeZohoConfig?.fromEmail) {
    return { ...runtimeZohoConfig, source: "admin", configured: true };
  }
  const envConfig = getEnvZohoConfig();
  if (envConfig) {
    return { ...envConfig, source: "env", configured: true };
  }
  if (decoded && idToken && isAdminToken(decoded)) {
    const remote = await fetchAdminZohoConfigFromFirestore(idToken);
    if (remote) {
      return { ...remote, source: "admin", configured: true };
    }
  }
  return {
    apiKey: "",
    fromEmail: "",
    fromName: "SocialPulse AI",
    apiUrl: DEFAULT_ZOHO_API_URL,
    transport: "smtp",
    smtpHost: DEFAULT_ZOHO_SMTP_HOST,
    smtpPort: DEFAULT_ZOHO_SMTP_PORT,
    smtpUser: DEFAULT_ZOHO_SMTP_USER,
    source: "none",
    configured: false,
  };
}

async function sendViaSmtp(
  config: ZohoConfigValue,
  params: { toEmail: string; toName?: string; subject: string; htmlBody: string }
): Promise<void> {
  const host = validateSmtpHost(config.smtpHost);
  const port = normalizeSmtpPort(config.smtpPort);
  const user = (config.smtpUser || DEFAULT_ZOHO_SMTP_USER).trim();
  const pass = normalizeZohoApiKey(config.apiKey);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000,
  });

  try {
    await transporter.sendMail({
      from: {
        name: config.fromName || "SocialPulse AI",
        address: config.fromEmail,
      },
      to: params.toName
        ? { name: params.toName, address: params.toEmail }
        : params.toEmail,
      subject: params.subject,
      html: params.htmlBody,
    });
  } catch (err: any) {
    const code = err?.responseCode ? ` (${err.responseCode})` : "";
    console.error("SMTP send error:", err?.code || "ERROR", err?.responseCode || "");
    throw {
      status: 502,
      message: `SMTP delivery failed${code}. Verify server (${host}), port (${port}), username (${user}), password, and verified sender (${config.fromEmail}).`,
    };
  }
}

async function sendZohoEmail(params: {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlBody: string;
  overrideConfig?: ZohoConfigValue;
  decoded?: { email?: string; email_verified?: boolean };
  idToken?: string;
}): Promise<void> {
  const resolved = params.overrideConfig
    ? {
        ...params.overrideConfig,
        configured: Boolean(params.overrideConfig.apiKey && params.overrideConfig.fromEmail),
      }
    : await resolveZohoConfig(params.decoded, params.idToken);

  if (!resolved.configured) {
    throw {
      status: 503,
      message:
        "Transactional email is not configured yet. Ask the admin to set up SMTP credentials in /admin.",
    };
  }

  if (resolved.transport === "smtp") {
    await sendViaSmtp(resolved, params);
    return;
  }

  let safeEndpoint: string;
  try {
    safeEndpoint = validateZohoEndpointUrl(resolved.apiUrl);
  } catch (err: any) {
    throw { status: err?.status || 400, message: err?.message || "Invalid Zoho CPaaS API URL." };
  }

  const response = await fetch(safeEndpoint, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Zoho-enczapikey ${normalizeZohoApiKey(resolved.apiKey)}`,
    },
    body: JSON.stringify({
      from: {
        address: resolved.fromEmail,
        name: resolved.fromName,
      },
      to: [
        {
          email_address: {
            address: params.toEmail,
            name: params.toName || params.toEmail.split("@")[0],
          },
        },
      ],
      subject: params.subject,
      htmlbody: params.htmlBody,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error("Zoho CPaaS API email error:", response.status, errText.slice(0, 300));
    throw {
      status: response.status >= 400 && response.status < 600 ? response.status : 502,
      message: `Zoho CPaaS rejected the email request (${response.status}). Check your API key, region URL, and verified sender address.`,
    };
  }
}

// ---- Admin-Only Zoho CPaaS / SMTP Management Endpoints ----
app.get("/api/admin/zoho-config", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    if (!isAdminToken(decoded)) {
      return res.status(403).json({ error: "Admin access required." });
    }
    const resolved = await resolveZohoConfig(decoded, idToken);
    res.json({
      configured: resolved.configured,
      source: resolved.source,
      transport: resolved.transport,
      fromEmail: resolved.fromEmail,
      fromName: resolved.fromName,
      apiUrl: resolved.apiUrl,
      smtpHost: resolved.smtpHost,
      smtpPort: resolved.smtpPort,
      smtpUser: resolved.smtpUser,
      keyHint: resolved.apiKey ? maskApiKeyHint(resolved.apiKey) : "",
    });
  } catch (err: any) {
    res.status(err?.status || 401).json({ error: err?.message || "Unauthorized" });
  }
});

app.post("/api/admin/zoho-config", async (req, res) => {
  try {
    const decoded = await verifyBearerToken(req);
    if (!isAdminToken(decoded)) {
      return res.status(403).json({ error: "Admin access required." });
    }
    const rawApiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey : "";
    const apiKey = normalizeZohoApiKey(rawApiKey) || runtimeZohoConfig?.apiKey || "";
    const fromEmail = typeof req.body?.fromEmail === "string" ? req.body.fromEmail.trim() : "";
    const fromName =
      typeof req.body?.fromName === "string"
        ? req.body.fromName.trim().slice(0, 120)
        : "SocialPulse AI";
    const transport = normalizeTransport(req.body?.transport);
    const rawApiUrl =
      typeof req.body?.apiUrl === "string" && req.body.apiUrl.trim()
        ? req.body.apiUrl.trim()
        : DEFAULT_ZOHO_API_URL;
    const rawSmtpHost =
      typeof req.body?.smtpHost === "string" && req.body.smtpHost.trim()
        ? req.body.smtpHost.trim()
        : DEFAULT_ZOHO_SMTP_HOST;
    const smtpPort = normalizeSmtpPort(req.body?.smtpPort);
    const smtpUser =
      typeof req.body?.smtpUser === "string" && req.body.smtpUser.trim()
        ? req.body.smtpUser.trim().slice(0, 254)
        : DEFAULT_ZOHO_SMTP_USER;

    if (!apiKey || apiKey.length > 512) {
      return res.status(400).json({ error: "Please provide a valid SMTP password or Zoho token." });
    }
    if (!isValidEmailAddress(fromEmail)) {
      return res.status(400).json({ error: "Please enter a valid verified sender email address." });
    }
    const apiUrl = validateZohoEndpointUrl(rawApiUrl);
    const smtpHost = validateSmtpHost(rawSmtpHost);

    runtimeZohoConfig = {
      apiKey,
      fromEmail,
      fromName: fromName || "SocialPulse AI",
      apiUrl,
      transport,
      smtpHost,
      smtpPort,
      smtpUser,
    };

    res.json({
      configured: true,
      source: "admin",
      transport: runtimeZohoConfig.transport,
      fromEmail: runtimeZohoConfig.fromEmail,
      fromName: runtimeZohoConfig.fromName,
      apiUrl: runtimeZohoConfig.apiUrl,
      smtpHost: runtimeZohoConfig.smtpHost,
      smtpPort: runtimeZohoConfig.smtpPort,
      smtpUser: runtimeZohoConfig.smtpUser,
      keyHint: maskApiKeyHint(runtimeZohoConfig.apiKey),
    });
  } catch (err: any) {
    res
      .status(err?.status || 500)
      .json({ error: err?.message || "Could not save email configuration." });
  }
});

app.delete("/api/admin/zoho-config", async (req, res) => {
  try {
    const decoded = await verifyBearerToken(req);
    if (!isAdminToken(decoded)) {
      return res.status(403).json({ error: "Admin access required." });
    }
    runtimeZohoConfig = null;
    res.json({ cleared: true });
  } catch (err: any) {
    res.status(err?.status || 401).json({ error: err?.message || "Unauthorized" });
  }
});

app.post("/api/admin/zoho-test", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    if (!isAdminToken(decoded)) {
      return res.status(403).json({ error: "Admin access required." });
    }
    const recipient = String(req.body?.to || decoded.email || "").trim();
    if (!isValidEmailAddress(recipient)) {
      return res.status(400).json({ error: "Enter a valid test recipient email address." });
    }

    let overrideConfig: ZohoConfigValue | undefined;
    const rawKey = typeof req.body?.apiKey === "string" ? normalizeZohoApiKey(req.body.apiKey) : "";
    const fromEmail = typeof req.body?.fromEmail === "string" ? req.body.fromEmail.trim() : "";
    const fromName = typeof req.body?.fromName === "string" ? req.body.fromName.trim() : "SocialPulse AI";
    const transport = normalizeTransport(req.body?.transport);
    const apiUrl =
      typeof req.body?.apiUrl === "string" && req.body.apiUrl.trim()
        ? req.body.apiUrl.trim()
        : DEFAULT_ZOHO_API_URL;
    const smtpHost =
      typeof req.body?.smtpHost === "string" && req.body.smtpHost.trim()
        ? req.body.smtpHost.trim()
        : DEFAULT_ZOHO_SMTP_HOST;
    const smtpPort = normalizeSmtpPort(req.body?.smtpPort);
    const smtpUser =
      typeof req.body?.smtpUser === "string" && req.body.smtpUser.trim()
        ? req.body.smtpUser.trim()
        : DEFAULT_ZOHO_SMTP_USER;

    if (rawKey && fromEmail) {
      if (!isValidEmailAddress(fromEmail)) {
        return res.status(400).json({ error: "Enter a valid sender email address." });
      }
      overrideConfig = {
        apiKey: rawKey,
        fromEmail,
        fromName: fromName || "SocialPulse AI",
        apiUrl: validateZohoEndpointUrl(apiUrl),
        transport,
        smtpHost: validateSmtpHost(smtpHost),
        smtpPort,
        smtpUser,
      };
    }

    await sendZohoEmail({
      toEmail: recipient,
      subject: "SocialPulse transactional email test",
      htmlBody: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#17191D;max-width:520px;margin:0 auto;line-height:1.6;">
          <h2 style="font-size:18px;font-weight:600;margin:0 0 8px;">Transactional email connected</h2>
          <p style="font-size:14px;color:#454A54;margin:0;">This test email confirms your Zoho CPaaS ${transport.toUpperCase()} settings and sender address are working in SocialPulse AI.</p>
        </div>
      `,
      overrideConfig,
      decoded,
      idToken,
    });

    res.json({ sent: true, to: recipient, transport });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Test email failed." });
  }
});

app.post("/api/email/welcome", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    const config = await resolveZohoConfig(decoded, idToken);
    if (!config.configured) {
      return res.json({ sent: false, configured: false });
    }
    if (!decoded.email || !decoded.email_verified || !isValidEmailAddress(decoded.email)) {
      return res.status(400).json({ error: "A verified email address is required." });
    }

    const name = escapeHtml(decoded.name || decoded.email.split("@")[0]);
    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #17191D; max-width: 560px; margin: 0 auto; line-height: 1.6;">
        <h2 style="font-size: 20px; font-weight: 600; margin-bottom: 12px;">Welcome to SocialPulse, ${name}</h2>
        <p style="font-size: 14px; color: #454A54;">Your workspace is now connected to your Google account. Any content or business research briefs you save stay synced across devices.</p>
      </div>
    `;

    await sendZohoEmail({
      toEmail: decoded.email,
      toName: String(decoded.name || ""),
      subject: "Your SocialPulse workspace is ready",
      htmlBody,
      decoded,
      idToken,
    });

    res.json({ sent: true, configured: true });
  } catch (err: any) {
    const status = typeof err?.status === "number" ? err.status : 500;
    const message = err?.message || "Could not send welcome email.";
    res.status(status).json({ error: message });
  }
});

app.post("/api/email/send-brief", async (req, res) => {
  try {
    const idToken = getBearerToken(req);
    const decoded = await verifyBearerToken(req);
    const recipient = String(req.body?.to || decoded.email || "").trim();
    if (!isValidEmailAddress(recipient)) {
      return res.status(400).json({ error: "Please provide a valid recipient email address." });
    }

    const rawUrl = String(req.body?.url || "").trim();
    const safeSourceUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 2048) : "";
    const data = req.body?.data;
    if (!data || typeof data !== "object") {
      return res.status(400).json({ error: "Brief content is required." });
    }

    const siteTitle = String(data.siteTitle || "SocialPulse Content Brief").slice(0, 200);
    const summary = String(data.summary || "").slice(0, 8000);
    const takeaways = Array.isArray(data.keyTakeaways)
      ? data.keyTakeaways.slice(0, 12).map((t: unknown) => `<li>${escapeHtml(String(t).slice(0, 500))}</li>`).join("")
      : "";
    const slides = Array.isArray(data.instagramCarousel)
      ? data.instagramCarousel
          .slice(0, 12)
          .map(
            (s: any, idx: number) =>
              `<div style="padding:12px 0;border-bottom:1px solid #E7E9ED;">
                <div style="font-size:12px;color:#727782;font-family:monospace;">Slide ${escapeHtml(s?.slideNumber || idx + 1)}</div>
                <div style="font-size:14px;font-weight:600;color:#17191D;margin-top:2px;">${escapeHtml(String(s?.title || "").slice(0, 240))}</div>
                <div style="font-size:13.5px;color:#454A54;margin-top:4px;">${escapeHtml(String(s?.content || "").slice(0, 1500))}</div>
              </div>`
          )
          .join("")
      : "";
    const captionHook = escapeHtml(String(data.instagramCaption?.hook || "").slice(0, 1500));
    const captionBody = escapeHtml(String(data.instagramCaption?.body || "").slice(0, 5000)).replace(/\n/g, "<br/>");
    const captionCta = escapeHtml(String(data.instagramCaption?.cta || "").slice(0, 1500));
    const hashtags = Array.isArray(data.hashtags)
      ? escapeHtml(data.hashtags.slice(0, 40).map((h: unknown) => String(h)).join(" "))
      : "";
    const reelsHook = escapeHtml(String(data.reelsScript?.hook || "").slice(0, 1500));
    const reelsVisuals = escapeHtml(String(data.reelsScript?.visuals || "").slice(0, 3000));
    const reelsScript = escapeHtml(String(data.reelsScript?.script || "").slice(0, 6000)).replace(/\n/g, "<br/>");
    const reelsAudio = escapeHtml(String(data.reelsScript?.audio || "").slice(0, 1200));

    const rb = data.researchBrief && typeof data.researchBrief === "object" ? data.researchBrief : null;
    const researchHtml = rb
      ? `<h2 style="font-size:13px;font-weight:600;color:#727782;text-transform:uppercase;letter-spacing:0.04em;margin:22px 0 8px;">Business Research Brief</h2>
         <p style="font-size:14px;color:#17191D;margin:0 0 8px;">${escapeHtml(String(rb.executiveBrief || "").slice(0, 3000))}</p>
         <p style="font-size:13.5px;color:#454A54;margin:0 0 4px;"><strong>Audience:</strong> ${escapeHtml(String(rb.targetAudience || "").slice(0, 1000))}</p>
         <p style="font-size:13.5px;color:#454A54;margin:0 0 4px;"><strong>Value Proposition:</strong> ${escapeHtml(String(rb.valueProposition || "").slice(0, 1000))}</p>
         <p style="font-size:13.5px;color:#454A54;margin:0;"><strong>Business Model Signals:</strong> ${escapeHtml(String(rb.businessModel || "").slice(0, 1000))}</p>`
      : "";

    const htmlBody = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#17191D;max-width:640px;margin:0 auto;padding:24px;background:#FFFFFF;border:1px solid #E7E9ED;border-radius:8px;line-height:1.6;">
        <div style="font-size:12px;color:#727782;margin-bottom:4px;">SocialPulse Brief</div>
        <h1 style="font-size:22px;font-weight:600;margin:0 0 8px 0;">${escapeHtml(siteTitle)}</h1>
        ${
          safeSourceUrl
            ? `<p style="font-size:12.5px;margin:0 0 20px 0;"><a href="${escapeHtml(safeSourceUrl)}" style="color:#2563EB;text-decoration:none;">${escapeHtml(safeSourceUrl)}</a></p>`
            : ""
        }
        <h2 style="font-size:13px;font-weight:600;color:#727782;text-transform:uppercase;letter-spacing:0.04em;margin:20px 0 8px;">Summary</h2>
        <p style="font-size:14px;color:#17191D;margin:0;">${escapeHtml(summary).replace(/\n/g, "<br/>")}</p>
        ${researchHtml}
        ${
          takeaways
            ? `<h2 style="font-size:13px;font-weight:600;color:#727782;text-transform:uppercase;letter-spacing:0.04em;margin:22px 0 8px;">Key Takeaways</h2><ul style="font-size:14px;color:#17191D;padding-left:20px;margin:0;">${takeaways}</ul>`
            : ""
        }
        ${
          slides
            ? `<h2 style="font-size:13px;font-weight:600;color:#727782;text-transform:uppercase;letter-spacing:0.04em;margin:22px 0 4px;">Carousel Slides</h2>${slides}`
            : ""
        }
        <h2 style="font-size:13px;font-weight:600;color:#727782;text-transform:uppercase;letter-spacing:0.04em;margin:22px 0 8px;">Caption & Hashtags</h2>
        <div style="background:#F8F9FB;border:1px solid #E7E9ED;border-radius:6px;padding:14px;font-size:14px;color:#17191D;">
          <p style="margin:0 0 10px 0;font-weight:600;">${captionHook}</p>
          <p style="margin:0 0 10px 0;">${captionBody}</p>
          <p style="margin:0 0 10px 0;">${captionCta}</p>
          <p style="margin:0;font-family:monospace;font-size:12.5px;color:#454A54;">${hashtags}</p>
        </div>
        <h2 style="font-size:13px;font-weight:600;color:#727782;text-transform:uppercase;letter-spacing:0.04em;margin:22px 0 8px;">Reels Script</h2>
        <div style="font-size:13.5px;color:#17191D;">
          <p style="margin:0 0 6px;"><strong>0–3s Hook:</strong> ${reelsHook}</p>
          <p style="margin:0 0 6px;"><strong>Visuals:</strong> ${reelsVisuals}</p>
          <p style="margin:0 0 6px;"><strong>Voiceover:</strong><br/>${reelsScript}</p>
          <p style="margin:0;"><strong>Audio:</strong> ${reelsAudio}</p>
        </div>
      </div>
    `;

    await sendZohoEmail({
      toEmail: recipient,
      subject: `Brief: ${siteTitle}`,
      htmlBody,
      decoded,
      idToken,
    });

    res.json({ sent: true });
  } catch (err: any) {
    const status = typeof err?.status === "number" ? err.status : 500;
    const message = err?.message || "Could not send content brief email.";
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
