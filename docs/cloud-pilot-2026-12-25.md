# Everymind — genuine cloud AI pilot, 2026-12-25

Verified in an isolated Floot hosted development environment with a managed PostgreSQL database. This does NOT replace the original GitHub Pages PWA, and the dev-only endpoint is excluded from production publishes. No new paid service or payment method was activated.

## Evidence

- Model: actual provider receipt reported `gpt-6-luna` for both successful calls. Synthetic prompts only. First answer: 657 ms, 1 signup AI credit. Second answer: 581 ms, 1 signup AI credit. Both returned nonempty provider response IDs; only non-sensitive evidence reproduced here.
- First prompt: fictional project code Meadow-47, 25 minutes, one 15-minute difficult task, two 5-minute easy tasks. Which task first and why?
- Actual first answer: “Start with the 15-minute difficult task. You’ll tackle it while you have the full 25 minutes, leaving 10 minutes for the two easy tasks.”
- Follow-up: What is the fictional project codename and how should the remaining ten minutes be spent?
- Actual second answer: “Your fictional project codename is Meadow-47. Use the remaining 10 minutes to complete the two 5-minute easy tasks.”
- Five live rejection checks passed: missing token 401, incorrect token 401, no consent 400, out-of-sequence request 409, arbitrary prompt 400. First attempted credit check initially rejected safely; no reservation consumed, successful recheck retained the same credit floor. Both completed-turn replay attempts 409. Database phase reached 4 (completed both), total credits 2, gate expired and random token discarded. Dev route has fixed prompts, atomic pre-call state transition and no auto-retry.
- Floot account before: Free, chargingActive false, auto-reload false for hosting and AI, signup hosting $3.00, 3,000 signup AI credits, daily hosting allowance/cap $0.30.
- After: 2,998 signup AI credits, reported hosting credit balance $3.00, charging inactive and both auto-reloads off. Hosting accounting can lag. No new cash spending or plan change initiated.

## Release decision

Actual cloud inference milestone achieved in hosted development, not public production. The original home-screen app remains at https://pgerges83-rgb.github.io/apex-reality/ and was not changed in this pilot. The Floot pilot project checkpoint is labeled "Verified real cloud conversation — zero new cash"; the gate is closed and no production AI endpoint is published. Next: implement a consented authenticated production beta API with a durable quota and no baked-in client credentials, verify free hosting and provider-credit enforcement, test from the existing PWA origin, then deploy to the existing address only after genuine end-to-end validation. No paid activation until safeguards and hosting readiness are confirmed.
