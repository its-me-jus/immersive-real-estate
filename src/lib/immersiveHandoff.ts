const IMMERSIVE_HANDOFF_KEY = "dymond-immersive-handoff";

export type ImmersiveHandoff = {
  resultUri: string;
  label?: string;
};

export function setImmersiveHandoff(handoff: ImmersiveHandoff): void {
  sessionStorage.setItem(IMMERSIVE_HANDOFF_KEY, JSON.stringify(handoff));
}

export async function consumeImmersiveHandoffImage(): Promise<File | null> {
  const raw = sessionStorage.getItem(IMMERSIVE_HANDOFF_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(IMMERSIVE_HANDOFF_KEY);

  let handoff: ImmersiveHandoff;
  try {
    handoff = JSON.parse(raw) as ImmersiveHandoff;
  } catch {
    return null;
  }
  if (!handoff.resultUri?.trim()) return null;

  return uriToImageFile(handoff.resultUri.trim(), handoff.label ?? "concept.png");
}

async function uriToImageFile(uri: string, filename: string): Promise<File> {
  const res = await fetch(uri);
  if (!res.ok) throw new Error("Could not load concept image.");
  const blob = await res.blob();
  const safeName = filename.replace(/[^\w.\-]+/g, "-").slice(0, 80) || "concept.png";
  return new File([blob], safeName.endsWith(".png") ? safeName : `${safeName}.png`, {
    type: blob.type || "image/png"
  });
}
