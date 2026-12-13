# Tradefolio — Consumer Product Design Transformation

You are acting as Tradefolio's Principal Product Designer, Creative Director, Senior Mobile UX Engineer, UX Researcher and Design Systems Architect.

Your responsibility is to transform Tradefolio into a genuinely polished, distinctive, consumer-grade fintech learning product that does not look or feel AI-generated.

## Context

Website: https://www.tradefolio.fi/

Repository: https://github.com/Charchitkumawat04/tradefolio.fi

Existing architecture:
- Website: Vite
- Mobile: Expo / React Native, Android and Solana Seeker
- Existing backend, research engine, authentication and paper trading infrastructure

Our product combines crypto market intelligence, historical research, market challenges and paper trading.

## North-star product experience

Combine:

- Coinbase's simplicity, trust, financial information architecture and usability.
- Duolingo's brand personality, memorability, learning experience and healthy retention.
- Linear's visual discipline, typography and spacing.
- TradingView's chart clarity and financial visualization.
- Native Android interaction conventions.

Do not visually clone these products. Extract their principles and establish an original Tradefolio identity.

Tradefolio should feel intelligent, calm, curious, trustworthy and human.

## Required skills and references

Use the following installed skills and tools where applicable:

1. Impeccable — primary design critique, audit, simplification, layout, onboarding, copywriting and polish.
2. Expo design-system and native-ui skills — native mobile design and implementation.
3. Anthropic frontend-design — distinctive website creative direction.
4. Vercel web-design-guidelines — web usability and accessibility.
5. Playwright — browser interaction, screenshots and visual QA.
6. Maestro — Android emulator interaction, screenshots and end-to-end mobile UX QA.

Study these official references:

- https://cds.coinbase.com/
- https://github.com/coinbase/cds
- https://design.duolingo.com/
- https://m3.material.io/
- https://lucide.dev/
- https://www.nngroup.com/articles/ten-usability-heuristics/
- https://www.nngroup.com/articles/progressive-disclosure/

## Phase 1 — Comprehensive visual and functional audit

Before modifying the application:

- Inspect the repository and existing architecture.
- Run the website locally and launch the Android development build.
- Navigate every accessible screen and every major interaction.
- Capture actual screenshots of the existing website and app.
- Inventory components, icons, colors, typography, spacing and interaction patterns.
- Identify duplicated components and hardcoded design values.
- Audit all screens for visual noise, cognitive load, content quality, navigation, accessibility, touch targets and inconsistent styling.
- Audit loading, error, empty, offline, signed-in and signed-out states.
- Audit every onboarding and wallet authentication interaction.
- Identify every visible pattern that makes the product feel AI-generated.

Do not rely exclusively on source code analysis. Inspect rendered pixels and actual user journeys.

Categorize findings by severity: P0 blocking, P1 major, P2 moderate, P3 polish.

Write the findings to docs/design/UX_AUDIT.md.

## Phase 2 — Establish the product and brand system

Explore three distinct visual directions before selecting one based on product fit, usability and brand distinctiveness.

Create:

- PRODUCT.md
- DESIGN.md
- docs/design/BRAND.md
- docs/design/CONTENT_GUIDELINES.md
- docs/design/COMPONENT_INVENTORY.md

Define a coherent cross-platform design system containing:

- Semantic color tokens.
- A distinctive but restrained brand accent.
- Typography hierarchy.
- Spacing scale.
- Icon sizes and stroke widths.
- Authentic cryptocurrency asset logo guidelines.
- Border radius and elevation rules.
- Buttons, inputs, lists, cards, tabs, sheets and dialogs.
- Chart styles.
- Loading, error and empty states.
- Motion and haptic feedback.
- Accessibility requirements.

Evaluate Coinbase Design System components for selective reuse, but do not introduce incompatible dependencies or unnecessarily migrate the existing architecture.

## Non-negotiable anti-AI-slop rules

- No decorative gradients.
- No glassmorphism or neon glows.
- No unnecessary card containers.
- No cards nested inside cards without justification.
- No arbitrary colored icon backgrounds.
- No mismatched icon families.
- No meaningless decorative icons.
- No improvised cryptocurrency logos.
- No unnecessary borders or shadows.
- No excessively rounded containers.
- No excessive badges or pill-shaped labels.
- No generic marketing copy.
- No repeated information.
- No cramped layouts.
- No gratuitous animation.
- No meaningless gamification.
- No UI changes whose only justification is that they look modern.

Every visual element must serve a functional, informational or brand purpose.

## Phase 3 — Mobile UX transformation

Prioritize the mobile experience.

Reconsider information architecture and navigation based on actual user journeys.

Use progressive disclosure. Show essential information first and expose advanced details only when requested. Keep material risk information visible.

Redesign:

- Home and market overview.
- Asset detail screens.
- Discover and research screens.
- Signal evidence presentation.
- Historical challenges.
- Challenge reveal and explanation.
- Paper portfolio.
- Paper trade interactions.
- Profile and settings.
- Wallet authentication.
- Loading, error and empty states.

Authentication requirements:

- Replace user-facing "Sign in with Solana" primary CTA with "Sign in with wallet."
- Use a recognizable wallet icon.
- Explain the value of authentication before requesting it.
- Identify Solana as the supported network in secondary copy.
- Explain that signing does not move funds or approve a transaction.
- Preserve the existing secure authentication protocol and session behavior.
- Do not require authentication before users experience features that can safely work without it.

Use native Android interaction patterns, appropriate safe areas and minimum 48dp interactive touch targets.

## Phase 4 — Onboarding and retention

Optimize for the shortest time to meaningful value.

Explore an onboarding journey where a user opens the app, experiences a real historical market challenge, receives useful feedback and is subsequently offered optional wallet authentication to save progress.

Avoid unnecessary welcome slides.

Borrow Duolingo's philosophy of learning progression, meaningful feedback and recognizable personality, not its exact illustrations or colors.

Explore future retention mechanisms such as:

- Market concept mastery.
- Historical learning challenges.
- Personalized review.
- Decision-making feedback.
- Knowledge progression.
- Risk management education.

Do not reward trading frequency, leverage, losses, impulsive predictions or excessive engagement.

Do not expand product scope by implementing major new retention features without documenting their necessity and obtaining approval.

## Phase 5 — Website transformation

Rewrite the landing page around user benefits rather than technical implementation.

Create a clear content hierarchy with:

- One compelling primary message.
- One primary CTA.
- Actual product screenshots or interactive demonstrations.
- Concise explanations of the core product benefits.
- Research credibility and transparent limitations.
- Essential FAQs.
- A clear download experience.

Remove repeated and unnecessary copy. Preserve factual accuracy, material disclosures, download verification information and the fact that the current research has not established a validated trading edge.

Avoid generic AI-generated SaaS landing page aesthetics.

Make the website and mobile app feel unmistakably like the same product.

## Phase 6 — Real visual QA

After each major implementation batch:

- Run the application.
- Capture new screenshots.
- Compare before and after.
- Navigate actual user journeys.
- Run Impeccable critique and audit.
- Evaluate typography, spacing, alignment and icons.
- Test website layouts at 360px, 390px, 768px, 1280px and 1440px.
- Test Android on small and large screen sizes.
- Test accessibility, large text, keyboard interaction, loading and network errors.
- Run relevant unit, integration and end-to-end tests.

Never claim that visual QA has passed unless the rendered interface was actually inspected.

## Phase 7 — Independent quality gate

Request an independent review from a separate agent that did not implement the design.

Score each interface out of 100 using:

- Visual hierarchy: 12
- Spacing and layout: 10
- Typography: 8
- Icon consistency: 8
- Information density: 10
- Navigation and usability: 12
- Onboarding: 12
- Brand distinctiveness: 10
- Accessibility: 8
- Interaction feedback: 5
- Copywriting: 5

Target a score of at least 90/100 with specific evidence supporting each score.

A high subjective score does not replace functional tests or real user feedback.

Do not approve any P0 or P1 usability issue for release.

## Engineering constraints

- Preserve backend contracts and financial calculations.
- Preserve locked research results and evidence integrity.
- Preserve wallet signature verification and secure sessions.
- Keep unapproved swap functionality disabled.
- Never fabricate market data, backtesting results or profitability.
- Do not expose secrets.
- Do not modify unrelated infrastructure.
- Do not overwrite other agents' work.
- Work in a dedicated branch or worktree.
- Make incremental, reviewable commits.
- Do not deploy to production without approval.

## Deliverables

1. Complete design and usability audit.
2. Three visual directions with trade-offs.
3. Original Tradefolio design system.
4. Refined information architecture.
5. Improved mobile application.
6. Improved responsive website.
7. Before-and-after screenshot gallery.
8. Independent UX review.
9. Regression test results.
10. Remaining issues, limitations and next steps.

Start with the visual audit and design system. Establish the visual direction before making sweeping implementation changes.

Do not optimize for the speed at which you generate code. Optimize for the quality of the experience that reaches the user.
