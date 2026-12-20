import { NextResponse } from "next/server";
import { buildPack, packToMarkdown } from "@/lib/edgar";

// GET /api/pack?ticker=NFLX  -> the free data pack as JSON (add &format=md for Markdown).
// No Claude or Flashpoint calls. In demo mode it returns the made-up company.

export const maxDuration = 120;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ticker = url.searchParams.get("ticker") ?? "";
  try {
    const pack = await buildPack(ticker);
    if (url.searchParams.get("format") === "md") {
      return new NextResponse(packToMarkdown(pack), { headers: { "content-type": "text/markdown; charset=utf-8" } });
    }
    return NextResponse.json(pack);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
