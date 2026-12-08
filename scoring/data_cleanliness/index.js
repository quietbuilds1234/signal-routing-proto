'use strict';

const { scoreEmailValidity } = require('./email_validity');
const { scoreDomainMatch } = require('./domain_match');
const { scoreAssociationConfidence } = require('./association_confidence');
const { scoreSpamIndicators } = require('./spam_indicators');

/**
 * Deterministic data-cleanliness score (0–100) for signal decisioning.
 * Uses payload-carried person/company fields and stored enrichment / emailVerification.
 * Does not call ZoomInfo or NeverBounce. Payload enrichment.status=error is blocked
 * upstream in score_signal (technical, not a cleanliness deduction).
 * Spam uses AI suspiciousSubmission + local disposable-domain mock (signal-level).
 *
 * @param {object} signal
 * @param {object} [aiEvaluation]
 */
function scoreDataCleanliness(signal, aiEvaluation = {}) {
  const categories = [
    scoreEmailValidity(signal),
    scoreDomainMatch(signal),
    scoreAssociationConfidence(signal),
    scoreSpamIndicators(signal, aiEvaluation),
  ];

  const total = categories.reduce((sum, c) => sum + c.points, 0);
  const warnings = categories.flatMap((c) => c.warnings || []);
  const decisionNeeded = [
    ...new Set(categories.filter((c) => c.decisionNeeded).map((c) => c.decisionNeeded)),
  ];
  const clearlyFraudulentOverride = categories.some(
    (c) => c.clearlyFraudulentOverride === true
  );

  return {
    total,
    maxTotal: 100,
    categories,
    warnings,
    clearlyFraudulentOverride,
    provisional: categories.some((c) => c.provisional),
    decisionNeeded,
    explanation: `Data cleanliness ${total}/100 = ${categories
      .map((c) => `${c.category}:${c.points}`)
      .join(' + ')}.`,
  };
}

module.exports = { scoreDataCleanliness };
