export type JobStatus = "queued" | "processing" | "completed" | "failed";

export type AspectRatio = "16:9" | "9:16";

export type StudioJob = {
  id: string;
  prompt: string;
  audioPrompt?: string;
  model: string;
  durationSeconds?: 4 | 6 | 8;
  aspectRatio?: AspectRatio;
  status: JobStatus;
  hasSourceImage?: boolean;
  referenceImageCount?: number;
  operationName?: string;
  createdAt: string;
  updatedAt: string;
  videoUri?: string;
  error?: string;
};

export type ReferenceImageInput = {
  imageBytes: string;
  mimeType: string;
};

export type ReferenceImageType = "ASSET" | "STYLE";

export type TypedReferenceImageInput = ReferenceImageInput & {
  referenceType: ReferenceImageType;
};

export type CreateJobInput = {
  prompt: string;
  audioPrompt?: string;
  model?: string;
  durationSeconds?: 4 | 6 | 8;
  aspectRatio?: AspectRatio;
  sourceImage?: ReferenceImageInput;
  referenceImages?: TypedReferenceImageInput[];
};
