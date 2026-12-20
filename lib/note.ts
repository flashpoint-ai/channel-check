// The one-page quarterly update: what management said, what customers say,
// where they differ. Built from the JSON in code, so it costs nothing extra.

import type { ClaimsBrief, DataPack } from "./types";
import type { ChannelVerdict, VerdictLabel } from "./verdict";

export const VERDICT_WORD: Record<VerdictLabel, string> = {
  backed: "Customers back it",
  mixed: "Too close to call",
  not_backed: "Customers don't back it",
};

const money = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${(v / 1e6).toFixed(1)}M`);

export function buildNote(p: DataPack, b: ClaimsBrief, v?: ChannelVerdict): string {
  const doc = (id: string) => p.docs.find((d) => d.id === id);
  const cite = (id: string) => {
    const d = doc(id);
    return d ? ` ([${d.form}, filed ${d.filed}](${d.url}))` : "";
  };
  const rev = p.revenue?.quarters.at(-1);
  const lines: string[] = [
    `# ${p.ticker} channel check${b.period ? `: ${b.period}` : ""}`,
    ``,
    `${p.company}. Built ${new Date().toISOString().slice(0, 10)} from ${p.source === "demo" ? "made-up demo filings" : "SEC EDGAR filings"}${v ? ` and a survey of ${v.n} ${v.source} customers` : ""}.`,
    ``,
    b.headline ? `**${b.headline}**` : "",
    rev ? `\nLatest quarterly revenue: ${money(rev.val)} (quarter ended ${rev.end})${p.revenue?.yoyPct !== undefined ? `, ${p.revenue.yoyPct > 0 ? "+" : ""}${p.revenue.yoyPct}% vs a year earlier` : ""}.` : "",
    ``,
    `## What happened`,
    ...b.whatHappened.map((w) => `- ${w.point}${cite(w.docId)}`),
    ``,
    `## What matters`,
    ...b.whatMatters.map((m) => `- ${m}`),
    ``,
    `## Management said vs customers say`,
    ``,
    `| | Management said | Customers say | Verdict |`,
    `| --- | --- | --- | --- |`,
    ...b.claims.map((c, i) => {
      const r = v?.claims.find((x) => x.id === c.id);
      return `| ${i + 1} | "${c.quote}" (${doc(c.docId)?.form ?? c.docId}, ${c.section}) | ${r ? `${r.customerScore}% back it (bar ${c.test.supportAt}%). ${r.stat}` : "Not checked yet"} | ${r ? VERDICT_WORD[r.verdict] : "-"} |`;
    }),
  ];

  if (v) {
    const gaps = v.claims.filter((r) => r.verdict !== "backed");
    lines.push(``, `## Where they differ`);
    if (!gaps.length) lines.push(`- Customers backed every claim we tested.`);
    for (const r of gaps) {
      const c = b.claims.find((x) => x.id === r.id);
      lines.push(`- **${r.short}.** Management: ${c?.said ?? r.said} Customers: ${r.stat}${c?.whyItMatters ? ` Why it matters: ${c.whyItMatters}` : ""}`);
    }
    if (v.surprises.length) lines.push(``, `## What customers raised that management didn't`, ...v.surprises.map((s) => `- ${s}`));
    if (v.watch.length) lines.push(``, `## Watch next quarter`, ...v.watch.map((s) => `- ${s}`));
    if (v.caveats.length) lines.push(``, `## Caveats`, ...v.caveats.map((s) => `- ${s}`));
  } else {
    lines.push(``, `## What to ask customers`, ...b.claims.map((c) => `- ${c.test.question} (backed if ${c.test.supportAt}%+ agree)`));
  }
  if (b.notCheckable.length) lines.push(``, `## Claims customers can't check`, ...b.notCheckable.map((n) => `- ${n.said} ${n.why}`));
  lines.push(``, `---`, `Made with Channel Check (SEC EDGAR + Claude + the Flashpoint MCP). Not investment advice.`);
  return lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
}
