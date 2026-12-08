'use strict';

const { categoryResult, isBlank } = require('../utils');

const MAX_POINTS = 30;

/**
 * Score company physical location count (not employee count).
 * No global-presence modifier.
 */
function scorePhysicalLocations(signal) {
  const raw = signal?.company?.physicalLocationCount;
  const count = typeof raw === 'number' ? raw : Number(raw);

  if (isBlank(raw) || Number.isNaN(count) || count < 1) {
    return categoryResult({
      category: 'physical_location_count',
      maxPoints: MAX_POINTS,
      points: 6,
      tier: 'one_or_unknown',
      explanation:
        'Physical location count is missing, invalid, or less than 1; scored as 1 or unknown (6/30). Employee count is not used.',
    });
  }

  let points;
  let tier;
  if (count >= 20) {
    points = 30;
    tier = '20_or_more';
  } else if (count >= 10) {
    points = 24;
    tier = '10_to_19';
  } else if (count >= 5) {
    points = 18;
    tier = '5_to_9';
  } else if (count >= 2) {
    points = 12;
    tier = '2_to_4';
  } else {
    points = 6;
    tier = 'one_or_unknown';
  }

  return categoryResult({
    category: 'physical_location_count',
    maxPoints: MAX_POINTS,
    points,
    tier,
    explanation: `Company physicalLocationCount=${count} → ${points}/${MAX_POINTS} (${tier}).`,
  });
}

module.exports = { scorePhysicalLocations, MAX_POINTS };
