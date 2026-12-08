'use strict';

const { categoryResult } = require('../utils');

const MAX_POINTS = 20;

/** AI operationalComplexity → ICP points */
const FACILITY_COMPLEXITY_POINTS = {
  very_high: 20,
  high: 16,
  moderate: 12,
  low: 8,
  unknown: 4,
};

/**
 * Map AI facility/operational complexity. Does not use location count.
 */
function scoreFacilityComplexity(aiEvaluation) {
  const classification =
    aiEvaluation?.evaluations?.facilityProfile?.operationalComplexity ||
    'unknown';

  if (!(classification in FACILITY_COMPLEXITY_POINTS)) {
    return categoryResult({
      category: 'facility_operational_complexity',
      maxPoints: MAX_POINTS,
      points: FACILITY_COMPLEXITY_POINTS.unknown,
      tier: 'unknown',
      explanation: `Unrecognized operationalComplexity "${classification}"; treated as unknown (4/20).`,
    });
  }

  const points = FACILITY_COMPLEXITY_POINTS[classification];
  const facilityType =
    aiEvaluation?.evaluations?.facilityProfile?.facilityType || 'unknown';

  return categoryResult({
    category: 'facility_operational_complexity',
    maxPoints: MAX_POINTS,
    points,
    tier: classification,
    explanation: `AI operationalComplexity="${classification}" (facilityType="${facilityType}") → ${points}/${MAX_POINTS}. Location count is scored separately.`,
  });
}

module.exports = {
  scoreFacilityComplexity,
  FACILITY_COMPLEXITY_POINTS,
  MAX_POINTS,
};
