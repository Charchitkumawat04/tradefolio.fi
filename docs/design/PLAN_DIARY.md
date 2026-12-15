# The plan, the pre-trade check, the diary and the paywall

Task T-PD-02. For the Engineering Lead building T-PD-01. Source: `docs/product/DISCIPLINE_BRIEF.md`.

Style: the green simple app, exactly as `docs/design/SIMPLE_CHANGES.md` section 1 (tokens, type roles, primitives). Nothing new in colour or type. Every string below is final copy: use it as written.

| Part | What | State |
|---|---|---|
| (a) | Navigation | Ready |
| (b) | My plan | Ready |
| (c) | Pre-trade check | Ready |
| (d) | Diary | Ready |
| (e) | Paywall and payment | Ready |
| (f) | Capital commitment | Ready |
| (j) | Kill switch and journeys (placed after (f)) | Ready |
| (g) | The eight paradoxes | Ready |
| (h) | Later, one line each | Ready |
| (i) | Open questions | For A0 |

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

Each is a `Notice`, `tone="warning"` (the warning Banner), under its group. The text below is its `title`; it has no body and no button. They state arithmetic and stop there.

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

Profile's "Clear data" alert gains two sentences: **"This also deletes your plan and your diary from this phone. Your journey numbers and their final figures stay with your wallet."**

---

## (c) The pre-trade check

It lives inside `PaperOrderCard` on the signal screen, between the size chips and the button. It appears only when a plan is saved (and, with the paywall on, the wallet is entitled). Otherwise the card is as it is today, plus the one-time offer of (c).7.

### (c).1 Two words that must not collide **[M]**

The card today says "Paper trade this plan", meaning the signal's stop and target. With "My plan" on the same card that reads two ways. So, on this card only:

| Today | Becomes |
|---|---|
| "Paper trade this plan" | **"Paper trade this signal"** |
| "… Stop and target are this plan's percentages applied to the latest close at the moment you tap. 1×, long." | **"… Stop and target are this signal's percentages applied to the latest close at the moment you tap. 1×, long."** |
| "To place a paper trade from this plan, sign in so it is saved to your wallet address." | **"To place a paper trade from this signal, sign in so it is saved to your wallet address."** |

Nothing else in that paragraph changes, and it stays whole and visible before the button. From here on, "my plan" always means the user's plan. These are three word changes to existing risk copy: QAS should see them.

### (c).2 Layout, every check passing

```
┌──────────────────────────────────────────┐
│ ▤ Paper trade this signal                │  bodyStrong
│ ( $100 ) ( $500 ) ( $1,000 ) ( $2,500 )  │  Chips, as today
│                                          │
│ Check against my plan          My plan ›│  noteStrong + Text button
│ ✓ Size                                   │
│   $500.00, within your $500.00 position  │
│   size.                                  │
│ ✓ Loss at the stop                       │
│   $7.50 before fees, within your $10.00  │
│   limit.                                 │
│ ✓ Trades today                           │
│   This is trade 2 of 3.                  │
│ ✓ My hours                               │
│   SOL, 09:00 to 17:00. It is 14:05.      │
│                                          │
│ My rules                                 │  noteStrong
│ Tick each rule this trade follows.       │  meta, muted
│ [✓] I enter only after the hourly        │  checkbox rows
│     candle closes.                       │
│ [✓] I do not add to a losing trade.      │
│                                          │
│ Why this trade?                          │  Field, text
│ ┌──────────────────────────────────────┐ │
│ │ Breakout held on the retest.         │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ Virtual money only. The order stays      │  meta (existing paragraph)
│ pending until the next hourly bar ...    │
│                                          │
│ [      Place paper order · $500      ]   │  Primary
│ Follows my plan.                         │  meta, centred
└──────────────────────────────────────────┘
```

Order inside the card: heading; chips; the four computed rows; the rules; the reason; the existing paragraph; any existing notice (pending order, order open, error, result); the button; the line under the button.

**Chips.** The four sizes stay. With a plan saved, the chip selected at first is the largest one that is not above the plan's position size; if all four are above it, $100.

**Heading row.** "Check against my plan" in `noteStrong`. At its end a Text button **"My plan"** that opens `diary/plan`.

### (c).3 The four computed rows

Each row: an icon 18 dp, the name in `noteStrong`, `ink`, and under it one sentence in `note`, `ink2`. The text is always ink; only the icon carries colour, and the icon's shape differs too.

| State | Icon | Colour |
|---|---|---|
| Passes | `circle-check` | `up` |
| Does not match (can be overridden) | `triangle-alert` | `warn` |
| Past a hard limit | `octagon-x` (add to the vendored set) | `down` |

Accessible label of a row: the state in words, then the name, then the sentence. "Passes. Size. $500.00, within your $500.00 position size." / "Does not match. …" / "Past a hard limit. …"

| # | Name | What is compared | Passes | Fails |
|---|---|---|---|---|
| 1 | Size | The chip's size against the plan's position size (margin per trade × leverage). Passes when size ≤ position size | "$500.00, within your $500.00 position size." | "$1,000.00, above your $500.00 position size." |
| 2 | Loss at the stop **(hard)** | The chip's size × this signal's stop per cent, against "Most I will lose on one trade". Passes when it is ≤ the limit | "$7.50 before fees, within your $10.00 limit." | "$15.00 before fees, above your $10.00 limit." |
| 3 | Trades today **(hard)** | Paper orders placed since midnight, the user's time, not counting any cancelled before it filled or refused by the server, against "Most trades in a day". Passes when placed < limit | "This is trade 2 of 3." | "You have placed 3 of 3 today." |
| 4 | My hours | The signal's coin and the phone's time now, against that coin's block in "When I trade" | With hours: "SOL, 09:00 to 17:00. It is 14:05." With "Any time": "SOL, any time." | Outside: "SOL, 09:00 to 17:00. It is 21:14." Coin off: "ETH is not in your plan." |

Why size is compared with position size and not with margin: the paper engine is 1×, so a paper order of the plan's position size loses the same dollars at the stop as the leveraged trade the plan describes.

The rows recompute when the chip changes and once a minute. They are computed again at the tap, with a fresh clock and a fresh count, exactly as eligibility already is; the tap's result is what the diary stores.

Under row 2, when the plan has a stop loss or take profit and it differs from the signal's, one line in `meta`, `muted`, not a check and never marking the trade: **"This signal's stop is 1.5% and its target 3.0%. Your plan says 1.0% and 2.0%. The paper order uses the signal's."** **[L]**

### (c).4 My rules and the reason

**My rules.** Heading "My rules" in `noteStrong`; under it in `meta`, `muted`: **"Tick each rule this trade follows."** One checkbox row per rule, in the plan's order, all unticked at first, the whole row tappable, 48 dp at least. Accessible role checkbox, label the rule's text. A plan with no rules shows no "My rules" block at all.

A rule left unticked is a check that does not match, the same weight as Size or My hours.

**The reason.** A `Field`, text, one line that grows to three, label **"Why this trade?"**, placeholder **"What you see now, in one line."**, up to 140 characters, counter from 120. It is needed for every order placed with a plan, whether or not the checks pass. Empty at the tap: the button stays disabled and under the field, in `meta`, `down`: **"Write one line before you place the order."** (shown only after the user has tried the button or left the field empty once).

### (c).5 The button and the three outcomes

| Outcome | When | Button | Line under the button (`meta`, centred) |
|---|---|---|---|
| Follows the plan | All four rows pass and every rule is ticked | Primary, **"Place paper order · $500"** (as today) | "Follows my plan." |
| Breaks the plan | No hard limit is passed, and Size or My hours fails or a rule is unticked | Secondary, **"This breaks my plan"** | "Does not match: size, my hours, 1 rule." |
| Past a hard limit | Row 2 or row 3 fails | Primary, disabled, **"Place paper order · $500"** | none; the Banner below replaces it |

Existing states (wait, a waiting order, an order already open, not signed in) keep their own labels and come first, as today.

**Breaks the plan.** Tapping "This breaks my plan" opens a system alert:

- Title: **"Place a trade that breaks your plan?"**
- Body: **"It does not match: size, my hours, 1 rule. The diary will mark it "Broke the plan" whatever the result."**
- Buttons: **"Go back"** (the cancel style, and the default) and **"Place it anyway"**.

"Go back" closes the alert and changes nothing. "Place it anyway" places the order through the existing flow. The list after "It does not match:" names, in this order and only those that apply: "size", "my hours", then "1 rule" or "2 rules".

**Past a hard limit.** A danger `Notice` (the error Banner) above the button. No button anywhere on the card places the order.

| Which | Title | Body |
|---|---|---|
| Loss at the stop | "Past your loss limit" | "At $1,000.00 this trade loses $15.00 at the stop. Your limit is $10.00. Sizes up to $666.00 stay within it." |
| Trades today | "Done for today" | "You have placed 3 of 3 trades today. Your plan stops here. Paper orders open again at midnight." |
| Both | "Done for today" | The trades-today body only |

"Sizes up to $666.00" is the limit ÷ the signal's stop per cent, rounded down to the dollar. If that is below $100.00, the last sentence becomes: **"No size on this card stays within it."**

There is no override, no "just this once" and no link to the plan inside these Banners. A looser limit saved now starts tomorrow ((b).6).

### (c).6 After the order is placed

The existing order result notice shows, unchanged. Under it, one line in `note`, `ink2`, with a Text button:

- **"In your diary as: Followed the plan."** + **"Open entry"**
- **"In your diary as: Broke the plan (size, my hours)."** + **"Open entry"**

The ticks and the reason clear. If the order was refused by the server, nothing is written to the diary and the count for today does not rise.

### (c).7 No plan saved: the offer, once

Paper trading works exactly as today. Once, above the order card, a `Note` panel:

- Title: **"Hold your trades to a plan"**
- Body: **"Write your size, your stop and your daily limit once. Each paper trade is then checked against them."**
- Primary button inside the panel: **"Write my plan"** (opens `diary/plan`). Text button: **"Not now"**.

After either button it never shows again on this phone. The Diary tab keeps its own empty state ((b).7).

---

## (d) The diary

### (d).1 The Diary tab, with a plan

```
┌──────────────────────────────────────────┐
│ Diary                                    │  AppBar
├──────────────────────────────────────────┤
│ My plan                     Version 2  › │  Row
│ Today                    1 of 3 trades   │  key and value row
│                                          │
│ Process                                  │  SectionHead
│ 80%                                      │  figure
│ 8 of 10 closed trades followed the plan. │  note
│                                          │
│             Profit        Loss           │  label
│ ┌──────────────┬──────────────┐          │
│ │ Followed     │ Followed     │          │  brandTint
│ │ the plan     │ the plan     │          │
│ │ 5            │ 3            │          │  figureSmall
│ ├──────────────┼──────────────┤          │
│ │ Broke        │ Broke        │          │  paperSunk
│ │ the plan     │ the plan     │          │
│ │ 1            │ 1            │          │
│ └──────────────┴──────────────┘          │
│ Rows are your process. Columns are the   │  meta, muted
│ result after costs. Only the rows are    │
│ up to you.                               │
│                                          │
│ Summary after 20 closed trades. 10 to    │  meta, muted
│ go.                                      │
│                                          │
│ Trades                                   │  SectionHead
│ (S) SOL · 15 Dec, 14:05                › │
│     ✓ Followed the plan                  │
│     Result: −$6.10 after costs           │
│ (B) BTC · 15 Dec, 10:02                › │
│     ⚠ Broke the plan                     │
│     Open                                 │
└──────────────────────────────────────────┘
```

**Row "My plan".** End text "Version 2". Opens `diary/plan`.

**Row "Today".** Key "Today", value **"1 of 3 trades"**. At the limit the row is replaced by neutral text on the page (a neutral `Notice`, `circle-check` icon, not a warning): title **"Done for today"**, body **"You have placed 3 of 3 trades. Your plan stops here. Paper orders open again at midnight."** Reaching the limit is the plan working, so it is never amber or red.

**Process score.** The share of closed trades that followed the plan, to the whole per cent, in `figure`, `ink`. Under it in `note`, `ink2`: **"8 of 10 closed trades followed the plan."** The count always shows with the per cent.

| Closed trades with a plan | What shows |
|---|---|
| 0 | In place of the figure, in `body`, `muted`: **"No closed trades yet."** The grid shows four zeros. |
| 1 to 4 | The figure is the count, not a per cent: **"2 of 3"**, and under it **"closed trades followed the plan."** |
| 5 or more | The per cent and the count, as drawn |

The score has one colour at every value. No badge, streak, level or praise at 100%, and no warning at a low value.

**The four cells.** Two columns headed **"Profit"** and **"Loss"** in `label`, `muted`. Two rows. Each cell: its process label in `meta`, its count in `figureSmall`, `ink`. The top row (followed the plan) has `brandTint` fill; the bottom row has `paperSunk` fill. **The two columns look the same**: no green for profit, no red for loss. Radius `md` on the outer corners, 2 dp `paper` gap between cells.

- "Profit" means a result above $0.00 after fees and slippage. Anything else is under "Loss".
- Accessible label of a cell: "Followed the plan, loss: 3 trades."
- Under the grid, in `meta`, `muted`: **"Rows are your process. Columns are the result after costs. Only the rows are up to you."**

**Summary line.** In `meta`, `muted`: **"Summary after 20 closed trades. 10 to go."** When a summary is ready and unopened, a `Note` panel takes its place: title **"20 trades closed"**, body **"See which checks you kept and which you broke."**, Primary button **"Open summary"**. Once opened, it becomes a Row **"Last 20 trades"** with end text "Trades 1 to 20".

**Trades list.** Newest first. Each row, whole row tappable:

1. Coin logo 32 dp; **"SOL · 15 Dec, 14:05"** in `bodyStrong` (the time the order was placed, the user's time).
2. The process label with its icon, in `note`: `circle-check` in `up` and **"Followed the plan"**, or `triangle-alert` in `warn` and **"Broke the plan"**, or `circle-minus` in `muted` and **"No plan at the time"**. The text is `ink`.
3. The result in `note`, `ink2`: **"Result: +$4.20 after costs"**, **"Result: −$6.10 after costs"**, or the state: **"Waiting to fill"**, **"Open"**, **"Cancelled before it filled"**. The result is ink in both directions.

Foot of the list, in `meta`, `muted`: **"Kept on this phone. Paper trades are virtual."**

**What counts.**

| Trade | In the score and the grid | In "Today" |
|---|---|---|
| Closed, placed with a plan | Yes | Yes, on the day it was placed |
| Open or waiting, placed with a plan | No, until it closes. Its process label already shows | Yes |
| Cancelled before it filled | No | No |
| Placed with no plan saved (or with the paywall closed) | No. If any exist, one line under the grid: **"3 trades were placed without a plan. They are not counted."** | No |

**Empty states.**

- No plan: (b).7.
- A plan, no trades: the Rows "My plan" and "Today" ("0 of 3 trades"), then **"No trades in your diary yet."** in `bodyStrong`, **"Place a paper trade from any signal. It is checked against your plan and written here."** in `body`, `muted`, and a Primary button **"Browse signals"** to Discover. No score, no grid.
- The diary cannot be read from the phone: an error Banner, title **"Could not read your diary"**, body **"Nothing was deleted. Close the app and open it again."**

### (d).2 One diary entry

Stack header "Diary entry".

```
┌──────────────────────────────────────────┐
│ ‹  Diary entry                           │
├──────────────────────────────────────────┤
│ (S) SOL paper trade                      │  claim
│ Placed 15 Dec 2026, 14:05 · $500.00      │  meta, muted
│                                          │
│ ┌──────────────────────────────────────┐ │  Note panel
│ │ A good trade that lost               │ │
│ │ You followed your plan. The loss is  │ │
│ │ one result. The plan is what you can │ │
│ │ repeat.                              │ │
│ └──────────────────────────────────────┘ │
│ Process           ✓ Followed the plan    │  key and value rows
│ Result            −$6.10 after costs     │
│                                          │
│ Why this trade                           │  SectionHead
│ "Breakout held on the retest."           │  body
│                                          │
│ Checks at entry                          │  SectionHead
│ ✓ Size                                   │
│   $500.00, within your $500.00 ...       │
│ ✓ Loss at the stop ...                   │
│ ✓ Trades today ...                       │
│ ✓ My hours ...                           │
│ ✓ Rule 1: I enter only after the ...     │
│ ✓ Rule 2: I do not add to a losing ...   │
│ Checked against version 2 of my plan.  › │  Row
│                                          │
│ The trade                                │  SectionHead
│ Filled             15 Dec, 15:00         │
│ Entry              $182.40               │
│ Stop / target      $179.66 / $187.87     │
│ Closed             15 Dec, 19:00, stop   │
│ Exit               $179.61               │
│ Fees               $1.00                 │
│ Result after costs −$6.10                │
│                                          │
│ The signal                               │  SectionHead
│ SOL · <rule name>                      › │  Row, opens the signal
│ ◷ <the signal's grade line, as built>    │  GradeLine
│ Historical research, not financial       │  the full notice, as built
│ advice. Past results don't guarantee ... │
└──────────────────────────────────────────┘
```

**Top.** Coin logo, **"SOL paper trade"** in `claim`. Under it in `meta`, `muted`: **"Placed 15 Dec 2026, 14:05 · $500.00"**.

**The Note panel** appears once the trade is closed. The same mint panel and the same green title in all four cases: nothing in its look tells a profit from a loss or a kept plan from a broken one. The words do that.

| Process | Result | Title | Body |
|---|---|---|---|
| Followed | Profit | "A good trade" | "You followed your plan. The profit is one result. The plan is what you can repeat." |
| Followed | Loss | "A good trade that lost" | "You followed your plan. The loss is one result. The plan is what you can repeat." |
| Broke | Profit | "A broken plan that paid" | "You broke your plan: size, my hours. The profit does not change that. The same decision can lose next time." |
| Broke | Loss | "A broken plan" | "You broke your plan: size, my hours. Look at the check, not at the size of the loss." |

While the trade is open or waiting there is no panel; in its place one line in `note`, `ink2`: **"Followed the plan. The result is not in yet, and it will not change this."** or **"Broke the plan: size, my hours. The result is not in yet, and it will not change this."** For a trade with no plan: **"Placed without a plan, so there is nothing to check it against."**

**Process and Result** are two key and value rows, never joined into one sentence or one badge. Process: the label with its icon. Result: **"+$4.20 after costs"**, **"−$6.10 after costs"**, **"Open"**, **"Waiting to fill"**, **"Cancelled before it filled"**. Result text is `ink`.

**Why this trade.** The reason exactly as typed, in quotation marks, in `body`. It cannot be edited after the order is placed: the entry records what was known at entry.

**Checks at entry.** The four rows of (c).3 with the sentences as they were at the tap, then one row per rule: `circle-check` and **"Rule 1: I enter only after the hourly candle closes."** for a ticked rule, `triangle-alert` and the same text for an unticked one (accessible label "Not ticked. Rule 1 …"). Under them a Row **"Checked against version 2 of my plan."** that opens that version read-only (**[L]**: without the versions screen it is plain text in `meta`, `muted`).

For a trade confirmed through "This breaks my plan", one line above the rows in `meta`, `muted`: **"You confirmed "This breaks my plan" before placing it."**

**The trade.** Key and value rows, figures straight from the paper engine, no new arithmetic: "Filled", "Entry", "Stop / target", "Closed" (the time and one of **"stop"**, **"target"**, **"time limit"**, **"closed by you"**), "Exit", "Fees", "Result after costs". Rows without a value yet are left out.

**The signal.** A Row naming the signal as Discover names it, opening the signal screen; under it the signal's grade line and the full notice, both as the built components show them, unchanged. A diary entry never shows a signal without them.

### (d).3 The 20-trade summary

Made when the 20th, 40th, 60th closed trade with a plan closes. Counted on the phone. Stack header "Last 20 trades".

```
┌──────────────────────────────────────────┐
│ ‹  Last 20 trades                        │
├──────────────────────────────────────────┤
│ Trades 1 to 20                           │  claim
│ 2 Dec to 15 Dec 2026                     │  meta, muted
│                                          │
│ 16 of 20                                 │  figure
│ followed the plan.                       │  note
│                                          │
│ [ the four cells, for these 20 ]         │
│                                          │
│ Checks you broke                         │  SectionHead
│ My hours                        3 times  │
│ Size                            2 times  │
│ Rule 2: I do not add to a      2 times   │
│ losing trade.                            │
│                                          │
│ Limits that held                         │  SectionHead
│ Daily limit reached             4 days   │
│ Orders stopped by a hard limit  2 times  │
│                                          │
│ Result of the 20                         │  SectionHead
│ −$12.40 after costs                      │  bodyStrong
│ Twenty trades are too few to show        │  meta, muted
│ whether a setup works.                   │
│                                          │
│ Counted from your diary. Nothing here    │  meta, muted
│ is an estimate.                          │
└──────────────────────────────────────────┘
```

- **"Checks you broke"**: one key and value row per check broken at least once in these 20, most often first; ties in the order Size, My hours, then rules by number. Value **"1 time"** or **"3 times"**. One trade can add to several rows. If none: **"No check was broken in these 20 trades."** in `body`, and no list.
- **"Limits that held"** **[L]**: "Daily limit reached", the number of days in this span on which the trades placed equalled the day's limit. "Orders stopped by a hard limit" needs a counter that rises once per signal on which the card showed a hard-limit Banner; if that is not stored, leave that row out and keep the first.
- **"Result of the 20"** comes last and small on purpose. `ink` in both directions.
- Earlier summaries **[L]**: at the foot, Rows "Trades 1 to 20", "Trades 21 to 40", newest first.

---

## (e) The paywall and the payment

Founder's facts (2026-12-15): 12 US dollars a month, paid as 12 USDC on Solana to tradefolio.fi; 30 days per payment; no automatic renewal. Payments are live in today's build. Facts each screen must show: `docs/tasks/T-PD-04.md`, criteria 4 and 5.

**The price, the token and the recipient are never typed into the app.** Below, `{price}` is the amount from the backend's payment instructions written as "12 USDC", `{to}` is the recipient shortened to four and four characters ("9aBc…4xYz"), `{until}` is the entitlement's end date from the backend ("14 Jan 2027"), and `{sig}` is the transaction signature shortened to six and six.

Refunds are not mentioned anywhere: there is no founder decision on them (open question 1 in section (i)).

### (e).1 What a non-subscriber sees

With `EXPO_PUBLIC_DIARY_PAYWALL` on and no active entitlement, the Diary tab and My plan show this in place of their content. The tab itself always shows. The order card shows no check and works as it does without a plan; the one-time offer of (c).7 opens the Diary tab.

```
┌──────────────────────────────────────────┐
│ Diary                                    │  AppBar
├──────────────────────────────────────────┤
│ A plan you are held to                   │  lead
│ 12 USDC buys 30 days of your trading     │  body
│ plan, a check before every paper trade,  │
│ and a diary that judges each trade by    │
│ whether you followed the plan.           │
│                                          │
│ ✎ My plan                                │  noteStrong + note
│   Your size, stop, daily limit, hours    │
│   and rules, written once.               │
│ ✓ The check                              │
│   Every paper order is checked against   │
│   it. Two limits cannot be overridden.   │
│ ▤ The diary                              │
│   Each trade labelled twice: did you     │
│   follow the plan, and what was the      │
│   result.                                │
│                                          │
│ 12 USDC for 30 days                      │  figureSmall
│ Paid on Solana from your wallet. No      │  note, ink2
│ automatic renewal: nothing is taken      │
│ again unless you pay again.              │
│                                          │
│ [          Pay 12 USDC            ]      │  Primary
│ It does not make a trade profitable. It  │  meta, muted, centred
│ shows whether you kept your own plan.    │
│                                          │
│ Free, with or without this: signals and  │  meta, muted
│ their evidence, history challenges and   │
│ paper trading.                           │
└──────────────────────────────────────────┘
```

| Element | Copy |
|---|---|
| Heading (`lead`) | "A plan you are held to" |
| **The one sentence** (`body`) | "{price} buys 30 days of your trading plan, a check before every paper trade, and a diary that judges each trade by whether you followed the plan." |
| Line 1, icon `notebook-pen` | "My plan" / "Your size, stop, daily limit, hours and rules, written once." |
| Line 2, icon `circle-check` | "The check" / "Every paper order is checked against it. Two limits cannot be overridden." |
| Line 3, icon `receipt` | "The diary" / "Each trade labelled twice: did you follow the plan, and what was the result." |
| Price (`figureSmall`) | "{price} for 30 days" |
| Under it (`note`, `ink2`) | "Paid on Solana from your wallet. No automatic renewal: nothing is taken again unless you pay again." |
| Button (Primary) | "Pay {price}" opens the pay screen |
| Under the button (`meta`, `muted`, centred) | "It does not make a trade profitable. It shows whether you kept your own plan." |
| Last line (`meta`, `muted`) | "Free, with or without this: signals and their evidence, history challenges and paper trading." |

The three icons are `ink`. No "premium", "pro", crown, lock icon, countdown, discount, "most popular" or testimonial. One price, one button.

**Variants of the same screen**

| When | What changes |
|---|---|
| Not signed in | The button is Primary **"Sign in with wallet"**, and under it the usual sentence, whole, as `V020_COPY_CHANGES.md` row A1 now words it: "Signing in moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." Above the button, in `note`, `ink2`: **"Access goes with the wallet that pays, so sign in first."** If the price cannot be read before sign-in, the one sentence starts **"A payment in USDC buys 30 days of …"** and the price block is left out (open question 3). |
| The price is loading | A `Skeleton` in place of the price block; the button is disabled |
| The price cannot be read | Error Banner, title **"Could not load the price"**, body **"Check your connection. Nothing was charged."**, Text button **"Try again"**. No pay button |
| The backend says payments are not open | In place of the button, neutral text on the page (a neutral `Notice`, `info` icon): title **"Payment is not open yet"**, body **"You cannot pay in this build, and nothing here takes money."** The rest of the screen stays |
| The 30 days have ended | Above the heading, in `note`, `ink`: **"Your 30 days ended on {until}. Your plan and diary are still on this phone and open again when you pay."** |
| Access cannot be checked (no connection) and none is remembered | Error Banner, title **"Could not check your access"**, body **"Check your connection."**, Text button **"Try again"**. The last answer from the backend is remembered with its end date, so a paid user who is offline keeps access until that date **[M]** |
| A payment was sent and is not confirmed | The screen of (e).4 state 5 shows instead of the paywall, every time, until it is settled. It has no pay button |

### (e).2 The pay screen

Stack header "Pay for 30 days". Route `diary/pay`. Everything on it comes from the backend's payment instructions and the wallet.

```
┌──────────────────────────────────────────┐
│ ‹  Pay for 30 days                       │
├──────────────────────────────────────────┤
│ 12 USDC                                  │  figure
│ One payment. 30 days. No automatic       │  note, ink2
│ renewal.                                 │
│                                          │
│ You get      My plan, the check and the  │  key and value rows
│              diary for 30 days           │
│ To           tradefolio.fi · 9aBc…4xYz   │
│ From         Your wallet · 7xKX…9fGh     │
│ Network      Solana                      │
│ Network fee  Set by Solana, paid in SOL  │
│ Renewal      None                        │
│ Your USDC    25.40 USDC                  │
│                                          │
│ You approve this one payment in your     │  note
│ wallet. The app cannot take anything     │
│ else, and tradefolio.fi never asks for   │
│ a seed phrase.                           │
│ Access starts when Solana has made the   │  meta, muted
│ payment final and lasts 30 days. It      │
│ goes with this wallet. Your plan and     │
│ diary stay on this phone.                │
│                                          │
│ [          Pay 12 USDC            ]      │  Primary
└──────────────────────────────────────────┘
```

| Row | Value |
|---|---|
| Figure | "{price}" |
| Under it | "One payment. 30 days. No automatic renewal." |
| You get | "My plan, the check and the diary for 30 days" |
| To | "tradefolio.fi · {to}" (tap copies the full address; a Banner says "Address copied") |
| From | "Your wallet · 7xKX…9fGh" |
| Network | "Solana" (if the app is not on mainnet, the cluster's name as the app already shows it) |
| Network fee | "Set by Solana, paid in SOL" |
| Renewal | "None" |
| Your USDC | "25.40 USDC", or a `Skeleton` while it loads |

Sentences: **"You approve this one payment in your wallet. The app cannot take anything else, and tradefolio.fi never asks for a seed phrase."** and, in `meta`, `muted`: **"Access starts when Solana has made the payment final and lasts 30 days. It goes with this wallet. Your plan and diary stay on this phone."**

Button: Primary **"Pay {price}"**.

### (e).3 When the button is disabled

The reason shows directly above the button as a warning Banner; the text is its title.

| When | Text |
|---|---|
| Too little USDC | "You have 4.20 USDC. This needs {price}." |
| Too little SOL for the fee | "Your wallet has too little SOL for Solana's network fee." |
| Both | Both Banners, USDC first |
| The balance cannot be read | "Could not read your balance. Check your connection." with the Text button "Try again" |
| The instructions from the server do not match what the app accepts (wrong token, a price above the app's ceiling, no reference) | Error Banner, title "Payment stopped", body "The payment details from our server did not match what this app accepts, so nothing was built or sent. Try again later." No pay button |

### (e).4 After the tap: every state

One screen; its middle changes. The app never shows the pay button again once a payment may have been sent.

| # | State | Title (`claim`) | Body | Buttons |
|---|---|---|---|---|
| 1 | Waiting for the wallet | "Approve in your wallet" | "Check that it shows {price} to {to}, then approve." | none; a spinner |
| 2 | The user cancelled or rejected in the wallet | "Payment cancelled" | "Nothing was sent and nothing was charged." | Primary "Try again"; Text "Not now" |
| 3 | The wallet did not answer, or the network failed before anything was sent | "Payment not sent" | "Your wallet did not answer." or "Could not reach Solana. Check your connection." then: "Nothing was sent and nothing was charged." | Primary "Try again" |
| 4 | Sent; waiting for Solana to make it final | "Payment sent" | "Waiting for Solana to make it final. This usually takes under a minute. Nothing more to do." Then a Row: "Transaction" · "{sig}" (tap copies it) | none; a spinner |
| 5 | Sent; the backend has not confirmed it (not final yet, the backend or the network unreachable, or a time-out) | "Sent, not confirmed yet" | "Your payment was sent, but we could not confirm it, so nothing is unlocked yet. **Do not pay again.** Check again in a minute." Then the Row "Transaction" · "{sig}" | Primary "Check again". No pay button |
| 6 | The backend refuses the payment for good | "Payment not accepted" | "We could not accept this payment: {the backend's reason, in its words}. Nothing is unlocked. **Do not pay again.** Keep the transaction signature below." Then the Row "Transaction" · "{sig}" | Secondary "Copy signature"; Text "Check again" |
| 7 | It could not be told whether anything was sent | "Check your wallet first" | "We could not tell whether your wallet sent the payment. Look at its recent activity before you try again. If it shows {price} to {to}, do not pay again." | Secondary "I have checked: nothing was sent" (returns to the pay screen) |
| 8 | Confirmed | "Paid" | "You have My plan, the check and the diary until {until}. Nothing renews by itself." | Primary "Write my plan" (or "Open my diary" if a plan is saved) |

- States 4, 5 and 6 survive closing the app: the signature is kept on the phone, and the Diary tab opens on that state until the backend says active or the user is told it was refused.
- "Check again" only asks the backend about the same signature. It never builds or sends anything.
- State 6 has no one to write to: the app has no support address (open question 2). Until the founder gives one, the screen says only what is true.
- No state uses the words "success", "failed" or "error" as its title, and none shows confetti, a tick animation or a sound.

### (e).5 A subscriber

- **Profile** gains one Row under "About": **"Plan and diary"**, end text **"Until {until}"**. It opens a small screen, stack header "Plan and diary": **"Paid until {until}."** in `bodyStrong`; **"No automatic renewal. Nothing is taken from your wallet when it ends."** in `body`, `muted`; and the last payment's Row "Transaction" · "{sig}". For a non-subscriber the Row's end text is "Not active" and it opens the Diary tab.
- **Three days before the end**, one line at the top of the Diary tab, in `note`, `ink2`: **"Access ends on {until}. Nothing renews by itself."** No button, no badge on the tab, no notification.
- **After the end**: the paywall with the line of (e).1. The plan and the diary are not deleted. Paper trades placed while access is closed are written as "No plan at the time".
- Paying before the end is not offered until the backend says whether an early payment adds 30 days to the end date or starts 30 days from the payment (open question 4).

---

## (f) The capital commitment

Founder's facts: the user picks the amount once and commits it in an on-chain memo transaction. No money is sent to anyone. Solana charges its network fee. The amount can never be changed or reset.

### (f).1 Where

Play, "Paper portfolio", signed in, for a wallet whose paper account has no committed capital. It replaces the portfolio until it is done: a paper order cannot be placed before it. On the order card, the same wallet sees, in place of the button, the Secondary button **"Set my paper capital"**, which opens Play, Paper portfolio.

Accounts that existed before today keep their 10,000 and never see this screen.

### (f).2 The one screen

```
┌──────────────────────────────────────────┐
│ Play                                     │
│ [ Challenges | Paper portfolio ]         │
├──────────────────────────────────────────┤
│ Choose your paper capital, once          │  lead
│ The virtual money your paper trades      │  body, muted
│ start from. After you commit it, it can  │
│ never be changed or reset. A loss stays  │
│ lost, as it would with real money.       │
│                                          │
│ Paper capital                            │
│ ┌──────────────────────────────────────┐ │
│ │ $ 1,000.00                           │ │
│ └──────────────────────────────────────┘ │
│ From $100.00 to $100,000.00.             │  helper
│                                          │
│ What you will approve                    │  SectionHead
│ Money sent    None, to anyone            │  key and value rows
│ Network fee   Solana's own small fee,    │
│               paid in SOL from your      │
│               wallet. None of it goes to │
│               tradefolio.fi              │
│ What it is    A public note on Solana    │
│ Can change    Never                      │
│                                          │
│ The note, word for word                  │  meta, muted
│ ┌──────────────────────────────────────┐ │  paperSunk box, meta
│ │ <the message the backend issued>     │ │
│ └──────────────────────────────────────┘ │
│ Anyone can read it on Solana. It shows   │  meta, muted
│ this wallet's address and the amount.    │
│                                          │
│ [       Commit $1,000.00           ]     │  Primary
│ This cannot be undone.                   │  meta, centred
└──────────────────────────────────────────┘
```

| Element | Copy |
|---|---|
| Heading (`lead`) | "Choose your paper capital, once" |
| Body (`body`, `muted`) | "The virtual money your paper trades start from. After you commit it, it can never be changed or reset. A loss stays lost, as it would with real money. The only way to start over is the kill switch in Profile, which ends this journey and keeps it on the record." (The ASCII above shows the first three sentences; all four are the copy.) |
| Field label | "Paper capital", unit "$", placeholder "0.00" |
| Helper | "From $100.00 to $100,000.00." (the range the backend gives) |
| Text button under the field, only if a plan is saved **[L]** | "Use my plan's capital: $1,000.00" |
| Section heading | "What you will approve" |
| Money sent | "None, to anyone" |
| Network fee | "Solana's own small fee, paid in SOL from your wallet. None of it goes to tradefolio.fi" |
| What it is | "A public note on Solana" |
| Can change | "Never" |
| Above the box (`meta`, `muted`) | "The note, word for word" |
| The box | The commitment message exactly as the backend issued it, selectable. It appears once the amount is valid and the backend has answered; before that the box reads "Enter an amount to see the note." |
| Under the box (`meta`, `muted`) | "Anyone can read it on Solana. It shows this wallet's address and the amount." |
| Button (Primary) | "Commit $1,000.00" (the amount typed) |
| Under the button (`meta`, centred) | "This cannot be undone." |

Field errors: "Enter an amount." / "The least is $100.00." / "The most is $100,000.00." The button is disabled until the amount is valid and the note has loaded.

No second confirmation inside the app: the wallet's own approval is the confirmation, and this screen has already said what it means.

### (f).3 States

| # | State | What shows |
|---|---|---|
| 1 | Too little SOL for the fee | Button disabled. Warning Banner above it: "Your wallet has too little SOL for Solana's network fee." |
| 2 | The note cannot be fetched | Error Banner: title "Could not prepare the note", body "Check your connection. Nothing was written." Text button "Try again" |
| 3 | Waiting for the wallet | The button shows its spinner. Under it: "Approve the note in your wallet. It sends no money." |
| 4 | Cancelled or rejected in the wallet | Warning Banner: title "Not committed", body "You cancelled in your wallet. Nothing was written and your paper capital is not set." The button reads "Commit $1,000.00" again |
| 5 | The wallet did not answer | Warning Banner: title "Not committed", body "Your wallet did not answer. Nothing was written and your paper capital is not set." |
| 6 | The network failed before sending | Warning Banner: title "Not committed", body "Could not reach Solana. Nothing was written and your paper capital is not set." |
| 7 | Sent; waiting for Solana | In place of the button: a spinner and "Written. Waiting for Solana to confirm it." The field is locked |
| 8 | On Solana, but the backend has not recorded it | In place of the button: title "Written, not recorded yet" in `bodyStrong`; "The note is on Solana, but we could not record it yet. Do not commit again."; Row "Transaction" · "{sig}"; Primary "Check again". The field stays locked, including after the app is closed and opened |
| 9 | Solana did not confirm it in time | Warning Banner: title "Not committed", body "Solana did not confirm the note in time, so your paper capital is not set. You paid no fee for it." The button returns. (Use the last sentence only if the code knows the transaction expired; otherwise leave it out) |
| 10 | Recorded | The portfolio opens. At its top, once, a `Note` panel: title "Paper capital committed", body "$1,000.00, on 15 Dec 2026. It cannot be changed or reset." Button "Browse signals" |

### (f).4 The portfolio afterwards

- Under the line "Virtual money. No deposits, payouts or prizes.", in `meta`, `muted`: **"Started from $1,000.00, committed on Solana on 15 Dec 2026."** For an account from before today: **"Started from $10,000.00."**
- The Row **"Reset portfolio"** is gone for every account, accounts from before today included. The only restart is the kill switch in Profile ((j)). In its place under "About paper trades", one line in `meta`, `muted`: **"To start over, use the kill switch in Profile. It ends this journey and keeps it on the record."**
- The journey number shows above the equity ((j).4).
- Under "About paper trades", a Row **"My capital commitment"** **[L]**: the amount, the date, the note word for word, and the Row "Transaction" · "{sig}" (tap copies it).

### (f).5 Signed out

The signed-out paper screen of `SIMPLE_CHANGES.md` 3.3 stays as it is, with one sentence added after "Paper trades are virtual. No deposits, payouts or prizes.": **"You choose your starting capital once, in a note your wallet writes on Solana; it costs Solana's small network fee and sends no money."**

---

## (j) The kill switch and journeys

Founder's addition (2026-12-15), in the brief's "Paper capital" section. The kill switch is the only way to start over. It ends the current journey, keeps that journey's diary and results as read-only history, and needs a new capital commitment in a new on-chain memo transaction. Journeys are numbered and the number is always shown, so a restart is a recorded decision and never a way to hide a result.

A **journey** is one paper account from its capital commitment to its end. The first is journey 1. An account from before today is journey 1, started from $10,000.00.

Below, `{n}` is the current journey's number and `{n+1}` the next.

### (j).1 The entry in Profile

Signed in, with committed capital (accounts from before today included). A new section between "About" and "This device":

```
│ Paper journey                            │  SectionHead
│ Journey             2, since 15 Dec 2026 │  key and value row
│ Kill switch                            › │  Row, icon `power`
```

- Section heading **"Paper journey"**.
- Key **"Journey"**, value **"{n}, since 15 Dec 2026"**.
- Row **"Kill switch"**, Lucide `power` icon in `ink` (add to the vendored set). No second line, no end text. The label and icon are `ink`, not red: the row is a way in, and the screen behind it does the explaining.
- Signed out, or signed in with no capital committed yet: the section does not show.

Route `profile/kill-switch`.

### (j).2 The explanation and confirmation screen

Stack header "Kill switch".

```
┌──────────────────────────────────────────┐
│ ‹  Kill switch                           │
├──────────────────────────────────────────┤
│ End journey 2 and start again            │  lead
│ This is the only way to restart. It      │  body, muted
│ hides nothing: journey 2 stays on the    │
│ record, and the next one is numbered 3.  │
│                                          │
│ Journey 2 so far                         │  SectionHead
│ Started from      $1,000.00, 15 Dec 2026 │  key and value rows
│ Equity now        $874.20                │
│ Closed trades     14                     │
│ Followed the plan 11 of 14               │
│                                          │
│ What happens                             │  SectionHead
│ 1  Journey 2 ends. Any paper order that  │  numbered, body
│    is open or waiting is closed.         │
│ 2  Its diary and final figures are kept  │
│    as history. You can read them. You    │
│    cannot change or delete them.         │
│ 3  You choose a new paper capital and    │
│    commit it in a new note on Solana.    │
│    It sends no money. Solana charges its │
│    small network fee.                    │
│ 4  Journey 3 begins. Its number shows on │
│    your portfolio and your diary.        │
│                                          │
│ What does not change                     │  SectionHead
│ Your plan, your access to the plan and   │  note, ink2
│ diary, and today's trade count. A new    │
│ journey does not give you more trades    │
│ today.                                   │
│                                          │
│ Journey 2 keeps running until the new    │  meta, muted
│ note is confirmed on Solana. If you      │
│ cancel in your wallet, nothing changes.  │
│                                          │
│ [ ] I understand that journey 2 ends     │  checkbox row
│     and cannot be reopened.              │
│ [          End journey 2           ]     │  Destructive
│ Next: choose the capital for journey 3.  │  meta, centred
└──────────────────────────────────────────┘
```

| Element | Copy |
|---|---|
| Heading (`lead`) | "End journey {n} and start again" |
| Body (`body`, `muted`) | "This is the only way to restart. It hides nothing: journey {n} stays on the record, and the next one is numbered {n+1}." |
| Section "Journey {n} so far" | Key and value rows: **"Started from"** · "$1,000.00, 15 Dec 2026"; **"Equity now"** · "$874.20"; **"Closed trades"** · "14"; **"Followed the plan"** · "11 of 14". Figures from the paper account and the diary, with no new arithmetic and no colour. "Followed the plan" is left out if the diary holds no closed trade with a plan (or access to the diary is closed) |
| Section "What happens" | Four numbered lines (a real sequence): **1** "Journey {n} ends. Any paper order that is open or waiting is closed." **2** "Its diary and final figures are kept as history. You can read them. You cannot change or delete them." **3** "You choose a new paper capital and commit it in a new note on Solana. It sends no money. Solana charges its small network fee." **4** "Journey {n+1} begins. Its number shows on your portfolio and your diary." |
| Section "What does not change" (`note`, `ink2`) | "Your plan, your access to the plan and diary, and today's trade count. A new journey does not give you more trades today." |
| Line (`meta`, `muted`) | "Journey {n} keeps running until the new note is confirmed on Solana. If you cancel in your wallet, nothing changes." |
| Checkbox row, unticked at first | "I understand that journey {n} ends and cannot be reopened." |
| Button (Destructive), disabled until the box is ticked | "End journey {n}" |
| Under the button (`meta`, centred) | "Next: choose the capital for journey {n+1}." |

The explicit confirmation is the tick plus the button. Nothing ends at this tap: it opens the commitment screen of (j).3. The journey ends only when the wallet has approved the new note and Solana has confirmed it.

No red panel, warning triangle or alarm wording on this screen, and nothing that praises or blames the restart. It is a decision, stated with its consequences.

**Today's trade count carries over [M].** "Trades today" ((c).3 row 3) counts paper orders placed since midnight in every journey, so the kill switch is not a way round the daily limit.

**When the screen cannot proceed**

| When | What shows |
|---|---|
| An order is waiting to be confirmed (the app could not tell whether it was placed) | The button is disabled. Warning Banner above the checkbox: title "An order is waiting to be confirmed", body "Check it in Play first. Then come back." |
| The account cannot be read | Error Banner: title "Could not read your paper account", body "Check your connection. Nothing was changed." Text button "Try again". No checkbox, no button |

### (j).3 The commitment for the next journey

The screen of (f).2 and the states of (f).3, opened from the kill switch as a stack screen (header "Journey {n+1}"), with these differences only:

| Element | For the first journey ((f).2) | From the kill switch |
|---|---|---|
| Heading | "Choose your paper capital, once" | "Choose your paper capital for journey {n+1}" |
| Body | as (f).2 | "The virtual money journey {n+1} starts from. After you commit it, it cannot be changed. Journey {n} ends when this note is confirmed." |
| The note | the backend's message | the backend's message, which names journey {n+1} and says it ends journey {n} |
| Button | "Commit $1,000.00" | "End journey {n} and commit $1,000.00" |
| Under the button | "This cannot be undone." | "This cannot be undone." |
| States 4, 5, 6 and 9 (not committed) | "… your paper capital is not set." | The body ends instead: "… Nothing was written. Journey {n} continues." |
| State 8 (written, not recorded) | as (f).3 | "The note is on Solana, but we could not record it yet. Do not commit again. Journey {n} stays open until it is recorded." |
| State 10 (recorded) | panel "Paper capital committed" | The portfolio opens. `Note` panel, once: title "Journey {n+1} started", body "$1,000.00, committed on 15 Dec 2026. Journey {n} is in your history." Button "Browse signals" |

Leaving the commitment screen before approving (back, or closing the app) changes nothing: journey {n} continues, and the kill switch screen starts again with its box unticked.

### (j).4 Where the journey number appears

The number shows from journey 1, not only after a restart.

| Place | How |
|---|---|
| Play, Paper portfolio **[M]** | The line above the equity, "Virtual equity", becomes **"Journey {n} · virtual equity"**. The line of (f).4 becomes **"Journey {n} started from $1,000.00, committed on Solana on 15 Dec 2026."** |
| Diary tab **[M]** | **"Journey {n}"** in `meta`, `muted`, in the AppBar's right slot, on every state of the tab that has a plan. The score, the four cells, the trades list and the 20-trade count cover the current journey only |
| One diary entry **[M]** | The line under the title becomes **"Journey {n} · Placed 15 Dec 2026, 14:05 · $500.00"** |
| The 20-trade summary **[M]** | The title becomes **"Journey {n}, trades 1 to 20"**. Trade numbers start again at 1 in each journey |
| The commitment screen and the note | In the heading from journey 2 on, and in the note's own words |
| The panel after committing | "Journey {n+1} started" (first journey: title "Journey 1 started", body "$1,000.00, committed on 15 Dec 2026. It cannot be changed or reset.") |
| Profile | The key and value row "Journey" of (j).1 |
| Order card, after an order is placed **[L]** | "In your diary as: Followed the plan." becomes "In your diary for journey {n} as: Followed the plan." |
| Earlier journeys | Below |

### (j).5 Earlier journeys, read-only

At the foot of the Diary tab, once a journey has ended, a Row **"Earlier journeys"**, end text the count ("1"). Stack header "Earlier journeys". Route `diary/journeys`.

Each ended journey is one block, newest first:

```
│ Journey 2                                │  bodyStrong
│ 15 Dec 2026 to 9 Jan 2027. Ended by the  │  meta, muted
│ kill switch.                             │
│ Started from       $1,000.00             │  key and value rows
│ Ended at           $874.20               │
│ Closed trades      14                    │
│ Followed the plan  11 of 14              │
│ Open its diary                         › │  Row
```

- "Started from", "Ended at" and "Closed trades" are the backend's final figures for that journey. "Followed the plan" is counted from the diary on this phone and is left out if that journey's entries are not on this phone.
- "Ended at" is `ink` whether it is above or below the start. No sign, arrow or colour compares them.
- **"Open its diary"** opens the Diary layout of (d).1 for that journey, read-only: no "My plan" Row, no "Today" Row, and at the top neutral text on the page (a neutral `Notice`, `info` icon): title **"Journey 2 ended on 9 Jan 2027"**, body **"This is history. It cannot be changed or deleted."** Its entries open as (d).2, read-only as every entry already is.
- If that journey's entries are not on this phone, the Row is replaced by, in `meta`, `muted`: **"This journey's diary is not on this phone."**
- With the paywall on and no access, "Earlier journeys" is behind the paywall with the rest of the Diary tab. The backend's final figures are paper data, which is free, so they also show in Play, Paper portfolio, under "About paper trades", as a Row **"Earlier journeys"** opening the same blocks without the diary Row **[L]**.

### (j).6 What this changes elsewhere in this document

- (f).2: the body's second sentence now names the kill switch (changed there).
- (f).4: "Reset portfolio" is gone; the kill switch in Profile is the only restart (changed there).
- (b).8: the "Clear data" alert says what stays with the wallet (changed there). See open question 9.

---

## (g) The eight paradoxes: what serves each, and where today's build falls short

| # | Paradox | What serves it today | Where today's build does not serve it |
|---|---|---|---|
| 1 | Being wrong: cut losses by default; one result is noise | Every paper order carries the signal's stop, and it cannot be moved or removed. "Loss at the stop" is a hard limit ((c).3 row 2). The entry panel says "The loss is one result" ((d).2). Committed capital cannot be reset, so a loss stays ((f)). The only restart is the kill switch, which numbers the new journey and keeps the ended one readable ((j)) | The stop is the signal's, not the plan's: a plan that says 1.0% is traded with the signal's 1.5%. Closing a trade by hand is recorded ("closed by you") but not judged |
| 2 | Effort: trade less; a daily limit that holds | "Most trades in a day" is a hard limit with no override ((c).5). A looser limit starts tomorrow ((b).6). At the limit the diary says "Done for today" without amber or red ((d).1) | One paper position at a time already caps activity, so the limit is rarely reached in paper. Nothing limits real trades made elsewhere |
| 3 | Success: profit and loss are noise; consistent testing is the signal | The process score is the screen's main figure; the result sits small and last ((d).1, (d).3). Profit and loss look the same in the grid and the list. "Twenty trades are too few to show whether a setup works." | The diary does not test the user's setup: paper trades can start only from the app's signals, and no figure says whether the plan's own rules have an edge |
| 4 | Process over outcome | Process and Result are two separate labels on every entry; the process label is fixed at entry and shows before the result exists; four titles ("A good trade that lost", "A broken plan that paid") ((d).2) | "Followed the plan" means the checks passed and the user ticked their rules. The app cannot verify a ticked rule. The model coach that would judge the reasoning is later |
| 5 | Learning by experience: every trade a data point; objective feedback | Every paper trade gets an entry with its checks, reason and plan version; the four cells; the 20-trade count of broken checks ((d).3) | Feedback is counts only. The reason line is stored and never analysed. Nothing after the close asks what the trader learned. Exchange trades are not imported |
| 6 | Knowledge and complexity | The check is four rows and the user's own rules, up to 10, with the line "Fewer is easier to keep." The paywall sells no extra indicators | The app does not show whether a rule improves anything on unseen data. Discover still lists every rule and coin pair |
| 7 | Historical probability: an edge is a hypothesis to verify live | Signals keep their grade and the notice, including on each diary entry ((d).2). The diary collects the user's own live paper results beside them | No screen compares a signal's historical share with what the user's paper trades did on that signal. Data is hourly, not the 15 minutes a scalper uses |
| 8 | Discipline: decide before the emotional moment | The plan is written before any trade; the check runs at the order; breaking it needs the words "This breaks my plan" and an alert whose default is "Go back"; hard limits have no override and cannot be loosened for today ((b).6, (c).5) | If (b).6 is not built, a hard limit can be raised and used at once. Limits bind paper orders only |

---

## (h) Later, one line each

- **15-minute timeframe.** Data, rules, research and paper fills are hourly today; trading hours in the plan are whole hours for the same reason.
- **The model coach.** A written judgement of each trade's decision from what was known at entry; today's feedback is counted, never written.
- **Exchange import.** Real trades are not read from any exchange; the diary holds paper trades only.

Also not in this design: more than one trading window per coin; a stop and target on the paper order taken from the plan; notes added after a trade closes; moving the plan and diary to another phone.

---

## (i) Open questions

For A0 and the founder. None blocks the build; each names what the copy does meanwhile.

| # | Question | Meanwhile |
|---|---|---|
| 1 | **Refunds.** Is there a refund policy, or are payments final? | Refunds are not mentioned on any screen |
| 2 | **Who does a payer write to** when a payment is sent and not accepted ((e).4 state 6)? The app has no support address | The screen says to keep the signature and names no contact |
| 3 | **Can the price be read before sign-in?** The one sentence needs the number | Signed out, the sentence starts "A payment in USDC buys 30 days of …" |
| 4 | **Does paying early add 30 days to the end date**, or start 30 days from the payment? | Paying before the end is not offered |
| 5 | **A new user needs SOL to paper trade at all**: the commitment costs Solana's fee, and paper trading is the free part of the app. Is that intended? | The signed-out screen says so before sign-in ((f).5) |
| 6 | **The three word changes on the order card** ((c).1: "this plan" becomes "this signal") touch existing risk copy | Marked [M]; QAS should see them |
| 7 | **The plan's "Trading capital" and the committed paper capital are two numbers.** The plan's is the user's own money; the paper one is virtual. Should they be forced equal? | They are separate; (f).2 offers the plan's figure as a shortcut |
| 8 | **The fourth tab** changes the three-tab structure of `MOBILE_IA.md` | Decided in (a); `MOBILE_IA.md` is not yet updated |
| 9 | **"Clear data" deletes the diary from the phone**, and the diary lives only on the phone. That is a way to remove a journey's entries, which the kill switch is meant to prevent. The backend keeps each journey's number and final figures | The alert says what is deleted and what stays ((b).8). Keeping the entries would need them stored on the server |
| 10 | **Nothing limits how often the kill switch is used**, or stops it straight after a loss | No waiting time is designed. Each use costs a network fee, raises the number, and leaves the ended journey's figures on show |
| 11 | **How an open paper order is closed when a journey ends** (at which price) is the backend's existing reset rule; I have not read it | The screen says only that open or waiting orders are closed ((j).2 line 1). If they are cancelled without a fill, the Engineering Lead should say so there |
