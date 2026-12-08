/**
 * Deterministic ICP + data-cleanliness scoring for the **signal** Workato recipe.
 * Expects Marketo payload fields plus any stored ZoomInfo/NeverBounce results from the
 * upstream global person data-quality process. Does not call ZoomInfo or NeverBounce.
 * Runs after AI by Workato Analyze text.
 *
 * This module does **not** assign a production signal outcome, update Contact status, or
 * create Salesforce Signal__c records. Signal outcomes and Contact statuses both use
 * Sales Routed / Triaged / Marketing Nurture (separate concepts; Salesforce owns status
 * precedence). Those are proposed Workato/Salesforce steps outside this prototype.
 * The response field outcome: "scored" means successful prototype processing only—it is
 * not a production signal outcome. Legacy scoring.routing / scoring.priority remain null
 * placeholders; production outcome mapping rules are TBD.
 *
 * Usage: node scoring/score_signal.js [signal.json] [ai_evaluation.json]
 */

'use strict';

const fs = require('fs');
const path = require('path');

const {
  validateSfdcIds,
  buildValidationErrorResponse,
} = require('../enrichment/zoominfo_enrichment');
const { scoreIcp } = require('./icp');
const { scoreDataCleanliness } = require('./data_cleanliness');

/**
 * @param {object} signal - Marketo signal payload (may include stored enrichment / emailVerification)
 * @param {object} aiEvaluation - Structured AI evaluation JSON (classifications only)
 * @returns {{ ok: false, response: object } | { ok: true, scoring: object }}
 */
function scoreSignal(signal, aiEvaluation) {
  const sfdcCheck = validateSfdcIds(signal);
  if (!sfdcCheck.ok) {
    return {
      ok: false,
      outcome: 'validation_error',
      response: buildValidationErrorResponse(signal, sfdcCheck.missingFields),
    };
  }

  if (signal?.enrichment?.status === 'error') {
    return {
      ok: false,
      outcome: 'enrichment_error',
      response: {
        signalId: signal?.signalId ?? null,
        status: 'error',
        decision: null,
        warnings: [],
        error: {
          code: 'enrichment_failed',
          message:
            'ZoomInfo enrichment failed; scoring was not run. This is a technical error, not a data-cleanliness penalty.',
          source: 'zoominfo',
          retryable: true,
        },
      },
    };
  }

  const icp = scoreIcp(signal, aiEvaluation || {});
  const dataCleanliness = scoreDataCleanliness(signal, aiEvaluation || {});

  const warnings = [...(dataCleanliness.warnings || [])];
  const decisionNeeded = [
    ...new Set([...(icp.decisionNeeded || []), ...(dataCleanliness.decisionNeeded || [])]),
  ];

  if (signal?.emailVerification?.technical?.kind === 'api_error') {
    warnings.push({
      code: 'neverbounce_api_error',
      message:
        'NeverBounce API error during verification. Not treated as an invalid email; email validity used unknown/partial scoring.',
      review_required: false,
      source: 'neverbounce',
    });
  }
  if (signal?.emailVerification?.technical?.kind === 'timeout') {
    warnings.push({
      code: 'neverbounce_timeout_as_unknown',
      message:
        'NeverBounce timed out; treated as unknown per NeverBounce guidance (not invalid).',
      review_required: false,
      source: 'neverbounce',
    });
  }

  // outcome: "scored" = prototype processing succeeded (not Sales Routed / Triaged / Marketing Nurture).
  return {
    ok: true,
    outcome: 'scored',
    scoring: {
      signalId: signal.signalId,
      icp,
      dataCleanliness,
      emailVerification: signal.emailVerification || null,
      warnings,
      clearlyFraudulentOverride: dataCleanliness.clearlyFraudulentOverride === true,
      provisional: icp.provisional || dataCleanliness.provisional,
      decisionNeeded,
      // Legacy placeholders only — not production signal outcomes or Contact status.
      routing: null,
      priority: null,
    },
  };
}

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8'));
}

async function main() {
  const signalPath =
    process.argv[2] ||
    path.join(__dirname, '..', 'examples', 'inputs', 'standard_signal.json');
  const aiPath = process.argv[3] || null;

  const signal = loadJson(signalPath);
  const aiEvaluation = aiPath
    ? loadJson(aiPath)
    : {
        signalId: signal.signalId,
        evaluations: {
          industryFit: { classification: 'strong_direct', evidence: [], confidence: 'high' },
          facilityProfile: {
            facilityType: 'multi_site_retail',
            operationalComplexity: 'high',
            evidence: [],
            confidence: 'medium',
          },
          buyingInfluence: {
            classification: 'relevant_director',
            evidence: [],
            confidence: 'high',
          },
          signalIntent: {
            classification: 'high',
            nature: 'demo_request',
            evidence: [],
            confidence: 'high',
          },
          suspiciousSubmission: {
            classification: 'clean',
            reason: 'CLI default stub — no spam indicators.',
            reviewRequired: false,
            evidence: [],
            confidence: 'low',
          },
        },
        flags: [],
        notes: 'CLI default AI stub for local inspection only.',
      };

  const result = scoreSignal(signal, aiEvaluation);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = { scoreSignal };
