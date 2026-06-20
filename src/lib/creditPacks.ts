/** DymondSpaces workspace credit packs — amounts in ZAR cents (Yoco minor units). */

export type CreditPackId = "single" | "starter" | "standard" | "refinement";

export type CreditPack = {
  id: CreditPackId;
  name: string;
  /** Workspace credits granted on purchase (0 for refinement). */
  credits: number;
  amountZarCents: number;
  priceLabel: string;
  perProjectLabel: string;
  headline: string;
  description: string;
  badge?: string;
  /** Refinement packs add concept generations to the current workspace instead of credits. */
  grantsWorkspaceCredits?: boolean;
  conceptGenerationsBonus?: number;
};

export const CREDIT_PACKS: Record<CreditPackId, CreditPack> = {
  single: {
    id: "single",
    name: "Single workspace",
    credits: 1,
    amountZarCents: 34_900,
    priceLabel: "R349",
    perProjectLabel: "R349 per paid room",
    headline: "One room / kitchen",
    description:
      "A paid workspace for one serious room: Vision blueprint, Studio AI, scope assist, and dossier export.",
    grantsWorkspaceCredits: true
  },
  starter: {
    id: "starter",
    name: "Starter pack",
    credits: 5,
    amountZarCents: 99_900,
    priceLabel: "R999",
    perProjectLabel: "R200 per paid room",
    headline: "5 room workspaces",
    description: "For designers validating active leads. Each credit unlocks one room/client workspace.",
    badge: "Designer starter",
    grantsWorkspaceCredits: true
  },
  standard: {
    id: "standard",
    name: "Studio pack",
    credits: 20,
    amountZarCents: 249_900,
    priceLabel: "R2,499",
    perProjectLabel: "R125 per paid room",
    headline: "20 room workspaces",
    description: "For active studios and reps turning fast consults into scoped prospects.",
    badge: "Best value",
    grantsWorkspaceCredits: true
  },
  refinement: {
    id: "refinement",
    name: "Refinement pack",
    credits: 0,
    amountZarCents: 9_900,
    priceLabel: "R99",
    perProjectLabel: "+10 concept generations",
    headline: "Refinement boost",
    description:
      "Adds 10 more concept generations to your current unlocked workspace. Does not consume a workspace credit.",
    grantsWorkspaceCredits: false,
    conceptGenerationsBonus: 10
  }
};

export const CREDIT_PACK_LIST: CreditPack[] = [
  CREDIT_PACKS.single,
  CREDIT_PACKS.starter,
  CREDIT_PACKS.standard
];

export const REFINEMENT_PACK = CREDIT_PACKS.refinement;

export const DEFAULT_CREDIT_PACK_ID: CreditPackId = "standard";

/** @deprecated Use CREDIT_PACKS.standard — legacy constant for old checkouts */
export const LEGACY_PILOT_PACK_AMOUNT_ZAR_CENTS = 150_000;

export function getCreditPack(id: string | undefined | null): CreditPack | null {
  if (!id) return null;
  const key = id.trim() as CreditPackId;
  return CREDIT_PACKS[key] ?? null;
}

export function formatPackLabel(pack: CreditPack): string {
  return `DymondSpaces — ${pack.credits} workspace credit${pack.credits === 1 ? "" : "s"}`;
}

export type ResolvedCreditGrant = {
  pack: CreditPack | null;
  credits: number;
};

/** Map Yoco checkout / webhook metadata (+ optional paid amount) to credits granted. */
export function resolveCreditsFromPaymentMetadata(
  metadata: Record<string, string>,
  amountCents?: number | null
): ResolvedCreditGrant {
  const packId = metadata.pack_id?.trim();
  const pack = getCreditPack(packId);

  if (pack) {
    if (amountCents != null && amountCents !== pack.amountZarCents) {
      console.warn(
        `credit pack amount mismatch: pack=${pack.id} expected=${pack.amountZarCents} got=${amountCents}`
      );
    }
    if (pack.grantsWorkspaceCredits === false) {
      return { pack, credits: 0 };
    }
    return { pack, credits: pack.credits };
  }

  const creditsRaw = metadata.credits?.trim();
  if (creditsRaw) {
    const parsed = Number.parseInt(creditsRaw, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return { pack: null, credits: parsed };
    }
  }

  // Legacy R1,500 / 10-credit checkout (pre-2026 pricing)
  if (metadata.type === "pilot_pack") {
    const legacyCredits = 10;
    if (amountCents == null || amountCents >= LEGACY_PILOT_PACK_AMOUNT_ZAR_CENTS) {
      return { pack: null, credits: legacyCredits };
    }
  }

  return { pack: null, credits: 0 };
}

export function checkoutMetadataForPack(
  pack: CreditPack,
  userId?: string | null,
  projectId?: string | null
): Record<string, string> {
  const isRefinement = pack.id === "refinement";
  return {
    product: "dymondspaces",
    type: isRefinement ? "refinement_pack" : "credit_pack",
    pack_id: pack.id,
    credits: String(pack.credits),
    label: isRefinement ? `DymondSpaces — Refinement (+${pack.conceptGenerationsBonus ?? 10} concepts)` : formatPackLabel(pack),
    amount_cents: String(pack.amountZarCents),
    ...(pack.conceptGenerationsBonus
      ? { concept_bonus: String(pack.conceptGenerationsBonus) }
      : {}),
    ...(projectId ? { project_id: projectId } : {}),
    ...(userId ? { user_id: userId } : {})
  };
}
