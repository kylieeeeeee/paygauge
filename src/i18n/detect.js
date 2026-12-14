// src/i18n/detect.js
// Pure, SSR/Node-testable utilities for:
// 1. Storage keys for user theme & language preferences
// 2. Search-engine crawler / automation detection
// 3. BCP-47 browser language matching against registered LOCALES
// 4. Root-page silent locale redirect resolution (never touches inner routes or bots)
// 5. Timezone + locale region heuristic country detection (reserved for future multi-country sites)

import { DEFAULT_LOCALE, LOCALES, getLocaleConfig, normalizeLocale } from './locales.js';

export const THEME_STORAGE_KEY = 'paygauge_theme';
export const LEGACY_THEME_STORAGE_KEY = 'theme';
export const LANG_STORAGE_KEY = 'paygauge_lang';

const BOT_UA_PATTERN =
  /bot|crawler|spider|slurp|mediapartners|bingpreview|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|discordbot|applebot|duckduckbot|baiduspider|yandex|sogou|exabot|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|gptbot|claudebot|perplexitybot|bytespider|headlesschrome|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot/i;

/**
 * Returns true if the visitor appears to be a search crawler or headless automation tool.
 */
export function isBotUserAgent(userAgent = '', isWebdriver = false) {
  if (isWebdriver) return true;
  if (!userAgent) return false;
  return BOT_UA_PATTERN.test(String(userAgent));
}

/**
 * Match a single BCP-47 language tag (e.g. 'zh-TW', 'zh-Hant-HK', 'zh-CN', 'ko-KR', 'ja')
 * against the registered LOCALES list. Returns canonical locale code or null if unmatched.
 */
export function matchSingleLanguageTag(tag) {
  if (!tag || typeof tag !== 'string') return null;
  const low = tag.trim().toLowerCase().replace(/_/g, '-');
  if (!low) return null;

  // 1. Exact match against registered code, slug, or hreflang
  for (const loc of LOCALES) {
    if (
      loc.code.toLowerCase() === low ||
      (loc.slug && loc.slug.toLowerCase() === low) ||
      loc.hreflang.toLowerCase() === low
    ) {
      return loc.code;
    }
  }

  // 2. Chinese script & region disambiguation (Hant/TW/HK/MO -> zh-TW; Hans/CN/SG/bare zh -> zh-CN)
  if (low === 'zh' || low.startsWith('zh-')) {
    const parts = low.split('-');
    const isTraditional =
      parts.includes('hant') ||
      parts.includes('tw') ||
      parts.includes('hk') ||
      parts.includes('mo');
    const targetCode = isTraditional ? 'zh-TW' : 'zh-CN';
    if (LOCALES.some((l) => l.code === targetCode)) {
      return targetCode;
    }
  }

  // 3. Legacy Indonesian tag ('in' / 'in-ID') -> 'id'
  if ((low === 'in' || low.startsWith('in-')) && LOCALES.some((l) => l.code === 'id')) {
    return 'id';
  }

  // 4. Primary subtag match (e.g. 'ko-kr' -> 'ko', 'ja-jp' -> 'ja', 'es-co' -> 'es', 'en-au' -> 'en')
  const primary = low.split('-')[0];
  for (const loc of LOCALES) {
    const locPrimary = loc.code.toLowerCase().split('-')[0];
    if (locPrimary === primary && !loc.code.toLowerCase().startsWith('zh')) {
      return loc.code;
    }
  }

  return null;
}

/**
 * Match an ordered list of browser languages (navigator.languages) against registered LOCALES.
 * Returns the first matched canonical locale code, or DEFAULT_LOCALE if none match.
 */
export function matchPreferredLocale(browserLanguages = []) {
  const list = Array.isArray(browserLanguages)
    ? browserLanguages
    : browserLanguages
      ? [browserLanguages]
      : [];

  for (const tag of list) {
    const matched = matchSingleLanguageTag(tag);
    if (matched) return matched;
  }
  return DEFAULT_LOCALE;
}

/**
 * Decide whether a visit to the site should silently redirect to a localized homepage.
 * Rules:
 * - Never redirect bots/crawlers or webdriver sessions.
 * - Only runs on the root homepage ('/' or '/index.html').
 * - Priority 1: saved manual preference (`paygauge_lang`). If 'en', stay on '/'.
 * - Priority 2: ordered `browserLanguages` matched against registered LOCALES.
 * - Preserves `search` and `hash`.
 * Returns the target URL string or null if no redirect should occur.
 */
export function resolveInitialLocaleRedirect({
  pathname = '/',
  search = '',
  hash = '',
  savedLang = null,
  browserLanguages = [],
  userAgent = '',
  isWebdriver = false,
} = {}) {
  if (isBotUserAgent(userAgent, isWebdriver)) return null;

  const cleanPath = String(pathname || '/');
  if (cleanPath !== '/' && cleanPath !== '/index.html') {
    return null;
  }

  let targetCode = DEFAULT_LOCALE;
  if (savedLang && String(savedLang).trim() !== '') {
    const normalized = normalizeLocale(savedLang);
    targetCode = normalized;
  } else {
    targetCode = matchPreferredLocale(browserLanguages);
  }

  const loc = getLocaleConfig(targetCode);
  if (!loc || loc.isDefault || !loc.prefix) {
    return null;
  }

  return `${loc.prefix}${search || ''}${hash || ''}`;
}

// Timezone prefix / exact IANA name -> ISO-3166-1 alpha-2 country code map
const EXACT_TIMEZONE_COUNTRY = Object.freeze({
  'Asia/Taipei': 'TW',
  'Asia/Hong_Kong': 'HK',
  'Asia/Macau': 'MO',
  'Asia/Shanghai': 'CN',
  'Asia/Chongqing': 'CN',
  'Asia/Harbin': 'CN',
  'Asia/Urumqi': 'CN',
  'Asia/Seoul': 'KR',
  'Asia/Tokyo': 'JP',
  'Asia/Singapore': 'SG',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Bangkok': 'TH',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Jakarta': 'ID',
  'Asia/Makassar': 'ID',
  'Asia/Jayapura': 'ID',
  'Asia/Manila': 'PH',
  'Asia/Kolkata': 'IN',
  'Pacific/Auckland': 'NZ',
  'Pacific/Chatham': 'NZ',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Madrid': 'ES',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'America/Mexico_City': 'MX',
  'America/Bogota': 'CO',
  'America/Santiago': 'CL',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
});

function inferCountryFromTimeZone(tz) {
  if (!tz || typeof tz !== 'string') return null;
  const trimmed = tz.trim();
  if (trimmed.startsWith('Australia/')) return 'AU';
  if (EXACT_TIMEZONE_COUNTRY[trimmed]) return EXACT_TIMEZONE_COUNTRY[trimmed];
  return null;
}

function inferCountryFromLanguages(languages = []) {
  const list = Array.isArray(languages) ? languages : languages ? [languages] : [];
  for (const tag of list) {
    if (!tag || typeof tag !== 'string') continue;
    const parts = tag.trim().replace(/_/g, '-').split('-');
    // Look for a 2-letter ISO-3166-1 region subtag (after primary language / optional 4-letter script)
    for (let i = 1; i < parts.length; i++) {
      if (/^[A-Za-z]{2}$/.test(parts[i])) {
        return parts[i].toUpperCase();
      }
    }
  }
  return null;
}

/**
 * Pure heuristic utility to infer a visitor's likely country code (e.g. 'AU', 'TW', 'KR', 'JP')
 * from IANA timezone (primary signal) and BCP-47 locale region subtags (secondary fallback).
 * Reserved for future multi-country expansion; does not alter current Australia site routing.
 */
export function detectLikelyCountry({ timeZone, languages } = {}) {
  const resolvedTz =
    timeZone !== undefined
      ? timeZone
      : typeof Intl !== 'undefined'
        ? (() => {
            try {
              return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
            } catch {
              return '';
            }
          })()
        : '';

  const resolvedLangs =
    languages !== undefined
      ? languages
      : typeof navigator !== 'undefined'
        ? navigator.languages?.length
          ? [...navigator.languages]
          : navigator.language
            ? [navigator.language]
            : []
        : [];

  const fromTz = inferCountryFromTimeZone(resolvedTz);
  if (fromTz) {
    return {
      countryCode: fromTz,
      confidence: 'high',
      source: 'timezone',
      timeZone: resolvedTz || null,
    };
  }

  const fromLang = inferCountryFromLanguages(resolvedLangs);
  if (fromLang) {
    return {
      countryCode: fromLang,
      confidence: 'medium',
      source: 'language-region',
      timeZone: resolvedTz || null,
    };
  }

  return {
    countryCode: null,
    confidence: 'none',
    source: 'unknown',
    timeZone: resolvedTz || null,
  };
}
