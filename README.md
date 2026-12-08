# Signal Routing Proto

Technical prototype for **signal-level** AI evaluation and deterministic ICP / data-cleanliness scoring. Includes payload examples, an AI by Workato Analyze text prompt, scoring modules, and **reference** ZoomInfo / NeverBounce modules for an assumed upstream person-level data-quality process.

**Public repo:** https://github.com/quietbuilds1234/signal-routing-proto

## What this repository implements

- AI evaluation **prompt** and example evaluation JSON (classification contract—not a live AI integration).
- Deterministic JavaScript scoring for ICP and data cleanliness (`scoring/score_signal.js`).
- Representative Marketo-style input payloads and illustrative outputs/errors.
- Reference contracts for upstream ZoomInfo enrichment and NeverBounce verification (mocked locally; not live vendor calls).

This repo does **not** implement Workato orchestration, live AI evaluation, Salesforce `Signal__c` creation, Contact status automation, Slack notifications, Marketo synchronization, or Marketo decision callbacks.

## Proposed production architecture (designed — not deployed here)

1. **Assumed upstream person DQ:** ZoomInfo enrich + NeverBounce verify on Marketo person create; results stored on the person (not repeated per signal).
2. **Assumed Marketo eligibility gate:** Before webhook—Salesforce Contact/Account IDs and applicable DQ/suppression checks (exact thresholds TBD). Fail → no webhook.
3. **Marketo → Workato:** Qualifying signal payload (activity, person/company, stored enrich/verify, SFDC IDs).
4. **Workato (proposed):** Validate required IDs; AI-assisted classification; deterministic JavaScript scoring; **produce and record a per-signal outcome**. Production mapping from scores/classifications → **Sales Routed** / **Triaged** / **Marketing Nurture** is **still TBD**—do not invent thresholds. Create a Salesforce `Signal__c` for **every** successfully evaluated qualifying signal, regardless of outcome. No ZoomInfo/NeverBounce calls in this recipe. Workato does **not** update Contact status or send individual decision callbacks to Marketo.
5. **Salesforce (proposed):** Process `Signal__c`; associate with Contact (and Account where applicable); apply Contact status **precedence** using the **recorded per-signal outcome** and the Contact’s **existing** status. Salesforce does **not** invent the per-signal outcome. Contact statuses use the same labels as signal outcomes—**Sales Routed**, **Triaged**, and **Marketing Nurture**—but Contact status is persistent and distinct from an individual signal’s outcome.
6. **Contact status precedence:** `Marketing Nurture < Triaged < Sales Routed` — escalate only; Nurture cannot overwrite Triaged; neither can overwrite Sales Routed; Sales Routed is never downgraded; repeating the same status should not force unnecessary Contact updates.
7. **SF → Marketo sync (existing pattern):** Contact status becomes available in Marketo for segmentation, nurture, and suppression.
8. **Slack (proposed):** Technical alerts only when handoff, evaluation, or `Signal__c` create fails—not for normal business outcomes.

**Ownership:** Marketo sends signals and consumes synced Contact status. Workato evaluates, records the per-signal outcome, and creates `Signal__c`. Salesforce owns Contact status and precedence.

## ZoomInfo and NeverBounce

| Module | Role |
|--------|------|
| `enrichment/zoominfo_enrichment.js` | Reference mock for **upstream** person-level ZoomInfo enrich |
| `verification/neverbounce_verification.js` | Reference mock for **upstream** person-level NeverBounce verify |

Not invoked by the signal recipe; scoring consumes payload-carried results when present.

## Repository structure

| Path | Purpose |
|------|---------|
| `ai/` | Analyze text prompt and expected JSON contract |
| `scoring/` | Deterministic ICP + data-cleanliness scoring |
| `enrichment/` | Upstream ZoomInfo reference mock |
| `verification/` | Upstream NeverBounce reference mock |
| `examples/` | Input payloads, AI eval examples, illustrative outputs |

## Status

| Piece | Status |
|-------|--------|
| AI prompt, scoring, examples | **Implemented** in this repository |
| ZoomInfo / NeverBounce modules | **Reference mocks** for upstream person DQ |
| Marketo programs + eligibility gate | **Assumed** — not built here |
| Workato recipe, live AI, SF Create, Slack | **Proposed** — not deployed or live-tested |
| Per-signal outcome mapping rules | **Unresolved** — production TBD |
| SF Contact status precedence / sync | **Proposed Salesforce-owned** — not coded here |

## Local inspection

Requires Node.js 18+. No npm packages.

```bash
node enrichment/zoominfo_enrichment.js examples/inputs/incomplete_signal.json
node verification/neverbounce_verification.js someone@example.com
node scoring/score_signal.js \
  examples/inputs/standard_signal.json \
  examples/ai/standard_signal_evaluation.json
```

Optional mock scenarios: `ZOOMINFO_MOCK_SCENARIO=match|no_match|error` · `NEVERBOUNCE_MOCK_SCENARIO=valid|invalid|disposable|catchall|unknown|timeout|error`
