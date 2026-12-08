# Signal Routing — Google Doc Submission

**Prototype repository:** [https://github.com/quietbuilds1234/signal-routing-proto](https://github.com/quietbuilds1234/signal-routing-proto)

Local prototype focuses on **signal evaluation and scoring**. The Salesforce funnel-status design below is **proposed production architecture**, not implemented or live-tested in this repo.

---

# Section 1: Solution Overview and Key Decisions

## Problem and objective

Sales and Marketing need a reliable way to evaluate high-intent Marketo buying signals and maintain a durable person-level funnel status—without re-running ZoomInfo/NeverBounce on every signal, and without putting CRM status precedence in Workato.

**Prototype focus:** AI classifications + deterministic ICP and data-cleanliness scores.  
**Production design:** Persist each evaluated signal in Salesforce; let Salesforce own Contact funnel status; sync that status to Marketo for nurture, segmentation, and suppression.

## Proposed production ownership

| System | Responsibility |
|--------|----------------|
| **Marketo** | Send qualifying signals; consume synchronized Contact status (no per-signal Workato callback) |
| **Workato** | Evaluate signals (AI + JS scoring); create `Signal__c` for every successful evaluation; Slack on technical failures |
| **Salesforce** | Associate/process signal records; update Contact status; enforce precedence |
| **SF → Marketo sync** | Make Contact status visible to Marketing |

## Layers

| Layer | Role | Status |
|-------|------|--------|
| Person data quality | ZoomInfo + NeverBounce on person create; store on Marketo person | Assumed |
| Person eligibility | Gate before webhook (IDs + DQ/suppression; thresholds TBD) | Assumed |
| Signal evaluation | Workato AI + scoring → proposed `Signal__c` → SF Contact status | Scoring implemented locally; SF/Workato live path proposed |

## Key decisions

| Decision | Notes |
|----------|-------|
| **Create `Signal__c` for every evaluated qualifying signal** | Including Marketing Nurture and Triaged—not Sales-only. Auditable signal history. |
| **Signal record ≠ Contact status** | The signal carries evaluation results for that activity. Contact status is the person’s funnel position after Salesforce precedence. |
| **Contact statuses:** `Marketing Nurture` < `Triaged` < `Sales` | Escalate only; Nurture cannot overwrite Triaged; neither can overwrite Sales; Sales is not downgraded. **Salesforce-owned—not in JavaScript scoring.** |
| **No Workato→Marketo signal decision callback** | Marketo uses synced Contact status, not individual signal replies. |
| **Reuse stored enrich/verify on the payload** | Signal recipe does not call ZoomInfo/NeverBounce. |
| **AI interprets; JS scores** | AI returns classifications/evidence/confidence; JS maps to ICP and cleanliness. AI does not set Contact status. |
| **Separate ICP and cleanliness scores (100 each)** | Weights unchanged in `scoring/`. |
| **Technical errors ≠ business outcomes** | Handoff / evaluation / SF Create failures → proposed Slack alerts. Normal Nurture/Triaged/Sales do not. |
| **Outcome thresholds for Sales vs Triaged vs Nurture** | Business rules for production; not finalized or coded as Contact precedence in this prototype. |

## Assumptions and omissions

**Assumed:** upstream DQ; eligibility thresholds; SF↔Marketo sync; SF-side status automation.  
**Left out of the local prototype on purpose:** live Workato/SF/Slack, Apex, Contact status classifier, Marketo callbacks.

---

# Section 2: Architecture and Process Flow

## Diagram

```mermaid
flowchart TD
  P1["ASSUMED: Person DQ<br>ZoomInfo + NeverBounce<br>store on Marketo person"] --> Q["Qualifying activity"]
  Q --> EG{"ASSUMED: Eligibility gate<br>Contact + Account IDs<br>DQ / suppression policy"}
  EG -->|Fail| SUP["No webhook"]
  EG -->|Pass| A["Marketo → Workato<br>signal + person/company<br>+ stored enrich/verify + SFDC IDs"]

  A --> B{"Required SFDC IDs present?"}
  B -->|No| E1["Technical error"]
  B -->|Yes| C{"Stored enrichment.status = error?"}
  C -->|Yes| E2["Technical error<br>not a live ZoomInfo call"]
  C -->|No| M["AI classifications"]
  M --> N["JS ICP + cleanliness scores"]
  N --> SF["PROPOSED: Create Signal__c<br>for Nurture / Triaged / Sales<br>associate to Contact"]

  SF --> SFP["PROPOSED Salesforce:<br>process signal; update Contact status<br>Marketing Nurture &lt; Triaged &lt; Sales"]
  SFP --> SYNC["Normal SF → Marketo sync"]
  SYNC --> USE["Marketo: segment / nurture / suppress"]

  E1 --> SL["PROPOSED: Slack technical alert"]
  E2 --> SL
  SF -->|Create failure| SL
```

**Locally implemented today:** ID validation helpers, enrichment-error stop in `scoreSignal()`, AI prompt, ICP/cleanliness scoring, examples.  
**Proposed only:** Workato recipe, live SF Create, Contact precedence, sync, Slack.

## Walkthrough (production design)

1. Assumed person DQ stores enrich/verify; eligibility may block the webhook.
2. Marketo sends one qualifying signal to Workato.
3. Workato validates required IDs (presence only—no CRM find/create).
4. Stored `enrichment.status=error` is treated as a technical stop in scoring (payload metadata; not a live ZoomInfo call)—implemented in `scoreSignal()`.
5. AI classifies; JS scores ICP and cleanliness.
6. Workato creates `Signal__c` for successful evaluations (all three outcome types in production design).
7. Salesforce updates Contact status using precedence; status syncs to Marketo.
8. Technical failures can alert Slack; normal outcomes do not.

## Contact status precedence (Salesforce — not in this repo’s JS)

`Marketing Nurture < Triaged < Sales`

- Nurture can escalate to Triaged or Sales; Triaged can escalate to Sales.
- Nurture cannot overwrite Triaged; neither Nurture nor Triaged can overwrite Sales.
- Sales is not downgraded by later Nurture/Triaged signals.
- Repeating the same status should not cause unnecessary Contact updates.
- Contact status is the person’s funnel position—not simply the outcome of the latest signal.

---

# Section 3: Prototype, Scoring, and Limitations

## Implementation vs proposed

| Status | Items |
|--------|--------|
| **Implemented** | AI prompt; ICP + data-cleanliness scoring; SFDC ID validation + enrichment-error handling in `scoreSignal()`; examples; upstream ZoomInfo/NeverBounce reference mocks |
| **Assumed** | Person DQ; Marketo eligibility policy |
| **Proposed / not deployed** | Live Workato recipe; `Signal__c` Create; Contact association/processing; Contact status precedence automation; SF→Marketo sync; Slack connector; confirmed field API names |

## Scoring weights (implemented)

**ICP (100):** locations 30 · industry fit 25 · facility complexity 20 · buying influence 15 · employees 10  

**Cleanliness (100):** email validity 30 · email/company domain 30 · Contact–Account association 25 · spam/suspicion 15  

Preserved edge cases: missing SFDC IDs → validation error; catch-all/unknown provisional; NeverBounce timeout ≠ invalid; no double disposable penalty; email-host≠website alone ≠ bad data; ZoomInfo domain conflict → warning + lower domain points.

## Open questions

1. Eligibility thresholds.
2. Production rules that map evaluated signals into Marketing Nurture / Triaged / Sales (for `Signal__c` and/or SF processing).
3. Confirmed Salesforce field API names and automation design for precedence + duplicate External ID handling.
4. Slack ops channel / runbook for technical alerts.
5. AI classification monitoring.
