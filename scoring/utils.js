'use strict';

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

function categoryResult({ category, maxPoints, points, tier, explanation, provisional = false, decisionNeeded = null, meta = {} }) {
  return {
    category,
    maxPoints,
    points,
    tier,
    explanation,
    provisional,
    decisionNeeded,
    ...meta,
  };
}

/**
 * Extract registrable-ish domain from an email or website string.
 * Keeps this deliberately simple (no public-suffix list dependency).
 */
function extractDomain(value) {
  if (isBlank(value)) return null;
  let s = String(value).trim().toLowerCase();
  if (s.includes('@')) {
    s = s.split('@').pop();
  }
  s = s.replace(/^https?:\/\//, '').replace(/^www\./, '');
  s = s.split('/')[0].split('?')[0].split('#')[0];
  s = s.replace(/:\d+$/, '');
  return s || null;
}

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
  'gmx.com',
  'mail.com',
]);

function isPersonalEmailDomain(domain) {
  if (!domain) return false;
  return PERSONAL_EMAIL_DOMAINS.has(domain.toLowerCase());
}

/** Basic RFC-inspired syntax check — does not prove deliverability. */
function hasValidEmailSyntax(email) {
  if (isBlank(email)) return false;
  // Local@domain with at least one dot in domain; rejects spaces and multiple @
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

/**
 * Explicit high-intent activity for the senior-executive ICP rule.
 * Uses signal fields first; AI signalIntent may corroborate but is not required
 * when signalType/formName already indicate demo / contact-sales.
 */
function isExplicitHighIntentActivity(signal, aiEvaluation) {
  const signalType = String(signal?.signalType || '').toLowerCase();
  const formName = String(signal?.formName || '').toLowerCase();

  const highIntentTypes = new Set([
    'demo_request',
    'contact_sales',
    'contact-sales',
    'request_demo',
  ]);

  if (highIntentTypes.has(signalType)) return true;

  if (
    formName.includes('demo') ||
    formName.includes('contact sales') ||
    formName.includes('contact-sales') ||
    formName.includes('talk to sales')
  ) {
    return true;
  }

  const intent = aiEvaluation?.evaluations?.signalIntent?.classification;
  const nature = String(aiEvaluation?.evaluations?.signalIntent?.nature || '').toLowerCase();
  if (intent === 'high' && (nature.includes('demo') || nature.includes('contact_sales') || nature.includes('contact-sales'))) {
    return true;
  }

  return false;
}

module.exports = {
  isBlank,
  categoryResult,
  extractDomain,
  isPersonalEmailDomain,
  hasValidEmailSyntax,
  isExplicitHighIntentActivity,
  PERSONAL_EMAIL_DOMAINS,
};
