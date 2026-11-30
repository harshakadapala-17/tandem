# Tandem: submission answers

Fill the personal fields yourself (candidate ID, registered email, name, hosting link, GitHub link). The five long-form answers are below, ready to paste. **Edit the journey section to reflect your real days and hours before submitting.**

---

## What is your go to market & scaling strategy

**Beachhead: the people eLitmus already reaches.** The 2020-2023 batch cohort is now roughly 24-28, in their first or second job, often relocated to a metro. They have the exact problems Tandem is built for (new city, few social circles, family pressure, limited time). Distribution is free because eLitmus owns the relationship, so CAC is close to zero where Tinder or Hinge would pay for every install.

**The one non-negotiable: fresh consent.** Data people gave eLitmus to get hired cannot simply be reused to market a dating product (purpose limitation under India's DPDP Act, 2023). So the funnel is opt-in only: a banner on the pH result/dashboard page and a single email to the cohort ("Want to try something new from eLitmus? Entirely optional") with a clear, separate consent step. It is slower than blasting a database, but it protects eLitmus's brand, which is the real asset.

**Phases**
1. **Weeks 0-6, closed pilot in 3 cities (Bengaluru, Pune, Hyderabad).** Target ~2,000 opt-in signups. Success is *quality*, not volume: activation (profile completed), matches per active user, and the north-star below. Fix the product with live feedback.
2. **Cold-start rule: open a city only when it has enough women.** The IT workforce skews male, and a lopsided app dies. Waves are invited women-first, referral invites are weighted to balance, and a city "opens" only above a minimum density (e.g. 300 verified women, 300 men). Daily intros are capped at 3, which hides thin supply from users much better than an endless feed would.
3. **Months 2-4, referral and community loop.** "Invite a friend, you both get a Plus week." Campus and alumni groups, and IRL events ("Tandem Meets": small hosted coffee evenings) which double as marketing and as a second revenue line.
4. **Months 4-12, widen.** More cities, the 2024+ cohorts, and a dedicated "marriage-minded" track, since our intent filter is a differentiator in a market split between casual dating apps and family-driven matrimony sites.

**Product evolution.** Add OTP and real ID verification, video "hello" prompts, availability-based date scheduling (reduce chat limbo), and in-app safety tools (share-my-date). Everything is ranked by data: which questions predict long conversations, so the six questions improve over time.

**North-star metric:** *conversations of 10+ messages per 100 matches* (visible on `/admin`). Matches and swipes are vanity; sustained conversation is the thing people actually want. Guardrails: report rate, reply time, 7-day retention.

**Moderation and trust at scale.** Reports reviewed within 24h (IT Rules grievance obligations), automated link/phone guard, photo moderation before launch. Trust is the moat; one bad safety story costs more than any growth channel earns.

---

## How do you plan on monetizing the app?

**Principle: never paywall the thing users came for.** Meeting, matching and chatting stay free, because a free, active, balanced community is the product. Anything that makes a match scarce or lets someone pay to message creates the "pay to talk to people who like me" trap that users resent and regulators notice.

**What is monetized: speed and visibility, at the moments of highest intent.**
- **Tandem Plus, ₹299/month or ₹699/3 months.** 8 introductions a day instead of 3, unlimited notes (free is 2/day), and instantly seeing and answering people who noted you. Free users still meet those same people in their daily introductions (they are boosted), so nobody pays to be liked, they pay to skip the wait.
- **Where the paywall appears:** the second free note being used up on a good day (an engaged user, mid-intent), and the Notes tab showing an anonymised "someone replied to your answer on money".
- **Tandem Meets (events):** paid small in-person evenings, with venue partners. Revenue and the best acquisition channel in one.
- **Later:** one-off boosts, and a verified-corporate-partner program (e.g. relocation-friendly employers sponsor community events, **never** buying access to user data).
- **Explicitly not doing:** selling data, ads, or charging per message.

**Illustrative economics (assumptions, not forecasts):** 100k opt-in signups, 40% complete profiles (40k), 50% monthly active (20k), 3% pay (600) at ₹299 incl. 18% GST (≈₹253 net) is about ₹1.5 lakh/month. That is modest, which is the honest point: the business works because CAC is near zero, costs are tiny (SQLite-to-Postgres plus one moderator), and events plus 3-city-to-10-city expansion are the growth levers. The first thing to test is the paying percentage; if it is below 1.5% the paywall moment or price needs rework.

**Payments:** Razorpay (UPI, cards, netbanking). The app has the entitlement logic and a demo-mode checkout; production only needs order creation and signature verification at `/api/checkout`.

---

## Your hypothesis & Assumptions

**Target segment.** Adults 22-28 with their first jobs, usually relocated to a metro, wanting a real relationship (often with marriage on a 1-3 year horizon) but wanting to choose for themselves. They are underserved: swipe apps optimise for volume and casual intent; matrimonial sites optimise for families and profiles that read like CVs.

**Core hypothesis.** People in this stage do not need *more* matches. They need *fewer, better-fitted* ones, with less ghosting and more safety. If we hard-filter on intent, show answers before photos, and cap the day, conversations will be longer and more likely to turn into dates than on volume apps.

**Key features and the reasoning behind each**
| Feature | Problem it addresses | Why this approach |
|---|---|---|
| 3 introductions/day, no feed | Swipe fatigue, paradox of choice | Scarcity makes each profile worth reading; also hides thin supply in a new city |
| Six values-in-practice questions (money, family, moving, conflict, weekends, future) | Most breakups are about logistics, not hobbies | Structured answers allow explainable matching **and** give a specific hook to reply to |
| "Why you two" explanation | Black-box recommendations feel arbitrary | Transparency builds trust and gives a conversation opener |
| Notes tied to a specific answer (not a like) | Empty likes create noise and low-effort openers | Effort signals seriousness; limits mass-liking |
| Intent is a hard filter | Mismatched expectations are the #1 source of disappointment | Marriage-minded people are only shown marriage/serious people |
| Photos visible only after mutual match | Looks-first judgement; privacy and safety | Photos are never in introductions (server never sends them) |
| 72-hour match expiry and "Close kindly" | Ghosting and zombie matches | Turns silence into an honest, polite ending |
| eLitmus verification badge | Fake profiles and trust deficit | Our unfair advantage: a real, existing identity base |
| Phone/link guard in first messages, report/block, one-tap export/erase | Romance scams, harassment, DPDP rights | Safety is a product feature, not a policy page |

**Why we can win against established apps.** We are not out-featuring them; we are not playing their game. They monetise attention (more swipes, more scarcity of likes), which is structurally opposed to "fewer, better". Our edges: (1) free, trusted distribution through eLitmus, (2) a verified identity base, (3) a clearly defined life-stage niche, (4) incentives aligned with users (we earn from speed, not from keeping people stuck).

**Assumptions I am making, and how I would test each**
1. *Opt-in conversion from eLitmus users is good enough (≥3%)*: run the banner/email on a 5% slice.
2. *Users accept 3 intros/day*: watch day-7 retention and "no one new" complaints. If low, raise to 5 before touching the paywall.
3. *Answers-first creates better conversations*: compare 10+ message rate for matches vs. a photo-first control.
4. *Women will join in sufficient numbers*: women-first invite waves, plus safety messaging; monitor ratio per city.
5. *3% will pay ₹299*: A/B the paywall moment and price (₹199/₹299/₹399).
6. *The brand can carry a dating product*: risk to eLitmus's employer-facing reputation, so keep a separate brand and clear consent.

**Legal and compliance considerations (not legal advice; counsel review before launch)**
- **DPDP Act, 2023:** specific, informed consent; purpose limitation; right to access, correction and erasure (built: export + delete); breach duty; stricter rules for children's data (we gate 18+).
- **IT Act s.79 and IT (Intermediary Guidelines) Rules, 2021:** grievance officer, 24h acknowledgement and 15-day resolution, takedown handling; terms must prohibit unlawful content.
- **Criminal-law exposure:** obscenity, harassment, impersonation and romance-fraud need reporting paths and cooperation with lawful requests.
- **Payments and tax:** licensed gateway (never store card data), 18% GST on digital services, clear cancellation and refund terms under consumer-protection e-commerce rules.
- **Brand:** "Tandem" is a placeholder; a language-exchange app already uses the name, so run a trademark search before launch.

---

## Give a breakdown of your journey in making the application.(Keep it brief).

*This is a draft based on the order work actually happened. Replace the day labels and hours with your own.*

- **Day 1: research and product thinking.** Looked at how Tinder, Hinge, Bumble and matrimonial sites work, and at the brief's constraints (eLitmus's audience, free hosting, "don't clone Tinder"). Identified the gap: serious-but-self-directed early-career users are poorly served by both swipe apps and matrimony sites. Settled on "slow, intent-first dating": 3 intros/day, answers before photos, hard intent filter.
- **Day 2: product design and monetization.** Defined the six questions, matching/explanation logic, free vs Plus boundaries (monetize speed, never replies), match-expiry and kind-close mechanics, and the legal checklist (DPDP, IT Rules, GST).
- **Day 3: backend.** Built the Node + SQLite server: auth, onboarding, matching, daily quota, notes, matches, chat, safety guards, DPDP export/erase, founder metrics. Chose zero dependencies for easy free deployment.
- **Day 4: front-end and demo data.** Mobile-first installable web app, a fictional seeded community (clearly labelled) that reacts so reviewers can try every flow, and two reviewer logins.
- **Day 5: testing and hardening.** Wrote 28 end-to-end checks (quota limits, privacy rules, intent filter, under-18 block, erasure), tested the UI in a headless browser, fixed bugs found (reviewer accounts leaking into other users' intros; keyboard-inaccessible option buttons).
- **Day 6: deployment and submission.** Pushed to GitHub, deployed, smoke tested the live URL, wrote README and these answers.

---

## Test credentials to put in the form's notes (if asked)
`aarav@demo.tandem` / `Demo@1234` and `meera@demo.tandem` / `Demo@1234`. Admin dashboard: `/admin?key=<ADMIN_KEY>`.
