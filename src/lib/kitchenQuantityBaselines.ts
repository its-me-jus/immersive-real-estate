import type { ScopeQuantities } from "@/lib/scope";

/** Visual kitchen scale used by multimodal scope estimation (T‑shirt sizing). */
export type KitchenSizeTier = "small" | "medium" | "large";

/**
 * Standard planning quantities per kitchen scale.
 * Used as anchors for AI-assisted estimates without asking users for exact dimensions.
 */
export const KITCHEN_QUANTITY_BASELINES: Record<KitchenSizeTier, ScopeQuantities> = {
  small: {
    cabinetLm: 4,
    countertopM2: 3,
    floorAreaM2: 10,
    fixtureCount: 4,
    paintAreaM2: 14
  },
  medium: {
    cabinetLm: 7,
    countertopM2: 5,
    floorAreaM2: 15,
    fixtureCount: 6,
    paintAreaM2: 22
  },
  large: {
    cabinetLm: 12,
    countertopM2: 9,
    floorAreaM2: 25,
    fixtureCount: 8,
    paintAreaM2: 36
  }
};

export const KITCHEN_SIZE_TIER_LABELS: Record<KitchenSizeTier, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large"
};
