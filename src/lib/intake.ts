export const INTAKE_BRIEF_STORAGE_KEY = "dymond-intake-brief-v1";

export const BUDGET_TIERS = [
  {
    id: "refresh",
    label: "Refresh",
    range: "R40k - R80k",
    description: "Paint and refresh key finishes while keeping the major structure."
  },
  {
    id: "standard-replace",
    label: "Standard Replace",
    range: "R100k - R180k",
    description: "Full replacement of key components with practical mid-range materials."
  },
  {
    id: "luxury",
    label: "Luxury",
    range: "R250k+",
    description: "Premium joinery, high-end fixtures, and custom detailing."
  }
] as const;

export const TIMELINE_OPTIONS = [
  { id: "dreaming", label: "Just dreaming right now" },
  { id: "planning-year", label: "Planning for this year" },
  { id: "ready-demo", label: "Ready to start demolition" }
] as const;

export type BudgetTierId = (typeof BUDGET_TIERS)[number]["id"];
export type TimelineId = (typeof TIMELINE_OPTIONS)[number]["id"];

export type IntakeBriefV1 = {
  intakeId: string;
  goalsText: string;
  /** When true, spatial/layout redesign is allowed and structural lock toggles below are ignored for generation briefs. Omitted in older saved briefs — treated as false. */
  layoutRedesignEnabled?: boolean;
  structuralConstraints: {
    keepPlumbing: boolean;
    keepFloorFinish: boolean;
    keepWindowsDoors: boolean;
  };
  financialProfile: {
    selectedTier: BudgetTierId;
  };
  timeline: {
    urgency: TimelineId;
  };
  extractedSignals: string[];
  updatedAt: string;
};

/** Legacy blobs omit `layoutRedesignEnabled`; treat as false. */
export function isLayoutRedesignEnabled(intake: IntakeBriefV1): boolean {
  return intake.layoutRedesignEnabled === true;
}

export function buildIntakeBrief(input: {
  goalsText: string;
  layoutRedesignEnabled: boolean;
  keepPlumbing: boolean;
  keepFloorFinish: boolean;
  keepWindowsDoors: boolean;
  budgetTier: BudgetTierId;
  timeline: TimelineId;
}): IntakeBriefV1 {
  return {
    intakeId: "KTCH-0921",
    goalsText: input.goalsText.trim(),
    layoutRedesignEnabled: input.layoutRedesignEnabled,
    structuralConstraints: {
      keepPlumbing: input.keepPlumbing,
      keepFloorFinish: input.keepFloorFinish,
      keepWindowsDoors: input.keepWindowsDoors
    },
    financialProfile: {
      selectedTier: input.budgetTier
    },
    timeline: {
      urgency: input.timeline
    },
    extractedSignals: extractSignals(input.goalsText),
    updatedAt: new Date().toISOString()
  };
}

export function getBudgetTierLabel(tierId: BudgetTierId): string {
  return BUDGET_TIERS.find((tier) => tier.id === tierId)?.label ?? "Standard Replace";
}

export function getTimelineLabel(timelineId: TimelineId): string {
  return TIMELINE_OPTIONS.find((option) => option.id === timelineId)?.label ?? "Planning for this year";
}

export function buildGuidedBriefFromIntake(intake: IntakeBriefV1): string {
  const goals = intake.goalsText || "Deliver a practical, premium concept.";
  const tierLabel = getBudgetTierLabel(intake.financialProfile.selectedTier);
  const timelineLabel = getTimelineLabel(intake.timeline.urgency);

  const layoutLine = isLayoutRedesignEnabled(intake)
    ? "Layout mode: full spatial redesign permitted — critique appliance and cabinetry placement, workflow, and wet zones; propose improved layouts grounded in the reference space (similar footprint and room type) unless the client specifies otherwise. Plumbing, floor finishes, and window or door positions may change when justified."
    : "";

  const structuralLocks = isLayoutRedesignEnabled(intake)
    ? []
    : [
        intake.structuralConstraints.keepPlumbing ? "keep plumbing locations fixed" : "",
        intake.structuralConstraints.keepFloorFinish ? "preserve current floor finish where possible" : "",
        intake.structuralConstraints.keepWindowsDoors ? "keep window and door placements locked" : ""
      ].filter(Boolean);

  const lockLine =
    structuralLocks.length > 0 ? `Structural locks: ${structuralLocks.join(", ")}.` : "";
  const signalsLine =
    intake.extractedSignals.length > 0
      ? `Priority signals: ${intake.extractedSignals.join(", ")}.`
      : "";

  return `Act as a personal interior architect. Vision: ${goals}. Budget posture: ${tierLabel}. Timeline: ${timelineLabel}. ${layoutLine} ${lockLine} ${signalsLine} Deliver a realistic concept with buildable materials and clear functional zoning.`
    .replace(/\s+/g, " ")
    .trim();
}

function extractSignals(text: string): string[] {
  const terms = text
    .toLowerCase()
    .split(/[^a-z0-9]+/g)
    .map((item) => item.trim())
    .filter((item) => item.length >= 4);

  const unique: string[] = [];
  for (const term of terms) {
    if (!unique.includes(term)) {
      unique.push(term);
    }
    if (unique.length >= 8) {
      break;
    }
  }
  return unique;
}

