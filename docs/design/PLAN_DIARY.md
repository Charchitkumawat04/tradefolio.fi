# The plan, the pre-trade check, the diary and the paywall

Task T-PD-02. For the Engineering Lead building T-PD-01. Source: `docs/product/DISCIPLINE_BRIEF.md`.

Style: the green simple app, exactly as `docs/design/SIMPLE_CHANGES.md` section 1 (tokens, type roles, primitives). Nothing new in colour or type. Every string below is final copy: use it as written.

| Part | What | State |
|---|---|---|
| (a) | Navigation | Ready |
| (b) | My plan | Ready |
| (c) | Pre-trade check | Next |
| (d) | Diary | Next |
| (e) | Paywall | After (d) |
| (f) | Capital commitment | After (e) |

**Marks used below.** **[M]** means it must be in today's build. **[L]** means leave it out if time is short, and say so in the handoff.

**Formats.** US dollars as `$1,250.00` (two decimals, thousands comma). Per cent with one decimal, `1.5%`. Leverage as `5×`. Times as `09:00`, 24-hour. Dates as `15 Dec 2026`.

---

## (a) Navigation: a fourth tab, "Diary"

**Decision: add a fourth tab named "Diary", between Play and Profile.** The plan, the check and the diary are now what the app is for and what people pay for, and a trader returns to the diary after every trade; behind a row in Profile it would read as a setting, and as a third segment in Play it would sit under a word that means the opposite of holding yourself to a plan. Four tabs fit at 360 dp wide. The plan is not a tab of its own: it is written once and read often, so it is the first row of the Diary tab and opens as a screen from there. The pre-trade check has no screen: it sits inside the paper order card on the signal screen, where the order is placed. The paper portfolio stays in Play, unchanged.

| Thing | Where | Route |
|---|---|---|
| Tab | "Diary", third of four: Discover, Play, Diary, Profile | `(tabs)/diary/` |
| Tab icon | Lucide `notebook-pen` (add to the vendored set). Same active and inactive treatment as the other three | |
| Diary | The tab's first screen. AppBar "Diary" | `diary/index` |
| My plan | First row of the Diary tab. Stack header "My plan" | `diary/plan` |
| Earlier versions of the plan | Row at the foot of My plan. Stack header "Earlier versions" | `diary/plan-versions` **[L]** |
| One diary entry | Tap an entry in the list. Stack header "Diary entry" | `diary/entry/[id]` |
| 20-trade summary | Row in the Diary tab once 20 trades are closed. Stack header "Last 20 trades" | `diary/summary` |
| Pre-trade check | Inside `PaperOrderCard` on the signal screen | no route |
| Paywall | Replaces the content of the Diary tab and of My plan when the flag is on and the wallet has no entitlement. The tab itself always shows | no route |
| Capital commitment | A step on Play, Paper portfolio, before the first paper order | part (f) |

Two links into the tab from outside it:

- In Play, Paper portfolio, each closed or open order row gains an end link "Diary entry" that opens `diary/entry/[id]`. **[L]**
- The order card links to My plan (part (c)).

---

## (b) My plan

One scrolling screen, one Save button fixed at the bottom. Six groups in this order: Capital, Position, Exit, Hard limits, When I trade, My rules. The order follows how a trade is decided: how much money, how big, where it ends, where the trader stops for the day, when, and by which rules.

### (b).1 The field, a new primitive

`Field`, used for every number and text input here.

- Label above, in `noteStrong`, `ink`. If the field can be left empty, the label ends " (optional)" in `note`, `muted`.
- Box: 52 dp tall, radius `sm`, fill `paperSunk`, no border. Focused: 1.5 dp border in `brand`. Error: 1.5 dp border in `down`.
- Value in `body`, `ink`, tabular figures. The unit sits inside the box in `body`, `muted`: "$" before the value, "%" or "×" after it.
- Empty box shows a placeholder in `body`, `muted`. Placeholders are given below. No field is filled in for the user.
- Keyboard: `decimal-pad` for dollars and per cent, `number-pad` for leverage and the trade count.
- Under the box, in this order when present: the error (in `meta`, `down`, with the `circle-alert` icon, 14 dp); the computed line (in `note`, `ink2`); the helper (in `meta`, `muted`). An error replaces the computed line.
- Accessible label: the label and the unit, for example "Trading capital, US dollars".

A **computed line** is arithmetic on the user's own numbers. It starts with no icon and states the number. It appears only when every number it needs is filled in.

A **fact line** is a computed line that shows two of the user's numbers disagree. It uses `Notice` with `tone="warning"` and the `triangle-alert` icon, placed under the group it concerns. It never says what to do. It does not stop saving.

### (b).2 Layout

```
┌──────────────────────────────────────────┐
│ ‹  My plan                               │  stack header
├──────────────────────────────────────────┤
│ Write your setup once. Every paper trade │  note, muted
│ is checked against it.                   │
│                                          │
│ Capital                                  │  SectionHead
│ Trading capital                          │
│ ┌──────────────────────────────────────┐ │
│ │ $ 1,000.00                           │ │
│ └──────────────────────────────────────┘ │
│ Available to trade                       │
│ ┌──────────────────────────────────────┐ │
│ │ $ 600.00                             │ │
│ └──────────────────────────────────────┘ │
│ Kept in reserve: $400.00, 40.0% of       │  computed
│ capital.                                 │
│ Monthly target (optional)                │
│ ┌──────────────────────────────────────┐ │
│ │ 5.0                                % │ │
│ └──────────────────────────────────────┘ │
│ That is $50.00 a month on $1,000.00.     │  computed
│ Your own aim. No trade is judged by it.  │  helper
│                                          │
│ Position                                 │  SectionHead
│ Margin mode                              │
│ [  Spot  |  Isolated  |  Cross  ]        │  Segmented
│ Target leverage                          │
│ ┌──────────────────────────────────────┐ │
│ │ 5                                  × │ │
│ └──────────────────────────────────────┘ │
│ Margin per trade                         │
│ ┌──────────────────────────────────────┐ │
│ │ $ 100.00                             │ │
│ └──────────────────────────────────────┘ │
│ Position size: $500.00 (margin ×         │  computed
│ leverage).                               │
│                                          │
│ Exit                                     │  SectionHead
│ Stop loss            Take profit         │  two Fields side by side
│ ┌────────────────┐   ┌────────────────┐  │
│ │ 1.0          % │   │ 2.0          % │  │
│ └────────────────┘   └────────────────┘  │
│ Reward to risk: 2.0 to 1.                │  computed
│ At the stop, a $500.00 position loses    │  computed
│ $5.00 before fees.                       │
│                                          │
│ Hard limits                              │  SectionHead
│ The app will not place a paper order     │  note, muted
│ past these two.                          │
│ Most I will lose on one trade            │
│ ┌──────────────────────────────────────┐ │
│ │ $ 10.00                              │ │
│ └──────────────────────────────────────┘ │
│ That is 1.0% of your capital.            │  computed
│ Most trades in a day                     │
│ ┌──────────────────────────────────────┐ │
│ │ 3                                    │ │
│ └──────────────────────────────────────┘ │
│ If all 3 hit the limit, the day loses    │  computed
│ $30.00, 3.0% of your capital.            │
│ A day runs midnight to midnight, your    │  helper
│ time.                                    │
│                                          │
│ When I trade                             │  SectionHead
│ Times are in your phone's time zone      │  meta, muted
│ (GMT+5:30).                              │
│ (S) Solana                        [on ]  │  Row with switch
│     [ Spot | Perp ]                      │
│     [ Any time | Set hours ]             │
│     From  09:00     To  17:00            │
│ (B) Bitcoin                       [on ]  │
│     ...                                  │
│ (E) Ethereum                      [off]  │
│                                          │
│ My rules                                 │  SectionHead
│ Short sentences you can answer yes or    │  meta, muted
│ no to before a trade.                    │
│ 1  I enter only after the hourly  ↑ ↓ ✕  │
│    candle closes.                        │
│ 2  I do not add to a losing trade ↑ ↓ ✕  │
│ [ + Add a rule ]                         │  Secondary button
│                                          │
│ Paper trades stay 1×, long only.         │  notice
│ Leverage, margin mode and market         │
│ describe your own trading; the app does  │
│ not apply them.                          │
│ Saved on this phone only. Nothing here   │  meta, muted
│ is sent to our server.                   │
│ Earlier versions                       › │  Row [L]
├──────────────────────────────────────────┤
│ [            Save plan              ]    │  Primary, fixed
└──────────────────────────────────────────┘
```

### (b).3 Every field

Top line of the screen, in `note`, `muted`: **"Write your setup once. Every paper trade is checked against it."**

**Group "Capital"**

| # | Label | Unit, placeholder | Needed to save | Computed line | Helper |
|---|---|---|---|---|---|
| 1 | Trading capital | $, "0.00" | Yes | none | "The money you trade with, in US dollars." |
| 2 | Available to trade | $, "0.00" | No. Empty means all of the capital | "Kept in reserve: $400.00, 40.0% of capital." | none |
| 3 | Monthly target (optional) | %, "0.0" | No | "That is $50.00 a month on $1,000.00." | "Your own aim. No trade is judged by it." |

Reserve is not typed: it is capital minus available.

**Group "Position"**

| # | Label | Control | Needed | Computed line | Helper |
|---|---|---|---|---|---|
| 4 | Margin mode | Segmented: "Spot", "Isolated", "Cross". Starts on "Spot" | Yes | none | Spot: "Spot uses no leverage." Isolated: "Each trade risks only its own margin." Cross: "All available money backs every trade." |
| 5 | Target leverage | Whole number, unit "×", placeholder "1". From 1 to 100 | Yes, unless Spot | none | none. With Spot chosen the field shows "1 ×", is disabled, and is read as "Target leverage, 1 times, set by spot". |
| 6 | Margin per trade | $, "0.00" | Yes | "Position size: $500.00 (margin × leverage)." With Spot: "Position size: $100.00." | "The money you put into one trade." |

**Group "Exit"**

| # | Label | Unit, placeholder | Needed | Computed lines (under the pair) |
|---|---|---|---|---|
| 7 | Stop loss | %, "0.0" | No | "Reward to risk: 2.0 to 1." (take profit ÷ stop loss, one decimal; needs both) |
| 8 | Take profit | %, "0.0" | No | "At the stop, a $500.00 position loses $5.00 before fees." (position size × stop loss; needs fields 5, 6 and 7) |

Helper under the pair, in `meta`, `muted`: **"Both are measured from your entry price."**

**Group "Hard limits"**

Line under the heading, in `note`, `muted`: **"The app will not place a paper order past these two."**

| # | Label | Unit, placeholder | Needed | Computed line | Helper |
|---|---|---|---|---|---|
| 9 | Most I will lose on one trade | $, "0.00" | Yes | "That is 1.0% of your capital." | none |
| 10 | Most trades in a day | whole number, "0". From 1 to 50 | Yes | "If all 3 hit the limit, the day loses $30.00, 3.0% of your capital." | "A day runs midnight to midnight, your time." |

**Group "When I trade"**

Line under the heading, in `meta`, `muted`: **"Times are in your phone's time zone (GMT+5:30)."** The bracket is the device's current offset.

One block per coin, in the order Solana, Bitcoin, Ethereum. Each block:

1. A Row: coin logo 32 dp, the coin's name, a switch. Accessible label "Solana, in my plan". All three start **on**.
2. When on: a Segmented "Spot", "Perp". Starts on "Spot".
3. When on: a Segmented "Any time", "Set hours". Starts on "Any time".
4. With "Set hours": two controls side by side, labelled "From" and "To", each a whole hour from 00:00 to 23:00 (the system time picker limited to hours, or a list of 24). A window may cross midnight: "From 22:00 To 02:00" is valid. From and To must differ; if they are the same, the error is "From and To are the same hour."
5. When off: one line in `meta`, `muted`: "Not in my plan." Nothing else shows.

One window per coin today. If the user turns all three off, saving is blocked with the error under the group: "Keep at least one coin in your plan."

**Group "My rules"**

Line under the heading, in `meta`, `muted`: **"Short sentences you can answer yes or no to before a trade."**

- Each rule is a numbered row: the number in `noteStrong`, the text in `body` (it wraps), then three icon buttons, 44 dp each: `arrow-up` ("Move rule 2 up"), `arrow-down` ("Move rule 2 down"), `x` ("Delete rule 2"). The first rule's up arrow and the last rule's down arrow are disabled. No drag.
- Tapping the text edits it in place. Up to 100 characters; a counter "84 of 100" shows in `meta`, `muted`, from 80 characters.
- Secondary button **"Add a rule"** with the `plus` icon. It adds an empty row with the placeholder **"For example: I enter only after the hourly candle closes."** and puts the cursor in it. An empty rule is dropped on save.
- Up to 10 rules. At 10 the button is disabled and the line "10 rules is the most. Fewer is easier to keep." shows in `meta`, `muted`.
- No rules: the line **"No rules yet."** in `body`, `muted`, above the button. Rules are not needed to save.
- Deleting asks nothing: the rule goes, and a `Banner` at the foot says "Rule deleted" with the action "Undo" for 5 seconds. **[L]** for the undo; without it, delete at once.

**Foot of the screen**

1. `Notice` (`info` icon), always visible above the Save button's scroll end: **"Paper trades stay 1×, long only. Leverage, margin mode and market describe your own trading; the app does not apply them."**
2. In `meta`, `muted`: **"Saved on this phone only. Nothing here is sent to our server."**
3. A Row **"Earlier versions"**, end text the count ("2"). Hidden until the plan has been saved twice. **[L]**

**Save button.** Primary, fixed above the tab bar, label **"Save plan"**.

- Disabled while a needed field is empty or any field has an error. Under the disabled button, in `meta`, `muted`: **"Fill in capital, margin per trade and the two hard limits to save."**
- Disabled when nothing has changed since the last save.
- On save: stay on the screen, and a `Banner` at the foot for 4 seconds: **"Plan saved. Version 2, 15 Dec 2026."**
- Leaving with unsaved changes: system alert, title **"Leave without saving?"**, body **"Your changes to the plan will be lost."**, buttons **"Keep editing"** and **"Leave"**.

### (b).4 Field errors (these stop saving)

| When | Error under the field |
|---|---|
| A needed field is empty after the user leaves it | "Enter a number." |
| Zero or negative where a positive number is needed | "Must be above 0." |
| Available to trade is above trading capital | "Above your capital of $1,000.00." |
| Leverage is not a whole number from 1 to 100 | "A whole number from 1 to 100." |
| Trades in a day is not a whole number from 1 to 50 | "A whole number from 1 to 50." |
| Stop loss or take profit is 100% or more | "Must be below 100%." |
| Monthly target above 1,000% | "Must be 1,000% or less." |

### (b).5 Fact lines (these do not stop saving)

Each is a `Notice`, `tone="warning"`, `triangle-alert`, under its group, with no title and no button. They state arithmetic and stop there.

| Under group | When | Text |
|---|---|---|
| Position | Margin per trade is above available to trade | "Margin per trade is $700.00, above the $600.00 you have available." |
| Hard limits | Position size × stop loss is above the most to lose on one trade | "Your stop and size risk $15.00 per trade, above your $10.00 limit." |
| Hard limits | Most to lose on one trade is above 5% of capital | "One trade at your limit loses 8.0% of your capital." |
| Hard limits | Trades in a day × margin per trade is above available to trade | "3 trades at $300.00 margin need $900.00, above the $600.00 you have available." |
| Exit | Take profit is below stop loss | "Reward to risk is 0.5 to 1: the stop is further from entry than the target." |

### (b).6 When a change to a hard limit starts **[M]**

A limit that can be raised in the moment is not a limit. So:

- A **tighter** hard limit (fewer trades, a smaller loss) starts at once.
- A **looser** hard limit starts at the next midnight, the user's time. Until then the tighter value holds. For today's checks, each hard limit is the smallest value among the version in force at the start of today and every version saved today.
- All other fields start at once.

When a save loosens a hard limit, the saved banner reads: **"Plan saved. Version 3, 15 Dec 2026. The looser limit starts tomorrow; today's stays at 3 trades."** (or "… today's stays at $10.00 a trade." If both were loosened: "… The looser limits start tomorrow.")

Under the field, in `meta`, `muted`, until midnight: **"Today's limit is still 3. The new one starts tomorrow."** or **"Today's limit is still $10.00. The new one starts tomorrow."**

If time is too short for this rule, ship without it and say so in the handoff; the paradox table in this document then marks number 8 as partly served.

### (b).7 Empty state: no plan yet

On the Diary tab (the full layout of that tab is in part (d)), with no plan saved:

```
┌──────────────────────────────────────────┐
│ Diary                                    │  AppBar
├──────────────────────────────────────────┤
│                                          │
│ Write your plan first                    │  lead
│ Decide your size, your stop and your     │  body, muted
│ daily limit while you are calm. The app  │
│ then checks each paper trade against     │
│ them and keeps a diary of whether you    │
│ followed your plan.                      │
│                                          │
│ [          Write my plan           ]     │  Primary
│                                          │
│ A good trade here means one that         │  meta, muted, centred
│ followed your plan. It can still lose.   │
└──────────────────────────────────────────┘
```

Opening My plan with nothing saved shows the screen of (b).2 with every box empty (placeholders only), Spot selected, all three coins on with "Any time", and "No rules yet."

### (b).8 Earlier versions **[L]**

Stack header "Earlier versions". A list, newest first. Each row: **"Version 2"** in `bodyStrong`; under it in `meta`, `muted`, **"Saved 15 Dec 2026, 14:05. In use until 16 Dec 2026, 09:30."** (the newest reads "In use now."). Tapping a row opens the plan screen read-only: every field disabled, no Save button, and at the top a `Notice`: **"Version 2. You cannot edit an earlier version."** Versions are never deleted by the user except through Profile, "Clear data".

Profile's "Clear data" alert gains one sentence: **"This also deletes your plan and your diary from this phone."**
