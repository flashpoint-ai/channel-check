// Canned answers shaped like Flashpoint's agent replies, used when
// FLASHPOINT_MODE=mock. No wallet, no network, no spend. Every number is made up.

type MockResult = { text: string; data?: Record<string, unknown>; conversationId?: string; surveyId?: string };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeId = (prefix: string) => `${prefix}_demo_${Math.random().toString(36).slice(2, 10)}`;

// Current panel actions (flashpoint.ai/llms.txt, Dec 2026). The old names
// create, run and create_and_run were renamed, so demo mode rejects them too.
export const PANEL_ACTIONS = ["synth_create", "synth_run", "synth_create_and_run", "recruit"];

export function checkPanelArgs(args: Record<string, unknown>) {
  const action = String(args.action ?? "");
  if (!PANEL_ACTIONS.includes(action)) {
    throw new Error(`panel: unknown action "${action}". Use one of ${PANEL_ACTIONS.join(", ")}.`);
  }
  if (action.startsWith("synth_create")) {
    for (const key of ["name", "num_respondents", "research_objective"]) {
      if (args[key] === undefined || args[key] === "") throw new Error(`panel ${action}: missing ${key}`);
    }
  }
}

export async function mockCallTool(name: string, args: Record<string, unknown>): Promise<MockResult> {
  if (name === "panel") checkPanelArgs(args);
  await delay(Number(process.env.MOCK_DELAY_MS ?? 900));
  const brief = String(args.brief ?? args.research_objective ?? "");

  if (name === "panel") {
    const size = Number(args.num_respondents ?? 150);
    return {
      text: `Synthetic panel created (panel_id: syn_demo_01): ${size} personas matching current and recent members of a mid-priced gym chain. Fit score vs target population: 0.81.\nRan ${size} personas through survey ${String(args.survey_id ?? "srv_demo")}. ${size} completes, tagged source=synthetic. No real people were contacted.`,
    };
  }
  if (name !== "tool_survey") return { text: `(mock) ${name} called.` };

  const conversationId = (args.conversation_id as string) || fakeId("conv");
  const surveyId = (args.survey_id as string) || fakeId("srv");
  if (brief.startsWith("We are running a channel check")) return { conversationId, surveyId, text: DESIGN };
  if (brief.startsWith("Analyze the channel check")) return { conversationId, surveyId, text: RESULTS };
  if (brief.startsWith("Before we rely on this channel check")) return { conversationId, surveyId, text: REAL };
  return { conversationId, surveyId, text: "(mock) Done." };
}

const DESIGN = `Draft ready: "Gym membership experience" (11 questions, about 4 minutes). Nothing has been sent. The survey never mentions the company's results or the stock.

1. Screener: current gym membership, which chain, member now or cancelled in the last 12 months
2. How long have you been a member?
3. C1: How likely are you to still be a member six months from now? (5-point)
4. C2: Your monthly price went up in July. Has it changed how likely you are to keep your membership? (much less likely ... no change ... more likely)
5. C3: Compared with a year ago, do you go to classes more often, about the same, or less often?
6. C4: Compared with other gyms and studios you know, how would you rate its value for money? (5-point)
7. Open end: What would make you cancel?
8. Which other fitness options have you used in the last year?
9. Age band
10. Household income band
11. Region

Order of C1 to C4 is randomized. surveycheck: passed. Publish readiness: ready (draft, not published).
survey_id: srv_demo_fernway`;

const RESULTS = `Channel check results (150 synthetic respondents: 112 current members, 38 who cancelled in the last 12 months).

Members say they plan to stay and see good value, but the price increase did not land as smoothly as management said. 38% say the July increase made no difference to whether they stay; 41% say it made them somewhat or much less likely to stay. Class attendance is roughly flat, not up.

\`\`\`json
{
  "source": "synthetic",
  "n": 150,
  "claims": [
    { "id": "c1", "customerScore": 64, "stat": "64% of current members say they are likely or very likely to still be members in six months.", "quote": "It's the only gym near me with decent classes, so I'm staying for now.", "segmentNote": "Drops to 51% among members who joined in the last year." },
    { "id": "c2", "customerScore": 38, "stat": "38% say the price increase didn't change their plans. 41% say it made them less likely to stay. Among people who cancelled since July, 47% named price.", "quote": "Five dollars doesn't sound like much until it's the third increase in two years.", "segmentNote": "Members paying for a second household membership are the most likely to say they'll leave (58%)." },
    { "id": "c3", "customerScore": 47, "stat": "47% go to classes more often than a year ago, 36% about the same, 17% less.", "quote": "I book through the app now, but I don't think I actually go more.", "segmentNote": "App users report going more (55%), so the 18% rise in app bookings may partly be people switching how they book." },
    { "id": "c4", "customerScore": 58, "stat": "58% rate value for money as good or very good vs other options.", "quote": "Cheaper than a studio, nicer than the budget places.", "segmentNote": "Lower among people who also tried a low-cost gym this year (44%)." }
  ],
  "surprises": [
    "Crowding at peak hours came up in a third of open ends, more often than price.",
    "Several members said they moved to the app because front-desk booking was removed, which would lift app bookings without more visits."
  ],
  "watch": [
    "Churn in Q4 and Q1, when members who resent the price increase reach their renewal or annual review.",
    "Whether management reports class visits, not just app bookings.",
    "Value scores among members who also use low-cost gyms."
  ],
  "caveats": [
    "Synthetic personas are an early read. Confirm with real members before acting.",
    "38 of 150 respondents had cancelled. Treat the cancellation reasons as directional."
  ]
}
\`\`\``;

const REAL = `Quote for 300 real respondents (current members and members who cancelled in the last 12 months), same survey:

- Panel: Dynata (brand-member targeting) with a Prolific fallback
- Feasibility: medium. Membership in one named chain needs screening; estimated incidence 4%.
- Estimated field time: 3 to 5 days
- Estimated cost: $1,140 (incentives plus panel fee)

Nothing has been booked or charged. Confirm in Flashpoint to field it.`;
