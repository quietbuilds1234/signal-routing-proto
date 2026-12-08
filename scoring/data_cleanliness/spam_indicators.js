'use strict';

const { categoryResult, extractDomain } = require('../utils');
const { checkDisposableDomain } = require('./disposable_domains');

const MAX_POINTS = 15;

const AI_SPAM_POINTS = {
  clean: 15,
  suspicious: 8,
  highly_suspicious: 0,
};

/**
 * Spam / suspicious-submission scoring (15 pts).
 *
 * Inputs:
 * - Local Castle disposable-domain mock lookup (no live HTTP)
 * - AI suspiciousSubmission assessment: clean | suspicious | highly_suspicious
 *
 * NeverBounce email verification remains separate (email_validity).
 * If NeverBounce already scored result=disposable (0 under email validity),
 * do not also zero the spam category for the same disposable finding.
 * Independent AI suspicion may still reduce the spam score.
 */
function neverbounceAlreadyPenalizedDisposable(signal) {
  return signal?.emailVerification?.result === 'disposable';
}

function resolveAiSuspiciousSubmission(aiEvaluation) {
  const block =
    aiEvaluation?.evaluations?.suspiciousSubmission || null;

  if (!block || !block.classification) {
    return {
      available: false,
      classification: null,
      reason: null,
      reviewRequired: false,
    };
  }

  return {
    available: true,
    classification: block.classification,
    reason: block.reason || '',
    reviewRequired: block.reviewRequired === true,
  };
}

function scoreFromAi(ai) {
  if (!ai.available) {
    return {
      points: 8,
      tier: 'ai_assessment_unavailable',
      explanation:
        'AI suspicious-submission assessment unavailable → 8/15. Missing AI output is not treated as clean.',
      clearlyFraudulentOverride: false,
      reviewRequired: false,
    };
  }

  const classification = ai.classification;
  if (!(classification in AI_SPAM_POINTS)) {
    return {
      points: 8,
      tier: 'ai_assessment_unavailable',
      explanation: `Unrecognized AI suspiciousSubmission classification "${classification}" → treated as unavailable (8/15).`,
      clearlyFraudulentOverride: false,
      reviewRequired: ai.reviewRequired,
    };
  }

  const points = AI_SPAM_POINTS[classification];
  return {
    points,
    tier: `ai_${classification}`,
    explanation: `AI suspiciousSubmission="${classification}" → ${points}/15. ${ai.reason || ''}`.trim(),
    clearlyFraudulentOverride: classification === 'highly_suspicious',
    reviewRequired: ai.reviewRequired || classification !== 'clean',
  };
}

/**
 * @param {object} signal
 * @param {object} [aiEvaluation]
 */
function scoreSpamIndicators(signal, aiEvaluation = {}) {
  const disposableCheck = checkDisposableDomain(signal?.email, extractDomain);
  const alreadyPenalizedDisposable = neverbounceAlreadyPenalizedDisposable(signal);
  const ai = resolveAiSuspiciousSubmission(aiEvaluation);

  const assessment = {
    disposableDomain: disposableCheck.disposableDomain,
    disposableDomainDetail: {
      domain: disposableCheck.domain,
      matchedDomain: disposableCheck.matchedDomain,
      source: disposableCheck.source,
      alreadyPenalizedUnderEmailValidity: alreadyPenalizedDisposable,
      appliedSpamPenalty: false,
    },
    aiSuspiciousSubmission: {
      available: ai.available,
      classification: ai.classification,
      reason: ai.reason,
      reviewRequired: ai.reviewRequired,
    },
    neverbounceResult: signal?.emailVerification?.result ?? null,
  };

  // Disposable domain → 0 on spam unless NeverBounce already applied disposable under email validity
  if (disposableCheck.disposableDomain && !alreadyPenalizedDisposable) {
    assessment.disposableDomainDetail.appliedSpamPenalty = true;
    const aiNote = ai.available
      ? ` AI also classified "${ai.classification}" (independent); disposable-domain penalty applied for spam.`
      : '';
    return categoryResult({
      category: 'spam_suspicious_indicators',
      maxPoints: MAX_POINTS,
      points: 0,
      tier: 'disposable_domain',
      explanation: `Disposable email domain detected via local Castle list mock (${disposableCheck.matchedDomain}) → 0/15. Source: ${disposableCheck.source.url}. NeverBounce had not already penalized disposable under email validity.${aiNote}`,
      meta: {
        clearlyFraudulentOverride: true,
        reviewRequired: true,
        assessment,
        warnings: [
          {
            code: 'disposable_email_domain',
            message: `Email domain matches disposable list mock (${disposableCheck.matchedDomain}).`,
            review_required: true,
            source: 'castle_disposable_domains_mock',
          },
        ],
      },
    });
  }

  const fromAi = scoreFromAi(ai);

  let explanation = fromAi.explanation;
  if (disposableCheck.disposableDomain && alreadyPenalizedDisposable) {
    explanation +=
      ' Disposable domain also matched local Castle mock, but spam was not zeroed again because NeverBounce result=disposable was already penalized under email validity (no double count).';
    assessment.disposableDomainDetail.appliedSpamPenalty = false;
  }

  return categoryResult({
    category: 'spam_suspicious_indicators',
    maxPoints: MAX_POINTS,
    points: fromAi.points,
    tier: fromAi.tier,
    explanation,
    meta: {
      clearlyFraudulentOverride: fromAi.clearlyFraudulentOverride,
      reviewRequired: fromAi.reviewRequired,
      assessment,
    },
  });
}

module.exports = {
  scoreSpamIndicators,
  MAX_POINTS,
  AI_SPAM_POINTS,
  resolveAiSuspiciousSubmission,
  neverbounceAlreadyPenalizedDisposable,
};
