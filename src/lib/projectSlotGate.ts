import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { isGodModeEmail } from "@/lib/godMode";
import { consumeProjectSlot, getProjectSlotsRemaining } from "@/lib/dymondspacesSlots";

export type ProjectSlotGateOk =
  | { userId: string; email: string | null; godMode: true; projectId?: string }
  | { userId: string; email: string | null; godMode: false; projectId: string; slotsBefore: number };

export type ProjectSlotGate = { ok: true; gate: ProjectSlotGateOk } | { ok: false; response: NextResponse };

export function readProjectIdFromRequest(request: Request, body?: Record<string, unknown>): string | null {
  const header = request.headers.get("x-dymond-project-id")?.trim();
  if (header) return header;
  const fromBody = body?.projectId;
  return typeof fromBody === "string" && fromBody.trim() ? fromBody.trim() : null;
}

/**
 * Requires a credit balance before unlocking a paid workspace (does not consume).
 */
export async function gateProjectCreditBalance(): Promise<ProjectSlotGate> {
  if (process.env.NEXT_PUBLIC_AUTH_DISABLED === "true") {
    return { ok: true, gate: { userId: "dev-bypass", email: null, godMode: true } };
  }

  const supabase = await createServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const email = user.email ?? null;
  if (isGodModeEmail(email)) {
    return { ok: true, gate: { userId: user.id, email, godMode: true } };
  }

  let slotsBefore = 0;
  try {
    slotsBefore = await getProjectSlotsRemaining();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Could not read project credits." }, { status: 503 })
    };
  }

  if (slotsBefore <= 0) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "No workspace credits remaining. Purchase a credit pack (from R349) to run AI survey and concept generation.",
          code: "no_slots"
        },
        { status: 402 }
      )
    };
  }

  return { ok: true, gate: { userId: user.id, email, godMode: false, projectId: "", slotsBefore } };
}

/** @deprecated Use gateProjectCreditBalance or gateStudioExecution */
export const gateProjectSlotConsumption = gateProjectCreditBalance;

/**
 * Expensive studio routes require the workspace to be unlocked (1 credit consumed at unlock).
 * Vision intake and photo upload stay lightweight until unlock.
 */
export async function gateStudioExecution(projectId: string | null | undefined): Promise<ProjectSlotGate> {
  if (process.env.NEXT_PUBLIC_AUTH_DISABLED === "true") {
    return { ok: true, gate: { userId: "dev-bypass", email: null, godMode: true, projectId: projectId ?? undefined } };
  }

  const supabase = await createServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const email = user.email ?? null;
  // God mode (owner/demo accounts) bypass workspace + projectId requirements entirely.
  if (isGodModeEmail(email)) {
    return { ok: true, gate: { userId: user.id, email, godMode: true, projectId: projectId ?? undefined } };
  }

  if (!projectId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "projectId is required.", code: "missing_project" }, { status: 400 })
    };
  }

  const { data: proj, error } = await supabase
    .from("dymondspaces_projects")
    .select("is_export_unlocked")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !proj) {
    return { ok: false, response: NextResponse.json({ error: "Project not found." }, { status: 404 }) };
  }

  if (!proj.is_export_unlocked) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "AI processing is locked for this workspace. Use 1 paid workspace credit to unlock survey, concepts, scope assist, and export.",
          code: "studio_locked"
        },
        { status: 402 }
      )
    };
  }

  let slotsBefore = 0;
  try {
    slotsBefore = await getProjectSlotsRemaining();
  } catch {
    slotsBefore = 0;
  }

  return { ok: true, gate: { userId: user.id, email, godMode: false, projectId, slotsBefore } };
}

export async function gateStudioExecutionFromRequest(
  request: Request,
  body?: Record<string, unknown>
): Promise<ProjectSlotGate> {
  return gateStudioExecution(readProjectIdFromRequest(request, body));
}

export async function finalizeSlotConsumptionIfNeeded(res: NextResponse, gate: ProjectSlotGateOk): Promise<void> {
  if (gate.godMode) return;
  try {
    const { consumed } = await consumeProjectSlot();
    if (!consumed && process.env.NODE_ENV === "development") {
      console.warn("dymondspaces_consume_project_slot: consumed=false (possible race)");
    }
  } catch (e) {
    console.error("dymondspaces consume slot failed", e);
  }
}
