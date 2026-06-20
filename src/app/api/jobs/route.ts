import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase-server";
import { startVideoGeneration } from "@/lib/gemini";
import { CreateJobInput, StudioJob } from "@/lib/types";
import { gateStudioExecutionFromRequest } from "@/lib/projectSlotGate";
import * as studioJobs from "@/lib/studioJobs";

const createJobSchema = z.object({
  prompt: z.string().min(10, "Prompt must be at least 10 characters."),
  audioPrompt: z.string().max(1000).optional(),
  model: z.string().min(3).optional(),
  durationSeconds: z.union([z.literal(4), z.literal(6), z.literal(8)]).optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  sourceImage: z
    .object({
      imageBytes: z.string().min(20, "Source image payload is invalid."),
      mimeType: z.string().min(3, "Source image MIME type is invalid.")
    })
    .optional(),
  referenceImages: z
    .array(
      z.object({
        imageBytes: z.string().min(20, "Reference image payload is invalid."),
        mimeType: z.string().min(3, "Reference image MIME type is invalid."),
        referenceType: z.enum(["ASSET", "STYLE"])
      })
    )
    .max(3, "You can add up to 3 reference images.")
    .optional(),
  projectId: z.string().uuid().optional()
}).superRefine((value, ctx) => {
  const hasSourceImage = Boolean(value.sourceImage);
  const hasReferenceImages = (value.referenceImages?.length ?? 0) > 0;
  const styleCount = value.referenceImages?.filter((item) => item.referenceType === "STYLE").length ?? 0;

  if (hasSourceImage && hasReferenceImages) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Use either a source image or reference images, not both."
    });
  }

  if (styleCount > 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Only one STYLE reference image is supported per generation."
    });
  }
});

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

export async function GET() {
  const userId = await getRouteUserId();
  if (!process.env.NEXT_PUBLIC_AUTH_DISABLED && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const jobs = await studioJobs.listJobsForUser(userId);
    return NextResponse.json({ jobs });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to list jobs." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const userId = await getRouteUserId();
  if (!process.env.NEXT_PUBLIC_AUTH_DISABLED && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  try {
    if (!status) {
      const cleared = await studioJobs.clearJobsForUser(userId);
      return NextResponse.json({ cleared });
    }

    if (!["queued", "processing", "completed", "failed"].includes(status)) {
      return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
    }

    const cleared = await studioJobs.clearJobsForUser(userId, status as StudioJob["status"]);
    return NextResponse.json({ cleared });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to clear jobs." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const payload = (await request.json()) as CreateJobInput & { projectId?: string };
  const parsed = createJobSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
      { status: 400 }
    );
  }

  const slotGate = await gateStudioExecutionFromRequest(request, payload as Record<string, unknown>);
  if (!slotGate.ok) {
    return slotGate.response;
  }

  const userId = slotGate.gate.userId;

  const now = new Date().toISOString();
  const model = parsed.data.model ?? process.env.GEMINI_VIDEO_MODEL ?? "veo-3.1-fast-generate-preview";
  const hasReferenceImages = (parsed.data.referenceImages?.length ?? 0) > 0;
  const durationSeconds = hasReferenceImages ? 8 : (parsed.data.durationSeconds ?? 6);
  const job: StudioJob = {
    id: crypto.randomUUID(),
    prompt: parsed.data.prompt,
    audioPrompt: parsed.data.audioPrompt,
    model,
    durationSeconds,
    aspectRatio: parsed.data.aspectRatio ?? "16:9",
    hasSourceImage: Boolean(parsed.data.sourceImage),
    referenceImageCount: parsed.data.referenceImages?.length ?? 0,
    status: "queued",
    createdAt: now,
    updatedAt: now
  };

  try {
    await studioJobs.saveJobForUser(userId, job);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not save job." },
      { status: 500 }
    );
  }

  try {
    const started = await startVideoGeneration({
      prompt: job.prompt,
      audioPrompt: job.audioPrompt,
      model: job.model,
      durationSeconds: job.durationSeconds,
      aspectRatio: job.aspectRatio,
      sourceImage: parsed.data.sourceImage,
      referenceImages: parsed.data.referenceImages
    });

    const processing: StudioJob = {
      ...job,
      status: "processing",
      operationName: started.operationName,
      updatedAt: new Date().toISOString()
    };
    await studioJobs.saveJobForUser(userId, processing);
    return NextResponse.json({ job: processing }, { status: 201 });
  } catch (error) {
    const failed: StudioJob = {
      ...job,
      status: "failed",
      error: error instanceof Error ? error.message : "Unknown error",
      updatedAt: new Date().toISOString()
    };
    try {
      await studioJobs.saveJobForUser(userId, failed);
    } catch {
      /* ignore */
    }
    return NextResponse.json({ job: failed }, { status: 201 });
  }
}
