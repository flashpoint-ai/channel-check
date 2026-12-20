# Channel Check

**Live demo:** [channel-check-peach.vercel.app](https://channel-check-peach.vercel.app) (demo mode, made-up data, no spend)

<!-- tagline:start (edit docs/tagline.md in flashpoint-ai/mcp-examples) -->
**[Flashpoint MCP](https://docs.flashpoint.ai):** Run surveys and real or synthetic respondent panels from any AI agent, with pay-per-call USDC.

```bash
claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp
```
<!-- tagline:end -->

**Management tells investors what customers think. Customers can tell you themselves.** Enter a ticker. Channel Check reads the company's latest SEC filings, lists every claim management makes about customers (demand is strong, the price increase stuck, churn is improving), and checks each claim with the company's customers through the [Flashpoint MCP](https://docs.flashpoint.ai). You get a one-page quarterly update: what management said, what customers say, where they differ.

**Useful on its own, for free:**

- **The data pack** needs no key at all. It pulls the latest 10-K, 10-Q and earnings release from SEC EDGAR, cuts them to the parts that matter, adds quarterly revenue, and hands you one compact Markdown file for any model or notes app.
- **The claims list** needs only a Claude API key. One reader per filing runs in parallel, and every quote is checked word for word against the filing.
- **The customer check** is the optional paid step, on Flashpoint.

It opens in **demo mode**: a made-up company, no keys, no wallet, no network calls, no spend. Deploy it and click through the whole flow in about a minute.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflashpoint-ai%2Fchannel-check&project-name=channel-check&repository-name=channel-check)

> The demo company, Fernway Fitness (ticker shown as DEMO), does not exist. Every filing, quote and number in demo mode is made up. Not investment advice.

![Each claim: how firmly management said it vs how many customers back it](docs/screenshot-customers.png)

---

## What it does

**1. Data pack (SEC EDGAR, free).** For any company that files with the SEC:

- the latest **earnings release** (the 8-K exhibit filed with item 2.02)
- the latest **10-Q**, if it is newer than the 10-K, cut to MD&A
- the latest **10-K**, cut to Business and MD&A
- **quarterly revenue** for the last two years, from the company's XBRL facts

Filings become compact Markdown (tables kept as rows, page furniture dropped). A 10-K of 90,000 words usually becomes 10,000 to 20,000. **Download data pack** saves it as one file.

**2. Claims (Claude).** A reader per filing lists what management says about demand, pricing, retention, engagement, competition and satisfaction, with the exact quote and how firmly it was said. A lead pass merges them and picks the 3 to 5 claims customers can actually confirm or contradict, writes one neutral survey question per claim and sets the bar each one must clear. Guidance, margins and accounting go in a separate list of things customers can't check.

The app then looks for every quote in the filing itself and marks it **in the filing** or **check wording**, so a paraphrase can't pass as a quote.

![Management's claims, each with its source, ready for your call](docs/screenshot-claims.png)

**3. Make your call.** Before anyone answers, guess whether customers will back each claim.

**4. Ask the customers (Flashpoint).** Flashpoint drafts one survey of the company's customers that tests every claim without quoting management or naming the stock, runs it with synthetic customers for a fast early read, and scores each claim: **customers back it**, **too close to call** or **customers don't back it**. The app decides each label from the numbers and the bar set before the survey ran, so the agent can't round a weak result up. Then it quotes the cost of asking real customers.

**5. The quarterly update.** A one-page summary you can download or copy as Markdown: what happened, what matters, management said vs customers say, where they differ, what to watch next quarter.

## Deploy in one click

1. Click **Deploy with Vercel** above.
2. Pick a name and click **Deploy**. You don't need to set any variables.
3. Open your new URL and click **Check**.

## Run it on your computer

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and click **Check**.

Check the whole flow from the command line (demo mode, no spend):

```bash
npm test
```

Or run it as a tool your own agent can call. It prints JSON and saves the data pack and the one-page update as Markdown in `runs/`:

```bash
npm run check -- NFLX --pack-only     # free data pack only
npm run check -- NFLX                 # data pack + claims (Claude key)
npm run check -- NFLX --field --audience "US adults who pay for Netflix"   # + customer check (paid)
```

It never asks for a real-customer quote. `GET /api/pack?ticker=NFLX` (add `&format=md` for Markdown) returns the free data pack from a deployed app.

### Use it as a Claude skill

This repo ships a Claude Code skill at `skills/channel-check/SKILL.md`. Copy it into `.claude/skills/` (`mkdir -p .claude/skills && cp -r skills/channel-check .claude/skills/`), open the repo in Claude Code and ask "run a channel check on CMG". Claude builds the pack, lists the claims, and asks before it spends anything on the customer check.

## How each step works

| Step | What happens | Runs on | Live cost |
| --- | --- | --- | --- |
| 1. Data pack | Latest 10-K, 10-Q and earnings release, cut to the key sections, plus XBRL revenue | SEC EDGAR | Free |
| 2. Claims | One reader per filing in parallel, then a lead pass that picks the claims and writes the quarter up | Claude API | Claude API usage |
| 3. Draft the survey | One neutral question per claim, randomized, plus an open question. Draft only. | Flashpoint `tool_survey` | 0.50 USDC |
| 4. Early read | AI personas matching the company's customers take the survey in minutes | Flashpoint `panel` | up to 0.60 USDC |
| 5. Scores | Customer score per claim, quotes, group differences, what to watch | Flashpoint `tool_survey` | 0.50 USDC |
| 6. Ask real customers | Quote to field the same survey with real customers. Quote only. | Flashpoint `tool_survey` | 0.50 USDC |

About **2.10 USDC** in Flashpoint calls for a full live run, before any real-panel spend. Prices are the public per-call prices for wallet agents in [llms.txt](https://flashpoint.ai/llms.txt). Claude usage is billed to your own Claude account; see [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing). `MAX_WORDS_PER_DOC` caps how much of each filing Claude reads.

Every prompt the app sends is shown under **For developers** at the bottom of the page, so you can copy them into your own agent.

## Environment variables

None are needed for demo mode. See `.env.example` for the full list. The three parts go live separately.

| Variable | What it does |
| --- | --- |
| `FILINGS_MODE` | `mock` (default) or `live` to read real SEC filings. Free. |
| `SEC_USER_AGENT` | Filings live mode only. Your name and contact email, like `Jane Doe jane@example.com`. [SEC requires it.](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) |
| `CLAUDE_MODE` | `mock` (default) or `live` to find claims in real filings |
| `ANTHROPIC_API_KEY` | Claude live mode only. Your Claude API key. |
| `CLAUDE_MODEL`, `CLAUDE_EFFORT` | Optional. The lead pass. Defaults `claude-opus-5-5`, `high`. |
| `CLAUDE_SUBAGENT_MODEL`, `CLAUDE_SUBAGENT_EFFORT` | Optional. The filing readers. Defaults to `CLAUDE_MODEL` at `medium`. |
| `FLASHPOINT_MODE` | `mock` (default) or `live` for real Flashpoint surveys |
| `WALLET_PRIVATE_KEY` | Flashpoint live mode only. A test wallet with a little USDC on Base. |
| `MAX_USDC_PER_CALL`, `MAX_USDC_PER_SESSION` | Spend caps for Flashpoint live mode. Defaults 1 and 5. |

## Go live safely

1. **Filings:** add `FILINGS_MODE` = `live` and `SEC_USER_AGENT` in Vercel under **Settings > Environment Variables**. Redeploy. Any ticker now builds a real data pack, for free.
2. **Claims:** add `CLAUDE_MODE` = `live` and `ANTHROPIC_API_KEY` (mark it sensitive). Redeploy.
3. **Customers:** create a fresh wallet just for this app with a small amount of USDC on Base. Add `FLASHPOINT_MODE` = `live`, `WALLET_PRIVATE_KEY` (sensitive) and the two spend caps. Redeploy.

The app signs in to Flashpoint with the wallet and pays per call with [x402](https://docs.flashpoint.ai/authentication). It stops when a cap is reached. It never confirms a quote or recruits real people for you: that needs your go-ahead inside Flashpoint.

**Protect a live deployment.** Anyone who can open the URL can spend from your wallet and your Claude account up to your caps. Turn on Vercel's Deployment Protection, or keep live mode on your own computer.

## Make it yours

- **Which filings:** change `pickFilings` in `lib/edgar.ts`, for example to add the prior quarter's 10-Q for a quarter-over-quarter view.
- **Which sections:** add patterns to `SECTIONS` in `lib/html-md.ts`, for example Item 1A risk factors.
- **What counts as a claim:** edit `READER_SYSTEM` and `readerPrompt` in `lib/claims.ts`.
- **Stricter verdicts:** change the thresholds in `decideVerdict` in `lib/verdict.ts`.
- **Your look:** CSS variables are at the top of `app/globals.css`.

## Project layout

```
app/
  page.tsx               ticker, filings, claims, customers, quarterly update
  parts.tsx              data pack board, claim cards, scoreboard, update sheet
  api/check/[step]/      runs one step (pack, claims, design, synthetic, results, real)
  api/pack/              the free data pack as JSON or Markdown
lib/
  edgar.ts               SEC EDGAR client, filing picker, XBRL revenue, pack to Markdown
  html-md.ts             filing HTML to compact Markdown, section cutter
  claims.ts              reader and lead prompts, parsers, quote check
  claude.ts              Claude API calls (or demo answers)
  flashpoint.ts          MCP client: mock mode, or live with wallet sign-in + x402 and spend caps
  check.ts               the flow and the Flashpoint prompts
  verdict.ts             score shapes and the backed / mixed / not backed rule
  note.ts                the one-page quarterly update
  mock*.ts               demo filings, claims and survey answers (made-up company)
scripts/
  self-test.ts           runs the full flow in demo mode (npm test)
  check.ts               the flow as a JSON command (npm run check)
skills/channel-check/SKILL.md          the Claude Code skill (copy into .claude/skills/)
```

## Known gaps

- Only companies that file with the SEC (US-listed, including most ADRs that file 10-Ks). Foreign filers on 20-F and 6-K aren't read yet.
- Earnings call transcripts aren't on EDGAR for most companies, so the pack uses the earnings release. If you have transcripts, add them as another pack document.
- Business-to-business companies: Claude names the job titles to ask, but B2B panels are smaller and cost more. Check the real-customer quote before you rely on one.
- Synthetic customers are an early read, not proof. Confirm what matters with real customers (step 6).
- Not investment advice. A survey of customers is one input, not a trading signal.

Issues and pull requests are welcome.

## License

[MIT](LICENSE)
