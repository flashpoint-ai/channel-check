// The Channel Check flow. Free steps first, paid steps after.
//
//   pack       -> SEC EDGAR: latest 10-K, newer 10-Q, latest earnings release, plus
//                 quarterly revenue from XBRL. Compact Markdown. Free, no key.
//   claims     -> Claude: one reader per filing (in parallel) lists what management
//                 says about customers; a lead pass picks the 3 to 5 claims customers
//                 can check and writes the quarter up. Needs a Claude key.
//   design     -> Flashpoint tool_survey drafts one neutral customer survey (draft only)
//   synthetic  -> Flashpoint panel runs AI personas matching the customers. Minutes.
//   results    -> Flashpoint tool_survey scores each claim as JSON
//   real       -> Flashpoint tool_survey QUOTE to ask real customers. Quote only.
//
// Flashpoint live cost (public wallet prices): 0.50 + up to 0.60 + 0.50 + 0.50,
// about 2.10 USDC, before any real-panel spend.

import { getClient, getMode, type ToolResult } from "./flashpoint";
import { handoffPrompt } from "./handoff";
import { buildPack, getFilingsMode } from "./edgar";
import { askClaude, getClaudeMode } from "./claude";
import { READER_SYSTEM, LEAD_SYSTEM, readerPrompt, leadPrompt, parseCandidates, parseBrief, type Candidate } from "./claims";
import { extractVerdict, VERDICT_SCHEMA, type ChannelVerdict } from "./verdict";
import { stripJson } from "./reply";
import type { ClaimsBrief, DataPack } from "./types";

export type Step = "pack" | "claims" | "design" | "synthetic" | "results" | "real";
export const STEPS: Step[] = ["pack", "claims", "design", "synthetic", "results", "real"];

export type CheckInput = {
  ticker: string;
  /** Who to survey. Defaults to the audience Claude suggests. */
  audience?: string;
  syntheticSize?: number;
  realSize?: number;
  pack?: DataPack;
  brief?: ClaimsBrief;
  conversationId?: string;
  surveyId?: string;
};

export type StepResult = Omit<ToolResult, "data"> & {
  step: Step;
  tool: string;
  brief: string;
  mode: "mock" | "live";
  pack?: DataPack;
  claims?: ClaimsBrief;
  verdict?: ChannelVerdict;
  /** Set instead of made-up answers when the research is real and Flashpoint isn't connected. */
  handoff?: string;
  /** Claude step only. */
  usage?: { calls: number; inputTokens: number; outputTokens: number };
};

export const TOOL_FOR: Record<Step, string> = {
  pack: "sec-edgar",
  claims: "claude (1 reader per filing + lead)",
  design: "tool_survey",
  synthetic: "panel",
  results: "tool_survey",
  real: "tool_survey",
};

export const audienceOf = (i: CheckInput) => i.audience?.trim() || i.brief?.audience || `Customers of ${i.pack?.company ?? i.ticker}`;

export function buildPrompt(step: Exclude<Step, "pack" | "claims">, input: CheckInput): string {
  const claims = input.brief?.claims ?? [];
  const company = input.pack?.company ?? input.ticker;
  const list = claims
    .map((c) => `- ${c.id}: ${c.said}\n  Suggested question: ${c.test.question}\n  Counts as backed if at least ${c.test.supportAt}% of customers back it.`)
    .join("\n");
  const audience = audienceOf(input);
  switch (step) {
    case "design":
      return [
        `We are running a channel check on ${company}: does what management told investors match what customers say?`,
        `Audience: ${audience}`,
        `Claims to test:`,
        list,
        ``,
        `Design one survey of at most 12 questions. Keep it a DRAFT. Do not publish, recruit or send anything.`,
        `- Screen for the audience above (current customers, plus recent ex-customers where it fits).`,
        `- One neutral question per claim. Never quote management, mention earnings or name the stock. Randomize their order.`,
        `- One open-ended question that could surface something management didn't mention.`,
        `- End with 2 or 3 profile questions we can split results by.`,
        `Run surveycheck and publish readiness. Reply with the question list and the survey_id.`,
      ].join("\n");
    case "synthetic":
      return [
        `Create a synthetic panel of ${Math.min(200, input.syntheticSize ?? 150)} personas matching: ${audience}.`,
        `Run them through survey ${input.surveyId ?? "(the draft from this conversation)"}. Tag responses as synthetic. Do not recruit real people.`,
      ].join("\n");
    case "results":
      return [
        `Analyze the channel check responses so far (synthetic, plus real if any were fielded, reported separately).`,
        `Claims:`,
        list,
        `For each claim give customerScore: the % of respondents whose answers back the claim (0 to 100). Add the key number in words, one short quote, and where it changes by group.`,
        `List anything customers raised that management didn't mention, 2 to 4 things to watch next quarter, and anything synthetic results or small groups can't tell us.`,
        "End with one ```json code block in exactly this shape. Use plain numbers (no % signs) and no links or receipts inside the JSON:",
        VERDICT_SCHEMA,
      ].join("\n");
    case "real":
      return [
        `Before we rely on this channel check, we want to confirm it with real customers.`,
        `Audience: ${input.realSize ?? 300} real respondents matching: ${audience}.`,
        `Get a price QUOTE ONLY to recruit them (Prolific or Dynata, whichever fits) for this same survey, with feasibility and field time.`,
        `Do NOT confirm, check out or charge anything.`,
      ].join("\n");
  }
}

async function findClaims(input: CheckInput): Promise<StepResult> {
  const pack = input.pack!;
  if (pack.source !== "demo" && getClaudeMode() === "mock") {
    throw new Error("The data pack is ready (download it above). To list management's claims from real filings, add ANTHROPIC_API_KEY to .env.local and restart. On Vercel, also set CLAUDE_MODE=live.");
  }
  // One reader per filing, in parallel. Each sees only its own filing, so no single context fills up.
  const reads = await Promise.all(
    pack.docs.map(async (d) => {
      const prompt = readerPrompt(pack, d);
      const r = await askClaude({ kind: "reader", system: READER_SYSTEM, prompt, docId: d.id, demo: pack.source === "demo" });
      return { d, r, items: parseCandidates(r.text) ?? ([] as Candidate[]) };
    }),
  );
  const candidates = reads.map(({ d, items }) => ({ docId: d.id, label: d.label, items }));
  if (!candidates.some((c) => c.items.length)) throw new Error("Claude found no statements about customers in these filings.");

  const prompt = leadPrompt(pack, candidates);
  const lead = await askClaude({ kind: "lead", system: LEAD_SYSTEM, prompt, demo: pack.source === "demo" });
  const claims = parseBrief(lead.text, pack);
  if (!claims) throw new Error("Claude's reply had no claims JSON. Try again.");

  const all = [...reads.map((x) => x.r), lead];
  return {
    text: stripJson(lead.text),
    costUsdc: 0,
    step: "claims",
    tool: TOOL_FOR.claims,
    brief: prompt,
    mode: lead.mode,
    claims,
    usage: { calls: all.length, inputTokens: all.reduce((s, r) => s + r.inputTokens, 0), outputTokens: all.reduce((s, r) => s + r.outputTokens, 0) },
  };
}

export async function runStep(step: Step, input: CheckInput): Promise<StepResult> {
  if (!input.ticker?.trim()) throw new Error("Enter a ticker first.");
  if (step !== "pack" && !input.pack) throw new Error("Build the data pack first.");
  if (["design", "synthetic", "results", "real"].includes(step) && !input.brief?.claims.length) throw new Error("Find the claims first.");
  if (["synthetic", "results", "real"].includes(step) && !input.conversationId) throw new Error("Draft the survey first.");

  if (step === "pack") {
    const pack = await buildPack(input.ticker);
    return {
      text: `${pack.docs.length} filings, ${pack.docs.reduce((s, d) => s + d.words, 0).toLocaleString()} words kept.`,
      costUsdc: 0,
      step,
      tool: TOOL_FOR.pack,
      brief: "SEC EDGAR: company_tickers.json, submissions, filing documents, XBRL company facts",
      mode: pack.source === "demo" ? "mock" : "live",
      pack,
    };
  }
  if (step === "claims") return findClaims(input);

  if (input.pack!.source !== "demo" && getMode() === "mock") {
    const prompt = buildPrompt("design", input);
    return { text: "Survey prompt ready. Nothing was sent.", costUsdc: 0, step, tool: TOOL_FOR[step], brief: prompt, mode: "mock", handoff: handoffPrompt(prompt) };
  }

  const client = await getClient();
  const tool = TOOL_FOR[step];
  const prompt = buildPrompt(step, input);
  const args: Record<string, unknown> =
    tool === "panel"
      ? { action: "synth_create_and_run", name: `${input.ticker} channel check panel`, num_respondents: Math.min(200, input.syntheticSize ?? 150), research_objective: prompt, survey_id: input.surveyId }
      : {
          brief: prompt,
          ...(input.conversationId ? { conversation_id: input.conversationId } : {}),
          ...(input.surveyId ? { survey_id: input.surveyId } : {}),
        };

  const res = await client.callTool(tool, args);
  const surveyId = (tool === "tool_survey" && res.surveyId) || input.surveyId;
  const verdict =
    step === "results" ? extractVerdict(res.text, { ticker: input.ticker, audience: audienceOf(input), surveyId, plan: input.brief!.claims }) : undefined;

  return {
    text: verdict ? stripJson(res.text) : res.text,
    costUsdc: res.costUsdc,
    conversationId: tool === "tool_survey" ? (res.conversationId ?? input.conversationId) : input.conversationId,
    surveyId,
    step,
    tool,
    brief: prompt,
    mode: client.mode,
    verdict,
  };
}

export { getFilingsMode, getClaudeMode };
