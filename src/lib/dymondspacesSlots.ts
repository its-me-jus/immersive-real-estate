import { createServerClient } from "@/lib/supabase-server";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
import { CREDIT_PACKS } from "@/lib/creditPacks";

export async function getProjectSlotsRemaining(): Promise<number> {
  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc("dymondspaces_project_slots_remaining");
  if (error) throw error;
  return typeof data === "number" && Number.isFinite(data) ? Math.max(0, Math.floor(data)) : 0;
}

export async function consumeProjectSlot(): Promise<{ remaining: number; consumed: boolean }> {
  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc("dymondspaces_consume_project_slot");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (row && typeof row === "object") {
    const r = row as { remaining?: unknown; consumed?: unknown };
    return {
      remaining:
        typeof r.remaining === "number" && Number.isFinite(r.remaining)
          ? Math.max(0, Math.floor(r.remaining))
          : 0,
      consumed: Boolean(r.consumed)
    };
  }
  return { remaining: 0, consumed: false };
}

export type ProcessYocoPilotPaymentInput = {
  userId: string;
  dedupeKey: string;
  yocoPaymentId?: string | null;
  yocoCheckoutId?: string | null;
  clientReferenceId?: string | null;
  credits?: number;
};

export type ProcessYocoPilotPaymentResult = {
  applied: boolean;
  balanceAfter: number;
};

/** Idempotent pilot pack grant — requires SUPABASE_SERVICE_ROLE_KEY (webhook / claim-pilot). */
export async function processYocoPilotPayment(
  input: ProcessYocoPilotPaymentInput
): Promise<ProcessYocoPilotPaymentResult> {
  const admin = createSupabaseAdmin();
  if (!admin) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to grant pilot credits.");
  }

  const { data, error } = await admin.rpc("dymondspaces_process_yoco_pilot_payment", {
    p_user_id: input.userId,
    p_dedupe_key: input.dedupeKey,
    p_yoco_payment_id: input.yocoPaymentId ?? null,
    p_yoco_checkout_id: input.yocoCheckoutId ?? null,
    p_client_reference_id: input.clientReferenceId ?? null,
    p_credits: input.credits ?? CREDIT_PACKS.standard.credits
  });

  if (error) throw error;

  const row = data as { applied?: boolean; balance_after?: number } | null;
  return {
    applied: Boolean(row?.applied),
    balanceAfter:
      typeof row?.balance_after === "number" && Number.isFinite(row.balance_after)
        ? Math.max(0, Math.floor(row.balance_after))
        : 0
  };
}

/** Manual operator grant (service role only, no Yoco payment). */
export async function grantPilotPackSlotsAdmin(userId: string): Promise<number> {
  const dedupeKey = `manual_grant_${userId}_${crypto.randomUUID()}`;
  const result = await processYocoPilotPayment({
    userId,
    dedupeKey,
    credits: CREDIT_PACKS.standard.credits
  });
  return result.balanceAfter;
}
