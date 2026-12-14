// src/lib/au/tax-allocation-i18n.js
// Adapter backed by src/i18n/ dictionaries + locked en-AU currency formatting.
// Maps official Federal Budget category IDs to dictionary labels so adding new
// languages never requires touching src/lib/au/budget-data.js.

import { CURRENCY_LOCALE, useTranslations } from '../../i18n/index.js';

export const DEFAULT_TAX_ALLOCATION_SALARY = 80000;

export function getTaxAllocationLabels(lang = 'en') {
  const { dict } = useTranslations(lang);
  return {
    ...dict.taxAllocation,
    pageTitle: dict.meta.taxAllocationTitle,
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

export function formatAud2(n) {
  return (
    '$' +
    Number(n || 0).toLocaleString(CURRENCY_LOCALE, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatAudWhole(n) {
  return '$' + Math.round(Number(n || 0)).toLocaleString(CURRENCY_LOCALE);
}
