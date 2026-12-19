export type PrimaryPurpose = "content" | "research";
export type PurposeMode = "content" | "balanced" | "research";
export type AIProvider = "gemini" | "openrouter";

export interface AdvancedResearchConfig {
  enabled: boolean;
  depth: "standard" | "deep";
  maxSources: 5 | 10 | 20 | 30;
  includeNews: boolean;
  includeOfficialSources: boolean;
  includeFinancial: boolean;
  includeContradictory: boolean;
  dateRange: "all" | "12m" | "3m" | "30d";
}

export interface UserPreferences {
  displayName: string;
  email: string;
  photoURL: string;
  welcomeEmailSent: boolean;
  onboardingCompleted: boolean;
  primaryPurpose: PrimaryPurpose;
  purposeBalance: number; // 0 = Content Creation, 100 = Business Research
  brandContext: string;
  defaultRecipientEmail: string;
  preferredProvider: AIProvider;
  openRouterModel: string;
}

export interface ProviderConfigStatus {
  geminiConfigured: boolean;
  openRouterConfigured: boolean;
  zohoConfigured: boolean;
  openRouterDefaultModel: string;
}

export interface AccessStatus {
  isAdmin: boolean;
  hasFreeGeminiAccess: boolean;
}

export interface GeminiAllowlistEntry {
  email: string;
  emailKey: string;
  enabled: boolean;
  note: string;
  addedBy: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type EmailTransport = "smtp" | "api";

export interface AdminZohoConfig {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  apiUrl: string;
  transport: EmailTransport;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  updatedBy?: string;
  updatedAtIso?: string;
}

export interface AdminZohoStatus {
  configured: boolean;
  source: "admin" | "env" | "none";
  transport: EmailTransport;
  fromEmail: string;
  fromName: string;
  apiUrl: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  keyHint: string;
}

export interface CarouselSlide {
  slideNumber: number;
  title: string;
  content: string;
}

export interface InstagramCaption {
  hook: string;
  body: string;
  cta: string;
}

export interface ReelsScript {
  visuals: string;
  hook: string;
  script: string;
  audio: string;
}

export interface ResearchBrief {
  executiveBrief: string;
  targetAudience: string;
  valueProposition: string;
  businessModel: string;
  competitiveAngles: string[];
  opportunities: string[];
  risks: string[];
}

export type ClaimVerificationStatus =
  | "CORROBORATED"
  | "PRIMARY-SOURCE CONFIRMED"
  | "PARTIALLY VERIFIED"
  | "CONFLICTING EVIDENCE"
  | "UNVERIFIED"
  | "OUTDATED";

export interface ClaimLedgerItem {
  claimId: string;
  claim: string;
  subject: string;
  supportingSources: string[];
  contradictingSources: string[];
  evidenceExcerpts: string[];
  status: ClaimVerificationStatus;
  confidenceScore: number;
  notes?: string;
}

export interface ResearchSource {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  publishedDate?: string;
  isPrimary?: boolean;
  isContradictory?: boolean;
}

export interface AdvancedResearchDocument {
  coverPage: {
    title: string;
    subtitle: string;
    subject: string;
    generatedAt: string;
    depth: string;
    sourceCount: number;
  };
  executiveSummary: string;
  subjectProfile: {
    name: string;
    category: string;
    entities: string[];
    foundedOrDate?: string;
    keyMetrics?: string[];
  };
  detailedResearch: string;
  claimVerificationMatrix: ClaimLedgerItem[];
  contradictionsAndDiscrepancies: string[];
  findingsAndConclusions: string;
  sourceRegister: ResearchSource[];
}

export interface RelatedPage {
  url: string;
  title: string;
  snippet: string;
}

export interface AnalysisData {
  siteTitle: string;
  summary: string;
  keyTakeaways: string[];
  instagramCarousel: CarouselSlide[];
  instagramCaption: InstagramCaption;
  reelsScript: ReelsScript;
  hashtags: string[];
  purposeMode?: PurposeMode;
  purposeBalance?: number;
  researchBrief?: ResearchBrief | null;
  advancedResearch?: AdvancedResearchDocument | null;
  providerUsed?: string;
}

export interface ExtractionMeta {
  method: "direct" | "url_context" | "advanced_research";
  httpStatus: number | null;
  metaTitle: string | null;
  metaDescription: string | null;
  contentLength: number;
  excerpt: string | null;
  note: string;
  relatedPages?: RelatedPage[];
  advancedSourcesCount?: number;
}

export type ProcessingStageId =
  | "queued"
  | "fetching"
  | "extracting"
  | "processing"
  | "advanced_search"
  | "verifying"
  | "completed"
  | "failed";

export interface StageLogEntry {
  stage: ProcessingStageId;
  failedStage?: ProcessingStageId;
  message: string;
  timestamp: string;
  elapsedMs: number;
  httpStatus?: number | null;
}

export interface SavedPost {
  id: string;
  url: string;
  title: string;
  createdAt: string;
  data: AnalysisData;
  extractionMeta?: ExtractionMeta | null;
  durationMs?: number | null;
  synced?: boolean;
  updatedAtIso?: string;
}

export type WorkspaceView = "overview" | "processing" | "studio" | "library" | "settings" | "admin";
export type StudioTab = "overview" | "research" | "advanced" | "carousel" | "caption" | "reels";

export function purposeModeFromBalance(balance: number): PurposeMode {
  if (balance <= 35) return "content";
  if (balance >= 65) return "research";
  return "balanced";
}
