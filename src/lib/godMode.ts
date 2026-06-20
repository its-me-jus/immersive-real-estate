function normalizeEmailList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Server-only: comma-separated founder / demo accounts that skip pilot slot checks. */
export function parseGodModeEmails(): string[] {
  return normalizeEmailList(process.env.DYMOND_GOD_MODE_EMAILS);
}

export function isGodModeEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = parseGodModeEmails();
  if (list.length === 0) return false;
  return list.includes(email.trim().toLowerCase());
}
