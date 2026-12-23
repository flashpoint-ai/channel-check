// Runs the whole flow in demo mode and checks every step. No network, no spend.
//   npm test
process.env.FILINGS_MODE = "mock";
process.env.CLAUDE_MODE = "mock";
process.env.FLASHPOINT_MODE = "mock";
process.env.MOCK_DELAY_MS = "0";

import { runStep, STEPS, buildPrompt, type CheckInput } from "../lib/check";
import { getClaudeMode } from "../lib/claude";
import { extractVerdict, decideVerdict, type ChannelVerdict } from "../lib/verdict";
import { parseBrief, quoteInDoc } from "../lib/claims";
import { htmlToMarkdown, cutSection, SECTIONS, capWords, countWords } from "../lib/html-md";
import { pickFilings, quarterlyRevenue, packToMarkdown, exhibitsFromIndex } from "../lib/edgar";
import { buildNote } from "../lib/note";
import { extractJson } from "../lib/reply";
import { checkPanelArgs } from "../lib/mock";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failures++;
};

const input: CheckInput = { ticker: "DEMO", syntheticSize: 150 };
let verdict: ChannelVerdict | undefined;
for (const step of STEPS) {
  const r = await runStep(step, input);
  check(r.mode === "mock" && r.costUsdc === 0, `${step}: demo, no spend (${r.tool})`);
  if (r.pack) input.pack = r.pack;
  if (r.claims) input.brief = r.claims;
  input.conversationId = r.conversationId;
  input.surveyId = r.surveyId;
  if (r.verdict) verdict = r.verdict;
}

const p = input.pack!;
check(p.docs.length === 3 && p.docs.map((d) => d.form).join(",") === "8-K,10-Q,10-K", "pack has the earnings release, 10-Q and 10-K");
check(p.docs.every((d) => d.words > 0 && d.words <= d.wordsOriginal), "every doc is compact Markdown with word counts");
check(p.revenue?.yoyPct === 14, "pack carries quarterly revenue and YoY growth");
check(packToMarkdown(p).includes("# [d2] 10-Q"), "pack exports as one Markdown file");

const b = input.brief!;
check(b.claims.length >= 3 && b.claims.length <= 5, "3 to 5 claims to check");
check(b.claims.every((c) => c.verified), "every demo quote is found word for word in its filing");
check(b.claims.every((c) => c.test.question && !c.test.question.toLowerCase().includes("management")), "each claim has a neutral customer question");
check(b.whatHappened.length > 0 && b.notCheckable.length > 0, "brief has what happened and the claims customers can't check");

const v = verdict;
check(!!v && v.claims.length === b.claims.length, "results step scored every claim");
check(!!v && v.claims.map((c) => c.verdict).join(",") === "backed,not_backed,mixed,backed", `verdicts: ${v?.claims.map((c) => c.verdict).join(", ")}`);

const note = buildNote(p, b, v);
check(/Management said vs customers say/.test(note) && /Where they differ/.test(note) && /Not investment advice/.test(note), "one-page update has the comparison, the gaps and the disclaimer");
check(/Not checked yet/.test(buildNote(p, b)), "update works before the customer check (free version)");

check(/DRAFT/.test(buildPrompt("design", input)) && /Never quote management/.test(buildPrompt("design", input)), "survey stays a draft and never quotes management");
check(/QUOTE ONLY/.test(buildPrompt("real", input)) && /Do NOT confirm/.test(buildPrompt("real", input)), "real-customer step is quote only");

// The label comes from the numbers and the bar set before the survey, not from the agent.
check(decideVerdict(50, 50) === "backed" && decideVerdict(41, 50) === "mixed" && decideVerdict(39, 50) === "not_backed", "verdict thresholds");
const sneaky = "```json\n" + JSON.stringify({ claims: [{ id: "c1", customerScore: 20, verdict: "backed" }] }) + "\n```";
check(extractVerdict(sneaky, { ticker: "X", audience: "y", plan: b.claims })?.claims[0].verdict === "not_backed", "agent can't override the verdict");
const receipt = '{"result":{"final_text":"```json\\n{\\"claims\\":[{\\"id\\":\\"c1\\",\\"customerScore\\": [64%](#fp-receipt:abc)}]}\\n```"}}';
check(extractVerdict(receipt, { ticker: "X", audience: "y", plan: b.claims })?.claims[0].customerScore === 64, "reads Flashpoint's envelope and receipt links");

// A made-up quote is flagged, not trusted.
const fake = parseBrief("```json\n" + JSON.stringify({ claims: [{ id: "c1", quote: "Customers adore our new pricing tiers", said: "x", docId: "d1", test: { question: "q?", supportAt: 50 } }] }) + "\n```", p);
check(fake?.claims[0].verified === false, "a quote that isn't in the filing is marked unverified");
check(quoteInDoc("The price increase was well received ... minimal impact on retention.", p.docs[1]), "quotes with an ellipsis still verify");
check(extractJson("no json here") === undefined, "reply without JSON gives no result");

// Filing parser, on a tiny inline-XBRL-style 10-Q.
const html = `<html><head><title>x</title></head><body><ix:header><ix:hidden>hidden facts</ix:hidden></ix:header>
<p>Table of Contents</p><table><tr><td>Item 2.</td><td>Management&#8217;s Discussion and Analysis</td><td>12</td></tr><tr><td>Item 3.</td><td>Quantitative</td><td>20</td></tr></table>
<p style="font-weight:bold">Item 2. Management&rsquo;s Discussion and Analysis of Financial Condition</p>
<p>${"Demand remained strong across regions and pricing held. ".repeat(20)}</p>
<table><tr><td>Revenue</td><td>$</td><td>412.6</td></tr></table>
<p>Item 3. Quantitative and Qualitative Disclosures About Market Risk</p><p>Rates.</p></body></html>`;
const md = htmlToMarkdown(html);
check(!md.includes("hidden facts") && md.includes("Revenue | 412.6"), "HTML to Markdown drops XBRL header, keeps table rows");
const mdna = cutSection(md, SECTIONS["10-Q"][0].start, SECTIONS["10-Q"][0].end);
check(!!mdna && mdna.includes("pricing held") && !mdna.includes("Rates."), "MD&A cut skips the table of contents and stops at Item 3");
check(countWords(capWords("a b c d e f", 3)) < 12 && capWords("a b", 3) === "a b", "word cap");

const picks = pickFilings({
  form: ["8-K", "10-Q", "8-K", "10-K", "10-Q"],
  items: ["5.02", "", "2.02,9.01", "", ""],
  accessionNumber: ["a", "b", "c", "d", "e"],
  filingDate: ["", "", "", "", ""],
  reportDate: ["", "", "", "", ""],
  primaryDocument: ["", "", "", "", ""],
});
check(picks.map((x) => `${x.kind}@${x.i}`).join(",") === "8-K@2,10-Q@1,10-K@3", "picks the earnings 8-K, the newer 10-Q and the 10-K");
const rev = quarterlyRevenue({
  Revenues: {
    units: {
      USD: [
        { start: "2025-07-01", end: "2025-09-30", val: 100, filed: "2025-11-01" },
        { start: "2025-01-01", end: "2025-09-30", val: 290, filed: "2025-11-01" },
        { start: "2026-07-01", end: "2026-09-30", val: 115, filed: "2026-11-01" },
      ],
    },
  },
});
check(rev?.quarters.length === 2 && rev.yoyPct === 15, "XBRL revenue keeps only quarters and computes YoY");

const idx = `<table><tr><td>1</td><td>8-K</td><td><a href="/Archives/x/d8k.htm">d8k.htm</a></td><td>8-K</td></tr>
<tr><td>2</td><td>EX-99.1</td><td><a href="/Archives/x/pr.htm">pr.htm</a></td><td>EX-99.1</td></tr>
<tr><td>3</td><td>EX-99.2</td><td><a href="/Archives/x/letter.htm">letter.htm</a></td><td>EX-99.2</td></tr>
<tr><td>4</td><td>GRAPHIC</td><td><a href="/Archives/x/logo.jpg">logo.jpg</a></td><td>GRAPHIC</td></tr></table>`;
check(exhibitsFromIndex(idx).join(",") === "pr.htm,letter.htm", "8-K: finds the press release and shareholder letter exhibits by type, not file name");

let threw = false;
try {
  await runStep("design", { ticker: "DEMO" });
} catch {
  threw = true;
}
check(threw, "survey design needs the pack and claims first");


// Panel actions were renamed (create_and_run -> synth_create_and_run, Dec 2026).
let oldNameRejected = false;
try { checkPanelArgs({ action: "create_and_run", name: "x", num_respondents: 10, research_objective: "x" }); } catch { oldNameRejected = true; }
check(oldNameRejected, "panel rejects the old create_and_run action name");
let newNameOk = true;
try { checkPanelArgs({ action: "synth_create_and_run", name: "x", num_respondents: 10, research_objective: "x", survey_id: "s" }); } catch { newNameOk = false; }
check(newNameOk, "panel accepts synth_create_and_run");

// A pasted key turns the live step on locally, but not on a public Vercel URL.
const saved = { ...process.env };
const mode = (e: Record<string, string>) => {
  for (const k of ["CLAUDE_MODE", "ANTHROPIC_API_KEY", "VERCEL"]) delete process.env[k];
  Object.assign(process.env, e);
  return getClaudeMode();
};
check(mode({}) === "mock", "no key: demo");
check(mode({ ANTHROPIC_API_KEY: "k" }) === "live", "a pasted key is enough on your computer");
check(mode({ ANTHROPIC_API_KEY: "k", VERCEL: "1" }) === "mock", "on Vercel a key alone stays in demo");
check(mode({ ANTHROPIC_API_KEY: "k", VERCEL: "1", CLAUDE_MODE: "live" }) === "live", "on Vercel CLAUDE_MODE=live opts in");
check(mode({ ANTHROPIC_API_KEY: "k", CLAUDE_MODE: "mock" }) === "mock", "CLAUDE_MODE=mock keeps the demo");
for (const k of ["CLAUDE_MODE", "ANTHROPIC_API_KEY", "VERCEL"]) delete process.env[k];
Object.assign(process.env, saved);

// Real research and no Flashpoint wallet: hand back the survey prompt, never made-up answers.
for (const step of ["design", "synthetic", "results", "real"] as const) {
  const h = await runStep(step, { ...input, pack: { ...input.pack!, source: "sec" as never } });
  check(!!h.handoff && !h.verdict && h.costUsdc === 0, `${step}: survey prompt instead of made-up answers`);
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
