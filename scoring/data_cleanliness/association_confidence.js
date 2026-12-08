'use strict';

const { categoryResult, isBlank } = require('../utils');

const MAX_POINTS = 25;

/**
 * Contact-to-company association confidence (25 pts).
 *
 * Approved rule: Marketo only webhooks Workato after Salesforce Contact and
 * Account IDs exist. Both IDs are required validation prerequisites. When both
 * are present, award the full 25 points.
 *
 * Workato does not query Salesforce or independently verify the association.
 * Scoring should not run when IDs are missing (validation stops processing).
 */
function scoreAssociationConfidence(signal) {
  const contactId = signal?.sfdc?.contactId;
  const accountId = signal?.sfdc?.accountId;
  const bothPresent = !isBlank(contactId) && !isBlank(accountId);

  if (!bothPresent) {
    return categoryResult({
      category: 'contact_company_association',
      maxPoints: MAX_POINTS,
      points: 0,
      tier: 'missing_sfdc_ids',
      explanation:
        'Salesforce Contact ID and/or Account ID missing → 0/25. Scoring should not normally run; validation must fail first. No Salesforce lookup attempted.',
    });
  }

  return categoryResult({
    category: 'contact_company_association',
    maxPoints: MAX_POINTS,
    points: 25,
    tier: 'sfdc_ids_present',
    explanation:
      'Both sfdc.contactId and sfdc.accountId present (Marketo prerequisite) → 25/25. No Salesforce lookup or independent association verification performed.',
  });
}

module.exports = { scoreAssociationConfidence, MAX_POINTS };
