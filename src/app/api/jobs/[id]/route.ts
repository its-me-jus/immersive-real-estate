import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { pollVideoOperation } from "@/lib/gemini";
import * as studioJobs from "@/lib/studioJobs";
import { StudioJob } from "@/lib/types";

type Params = {
  params: Promise<{ id: string }>;
};

async function getRouteUserId(): Promise<string | null> {
  if (process.env.NEXT_PUBLIC_AUTH_DISABLED === "true") {
    return null;
  }
  const supabase = await createServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  const userId = await getRouteUserId();
  if (!process.env.NEXT_PUBLIC_AUTH_DISABLED && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let job: StudioJob | undefined;
  try {
    job = await studioJobs.getJobForUser(userId, id);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load job." },
      { status: 500 }
    );
  }

  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const shouldPoll =
    (job.status === "processing" && job.operationName) ||
    (job.status === "completed" && !job.videoUri && job.operationName);
  const operationName = job.operationName;

  if (!shouldPoll || !operationName) {
    return NextResponse.json({ job });
  }

  try {
    const polled = await pollVideoOperation(operationName);
    if (!polled.done) {
      return NextResponse.json({ job });
    }

    const completed: StudioJob = {
      ...job,
      status: polled.error ? "failed" : "completed",
      videoUri: polled.videoUri,
      error: polled.error,
      updatedAt: new Date().toISOString()
    };
    try {
      await studioJobs.saveJobForUser(userId, completed);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Failed to update job." },
        { status: 500 }
      );
    }
    return NextResponse.json({ job: completed });
  } catch (error) {
    const failed: StudioJob = {
      ...job,
      status: "failed",
      error: error instanceof Error ? error.message : "Polling failed",
      updatedAt: new Date().toISOString()
    };
    try {
      await studioJobs.saveJobForUser(userId, failed);
    } catch {
      /* ignore */
    }
    return NextResponse.json({ job: failed });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  const userId = await getRouteUserId();
  if (!process.env.NEXT_PUBLIC_AUTH_DISABLED && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const removed = await studioJobs.removeJobForUser(userId, id);
    return NextResponse.json({ removed });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to remove job." },
      { status: 500 }
    );
  }
}
