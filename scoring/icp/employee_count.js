'use strict';

const { categoryResult, isBlank } = require('../utils');

const MAX_POINTS = 10;

/**
 * Supporting context only — not a substitute for physical location count.
 * Expects optional company.employeeCount on the signal (Marketo/enrichment).
 */
function scoreEmployeeCount(signal) {
  const raw = signal?.company?.employeeCount;
  const count = typeof raw === 'number' ? raw : Number(raw);

  if (isBlank(raw) || Number.isNaN(count) || count < 1) {
    return categoryResult({
      category: 'employee_count',
      maxPoints: MAX_POINTS,
      points: 2,
      tier: '1_to_99_or_unknown',
      explanation:
        'Employee count missing, invalid, or < 1; scored as 1–99 or unknown (2/10). Not used as a proxy for physical locations.',
    });
  }

  let points;
  let tier;
  if (count >= 5000) {
    points = 10;
    tier = '5000_or_more';
  } else if (count >= 1000) {
    points = 8;
    tier = '1000_to_4999';
  } else if (count >= 500) {
    points = 6;
    tier = '500_to_999';
  } else if (count >= 100) {
    points = 4;
    tier = '100_to_499';
  } else {
    points = 2;
    tier = '1_to_99_or_unknown';
  }

  return categoryResult({
    category: 'employee_count',
    maxPoints: MAX_POINTS,
    points,
    tier,
    explanation: `company.employeeCount=${count} → ${points}/${MAX_POINTS} (${tier}).`,
  });
}

module.exports = { scoreEmployeeCount, MAX_POINTS };
