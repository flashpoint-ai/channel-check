---
name: channel-check
description: Run a channel check on a US-listed company. Builds a data pack from its latest SEC filings, lists what management claims about customers, and (optionally, paid) checks those claims with the company's customers through the Flashpoint MCP. Use when someone asks to check management's claims, prep a quarterly update, or pull a filings data pack for a ticker.
---

# Channel Check

Run everything from this repo's root with the `npm run check` command. It prints JSON and saves Markdown files under `runs/`.

## Steps

1. **Data pack (free).** `npm run check -- <TICKER> --pack-only`
   Reads the latest 10-K, newer 10-Q and earnings release from SEC EDGAR and saves `runs/<TICKER>-...-pack.md`. Needs `FILINGS_MODE=live` and `SEC_USER_AGENT` ("Name email").
2. **Claims (Claude key).** `npm run check -- <TICKER>`
   Adds the claims list and saves `runs/<TICKER>-...-update.md`, the one-page quarterly update. Needs `CLAUDE_MODE=live` and `ANTHROPIC_API_KEY`.
3. **Customer check (paid).** `npm run check -- <TICKER> --field [--audience "who to ask"]`
   Drafts one neutral survey, runs it with synthetic customers on Flashpoint, and scores each claim. About 2.10 USDC. Needs `FLASHPOINT_MODE=live` and `WALLET_PRIVATE_KEY`. **Ask the user before running this step**, and say what it costs.

Load env vars with `node --env-file=.env.local node_modules/.bin/tsx scripts/check.ts <TICKER>` if they are in `.env.local`.

## Reading the result

- `claims.claims[]`: management's exact quote, the plain claim, where it came from, and `verified` (the app found the quote word for word in the filing). Treat an unverified quote with suspicion.
- `verdict.claims[]`: `customerScore` against the bar set before the survey ran; `verdict` is `backed`, `mixed` or `not_backed`, decided by the app from those numbers.
- Lead your answer with where management and customers differ. Say whether answers came from synthetic or real customers. Never call it investment advice.

## Never

- Never confirm a Flashpoint quote or recruit real people. The command only asks for synthetic answers.
- Never present demo output (ticker DEMO, Fernway Fitness) as a real company.
