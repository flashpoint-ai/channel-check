// Finding management's customer claims. A "subagent" reads each filing in
// parallel and lists candidate claims; a lead pass merges them, picks the ones
// customers can actually check, and writes the quarter up.

import { extractJson } from "./reply";
import type { ClaimsBrief, Claim, DataPack, PackDoc, Topic } from "./types";

export type Candidate = {
  quote: string;
  said: string;
  topic: Topic;
  section: string;
  strength: number;
  checkable: boolean;
  why: string;
};

export const READER_SYSTEM = `You are a buy-side analyst reading one SEC filing. Your only job is to find what management says about customers: demand, pricing power, retention and churn, engagement or usage, competition, satisfaction. Copy each quote word for word from the filing. Never invent or paraphrase inside a quote. Ignore boilerplate risk factors and forward-looking-statement disclaimers.`;

export const LEAD_SYSTEM = `You are a buy-side analyst writing a quarterly channel-check plan. You work only from the candidate claims and filing excerpts you are given. You pick the claims that the company's customers can confirm or contradict from their own experience, and you write survey questions that are neutral: they never quote management, never name the stock, and never lead. Write plainly, for a busy portfolio manager.`;

export const CANDIDATES_SCHEMA = `{
  "candidates": [{
    "quote": "exact words from the filing",
    "said": "the claim in one plain sentence",
    "topic": "demand | pricing | retention | engagement | competition | satisfaction | other",
    "section": "where in the filing, for example MD&A or CEO quote",
    "strength": 0,
    "checkable": true,
    "why": "why customers can or can't speak to it"
  }]
}`;

export const BRIEF_SCHEMA = `{
  "period": "for example Q3 2026",
  "headline": "the quarter in one sentence, twenty words or fewer",
  "whatHappened": [{ "point": "one fact with a number", "docId": "d1" }],
  "whatMatters": ["one line each"],
  "audience": "who the company's customers are, specific enough to recruit",
  "claims": [{
    "id": "c1",
    "short": "six words or fewer",
    "quote": "management's exact words",
    "said": "one plain sentence a customer could agree or disagree with",
    "topic": "demand | pricing | retention | engagement | competition | satisfaction | other",
    "docId": "d1",
    "section": "string",
    "strength": 0,
    "customers": "which customers to ask",
    "whyItMatters": "what it means for the investment case if customers disagree",
    "test": { "question": "one neutral survey question", "supportAt": 50 }
  }],
  "notCheckable": [{ "said": "string", "why": "string" }]
}`;

export function readerPrompt(p: DataPack, d: PackDoc): string {
  return [
    `Company: ${p.company} (${p.ticker}).`,
    `Filing [${d.id}]: ${d.label}. Sections: ${d.sections.join(", ")}.`,
    ``,
    `List up to 8 statements management makes about customers. For each, rate strength: how firmly management says it (0 = hedged, 100 = stated as fact). Mark checkable = true only if the company's own customers could confirm or contradict it from their experience (a price increase they noticed, whether they plan to stay, how often they use the product). Margins, guidance and accounting are not checkable.`,
    ``,
    `<filing>`,
    d.markdown,
    `</filing>`,
    ``,
    "End with one ```json code block in exactly this shape:",
    CANDIDATES_SCHEMA,
  ].join("\n");
}

export function leadPrompt(p: DataPack, candidates: { docId: string; label: string; items: Candidate[] }[]): string {
  const rev = p.revenue?.quarters.at(-1);
  return [
    `Company: ${p.company} (${p.ticker})${p.industry ? `, ${p.industry}` : ""}.`,
    rev ? `Latest quarterly revenue (XBRL): $${(rev.val / 1e6).toFixed(1)}M for the quarter ended ${rev.end}${p.revenue?.yoyPct !== undefined ? `, ${p.revenue.yoyPct}% vs a year earlier` : ""}.` : "",
    ``,
    `Filing readers found these candidate claims about customers:`,
    JSON.stringify(candidates, null, 2),
    ``,
    `Filing excerpts for context (first part of each):`,
    ...p.docs.map((d) => `[${d.id}] ${d.label}\n${d.markdown.slice(0, 6000)}`),
    ``,
    `Do four things:`,
    `1. whatHappened: 3 or 4 facts from the filings, each with a number and the docId it came from.`,
    `2. whatMatters: 2 or 3 lines on what matters for the investment case.`,
    `3. claims: merge duplicates and pick the 3 to 5 checkable claims that matter most. Keep management's exact quote. Write one neutral survey question per claim that real customers can answer, and the % of customers whose answers must back the claim for it to hold (supportAt). Set the bar where a skeptical analyst would.`,
    `4. notCheckable: up to 3 important claims customers can't speak to, and why.`,
    `If customers are businesses, say which job titles to ask in "customers" and "audience".`,
    "Reply with a two-line summary, then end with one ```json code block in exactly this shape:",
    BRIEF_SCHEMA,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const pct = (v: unknown, fallback = 50) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
};
const TOPICS: Topic[] = ["demand", "pricing", "retention", "engagement", "competition", "satisfaction", "other"];
const topic = (v: unknown): Topic => (TOPICS.includes(v as Topic) ? (v as Topic) : "other");

export function parseCandidates(text: string): Candidate[] | undefined {
  const j = extractJson(text) as Record<string, unknown> | undefined;
  if (!j || !Array.isArray(j.candidates)) return undefined;
  return arr<Record<string, unknown>>(j.candidates)
    .map((c) => ({
      quote: str(c.quote),
      said: str(c.said),
      topic: topic(c.topic),
      section: str(c.section),
      strength: pct(c.strength),
      checkable: c.checkable !== false,
      why: str(c.why),
    }))
    .filter((c) => c.quote && c.said);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^a-z0-9$%.' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** True if the quote appears in the filing (ignoring case, punctuation and spacing). */
export function quoteInDoc(quote: string, doc?: PackDoc): boolean {
  if (!doc || !quote) return false;
  const q = norm(quote.replace(/\.{3}|…/g, " "));
  const body = norm(doc.markdown);
  // Allow an ellipsis in the middle: every long-enough piece must be there.
  const pieces = quote.split(/\.{3}|…/).map(norm).filter((x) => x.length > 12);
  return body.includes(q) || (pieces.length > 0 && pieces.every((x) => body.includes(x)));
}

export function parseBrief(text: string, pack: DataPack): ClaimsBrief | undefined {
  const j = extractJson(text) as Record<string, unknown> | undefined;
  if (!j || typeof j !== "object") return undefined;
  const docIds = new Set(pack.docs.map((d) => d.id));
  const claims: Claim[] = arr<Record<string, unknown>>(j.claims)
    .map((c, i) => {
      const test = (c.test ?? {}) as Record<string, unknown>;
      const docId = docIds.has(str(c.docId)) ? str(c.docId) : pack.docs[0].id;
      const quote = str(c.quote);
      return {
        id: str(c.id) || `c${i + 1}`,
        short: str(c.short) || str(c.said).split(" ").slice(0, 6).join(" "),
        quote,
        said: str(c.said),
        topic: topic(c.topic),
        docId,
        section: str(c.section),
        strength: pct(c.strength, 70),
        customers: str(c.customers),
        whyItMatters: str(c.whyItMatters),
        test: { question: str(test.question), supportAt: pct(test.supportAt, 50) },
        // Checked by the app, not claimed by the model.
        verified: quoteInDoc(quote, pack.docs.find((d) => d.id === docId)) || pack.docs.some((d) => quoteInDoc(quote, d)),
      };
    })
    .filter((c) => c.said && c.test.question)
    .slice(0, 5);
  if (!claims.length) return undefined;
  return {
    period: str(j.period),
    headline: str(j.headline),
    whatHappened: arr<Record<string, unknown>>(j.whatHappened)
      .map((w) => ({ point: str(w.point), docId: str(w.docId) }))
      .filter((w) => w.point),
    whatMatters: arr<unknown>(j.whatMatters).map(str).filter(Boolean),
    audience: str(j.audience),
    claims,
    notCheckable: arr<Record<string, unknown>>(j.notCheckable)
      .map((n) => ({ said: str(n.said), why: str(n.why) }))
      .filter((n) => n.said),
  };
}
