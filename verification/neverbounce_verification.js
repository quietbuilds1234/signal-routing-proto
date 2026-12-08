/**
 * Reference mock: NeverBounce v4 verify contract + normalization.
 *
 * Architectural role: documents/mocks email verification for the **global Marketo person
 * data-quality** process (assumed upstream of signal creation)—not a signal-recipe step.
 * The signal-creation Workato recipe must not call NeverBounce; it scores using the
 * previously stored result on the webhook payload (`emailVerification`).
 *
 * Docs: https://developers.neverbounce.com/v4/docs/verifying-an-email
 * Usage:
 *   NEVERBOUNCE_MOCK_SCENARIO=valid|invalid|disposable|catchall|unknown|timeout|error \
 *     node verification/neverbounce_verification.js [email]
 */

'use strict';

const NEVERBOUNCE_CONFIG = {
  // Placeholder only — global person DQ process would use a secure connection (not signal recipe)
  apiKey: 'NEVERBOUNCE_API_KEY_PLACEHOLDER',
  endpoint: 'https://api.neverbounce.com/v4/single/check',
  method: 'GET',
  timeoutMs: 10000, // treat timeouts as unknown
};

const RESULT_VALUES = ['valid', 'invalid', 'disposable', 'catchall', 'unknown'];

/** Mock NeverBounce v4 success bodies (not live traffic). */
const MOCK_SUCCESS_RESPONSES = {
  valid: {
    _mock: true,
    status: 'success',
    result: 'valid',
    flags: ['has_dns', 'has_dns_mx'],
    suggested_correction: '',
    retry_token: '',
    execution_time: 412,
  },
  invalid: {
    _mock: true,
    status: 'success',
    result: 'invalid',
    flags: ['has_dns', 'has_dns_mx'],
    suggested_correction: '',
    retry_token: '',
    execution_time: 388,
  },
  disposable: {
    _mock: true,
    status: 'success',
    result: 'disposable',
    flags: ['has_dns', 'has_dns_mx', 'disposable_email'],
    suggested_correction: '',
    retry_token: '',
    execution_time: 355,
  },
  catchall: {
    _mock: true,
    status: 'success',
    result: 'catchall',
    flags: ['has_dns', 'has_dns_mx', 'smtp_connectable'],
    suggested_correction: '',
    retry_token: '',
    execution_time: 920,
  },
  unknown: {
    _mock: true,
    status: 'success',
    result: 'unknown',
    flags: ['has_dns'],
    suggested_correction: '',
    retry_token: '',
    execution_time: 1102,
  },
};

function simulateLatency(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Normalize NeverBounce v4 body → emailVerification (result + flags only). */
function normalizeNeverBounceResponse(email, providerBody, technical = null) {
  const flags = Array.isArray(providerBody?.flags) ? [...providerBody.flags] : [];
  let result = providerBody?.result ?? null;

  if (technical?.treatedAs === 'unknown') {
    result = 'unknown';
  }

  const raw = providerBody
    ? {
        status: providerBody.status ?? null,
        result: providerBody.result ?? null,
        flags,
        suggested_correction: providerBody.suggested_correction ?? '',
        retry_token: providerBody.retry_token ?? '',
        execution_time: providerBody.execution_time ?? null,
        _mock: providerBody._mock === true,
      }
    : null;

  return {
    provider: 'neverbounce',
    email,
    result,
    flags,
    suggestedCorrection: providerBody?.suggested_correction ?? '',
    executionTimeMs:
      typeof providerBody?.execution_time === 'number'
        ? providerBody.execution_time
        : null,
    raw,
    technical,
  };
}

/**
 * Mock NeverBounce verify. @returns outcome verified|timeout|error + emailVerification
 */
async function verifyEmailWithNeverBounce(email, config = NEVERBOUNCE_CONFIG) {
  const scenario = (
    process.env.NEVERBOUNCE_MOCK_SCENARIO || 'valid'
  ).toLowerCase();

  if (config.apiKey && !String(config.apiKey).includes('PLACEHOLDER')) {
    throw new Error(
      'Refusing to run with a non-placeholder NeverBounce API key in the prototype. Use Workato secrets for live calls.'
    );
  }

  await simulateLatency(40);

  if (scenario === 'timeout') {
    const emailVerification = normalizeNeverBounceResponse(
      email,
      {
        _mock: true,
        status: 'timeout',
        result: 'unknown',
        flags: [],
        suggested_correction: '',
        retry_token: '',
        execution_time: null,
      },
      {
        kind: 'timeout',
        message:
          'NeverBounce request timed out. Per NeverBounce guidance, treated as result=unknown for scoring (not invalid).',
        treatedAs: 'unknown',
        retryable: true,
      }
    );
    return { outcome: 'timeout', emailVerification };
  }

  if (scenario === 'error') {
    const emailVerification = normalizeNeverBounceResponse(email, null, {
      kind: 'api_error',
      message:
        'NeverBounce API error. Not interpreted as an invalid email. Scoring may treat verification as unknown.',
      treatedAs: 'unknown',
      retryable: true,
      code: 'neverbounce_api_error',
    });
    return {
      outcome: 'error',
      emailVerification,
      response: {
        signalId: null,
        status: 'error',
        decision: null,
        warnings: [],
        error: {
          code: 'neverbounce_api_error',
          message:
            'NeverBounce API request failed. This is a technical error, not an invalid-email data-quality finding.',
          source: 'neverbounce',
          retryable: true,
        },
        emailVerification,
      },
    };
  }

  const body = MOCK_SUCCESS_RESPONSES[scenario] || MOCK_SUCCESS_RESPONSES.valid;
  if (!RESULT_VALUES.includes(body.result)) {
    throw new Error(`Unexpected NeverBounce mock result: ${body.result}`);
  }

  return {
    outcome: 'verified',
    emailVerification: normalizeNeverBounceResponse(email, body, null),
  };
}

/** Attach emailVerification onto a cloned signal. */
async function attachEmailVerification(signal) {
  const result = await verifyEmailWithNeverBounce(signal?.email);
  const next = structuredClone(signal);
  next.emailVerification = result.emailVerification;
  return { ...result, signal: next };
}

async function main() {
  const email = process.argv[2] || 'jordan.lee@brightpath-retail.example';
  const result = await verifyEmailWithNeverBounce(email);
  console.log(JSON.stringify(result, null, 2));
  if (result.outcome === 'error') process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  });
}

module.exports = {
  NEVERBOUNCE_CONFIG,
  RESULT_VALUES,
  MOCK_SUCCESS_RESPONSES,
  normalizeNeverBounceResponse,
  verifyEmailWithNeverBounce,
  attachEmailVerification,
};
