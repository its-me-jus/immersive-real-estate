import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { isTrustedGeminiDownloadUrl } from "@/lib/trustedGeminiAssetUrl";

export async function GET(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_AUTH_DISABLED !== "true") {
    const supabase = await createServerClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const uri = request.nextUrl.searchParams.get("uri");
  if (!uri) {
    return NextResponse.json({ error: "Missing uri parameter." }, { status: 400 });
  }

  if (!isTrustedGeminiDownloadUrl(uri)) {
    return NextResponse.json({ error: "Invalid video source." }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Video download unavailable." }, { status: 503 });
  }

  const separator = uri.includes("?") ? "&" : "?";
  const upstream = `${uri}${separator}key=${encodeURIComponent(apiKey)}`;

  const upstreamRes = await fetch(upstream);
  if (!upstreamRes.ok) {
    return NextResponse.json({ error: "Could not fetch video." }, { status: 502 });
  }

  const contentType = upstreamRes.headers.get("content-type") ?? "video/mp4";
  return new NextResponse(upstreamRes.body, {
    status: 200,
    headers: { "Content-Type": contentType }
  });
}
