// tests/i18n.test.mjs
// Unit tests for PayGauge's scalable multi-locale dictionary architecture (src/i18n/).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CURRENCY_LOCALE,
  DEFAULT_LOCALE,
  DICTIONARIES,
  LANG_STORAGE_KEY,
  LOCALES,
  THEME_STORAGE_KEY,
  detectLikelyCountry,
  formatAudLocked,
  getAlternateLinks,
  getNonDefaultLocales,
  isBotUserAgent,
  localizePath,
  matchPreferredLocale,
  normalizeLocale,
  resolveInitialLocaleRedirect,
  stripLocalePrefix,
  useTranslations,
} from '../src/i18n/index.js';
import { AU_BUDGET_FUNCTIONS } from '../src/lib/au/budget-data.js';
import { getCategoryDisplayName, getCategoryShortName } from '../src/lib/au/tax-allocation-i18n.js';
import { getTaxRulesSummary } from '../src/lib/au/tax-rates-data.js';
import { formatRuleCardsCopy } from '../src/lib/au/tax-rates-i18n.js';

function collectLeafKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('Centralized locale registry & URL routing (src/i18n/locales.js)', () => {
  it('defines en as default root locale and mounts all non-default locales under prefixes', () => {
    assert.equal(DEFAULT_LOCALE, 'en');
    assert.equal(CURRENCY_LOCALE, 'en-AU');
    assert.equal(normalizeLocale('en'), 'en');
    assert.equal(normalizeLocale('zh-tw'), 'zh-TW');
    assert.equal(normalizeLocale('zh-Hant'), 'zh-TW');
    assert.equal(normalizeLocale('zh-cn'), 'zh-CN');
    assert.equal(normalizeLocale('zh-Hans'), 'zh-CN');
    assert.equal(normalizeLocale('ko'), 'ko');
    assert.equal(normalizeLocale('ja'), 'ja');
    assert.equal(normalizeLocale('es'), 'es');
    assert.equal(normalizeLocale('vi'), 'vi');
    assert.equal(normalizeLocale('th'), 'th');
    assert.equal(normalizeLocale('id'), 'id');
    assert.equal(normalizeLocale('unknown-locale'), 'en');

    const nonDefault = getNonDefaultLocales();
    assert.deepEqual(
      nonDefault.map((l) => [l.code, l.slug]),
      [
        ['zh-TW', 'zh-tw'],
        ['zh-CN', 'zh-cn'],
        ['ko', 'ko'],
        ['ja', 'ja'],
        ['es', 'es'],
        ['vi', 'vi'],
        ['th', 'th'],
        ['id', 'id'],
      ]
    );
  });

  it('strips prefixes and builds localized URLs while preserving query parameters', () => {
    assert.equal(stripLocalePrefix('/'), '/');
    assert.equal(stripLocalePrefix('/zh-tw'), '/');
    assert.equal(stripLocalePrefix('/zh-cn/au/tax-rates'), '/au/tax-rates');
    assert.equal(stripLocalePrefix('/ko/au/inflation'), '/au/inflation');
    assert.equal(stripLocalePrefix('/ja/salary/80000-after-tax-australia'), '/salary/80000-after-tax-australia');
    assert.equal(stripLocalePrefix('/es/au/tax-allocation'), '/au/tax-allocation');
    assert.equal(stripLocalePrefix('/vi/au/income-percentile'), '/au/income-percentile');
    assert.equal(stripLocalePrefix('/th/au/inflation'), '/au/inflation');
    assert.equal(stripLocalePrefix('/id/salary/80000-after-tax-australia'), '/salary/80000-after-tax-australia');

    assert.equal(localizePath('/', 'en'), '/');
    assert.equal(localizePath('/', 'zh-TW'), '/zh-tw');
    assert.equal(localizePath('/', 'zh-CN'), '/zh-cn');
    assert.equal(localizePath('/', 'ko'), '/ko');
    assert.equal(localizePath('/', 'ja'), '/ja');
    assert.equal(localizePath('/', 'es'), '/es');
    assert.equal(localizePath('/', 'vi'), '/vi');
    assert.equal(localizePath('/', 'th'), '/th');
    assert.equal(localizePath('/', 'id'), '/id');
    assert.equal(
      localizePath('/au/tax-allocation', 'es', { salary: 110000, year: '2026-27', residency: 'resident' }),
      '/es/au/tax-allocation?salary=110000&year=2026-27&residency=resident'
    );
    assert.equal(
      localizePath('/id/au/income-percentile', 'en', { salary: 95000, basis: 'fullTime' }),
      '/au/income-percentile?salary=95000&basis=fullTime'
    );
  });

  it('generates hreflang alternate links for every registered locale plus x-default', () => {
    const links = getAlternateLinks('/zh-tw/au/tax-rates');
    assert.equal(links.length, LOCALES.length + 1);
    assert.deepEqual(
      links.map((l) => [l.hreflang, l.href]),
      [
        ['en', '/au/tax-rates'],
        ['zh-Hant', '/zh-tw/au/tax-rates'],
        ['zh-Hans', '/zh-cn/au/tax-rates'],
        ['ko', '/ko/au/tax-rates'],
        ['ja', '/ja/au/tax-rates'],
        ['es', '/es/au/tax-rates'],
        ['vi', '/vi/au/tax-rates'],
        ['th', '/th/au/tax-rates'],
        ['id', '/id/au/tax-rates'],
        ['x-default', '/au/tax-rates'],
      ]
    );
  });
});

describe('Dictionary key parity, interpolation & budget category mapping', () => {
  it('maintains 100% key parity across all registered locale dictionaries', () => {
    const enKeys = collectLeafKeys(DICTIONARIES.en);
    for (const loc of LOCALES) {
      const dict = DICTIONARIES[loc.code];
      assert.ok(dict, `Missing dictionary for locale ${loc.code}`);
      const locKeys = collectLeafKeys(dict);
      assert.deepEqual(locKeys, enKeys, `Key mismatch in locale ${loc.code}`);
    }
  });

  it('maps every official FY 2026-27 Federal Budget function ID in all dictionaries', () => {
    for (const loc of LOCALES) {
      for (const fn of AU_BUDGET_FUNCTIONS) {
        const display = getCategoryDisplayName(fn, loc.code);
        const short = getCategoryShortName(fn, loc.code);
        assert.ok(display && display.length > 0, `Missing display name for ${fn.id} (${loc.code})`);
        assert.ok(short && short.length > 0, `Missing short name for ${fn.id} (${loc.code})`);
      }
    }
  });

  it('supports dot-path lookup, interpolation, fallback, and optional audienceNotes across all locales', () => {
    const enT = useTranslations('en');
    const zhTwT = useTranslations('zh-TW');
    const zhCnT = useTranslations('zh-CN');
    const koT = useTranslations('ko');
    const jaT = useTranslations('ja');
    const esT = useTranslations('es');
    const viT = useTranslations('vi');
    const thT = useTranslations('th');
    const idT = useTranslations('id');

    assert.equal(enT.t('calculator.incSuper', { superPct: '12' }), 'Includes 12% super');
    assert.equal(zhTwT.t('calculator.incSuper', { superPct: '12' }), '金額已含 12% 退休公積金（Super）');
    assert.equal(zhCnT.t('calculator.incSuper', { superPct: '12' }), '金额已含 12% 退休公积金（Super）');
    assert.equal(koT.t('calculator.incSuper', { superPct: '12' }), '12% 연금(Super) 포함 금액');
    assert.equal(jaT.t('calculator.incSuper', { superPct: '12' }), '12% 退職年金（Super）込みの金額');
    assert.equal(esT.t('calculator.incSuper', { superPct: '12' }), 'Incluye 12% de pensión (Super)');
    assert.equal(viT.t('calculator.incSuper', { superPct: '12' }), 'Đã bao gồm 12% hưu bổng (Super)');
    assert.equal(thT.t('calculator.incSuper', { superPct: '12' }), 'รวมกองทุนเกษียณ 12% (Super) แล้ว');
    assert.equal(idT.t('calculator.incSuper', { superPct: '12' }), 'Sudah termasuk 12% dana pensiun (Super)');

    assert.equal(enT.dict.audienceNotes.enabled, false);
    for (const tr of [zhTwT, zhCnT, koT, jaT, esT, viT, thT, idT]) {
      assert.equal(tr.dict.audienceNotes.enabled, true);
      assert.ok(tr.dict.audienceNotes.superInclVsPlus.includes('Super'));
      assert.ok(tr.dict.audienceNotes.medicareExemption.includes('Medicare Levy'));
      assert.ok(tr.dict.audienceNotes.whmNoThreshold.includes('417/462'));
    }

    const rules = getTaxRulesSummary('2026-27', 'resident', 80000);
    for (const loc of LOCALES) {
      const cards = formatRuleCardsCopy(loc.code, rules);
      assert.equal(cards.length, 6, `Expected 6 statutory rule cards for ${loc.code}`);
      for (const card of cards) {
        assert.ok(card.title && card.headline && card.detail, `Missing rule card copy for ${card.id} (${loc.code})`);
      }
    }
  });

  it('locks AUD currency formatting strictly to en-AU regardless of UI locale', () => {
    assert.equal(formatAudLocked(80000), '$80,000');
    assert.equal(formatAudLocked(1210.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), '$1,210.50');
    assert.equal(formatAudLocked(-5900), '-$5,900');
    assert.equal(formatAudLocked(5900, { signed: true }), '+$5,900');
    assert.equal(formatAudLocked(80000, { showCode: true }), 'AU$80,000');
  });
});

describe('Silent locale detection, bot filtering & country heuristic (src/i18n/detect.js)', () => {
  it('exports stable preference storage keys', () => {
    assert.equal(THEME_STORAGE_KEY, 'paygauge_theme');
    assert.equal(LANG_STORAGE_KEY, 'paygauge_lang');
  });

  it('detects search engine crawlers and webdriver sessions while allowing standard browsers', () => {
    assert.equal(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', false), true);
    assert.equal(isBotUserAgent('Mozilla/5.0 (compatible; bingbot/2.0)', false), true);
    assert.equal(isBotUserAgent('GPTBot/1.0', false), true);
    assert.equal(isBotUserAgent('Mozilla/5.0 Chrome/125.0.0.0 Safari/537.36', true), true);
    assert.equal(
      isBotUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36', false),
      false
    );
  });

  it('matches browser language lists accurately across all 9 registered locales', () => {
    assert.equal(matchPreferredLocale(['zh-TW', 'en-AU']), 'zh-TW');
    assert.equal(matchPreferredLocale(['zh-HK']), 'zh-TW');
    assert.equal(matchPreferredLocale(['zh-Hant-TW']), 'zh-TW');
    assert.equal(matchPreferredLocale(['zh-CN', 'en']), 'zh-CN');
    assert.equal(matchPreferredLocale(['zh-Hans']), 'zh-CN');
    assert.equal(matchPreferredLocale(['zh-SG']), 'zh-CN');
    assert.equal(matchPreferredLocale(['ko-KR', 'en-US']), 'ko');
    assert.equal(matchPreferredLocale(['ja-JP']), 'ja');
    assert.equal(matchPreferredLocale(['es-CO', 'en']), 'es');
    assert.equal(matchPreferredLocale(['vi-VN']), 'vi');
    assert.equal(matchPreferredLocale(['th-TH']), 'th');
    assert.equal(matchPreferredLocale(['id-ID']), 'id');
    assert.equal(matchPreferredLocale(['in-ID']), 'id');
    assert.equal(matchPreferredLocale(['en-AU', 'zh-TW']), 'en');
    assert.equal(matchPreferredLocale(['fr-FR', 'de-DE']), 'en');
  });

  it('redirects silently only on root homepage, honoring manual preference, query params, and bot exclusions', () => {
    // Non-root routes must NEVER redirect
    assert.equal(
      resolveInitialLocaleRedirect({ pathname: '/au/tax-rates', browserLanguages: ['zh-TW'] }),
      null
    );
    assert.equal(
      resolveInitialLocaleRedirect({ pathname: '/zh-tw', savedLang: 'ko', browserLanguages: ['ko-KR'] }),
      null
    );
    assert.equal(
      resolveInitialLocaleRedirect({ pathname: '/salary/80000-after-tax-australia', browserLanguages: ['ja-JP'] }),
      null
    );

    // Bots and webdriver must NEVER redirect
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/',
        browserLanguages: ['zh-TW'],
        userAgent: 'Googlebot/2.1',
      }),
      null
    );
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/',
        browserLanguages: ['ko-KR'],
        isWebdriver: true,
      }),
      null
    );

    // Explicit saved 'en' overrides non-English device language
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/',
        savedLang: 'en',
        browserLanguages: ['zh-TW', 'zh-Hant'],
      }),
      null
    );

    // Explicit saved non-default locale redirects and preserves query + hash
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/',
        search: '?salary=110000&year=2026-27',
        hash: '#breakdown',
        savedLang: 'ko',
        browserLanguages: ['en-AU'],
      }),
      '/ko?salary=110000&year=2026-27#breakdown'
    );

    // No saved preference falls back to browser languages and preserves query params
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/',
        search: '?salary=80000',
        browserLanguages: ['ja-JP', 'en'],
      }),
      '/ja?salary=80000'
    );
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/index.html',
        search: '?salary=95000',
        browserLanguages: ['zh-Hant-TW'],
      }),
      '/zh-tw?salary=95000'
    );

    // English primary browser stays on '/'
    assert.equal(
      resolveInitialLocaleRedirect({
        pathname: '/',
        browserLanguages: ['en-AU', 'zh-TW'],
      }),
      null
    );
  });

  it('infers likely country code from timezone first and falls back to BCP-47 region subtag', () => {
    assert.deepEqual(detectLikelyCountry({ timeZone: 'Australia/Sydney', languages: ['zh-TW'] }), {
      countryCode: 'AU',
      confidence: 'high',
      source: 'timezone',
      timeZone: 'Australia/Sydney',
    });
    assert.equal(detectLikelyCountry({ timeZone: 'Australia/Melbourne', languages: [] }).countryCode, 'AU');
    assert.equal(detectLikelyCountry({ timeZone: 'Asia/Taipei', languages: [] }).countryCode, 'TW');
    assert.equal(detectLikelyCountry({ timeZone: 'Asia/Seoul', languages: [] }).countryCode, 'KR');
    assert.equal(detectLikelyCountry({ timeZone: 'Asia/Tokyo', languages: [] }).countryCode, 'JP');
    assert.equal(detectLikelyCountry({ timeZone: 'Asia/Shanghai', languages: [] }).countryCode, 'CN');

    assert.deepEqual(detectLikelyCountry({ timeZone: 'Etc/UTC', languages: ['ko-KR', 'en-AU'] }), {
      countryCode: 'KR',
      confidence: 'medium',
      source: 'language-region',
      timeZone: 'Etc/UTC',
    });
    assert.deepEqual(detectLikelyCountry({ timeZone: '', languages: ['en'] }), {
      countryCode: null,
      confidence: 'none',
      source: 'unknown',
      timeZone: null,
    });
  });
});
