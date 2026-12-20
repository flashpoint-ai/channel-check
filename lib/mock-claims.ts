// Canned Claude replies about the made-up demo company, used when CLAUDE_MODE=mock.

const block = (o: unknown) => "```json\n" + JSON.stringify(o, null, 2) + "\n```";

const CANDIDATES: Record<string, unknown[]> = {
  d1: [
    { quote: "Demand for Fernway memberships remains strong, and we added 112,000 net new members in the quarter", said: "Demand for memberships is strong.", topic: "demand", section: "CEO quote", strength: 90, checkable: true, why: "Members and prospects can say whether they plan to join or stay." },
    { quote: "The $5 monthly price increase we implemented in July was well received by our members, with minimal impact on retention", said: "Members accepted the July price increase.", topic: "pricing", section: "CEO quote", strength: 95, checkable: true, why: "Members noticed the increase and know how they reacted." },
    { quote: "we believe they increasingly see Fernway as the best value in fitness", said: "Members see Fernway as the best value in fitness.", topic: "competition", section: "CEO quote", strength: 65, checkable: true, why: "Members can compare Fernway with the alternatives they use." },
    { quote: "expects adjusted EBITDA margin to expand by about 150 basis points year over year", said: "Margins will expand next quarter.", topic: "other", section: "Outlook", strength: 80, checkable: false, why: "Guidance, not something customers see." },
  ],
  d2: [
    { quote: "The price increase was well received by our members, with minimal impact on retention.", said: "Members accepted the price increase.", topic: "pricing", section: "MD&A, Pricing", strength: 95, checkable: true, why: "Members know how they reacted." },
    { quote: "Members are engaging more than ever. App-booked classes per member rose 18%", said: "Members use the app and classes more than before.", topic: "engagement", section: "MD&A, Engagement", strength: 85, checkable: true, why: "Members know how often they book." },
    { quote: "We believe this reflects stronger member loyalty.", said: "Lower churn reflects stronger loyalty.", topic: "retention", section: "MD&A, Pricing", strength: 60, checkable: true, why: "Members can say whether they plan to stay." },
  ],
  d3: [
    { quote: "we believe our pricing has room to grow because members see clear value in their membership", said: "Members would accept higher prices.", topic: "pricing", section: "MD&A", strength: 70, checkable: true, why: "Members can say what price would make them leave." },
  ],
};

export const mockCandidates = (docId: string) =>
  `Found ${CANDIDATES[docId]?.length ?? 0} statements about customers.\n\n${block({ candidates: CANDIDATES[docId] ?? [] })}`;

export const mockBrief = () =>
  `Fernway says demand is strong, the July price increase stuck and members are more engaged. Four of those claims can be checked with members.\n\n${block({
    period: "Q3 2026",
    headline: "Revenue up 14% on record member adds; management says a $5 price increase cost almost no members.",
    whatHappened: [
      { point: "Revenue rose 14% to $412.6M; membership dues up 16%.", docId: "d1" },
      { point: "Net member additions of 112,000, up from 88,000 a year ago.", docId: "d2" },
      { point: "Standard membership went up $5 to $34.99 in July.", docId: "d2" },
      { point: "Monthly churn fell to 3.1% from 3.4%.", docId: "d1" },
    ],
    whatMatters: [
      "Revenue per member is now the main growth driver (+9%), so the price increase has to stick.",
      "Churn is reported for one quarter after the increase. The full effect may not show until renewals in Q4 and Q1.",
      "Q4 guidance assumes 150 bps of margin expansion, which also leans on pricing.",
    ],
    audience: "US adults 18+ who are current Fernway members or cancelled in the last 12 months",
    claims: [
      {
        id: "c1",
        short: "Demand for memberships is strong",
        quote: "Demand for Fernway memberships remains strong, and we added 112,000 net new members in the quarter",
        said: "Most members plan to keep their membership for the next six months.",
        topic: "demand",
        docId: "d1",
        section: "CEO quote",
        strength: 90,
        customers: "Current members",
        whyItMatters: "Member growth is the volume half of the revenue story.",
        test: { question: "How likely are you to still be a member six months from now?", supportAt: 55 },
      },
      {
        id: "c2",
        short: "Price increase was well received",
        quote: "The price increase was well received by our members, with minimal impact on retention.",
        said: "Members are fine with the July price increase and it hasn't made them more likely to leave.",
        topic: "pricing",
        docId: "d2",
        section: "MD&A, Pricing",
        strength: 95,
        customers: "Current members and members who cancelled since July",
        whyItMatters: "Revenue per member drove most of the growth. If members resent the increase, churn rises in the next two quarters.",
        test: { question: "Since your monthly price went up in July, has it changed how likely you are to keep your membership?", supportAt: 60 },
      },
      {
        id: "c3",
        short: "Members are more engaged than ever",
        quote: "Members are engaging more than ever. App-booked classes per member rose 18%",
        said: "Members are going to classes more often than they did a year ago.",
        topic: "engagement",
        docId: "d2",
        section: "MD&A, Engagement",
        strength: 85,
        customers: "Current members who joined more than a year ago",
        whyItMatters: "Management names engagement as the key retention driver for 2026.",
        test: { question: "Compared with a year ago, do you go to Fernway classes more often, about the same, or less often?", supportAt: 55 },
      },
      {
        id: "c4",
        short: "Seen as best value in fitness",
        quote: "we believe they increasingly see Fernway as the best value in fitness",
        said: "Members see Fernway as better value than the other fitness options they know.",
        topic: "competition",
        docId: "d1",
        section: "CEO quote",
        strength: 65,
        customers: "Current members",
        whyItMatters: "Value perception is the moat against low-cost gyms and the reason pricing has room to grow.",
        test: { question: "Compared with the other gyms and studios you know, how would you rate Fernway's value for money?", supportAt: 50 },
      },
    ],
    notCheckable: [
      { said: "Adjusted EBITDA margin will expand about 150 bps in Q4.", why: "Guidance. Members can't see margins." },
      { said: "Lower churn reflects stronger member loyalty.", why: "Churn is a company number. The survey checks the loyalty behind it through the price question." },
    ],
  })}`;
