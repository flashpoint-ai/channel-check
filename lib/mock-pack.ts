// Demo filings for a made-up company, used when FILINGS_MODE=mock.
// Fernway Fitness does not exist. Every name, quote and number here is invented.

import type { DataPack } from "./types";
import { countWords } from "./html-md";

const RELEASE = `## Fernway Fitness Reports Third Quarter 2026 Results

Revenue of $412.6 million, up 14% year over year
Net member additions of 112,000; total members of 2.31 million
Average monthly revenue per member up 9% to $59.40

"Demand for Fernway memberships remains strong, and we added 112,000 net new members in the quarter, our best third quarter ever," said Dana Whitlock, Chief Executive Officer. "The $5 monthly price increase we implemented in July was well received by our members, with minimal impact on retention. Members are engaging with Fernway more than ever, and we believe they increasingly see Fernway as the best value in fitness."

Third Quarter Highlights
Total revenue | $412.6 million | up 14%
Membership dues | $338.1 million | up 16%
Average monthly churn | 3.1% | compared with 3.4% a year ago
App-booked classes per member | up 18% year over year
Adjusted EBITDA | $96.4 million | 23.4% of revenue

Outlook
For the fourth quarter, Fernway expects revenue of $418 million to $424 million and expects adjusted EBITDA margin to expand by about 150 basis points year over year.`;

const TENQ = `## Item 2. Management's Discussion and Analysis of Financial Condition and Results of Operations

Overview
Fernway operates 486 mid-priced fitness clubs in 31 states and the Fernway app, which members use to book classes, track workouts and check in.

Membership trends
Net member additions were 112,000 in the third quarter of 2026, compared with 88,000 in the third quarter of 2025. We believe demand for our memberships remains strong across all regions, supported by new club openings and our referral program.

Pricing
In July 2026 we raised the monthly price of our Standard membership by $5, to $34.99. The price increase was well received by our members, with minimal impact on retention. Average monthly churn was 3.1% in the quarter, an improvement from 3.4% in the prior-year quarter. We believe this reflects stronger member loyalty.

Engagement
Members are engaging more than ever. App-booked classes per member rose 18% compared with the prior-year quarter, and 64% of active members used the app at least once a week.

Competition
We compete with boutique studios, high-volume low-cost gyms and at-home fitness. We believe members increasingly see Fernway as the best value in fitness, offering boutique-style classes at a mid-market price.

Results of operations
Revenue | Three months ended September 30, 2026 | $412.6 million | 2025 | $361.9 million
Membership dues | $338.1 million | $291.5 million
Personal training and other | $74.5 million | $70.4 million`;

const TENK = `## Item 1. Business

Fernway Fitness, Inc. operates mid-priced fitness clubs and a companion app. Our mission is to make boutique-quality fitness affordable for everyone. Our members are mostly adults aged 25 to 54 who want group classes without boutique prices.

Our strategy rests on three pillars: steady new club openings, member engagement through the Fernway app, and disciplined pricing. We believe our members value consistency and community more than the lowest possible price.

## Item 7. Management's Discussion and Analysis of Financial Condition and Results of Operations

Fiscal 2025 was a record year. Revenue grew 12% to $1.43 billion and we ended the year with 2.05 million members. Member satisfaction remained high, and we believe our pricing has room to grow because members see clear value in their membership. We expect engagement with the Fernway app to be a key driver of retention in 2026.`;

const doc = (id: string, form: string, label: string, filed: string, period: string, sections: string[], markdown: string, wordsOriginal: number) => ({
  id,
  form,
  label,
  filed,
  period,
  url: "https://www.sec.gov/edgar/search/",
  sections,
  wordsOriginal,
  words: countWords(markdown),
  markdown,
});

export function mockPack(): DataPack {
  return {
    ticker: "DEMO",
    company: "Fernway Fitness, Inc. (made up)",
    cik: "0000000000",
    industry: "Services-Membership Sports & Recreation Clubs",
    built_at: new Date().toISOString(),
    source: "demo",
    revenue: {
      quarters: [
        { end: "2025-03-31", val: 340_200_000 },
        { end: "2025-06-30", val: 352_800_000 },
        { end: "2025-09-30", val: 361_900_000 },
        { end: "2025-12-31", val: 372_400_000 },
        { end: "2026-03-31", val: 386_000_000 },
        { end: "2026-06-30", val: 398_300_000 },
        { end: "2026-09-30", val: 412_600_000 },
      ],
      yoyPct: 14,
    },
    docs: [
      doc("d1", "8-K", "8-K earnings release, filed Nov 4, 2026", "2026-11-04", "2026-09-30", ["Earnings release"], RELEASE, 6_180),
      doc("d2", "10-Q", "10-Q, quarter ended Sep 30, 2026", "2026-11-05", "2026-09-30", ["MD&A"], TENQ, 38_900),
      doc("d3", "10-K", "10-K, year ended Dec 31, 2025", "2026-02-24", "2025-12-31", ["Business", "MD&A"], TENK, 96_400),
    ],
  };
}
