// What customers said about each claim. The survey agent returns the numbers;
// the app decides the label from them and the bar set before the survey, so the
// label can never disagree with the data.

import { extractJson } from "./reply";
import type { Claim } from "./types";

export type VerdictLabel = "backed" | "mixed" | "not_backed";

export type ClaimResult = {
  id: string;
  short: string;
  said: string;
  /** How firmly management said it, 0 to 100. */
  strength: number;
  /** % of customers whose answers back the claim. */
  customerScore: number;
  supportAt: number;
  verdict: VerdictLabel;
  /** The key number in words. */
  stat: string;
  quote?: string;
  segmentNote?: string;
};

export type ChannelVerdict = {
  survey_id?: string;
  updated_at: string;
  ticker: string;
  audience: string;
  source: "synthetic" | "real";
  n: number;
  claims: ClaimResult[];
  /** Things customers raised that management didn't mention. */
  surprises: string[];
  /** What to watch next quarter. */
  watch: string[];
  caveats: string[];
};

/** Backed if customers clear the bar, not backed if they miss it by 10+ points, too close to call in between. */
export function decideVerdict(score: number, supportAt: number): VerdictLabel {
  if (score >= supportAt) return "backed";
  if (score >= supportAt - 10) return "mixed";
  return "not_backed";
}

export const VERDICT_SCHEMA = `{
  "source": "synthetic | real",
  "n": 0,
  "claims": [{
    "id": "c1",
    "customerScore": 0,
    "stat": "the key number in words",
    "quote": "one short open-ended answer",
    "segmentNote": "where it changes by group"
  }],
  "surprises": ["string"],
  "watch": ["string"],
  "caveats": ["string"]
}`;

const num = (v: unknown, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const strs = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

export function extractVerdict(text: string, ctx: { ticker: string; audience: string; surveyId?: string; plan: Claim[] }): ChannelVerdict | undefined {
  const j = extractJson(text) as Record<string, unknown> | undefined;
  if (!j || !Array.isArray(j.claims)) return undefined;
  const byId = new Map(ctx.plan.map((c) => [c.id, c]));
  const claims = (j.claims as Record<string, unknown>[])
    .map((r, i): ClaimResult | undefined => {
      const planned = byId.get(String(r.id)) ?? ctx.plan[i];
      if (!planned) return undefined;
      const score = num(r.customerScore ?? r.peopleScore, NaN);
      if (!Number.isFinite(score)) return undefined;
      const customerScore = clamp(score);
      return {
        id: planned.id,
        short: planned.short,
        said: planned.said,
        strength: planned.strength,
        customerScore,
        supportAt: planned.test.supportAt,
        verdict: decideVerdict(customerScore, planned.test.supportAt),
        stat: String(r.stat ?? ""),
        quote: r.quote ? String(r.quote) : undefined,
        segmentNote: r.segmentNote ? String(r.segmentNote) : undefined,
      };
    })
    .filter((c): c is ClaimResult => !!c);
  if (!claims.length) return undefined;
  return {
    survey_id: ctx.surveyId,
    updated_at: new Date().toISOString(),
    ticker: ctx.ticker,
    audience: ctx.audience,
    source: j.source === "real" ? "real" : "synthetic",
    n: num(j.n),
    claims,
    surprises: strs(j.surprises),
    watch: strs(j.watch ?? j.nextMoves),
    caveats: strs(j.caveats),
  };
}
