// src/lib/site-nav.js
// Data-driven multi-country, multi-language, per-country sidebar tool registry,
// and context-preserving country switcher routing (AU <-> TW <-> HK across all 5 modules).

import { LOCALES, getDictionary, localizePath, normalizeLocale, stripLocalePrefix } from '../i18n/index.js';

export const SITE_LANGUAGES = LOCALES;

export const SITE_COUNTRIES = Object.freeze([
  Object.freeze({
    code: 'au',
    shortCode: 'AU',
    currencySymbol: 'AU$',
    currencyCode: 'AUD',
    nameKey: 'countryAu',
    nameEn: getDictionary('en').nav.countryAu,
    nameZh: getDictionary('zh-TW').nav.countryAu,
    basePath: '/au',
    hrefEn: localizePath('/au', 'en'),
    hrefZh: localizePath('/au', 'zh-TW'),
  }),
  Object.freeze({
    code: 'tw',
    shortCode: 'TW',
    currencySymbol: 'NT$',
    currencyCode: 'TWD',
    nameKey: 'countryTw',
    nameEn: getDictionary('en').nav.countryTw,
    nameZh: getDictionary('zh-TW').nav.countryTw,
    basePath: '/tw',
    hrefEn: localizePath('/tw', 'en'),
    hrefZh: localizePath('/tw', 'zh-TW'),
  }),
  Object.freeze({
    code: 'hk',
    shortCode: 'HK',
    currencySymbol: 'HK$',
    currencyCode: 'HKD',
    nameKey: 'countryHk',
    nameEn: getDictionary('en').nav.countryHk,
    nameZh: getDictionary('zh-TW').nav.countryHk,
    basePath: '/hk',
    hrefEn: localizePath('/hk', 'en'),
    hrefZh: localizePath('/hk', 'zh-TW'),
  }),
]);

export const COUNTRY_AVAILABLE_MODULES = Object.freeze({
  au: Object.freeze(['home', 'tax-rates', 'inflation', 'tax-allocation', 'income-percentile']),
  tw: Object.freeze(['home', 'tax-rates', 'inflation', 'tax-allocation', 'income-percentile']),
  hk: Object.freeze(['home', 'tax-rates', 'inflation', 'tax-allocation', 'income-percentile']),
});

export const CROSS_COUNTRY_PRESERVED_PARAMS = Object.freeze({
  inflation: Object.freeze(['mode']),
});

const MODULE_PATHS = Object.freeze({
  au: Object.freeze({
    home: '/au',
    'tax-rates': '/au/tax-rates',
    inflation: '/au/inflation',
    'tax-allocation': '/au/tax-allocation',
    'income-percentile': '/au/income-percentile',
  }),
  tw: Object.freeze({
    home: '/tw',
    'tax-rates': '/tw/tax-rates',
    inflation: '/tw/inflation',
    'tax-allocation': '/tw/tax-allocation',
    'income-percentile': '/tw/income-percentile',
  }),
  hk: Object.freeze({
    home: '/hk',
    'tax-rates': '/hk/tax-rates',
    inflation: '/hk/inflation',
    'tax-allocation': '/hk/tax-allocation',
    'income-percentile': '/hk/income-percentile',
  }),
});

const TOOL_DEFINITIONS = Object.freeze({
  au: Object.freeze([
    Object.freeze({ id: 'salary', basePath: '/au', icon: 'salary' }),
    Object.freeze({ id: 'inflation', basePath: '/au/inflation', icon: 'inflation' }),
    Object.freeze({ id: 'tax-rates', basePath: '/au/tax-rates', icon: 'tax-rates' }),
    Object.freeze({ id: 'tax-allocation', basePath: '/au/tax-allocation', icon: 'tax-allocation' }),
    Object.freeze({ id: 'income-percentile', basePath: '/au/income-percentile', icon: 'income-percentile' }),
  ]),
  tw: Object.freeze([
    Object.freeze({ id: 'salary', basePath: '/tw', icon: 'salary' }),
    Object.freeze({ id: 'inflation', basePath: '/tw/inflation', icon: 'inflation' }),
    Object.freeze({ id: 'tax-rates', basePath: '/tw/tax-rates', icon: 'tax-rates' }),
    Object.freeze({ id: 'tax-allocation', basePath: '/tw/tax-allocation', icon: 'tax-allocation' }),
    Object.freeze({ id: 'income-percentile', basePath: '/tw/income-percentile', icon: 'income-percentile' }),
  ]),
  hk: Object.freeze([
    Object.freeze({ id: 'salary', basePath: '/hk', icon: 'salary' }),
    Object.freeze({ id: 'inflation', basePath: '/hk/inflation', icon: 'inflation' }),
    Object.freeze({ id: 'tax-rates', basePath: '/hk/tax-rates', icon: 'tax-rates' }),
    Object.freeze({ id: 'tax-allocation', basePath: '/hk/tax-allocation', icon: 'tax-allocation' }),
    Object.freeze({
      id: 'income-percentile',
      basePath: '/hk/income-percentile',
      icon: 'income-percentile',
      labelsOverride: Object.freeze({
        'zh-TW': '全港收入百分位',
        'zh-CN': '全港收入百分位',
      }),
    }),
  ]),
});

function buildToolEntry(def) {
  const enTools = getDictionary('en').nav.tools;
  const zhTools = getDictionary('zh-TW').nav.tools;
  const override = def.labelsOverride ?? null;
  const labelsByLocale = Object.fromEntries(
    LOCALES.map((loc) => [
      loc.code,
      override?.[loc.code] ?? getDictionary(loc.code).nav.tools[def.id] ?? enTools[def.id],
    ])
  );
  const hrefsByLocale = Object.fromEntries(
    LOCALES.map((loc) => [loc.code, localizePath(def.basePath, loc.code)])
  );
  return Object.freeze({
    id: def.id,
    basePath: def.basePath,
    icon: def.icon,
    labelEn: labelsByLocale.en,
    labelZh: labelsByLocale['zh-TW'],
    hrefEn: hrefsByLocale.en,
    hrefZh: hrefsByLocale['zh-TW'],
    labelsByLocale: Object.freeze(labelsByLocale),
    hrefsByLocale: Object.freeze(hrefsByLocale),
  });
}

export const COUNTRY_TOOLS = Object.freeze({
  au: Object.freeze(TOOL_DEFINITIONS.au.map(buildToolEntry)),
  tw: Object.freeze(TOOL_DEFINITIONS.tw.map(buildToolEntry)),
  hk: Object.freeze(TOOL_DEFINITIONS.hk.map(buildToolEntry)),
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
  const key =
    country?.nameKey ||
    (country?.code === 'hk' ? 'countryHk' : country?.code === 'tw' ? 'countryTw' : 'countryAu');
  return dict.nav?.[key] ?? country?.nameEn ?? dict.nav.countryAu;
}

export const NO_SPACE_TITLE_LOCALES = Object.freeze(new Set(['zh-TW', 'zh-CN', 'ja']));

/**
 * Single-source-of-truth <title> formatter for country tool pages:
 * - No-space locales (zh-TW, zh-CN, ja): `{countryName}{heading} | {brand}`
 * - Space locales (en, ko, es, vi, th, id): `{countryName} {heading} | {brand}`
 */
export function formatToolPageTitle(countryCode, heading, lang = 'en') {
  const code = normalizeLocale(lang);
  const dict = getDictionary(code);
  const country = getCountryByCode(countryCode);
  const countryName = getCountryNameForLocale(country, code);
  const cleanHeading = String(heading ?? '').trim();
  const sep = NO_SPACE_TITLE_LOCALES.has(code) ? '' : ' ';
  return `${countryName}${sep}${cleanHeading} | ${dict.brand}`;
}

/**
 * Single-source-of-truth <title> formatter for global info/legal pages (no country prefix):
 * `{heading} | {brand}`
 */
export function formatInfoPageTitle(heading, lang = 'en') {
  const code = normalizeLocale(lang);
  const dict = getDictionary(code);
  const cleanHeading = String(heading ?? '').trim();
  return `${cleanHeading} | ${dict.brand}`;
}

/**
 * Identify the active calculator module from any localized or root pathname
 * (strips any query string or hash automatically).
 */
export function detectModuleFromPath(pathname = '/') {
  const cleanPath = String(pathname || '/').split('?')[0].split('#')[0];
  const stripped = stripLocalePrefix(cleanPath).replace(/\/+$/, '') || '/';
  if (stripped === '/au/inflation' || stripped === '/tw/inflation' || stripped === '/hk/inflation') return 'inflation';
  if (stripped === '/au/tax-rates' || stripped === '/tw/tax-rates' || stripped === '/hk/tax-rates') return 'tax-rates';
  if (stripped === '/au/tax-allocation' || stripped === '/tw/tax-allocation' || stripped === '/hk/tax-allocation') return 'tax-allocation';
  if (stripped === '/au/income-percentile' || stripped === '/tw/income-percentile' || stripped === '/hk/income-percentile') return 'income-percentile';
  return 'home';
}

/**
 * Context-preserving country switcher:
 * Maps the current route to the exact same module in `targetCountryCode` when available,
 * falling back to the target country's home route otherwise.
 * Drops country-specific query params (salary, amount, residency, year, basis, etc.)
 * while preserving cross-country whitelisted sub-tab params (e.g. `mode=wage` on `/inflation`).
 */
export function resolveCountrySwitchPath(
  currentPathname = '/',
  targetCountryCode = 'au',
  lang = 'en',
  extraSearch = null
) {
  const target = getCountryByCode(targetCountryCode);
  const activeModule = detectModuleFromPath(currentPathname);
  const available = COUNTRY_AVAILABLE_MODULES[target.code] ?? ['home'];
  const targetModule = available.includes(activeModule) ? activeModule : 'home';
  const targetBasePath = MODULE_PATHS[target.code]?.[targetModule] ?? target.basePath;

  const allowedKeys = CROSS_COUNTRY_PRESERVED_PARAMS[targetModule] ?? [];
  let preservedParams = null;
  if (allowedKeys.length > 0) {
    const rawStr = String(currentPathname || '');
    const qIdx = rawStr.indexOf('?');
    const inlineQuery = qIdx >= 0 ? rawStr.slice(qIdx + 1).split('#')[0] : '';
    const sourceParams =
      extraSearch instanceof URLSearchParams
        ? extraSearch
        : typeof extraSearch === 'string' && extraSearch
          ? new URLSearchParams(extraSearch.replace(/^\?/, ''))
          : inlineQuery
            ? new URLSearchParams(inlineQuery)
            : null;
    if (sourceParams) {
      const next = new URLSearchParams();
      for (const key of allowedKeys) {
        const val = sourceParams.get(key);
        if (val && val.trim() !== '') {
          // On /inflation, only preserve explicit sub-tab values (e.g. 'wage')
          if (key === 'mode' && val !== 'wage') continue;
          next.set(key, val);
        }
      }
      if (next.toString()) preservedParams = next;
    }
  }

  return localizePath(targetBasePath, lang, preservedParams);
}

export const CURRENCY_ANCHOR_LABELS = Object.freeze({
  au: Object.freeze({
    en: 'FY 2026–27 Australia · AUD',
    'zh-TW': '2026–27 澳洲財年 · AUD',
    'zh-CN': '2026–27 澳大利亚财年 · AUD',
    ko: '2026–27 호주 회계연도 · AUD',
    ja: '2026–27 豪州会計年度 · AUD',
    es: 'Año fiscal 2026–27 Australia · AUD',
    vi: 'Năm tài chính 2026–27 Úc · AUD',
    th: 'ปีงบประมาณ 2026–27 ออสเตรเลีย · AUD',
    id: 'Tahun Fiskal 2026–27 Australia · AUD',
  }),
  tw: Object.freeze({
    en: '2026 ROC (Taiwan) (ROC 115) · TWD',
    'zh-TW': '2026 年度（民國 115 年）· TWD',
    'zh-CN': '2026 年度（民国 115 年）· TWD',
    ko: '2026년 중화민국(대만) (민국 115년) · TWD',
    ja: '2026年 中華民国（台湾）（民国 115 年）· TWD',
    es: '2026 ROC (Taiwán) (ROC 115) · TWD',
    vi: '2026 Trung Hoa Dân Quốc (Đài Loan) (ROC 115) · TWD',
    th: '2026 สาธารณรัฐจีน (ไต้หวัน) (ROC 115) · TWD',
    id: '2026 ROC (Taiwan) (ROC 115) · TWD',
  }),
  hk: Object.freeze({
    en: '2026/27 Hong Kong · HKD',
    'zh-TW': '2026/27 香港課稅年度 · HKD',
    'zh-CN': '2026/27 香港课税年度 · HKD',
    ko: '2026/27 홍콩 과세연도 · HKD',
    ja: '2026/27 香港課税年度 · HKD',
    es: '2026/27 Hong Kong · HKD',
    vi: '2026/27 Hồng Kông · HKD',
    th: '2026/27 ฮ่องกง · HKD',
    id: '2026/27 Hong Kong · HKD',
  }),
});

export function getCurrencyAnchorLabel(countryCode = 'au', lang = 'en') {
  const normalized = String(countryCode || 'au').toLowerCase();
  const c = normalized === 'hk' ? 'hk' : normalized === 'tw' ? 'tw' : 'au';
  const map = CURRENCY_ANCHOR_LABELS[c];
  return map[lang] ?? map.en;
}
