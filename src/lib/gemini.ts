// Gemini + Veo video helpers (@google/genai).
import { GenerateVideosOperation, GoogleGenAI } from "@google/genai";
import {
  budgetTierToMaterialTier,
  getDefaultSelectionsForBudgetTier,
  MATERIAL_CATEGORIES,
  MATERIAL_OPTIONS
} from "@/lib/materialCatalog";
import { KITCHEN_QUANTITY_BASELINES, type KitchenSizeTier } from "@/lib/kitchenQuantityBaselines";
import { isTrustedConceptImagePublicUrl } from "@/lib/conceptImageUrl";
import { DYMOND_DEFAULT_IMAGE_MODEL } from "@/lib/aiModels";

type StartResult = {
  operationName: string;
};

type PollResult =
  | {
      done: false;
    }
  | {
      done: true;
      videoUri?: string;
      error?: string;
    };

type GeminiClientLoose = {
  models: {
    generateVideos: (input: unknown) => Promise<unknown>;
    generateContent: (input: unknown) => Promise<unknown>;
  };
  operations: {
    getVideosOperation: (input: unknown) => Promise<unknown>;
  };
};

type InlineDataPart = {
  inlineData?: {
    data?: string;
    mimeType?: string;
  };
};

function getLooseClient(): GeminiClientLoose {
  return getClient() as unknown as GeminiClientLoose;
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in environment.");
  }
  return new GoogleGenAI({ apiKey });
}

export async function startVideoGeneration(input: {
  prompt: string;
  audioPrompt?: string;
  model: string;
  durationSeconds?: 4 | 6 | 8;
  aspectRatio?: string;
  sourceImage?: {
    imageBytes: string;
    mimeType: string;
  };
  referenceImages?: Array<{
    imageBytes: string;
    mimeType: string;
    referenceType: "ASSET" | "STYLE";
  }>;
}): Promise<StartResult> {
  const client = getLooseClient();
  const hasReferenceImages = (input.referenceImages?.length ?? 0) > 0;
  const hasPersonImage = Boolean(input.sourceImage) || hasReferenceImages;
  const durationSeconds = hasReferenceImages ? 8 : (input.durationSeconds ?? 6);
  const aspectRatio = input.aspectRatio ?? "16:9";
  const combinedPrompt = input.audioPrompt?.trim()
    ? `${input.prompt}\n\nAudio and voice direction: ${input.audioPrompt.trim()}`
    : input.prompt;

  const operation = await client.models.generateVideos({
    model: input.model,
    prompt: combinedPrompt,
    image: !hasReferenceImages && input.sourceImage
      ? {
          imageBytes: input.sourceImage.imageBytes,
          mimeType: input.sourceImage.mimeType
        }
      : undefined,
    config: hasReferenceImages
      ? {
          numberOfVideos: 1,
          durationSeconds,
          aspectRatio,
          resolution: "720p",
          personGeneration: "allow_adult",
          referenceImages: input.referenceImages?.map((image) => ({
            image: {
              imageBytes: image.imageBytes,
              mimeType: image.mimeType
            },
            referenceType: image.referenceType
          }))
        }
      : {
          numberOfVideos: 1,
          durationSeconds,
          aspectRatio,
          resolution: "720p",
          personGeneration: hasPersonImage ? "allow_adult" : undefined
        }
  });

  const operationRecord = operation as { name?: string; operation?: { name?: string } };
  const operationName = operationRecord?.name || operationRecord?.operation?.name || operationRecord?.name;
  if (!operationName || typeof operationName !== 'string') {
    console.error("Gemini Start Output:", operation);
    throw new Error("Gemini did not return a valid operation name.");
  }

  return { operationName };
}

export async function pollVideoOperation(operationName: string): Promise<PollResult> {
  const client = getLooseClient();
  try {
    const handle = new GenerateVideosOperation();
    handle.name = operationName;
    const operation = await client.operations.getVideosOperation({ operation: handle });

    // Handle different operation object shapes (Vertex vs AI Studio)
    const op = Array.isArray(operation) ? operation[0] : operation;

    if (!op?.done) {
      return { done: false };
    }

    const firstVideo =
      op?.response?.generatedVideos?.[0] ??
      op?.response?.generateVideoResponse?.generatedSamples?.[0] ??
      op?.result?.generatedVideos?.[0] ??
      op?.response?.videos?.[0];
    const videoFile = firstVideo?.video ?? firstVideo;
    const videoUri =
      videoFile?.uri ??
      videoFile?.videoUri ??
      videoFile?.fileUri ??
      videoFile?.gcsUri ??
      videoFile?.downloadUri ??
      videoFile?.url ??
      firstVideo?.uri ??
      undefined;

    const rawError = op?.error;
    const raiReasons: string[] | undefined = op?.response?.raiMediaFilteredReasons;
    const raiBlocked = (op?.response?.raiMediaFilteredCount ?? 0) > 0 || (raiReasons?.length ?? 0) > 0;
    const error =
      (rawError?.message as string | undefined) ??
      (typeof rawError === "string" ? rawError : undefined) ??
      (raiBlocked ? `Blocked by Veo safety filter: ${raiReasons?.join(" | ") ?? "no reason given"}` : undefined) ??
      (rawError ? JSON.stringify(rawError) : undefined);

    if (op?.done && !videoUri && !error) {
      console.log("[veo] completed but no URI found. op shape:", JSON.stringify(op, null, 2).slice(0, 2000));
    }

    return { done: true, videoUri, error };
  } catch (pollError) {
    return {
      done: true,
      error: pollError instanceof Error ? pollError.message : "Polling failed"
    };
  }
}

export async function generateImage(input: {
  prompt: string;
  model: string;
  baseImage?: { imageBytes: string; mimeType: string };
}): Promise<{ imageDataUri: string }> {
  const client = getLooseClient();
  const contents = input.baseImage 
    ? [
        input.prompt,
        {
          inlineData: {
            data: input.baseImage.imageBytes,
            mimeType: input.baseImage.mimeType
          }
        }
      ]
    : input.prompt;

  const response = (await client.models.generateContent({
    model: input.model,
    contents: contents,
    config: {
      responseModalities: ["IMAGE"]
    }
  })) as {
    candidates?: Array<{
      content?: {
        parts?: InlineDataPart[];
      };
    }>;
  };

  const parts = response?.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((part) => part.inlineData?.mimeType?.startsWith("image/"));
  const imageBytes = imagePart?.inlineData?.data as string | undefined;
  const mimeType = (imagePart?.inlineData?.mimeType as string | undefined) ?? "image/png";

  if (!imageBytes) {
    throw new Error("No image was returned by Gemini.");
  }

  return {
    imageDataUri: `data:${mimeType};base64,${imageBytes}`
  };
}

export async function generateMusic(input: {
  prompt: string;
  model: string;
}): Promise<{ audioDataUri: string }> {
  const client = getLooseClient();
  const response = (await client.models.generateContent({
    model: input.model,
    contents: input.prompt,
    config: {
      responseModalities: ["audio"]
    }
  })) as {
    candidates?: Array<{
      content?: {
        parts?: InlineDataPart[];
      };
    }>;
  };

  const firstPart = response?.candidates?.[0]?.content?.parts?.[0];
  const audioData = firstPart?.inlineData?.data as string | undefined;
  const audioMimeType =
    (firstPart?.inlineData?.mimeType as string | undefined) ?? "audio/wav";

  if (!audioData) {
    throw new Error("No audio was returned by the Lyria model.");
  }

  return {
    audioDataUri: `data:${audioMimeType};base64,${audioData}`
  };
}

export async function draftStudioPrompts(input: {
  brief: string;
  videoModel?: string;
  imageModel?: string;
  musicModel?: string;
}): Promise<{
  videoPrompt: string;
  videoAudioPrompt: string;
  imagePrompt: string;
  musicPrompt: string;
}> {
  const client = getLooseClient();
  const response = (await client.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: [
              "You are an AI creative director for multi-modal generation.",
              "Given a creative brief, output JSON only with keys:",
              "videoPrompt, videoAudioPrompt, imagePrompt, musicPrompt.",
              "Constraints:",
              "- Make prompts production-ready and specific.",
              "- videoPrompt: visual composition, motion, environment, style.",
              "- videoAudioPrompt: voice direction, dialogue guidance, ambience.",
              "- imagePrompt: still-image direction usable for character/style references.",
              "- musicPrompt: instrumentation, mood, pacing, and texture.",
              "- Keep each value 1-3 sentences and concise.",
              `Target models: video=${input.videoModel ?? "veo-3.1-fast-generate-preview"}, image=${input.imageModel ?? DYMOND_DEFAULT_IMAGE_MODEL}, music=${input.musicModel ?? "lyria-3-clip-preview"}.`,
              `Creative brief: ${input.brief}`
            ].join("\n")
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json"
    }
  })) as { text?: string };

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Prompt drafter returned an empty response.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Prompt drafter returned invalid JSON.");
  }

  const data = parsed as Record<string, unknown>;
  const videoPrompt = typeof data.videoPrompt === "string" ? data.videoPrompt.trim() : "";
  const videoAudioPrompt =
    typeof data.videoAudioPrompt === "string" ? data.videoAudioPrompt.trim() : "";
  const imagePrompt = typeof data.imagePrompt === "string" ? data.imagePrompt.trim() : "";
  const musicPrompt = typeof data.musicPrompt === "string" ? data.musicPrompt.trim() : "";

  if (!videoPrompt || !videoAudioPrompt || !imagePrompt || !musicPrompt) {
    throw new Error("Prompt drafter response is missing required fields.");
  }

  return { videoPrompt, videoAudioPrompt, imagePrompt, musicPrompt };
}

export async function refineStudioPrompts(input: {
  brief: string;
  feedback: string;
  current: {
    videoPrompt: string;
    videoAudioPrompt: string;
    imagePrompt: string;
    musicPrompt: string;
  };
  videoModel?: string;
  imageModel?: string;
  musicModel?: string;
}): Promise<{
  videoPrompt: string;
  videoAudioPrompt: string;
  imagePrompt: string;
  musicPrompt: string;
}> {
  const client = getLooseClient();
  const response = (await client.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: [
              "You are an AI creative director refining multi-modal prompts.",
              "Return strict JSON only with keys: videoPrompt, videoAudioPrompt, imagePrompt, musicPrompt.",
              "Refine the current prompts using user feedback while preserving original intent.",
              "Keep each value concise (1-3 sentences), specific, and production-ready.",
              `Target models: video=${input.videoModel ?? "veo-3.1-fast-generate-preview"}, image=${input.imageModel ?? DYMOND_DEFAULT_IMAGE_MODEL}, music=${input.musicModel ?? "lyria-3-clip-preview"}.`,
              `Original brief: ${input.brief}`,
              `Refinement feedback: ${input.feedback}`,
              "Current prompts JSON:",
              JSON.stringify(input.current)
            ].join("\n")
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json"
    }
  })) as { text?: string };

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Prompt refiner returned an empty response.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Prompt refiner returned invalid JSON.");
  }

  const data = parsed as Record<string, unknown>;
  const videoPrompt = typeof data.videoPrompt === "string" ? data.videoPrompt.trim() : "";
  const videoAudioPrompt =
    typeof data.videoAudioPrompt === "string" ? data.videoAudioPrompt.trim() : "";
  const imagePrompt = typeof data.imagePrompt === "string" ? data.imagePrompt.trim() : "";
  const musicPrompt = typeof data.musicPrompt === "string" ? data.musicPrompt.trim() : "";

  if (!videoPrompt || !videoAudioPrompt || !imagePrompt || !musicPrompt) {
    throw new Error("Prompt refiner response is missing required fields.");
  }

  return { videoPrompt, videoAudioPrompt, imagePrompt, musicPrompt };
}

export async function breakScriptIntoScenes(input: {
  script: string;
  sceneCount?: number;
}): Promise<Array<{
  sceneNumber: number;
  title: string;
  prompt: string;
  audioPrompt: string;
  durationSeconds: 4 | 6 | 8;
}>> {
  const client = getLooseClient();
  const sceneCount = input.sceneCount ?? 5;

  const response = (await client.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{
      role: "user",
      parts: [{
        text: [
          "You are a video production director breaking a script into visual scenes.",
          `Output JSON only: an array of exactly ${sceneCount} objects, each with:`,
          "- sceneNumber (1-based integer)",
          "- title (short scene label, 3-6 words)",
          "- prompt (visual/cinematic description, 2-3 sentences, specific and production-ready)",
          "- audioPrompt (voice tone, dialogue line, ambience direction, 1-2 sentences)",
          "- durationSeconds (4, 6, or 8 — based on scene complexity)",
          "Make scenes flow logically as a cohesive narrative. Each must be self-contained.",
          `Script/brief:\n${input.script}`
        ].join("\n")
      }]
    }],
    config: { responseMimeType: "application/json" }
  })) as { text?: string };

  const rawText = response.text?.trim();
  if (!rawText) throw new Error("Scene breaker returned empty response.");

  let parsed: unknown;
  try { parsed = JSON.parse(rawText); } catch { throw new Error("Scene breaker returned invalid JSON."); }
  if (!Array.isArray(parsed)) throw new Error("Scene breaker did not return an array.");

  return (parsed as Array<Record<string, unknown>>).map((scene, idx) => ({
    sceneNumber: typeof scene.sceneNumber === "number" ? scene.sceneNumber : idx + 1,
    title: typeof scene.title === "string" ? scene.title.trim() : `Scene ${idx + 1}`,
    prompt: typeof scene.prompt === "string" ? scene.prompt.trim() : "",
    audioPrompt: typeof scene.audioPrompt === "string" ? scene.audioPrompt.trim() : "",
    durationSeconds: ([4, 6, 8].includes(scene.durationSeconds as number) ? scene.durationSeconds : 6) as 4 | 6 | 8
  }));
}

/** Parses Step 2 concept `data:image/*;base64,...` for multimodal Gemini calls. */
function parseDataUriImageForScope(resultUri: string): { mimeType: string; data: string } | null {
  const match = resultUri.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2].replace(/\s/g, "") };
}

/** Data URI (legacy) or Supabase Storage public URL → Gemini inlineData payload. */
async function resolveConceptImageForScope(
  resultImageUri?: string
): Promise<{ mimeType: string; data: string } | null> {
  const raw = resultImageUri?.trim();
  if (!raw) return null;

  const fromDataUri = parseDataUriImageForScope(raw);
  if (fromDataUri) return fromDataUri;

  if (!isTrustedConceptImagePublicUrl(raw)) return null;

  const res = await fetch(raw);
  if (!res.ok) {
    throw new Error("Could not download concept image from storage.");
  }
  const mimeType =
    res.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
  const buf = Buffer.from(await res.arrayBuffer());
  return { mimeType, data: buf.toString("base64") };
}

export async function suggestScopeFromConcept(input: {
  conceptPrompt: string;
  visionText?: string;
  budgetTier?: string;
  timeline?: string;
  /** Step 2 concept: `data:image/...;base64,...` or Supabase public Storage URL — multimodal scope. */
  resultImageUri?: string;
}): Promise<{
  quantities: {
    cabinetLm: number;
    countertopM2: number;
    floorAreaM2: number;
    fixtureCount: number;
    paintAreaM2: number;
  };
  selectedByCategory: Record<string, string>;
  notes: string[];
  confidence: "low" | "medium" | "high";
  inferredKitchenSize?: KitchenSizeTier;
}> {
  const client = getLooseClient();
  const materialTier = budgetTierToMaterialTier(input.budgetTier);
  const tierDefaults = getDefaultSelectionsForBudgetTier(input.budgetTier);
  const categoryOptions = MATERIAL_CATEGORIES.map((category) => ({
    categoryId: category.id,
    categoryName: category.name,
    allowedOptionIds: MATERIAL_OPTIONS.filter((option) => option.categoryId === category.id).map(
      (option) => ({ id: option.id, tier: option.tier })
    ),
    preferredOptionId: tierDefaults[category.id]
  }));

  const inlineImage = await resolveConceptImageForScope(input.resultImageUri);
  const hasImage = Boolean(inlineImage);

  const jsonSchema = {
    inferredKitchenSize: "small|medium|large",
    quantities: {
      cabinetLm: "number",
      countertopM2: "number",
      floorAreaM2: "number",
      fixtureCount: "number",
      paintAreaM2: "number"
    },
    selectedByCategory: {
      cabinetry: "optionId",
      countertops: "optionId",
      flooring: "optionId",
      fixtures: "optionId",
      finishes: "optionId"
    },
    notes: ["string"],
    confidence: "low|medium|high"
  };

  const visionStep = hasImage
    ? [
        "Step A — Visual scale: An interior concept image is attached. Examine layout footprint, cabinet runs (perimeter vs galley), island presence/size, visible appliance count, and perceived room depth.",
        "Classify the kitchen visually into exactly one tier: small, medium, or large."
      ]
    : [
        "Step A — Text-only scale: No image is attached. Infer small / medium / large from the concept prompt and vision context (e.g. compact galley vs expansive open-plan with island)."
      ];

  const textInstructions = [
    "You are a renovation scope estimator focused on residential kitchens.",
    "Return strict JSON only, no markdown.",
    ...visionStep,
    "Step B — Quantities: Use the standard baseline numbers for your chosen tier as the primary anchor for cabinetLm, countertopM2, floorAreaM2, fixtureCount, and paintAreaM2.",
    "You may deviate by at most ~15% from those baseline totals per field when the image or text strongly supports it; mention any deviation briefly in notes.",
    `Standard quantity baselines by tier (m² floor, lm cabinetry, etc.): ${JSON.stringify(KITCHEN_QUANTITY_BASELINES)}`,
    `Step C — Materials: Select exactly one option ID per category. Vision budget maps to material tier "${materialTier}" — prefer options whose tier matches; each category lists preferredOptionId for that tier.`,
    "Budget tier mapping: refresh → refresh-tier options only; standard-replace → standard-tier; luxury → luxury-tier.",
    "Respect this JSON schema exactly:",
    JSON.stringify(jsonSchema),
    "Rules:",
    "- inferredKitchenSize must match the tier whose baseline you primarily used.",
    "- Quantities must be non-negative integers suitable for planning estimates.",
    "- notes: 2-4 concise bullets (include scale rationale if helpful).",
    "- confidence reflects certainty of scale + material mapping.",
    `Allowed options by category: ${JSON.stringify(categoryOptions)}`,
    `Concept prompt: ${input.conceptPrompt}`,
    `Vision context: ${input.visionText ?? "Not provided"}`,
    `Budget tier: ${input.budgetTier ?? "Not provided"}`,
    `Timeline: ${input.timeline ?? "Not provided"}`
  ].join("\n");

  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
    { text: textInstructions }
  ];
  if (inlineImage) {
    parts.push({
      inlineData: {
        mimeType: inlineImage.mimeType,
        data: inlineImage.data
      }
    });
  }

  const response = (await client.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts
      }
    ],
    config: {
      responseMimeType: "application/json"
    }
  })) as { text?: string };

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Scope suggester returned an empty response.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Scope suggester returned invalid JSON.");
  }

  const data = parsed as Record<string, unknown>;
  const quantitiesRaw = (data.quantities ?? {}) as Record<string, unknown>;
  const selectedRaw = (data.selectedByCategory ?? {}) as Record<string, unknown>;

  const quantities = {
    cabinetLm: Number(quantitiesRaw.cabinetLm ?? 0),
    countertopM2: Number(quantitiesRaw.countertopM2 ?? 0),
    floorAreaM2: Number(quantitiesRaw.floorAreaM2 ?? 0),
    fixtureCount: Number(quantitiesRaw.fixtureCount ?? 0),
    paintAreaM2: Number(quantitiesRaw.paintAreaM2 ?? 0)
  };

  const allowedIds = new Set(MATERIAL_OPTIONS.map((option) => option.id));
  const selectedByCategory: Record<string, string> = {};
  for (const category of MATERIAL_CATEGORIES) {
    const optionId = selectedRaw[category.id];
    const tierFallback =
      MATERIAL_OPTIONS.find(
        (option) => option.categoryId === category.id && option.tier === materialTier
      )?.id ?? tierDefaults[category.id];
    const normalized =
      typeof optionId === "string" && allowedIds.has(optionId)
        ? optionId
        : tierFallback ?? "";
    const chosen = MATERIAL_OPTIONS.find((option) => option.id === normalized);
    selectedByCategory[category.id] =
      chosen && chosen.tier === materialTier
        ? normalized
        : tierFallback ?? normalized;
  }

  const notes = Array.isArray(data.notes)
    ? data.notes.filter((item): item is string => typeof item === "string").slice(0, 4)
    : [];

  const confidence =
    data.confidence === "low" || data.confidence === "medium" || data.confidence === "high"
      ? data.confidence
      : "medium";

  const tierRaw = data.inferredKitchenSize;
  const inferredKitchenSize: KitchenSizeTier | undefined =
    tierRaw === "small" || tierRaw === "medium" || tierRaw === "large" ? tierRaw : undefined;

  return {
    quantities: {
      cabinetLm: Math.max(0, Math.round(quantities.cabinetLm)),
      countertopM2: Math.max(0, Math.round(quantities.countertopM2)),
      floorAreaM2: Math.max(0, Math.round(quantities.floorAreaM2)),
      fixtureCount: Math.max(0, Math.round(quantities.fixtureCount)),
      paintAreaM2: Math.max(0, Math.round(quantities.paintAreaM2))
    },
    selectedByCategory,
    notes,
    confidence,
    ...(inferredKitchenSize ? { inferredKitchenSize } : {})
  };
}
