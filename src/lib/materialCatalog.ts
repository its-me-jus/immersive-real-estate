/**
 * Trade-oriented indicative ZAR rates per unit (lm, m², or counted item).
 * - Fixtures are priced per counted item (taps, sinks, lights), not as a whole-room pack.
 * - Wastage applies to material cost only; labor is quantity × laborRate.
 * - Vision budget tiers (refresh | standard-replace | luxury) map to material `tier` values.
 */
import type { BudgetTierId } from "@/lib/intake";

export type MaterialCategory = {
  id: string;
  name: string;
  description: string;
  quantityKey: "cabinetLm" | "countertopM2" | "floorAreaM2" | "fixtureCount" | "paintAreaM2";
};

export type MaterialOption = {
  id: string;
  categoryId: MaterialCategory["id"];
  label: string;
  unit: "lm" | "m2" | "item";
  unitOfMeasure: "linear meter" | "m²" | "item";
  materialRate: number;
  laborRate: number;
  wastageFactor: number;
  tier: "refresh" | "standard" | "luxury";
};

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  {
    id: "cabinetry",
    name: "Cabinetry",
    description: "Carcasses, doors, drawers, and hardware per linear meter.",
    quantityKey: "cabinetLm"
  },
  {
    id: "countertops",
    name: "Countertops",
    description: "Worktop materials and install per square meter.",
    quantityKey: "countertopM2"
  },
  {
    id: "flooring",
    name: "Flooring",
    description: "Tile or timber finish per square meter.",
    quantityKey: "floorAreaM2"
  },
  {
    id: "fixtures",
    name: "Fixtures and fittings",
    description: "Taps, sinks, and lighting per item (count each fitting).",
    quantityKey: "fixtureCount"
  },
  {
    id: "finishes",
    name: "Paint and finishes",
    description: "Prep and paint rates per square meter.",
    quantityKey: "paintAreaM2"
  }
];

export const MATERIAL_OPTIONS: MaterialOption[] = [
  {
    id: "cabinet_budget",
    categoryId: "cabinetry",
    label: "Budget melamine",
    unit: "lm",
    unitOfMeasure: "linear meter",
    materialRate: 2200,
    laborRate: 1000,
    wastageFactor: 1.05,
    tier: "refresh"
  },
  {
    id: "cabinet_mid",
    categoryId: "cabinetry",
    label: "Mid premium board",
    unit: "lm",
    unitOfMeasure: "linear meter",
    materialRate: 4350,
    laborRate: 1500,
    wastageFactor: 1.05,
    tier: "standard"
  },
  {
    id: "cabinet_premium",
    categoryId: "cabinetry",
    label: "Custom premium joinery",
    unit: "lm",
    unitOfMeasure: "linear meter",
    materialRate: 8500,
    laborRate: 2200,
    wastageFactor: 1.06,
    tier: "luxury"
  },

  {
    id: "counter_laminate",
    categoryId: "countertops",
    label: "Laminate tops",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 800,
    laborRate: 230,
    wastageFactor: 1.1,
    tier: "refresh"
  },
  {
    id: "counter_quartz",
    categoryId: "countertops",
    label: "Quartz tops",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 2900,
    laborRate: 520,
    wastageFactor: 1.1,
    tier: "standard"
  },
  {
    id: "counter_marble",
    categoryId: "countertops",
    label: "Marble / engineered stone",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 4600,
    laborRate: 780,
    wastageFactor: 1.12,
    tier: "luxury"
  },

  {
    id: "floor_tile",
    categoryId: "flooring",
    label: "Porcelain tile",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 380,
    laborRate: 170,
    wastageFactor: 1.15,
    tier: "refresh"
  },
  {
    id: "floor_engineered",
    categoryId: "flooring",
    label: "Engineered wood",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 980,
    laborRate: 280,
    wastageFactor: 1.12,
    tier: "standard"
  },
  {
    id: "floor_solid",
    categoryId: "flooring",
    label: "Solid hardwood",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 1750,
    laborRate: 420,
    wastageFactor: 1.12,
    tier: "luxury"
  },

  {
    id: "fixtures_basic",
    categoryId: "fixtures",
    label: "Basic fixtures (per item)",
    unit: "item",
    unitOfMeasure: "item",
    materialRate: 850,
    laborRate: 350,
    wastageFactor: 1,
    tier: "refresh"
  },
  {
    id: "fixtures_balanced",
    categoryId: "fixtures",
    label: "Standard fixtures (per item)",
    unit: "item",
    unitOfMeasure: "item",
    materialRate: 1600,
    laborRate: 500,
    wastageFactor: 1,
    tier: "standard"
  },
  {
    id: "fixtures_premium",
    categoryId: "fixtures",
    label: "Premium fixtures (per item)",
    unit: "item",
    unitOfMeasure: "item",
    materialRate: 3500,
    laborRate: 900,
    wastageFactor: 1,
    tier: "luxury"
  },

  {
    id: "finish_paint_standard",
    categoryId: "finishes",
    label: "Standard paint finish",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 55,
    laborRate: 40,
    wastageFactor: 1.08,
    tier: "refresh"
  },
  {
    id: "finish_paint_premium",
    categoryId: "finishes",
    label: "Premium paint finish",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 95,
    laborRate: 45,
    wastageFactor: 1.08,
    tier: "standard"
  },
  {
    id: "finish_architect",
    categoryId: "finishes",
    label: "Architectural finish spec",
    unit: "m2",
    unitOfMeasure: "m²",
    materialRate: 145,
    laborRate: 58,
    wastageFactor: 1.1,
    tier: "luxury"
  }
];

/** Material tier aligned with Vision intake budget selection. */
export function budgetTierToMaterialTier(
  budgetTier?: BudgetTierId | string
): MaterialOption["tier"] {
  if (budgetTier === "refresh") return "refresh";
  if (budgetTier === "luxury") return "luxury";
  return "standard";
}

export function getDefaultSelectionsForBudgetTier(
  budgetTier?: BudgetTierId | string
): Record<string, string> {
  const materialTier = budgetTierToMaterialTier(budgetTier);
  const selections: Record<string, string> = {};
  for (const category of MATERIAL_CATEGORIES) {
    const match = MATERIAL_OPTIONS.find(
      (option) => option.categoryId === category.id && option.tier === materialTier
    );
    if (match) {
      selections[category.id] = match.id;
    }
  }
  return selections;
}

/** Standard-replace defaults when Vision tier is unknown. */
export const DEFAULT_SELECTIONS: Record<string, string> =
  getDefaultSelectionsForBudgetTier("standard-replace");
