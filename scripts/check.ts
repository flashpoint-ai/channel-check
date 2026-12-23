// Run Channel Check from the terminal, for your own agent, a Claude skill or a cron job.
//
//   npm run check -- NFLX                 # data pack + claims, prints JSON, writes the one-pager
//   npm run check -- NFLX --pack-only     # just the free data pack (no Claude, no Flashpoint)
//   npm run check -- NFLX --field         # also runs the customer survey (paid, Flashpoint live mode)
//   npm run check -- NFLX --audience "US adults who pay for Netflix"
//
// Keys and settings come from .env.local or your shell. Your shell wins if both set the same one.
// It never asks for a real-customer quote.

import { mkdirSync, writeFileSync } from "node:fs";
import { runStep, type CheckInput, type Step } from "../lib/check";
import { packToMarkdown } from "../lib/edgar";
import { buildNote } from "../lib/note";
import type { ChannelVerdict } from "../lib/verdict";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* no .env.local; use the shell */
}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const ticker = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--audience") ?? "DEMO";

const input: CheckInput = { ticker, audience: opt("audience") };
const steps: Step[] = flag("pack-only") ? ["pack"] : flag("field") ? ["pack", "claims", "design", "synthetic", "results"] : ["pack", "claims"];
let spent = 0;
let verdict: ChannelVerdict | undefined;
const record: { step: Step; mode: string; usdc: number; text: string }[] = [];
const tokens = { inputTokens: 0, outputTokens: 0 };

for (const step of steps) {
  process.stderr.write(`${step}... `);
  const r = await runStep(step, input);
  if (r.pack) input.pack = r.pack;
  if (r.claims) input.brief = r.claims;
  input.conversationId = r.conversationId;
  input.surveyId = r.surveyId;
  if (r.verdict) verdict = r.verdict;
  if (r.usage) {
    tokens.inputTokens += r.usage.inputTokens;
    tokens.outputTokens += r.usage.outputTokens;
  }
  spent += r.costUsdc;
  record.push({ step, mode: r.mode, usdc: r.costUsdc, text: r.text });
  process.stderr.write(`done (${r.mode}${r.costUsdc ? `, ${r.costUsdc.toFixed(2)} USDC` : ""})\n`);
  if (r.handoff) {
    process.stderr.write(`\nFlashpoint isn't connected, so no answers were made up. Paste this into an agent with the Flashpoint MCP to ask real people:\n\n${r.handoff}\n`);
    break;
  }
  // Don't pay for a results read if the panel never ran.
  if (step === "synthetic" && r.mode === "live" && /\b(error|needs|missing|invalid)\b/i.test(r.text)) {
    process.stderr.write(`\nThe synthetic panel did not run, so results were skipped. Flashpoint said:\n${r.text}\n`);
    break;
  }
}

const dir = "runs";
mkdirSync(dir, { recursive: true });
const stamp = `${input.pack?.ticker ?? ticker}-${new Date().toISOString().replace(/[:.]/g, "-")}`;
writeFileSync(`${dir}/${stamp}.json`, JSON.stringify({ input: { ticker, audience: input.audience }, steps: record, brief: input.brief, verdict, flashpoint_usdc: spent, claude: tokens }, null, 2));
if (input.pack) writeFileSync(`${dir}/${stamp}-pack.md`, packToMarkdown(input.pack));
if (input.pack && input.brief) writeFileSync(`${dir}/${stamp}-update.md`, buildNote(input.pack, input.brief, verdict));

const pack = input.pack ? { ...input.pack, docs: input.pack.docs.map(({ markdown, ...d }) => d) } : undefined;
console.log(JSON.stringify({ pack, claims: input.brief ?? null, verdict: verdict ?? null, flashpoint_usdc: spent, claude: tokens }, null, 2));
process.stderr.write(`\nSaved runs/${stamp}-pack.md${input.brief ? `, runs/${stamp}-update.md` : ""} and runs/${stamp}.json. Flashpoint spend: ${spent.toFixed(2)} USDC. Claude: ${tokens.inputTokens} in, ${tokens.outputTokens} out tokens.\n`);
