// src/lib/site-nav.js
// Data-driven multi-country, multi-language, and per-country sidebar tool registry
// for PayGauge. Add new countries, languages, or country-specific calculators here.

export const SITE_COUNTRIES = Object.freeze([
  Object.freeze({
    code: 'au',
    shortCode: 'AU',
    nameEn: 'Australia',
    nameZh: '澳洲',
    hrefEn: '/',
    hrefZh: '/zh-tw',
  }),
]);

export const SITE_LANGUAGES = Object.freeze([
  Object.freeze({
    code: 'en',
    nativeLabel: 'English',
    shortLabel: 'EN',
  }),
  Object.freeze({
    code: 'zh-TW',
    nativeLabel: '繁體中文',
    shortLabel: '繁中',
  }),
]);

/**
 * Localized tool list per country for the left sidebar.
 * Each country can expose its own set of region-specific calculators.
 */
export const COUNTRY_TOOLS = Object.freeze({
  au: Object.freeze([
    Object.freeze({
      id: 'salary',
      labelEn: 'Pay Overview',
      labelZh: '薪資總覽',
      hrefEn: '/',
      hrefZh: '/zh-tw',
      icon: 'salary',
    }),
    Object.freeze({
      id: 'inflation',
      labelEn: 'Inflation Calculator',
      labelZh: '通膨試算',
      hrefEn: '/au/inflation',
      hrefZh: '/zh-tw/au/inflation',
      icon: 'inflation',
    }),
    Object.freeze({
      id: 'tax-rates',
      labelEn: 'Tax Rates',
      labelZh: '歷年稅率',
      hrefEn: '/au/tax-rates',
      hrefZh: '/zh-tw/au/tax-rates',
      icon: 'tax-rates',
    }),
    Object.freeze({
      id: 'tax-allocation',
      labelEn: 'Tax Allocation',
      labelZh: '稅金去向',
      hrefEn: '/au/tax-allocation',
      hrefZh: '/zh-tw/au/tax-allocation',
      icon: 'tax-allocation',
    }),
    Object.freeze({
      id: 'income-percentile',
      labelEn: 'Income Percentile',
      labelZh: '收入百分位',
      hrefEn: '/au/income-percentile',
      hrefZh: '/zh-tw/au/income-percentile',
      icon: 'income-percentile',
    }),
  ]),
});

export function getCountryByCode(code = 'au') {
  const normalized = String(code || 'au').toLowerCase();
  return SITE_COUNTRIES.find((c) => c.code === normalized) ?? SITE_COUNTRIES[0];
}

export function getToolsForCountry(code = 'au') {
  const normalized = String(code || 'au').toLowerCase();
  return COUNTRY_TOOLS[normalized] ?? COUNTRY_TOOLS.au;
}
