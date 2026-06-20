"use client";

import { useEffect, useRef, useState } from "react";
import type { StudioJob } from "@/lib/types";
import { consumeImmersiveHandoffImage } from "@/lib/immersiveHandoff";

const VIDEO_MODEL = "veo-3.1-fast-generate-preview";
const SAMPLE_IMAGE = "/demo/linear-concepts-kitchen.png";

const IMMERSIVE_BASE =
  "Cinematic luxury real estate property film. No people. Preserve exact room layout, materials, and camera angle from the source image. Smooth, realistic motion only.";

const GEN_STAGES = [
  "Analysing spatial depth…",
  "Mapping light & materials…",
  "Rendering motion sequence…",
  "Compositing ambience…",
  "Finalising clip…"
] as const;

const ACTION_PRESETS = [
  {
    label: "Golden Hour Timelapse",
    prompt:
      "Accelerated daylight cycle: warm golden hour sunlight sweeps across the room, casting long elegant shadows over the floor and furniture. Materials and layout unchanged.",
    audio: "Subtle airy ambience, soft acoustic guitar."
  },
  {
    label: "Cinematic Walkthrough",
    prompt:
      "Slow, smooth cinematic push forward into the room, revealing the depth of the space. Soft natural lighting, highly realistic textures.",
    audio: "Premium real estate showcase ambience, modern instrumental."
  },
  {
    label: "Evening Ambiance",
    prompt:
      "Transition from late afternoon to evening. Interior warm ambient lights slowly turn on, creating a cozy and inviting atmosphere. Exterior windows show a deep blue twilight.",
    audio: "Quiet evening neighborhood sounds, gentle piano."
  },
  {
    label: "Breeze & Curtains",
    prompt:
      "A gentle breeze softly blows sheer curtains by the open window. Dust motes dance in the shaft of sunlight. Peaceful and serene.",
    audio: "Soft wind rustling fabric, distant birdsong."
  },
  {
    label: "Slow Pan Reveal",
    prompt:
      "Smooth, gentle cinematic pan from left to right across the room. Highlights architectural finishes, open sightlines, and spatial flow. Highly realistic textures, photorealistic.",
    audio: "Subtle room tone, soft modern acoustic guitar, premium real estate ambiance."
  },
  {
    label: "Morning Awakening",
    prompt:
      "Time-lapse style lighting change. Cool dawn light streaming through windows, gradually warming into bright, soft morning sunlight. Crisp shadows, inviting atmosphere.",
    audio: "Faint morning birdsong, gentle uplifting piano, peaceful start to the day."
  },
  {
    label: "Rain on Glass",
    prompt:
      "Cinematic static shot. Raindrops streaking dynamically down large floor-to-ceiling windows. The interior remains perfectly still, dry, warmly lit, and luxurious. Soft overcast natural light outside.",
    audio: "Muffled rain against glass, distant rolling thunder, cozy indoor silence."
  },
  {
    label: "Pool & Water Shimmer",
    prompt:
      "Subtle outdoor motion. Gentle water ripples and realistic light reflections shimmering across the surface of a luxury swimming pool. Surrounding patio and architecture remain perfectly still.",
    audio: "Soft water lapping, gentle outdoor breeze, high-end resort ambiance."
  },
  {
    label: "Approach Shot",
    prompt:
      "Slow, stabilised forward tracking shot moving smoothly toward the front facade and main entryway of the property. Preserves architectural geometry. Golden hour exterior lighting.",
    audio: "Light footsteps on a paved driveway, subtle outdoor nature sounds, welcoming bright instrumental."
  },
  {
    label: "Before → After Glow",
    prompt:
      "Subtle visual transition. The lighting gradually becomes warmer and more balanced, and material textures (floors, cabinetry) gain subtle clarity and sheen, simulating a high-end renovation reveal.",
    audio: "Soft ambient sweep, clean modern transition sound, satisfying resolution chord."
  }
] as const;

function hapticLight() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(12);
  }
}

function hapticStrong() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate([18, 36, 52]);
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Could not read image."));
        return;
      }
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

async function sampleImageToFile(): Promise<File> {
  const res = await fetch(SAMPLE_IMAGE);
  const blob = await res.blob();
  return new File([blob], "linear-concepts-kitchen.png", { type: blob.type || "image/png" });
}

async function parseApiJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(res.ok ? "Server returned an invalid response." : `Request failed (${res.status}).`);
  }
}

export default function ImmersiveRealEstate() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(
    "Slow, smooth cinematic push forward into the room, revealing the depth of the space. Soft natural lighting, highly realistic textures."
  );
  const [audioPrompt, setAudioPrompt] = useState("Premium real estate showcase ambience, modern instrumental.");
  const [durationSeconds, setDurationSeconds] = useState<4 | 6 | 8>(6);
  const [job, setJob] = useState<StudioJob | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [genStage, setGenStage] = useState(0);
  const [revealVideo, setRevealVideo] = useState(false);
  const previewRef = useRef<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      if (videoSrc?.startsWith("blob:")) URL.revokeObjectURL(videoSrc);
    };
  }, [videoSrc]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const file = await consumeImmersiveHandoffImage();
        if (cancelled || !file) return;
        setImageFromFile(file);
      } catch {
        if (!cancelled) setError("Could not load concept from Studio — upload an image instead.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!job || (job.status !== "processing" && job.status !== "queued")) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${job.id}`);
        const data = await parseApiJson(res);
        if (!res.ok) throw new Error((data.error as string | undefined) ?? "Polling failed.");
        const next = data.job as StudioJob;
        setJob(next);
        if (next.status === "failed") {
          setError(next.error ?? "Video generation failed.");
          setBusy(false);
        }
      } catch (pollError) {
        setError(pollError instanceof Error ? pollError.message : "Polling failed.");
        setBusy(false);
      }
    }, 7000);

    return () => clearInterval(timer);
  }, [job]);

  useEffect(() => {
    if (!job?.videoUri || job.status !== "completed") return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/video?uri=${encodeURIComponent(job.videoUri!)}`);
        if (!res.ok) throw new Error("Could not load generated video.");
        const blob = await res.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setVideoSrc((prev) => {
          if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
          return url;
        });
        setBusy(false);
        hapticStrong();
        setRevealVideo(true);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Could not load video.");
          setBusy(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [job?.videoUri, job?.status]);

  useEffect(() => {
    if (!busy) {
      setGenStage(0);
      return;
    }
    const timer = setInterval(() => {
      setGenStage((stage) => Math.min(stage + 1, GEN_STAGES.length - 1));
    }, 9000);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (!revealVideo || !videoRef.current) return;
    videoRef.current.play().catch(() => undefined);
  }, [revealVideo, videoSrc]);

  function setImageFromFile(file: File) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const preview = URL.createObjectURL(file);
    previewRef.current = preview;
    setImageFile(file);
    setImagePreview(preview);
    setVideoSrc(null);
    setJob(null);
    setRevealVideo(false);
    setError(null);
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) setImageFromFile(file);
    e.target.value = "";
  }

  async function loadSampleImage() {
    try {
      setImageFromFile(await sampleImageToFile());
      hapticLight();
    } catch {
      setError("Sample property image not found. Upload your own photo.");
    }
  }

  function applyPreset(preset: (typeof ACTION_PRESETS)[number]) {
    setSelectedPreset(preset.label);
    setPrompt(preset.prompt);
    setAudioPrompt(preset.audio);
    hapticLight();
  }

  function selectDuration(seconds: 4 | 6 | 8) {
    setDurationSeconds(seconds);
    hapticLight();
  }

  function dismissReveal() {
    setRevealVideo(false);
  }

  async function generateImmersiveVideo() {
    if (!imageFile) {
      setError("Add a property image first — upload or tap Try sample.");
      return;
    }
    setBusy(true);
    setError(null);
    setVideoSrc(null);
    setJob(null);
    setRevealVideo(false);
    setGenStage(0);
    hapticLight();

    try {
      const fullPrompt = `${IMMERSIVE_BASE}\n\n${prompt.trim()}`;
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: fullPrompt,
          audioPrompt: audioPrompt.trim() || undefined,
          model: VIDEO_MODEL,
          durationSeconds,
          aspectRatio: "16:9",
          sourceImage: {
            imageBytes: await fileToBase64(imageFile),
            mimeType: imageFile.type || "image/png"
          }
        })
      });

      const data = await parseApiJson(res);
      if (!res.ok) throw new Error((data.error as string | undefined) ?? "Failed to start video job.");

      const created = data.job as StudioJob;
      setJob(created);
      if (created.status === "failed") {
        throw new Error(created.error ?? "Video generation failed to start.");
      }
    } catch (genError) {
      setError(genError instanceof Error ? genError.message : "Generation failed.");
      setBusy(false);
    }
  }

  const readyToGenerate = Boolean(imageFile) && prompt.trim().length >= 10;
  const progressPct = busy ? Math.min(92, 12 + ((genStage + 1) / GEN_STAGES.length) * 76) : 0;
  const stageLabel = busy
    ? job?.status === "completed" && !videoSrc
      ? "Preparing playback…"
      : GEN_STAGES[genStage]
    : null;

  return (
    <main
      className={`immersiveApp ${revealVideo ? "immersiveApp--reveal" : ""} ${busy ? "immersiveApp--busy" : ""}`}
    >
      <div className="immersiveBg" aria-hidden>
        <div className="immersiveBgImage" />
        <div className="immersiveBgVignette" />
      </div>

      <div className="immersiveShell">
        <header className="immersiveHeader">
          <p className="immersiveEyebrow">Dymond Spaces · Live demo</p>
          <h1 className="immersiveTitle">Immersive Real Estate</h1>
          <p className="immersiveTagline">Cinematic property video from any photo.</p>
        </header>

        <section className="immersiveStage" aria-label="Property viewfinder and motion controls">
          <div className="immersiveViewfinder">
            {imagePreview ? (
              <div className="immersiveViewfinderFrame immersiveBreathing">
                <img src={imagePreview} alt="Property input" className="immersiveViewfinderImage" />
                <div className="immersiveViewfinderShade" />
                <div className="immersiveViewfinderActions">
                  <label className="immersiveChipBtn immersiveTouchTarget">
                    Replace
                    <input type="file" accept="image/*" onChange={handleImageUpload} hidden />
                  </label>
                  <button type="button" className="immersiveChipBtn immersiveTouchTarget" onClick={loadSampleImage}>
                    Sample
                  </button>
                </div>
              </div>
            ) : (
              <div className="immersiveViewfinderEmpty">
                <label className="immersiveViewfinderEmptyTap immersiveTouchTarget">
                  <input type="file" accept="image/*" onChange={handleImageUpload} hidden />
                  <span className="immersiveViewfinderEmptyIcon" aria-hidden>
                    +
                  </span>
                  <span className="immersiveViewfinderEmptyTitle">Tap to add property photo</span>
                  <span className="immersiveViewfinderEmptyMeta">Listing shot or 3D render</span>
                </label>
                <button type="button" className="immersiveChipBtn immersiveTouchTarget" onClick={loadSampleImage}>
                  Try sample kitchen
                </button>
              </div>
            )}
          </div>

          <aside className="immersiveSheet">
            <div className="immersiveSheetHandle" aria-hidden />
            <div className="immersiveSheetInner">
              <div className="immersiveSheetHead">
                <h2>Motion sequence</h2>
                <p>Swipe a preset — tune details only if you need to.</p>
              </div>

              <div className="immersiveField">
                <span className="immersiveLabel">Quick presets</span>
                <div className="pillRowScroll">
                  <div className="pillRowScrollInner" role="list" aria-label="Motion presets">
                    {ACTION_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        role="listitem"
                        className={`immersivePill immersiveTouchTarget ${selectedPreset === preset.label ? "isActive" : ""}`}
                        onClick={() => applyPreset(preset)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <span className="pillRowScrollHint" aria-hidden="true">
                    Swipe →
                  </span>
                </div>
              </div>

              <div className="immersiveField">
                <span className="immersiveLabel">Duration</span>
                <div className="immersiveDurationRow">
                  {([4, 6, 8] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`immersivePill immersiveDurationPill immersiveTouchTarget ${durationSeconds === d ? "isActive" : ""}`}
                      onClick={() => selectDuration(d)}
                    >
                      {d}s
                    </button>
                  ))}
                </div>
              </div>

              <details className="immersiveAdvanced">
                <summary className="immersiveAdvancedSummary immersiveTouchTarget">Advanced tuning</summary>
                <div className="immersiveAdvancedBody">
                  <label className="immersiveField">
                    <span className="immersiveLabel">Motion prompt</span>
                    <textarea
                      className="immersiveInput"
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                    />
                  </label>
                  <label className="immersiveField">
                    <span className="immersiveLabel">Audio / ambience</span>
                    <input
                      className="immersiveInput"
                      value={audioPrompt}
                      onChange={(e) => setAudioPrompt(e.target.value)}
                    />
                  </label>
                </div>
              </details>

              {error && (
                <p className="immersiveError" role="alert">
                  {error}
                </p>
              )}
            </div>
          </aside>
        </section>

        <footer className="immersiveFooter">
          <p>For agents, developers &amp; stagers who want listings that move people.</p>
          <p className="immersiveFooterMeta">Powered by Google Veo</p>
        </footer>
      </div>

      <div className={`immersiveDock ${busy ? "isGenerating" : ""}`}>
        {busy && (
          <div className="immersiveProgress" role="status" aria-live="polite">
            <div className="immersiveProgressTrack">
              <div className="immersiveProgressFill" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="immersiveProgressLabel">{stageLabel}</p>
          </div>
        )}
        <button
          type="button"
          className="immersiveGenerateCta immersiveTouchTarget"
          onClick={generateImmersiveVideo}
          disabled={!readyToGenerate || busy}
        >
          <span className="immersiveGenerateCtaText">
            {busy ? "Rendering walkthrough…" : "Generate immersive video"}
          </span>
          <span className="immersiveGenerateCtaShimmer" aria-hidden />
        </button>
      </div>

      {revealVideo && videoSrc && (
        <section className="immersiveReveal" aria-label="Generated walkthrough">
          <div className="immersiveRevealTop">
            <span className="immersiveRevealBadge">Ready to share</span>
            <button type="button" className="immersiveRevealClose immersiveTouchTarget" onClick={dismissReveal}>
              Close
            </button>
          </div>
          <video
            ref={videoRef}
            src={videoSrc}
            className="immersiveRevealVideo"
            controls
            autoPlay
            muted
            loop
            playsInline
          />
        </section>
      )}
    </main>
  );
}
