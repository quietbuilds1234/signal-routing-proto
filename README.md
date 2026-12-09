# Signal Routing Proto

Prototype for **signal-level** evaluation: an AI classification prompt plus deterministic ICP and data-cleanliness scoring. Intended to run as the decisioning logic inside a Workato workflow when Marketo sends a qualifying buying signal.

**Public repo:** https://github.com/quietbuilds1234/signal-routing-proto

## What this repository implements

- AI evaluation **prompt** and example evaluation JSON (classification contract—not a live AI integration).
- Deterministic JavaScript scoring for ICP and data cleanliness (`scoring/score_signal.js`).
- Salesforce Contact/Account ID presence validation.
- A small set of example payloads and outputs.

This repo does **not** implement Workato orchestration, live AI, Salesforce `Signal__c` creation, Contact status automation, Slack, Marketo sync, or live ZoomInfo / NeverBounce calls. Person-level enrichment and email verification are assumed upstream; scoring consumes stored results on the payload when present.

## Proposed production architecture (not deployed here)

1. **Upstream person DQ (assumed):** Enrich + verify on the Marketo person; store results (not repeated per signal).
2. **Marketo eligibility (assumed):** Only meaningful activities become signals; IDs / DQ / suppression rules TBD.
3. **Marketo → Workato:** Qualifying signal payload.
4. **Workato (proposed):** AI classification + this scoring logic; map to Sales Routed / Triaged / Marketing Nurture (**thresholds TBD**); create a `Signal__c` for every successful evaluation. Does not update Contact status or callback Marketo per decision.
5. **Salesforce (proposed):** Associate signal; apply Contact status precedence (`Marketing Nurture < Triaged < Sales Routed`, escalate only); sync status to Marketo.
6. **Slack (proposed):** Technical failures only.

## Repository structure

| Path | Purpose |
|------|---------|
| `ai/` | Analyze text prompt / classification contract |
| `scoring/` | ID validation + ICP + data-cleanliness scoring |
| `examples/` | Sample inputs, AI evaluations, illustrative outputs |

## Local inspection

Requires Node.js 18+. No npm packages.

```bash
node scoring/score_signal.js \
  examples/inputs/standard_signal.json \
  examples/ai/standard_signal_evaluation.json
```
