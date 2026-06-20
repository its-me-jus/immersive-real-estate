/**
 * Restrict server-side fetches that attach GEMINI_API_KEY to Google/Gemini asset hosts only (SSRF guard).
 */
export function isTrustedGeminiDownloadUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return h === "generativelanguage.googleapis.com" || h.endsWith(".googleapis.com");
  } catch {
    return false;
  }
}
