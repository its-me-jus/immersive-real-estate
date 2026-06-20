/** Bucket for Step 2 concept renders uploaded from the studio client. */
export const CONCEPT_IMAGES_BUCKET = "concept-images";

/**
 * True when `url` is an HTTPS public object URL for this project's Supabase Storage
 * `concept-images` bucket (SSRF guard for server-side fetch).
 */
export function isTrustedConceptImagePublicUrl(url: string): boolean {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!base) return false;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:") return false;
    const origin = new URL(base).origin;
    if (u.origin !== origin) return false;
    const prefix = `/storage/v1/object/public/${CONCEPT_IMAGES_BUCKET}/`;
    return u.pathname.startsWith(prefix);
  } catch {
    return false;
  }
}
