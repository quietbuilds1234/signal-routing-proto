'use strict';

const {
  categoryResult,
  extractDomain,
  isPersonalEmailDomain,
  isBlank,
} = require('../utils');

const MAX_POINTS = 30;

const DOMAIN_MISMATCH_WARNING = {
  code: 'company_domain_mismatch',
  message: 'ZoomInfo returned a conflicting company domain.',
  review_required: true,
};

/**
 * Email domain / company domain scoring (approved tiers).
 *
 * - Exact company-domain match (email domain equals company website host): 30
 * - Known subsidiary/affiliated domain (metadata.affiliatedDomains): 25
 * - Personal email with company website provided: 15
 * - Company domain cannot be assessed against email: 15
 * - ZoomInfo returns conflicting company domain: 5 + review warning
 *
 * Do NOT auto-flag or auto-penalize every email≠website difference.
 * Payload string comparison is not independent domain verification.
 * Preserve submitted and enriched values (no overwrite here).
 */
function hasZoomInfoDomainConflict(signal) {
  const enrichment = signal?.enrichment;
  if (!enrichment || enrichment.status === 'skipped' || enrichment.status === 'no_match') {
    return false;
  }

  const discrepancies = enrichment.discrepancies || [];
  if (discrepancies.some((d) => d.field === 'company.website')) {
    return true;
  }

  const marketoWebsite = extractDomain(signal?.company?.website);
  const ziWebsite = extractDomain(enrichment?.returned?.company?.website);
  const emailDomain = extractDomain(signal?.email);

  if (
    marketoWebsite &&
    ziWebsite &&
    emailDomain &&
    emailDomain === ziWebsite &&
    emailDomain !== marketoWebsite
  ) {
    return true;
  }

  return false;
}

function scoreDomainMatch(signal) {
  const emailDomain = extractDomain(signal?.email);
  const companyDomain = extractDomain(signal?.company?.website);
  const affiliated = (signal?.metadata?.affiliatedDomains || [])
    .map(extractDomain)
    .filter(Boolean);

  const warnings = [];

  if (hasZoomInfoDomainConflict(signal)) {
    warnings.push({ ...DOMAIN_MISMATCH_WARNING });
    return categoryResult({
      category: 'email_domain_company_match',
      maxPoints: MAX_POINTS,
      points: 5,
      tier: 'zoominfo_domain_conflict',
      explanation:
        'ZoomInfo returned a conflicting company domain → 5/30 with review warning. Submitted Marketo and ZoomInfo values are preserved; nothing was overwritten.',
      meta: { warnings, emailDomain, companyDomain },
    });
  }

  if (!emailDomain) {
    return categoryResult({
      category: 'email_domain_company_match',
      maxPoints: MAX_POINTS,
      points: 15,
      tier: 'company_domain_cannot_be_verified',
      explanation:
        'Email domain could not be parsed → 15/30 (company domain cannot be assessed). Payload parsing only; not independent domain verification.',
      meta: { warnings, emailDomain, companyDomain },
    });
  }

  if (isPersonalEmailDomain(emailDomain) && !isBlank(signal?.company?.website)) {
    return categoryResult({
      category: 'email_domain_company_match',
      maxPoints: MAX_POINTS,
      points: 15,
      tier: 'personal_email_with_company_website',
      explanation: `Personal email domain (${emailDomain}) with company website supplied → 15/30. Not treated as proof the person is unrelated to the company.`,
      meta: { warnings, emailDomain, companyDomain },
    });
  }

  if (!companyDomain) {
    return categoryResult({
      category: 'email_domain_company_match',
      maxPoints: MAX_POINTS,
      points: 15,
      tier: 'company_domain_cannot_be_verified',
      explanation:
        'Company website missing or unparseable → 15/30 (company domain cannot be assessed).',
      meta: { warnings, emailDomain, companyDomain },
    });
  }

  if (emailDomain === companyDomain) {
    return categoryResult({
      category: 'email_domain_company_match',
      maxPoints: MAX_POINTS,
      points: 30,
      tier: 'exact_company_domain_match',
      explanation: `Email domain (${emailDomain}) exactly matches company website host (${companyDomain}) → 30/30. Comparison of supplied payload fields only; not an independent verification service.`,
      meta: { warnings, emailDomain, companyDomain },
    });
  }

  if (affiliated.includes(emailDomain)) {
    return categoryResult({
      category: 'email_domain_company_match',
      maxPoints: MAX_POINTS,
      points: 25,
      tier: 'affiliated_domain',
      explanation: `Email domain (${emailDomain}) listed in metadata.affiliatedDomains for company host (${companyDomain}) → 25/30.`,
      meta: { warnings, emailDomain, companyDomain },
    });
  }

  // Email host ≠ company website host, and not affiliated/personal.
  // Approved: do not auto-penalize or auto-warn — treat as cannot assess (15).
  return categoryResult({
    category: 'email_domain_company_match',
    maxPoints: MAX_POINTS,
    points: 15,
    tier: 'company_domain_cannot_be_verified',
    explanation: `Email domain (${emailDomain}) differs from company website host (${companyDomain}) and is not listed as affiliated → 15/30 (cannot assess). No automatic mismatch penalty or warning. Values preserved.`,
    meta: { warnings, emailDomain, companyDomain },
  });
}

module.exports = {
  scoreDomainMatch,
  DOMAIN_MISMATCH_WARNING,
  hasZoomInfoDomainConflict,
  MAX_POINTS,
};
