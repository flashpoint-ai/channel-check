// Claude reads the data pack. Live mode calls the Claude API; mock mode returns
// canned answers about the made-up demo company. No key, no spend.
//
// Docs: https://platform.claude.com/docs

import Anthropic from "@anthropic-ai/sdk";
import { mockCandidates, mockBrief } from "./mock-claims";

export type ClaudeResult = { text: string; inputTokens: number; outputTokens: number; mode: "mock" | "live" };

const env = (k: string, fallback = "") => process.env[k]?.trim() || fallback;

/**
 * CLAUDE_MODE wins if you set it. If you don't, a pasted key turns Claude on when the
 * app runs on your computer. A Vercel URL is public, so there you opt in with CLAUDE_MODE=live.
 */
export function getClaudeMode(): "mock" | "live" {
  const mode = env("CLAUDE_MODE");
  if (mode) return mode === "live" ? "live" : "mock";
  return env("ANTHROPIC_API_KEY") && !process.env.VERCEL ? "live" : "mock";
}

export const CLAUDE_MODEL = () => env("CLAUDE_MODEL", "claude-opus-5-5");
/** The model each filing reader (subagent) uses. Defaults to CLAUDE_MODEL. */
export const SUBAGENT_MODEL = () => env("CLAUDE_SUBAGENT_MODEL", CLAUDE_MODEL());

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export async function askClaude(opts: {
  kind: "reader" | "lead";
  system: string;
  prompt: string;
  /** For the demo reader: which demo filing it is reading. */
  docId?: string;
  /** The made-up demo company always gets canned answers, so it never uses your key. */
  demo?: boolean;
}): Promise<ClaudeResult> {
  if (opts.demo || getClaudeMode() === "mock") {
    await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY_MS ?? 900)));
    return { text: opts.kind === "reader" ? mockCandidates(opts.docId ?? "d1") : mockBrief(), inputTokens: 0, outputTokens: 0, mode: "mock" };
  }
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    throw new Error("CLAUDE_MODE=live needs ANTHROPIC_API_KEY in .env.local or your Vercel project settings.");
  }

  const client = new Anthropic();
  const lead = opts.kind === "lead";
  const stream = client.beta.messages.stream({
    model: lead ? CLAUDE_MODEL() : SUBAGENT_MODEL(),
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    max_tokens: 64000,
    thinking: { type: "adaptive" },
    output_config: { effort: env(lead ? "CLAUDE_EFFORT" : "CLAUDE_SUBAGENT_EFFORT", lead ? "high" : "medium") as Effort },
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("Claude declined this request. Try another ticker.");
  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  if (!text.trim()) throw new Error("Claude returned no text. Try again.");
  return { text, inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens, mode: "live" };
}
