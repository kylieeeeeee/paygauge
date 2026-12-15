// src/lib/site-config.js
// Centralized site-wide configuration for PayGauge (domain, contact email,
// legal document revision date, and external policy links).

export const SITE_URL = 'https://paygauge.app';
export const MCP_ENDPOINT_URL = `${SITE_URL}/api/mcp`;
export const SITE_BRAND = 'PayGauge';
export const SITE_CONTACT_EMAIL = 'contact@paygauge.app';
export const LEGAL_LAST_UPDATED = '2026-12-15';
export const GOOGLE_ADS_SETTINGS_URL = 'https://adssettings.google.com';

export const SITE_CONFIG = Object.freeze({
  brand: SITE_BRAND,
  siteUrl: SITE_URL,
  mcpEndpointUrl: MCP_ENDPOINT_URL,
  contactEmail: SITE_CONTACT_EMAIL,
  legalLastUpdated: LEGAL_LAST_UPDATED,
  googleAdsSettingsUrl: GOOGLE_ADS_SETTINGS_URL,
});
