# T-PD-19: mascot onboarding, the eight paradoxes

Founder request, 2026-12-15 15:18 IST: a first-run onboarding that teaches the eight trading paradoxes (founder's list, `docs/product/DISCIPLINE_BRIEF.md`) with the founder's own mascot, in the manner of a language-learning app's onboarding: mascot with a speech bubble, one idea per screen, a progress bar, one big button.

Owner: EL, `agent/mobile`. Time box: 60 minutes. App only, no backend. Use only our own assets, tokens and fonts. Do not copy another app's artwork, colours, sounds or wording.

## Assets (A0 prepared, founder's image)

- `docs/design/mascot/out/mascot-hero.png` (1024 square, mascot on its own green background)
- `docs/design/mascot/out/mascot-avatar.png` (512 square, head and shoulders)

Copy both to `mobile/assets/mascot/`. The mascot has no transparent version: show the hero inside a rounded square (radius 32) and the avatar inside a circle, so the green background reads as a deliberate frame. Mascot's name in copy: **Folio** (founder may change it; keep it in one constant).

## Flow

Route `/welcome`, shown once on first launch before the tabs (flag in the existing device store, e.g. `onboarding.v1.done`). "Skip" in the top right on every screen. Replay from Profile: a row "The 8 paradoxes" under About. Works signed out. No network.

Layout of every screen:
- Top: back arrow, progress bar (10 steps), Skip.
- Mascot + speech bubble. Screens 1 and 10: hero image centred, bubble above it. Screens 2 to 9: avatar left (96 dp circle), bubble right, question below.
- Bottom, pinned: one primary button.
- Motion: mascot bobs gently (translateY 4 dp, 1.6 s loop); bubble fades and rises in 180 ms; choice card scales to 0.98 on press. All off with reduced motion.
- Accessibility: bubble text is the screen's heading; choices are radio buttons; 48 dp targets; font scale 1.3 must not clip (scroll the middle, keep the button pinned).

Screens 2 to 9 are a two-choice question. The user taps a choice, the button becomes "Check". After Check: the right choice gets a green tick, the other a neutral outline (never red, never "wrong"), the bubble changes to Folio's answer, and the button becomes "Continue". Any choice lets the user continue. Nothing is scored or stored.

## Copy (exact)

**1. Welcome** (hero)
Bubble: "Hi, I'm Folio! Before we trade, let me show you 8 things that feel backwards. They take two minutes."
Button: "Let's go"

**2. Being wrong**
Bubble: "Your trade hits the stop you planned. What do you do?"
Choices: "Take the planned loss" ✓ · "Move the stop and hope"
Answer: "Take it. Being wrong is part of the job. One result is noise. Your system is the signal."

**3. Effort**
Bubble: "You want to trade better. What helps more?"
Choices: "Decide my rules, then step away" ✓ · "Watch the chart all day"
Answer: "More screen time is not more skill. Set the plan, then let it work. A free mind sticks to its plan."

**4. Success**
Bubble: "You won three trades in a row. What does that prove?"
Choices: "Not much yet" ✓ · "My setup works"
Answer: "Wins and losses are noise. Testing the same setup again and again is the signal."

**5. Process over outcome**
Bubble: "Which trade would you rather have?"
Choices: "Followed my plan, lost" ✓ · "Broke my plan, won"
Answer: "The first one. I grade one thing: did you follow your plan? A lucky win teaches a bad habit."

**6. Learning by experience**
Bubble: "A trade just closed at a loss. What is it?"
Choices: "A data point" ✓ · "A failure"
Answer: "A data point. Your diary keeps every one, so you learn from the record and not from the mood."

**7. Knowledge and complexity**
Bubble: "Your chart has two indicators. Should you add five more?"
Choices: "Only if it improves my decisions" ✓ · "Yes, more is safer"
Answer: "More information helps only when it improves your next decision. Here you get plain rules, tested on history."

**8. Historical probability**
Bubble: "A rule worked last year. Will it work next month?"
Choices: "Nobody knows. Keep testing" ✓ · "Yes, history repeats"
Answer: "Markets change. An edge is a guess you keep checking. That is why I show past results as a record, not a promise."

**9. Discipline**
Bubble: "When is the best time to decide your stop and size?"
Choices: "Before the trade, while calm" ✓ · "During the trade"
Answer: "Before. Willpower runs out. Write your limits once and I hold you to them."

**10. Ready** (hero)
Bubble: "That's all 8! You start with paper money, so mistakes cost nothing real."
Small print under the bubble: "Paper trading uses virtual money. Historical research, not financial advice."
Button: "Start"
→ marks onboarding done and goes to Discover.

## Rules

No profit or accuracy promise anywhere. No "you will win". No red failure states, no streaks, no points. No refund sentence. Keep every string in one file (`features/onboarding/copy.ts`) with a test that pins the ten bubbles and the small print.

## Done means

tsc 0, lint 0, vitest 0 with counts; screenshots of screens 1, 2 (before and after Check), 5 and 10 at 360 dp and at font scale 1.3 in `docs/design/evidence/app-onboarding/`; one line back to A0 with the head commit.
