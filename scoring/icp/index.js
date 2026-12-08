'use strict';

const { scorePhysicalLocations } = require('./physical_locations');
const { scoreIndustryFit } = require('./industry_fit');
const { scoreFacilityComplexity } = require('./facility_complexity');
const { scoreBuyingInfluence } = require('./buying_influence');
const { scoreEmployeeCount } = require('./employee_count');

/**
 * Deterministic ICP score (0–100) from signal fields + AI classifications.
 */
function scoreIcp(signal, aiEvaluation) {
  const categories = [
    scorePhysicalLocations(signal),
    scoreIndustryFit(aiEvaluation),
    scoreFacilityComplexity(aiEvaluation),
    scoreBuyingInfluence(signal, aiEvaluation),
    scoreEmployeeCount(signal),
  ];

  const total = categories.reduce((sum, c) => sum + c.points, 0);
  const decisionNeeded = categories
    .filter((c) => c.decisionNeeded)
    .map((c) => c.decisionNeeded);

  return {
    total,
    maxTotal: 100,
    categories,
    provisional: categories.some((c) => c.provisional),
    decisionNeeded: decisionNeeded.length ? decisionNeeded : [],
    explanation: `ICP ${total}/100 = ${categories
      .map((c) => `${c.category}:${c.points}`)
      .join(' + ')}.`,
  };
}

module.exports = { scoreIcp };
