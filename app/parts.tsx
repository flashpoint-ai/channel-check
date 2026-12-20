"use client";

import { useEffect, useState } from "react";
import type { ClaimsBrief, Claim, DataPack, Topic } from "@/lib/types";
import type { ChannelVerdict, ClaimResult, VerdictLabel } from "@/lib/verdict";

export type Guess = "agree" | "disagree";

const TOPIC: Record<Topic, string> = {
  demand: "Demand",
  pricing: "Pricing",
  retention: "Retention",
  engagement: "Engagement",
  competition: "Competition",
  satisfaction: "Satisfaction",
  other: "Other",
};
export const VERDICT: Record<VerdictLabel, { word: string; mark: string }> = {
  backed: { word: "Customers back it", mark: "✓" },
  mixed: { word: "Too close to call", mark: "~" },
  not_backed: { word: "Customers don't back it", mark: "✕" },
};

/** Whether a guess matched the verdict. Too-close-to-call results don't count either way. */
export function called(predicted: Guess | undefined, v: VerdictLabel): boolean | null {
  if (!predicted || v === "mixed") return null;
  return predicted === "agree" ? v === "backed" : v === "not_backed";
}

const money = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${Math.round(v / 1e6)}M`);
const kwords = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
const qLabel = (end: string) => {
  const d = new Date(`${end}T12:00:00Z`);
  return `${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} '${String(d.getUTCFullYear()).slice(2)}`;
};

/** Counts up from 0, for the big numbers. */
function useCount(target: number, ms = 700) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(target);
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return n;
}

function Big({ value, label, format = (n: number) => String(n) }: { value: number; label: string; format?: (n: number) => string }) {
  const n = useCount(value);
  return (
    <div className="big-num">
      <b>{format(n)}</b>
      <span>{label}</span>
    </div>
  );
}

function RevenueBars({ p }: { p: DataPack }) {
  const q = p.revenue?.quarters ?? [];
  if (q.length < 2) return null;
  const max = Math.max(...q.map((x) => x.val));
  const last = q.at(-1)!;
  return (
    <figure className="rev">
      <figcaption>
        <b>{money(last.val)}</b>
        <span>
          revenue last quarter
          {p.revenue?.yoyPct !== undefined && (
            <em className={p.revenue.yoyPct >= 0 ? "up" : "down"}>
              {" "}
              {p.revenue.yoyPct >= 0 ? "+" : ""}
              {p.revenue.yoyPct}% vs a year ago
            </em>
          )}
        </span>
      </figcaption>
      <ol aria-label="Quarterly revenue">
        {q.map((x) => (
          <li key={x.end} title={`${x.end}: ${money(x.val)}`}>
            <i style={{ height: `${Math.max(8, (x.val / max) * 100)}%` }} />
            <span>{qLabel(x.end)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** The free data pack: what was read, how much was kept, and the filings themselves. */
export function PackBoard({ p, onDownload }: { p: DataPack; onDownload: () => void }) {
  const orig = p.docs.reduce((s, d) => s + d.wordsOriginal, 0);
  const kept = p.docs.reduce((s, d) => s + d.words, 0);
  return (
    <div className="pack">
      <div className="pack-top">
        <div className="nums">
          <Big value={p.docs.length} label="filings read" />
          <Big value={orig} label="words in them" format={kwords} />
          <Big value={kept} label="words kept" format={kwords} />
        </div>
        <RevenueBars p={p} />
      </div>
      <ul className="docs">
        {p.docs.map((d) => (
          <li key={d.id}>
            <b className="form">{d.form}</b>
            <div>
              <strong>{d.label}</strong>
              <span>
                {d.sections.join(" and ")}, {d.words.toLocaleString()} words
              </span>
            </div>
            <a href={d.url} target="_blank" rel="noreferrer">
              {p.source === "demo" ? "EDGAR search" : "Open on SEC.gov"}
            </a>
          </li>
        ))}
      </ul>
      <div className="pack-foot">
        <p>The whole pack is one Markdown file you can hand to any model or keep in your notes.</p>
        <button className="ghost" onClick={onDownload}>
          Download data pack
        </button>
      </div>
    </div>
  );
}

export function Quarter({ b, p }: { b: ClaimsBrief; p: DataPack }) {
  return (
    <div className="quarter">
      {b.headline && <p className="q-headline">{b.headline}</p>}
      <ul className="happened">
        {b.whatHappened.slice(0, 4).map((w, i) => (
          <li key={i}>
            {w.point}
            <span className="src">{p.docs.find((d) => d.id === w.docId)?.form}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ClaimCard({
  c,
  p,
  guess,
  onGuess,
  result,
}: {
  c: Claim;
  p: DataPack;
  guess?: Guess;
  onGuess: (g: Guess) => void;
  result?: ClaimResult;
}) {
  const [open, setOpen] = useState(false);
  const doc = p.docs.find((d) => d.id === c.docId);
  const mine = result ? called(guess, result.verdict) : null;
  const v = result ? VERDICT[result.verdict] : null;
  return (
    <article className={`hyp${result ? ` revealed v-${result.verdict}` : ""}`}>
      {v && (
        <div className="verdict-band">
          <span aria-hidden>{v.mark}</span> {v.word}
        </div>
      )}
      <div className="hyp-body">
        <span className="topic">{TOPIC[c.topic]}</span>
        <h4 title={c.said}>{c.short}</h4>
        <blockquote className="mgmt">{c.quote}</blockquote>
        <p className="source">
          {doc?.form}, {c.section}{" "}
          <span className={c.verified ? "ok" : "warn"} title={c.verified ? "Found word for word in the filing" : "Not found word for word. Check the filing."}>
            {c.verified ? "✓ in the filing" : "check wording"}
          </span>
        </p>

        {!result ? (
          <>
            <p className="ask">Will customers back it?</p>
            <div className="guess" role="group" aria-label="Your call">
              <button className={guess === "agree" ? "on agree" : ""} aria-pressed={guess === "agree"} onClick={() => onGuess("agree")}>
                Yes
              </button>
              <button className={guess === "disagree" ? "on disagree" : ""} aria-pressed={guess === "disagree"} onClick={() => onGuess("disagree")}>
                No
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="compare" style={{ ["--pass" as string]: `${c.test.supportAt}%` }}>
              <div className="meter-row desk">
                <div className="meter-head">
                  <span>How firmly management said it</span>
                  <b>{c.strength}%</b>
                </div>
                <div className="meter" aria-hidden>
                  <i style={{ width: `${c.strength}%` }} />
                </div>
              </div>
              <div className="meter-row people">
                <div className="meter-head">
                  <span>Customers who back it</span>
                  <b>{result.customerScore}%</b>
                </div>
                <div className="meter" aria-hidden>
                  <i style={{ width: `${result.customerScore}%` }} />
                </div>
              </div>
              <p className="pass-note">
                <span className="pass-key" aria-hidden /> Bar: {c.test.supportAt}% of customers
              </p>
            </div>
            {result.quote && <blockquote className="voice">{result.quote}</blockquote>}
            {guess && mine !== null && <p className={`mine ${mine ? "right" : "wrong"}`}>{mine ? "✓ You called it" : "✕ You called it wrong"}</p>}
          </>
        )}

        <button className="more" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Less" : "Why it matters"}
        </button>
        {open && (
          <dl className="why">
            <dt>The claim, plainly</dt>
            <dd>{c.said}</dd>
            {result && (
              <>
                <dt>What customers said</dt>
                <dd>
                  {result.stat} {result.segmentNote}
                </dd>
              </>
            )}
            <dt>If customers disagree</dt>
            <dd>{c.whyItMatters}</dd>
            <dt>We ask</dt>
            <dd>
              {c.test.question} ({c.customers})
            </dd>
          </dl>
        )}
      </div>
    </article>
  );
}

export function Scoreboard({ v, plan, guesses }: { v: ChannelVerdict; plan: Claim[]; guesses: Record<string, Guess> }) {
  const held = v.claims.filter((c) => c.verdict === "backed").length;
  const scored = v.claims.filter((c) => c.verdict !== "mixed");
  const you = scored.filter((c) => called(guesses[c.id], c.verdict)).length;
  const youTried = scored.filter((c) => guesses[c.id]).length;
  const firm = scored.filter((c) => (plan.find((p) => p.id === c.id)?.strength ?? 0) >= 75);
  const firmWrong = firm.filter((c) => c.verdict === "not_backed").length;
  return (
    <div className="score">
      <div className="score-main">
        <p className="score-line">
          <b>{held}</b> of {v.claims.length} claims hold up
        </p>
        <p className="score-sub">
          {v.n} {v.source} customers answered
        </p>
      </div>
      <div className="versus">
        <div>
          <b>{firmWrong}</b>
          <span>firm claims customers didn&apos;t back</span>
        </div>
        <div>
          <b>{youTried ? `${you}/${scored.length}` : "-"}</b>
          <span>{youTried ? "You called right" : "Make your calls to play"}</span>
        </div>
      </div>
    </div>
  );
}

/** The one-page quarterly update, on screen. The same content downloads as Markdown. */
export function UpdateSheet({ p, b, v }: { p: DataPack; b: ClaimsBrief; v?: ChannelVerdict }) {
  const gaps = v?.claims.filter((r) => r.verdict !== "backed") ?? [];
  return (
    <article className="sheet">
      <header>
        <h3>
          {p.ticker} {b.period}
        </h3>
        <p>{b.headline}</p>
      </header>
      <ul className="vs">
        {b.claims.map((c) => {
          const r = v?.claims.find((x) => x.id === c.id);
          return (
            <li key={c.id} className={r ? `v-${r.verdict}` : ""}>
              <div className="said">
                <span>Management said</span>
                <p>{c.said}</p>
              </div>
              <div className="say">
                <span>Customers say</span>
                {r ? (
                  <p>
                    <b>{r.customerScore}%</b> back it. {VERDICT[r.verdict].word}.
                  </p>
                ) : (
                  <p className="muted">Not checked yet</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {v ? (
        <div className="sheet-cols">
          <section>
            <h4>Where they differ</h4>
            {gaps.length ? (
              <ul>
                {gaps.map((r) => (
                  <li key={r.id}>
                    <strong>{r.short}.</strong> {r.stat}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Customers backed every claim tested.</p>
            )}
          </section>
          <section>
            <h4>Watch next quarter</h4>
            <ul>
              {v.watch.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <div className="sheet-cols">
          <section>
            <h4>What matters</h4>
            <ul>
              {b.whatMatters.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </section>
          <section>
            <h4>Customers can&apos;t check</h4>
            <ul>
              {b.notCheckable.map((n, i) => (
                <li key={i}>
                  {n.said} <span className="muted">{n.why}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <p className="fine-print">Not investment advice.{v?.source === "synthetic" ? " Synthetic customers are an early read; confirm with real ones before acting." : ""}</p>
    </article>
  );
}
