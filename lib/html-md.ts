// Turns an SEC filing (HTML or inline XBRL) into compact Markdown, and cuts out
// the sections that matter. No dependencies, so it runs anywhere Node runs.

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  mdash: "-",
  ndash: "-",
  hellip: "...",
  bull: "*",
  middot: "*",
  reg: "(R)",
  trade: "(TM)",
  copy: "(C)",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/[\u00A0\u2007\u202F\u200B]/g, " ");
}

const cellText = (html: string) =>
  decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/** Tables become one line per row, cells joined with " | ". Empty and spacer cells are dropped. */
function tableToText(table: string): string {
  const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) =>
    [...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/gi)]
      .map((c) => cellText(c[0]))
      .filter((c) => c && c !== "$" && c !== "%" && c !== ")"),
  );
  return rows
    .filter((r) => r.length)
    .map((r) => r.join(" | "))
    .join("\n");
}

export function htmlToMarkdown(html: string): string {
  let h = html
    .replace(/<ix:header[\s\S]*?<\/ix:header>/gi, " ")
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<div[^>]*display:\s*none[^>]*>[\s\S]*?<\/div>/gi, " ");

  h = h.replace(/<table[\s\S]*?<\/table>/gi, (t) => `\n${tableToText(t)}\n`);
  h = h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|li|tr|h[1-6]|section|article|ul|ol)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  const lines = decodeEntities(h)
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter((l) => l && !/^\d{1,3}$/.test(l) && !/^table of contents$/i.test(l));

  const out: string[] = [];
  for (const l of lines) {
    if (/^(part\s+[ivx]+\b|item\s+\d+[a-z]?\.?)/i.test(l) && l.length < 160) out.push(`\n## ${l}`);
    else out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Cut a section out of a filing. The table of contents also mentions every
 * item, so take the longest stretch between a start match and the next end match.
 */
export function cutSection(text: string, start: RegExp, end: RegExp): string | undefined {
  const g = (re: RegExp) => new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let best = "";
  for (const m of text.matchAll(g(start))) {
    const from = m.index ?? 0;
    const rest = text.slice(from + m[0].length);
    const e = g(end).exec(rest);
    const seg = text.slice(from, from + m[0].length + (e ? e.index : rest.length));
    if (seg.length > best.length) best = seg;
  }
  return best.length > 400 ? best.trim() : undefined;
}

export const countWords = (s: string) => (s.match(/\S+/g) ?? []).length;

/** Keep the first n words, ending on a line break where possible. */
export function capWords(s: string, n: number): string {
  const words = s.split(/(\s+)/);
  if (words.filter((w) => /\S/.test(w)).length <= n) return s;
  let count = 0;
  let i = 0;
  for (; i < words.length && count < n; i++) if (/\S/.test(words[i])) count++;
  return words.slice(0, i).join("") + "\n\n[... cut to keep the pack compact ...]";
}

/** The sections worth reading in each kind of filing. */
export const SECTIONS: Record<string, { name: string; start: RegExp; end: RegExp }[]> = {
  "10-K": [
    { name: "Business", start: /item\s*1\.?\s*[-:]?\s*business\b/i, end: /item\s*1a\.?/i },
    { name: "MD&A", start: /item\s*7\.?\s*[-:]?\s*management'?s\s+discussion/i, end: /item\s*7a\.?|item\s*8\.?\s*[-:]?\s*financial\s+statements/i },
  ],
  "10-Q": [{ name: "MD&A", start: /item\s*2\.?\s*[-:]?\s*management'?s\s+discussion/i, end: /item\s*3\.?\s*[-:]?\s*quantitative|item\s*4\.?\s*[-:]?\s*controls/i }],
};
