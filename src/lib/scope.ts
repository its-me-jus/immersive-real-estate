import type { KitchenSizeTier } from "@/lib/kitchenQuantityBaselines";

export const SCOPE_BRIEF_STORAGE_KEY = "dymond-scope-brief-v1";
export const SCOPE_AI_SUGGESTION_STORAGE_KEY = "dymond-scope-ai-suggestion-v1";

export const DEFAULT_COMPANY_MARKUP = 1.35;
export const DEFAULT_TAX_RATE = 0.15;

export type ScopeQuantities = {
  cabinetLm: number;
  countertopM2: number;
  floorAreaM2: number;
  fixtureCount: number;
  paintAreaM2: number;
};

export type ScopeLineItem = {
  categoryId: string;
  categoryName: string;
  optionId: string;
  optionLabel: string;
  unitOfMeasure: string;
  quantity: number;
  wastageFactor: number;
  baseMaterialRate: number;
  baseLaborRate: number;
  materialCost: number;
  laborCost: number;
  costBeforeMarkup: number;
  retailLineTotal: number;
};

export type HiddenCostLineItem = {
  id: "demolition-strip-out" | "rubble-skip-bin";
  label: string;
  cost: number;
};

export type ScopeEstimateSettings = {
  companyMarkup: number;
  taxRate: number;
};

export type ScopeTotals = {
  costSubtotal: number;
  retailSubtotal: number;
  hiddenCostsTotal: number;
  subtotalBeforeTax: number;
  vatAmount: number;
  totalWithVat: number;
};

export type ProjectScopeType = "refresh" | "full-replace";

export type ScopeEstimateResult = {
  lineItems: ScopeLineItem[];
  hiddenCosts: HiddenCostLineItem[];
  totals: ScopeTotals;
  projectScopeType: ProjectScopeType;
  settings: ScopeEstimateSettings;
};

export type ScopeBriefV1 = {
  scopeId: string;
  quantities: ScopeQuantities;
  selectedByCategory: Record<string, string>;
  projectScopeType: ProjectScopeType;
  settings: ScopeEstimateSettings;
  lineItems: ScopeLineItem[];
  hiddenCosts: HiddenCostLineItem[];
  totals: ScopeTotals;
  updatedAt: string;
};

export type ScopeAiSuggestionV1 = {
  quantities: ScopeQuantities;
  selectedByCategory: Record<string, string>;
  notes: string[];
  confidence: "low" | "medium" | "high";
  updatedAt: string;
  /** Visual scale inferred when multimodal scope assist ran (optional). */
  inferredKitchenSize?: KitchenSizeTier;
};

