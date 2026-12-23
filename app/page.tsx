"use client";

import { useEffect, useRef, useState } from "react";
import { SAMPLE, EXAMPLES } from "@/data/sample";
import type { StepResult, Step } from "@/lib/check";
import type { ClaimsBrief, DataPack } from "@/lib/types";
import type { ChannelVerdict } from "@/lib/verdict";
import { packToMarkdown } from "@/lib/edgar";
import { buildNote } from "@/lib/note";
import { PackBoard, Quarter, ClaimCard, Scoreboard, UpdateSheet, type Guess } from "./parts";
import { Handoff } from "./handoff";
import { Credits, FlashpointMark, StarLink } from "./credits";

type RunState = { pack?: DataPack; brief?: ClaimsBrief; conversationId?: string; surveyId?: string };
type Config = { filingsMode: "mock" | "live"; claudeMode: "mock" | "live"; mode: "mock" | "live"; model: string; maxPerSession: number };

const PACK_STATUS = ["Looking up the company on EDGAR", "Finding the latest 10-K, 10-Q and earnings release", "Turning filings into compact Markdown", "Pulling quarterly revenue"];
const CLAIM_STATUS = ["Reading each filing in parallel", "Finding what management says about customers", "Checking every quote against the filing", "Picking the claims customers can check"];
const FIELD_STEPS: { id: Step; label: string }[] = [
  { id: "design", label: "Drafting one neutral customer survey" },
  { id: "synthetic", label: "Customers who match the audience answer" },
  { id: "results", label: "Scoring each claim" },
];

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [config, setConfig] = useState<Config | null>(null);
  const [ticker, setTicker] = useState(SAMPLE.ticker);
  const [audience, setAudience] = useState(SAMPLE.audience);
  const [syntheticSize, setSyntheticSize] = useState(150);
  const [showSettings, setShowSettings] = useState(false);

  const [state, setState] = useState<RunState>({});
  const [results, setResults] = useState<Partial<Record<Step, StepResult>>>({});
  const [verdict, setVerdict] = useState<ChannelVerdict>();
  const [guesses, setGuesses] = useState<Record<string, Guess>>({});
  const [busy, setBusy] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  const heroRef = useRef<HTMLElement>(null);
  const packRef = useRef<HTMLElement>(null);
  const claimsRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (busy !== "pack" && busy !== "claims") return;
    const t = setInterval(() => setTick((n) => n + 1), 900);
    return () => clearInterval(t);
  }, [busy]);

  const reset = () => {
    setResults({});
    setState({});
    setVerdict(undefined);
    setGuesses({});
    setError(null);
    setNotice(null);
  };

  async function run(step: Step, current: RunState): Promise<RunState | null> {
    setBusy(step);
    setError(null);
    try {
      const res = await fetch(`/api/check/${step}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker, audience, syntheticSize, ...current }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      const r = body as StepResult;
      setResults((prev) => ({ ...prev, [step]: r }));
      if (r.verdict) setVerdict(r.verdict);
      const next: RunState = {
        pack: r.pack ?? current.pack,
        brief: r.claims ?? current.brief,
        conversationId: r.conversationId ?? current.conversationId,
        surveyId: r.surveyId ?? current.surveyId,
      };
      setState(next);
      return next;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // A missing Claude key after a live pack is a stopping point, not a failure.
      if (step === "claims" && /ANTHROPIC_API_KEY/.test(msg)) setNotice(msg);
      else setError(msg);
      return null;
    } finally {
      setBusy(null);
    }
  }

  const jump = (ref: React.RefObject<HTMLElement | null>) => {
    const el = ref.current;
    if (!el) return;
    const offset = (barRef.current?.offsetHeight ?? 0) + 16;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: "auto" });
  };
  const scrollTo = (ref: React.RefObject<HTMLElement | null>) => setTimeout(() => jump(ref), 80);

  async function check() {
    reset();
    scrollTo(packRef);
    const a = await run("pack", {});
    if (!a) return;
    const b = await run("claims", a);
    if (b) scrollTo(claimsRef);
  }

  async function askCustomers() {
    let cur: RunState = state;
    setVerdict(undefined);
    scrollTo(fieldRef);
    for (const s of FIELD_STEPS) {
      const next = await run(s.id, cur);
      // No conversation means the app handed over the survey prompt instead of running it.
      if (!next?.conversationId) return;
      cur = next;
    }
    scrollTo(fieldRef);
  }

  const live = config && (config.filingsMode === "live" || config.claudeMode === "live" || config.mode === "live");
  const working = !!busy;
  const { pack, brief } = state;
  const guessed = brief ? brief.claims.filter((c) => guesses[c.id]).length : 0;
  const fieldIdx = FIELD_STEPS.findIndex((s) => s.id === busy);
  const note = pack && brief ? buildNote(pack, brief, verdict) : "";

  return (
    <main className="board">
      <nav className="topbar" ref={barRef}>
        <div className="brand">
          <FlashpointMark />
          Channel Check
        </div>
        <ol className="progress-nav" aria-label="Jump to a section">
          <li>
            <button onClick={() => jump(heroRef)}>Ticker</button>
          </li>
          <li className={pack ? "done" : busy === "pack" ? "now" : ""}>
            <button onClick={() => jump(packRef)} disabled={!pack && busy !== "pack"}>Filings</button>
          </li>
          <li className={brief ? "done" : busy === "claims" ? "now" : ""}>
            <button onClick={() => jump(claimsRef)} disabled={!brief && busy !== "claims"}>Claims</button>
          </li>
          <li className={verdict ? "done" : fieldIdx >= 0 ? "now" : ""}>
            <button onClick={() => jump(fieldRef)} disabled={!brief}>Customers</button>
          </li>
          <li className={brief ? "done" : ""}>
            <button onClick={() => jump(sheetRef)} disabled={!brief}>Update</button>
          </li>
        </ol>
        <span className={`mode${live ? " live" : ""}`}>
          {live ? (
            `Live${config?.claudeMode === "live" ? `: ${config.model}` : ""}`
          ) : (
            <>
              Demo<span className="mode-long">: made-up company</span>, no spend
            </>
          )}
        </span>
      </nav>

      <section className="hero panel" ref={heroRef}>
        <h1>Did customers hear what management said?</h1>
        <p className="lede">
          Enter a ticker. Channel Check reads the latest SEC filings, pulls out every claim management makes about customers, and checks each one with the customers themselves.
        </p>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (!working) check();
          }}
        >
          <input
            aria-label="Ticker"
            value={ticker}
            placeholder="Ticker, like NFLX"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(e) => (setTicker(e.target.value.toUpperCase().slice(0, 8)), reset())}
          />
          <button type="submit" className="go" disabled={working || !ticker.trim()}>
            {busy === "pack" ? "Reading filings..." : busy === "claims" ? "Finding claims..." : pack ? "Check again" : "Check"}
          </button>
        </form>
        <div className="hero-row">
          <div className="examples">
            {config?.filingsMode === "live" &&
              EXAMPLES.map((ex) => (
                <button key={ex} type="button" className={ticker === ex ? "on" : ""} onClick={() => (setTicker(ex), reset())}>
                  {ex}
                </button>
              ))}
          </div>
          <button type="button" className="link" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings}>
            {showSettings ? "Hide" : "Who to survey"}
          </button>
        </div>
        {showSettings && (
          <div className="settings">
            <label className="wide">
              Customers to survey (leave empty to use the audience Claude suggests)
              <input value={audience} placeholder="For example: US adults who pay for Netflix" onChange={(e) => setAudience(e.target.value)} />
            </label>
            <label>
              Synthetic customers
              <input type="number" min={20} max={200} value={syntheticSize} onChange={(e) => setSyntheticSize(Math.max(20, Math.min(200, Number(e.target.value) || 150)))} />
            </label>
          </div>
        )}
        {config?.filingsMode !== "live" && ticker.trim() && ticker !== "DEMO" && (
          <p className="note">Demo mode always shows Fernway Fitness, a made-up company. To read {ticker}&apos;s real filings, add <code>SEC_USER_AGENT</code> (your name and email) to <code>.env.local</code>. It&apos;s free.</p>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      {!pack && busy !== "pack" && (
        <section className="how" aria-label="How it works">
          <div>
            <strong>Free: the data pack</strong>
            <p>The latest 10-K, 10-Q and earnings release from SEC EDGAR, cut to the parts that matter, plus quarterly revenue. No key needed.</p>
          </div>
          <div>
            <strong>Claude key: the claims</strong>
            <p>One reader per filing finds what management says about demand, pricing, churn and engagement. Every quote is checked against the filing.</p>
          </div>
          <div>
            <strong>Flashpoint: the customers</strong>
            <p>Make your call on each claim, then one neutral survey asks customers. You get a one-page update: management said, customers say.</p>
          </div>
        </section>
      )}

      {(pack || busy === "pack") && (
        <section className="phase panel" ref={packRef}>
          <h2>{pack ? pack.company : "Reading the filings"}</h2>
          {!pack ? (
            <div className="working">
              <span className="spinner" aria-hidden />
              {PACK_STATUS[tick % PACK_STATUS.length]}
            </div>
          ) : (
            <PackBoard p={pack} onDownload={() => download(`${pack.ticker}-data-pack.md`, packToMarkdown(pack))} />
          )}
        </section>
      )}

      {pack && (brief || busy === "claims" || notice) && (
        <section className="phase panel" ref={claimsRef}>
          <div className="call-head">
            <h2>What management told investors</h2>
            {brief && (
              <p>
                {guessed} of {brief.claims.length} called
              </p>
            )}
          </div>
          {notice && <p className="notice">{notice}</p>}
          {busy === "claims" && (
            <div className="working">
              <span className="spinner" aria-hidden />
              {CLAIM_STATUS[tick % CLAIM_STATUS.length]}
            </div>
          )}
          {brief && (
            <>
              <Quarter b={brief} p={pack} />
              <p className="ask-line">Will customers back each claim? Make your call, then ask them.</p>
              <div className="hyp-cards">
                {brief.claims.map((c) => (
                  <ClaimCard key={c.id} c={c} p={pack} guess={guesses[c.id]} onGuess={(g) => setGuesses((prev) => ({ ...prev, [c.id]: g }))} />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {pack && brief && (
        <section className="phase panel field-people" ref={fieldRef}>
          <div className="call-head">
            <h2>{verdict ? "What customers say" : "Ask the customers"}</h2>
          </div>
          {verdict && <Scoreboard v={verdict} plan={brief.claims} guesses={guesses} />}
          {verdict && (
            <div className="hyp-cards wide">
              {brief.claims.map((c) => (
                <ClaimCard key={c.id} c={c} p={pack} guess={guesses[c.id]} onGuess={() => {}} result={verdict.claims.find((r) => r.id === c.id)} />
              ))}
            </div>
          )}
          {!verdict ? (
            fieldIdx >= 0 ? (
              <ol className="field-steps">
                {FIELD_STEPS.map((s, i) => (
                  <li key={s.id} className={results[s.id] ? "done" : i === fieldIdx ? "now" : ""}>
                    <span className="dot" aria-hidden>
                      {results[s.id] ? "✓" : ""}
                    </span>
                    {s.label}
                  </li>
                ))}
              </ol>
            ) : results.design?.handoff ? (
              <Handoff prompt={results.design.handoff} />
            ) : (
              <div className="cta-band">
                <p>
                  One survey of <b>{audience.trim() || brief.audience || "the company's customers"}</b> checks all {brief.claims.length} claims
                  {config?.mode === "live" ? ", about 1.60 USDC on Flashpoint" : ". No spend"}.
                </p>
                <button className="go people" onClick={askCustomers} disabled={working}>
                  Ask customers
                </button>
              </div>
            )
          ) : (
            <div className="cta-band">
              {results.real ? (
                <pre>{results.real.text}</pre>
              ) : (
                <>
                  <p>Those were synthetic customers. Get a quote to ask real ones. In live mode, the quote costs 0.50 USDC. Recruiting costs extra, and you approve it first.</p>
                  <button className="go people" disabled={working} onClick={() => run("real", state)}>
                    {busy === "real" ? "Getting quote..." : "Get a quote"}
                  </button>
                </>
              )}
            </div>
          )}
          {verdict && <StarLink repo="channel-check" />}
        </section>
      )}

      {pack && brief && (
        <section className="phase panel" ref={sheetRef}>
          <div className="call-head">
            <h2>The quarterly update</h2>
            <div className="sheet-actions">
              <button className="ghost" onClick={() => download(`${pack.ticker}-channel-check.md`, note)}>
                Download
              </button>
              <button
                className="ghost"
                onClick={() => navigator.clipboard?.writeText(note).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}
              >
                {copied ? "Copied" : "Copy Markdown"}
              </button>
            </div>
          </div>
          <UpdateSheet p={pack} b={brief} v={verdict} />
        </section>
      )}

      <section className="panel closing">
        {Object.keys(results).length > 0 && (
          <details className="dev">
            <summary>For developers: every prompt and raw reply</summary>
            {(Object.entries(results) as [Step, StepResult][]).map(([step, r]) => (
              <details key={step}>
                <summary>
                  <code>{step}</code> {r.tool}
                  {r.mode === "live" && r.usage ? `, ${r.usage.calls} calls, ${(r.usage.inputTokens / 1000).toFixed(0)}K tokens in` : ""}
                  {r.mode === "live" && r.costUsdc ? `, ${r.costUsdc.toFixed(2)} USDC` : ""}
                </summary>
                <pre>{r.text}</pre>
                <pre className="brief">{r.brief}</pre>
              </details>
            ))}
          </details>
        )}
        <footer>
          Filings from <a href="https://www.sec.gov/search-filings/edgar-application-programming-interfaces">SEC EDGAR</a>, claims by{" "}
          <a href="https://platform.claude.com/docs">Claude</a>, customers on the <a href="https://docs.flashpoint.ai">Flashpoint MCP</a>. Not investment advice. Live mode never confirms a quote or recruits real people for you.
          <Credits repo="channel-check" />
        </footer>
      </section>
    </main>
  );
}
