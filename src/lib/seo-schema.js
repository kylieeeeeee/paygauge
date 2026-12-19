// src/lib/seo-schema.js
// Pure Schema.org JSON-LD builders for PayGauge (WebApplication, FAQPage, WebPage).

import {
  LEGAL_LAST_UPDATED,
  SITE_BRAND,
  SITE_CONTACT_EMAIL,
  SITE_URL,
} from './site-config.js';

function getPublisher() {
  return {
    '@type': 'Organization',
    name: SITE_BRAND,
    url: SITE_URL,
    email: SITE_CONTACT_EMAIL,
  };
}

/**
 * Build a Schema.org WebApplication JSON-LD payload for calculator & tool pages.
 */
export function buildWebApplicationSchema({
  name,
  description,
  url,
  inLanguage = 'en',
  applicationCategory = 'FinanceApplication',
  priceCurrency = 'AUD',
  featureList = null,
}) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name,
    description,
    url,
    inLanguage,
    applicationCategory,
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency,
    },
    publisher: getPublisher(),
  };

  if (Array.isArray(featureList) && featureList.length > 0) {
    schema.featureList = featureList;
  }

  return schema;
}

/**
 * Build a Schema.org FAQPage JSON-LD payload from `{ question, answer }` entries.
 */
export function buildFaqPageSchema(items = []) {
  const mainEntity = items
    .filter((item) => item && item.question && item.answer)
    .map((item) => ({
      '@type': 'Question',
      name: String(item.question),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(item.answer),
      },
    }));

  if (mainEntity.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity,
  };
}

/**
 * Build a Schema.org WebPage / AboutPage JSON-LD payload for compliance & trust pages.
 */
export function buildWebPageSchema({
  type = 'WebPage',
  name,
  description,
  url,
  inLanguage = 'en',
  dateModified = LEGAL_LAST_UPDATED,
}) {
  return {
    '@context': 'https://schema.org',
    '@type': type,
    name,
    description,
    url,
    inLanguage,
    dateModified,
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_BRAND,
      url: SITE_URL,
    },
    publisher: getPublisher(),
  };
}
