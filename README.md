# Signal Routing Proto

Technical prototype for **signal-level** AI evaluation and deterministic ICP / data-cleanliness scoring. Includes payload examples, an AI by Workato Analyze text prompt, scoring modules, and **reference** ZoomInfo / NeverBounce modules for an assumed upstream person-level data-quality process.

**Public repo:** https://github.com/quietbuilds1234/signal-routing-proto

## What this repository implements

- Structured AI evaluation of a buying signal (prompt + example outputs).
- Deterministic JavaScript scoring for ICP and data cleanliness (`scoring/score_signal.js`).
- Representative Marketo-style input payloads and illustrative outputs/errors.
- Reference contracts for upstream ZoomInfo enrichment and NeverBounce verification (mocked locally; not live vendor calls).

This repo does **not** implement Workato recipes, Salesforce Create, Contact status automation, Slack notifications, or Marketo callbacks.

## Proposed production architecture (designed — not deployed here)

1. **Assumed upstream person DQ:** ZoomInfo enrich + NeverBounce verify on Marketo person create; results stored on the person.
2. **Assumed Marketo eligibility gate:** Before webhook—Salesforce Contact/Account IDs and applicable DQ/suppression checks (exact thresholds TBD). Fail → no webhook.
3. **Marketo → Workato:** Qualifying signal payload (activity, person/company, stored enrich/verify, SFDC IDs).
4. **Workato (proposed):** Validate required IDs; AI Analyze text; deterministic scoring; create a Salesforce `Signal__c` for **each** successfully evaluated signal (**Marketing Nurture**, **Triaged**, and **Sales**)—not Sales-only. No ZoomInfo/NeverBounce calls in this recipe. Workato does **not** return individual decisions to Marketo or update Contact status.
5. **Salesforce (proposed):** Associate the signal with the Contact; process `Signal__c`; update the Contact’s **persistent** funnel status. Precedence: `Marketing Nurture < Triaged < Sales` (Nurture can escalate to Triaged/Sales; Triaged can escalate to Sales; Nurture cannot overwrite Triaged; neither can overwrite Sales; Sales is never downgraded; repeating the same status should not force unnecessary updates). Per-signal outcome ≠ Contact funnel status.
6. **SF → Marketo sync (existing pattern):** Contact status becomes available in Marketo for segmentation, nurture, and suppression.
7. **Slack (proposed):** Technical alerts only when handoff, evaluation, or `Signal__c` create fails—not for normal Nurture/Triaged/Sales outcomes.

**Ownership:** Marketo sends signals and consumes synced Contact status. Workato evaluates and creates `Signal__c`. Salesforce owns Contact status and precedence.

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
| `docs/SUBMISSION.md` | Google Doc–oriented write-up |
| `docs/salesforce_signal_c_spec.md` | Proposed `Signal__c` + Contact status notes |

## Status

| Piece | Status |
|-------|--------|
| AI prompt, scoring, examples | **Implemented** in this repository |
| ZoomInfo / NeverBounce modules | **Reference mocks** for upstream person DQ |
| Marketo programs + eligibility gate | **Assumed** — not built here |
| Workato recipe, live AI, SF Create, Slack | **Proposed** — not deployed or live-tested |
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
