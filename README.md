# Channel Check

**Check what management says about customers with the customers.**

**[Try the live demo](https://channel-check-peach.vercel.app)** (made-up company, no keys, no spend)

## The problem

Management tells investors what customers think: demand is strong, nobody minded the price increase, people love the new plan. It's spread over hundreds of pages of filings, written by people with a reason to sound upbeat. Checking it means reading all of it, then finding customers to ask.

## A better way

You type a ticker. You get what management claims about customers, each with its exact quote, and one neutral question that would check it. Before the next earnings report, you know which claims customers back up and which they don't.

## How Channel Check gets you there

1. **Pull the filings.** The latest earnings release, 10-Q and 10-K from the SEC, cut down to the parts that matter. Free, no key.
2. **List the claims.** Claude finds what management says about demand, pricing, retention and competition. The app looks up every quote in the filing and flags any it can't find.
3. **Ask customers.** The app writes one survey that never quotes management or names the stock. AI personas take it first, as a dry run. Then you get a quote to ask real customers. You approve it before anything is spent on them.

![Demo: enter a ticker, read the claims, make your call, see the scores](docs/demo.gif)

*Demo mode, with a made-up company and AI-generated answers.*

## Example output

**Real filings, from a real run.** On December 22, 2026, `npm run check -- NFLX --pack-only` cut three Netflix filings down to one Markdown file:

| Filing | Kept | Original words | Words kept |
| --- | --- | --- | --- |
| 8-K earnings release, filed Oct 20, 2026 | Earnings release | 5,415 | 5,415 |
| 10-Q, quarter ended Sep 30, 2026 | MD&A | 19,799 | 5,925 |
| 10-K, year ended Dec 31, 2025 | Business, MD&A | 42,716 | 7,223 |

Near the top of that earnings release is the kind of claim this app looks for:

> "Member response to our 2026 price changes is consistent with prior adjustments and our expectations"
>
> [Netflix earnings release, October 20, 2026](https://www.sec.gov/Archives/edgar/data/1065280/000106528026000290/ex991_q326.htm)

Would members say the same? A filing can't tell you that.

**The customer check, with made-up answers.** This is the demo. The company is fictional and no real customers were asked.

![Demo scores for each claim against its bar](docs/screenshot-customers.png)

## Next steps

### What works now, and what needs a key

| | What you get | What you need |
| --- | --- | --- |
| **Now** | A demo with a made-up company, and real SEC filings for any US ticker | Nothing for the demo. Your name and email for real filings, because the SEC asks for them |
| **Paste one key** | The claims management makes about customers, each quote checked against the filing, and a survey ready to run | A [Claude API key](https://platform.claude.com) |
| **Ask people** | What customers say about each claim | A [Flashpoint](https://docs.flashpoint.ai) wallet with a little USDC, and `FLASHPOINT_MODE=live`. About 2.10 USDC a run. Real customers cost extra, at a price you approve first |

A pasted key works on your own computer. On a public URL like Vercel you turn it on yourself, because anyone with the link could use it.

### Try it on a real company, free

You need Node.js 20 or newer. No API key.

```bash
git clone https://github.com/flashpoint-ai/channel-check
cd channel-check && npm install

SEC_USER_AGENT="Your Name you@example.com" \
  npm run check -- NFLX --pack-only
```

The SEC asks for [a name and contact email](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) on automated requests, so put yours in.

It saves one Markdown file in `runs/`, ready for Claude or any other model.

To get the claims too, copy `.env.example` to `.env.local`, fill in `SEC_USER_AGENT` and `ANTHROPIC_API_KEY`, and run `npm run check -- NFLX`. The app (`npm run dev`) reads the same file.

### Ask real people

The full check costs about 2.10 USDC in Flashpoint calls. Real customers cost extra, at a price you approve first. See [how the check works](#check-the-claims-with-real-people).

<!-- tagline:start (edit docs/tagline.md in flashpoint-ai/mcp-examples) -->
**[Flashpoint MCP](https://docs.flashpoint.ai):** Survey real people from any AI agent, and pay per call in USDC.

```bash
claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp
```
<!-- tagline:end -->

### Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflashpoint-ai%2Fchannel-check&project-name=channel-check&repository-name=channel-check)

It opens in demo mode with no settings. To go live, add these in Vercel under **Settings > Environment Variables** and redeploy. Each part turns on separately.

| Part | Variables |
| --- | --- |
| Data pack | `FILINGS_MODE=live`, `SEC_USER_AGENT` |
| Claims list | `CLAUDE_MODE=live`, `ANTHROPIC_API_KEY` |
| Customer check | `FLASHPOINT_MODE=live`, `WALLET_PRIVATE_KEY` (a new wallet with a little USDC on Base) |

**Protect a live app.** Anyone with the URL can use your Claude account and spend from your wallet. Flashpoint spending stops at `MAX_USDC_PER_CALL` (default 1) and `MAX_USDC_PER_SESSION` (default 5). Claude usage has no cap in this app. Turn on Vercel's Deployment Protection, or run live mode only on your computer.

<details>
<summary><strong>All commands</strong></summary>

```bash
npm run dev                           # the app at http://localhost:3000
npm test                              # the whole flow in demo mode, no spend
npm run check -- NFLX --pack-only     # data pack
npm run check -- NFLX                 # data pack and claims
npm run check -- NFLX --field --audience "US adults who pay for Netflix"
                                      # adds the survey and AI dry run (paid)
```

`npm run check` prints JSON, so your own agent can call it. The commands and the app both read `.env.local`.

A deployed app also returns the data pack at `/api/pack?ticker=NFLX`. Add `&format=md` for Markdown.

</details>

<details>
<summary><strong>Cost of each Flashpoint call</strong></summary>

| Call | Tool | USDC |
| --- | --- | --- |
| Draft the survey | `tool_survey` | 0.50 |
| AI dry run | `panel` | up to 0.60 |
| Score the claims | `tool_survey` | 0.50 |
| Get a price for real customers | `tool_survey` | 0.50 |

These are the public wallet prices in [llms.txt](https://flashpoint.ai/llms.txt). Claude usage is billed to your own account.

</details>

<details>
<summary><strong>Change how it works</strong></summary>

| To change | Edit |
| --- | --- |
| Which filings it reads | `pickFilings` in `lib/edgar.ts` |
| Which sections it keeps | `SECTIONS` in `lib/html-md.ts` |
| What counts as a claim | `READER_SYSTEM` and `readerPrompt` in `lib/claims.ts` |
| How strict the verdicts are | `decideVerdict` in `lib/verdict.ts` |
| Colors and type | the top of `app/globals.css` |
| Claude models and filing length | the variables in `.env.example` |

Every prompt is shown under **For developers** at the bottom of the app.

</details>

---

## What you get

| Part | What it does | What you need |
| --- | --- | --- |
| **1. Data pack** | Pulls the latest earnings release, 10-Q and 10-K, plus recent quarterly revenue | Free. Your name and email for the SEC |
| **2. Claims list** | Finds what management says about demand, pricing, retention, engagement and competition. The app looks up every quote in the filing and flags any it can't find | A Claude API key |
| **3. Customer check** | Turns the claims into one survey that never quotes management or names the stock, then gets you a quote to ask real customers | [Flashpoint](https://docs.flashpoint.ai), paid and optional |

![Management's claims, each with its source quote, ready to check](docs/screenshot-claims.png)

You also get a one-page update to download: what happened, what management said, and what to watch next quarter.

## Check the claims with real people

A model can tell you what management said. It can't tell you whether customers agree. [Flashpoint](https://flashpoint.ai) is the verification layer for that step: it checks a claim, an assumption or an AI answer against real humans.

1. **Set the bar first.** Each claim gets a pass mark before anyone answers, so a weak result can't be rounded up.
2. **Test the survey.** AI personas take it first. This is a dry run to catch bad questions, and its scores are not evidence about real customers.
3. **Ask real customers.** The app gets a price for the same survey with real people. It never confirms the price or recruits anyone. You approve that yourself in Flashpoint.

The scores shown in the app come from the AI dry run and are labeled synthetic.

The full check costs about 2.10 USDC in Flashpoint calls. Real customers cost extra, at the price you are quoted.

## Use it from Claude Code

Open this repo in Claude Code after copying in the included skill:

```bash
mkdir -p .claude/skills && cp -r skills/channel-check .claude/skills/
```

Then ask: "Run a channel check on CMG." Claude builds the pack, lists the claims, and asks before it spends anything.

## Limits

- It covers companies that file 10-Ks and 10-Qs with the SEC. Foreign companies that file 20-F or 6-K aren't supported yet.
- Fourth-quarter revenue can be missing from the table, because companies often report it only as part of the full year.
- It reads the earnings release, not the earnings call. Most call transcripts aren't on EDGAR.
- The data pack has been tested on real companies. The claims list and customer check have been tested only in demo mode so far.
- This is not investment advice.

## Contribute

Tell us which claim you'd check first, or [open an issue](https://github.com/flashpoint-ai/channel-check/issues) if a filing doesn't parse. If the data pack saves you time, star the repo so you can find it next quarter.

[MIT License](LICENSE)
