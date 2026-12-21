// src/lib/seo-schema.js
// Pure Schema.org JSON-LD builders for PayGauge
// (WebSite, Organization, WebApplication, BreadcrumbList, Dataset, FAQPage, WebPage).

import {
  LEGAL_LAST_UPDATED,
  SITE_BRAND,
  SITE_CONTACT_EMAIL,
  SITE_URL,
} from './site-config.js';

export const SITE_LOGO_URL = `${SITE_URL}/icon-512.png`;
export const SITE_OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

function getPublisher() {
  return {
    '@type': 'Organization',
    name: SITE_BRAND,
    url: SITE_URL,
    email: SITE_CONTACT_EMAIL,
    logo: {
      '@type': 'ImageObject',
      url: SITE_LOGO_URL,
      width: 512,
      height: 512,
    },
  };
}

/**
 * Build a Schema.org Organization JSON-LD payload for global landing pages.
 */
export function buildOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_BRAND,
    url: SITE_URL,
    email: SITE_CONTACT_EMAIL,
    logo: {
      '@type': 'ImageObject',
      url: SITE_LOGO_URL,
      width: 512,
      height: 512,
    },
  };
}

/**
 * Build a Schema.org WebSite JSON-LD payload for global landing pages.
 */
export function buildWebSiteSchema({
  name = SITE_BRAND,
  description,
  url = SITE_URL,
  inLanguage = 'en',
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name,
    description,
    url,
    inLanguage,
    publisher: {
      '@id': `${SITE_URL}/#organization`,
    },
  };
}

/**
 * Build a Schema.org BreadcrumbList JSON-LD payload from `{ name, item }` entries.
 * Pure `<head>` structured data; renders zero visible UI.
 */
export function buildBreadcrumbListSchema(items = []) {
  const itemListElement = items
    .filter((entry) => entry && entry.name && entry.item)
    .map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: String(entry.name),
      item: String(entry.item),
    }));

  if (itemListElement.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement,
  };
}

/**
 * Build a Schema.org Dataset JSON-LD payload for official-data explorer pages.
 */
export function buildDatasetSchema({
  name,
  description,
  url,
  inLanguage = 'en',
  temporalCoverage,
  spatialCoverage,
  creators = [],
  dateModified = LEGAL_LAST_UPDATED,
}) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name,
    description,
    url,
    inLanguage,
    isAccessibleForFree: true,
    dateModified,
    publisher: getPublisher(),
  };

  if (temporalCoverage) {
    schema.temporalCoverage = temporalCoverage;
  }
  if (spatialCoverage) {
    schema.spatialCoverage = {
      '@type': 'Place',
      name: spatialCoverage,
    };
  }
  if (Array.isArray(creators) && creators.length > 0) {
    schema.creator = creators.map((c) =>
      typeof c === 'string'
        ? { '@type': 'Organization', name: c }
        : {
            '@type': 'Organization',
            name: c.name,
            ...(c.url ? { url: c.url } : {}),
          }
    );
  }

  return schema;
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
 * Only use when the exact Q&A text is visibly rendered on the page.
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
 * Build a Schema.org WebPage / AboutPage / TechArticle JSON-LD payload for info pages.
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
