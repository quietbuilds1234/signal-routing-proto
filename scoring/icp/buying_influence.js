'use strict';

const { categoryResult, isExplicitHighIntentActivity } = require('../utils');

const MAX_POINTS = 15;

/**
 * Approved ICP buying-influence tiers (AI role class + deterministic high-intent rule).
 *
 * - senior_executive + explicit high-intent activity → 15
 * - relevant_senior_leader → 13 (role must be product/use-case relevant)
 * - relevant_director → 11
 * - relevant_manager → 8
 * - unrelated → 4
 * - unknown → 4
 *
 * A senior title alone does NOT qualify for 13. AI should use relevant_senior_leader
 * only when the role is relevant; otherwise senior_executive (without high-intent)
 * or unrelated → 4.
 */
const BUYING_INFLUENCE_POINTS = {
  senior_executive: 4,
  relevant_senior_leader: 13,
  relevant_director: 11,
  relevant_manager: 8,
  unrelated: 4,
  unknown: 4,
};

/**
 * Contact buying influence points from AI role class + deterministic high-intent rule.
 */
function scoreBuyingInfluence(signal, aiEvaluation) {
  const classification =
    aiEvaluation?.evaluations?.buyingInfluence?.classification || 'unknown';

  const highIntent = isExplicitHighIntentActivity(signal, aiEvaluation);

  if (classification === 'senior_executive' && highIntent) {
    return categoryResult({
      category: 'contact_buying_influence',
      maxPoints: MAX_POINTS,
      points: 15,
      tier: 'senior_executive_high_intent',
      explanation:
        'AI buyingInfluence="senior_executive" with explicit high-intent activity (demo/contact-sales) → 15/15. Senior title alone is not enough for 13; high-intent unlocks 15.',
    });
  }

  if (!(classification in BUYING_INFLUENCE_POINTS)) {
    return categoryResult({
      category: 'contact_buying_influence',
      maxPoints: MAX_POINTS,
      points: BUYING_INFLUENCE_POINTS.unknown,
      tier: 'unknown',
      explanation: `Unrecognized buyingInfluence "${classification}"; treated as unknown (4/15).`,
    });
  }

  const points = BUYING_INFLUENCE_POINTS[classification];
  const note =
    classification === 'senior_executive' && !highIntent
      ? ' Senior title without explicit high-intent and without relevant_senior_leader classification → 4/15 (not automatically 13).'
      : '';

  return categoryResult({
    category: 'contact_buying_influence',
    maxPoints: MAX_POINTS,
    points,
    tier: classification,
    explanation: `AI buyingInfluence="${classification}" → ${points}/${MAX_POINTS}.${note}`,
  });
}

module.exports = {
  scoreBuyingInfluence,
  BUYING_INFLUENCE_POINTS,
  MAX_POINTS,
};
