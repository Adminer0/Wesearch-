import type { AnalysisData, ExtractionMeta } from "../types";

export function getHostname(url: string): string {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatFullCaption(data: AnalysisData): string {
  const hook = data.instagramCaption?.hook || "";
  const body = data.instagramCaption?.body || "";
  const cta = data.instagramCaption?.cta || "";
  const tags = Array.isArray(data.hashtags) ? data.hashtags.join(" ") : "";
  return [hook, body, cta, tags].filter(Boolean).join("\n\n");
}

export function buildMarkdownBrief(
  url: string,
  data: AnalysisData,
  extractionMeta?: ExtractionMeta | null
): string {
  const lines: string[] = [
    `# ${data.siteTitle}`,
    ``,
    `Source: ${url}`,
    ...(extractionMeta
      ? [
          `Extraction: ${
            extractionMeta.method === "direct" ? "Direct HTML fetch" : "URL context reader"
          }${
            extractionMeta.contentLength
              ? ` (${extractionMeta.contentLength.toLocaleString()} characters)`
              : ""
          }`,
        ]
      : []),
    ``,
    `## Summary`,
    ``,
    data.summary,
    ``,
    `## Key Takeaways`,
    ``,
    ...data.keyTakeaways.map((t, i) => `${i + 1}. ${t}`),
    ``,
    `## Instagram Carousel (${data.instagramCarousel.length} Slides)`,
    ``,
    ...data.instagramCarousel.flatMap((s) => [
      `### Slide ${s.slideNumber}: ${s.title}`,
      ``,
      s.content,
      ``,
    ]),
    `## Instagram Caption`,
    ``,
    data.instagramCaption.hook,
    ``,
    data.instagramCaption.body,
    ``,
    data.instagramCaption.cta,
    ``,
    data.hashtags.join(" "),
    ``,
    `## 30s Reels Script`,
    ``,
    `- **0–3s Hook:** ${data.reelsScript.hook}`,
    `- **Visuals:** ${data.reelsScript.visuals}`,
    `- **Voiceover:** ${data.reelsScript.script}`,
    `- **Audio:** ${data.reelsScript.audio}`,
    ``,
  ];

  if (data.researchBrief) {
    lines.push(
      `## Business Research Brief`,
      ``,
      `### Executive Brief`,
      ``,
      data.researchBrief.executiveBrief,
      ``,
      `### Target Audience`,
      ``,
      data.researchBrief.targetAudience,
      ``,
      `### Value Proposition`,
      ``,
      data.researchBrief.valueProposition,
      ``,
      `### Business Model & Pricing Signals`,
      ``,
      data.researchBrief.businessModel,
      ``
    );
    if (data.researchBrief.competitiveAngles.length > 0) {
      lines.push(`### Competitive Angles`, ``, ...data.researchBrief.competitiveAngles.map((a) => `- ${a}`), ``);
    }
    if (data.researchBrief.opportunities.length > 0) {
      lines.push(`### Growth Opportunities`, ``, ...data.researchBrief.opportunities.map((a) => `- ${a}`), ``);
    }
    if (data.researchBrief.risks.length > 0) {
      lines.push(`### Risks & Gaps`, ``, ...data.researchBrief.risks.map((a) => `- ${a}`), ``);
    }
  }

  if (extractionMeta?.relatedPages && extractionMeta.relatedPages.length > 0) {
    lines.push(
      `## Related Pages Scraped`,
      ``,
      ...extractionMeta.relatedPages.map((p) => `- [${p.title || p.url}](${p.url})`),
      ``
    );
  }

  return lines.join("\n");
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function downloadWordDocument(filename: string, content: string): void {
  const htmlContent = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head><meta charset='utf-8'><title>${filename}</title></head>
    <body style="font-family:Arial,sans-serif;line-height:1.6;color:#17191D;padding:20px;">
      ${content.replace(/\n/g, "<br/>")}
    </body>
    </html>
  `;
  const blob = new Blob([htmlContent], { type: "application/msword;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function printBrandedPdf(url: string, data: AnalysisData): void {
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    window.print();
    return;
  }

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${data.siteTitle} — Wesearch AI Branded Report</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #17191D; line-height: 1.6; max-width: 800px; margin: 40px auto; padding: 0 20px; }
        .header { border-bottom: 2px solid #2563EB; padding-bottom: 16px; margin-bottom: 24px; }
        .brand { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #2563EB; }
        h1 { font-size: 24px; font-weight: 700; margin: 6px 0 4px; }
        .meta { font-size: 13px; color: #727782; font-family: monospace; }
        h2 { font-size: 16px; font-weight: 600; color: #17191D; margin-top: 28px; border-bottom: 1px solid #E7E9ED; padding-bottom: 6px; }
        p, li { font-size: 14px; color: #374151; }
        .slide { background: #F8F9FB; border: 1px solid #E7E9ED; border-radius: 8px; padding: 16px; margin-bottom: 12px; page-break-inside: avoid; }
        .slide-num { font-size: 12px; font-family: monospace; color: #2563EB; font-weight: 600; }
        @media print {
          body { margin: 20px; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="brand">Wesearch AI Intelligence Report</div>
        <h1>${data.siteTitle}</h1>
        <div class="meta">Source URL: ${url} · Generated on ${new Date().toLocaleDateString()}</div>
      </div>

      <h2>Executive Summary</h2>
      <p>${data.summary}</p>

      <h2>Key Takeaways</h2>
      <ol>
        ${data.keyTakeaways.map((t) => `<li>${t}</li>`).join("")}
      </ol>

      <h2>Instagram Carousel (${data.instagramCarousel.length} Slides)</h2>
      ${data.instagramCarousel.map((s) => `
        <div class="slide">
          <div class="slide-num">Slide ${s.slideNumber}</div>
          <strong>${s.title}</strong>
          <p>${s.content}</p>
        </div>
      `).join("")}

      <h2>Caption &amp; Hashtags</h2>
      <p><strong>Hook:</strong> ${data.instagramCaption.hook}</p>
      <p>${data.instagramCaption.body}</p>
      <p><strong>CTA:</strong> ${data.instagramCaption.cta}</p>
      <p style="font-family:monospace;font-size:13px;color:#2563EB;">${data.hashtags.join(" ")}</p>

      <h2>Reels Script</h2>
      <p><strong>0–3s Hook:</strong> ${data.reelsScript.hook}</p>
      <p><strong>Visuals:</strong> ${data.reelsScript.visuals}</p>
      <p><strong>Voiceover:</strong> ${data.reelsScript.script}</p>
      <p><strong>Audio:</strong> ${data.reelsScript.audio}</p>

      <script>
        window.onload = function() {
          setTimeout(() => { window.print(); }, 400);
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
}

