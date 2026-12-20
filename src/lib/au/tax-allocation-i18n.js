// src/lib/au/tax-allocation-i18n.js
// Adapter backed by src/i18n/ dictionaries + locked en-AU currency formatting.
// Maps official Federal Budget category IDs to dictionary labels so adding new
// languages never requires touching src/lib/au/budget-data.js.

import { CURRENCY_LOCALE, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';

export const DEFAULT_TAX_ALLOCATION_SALARY = 80000;

export function getTaxAllocationLabels(lang = 'en') {
  const { dict } = useTranslations(lang);
  return {
    ...dict.taxAllocation,
    pageTitle: formatToolPageTitle('au', dict.taxAllocation.heading, lang),
    metaDescription: dict.meta.taxAllocationDescription,
  };
}

export function getCategoryDisplayName(cat, lang = 'en') {
  const { dict } = useTranslations(lang);
  return dict.taxAllocation.categories[cat.id] ?? cat.nameEn;
}

export function getCategoryShortName(cat, lang = 'en') {
  const { dict } = useTranslations(lang);
  return dict.taxAllocation.categoriesShort[cat.id] ?? dict.taxAllocation.categories[cat.id] ?? cat.nameEn;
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

export function formatAudWhole(n, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const rounded = Math.round(Number(n || 0));
  if (rounded < 0) return `-${sym}${Math.abs(rounded).toLocaleString(CURRENCY_LOCALE)}`;
  return `${sym}${rounded.toLocaleString(CURRENCY_LOCALE)}`;
}
