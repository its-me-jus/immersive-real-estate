/** Gemini image models — used when Flux depth backend is unavailable. */
export const DYMOND_IMAGE_MODEL_OPTIONS = [
  "gemini-3.1-flash-image-preview",
  "gemini-3-pro-image-preview",
  "gemini-2.5-flash-image"
] as const;

export const DYMOND_DEFAULT_IMAGE_MODEL = DYMOND_IMAGE_MODEL_OPTIONS[0];

/** Identifier sent to DYMOND_FLUX_API_URL when using depth ControlNet generation. */
export const DYMOND_FLUX_MODEL_DEFAULT = "flux-depth-controlnet";
