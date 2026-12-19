// src/i18n/locales.js
// Centralized locale registry, URL prefix routing, hreflang generation,
// and locked en-AU currency/number formatting for PayGauge.
//
// To add a new language (e.g. zh-CN, ko, ja):
// 1. Add its locale entry to LOCALES below.
// 2. Create src/i18n/<slug>.js matching src/i18n/en.js and register it in src/i18n/index.js.
// All Astro routes under src/pages/[locale]/... and <link rel="alternate"> tags
// are generated automatically with zero page duplication.

export const DEFAULT_LOCALE = 'en';
export const CURRENCY_LOCALE = 'en-AU';

export const SALARY_LONG_TAIL_AMOUNTS = Object.freeze([
  40000, 50000, 60000, 70000, 80000, 90000, 100000, 120000, 150000, 180000,
]);

export const LOCALES = Object.freeze([
  Object.freeze({
    code: 'en',
    slug: '',
    prefix: '',
    htmlLang: 'en',
    hreflang: 'en',
    nativeLabel: 'English',
    shortLabel: 'EN',
    isDefault: true,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'zh-TW',
    slug: 'zh-tw',
    prefix: '/zh-tw',
    htmlLang: 'zh-TW',
    hreflang: 'zh-Hant',
    nativeLabel: '繁體中文',
    shortLabel: '繁中',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'zh-CN',
    slug: 'zh-cn',
    prefix: '/zh-cn',
    htmlLang: 'zh-CN',
    hreflang: 'zh-Hans',
    nativeLabel: '简体中文',
    shortLabel: '简中',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'ko',
    slug: 'ko',
    prefix: '/ko',
    htmlLang: 'ko',
    hreflang: 'ko',
    nativeLabel: '한국어',
    shortLabel: 'KO',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'ja',
    slug: 'ja',
    prefix: '/ja',
    htmlLang: 'ja',
    hreflang: 'ja',
    nativeLabel: '日本語',
    shortLabel: 'JA',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'es',
    slug: 'es',
    prefix: '/es',
    htmlLang: 'es',
    hreflang: 'es',
    nativeLabel: 'Español',
    shortLabel: 'ES',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'vi',
    slug: 'vi',
    prefix: '/vi',
    htmlLang: 'vi',
    hreflang: 'vi',
    nativeLabel: 'Tiếng Việt',
    shortLabel: 'VI',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'th',
    slug: 'th',
    prefix: '/th',
    htmlLang: 'th',
    hreflang: 'th',
    nativeLabel: 'ไทย',
    shortLabel: 'TH',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
  Object.freeze({
    code: 'id',
    slug: 'id',
    prefix: '/id',
    htmlLang: 'id',
    hreflang: 'id',
    nativeLabel: 'Bahasa Indonesia',
    shortLabel: 'ID',
    isDefault: false,
    defaultSalaryMode: 'annual',
    defaultSalaryAmount: 80000,
  }),
]);

export const SUPPORTED_LOCALE_CODES = Object.freeze(LOCALES.map((l) => l.code));

/**
 * Resolve any locale code, URL slug, or hreflang tag to a canonical locale code.
 * Falls back safely to DEFAULT_LOCALE ('en').
 */
export function normalizeLocale(input) {
  if (!input) return DEFAULT_LOCALE;
  const raw = String(input).trim().toLowerCase();
  const match = LOCALES.find(
    (l) =>
      l.code.toLowerCase() === raw ||
      (l.slug && l.slug.toLowerCase() === raw) ||
      l.hreflang.toLowerCase() === raw
  );
  return match ? match.code : DEFAULT_LOCALE;
}

/** Return the immutable locale configuration object for a given locale code/slug. */
export function getLocaleConfig(input) {
  const code = normalizeLocale(input);
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0];
}

/** Return the locale configuration for a URL slug (e.g. 'zh-tw' -> zh-TW). */
export function getLocaleBySlug(slug) {
  if (!slug) return LOCALES[0];
  const low = String(slug).trim().toLowerCase();
  return LOCALES.find((l) => l.slug === low) ?? null;
}

/** Return all non-default locales (used by Astro dynamic [locale] getStaticPaths). */
export function getNonDefaultLocales() {
  return LOCALES.filter((l) => !l.isDefault && Boolean(l.slug));
}

/**
 * Strip any registered locale prefix (e.g. '/zh-tw', '/ko') from a pathname,
 * returning a clean root-relative path starting with '/'.
 */
export function stripLocalePrefix(pathname = '/') {
  const clean = '/' + String(pathname || '/').replace(/^\/+/, '');
  for (const loc of LOCALES) {
    if (!loc.prefix) continue;
    if (clean === loc.prefix || clean === `${loc.prefix}/`) {
      return '/';
    }
    if (clean.startsWith(`${loc.prefix}/`)) {
      return clean.slice(loc.prefix.length) || '/';
    }
  }
  return clean === '' ? '/' : clean;
}

/**
 * Build a localized URL path with the locale's URL prefix and optional query params.
 * Default locale ('en') stays at root ('/', '/au/tax-rates', '/salary/...').
 * Non-default locales mount under '/<slug>' ('/zh-tw', '/zh-tw/au/tax-rates', ...).
 */
export function localizePath(path = '/', lang = DEFAULT_LOCALE, queryParams = null) {
  const loc = getLocaleConfig(lang);
  const stripped = stripLocalePrefix(path);
  let base;
  if (loc.isDefault || !loc.prefix) {
    base = stripped;
  } else {
    base = stripped === '/' ? loc.prefix : `${loc.prefix}${stripped}`;
  }

  if (!queryParams) return base;
  const sp =
    queryParams instanceof URLSearchParams
      ? queryParams
      : (() => {
          const p = new URLSearchParams();
          for (const [k, v] of Object.entries(queryParams)) {
            if (v !== undefined && v !== null && v !== '') {
              p.set(k, String(v));
            }
          }
          return p;
        })();
  const qs = sp.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Generate all SEO <link rel="alternate" hreflang="..."> entries for a canonical path,
 * including every registered locale plus 'x-default' pointing to the default locale.
 */
export function getAlternateLinks(canonicalPath = '/', siteOrigin = '') {
  const stripped = stripLocalePrefix(canonicalPath);
  const origin = siteOrigin ? String(siteOrigin).replace(/\/+$/, '') : '';
  const links = LOCALES.map((loc) => ({
    code: loc.code,
    hreflang: loc.hreflang,
    href: `${origin}${localizePath(stripped, loc.code)}`,
  }));
  links.push({
    code: DEFAULT_LOCALE,
    hreflang: 'x-default',
    href: `${origin}${localizePath(stripped, DEFAULT_LOCALE)}`,
  });
  return links;
}

/**
 * Format an AUD numeric value locked strictly to en-AU regardless of UI locale.
 */
export function formatAudLocked(
  amount,
  { minimumFractionDigits = 0, maximumFractionDigits = 0, signed = false, showCode = false, prefix } = {}
) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const absFormatted = Math.abs(safe).toLocaleString(CURRENCY_LOCALE, {
    minimumFractionDigits,
    maximumFractionDigits,
  });
  if (safe < 0) return `-${sym}${absFormatted}`;
  if (signed && safe > 0) return `+${sym}${absFormatted}`;
  return `${sym}${absFormatted}`;
}
