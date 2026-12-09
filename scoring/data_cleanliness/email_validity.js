'use strict';

const { categoryResult, hasValidEmailSyntax } = require('../utils');

const MAX_POINTS = 30;

/**
 * Email validity (30 pts) from the **previously stored** NeverBounce result on the signal
 * payload (global person data-quality process) + separate syntax check.
 * The signal recipe does not call NeverBounce.
 *
 * Prefer signal.emailVerification from upstream person DQ when present.
 * Expected shape: { result, flags?, technical? }.
 * Result values: valid | invalid | disposable | catchall | unknown
 *
 * Partial catchall / unknown points are provisional. Timeout/API error on a stored
 * technical result ≠ invalid email. Missing verification → provisional unknown (15).
 */
const NEVERBOUNCE_POINTS = {
  valid: 30,
  invalid: 0,
  disposable: 0,
  catchall: 18, // PROVISIONAL partial
  unknown: 15, // PROVISIONAL partial
};

function resolveEmailVerification(signal) {
  return signal?.emailVerification || null;
}

function scoreEmailValidity(signal) {
  const email = signal?.email;
  const syntaxOk = hasValidEmailSyntax(email);
  const verification = resolveEmailVerification(signal);

  if (!syntaxOk) {
    return categoryResult({
      category: 'email_validity',
      maxPoints: MAX_POINTS,
      points: 0,
      tier: 'invalid_syntax',
      explanation:
        'Email failed basic syntax validation → 0/30. Syntax is checked separately from NeverBounce and does not prove deliverability.',
      meta: {
        syntaxValid: false,
        neverbounceResult: verification?.result ?? null,
      },
    });
  }

  // Technical NeverBounce failure/timeout: never treat as invalid email
  if (verification?.technical) {
    const treatedAs = verification.technical.treatedAs || 'unknown';
    const points = NEVERBOUNCE_POINTS[treatedAs] ?? NEVERBOUNCE_POINTS.unknown;
    return categoryResult({
      category: 'email_validity',
      maxPoints: MAX_POINTS,
      points,
      tier: `neverbounce_${verification.technical.kind}_as_${treatedAs}`,
      provisional: treatedAs === 'catchall' || treatedAs === 'unknown',
      decisionNeeded:
        treatedAs === 'unknown'
          ? 'Confirm partial points for NeverBounce unknown / timeout-as-unknown (currently 15/30).'
          : null,
      explanation: `NeverBounce technical ${verification.technical.kind}: not scored as invalid. Treated as ${treatedAs} → ${points}/${MAX_POINTS}. ${verification.technical.message || ''}`,
      meta: {
        syntaxValid: true,
        neverbounceResult: verification.result,
        technical: verification.technical,
        flags: verification.flags || [],
      },
    });
  }

  if (!verification || !verification.result) {
    return categoryResult({
      category: 'email_validity',
      maxPoints: MAX_POINTS,
      points: NEVERBOUNCE_POINTS.unknown,
      tier: 'verification_missing',
      provisional: true,
      decisionNeeded:
        'Confirm partial points when NeverBounce verification is absent (currently 15/30 as unknown).',
      explanation: `Valid syntax but no NeverBounce emailVerification on signal → ${NEVERBOUNCE_POINTS.unknown}/${MAX_POINTS} (treated as unknown). Syntax does not prove deliverability.`,
      meta: {
        syntaxValid: true,
        neverbounceResult: null,
      },
    });
  }

  const result = verification.result;
  if (!(result in NEVERBOUNCE_POINTS)) {
    return categoryResult({
      category: 'email_validity',
      maxPoints: MAX_POINTS,
      points: NEVERBOUNCE_POINTS.unknown,
      tier: 'unrecognized_neverbounce_result',
      provisional: true,
      explanation: `Unrecognized NeverBounce result "${result}"; treated as unknown → ${NEVERBOUNCE_POINTS.unknown}/${MAX_POINTS}.`,
      meta: {
        syntaxValid: true,
        neverbounceResult: result,
        flags: verification.flags || [],
      },
    });
  }

  const points = NEVERBOUNCE_POINTS[result];
  const provisional = result === 'catchall' || result === 'unknown';

  return categoryResult({
    category: 'email_validity',
    maxPoints: MAX_POINTS,
    points,
    tier: `neverbounce_${result}`,
    provisional,
    decisionNeeded: provisional
      ? `Confirm partial points for NeverBounce result="${result}" (currently ${points}/30). Do not auto-block catchall or unknown.`
      : null,
    explanation: `Syntax valid; NeverBounce result="${result}" → ${points}/${MAX_POINTS}. Flags preserved from provider; catchall/unknown are not auto-blocked.`,
    meta: {
      syntaxValid: true,
      neverbounceResult: result,
      flags: verification.flags || [],
      provider: 'neverbounce',
    },
  });
}

module.exports = {
  scoreEmailValidity,
  MAX_POINTS,
  NEVERBOUNCE_POINTS,
  resolveEmailVerification,
};
