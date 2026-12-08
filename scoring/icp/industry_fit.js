'use strict';

const { categoryResult } = require('../utils');

const MAX_POINTS = 25;

/** AI classification → ICP points */
const INDUSTRY_FIT_POINTS = {
  strong_direct: 25,
  clear_narrow: 20,
  some_relevant: 15,
  limited_unclear: 10,
  unknown: 6,
};

/**
 * Map AI industry-fit classification to points.
 * Does not exclude any industry by name.
 */
function scoreIndustryFit(aiEvaluation) {
  const classification =
    aiEvaluation?.evaluations?.industryFit?.classification || 'unknown';

  if (!(classification in INDUSTRY_FIT_POINTS)) {
    return categoryResult({
      category: 'industry_fit',
      maxPoints: MAX_POINTS,
      points: INDUSTRY_FIT_POINTS.unknown,
      tier: 'unknown',
      explanation: `Unrecognized industryFit classification "${classification}"; treated as unknown (6/25).`,
    });
  }

  const points = INDUSTRY_FIT_POINTS[classification];
  return categoryResult({
    category: 'industry_fit',
    maxPoints: MAX_POINTS,
    points,
    tier: classification,
    explanation: `AI industryFit="${classification}" → ${points}/${MAX_POINTS}.`,
  });
}

module.exports = { scoreIndustryFit, INDUSTRY_FIT_POINTS, MAX_POINTS };
