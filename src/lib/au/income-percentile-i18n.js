// src/lib/au/income-percentile-i18n.js
// Adapter backed by src/i18n/ dictionaries + locked en-AU currency formatting.

import { CURRENCY_LOCALE, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';

export const DEFAULT_INCOME_PERCENTILE_SALARY = 80000;

export function getIncomePercentileLabels(lang = 'en') {
  const { dict } = useTranslations(lang);
  return {
    ...dict.incomePercentile,
    pageTitle: formatToolPageTitle('au', dict.incomePercentile.heading, lang),
    metaDescription: dict.meta.incomePercentileDescription,
  };
}

export function formatSignedAudWhole(n, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const rounded = Math.round(Number(n || 0));
  if (rounded === 0) return `${sym}0`;
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${sym}${Math.abs(rounded).toLocaleString(CURRENCY_LOCALE)}`;
}

export function formatAudWhole(n, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const rounded = Math.round(Number(n || 0));
  if (rounded < 0) return `-${sym}${Math.abs(rounded).toLocaleString(CURRENCY_LOCALE)}`;
  return `${sym}${rounded.toLocaleString(CURRENCY_LOCALE)}`;
}

export function formatAud2(n, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const num = Number(n || 0);
  const sign = num < 0 ? '-' : '';
  return (
    sign +
    sym +
    Math.abs(num).toLocaleString(CURRENCY_LOCALE, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatTopBadge(topPercent, lang = 'en') {
  const { dict } = useTranslations(lang);
  const num = Number(topPercent).toFixed(topPercent < 1 ? 2 : 1);
  return `${dict.incomePercentile.topPrefix} ${num}%`;
}

export function formatTopBandLabel(topPercentInt, lang = 'en') {
  const { dict } = useTranslations(lang);
  return `${dict.incomePercentile.topPrefix} ${topPercentInt}%`;
}

export function formatPercentilePreviewBadge(percentile, lang = 'en') {
  const { t } = useTranslations(lang);
  const num = Number(percentile || 0).toFixed(1);
  return t('incomePercentile.previewBeats', { pct: num });
}

export function formatCompactWeeklyLabel(weeklyLabel) {
  return String(weeklyLabel || '').replace(/\s*-\s*/, '–').replace(/AU\$/g, '$');
}

export function formatCompactAnnualRange(annualMin, annualMax, lang = 'en') {
  const { dict } = useTranslations(lang);
  const fmtK = (v) => {
    if (v === 0) return '$0';
    const k = v / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  };
  const suffix = dict.incomePercentile.perYearSuffix;
  if (annualMax === null) return `${fmtK(annualMin)}+ ${suffix}`;
  return `${fmtK(annualMin)}–${fmtK(annualMax)} ${suffix}`;
}
