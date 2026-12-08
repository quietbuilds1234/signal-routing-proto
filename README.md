# Signal Routing Proto

Technical prototype for **signal-level** AI evaluation and deterministic ICP / data-cleanliness scoring. It includes payload examples, an AI by Workato Analyze text prompt, scoring modules, and **reference** ZoomInfo / NeverBounce modules for an assumed upstream person-level data-quality process.

## What this repository demonstrates

- Structured AI evaluation of a buying signal (prompt + example outputs).
- Deterministic JavaScript scoring for ICP and data cleanliness.
- Representative Marketo-style input payloads and illustrative outputs/errors.
- Reference contracts for upstream ZoomInfo enrichment and NeverBounce verification (mocked locally; not live vendor calls).

## Proposed end-to-end architecture (designed / assumed — not deployed here)

1. **Upstream person-level process (assumed):** When a person is created in Marketo, a separate global data-quality program runs ZoomInfo contact/company enrichment as appropriate and NeverBounce email verification, stores those results on the Marketo person, and syncs the person to Salesforce.
2. **Marketo eligibility gate (assumed):** Before a qualifying activity generates a webhook, Marketo checks that the person has Salesforce Contact and Account IDs and meets applicable person-level data-quality / suppression requirements. Exact policy is **not** defined by this prototype. Fail → **no webhook** (upstream suppression, not Workato routing). Catch-all / unknown email results must not be treated as automatically invalid.
3. **Signal webhook:** For eligible people, Marketo sends one qualifying signal to Workato with signal details, person/company attributes, Salesforce IDs, and previously stored ZoomInfo / NeverBounce results.
4. **Signal-level Workato recipe (proposed):** Validate required fields; AI by Workato → Analyze text; deterministic JavaScript scoring. **Does not call ZoomInfo or NeverBounce.**
5. **Salesforce (proposed):** Persist the evaluated result as a `Signal__c` record via the standard Salesforce connector. Relationship population from source Contact/Account IDs is a separate Salesforce design concern (not implemented in this repo).

Routing and priority thresholds are **not finalized**.

## ZoomInfo and NeverBounce

| Module | Role |
|--------|------|
| `enrichment/zoominfo_enrichment.js` | Reference mock for **upstream** person-level ZoomInfo enrich |
| `verification/neverbounce_verification.js` | Reference mock for **upstream** person-level NeverBounce verify |

These are **not** invoked by the signal-level Workato recipe and are **not** called once per signal. Signal scoring consumes results already present on the payload when provided.

## Repository structure

| Path | Purpose |
|------|---------|
| `ai/` | Analyze text prompt and expected JSON contract |
| `scoring/` | Deterministic ICP + data-cleanliness scoring |
| `enrichment/` | Upstream ZoomInfo reference implementation (mocked) |
| `verification/` | Upstream NeverBounce reference implementation (mocked) |
| `examples/` | Input payloads, AI eval examples, outputs, verification shape samples |

## Status

| Piece | Status |
|-------|--------|
| AI prompt, scoring, examples | **Implemented in this repository** |
| ZoomInfo / NeverBounce modules | **Reference mocks** for upstream person DQ |
| Marketo programs + eligibility gate | **Assumed** — not built here |
| Workato signal recipe | **Proposed** — not deployed or live-tested |
| Salesforce `Signal__c` create / lookups | **Proposed** — not deployed or tested in this repo |
| Routing / priority | **Unresolved** |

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
