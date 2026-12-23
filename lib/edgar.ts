// The free half: build a compact data pack from SEC EDGAR. No API key and no cost.
//
// SEC asks every automated client to send a User-Agent with a name and contact
// email, and to stay under 10 requests a second. Set SEC_USER_AGENT.
// Docs: https://www.sec.gov/search-filings/edgar-application-programming-interfaces

import { htmlToMarkdown, cutSection, countWords, capWords, SECTIONS } from "./html-md";
import { mockPack } from "./mock-pack";
import type { DataPack, PackDoc, RevenuePoint } from "./types";

const env = (k: string, fallback = "") => process.env[k]?.trim() || fallback;

const hasContact = () => /\S+@\S+\.\S+/.test(env("SEC_USER_AGENT"));

/** FILINGS_MODE wins if you set it. If you don't, your SEC contact line turns real filings on. They're free. */
export function getFilingsMode(): "mock" | "live" {
  const mode = env("FILINGS_MODE");
  if (mode) return mode === "live" ? "live" : "mock";
  return hasContact() ? "live" : "mock";
}

type Recent = {
  accessionNumber: string[];
  filingDate: string[];
  reportDate: string[];
  form: string[];
  primaryDocument: string[];
  items?: string[];
};

let lastCall = 0;
async function sec(url: string): Promise<Response> {
  const ua = env("SEC_USER_AGENT");
  if (!hasContact()) {
    throw new Error('FILINGS_MODE=live needs SEC_USER_AGENT with a name and contact email, like "Jane Doe jane@example.com". SEC requires it.');
  }
  // Stay well under SEC's 10 requests a second.
  const wait = lastCall + 150 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const res = await fetch(url, { headers: { "User-Agent": ua, "Accept-Encoding": "gzip, deflate" } });
  if (!res.ok) throw new Error(`SEC returned HTTP ${res.status} for ${url}`);
  return res;
}

let tickerCache: Record<string, { cik: number; title: string }> | null = null;

export async function lookupTicker(ticker: string): Promise<{ cik: string; title: string }> {
  if (!tickerCache) {
    const rows = (await (await sec("https://www.sec.gov/files/company_tickers.json")).json()) as Record<string, { cik_str: number; ticker: string; title: string }>;
    tickerCache = {};
    for (const r of Object.values(rows)) tickerCache[r.ticker.toUpperCase()] = { cik: r.cik_str, title: r.title };
  }
  const hit = tickerCache[ticker.toUpperCase().replace(/\./g, "-")];
  if (!hit) throw new Error(`No SEC filer found for ticker "${ticker}". Only US-listed companies that file with the SEC are covered.`);
  return { cik: String(hit.cik).padStart(10, "0"), title: hit.title };
}

const docUrl = (cik: string, acc: string, file: string) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, "")}/${file}`;

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Pick the filings worth reading: the latest 10-K, a newer 10-Q, and the latest earnings release (8-K item 2.02). */
export function pickFilings(r: Recent): { i: number; kind: "10-K" | "10-Q" | "8-K" }[] {
  const idx = (pred: (i: number) => boolean) => r.form.findIndex((_, i) => pred(i));
  const k = idx((i) => r.form[i] === "10-K");
  const q = idx((i) => r.form[i] === "10-Q");
  const e = idx((i) => r.form[i] === "8-K" && /2\.02/.test(r.items?.[i] ?? ""));
  const out: { i: number; kind: "10-K" | "10-Q" | "8-K" }[] = [];
  if (e >= 0) out.push({ i: e, kind: "8-K" });
  // Filings are newest first, so a smaller index is newer.
  if (q >= 0 && (k < 0 || q < k)) out.push({ i: q, kind: "10-Q" });
  if (k >= 0) out.push({ i: k, kind: "10-K" });
  return out;
}

/** The earnings exhibits (EX-99.x: press release, shareholder letter) of an 8-K, read from the filing index. */
export function exhibitsFromIndex(html: string): string[] {
  const rows = [...html.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => r[0]);
  const out: string[] = [];
  for (const r of rows) {
    const href = r.match(/href="([^"]+\.html?)"/i)?.[1];
    if (href && /<td[^>]*>\s*EX-99[.\d]*\s*<\/td>/i.test(r) && !out.includes(href)) out.push(href.split("/").pop()!);
  }
  return out.slice(0, 3);
}

async function earningsExhibits(cik: string, acc: string): Promise<string[]> {
  const html = await (await sec(docUrl(cik, acc, `${acc}-index.html`))).text();
  return exhibitsFromIndex(html);
}

async function buildDoc(cik: string, r: Recent, pick: { i: number; kind: "10-K" | "10-Q" | "8-K" }, n: number): Promise<PackDoc | undefined> {
  const acc = r.accessionNumber[pick.i];
  const exhibits = pick.kind === "8-K" ? await earningsExhibits(cik, acc) : [];
  const files = exhibits.length ? exhibits : [r.primaryDocument[pick.i]];
  const url = docUrl(cik, acc, files[0]);
  const texts: string[] = [];
  for (const f of files) texts.push(htmlToMarkdown(await (await sec(docUrl(cik, acc, f))).text()));
  const full = texts.join("\n\n---\n\n");
  const maxWords = Number(env("MAX_WORDS_PER_DOC", "20000"));

  const parts: string[] = [];
  const sections: string[] = [];
  for (const s of SECTIONS[pick.kind] ?? []) {
    const cut = cutSection(full, s.start, s.end);
    if (cut) {
      parts.push(cut);
      sections.push(s.name);
    }
  }
  if (!parts.length) {
    parts.push(full);
    sections.push(pick.kind === "8-K" ? (files.length > 1 ? "Earnings release and letter" : "Earnings release") : "Full filing");
  }
  const markdown = capWords(parts.join("\n\n"), maxWords);
  const period = r.reportDate[pick.i] || undefined;
  const label =
    pick.kind === "10-K"
      ? `10-K, year ended ${period ? fmtDate(period) : "latest"}`
      : pick.kind === "10-Q"
        ? `10-Q, quarter ended ${period ? fmtDate(period) : "latest"}`
        : `8-K earnings release, filed ${fmtDate(r.filingDate[pick.i])}`;
  return {
    id: `d${n}`,
    form: pick.kind,
    label,
    filed: r.filingDate[pick.i],
    period,
    url,
    sections,
    wordsOriginal: countWords(full),
    words: countWords(markdown),
    markdown,
  };
}

const REVENUE_CONCEPTS = [
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "SalesRevenueNet",
];

type Fact = { start?: string; end: string; val: number; filed: string; form?: string };

/** Quarterly revenue from XBRL company facts: periods of about three months, newest filing wins. */
export function quarterlyRevenue(facts: Record<string, { units?: Record<string, Fact[]> }> | undefined): DataPack["revenue"] {
  if (!facts) return undefined;
  const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
  let best: RevenuePoint[] = [];
  for (const c of REVENUE_CONCEPTS) {
    const rows = facts[c]?.units?.USD ?? [];
    const byEnd = new Map<string, Fact>();
    for (const f of rows) {
      if (!f.start || days(f.start, f.end) < 80 || days(f.start, f.end) > 100) continue;
      const prev = byEnd.get(f.end);
      if (!prev || prev.filed < f.filed) byEnd.set(f.end, f);
    }
    const q = [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end)).map((f) => ({ end: f.end, val: f.val }));
    // Use the concept with the most recent quarter.
    if (q.length && (!best.length || q.at(-1)!.end > best.at(-1)!.end)) best = q;
  }
  if (!best.length) return undefined;
  const quarters = best.slice(-8);
  const last = quarters.at(-1)!;
  const yearAgo = best.find((p) => Math.abs(days(p.end, last.end) - 365) < 20);
  const yoyPct = yearAgo && yearAgo.val ? Math.round(((last.val - yearAgo.val) / yearAgo.val) * 1000) / 10 : undefined;
  return { quarters, yoyPct };
}

export async function buildPack(tickerIn: string): Promise<DataPack> {
  const ticker = tickerIn.trim().toUpperCase();
  if (!ticker) throw new Error("Enter a ticker first.");
  if (getFilingsMode() === "mock") {
    // A Claude key but no SEC contact: say what's missing instead of answering with the made-up company.
    if (ticker !== "DEMO" && !env("FILINGS_MODE") && env("ANTHROPIC_API_KEY") && !process.env.VERCEL) {
      throw new Error(`To read ${ticker}'s filings, add SEC_USER_AGENT="Your Name you@yourcompany.com" to .env.local and restart. It's free. The SEC asks for a name and email on every request.`);
    }
    await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY_MS ?? 900)));
    return mockPack();
  }

  const { cik, title } = await lookupTicker(ticker);
  const sub = (await (await sec(`https://data.sec.gov/submissions/CIK${cik}.json`)).json()) as {
    name?: string;
    sicDescription?: string;
    filings: { recent: Recent };
  };
  const picks = pickFilings(sub.filings.recent);
  if (!picks.length) throw new Error(`${ticker} has no recent 10-K, 10-Q or earnings 8-K on EDGAR.`);

  const docs: PackDoc[] = [];
  for (const [n, p] of picks.entries()) {
    try {
      const d = await buildDoc(cik, sub.filings.recent, p, n + 1);
      if (d && d.words > 50) docs.push(d);
    } catch (err) {
      // One unreadable filing shouldn't sink the pack.
      console.warn(`Skipped a ${p.kind}: ${err instanceof Error ? err.message : err}`);
    }
  }
  if (!docs.length) throw new Error(`Could not read any filings for ${ticker}.`);

  let revenue: DataPack["revenue"];
  try {
    const cf = (await (await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`)).json()) as { facts?: Record<string, Record<string, { units?: Record<string, Fact[]> }>> };
    revenue = quarterlyRevenue(cf.facts?.["us-gaap"]);
  } catch {
    revenue = undefined;
  }

  return {
    ticker,
    company: sub.name ?? title,
    cik,
    industry: sub.sicDescription,
    built_at: new Date().toISOString(),
    source: "sec-edgar",
    revenue,
    docs,
  };
}

/** The whole pack as one Markdown file, ready for any LLM or a notes app. */
export function packToMarkdown(p: DataPack): string {
  const head = [
    `# ${p.ticker} data pack: ${p.company}`,
    ``,
    `Built ${p.built_at.slice(0, 10)} from ${p.source === "demo" ? "made-up demo filings" : "SEC EDGAR"}.${p.industry ? ` Industry: ${p.industry}.` : ""}`,
  ];
  if (p.revenue?.quarters.length) {
    head.push(``, `## Quarterly revenue (XBRL)`, ``, `| Quarter ended | Revenue (USD) |`, `| --- | --- |`);
    for (const q of p.revenue.quarters) head.push(`| ${q.end} | ${q.val.toLocaleString("en-US")} |`);
    if (p.revenue.yoyPct !== undefined) head.push(``, `Latest quarter vs a year earlier: ${p.revenue.yoyPct > 0 ? "+" : ""}${p.revenue.yoyPct}%`);
  }
  const docs = p.docs.map((d) => [`---`, ``, `# [${d.id}] ${d.label}`, ``, `Source: ${d.url}`, `Sections kept: ${d.sections.join(", ")} (${d.words.toLocaleString()} of ${d.wordsOriginal.toLocaleString()} words)`, ``, d.markdown].join("\n"));
  return [...head, ``, ...docs].join("\n");
}
