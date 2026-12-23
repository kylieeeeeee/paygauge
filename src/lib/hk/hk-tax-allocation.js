// src/lib/hk/hk-tax-allocation.js
// Pure calculation engine for Hong Kong "Where Your Tax Dollars Go" (/hk/tax-allocation).
// Allocates annual Hong Kong Salaries Tax across the 10 statutory Policy Area Groups
// from the HKSAR 2026-27 Budget Speech Appendix B (3 years x 4 scopes) plus C&SD Hong Kong
// Statistics Annual 2026 Table 10.5(A) (5 historical years, Total Public Expenditure only).
// Default: 2026-27 Total Public Expenditure ($904,724M, incl. Housing Authority).

import {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  HK_BUDGET_BY_SCOPE,
  HK_BUDGET_METADATA,
  HK_BUDGET_SCOPES,
  HK_BUDGET_YEARS,
  HK_POLICY_AREA_DEFS,
} from './hk-budget-data.js';

export {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  HK_BUDGET_BY_SCOPE,
  HK_BUDGET_METADATA,
  HK_BUDGET_SCOPES,
  HK_BUDGET_YEARS,
  HK_POLICY_AREA_DEFS,
};

export const MONTHS_PER_YEAR = 12;
export const DAYS_PER_YEAR = 365;

function round2(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function round4(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 10000) / 10000;
  return r === 0 ? 0 : r;
}

function sanitizeTaxAmount(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeHkBudgetYear(year = DEFAULT_HK_BUDGET_YEAR) {
  if (year === null || year === undefined || year === '' || String(year).toLowerCase() === 'latest') {
    return DEFAULT_HK_BUDGET_YEAR;
  }
  const normalized = String(year).trim().replace('/', '-');
  if (HK_BUDGET_YEARS.includes(normalized)) {
    return normalized;
  }
  throw new RangeError(
    `Unsupported HK budget year "${year}". Available: ${HK_BUDGET_YEARS.join(', ')}.`
  );
}

export function normalizeHkBudgetScope(scope = DEFAULT_HK_BUDGET_SCOPE) {
  if (scope === null || scope === undefined || scope === '') {
    return DEFAULT_HK_BUDGET_SCOPE;
  }
  const key = String(scope).trim();
  if (HK_BUDGET_SCOPES[key]) {
    return key;
  }
  throw new RangeError(
    `Unsupported HK budget scope "${scope}". Available: ${Object.keys(HK_BUDGET_SCOPES).join(', ')}.`
  );
}

export function getHkAvailableBases(year = DEFAULT_HK_BUDGET_YEAR) {
  const cleanYear = normalizeHkBudgetYear(year);
  return [...HK_BUDGET_BY_SCOPE.totalPublic[cleanYear].availableBases];
}

/**
 * Resolve the effective basis for a year: if the requested basis has no data for that year
 * (2023-24 and earlier only carry `totalPublic`), safely fall back to `totalPublic`.
 */
export function resolveHkBudgetBasis(
  year = DEFAULT_HK_BUDGET_YEAR,
  scope = DEFAULT_HK_BUDGET_SCOPE
) {
  const cleanYear = normalizeHkBudgetYear(year);
  const requested = normalizeHkBudgetScope(scope);
  const availableBases = getHkAvailableBases(cleanYear);
  const basis = availableBases.includes(requested) && HK_BUDGET_BY_SCOPE[requested]?.[cleanYear]
    ? requested
    : 'totalPublic';
  return { year: cleanYear, requestedBasis: requested, basis, availableBases, fellBack: basis !== requested };
}

export function getHkBudget(
  year = DEFAULT_HK_BUDGET_YEAR,
  scope = DEFAULT_HK_BUDGET_SCOPE
) {
  const { year: cleanYear, basis } = resolveHkBudgetBasis(year, scope);
  return HK_BUDGET_BY_SCOPE[basis][cleanYear];
}

/**
 * Largest Remainder Method (Hamilton's method) so rounded category allocations
 * sum exactly to `total` with $0 drift.
 */
export function allocateWithLargestRemainder(total, shares, decimals = 0) {
  const scale = 10 ** decimals;
  const targetUnits = Math.round((total + Number.EPSILON) * scale);
  if (!Number.isFinite(targetUnits) || targetUnits <= 0) {
    return shares.map(() => 0);
  }

  const parts = shares.map((share, index) => {
    const exactUnits = share * targetUnits;
    const floored = Math.floor(exactUnits);
    return { index, share, floored, remainder: exactUnits - floored };
  });

  const remainingUnits = targetUnits - parts.reduce((sum, p) => sum + p.floored, 0);
  const ranked = [...parts].sort((a, b) => {
    const diff = b.remainder - a.remainder;
    if (Math.abs(diff) > 1e-12) return diff;
    if (b.share !== a.share) return b.share - a.share;
    return a.index - b.index;
  });

  for (let i = 0; i < remainingUnits; i++) {
    ranked[i].floored += 1;
  }

  const out = new Array(shares.length);
  for (const p of parts) {
    const v = p.floored / scale;
    out[p.index] = v === 0 ? 0 : Number(v.toFixed(decimals));
  }
  return out;
}

function isHkSalaryResult(val) {
  return Boolean(
    val &&
    typeof val === 'object' &&
    val.annual &&
    typeof val.annual.salariesTax === 'number'
  );
}

/**
 * Allocate an individual's annual Hong Kong Salaries Tax across all 10 statutory Policy Area Groups.
 *
 * Supports:
 * 1. Options object: `calculateHkTaxAllocation({ annualTax, year, scope, daysPerYear })`
 * 2. Positional: `calculateHkTaxAllocation(annualTaxOrHkSalaryResult, { year, scope, daysPerYear })`
 *
 * Boundary guard: when `annualTax <= 0`, returns `isZeroTax: true`, all amounts `0`,
 * and valid budget shares summing to `100%` (never `NaN%`).
 */
export function calculateHkTaxAllocation(inputOrAmount = {}, maybeOptions = {}) {
  let rawTax;
  let requestedYear;
  let requestedScope;
  let daysPerYear;

  if (isHkSalaryResult(inputOrAmount)) {
    rawTax = inputOrAmount.annual.salariesTax;
    requestedYear = maybeOptions.year ?? DEFAULT_HK_BUDGET_YEAR;
    requestedScope = maybeOptions.scope ?? DEFAULT_HK_BUDGET_SCOPE;
    daysPerYear = maybeOptions.daysPerYear ?? DAYS_PER_YEAR;
  } else if (typeof inputOrAmount === 'object' && inputOrAmount !== null) {
    rawTax = inputOrAmount.annualTax ?? inputOrAmount.salariesTax ?? inputOrAmount.tax ?? 0;
    requestedYear = inputOrAmount.year ?? DEFAULT_HK_BUDGET_YEAR;
    requestedScope = inputOrAmount.scope ?? DEFAULT_HK_BUDGET_SCOPE;
    daysPerYear = inputOrAmount.daysPerYear ?? DAYS_PER_YEAR;
  } else {
    rawTax = inputOrAmount;
    requestedYear = maybeOptions.year ?? DEFAULT_HK_BUDGET_YEAR;
    requestedScope = maybeOptions.scope ?? DEFAULT_HK_BUDGET_SCOPE;
    daysPerYear = maybeOptions.daysPerYear ?? DAYS_PER_YEAR;
  }

  const year = normalizeHkBudgetYear(requestedYear);
  const resolved = resolveHkBudgetBasis(year, requestedScope);
  const scope = resolved.basis;
  const budget = HK_BUDGET_BY_SCOPE[scope][year];
  const annualTax = Math.round(sanitizeTaxAmount(rawTax));
  const isZeroTax = annualTax <= 0;
  const cleanDays = Math.max(1, Math.floor(Number(daysPerYear) || DAYS_PER_YEAR));

  const totalMillion = budget.totalMillionHkd;
  const rawShares = HK_POLICY_AREA_DEFS.map((def) =>
    totalMillion > 0 ? budget.categories[def.id] / totalMillion : 0
  );

  // Percentage shares (exact sum = 100.00% via largest remainder at 2 decimals)
  const sharePercents = allocateWithLargestRemainder(100, rawShares, 2);
  const annualAmounts = isZeroTax
    ? HK_POLICY_AREA_DEFS.map(() => 0)
    : allocateWithLargestRemainder(annualTax, rawShares, 0);

  const items = HK_POLICY_AREA_DEFS.map((def, i) => {
    const budgetMillionHkd = budget.categories[def.id];
    const shareRatio = round4(rawShares[i]);
    const sharePercent = sharePercents[i];
    const annualAmount = annualAmounts[i];
    return {
      id: def.id,
      en: def.en,
      zhTW: def.zhTW,
      budgetMillionHkd,
      shareRatio,
      sharePercent,
      annualAmount,
      monthlyAmount: isZeroTax ? 0 : round2(annualAmount / MONTHS_PER_YEAR),
      dailyAmount: isZeroTax ? 0 : round2(annualAmount / cleanDays),
    };
  });

  // Sort descending by budget share for convenient display (while preserving original order too)
  const rankedItems = [...items].sort((a, b) => b.budgetMillionHkd - a.budgetMillionHkd);

  return {
    year,
    status: budget.status,
    scope,
    basis: scope,
    requestedBasis: resolved.requestedBasis,
    basisFellBack: resolved.fellBack,
    availableBases: resolved.availableBases,
    scopeInfo: HK_BUDGET_SCOPES[scope],
    annualTax,
    monthlyTax: isZeroTax ? 0 : round2(annualTax / MONTHS_PER_YEAR),
    dailyTax: isZeroTax ? 0 : round2(annualTax / cleanDays),
    isZeroTax,
    totalBudgetMillionHkd: totalMillion,
    totalSharePercent: round2(items.reduce((s, x) => s + x.sharePercent, 0)),
    totalAllocatedTax: items.reduce((s, x) => s + x.annualAmount, 0),
    items,
    rankedItems,
  };
}
