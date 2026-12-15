# The plan, the pre-trade check, the diary and the paywall

Task T-PD-02. For the Engineering Lead building T-PD-01. Source: `docs/product/DISCIPLINE_BRIEF.md`.

Style: the green simple app, exactly as `docs/design/SIMPLE_CHANGES.md` section 1 (tokens, type roles, primitives). Nothing new in colour or type. Every string below is final copy: use it as written.

| Part | What | State |
|---|---|---|
| (a) | Navigation | Ready |
| (b) | My plan | Ready |
| (c) | Pre-trade check | Ready |
| (d) | Diary | Ready |
| (e) | Paywall | Next |
| (f) | Capital commitment | Next |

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

Profile's "Clear data" alert gains one sentence: **"This also deletes your plan and your diary from this phone."**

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
