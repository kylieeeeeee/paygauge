// src/lib/site-nav.js
// Data-driven multi-country, multi-language, and per-country sidebar tool registry
// backed by src/i18n/locales.js and src/i18n/ dictionaries.

import { LOCALES, getDictionary, localizePath } from '../i18n/index.js';

export const SITE_LANGUAGES = LOCALES;

export const SITE_COUNTRIES = Object.freeze([
  Object.freeze({
    code: 'au',
    shortCode: 'AU',
    nameKey: 'nav.countryAu',
    nameEn: getDictionary('en').nav.countryAu,
    nameZh: getDictionary('zh-TW').nav.countryAu,
    basePath: '/',
    hrefEn: localizePath('/', 'en'),
    hrefZh: localizePath('/', 'zh-TW'),
  }),
]);

const TOOL_DEFINITIONS = Object.freeze({
  au: Object.freeze([
    Object.freeze({ id: 'salary', basePath: '/', icon: 'salary' }),
    Object.freeze({ id: 'inflation', basePath: '/au/inflation', icon: 'inflation' }),
    Object.freeze({ id: 'tax-rates', basePath: '/au/tax-rates', icon: 'tax-rates' }),
    Object.freeze({ id: 'tax-allocation', basePath: '/au/tax-allocation', icon: 'tax-allocation' }),
    Object.freeze({ id: 'income-percentile', basePath: '/au/income-percentile', icon: 'income-percentile' }),
  ]),
});

function buildToolEntry(def) {
  const enTools = getDictionary('en').nav.tools;
  const zhTools = getDictionary('zh-TW').nav.tools;
  const labelsByLocale = Object.fromEntries(
    LOCALES.map((loc) => [loc.code, getDictionary(loc.code).nav.tools[def.id] ?? enTools[def.id]])
  );
  const hrefsByLocale = Object.fromEntries(
    LOCALES.map((loc) => [loc.code, localizePath(def.basePath, loc.code)])
  );
  return Object.freeze({
    id: def.id,
    basePath: def.basePath,
    icon: def.icon,
    labelEn: enTools[def.id],
    labelZh: zhTools[def.id],
    hrefEn: hrefsByLocale.en,
    hrefZh: hrefsByLocale['zh-TW'],
    labelsByLocale: Object.freeze(labelsByLocale),
    hrefsByLocale: Object.freeze(hrefsByLocale),
  });
}

export const COUNTRY_TOOLS = Object.freeze({
  au: Object.freeze(TOOL_DEFINITIONS.au.map(buildToolEntry)),
});

export function getCountryByCode(code = 'au') {
  const normalized = String(code || 'au').toLowerCase();
  return SITE_COUNTRIES.find((c) => c.code === normalized) ?? SITE_COUNTRIES[0];
}

export function getToolsForCountry(code = 'au') {
  const normalized = String(code || 'au').toLowerCase();
  return COUNTRY_TOOLS[normalized] ?? COUNTRY_TOOLS.au;
}

export function getCountryNameForLocale(country, lang = 'en') {
  const dict = getDictionary(lang);
  return dict.nav.countryAu ?? country.nameEn;
}
