import { NextResponse } from "next/server";
import { getMode } from "@/lib/flashpoint";
import { getClaudeMode, CLAUDE_MODEL } from "@/lib/claude";
import { getFilingsMode } from "@/lib/edgar";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    filingsMode: getFilingsMode(),
    claudeMode: getClaudeMode(),
    mode: getMode(),
    model: CLAUDE_MODEL(),
    maxPerSession: Number(process.env.MAX_USDC_PER_SESSION ?? 5),
  });
}
