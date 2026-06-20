import { createServerClient } from "@/lib/supabase-server";
import { StudioJob } from "@/lib/types";
import * as memory from "@/lib/studioJobsMemory";

const TABLE = "dymondspaces_studio_jobs";

function authBypassed(): boolean {
  return process.env.NEXT_PUBLIC_AUTH_DISABLED === "true";
}

function parseJobRow(raw: unknown): StudioJob | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  return raw as StudioJob;
}

export async function saveJobForUser(userId: string | null, job: StudioJob): Promise<StudioJob> {
  if (authBypassed()) {
    memory.saveJob(job);
    return job;
  }
  if (!userId) {
    throw new Error("Not authenticated");
  }

  const supabase = await createServerClient();
  const now = job.updatedAt ?? new Date().toISOString();
  const { error } = await supabase.from(TABLE).upsert(
    {
      id: job.id,
      user_id: userId,
      job,
      updated_at: now
    },
    { onConflict: "id" }
  );
  if (error) throw new Error(error.message);
  return job;
}

export async function getJobForUser(userId: string | null, id: string): Promise<StudioJob | undefined> {
  if (authBypassed()) {
    return memory.getJob(id);
  }
  if (!userId) return undefined;

  const supabase = await createServerClient();
  const { data, error } = await supabase.from(TABLE).select("job").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return parseJobRow(data?.job);
}

export async function listJobsForUser(userId: string | null): Promise<StudioJob[]> {
  if (authBypassed()) {
    return memory.listJobs();
  }
  if (!userId) return [];

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("job")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const jobs = (data ?? []).map((row) => parseJobRow(row.job)).filter(Boolean) as StudioJob[];
  return jobs;
}

export async function removeJobForUser(userId: string | null, id: string): Promise<boolean> {
  if (authBypassed()) {
    return memory.removeJob(id);
  }
  if (!userId) return false;

  const supabase = await createServerClient();
  const { data, error } = await supabase.from(TABLE).delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

export async function clearJobsForUser(userId: string | null, status?: StudioJob["status"]): Promise<number> {
  if (authBypassed()) {
    return memory.clearJobs(status);
  }
  if (!userId) return 0;

  const supabase = await createServerClient();
  if (!status) {
    const { data, error } = await supabase.from(TABLE).delete().eq("user_id", userId).select("id");
    if (error) throw new Error(error.message);
    return data?.length ?? 0;
  }

  const { data: rows, error: selErr } = await supabase.from(TABLE).select("id, job").eq("user_id", userId);
  if (selErr) throw new Error(selErr.message);
  const ids =
    (rows ?? [])
      .filter((row) => {
        const job = parseJobRow(row.job);
        return job?.status === status;
      })
      .map((row) => row.id as string) ?? [];

  let removed = 0;
  for (const jobId of ids) {
    const { error } = await supabase.from(TABLE).delete().eq("id", jobId).eq("user_id", userId);
    if (!error) removed += 1;
  }
  return removed;
}
