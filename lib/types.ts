// The shapes that move through Channel Check. Every step returns JSON, so the
// UI, the CLI, the feed and your own agent can use the result without parsing prose.

export type PackDoc = {
  /** d1, d2 ... Claims cite these. */
  id: string;
  form: "10-K" | "10-Q" | "8-K" | string;
  /** For example "10-Q, quarter ended Sep 30, 2026". */
  label: string;
  filed: string;
  period?: string;
  url: string;
  /** Which parts of the filing were kept, for example ["MD&A"]. */
  sections: string[];
  /** Words in the original document, and in the compact Markdown we kept. */
  wordsOriginal: number;
  words: number;
  markdown: string;
};

export type RevenuePoint = { end: string; val: number };

export type DataPack = {
  ticker: string;
  company: string;
  cik: string;
  industry?: string;
  built_at: string;
  source: "sec-edgar" | "demo";
  /** Quarterly revenue from the company's XBRL facts, oldest first. */
  revenue?: { quarters: RevenuePoint[]; yoyPct?: number };
  docs: PackDoc[];
};

export type Topic = "demand" | "pricing" | "retention" | "engagement" | "competition" | "satisfaction" | "other";

export type Claim = {
  id: string;
  /** Six words or fewer, for the card. */
  short: string;
  /** Management's exact words, copied from the filing. */
  quote: string;
  /** The claim in one plain sentence a customer could agree or disagree with. */
  said: string;
  topic: Topic;
  /** Which pack document and section it came from. */
  docId: string;
  section: string;
  /** How firmly management said it, 0 to 100. */
  strength: number;
  /** Who to ask. */
  customers: string;
  /** Why an investor should care if customers disagree. */
  whyItMatters: string;
  test: {
    /** One neutral question for customers. It never quotes management. */
    question: string;
    /** % of customers whose answers must back the claim for it to count as backed. */
    supportAt: number;
  };
  /** Set by the app: the quote was found word for word in the filing. */
  verified?: boolean;
};

export type ClaimsBrief = {
  /** For example "Q3 2026". */
  period: string;
  /** One line: the quarter in a sentence. */
  headline: string;
  /** What happened, with numbers, from the filings. */
  whatHappened: { point: string; docId: string }[];
  /** What matters for the investment case. */
  whatMatters: string[];
  /** The 3 to 5 claims most worth checking with customers. */
  claims: Claim[];
  /** Claims customers can't speak to (guidance, margins, accounting). */
  notCheckable: { said: string; why: string }[];
  /** The default customer audience for the survey. */
  audience: string;
};
