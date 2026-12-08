'use strict';

/**
 * Local / mocked disposable-email domain lookup for the prototype.
 *
 * Source (maintained externally — do not treat this file as the full list):
 *   https://github.com/castle/disposable-email-domains
 *
 * This module ships a small representative subset for offline deterministic checks.
 * It does NOT fetch the remote repository or make live HTTP requests.
 * In production, refresh from the Castle list (or a cached export) on a controlled
 * schedule for signal scoring; keep credentials and network access out of this repo.
 */

const DISPOSABLE_DOMAIN_SOURCE = {
  name: 'castle/disposable-email-domains',
  url: 'https://github.com/castle/disposable-email-domains',
  mode: 'local_mock_subset',
  liveFetch: false,
};

/** Representative subset only — not the complete Castle list. */
const DISPOSABLE_DOMAINS_MOCK = new Set([
  '0-mail.com',
  '10minutemail.com',
  '20minutemail.com',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'mailinator.com',
  'mailinator.net',
  'tempmail.com',
  'temp-mail.org',
  'throwawaymail.com',
  'trashmail.com',
  'yopmail.com',
  'sharklasers.com',
  'getnada.com',
  'dispostable.com',
  'maildrop.cc',
  'fakeinbox.com',
  'mailnesia.com',
  'mintemail.com',
  'mytemp.email',
]);

/**
 * @returns {{
 *   disposableDomain: boolean,
 *   domain: string|null,
 *   matchedDomain: string|null,
 *   source: object
 * }}
 */
function checkDisposableDomain(email, domainExtractor) {
  const domain = domainExtractor(email);
  if (!domain) {
    return {
      disposableDomain: false,
      domain: null,
      matchedDomain: null,
      source: { ...DISPOSABLE_DOMAIN_SOURCE },
    };
  }

  const matched = DISPOSABLE_DOMAINS_MOCK.has(domain.toLowerCase());
  return {
    disposableDomain: matched,
    domain,
    matchedDomain: matched ? domain.toLowerCase() : null,
    source: { ...DISPOSABLE_DOMAIN_SOURCE },
  };
}

module.exports = {
  DISPOSABLE_DOMAIN_SOURCE,
  DISPOSABLE_DOMAINS_MOCK,
  checkDisposableDomain,
};
