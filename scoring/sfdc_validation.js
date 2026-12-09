'use strict';

/**
 * Salesforce ID presence checks for the signal scoring path.
 * Validation only — not a Salesforce API call or identity lookup.
 */

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

/**
 * @returns {{ ok: true } | { ok: false, missingFields: string[] }}
 */
function validateSfdcIds(signal) {
  const missingFields = [];
  if (isBlank(signal?.sfdc?.contactId)) {
    missingFields.push('sfdc.contactId');
  }
  if (isBlank(signal?.sfdc?.accountId)) {
    missingFields.push('sfdc.accountId');
  }
  if (missingFields.length > 0) {
    return { ok: false, missingFields };
  }
  return { ok: true };
}

/**
 * Error envelope when Marketo sent a signal without CRM association IDs.
 */
function buildValidationErrorResponse(signal, missingFields) {
  return {
    signalId: signal?.signalId ?? null,
    status: 'error',
    person: {
      email: signal?.email ?? null,
      firstName: signal?.person?.firstName ?? null,
      lastName: signal?.person?.lastName ?? null,
      jobTitle: signal?.person?.jobTitle ?? null,
      facilityLocation: signal?.person?.facilityLocation ?? null,
      contactId: signal?.sfdc?.contactId ?? null,
    },
    company: {
      name: signal?.company?.name ?? null,
      website: signal?.company?.website ?? null,
      industry: signal?.company?.industry ?? null,
      headquartersLocation: signal?.company?.headquartersLocation ?? null,
      physicalLocationCount: signal?.company?.physicalLocationCount ?? null,
      accountId: signal?.sfdc?.accountId ?? null,
    },
    decision: null,
    warnings: [],
    error: {
      code: 'missing_sfdc_ids',
      message:
        'Salesforce Contact ID and Account ID are required. Marketo must send the signal only after Lead-to-Contact conversion has succeeded.',
      source: 'validation',
      retryable: false,
      missingFields,
    },
  };
}

module.exports = {
  validateSfdcIds,
  buildValidationErrorResponse,
};
