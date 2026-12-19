// src/i18n/index.js
// Central i18n entry point: dictionary registry, dot-path translation lookup
// with variable interpolation and automatic fallback to the default locale ('en').

import {
  CURRENCY_LOCALE,
  DEFAULT_LOCALE,
  LOCALES,
  SALARY_LONG_TAIL_AMOUNTS,
  SUPPORTED_LOCALE_CODES,
  formatAudLocked,
  getAlternateLinks,
  getLocaleBySlug,
  getLocaleConfig,
  getNonDefaultLocales,
  localizePath,
  normalizeLocale,
  stripLocalePrefix,
} from './locales.js';
import {
  ABOUT_ADS_OPT_OUT_URL,
  GOOGLE_ADS_SETTINGS_URL,
  LEGAL_LAST_UPDATED,
  SITE_BRAND,
  SITE_CONFIG,
  SITE_CONTACT_EMAIL,
  SITE_URL,
} from '../lib/site-config.js';
import { en } from './en.js';
import { zhTw } from './zh-tw.js';
import { zhCn } from './zh-cn.js';
import { ko } from './ko.js';
import { ja } from './ja.js';
import { es } from './es.js';
import { vi } from './vi.js';
import { th } from './th.js';
import { id } from './id.js';
import {
  LANG_STORAGE_KEY,
  LEGACY_THEME_STORAGE_KEY,
  THEME_STORAGE_KEY,
  detectLikelyCountry,
  isBotUserAgent,
  matchPreferredLocale,
  matchSingleLanguageTag,
  resolveInitialLocaleRedirect,
} from './detect.js';

export const DICTIONARIES = Object.freeze({
  en,
  'zh-TW': zhTw,
  'zh-CN': zhCn,
  ko,
  ja,
  es,
  vi,
  th,
  id,
});

function resolveDotPath(obj, keyPath) {
  if (!obj || !keyPath) return undefined;
  const parts = String(keyPath).split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object' || !(part in cur)) {
      return undefined;
    }
    cur = cur[part];
  }
  return cur;
}

export function interpolate(template, vars) {
  if (typeof template !== 'string' || !vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined
      ? String(vars[key])
      : match
  );
}

/** Return the full immutable dictionary for a locale (falls back to 'en'). */
export function getDictionary(lang = DEFAULT_LOCALE) {
  const code = normalizeLocale(lang);
  return DICTIONARIES[code] ?? DICTIONARIES[DEFAULT_LOCALE];
}

/**
 * Primary translation hook for Astro components, page templates, and client controllers.
 * Supports dot-path lookup `t('taxRates.heading')` with `{var}` interpolation and
 * automatic fallback to English if a future locale omits a key.
 */
export function useTranslations(lang = DEFAULT_LOCALE) {
  const code = normalizeLocale(lang);
  const locale = getLocaleConfig(code);
  const dict = getDictionary(code);
  const fallbackDict = DICTIONARIES[DEFAULT_LOCALE];

  function t(keyPath, vars) {
    let val = resolveDotPath(dict, keyPath);
    if (val === undefined) {
      val = resolveDotPath(fallbackDict, keyPath);
    }
    if (typeof val === 'string') {
      return vars ? interpolate(val, vars) : val;
    }
    return val;
  }

  return {
    lang: code,
    locale,
    dict,
    t,
    localizePath: (path, queryParams) => localizePath(path, code, queryParams),
    formatAud: formatAudLocked,
  };
}

export {
  ABOUT_ADS_OPT_OUT_URL,
  CURRENCY_LOCALE,
  DEFAULT_LOCALE,
  GOOGLE_ADS_SETTINGS_URL,
  LANG_STORAGE_KEY,
  LEGAL_LAST_UPDATED,
  LEGACY_THEME_STORAGE_KEY,
  LOCALES,
  SALARY_LONG_TAIL_AMOUNTS,
  SITE_BRAND,
  SITE_CONFIG,
  SITE_CONTACT_EMAIL,
  SITE_URL,
  SUPPORTED_LOCALE_CODES,
  THEME_STORAGE_KEY,
  detectLikelyCountry,
  formatAudLocked,
  getAlternateLinks,
  getLocaleBySlug,
  getLocaleConfig,
  getNonDefaultLocales,
  isBotUserAgent,
  localizePath,
  matchPreferredLocale,
  matchSingleLanguageTag,
  normalizeLocale,
  resolveInitialLocaleRedirect,
  stripLocalePrefix,
};
