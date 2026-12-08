/**
 * Reference mock: SFDC ID validation helpers + ZoomInfo enrich contracts.
 *
 * Architectural role: documents/mocks the **global Marketo person data-quality** enrichment
 * process (assumed upstream of signal creation)—not a signal-recipe Workato step.
 * The signal-creation Workato recipe must not call ZoomInfo; it consumes stored results
 * already present on the Marketo person / webhook payload.
 *
 * Docs: Contact Enrich / Company Enrich GTM Data API. Marketo values win; fill gaps only.
 * Outcomes: match | no_match | error. Usage:
 *   ZOOMINFO_MOCK_SCENARIO=match|no_match|error \
 *     node enrichment/zoominfo_enrichment.js [signal.json]
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ZOOMINFO_CONFIG = {
  // Placeholder only — global person DQ process would use a secure connection (not signal recipe)
  oauthBearerToken: 'ZOOMINFO_OAUTH_BEARER_TOKEN_PLACEHOLDER',
  contactEnrich: {
    method: 'POST',
    url: 'https://api.zoominfo.com/gtm/data/v1/contacts/enrich',
    docs: 'https://docs.gtm.ai/reference/enrichinterface_enrichcontact',
  },
  companyEnrich: {
    method: 'POST',
    url: 'https://api.zoominfo.com/gtm/data/v1/companies/enrich',
    docs: 'https://docs.gtm.ai/reference/enrichinterface_enrichcompany',
  },
  timeoutMs: 5000,
};

const ENRICHMENT_TRIGGERS = {
  jobTitle: (signal) => signal?.person?.jobTitle,
  industry: (signal) => signal?.company?.industry,
};

/** True when Job Title or Industry is blank. */
function needsEnrichment(signal) {
  const jobTitle = ENRICHMENT_TRIGGERS.jobTitle(signal);
  const industry = ENRICHMENT_TRIGGERS.industry(signal);
  return isBlank(jobTitle) || isBlank(industry);
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

/**
 * Prerequisite check: both Salesforce IDs must be present on the Marketo payload.
 * This is validation only — not enrichment, scoring, or a Salesforce API call.
 *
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
 * Validation error when Marketo sent a signal without CRM association IDs.
 * Retains whatever IDs were supplied for troubleshooting; does not call Salesforce.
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

/**
 * Mock ZoomInfo enrich response. Entitled fields vary by account.
 * @returns {Promise<{ status: 'match'|'no_match'|'error', data?: object, error?: object }>}
 */
async function callZoomInfoEnrichment(email, config = ZOOMINFO_CONFIG) {
  const scenario = (process.env.ZOOMINFO_MOCK_SCENARIO || 'match').toLowerCase();

  if (
    config.oauthBearerToken &&
    !String(config.oauthBearerToken).includes('PLACEHOLDER')
  ) {
    throw new Error(
      'Refusing to run with a non-placeholder ZoomInfo OAuth token in the prototype. Use Workato connections for live calls.'
    );
  }

  await simulateLatency(50);

  if (scenario === 'error') {
    return {
      status: 'error',
      error: {
        code: 'zoominfo_timeout',
        message: 'ZoomInfo GTM Data API request timed out or failed.',
        retryable: true,
        operations: ['contact_enrich', 'company_enrich'],
      },
    };
  }

  if (scenario === 'no_match') {
    return {
      status: 'no_match',
      data: {
        matched: false,
        email,
        contact: null,
        company: null,
        operations: {
          contactEnrich: { mock: true, endpoint: config.contactEnrich.url },
          companyEnrich: { mock: true, endpoint: config.companyEnrich.url },
        },
      },
    };
  }

  // Default mock match (not live API)
  return {
    status: 'match',
    data: {
      matched: true,
      email,
      _mock: true,
      operations: {
        contactEnrich: {
          mock: true,
          method: config.contactEnrich.method,
          endpoint: config.contactEnrich.url,
        },
        companyEnrich: {
          mock: true,
          method: config.companyEnrich.method,
          endpoint: config.companyEnrich.url,
        },
      },
      contact: {
        jobTitle: 'Director of Physical Security',
        firstName: 'Alex',
        lastName: 'Rivera',
      },
      company: {
        name: 'Northwind Facilities Group',
        website: 'northwind-facilities.example',
        industry: 'Commercial Real Estate',
        headquartersLocation: 'Dallas, TX',
        physicalLocationCount: 14,
        employeeCount: 1200,
      },
    },
  };
}

function simulateLatency(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Merge ZoomInfo data into the signal without overwriting Marketo values.
 * Records original vs enrichment values for audit / discrepancy review.
 */
function mergeEnrichment(signal, zoomInfoResult) {
  const original = {
    person: {
      firstName: signal?.person?.firstName ?? null,
      lastName: signal?.person?.lastName ?? null,
      jobTitle: signal?.person?.jobTitle ?? null,
      facilityLocation: signal?.person?.facilityLocation ?? null,
    },
    company: {
      industry: signal?.company?.industry ?? null,
      name: signal?.company?.name ?? null,
      website: signal?.company?.website ?? null,
      headquartersLocation: signal?.company?.headquartersLocation ?? null,
      physicalLocationCount: signal?.company?.physicalLocationCount ?? null,
      employeeCount: signal?.company?.employeeCount ?? null,
    },
  };

  const enriched = structuredClone(signal);
  enriched.person = enriched.person || {};
  enriched.company = enriched.company || {};

  const ziContact = zoomInfoResult?.data?.contact || {};
  const ziCompany = zoomInfoResult?.data?.company || {};

  const applied = {};
  const discrepancies = [];

  if (isBlank(enriched.person.jobTitle) && !isBlank(ziContact.jobTitle)) {
    enriched.person.jobTitle = ziContact.jobTitle;
    applied['person.jobTitle'] = ziContact.jobTitle;
  } else if (
    !isBlank(enriched.person.jobTitle) &&
    !isBlank(ziContact.jobTitle) &&
    normalize(enriched.person.jobTitle) !== normalize(ziContact.jobTitle)
  ) {
    discrepancies.push({
      field: 'person.jobTitle',
      marketo: enriched.person.jobTitle,
      zoominfo: ziContact.jobTitle,
      resolution: 'kept_marketo',
    });
  }

  const companyFields = [
    'industry',
    'name',
    'website',
    'headquartersLocation',
    'physicalLocationCount',
    'employeeCount',
  ];

  for (const field of companyFields) {
    const current = enriched.company[field];
    const fromZi = ziCompany[field];
    if (isBlank(current) && !isBlank(fromZi)) {
      enriched.company[field] = fromZi;
      applied[`company.${field}`] = fromZi;
    } else if (
      !isBlank(current) &&
      !isBlank(fromZi) &&
      normalize(current) !== normalize(fromZi)
    ) {
      discrepancies.push({
        field: `company.${field}`,
        marketo: current,
        zoominfo: fromZi,
        resolution: 'kept_marketo',
      });
    }
  }

  enriched.enrichment = {
    provider: 'zoominfo',
    status: zoomInfoResult.status,
    matched: zoomInfoResult.status === 'match',
    matchedOn: 'email',
    email: signal.email,
    original,
    applied,
    returned: zoomInfoResult.data || null,
    discrepancies,
  };

  return enriched;
}

function normalize(value) {
  if (typeof value === 'number') return String(value);
  return String(value).trim().toLowerCase();
}

/** ZoomInfo technical error response (not a data-cleanliness finding). */
function buildTechnicalErrorResponse(signal, enrichmentError) {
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
      code: enrichmentError?.code || 'enrichment_failed',
      message:
        enrichmentError?.message ||
        'A technical error occurred during ZoomInfo enrichment.',
      source: 'zoominfo',
      retryable: enrichmentError?.retryable ?? true,
    },
  };
}

/**
 * Validate SFDC IDs, then mock-enrich when needed.
 * Outcomes: validation_error | skipped | enriched | continue_no_match | error
 */
async function processIncomingSignal(signal) {
  const sfdcCheck = validateSfdcIds(signal);
  if (!sfdcCheck.ok) {
    return {
      outcome: 'validation_error',
      response: buildValidationErrorResponse(signal, sfdcCheck.missingFields),
    };
  }
  return enrichSignal(signal);
}

/** ZoomInfo enrichment only (after SFDC validation). */
async function enrichSignal(signal) {
  if (!needsEnrichment(signal)) {
    return {
      outcome: 'skipped',
      signal: {
        ...signal,
        enrichment: {
          provider: 'zoominfo',
          status: 'skipped',
          reason: 'job_title_and_industry_present',
        },
      },
    };
  }

  const zoomInfoResult = await callZoomInfoEnrichment(signal.email);

  if (zoomInfoResult.status === 'error') {
    return {
      outcome: 'error',
      response: buildTechnicalErrorResponse(signal, zoomInfoResult.error),
    };
  }

  if (zoomInfoResult.status === 'no_match') {
    const continued = structuredClone(signal);
    continued.enrichment = {
      provider: 'zoominfo',
      status: 'no_match',
      matched: false,
      matchedOn: 'email',
      email: signal.email,
      original: {
        person: {
          firstName: signal?.person?.firstName ?? null,
          lastName: signal?.person?.lastName ?? null,
          jobTitle: signal?.person?.jobTitle ?? null,
          facilityLocation: signal?.person?.facilityLocation ?? null,
        },
        company: {
          industry: signal?.company?.industry ?? null,
          name: signal?.company?.name ?? null,
          website: signal?.company?.website ?? null,
          headquartersLocation: signal?.company?.headquartersLocation ?? null,
          physicalLocationCount: signal?.company?.physicalLocationCount ?? null,
          employeeCount: signal?.company?.employeeCount ?? null,
        },
      },
      applied: {},
      returned: zoomInfoResult.data,
      discrepancies: [],
    };
    return { outcome: 'continue_no_match', signal: continued };
  }

  return {
    outcome: 'enriched',
    signal: mergeEnrichment(signal, zoomInfoResult),
  };
}

async function main() {
  const inputPath =
    process.argv[2] ||
    path.join(__dirname, '..', 'examples', 'inputs', 'incomplete_signal.json');

  const absolutePath = path.resolve(inputPath);
  const signal = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));

  const result = await processIncomingSignal(signal);
  console.log(JSON.stringify(result, null, 2));

  if (result.outcome === 'error' || result.outcome === 'validation_error') {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = {
  ZOOMINFO_CONFIG,
  validateSfdcIds,
  buildValidationErrorResponse,
  needsEnrichment,
  callZoomInfoEnrichment,
  mergeEnrichment,
  processIncomingSignal,
  enrichSignal,
  buildTechnicalErrorResponse,
};
