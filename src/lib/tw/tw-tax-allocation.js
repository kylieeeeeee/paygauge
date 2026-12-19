// src/lib/tw/tw-tax-allocation.js
// Pure calculation engine for Taiwan "Where Your Tax Dollars Go" (中央政府稅金去向).
// Allocates an individual's annual Individual Income Tax (綜合所得稅) across all 9
// official Central Government General Budget expenditure functions (歲出政事別)
// from DGBAS (行政院主計總處), covering ROC 90–116 (2001–2027, 27 calendar years).

import { calculateTwSalary } from './tw-tax.js';
import {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_BY_YEAR,
  TW_BUDGET_FUNCTION_DEFS,
  TW_BUDGET_METADATA,
  TW_BUDGET_YEARS,
} from './tw-budget-data.js';

export {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_BY_YEAR,
  TW_BUDGET_FUNCTION_DEFS,
  TW_BUDGET_METADATA,
  TW_BUDGET_YEARS,
};

export const MONTHS_PER_YEAR = 12;
export const WEEKS_PER_YEAR = 52;
export const DAYS_PER_YEAR = 365;

const ROC_OFFSET = 1911;

function round2(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function roundInt(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(n + Number.EPSILON);
  return r === 0 ? 0 : r;
}

/**
 * Normalize a Western year (2001–2027), ROC year (90–116), or 'latest'
 * into a canonical 4-digit Western year string key in `TW_BUDGET_BY_YEAR`.
 */
export function normalizeTwBudgetYear(year = LATEST_TW_BUDGET_YEAR) {
  if (year === null || year === undefined || year === '' || String(year).toLowerCase() === 'latest') {
    return LATEST_TW_BUDGET_YEAR;
  }

  let numeric;
  if (typeof year === 'number') {
    numeric = year;
  } else {
    const cleaned = String(year).trim().replace(/^民國/, '').replace(/年度?$/, '');
    numeric = Number(cleaned);
  }

  if (!Number.isInteger(numeric)) {
    throw new RangeError(`Invalid Taiwan budget year: "${year}".`);
  }

  const westYear = numeric >= 1 && numeric < 1000 ? numeric + ROC_OFFSET : numeric;
  const key = String(westYear);
  if (!TW_BUDGET_BY_YEAR[key]) {
    throw new RangeError(
      `Taiwan budget year "${key}" is outside available DGBAS data (${TW_BUDGET_METADATA.firstYear} to ${TW_BUDGET_METADATA.latestYear}).`
    );
  }
  return key;
}

/**
 * Retrieve the official Central Government General Budget breakdown for a given year.
 */
export function getTwBudgetForYear(year = LATEST_TW_BUDGET_YEAR) {
  return TW_BUDGET_BY_YEAR[normalizeTwBudgetYear(year)];
}

/**
 * Allocate a target total across weighted categories using the Largest Remainder
 * Method (Hamilton's method) at a given decimal precision (`decimals = 0` for whole TWD,
 * `decimals = 2` for sub-dollar precision).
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
    return {
      index,
      share,
      floored,
      remainder: exactUnits - floored,
    };
  });

  const remainingUnits = targetUnits - parts.reduce((sum, p) => sum + p.floored, 0);

  const ranked = [...parts].sort((a, b) => {
    const remDiff = b.remainder - a.remainder;
    if (Math.abs(remDiff) > 1e-12) return remDiff;
    if (b.share !== a.share) return b.share - a.share;
    return a.index - b.index;
  });

  for (let i = 0; i < remainingUnits; i++) {
    ranked[i].floored += 1;
  }

  const allocated = new Array(shares.length);
  for (const p of parts) {
    const val = p.floored / scale;
    allocated[p.index] = val === 0 ? 0 : Number(val.toFixed(decimals));
  }
  return allocated;
}

function isTwSalaryResult(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    value.annual !== null &&
    typeof value.annual === 'object' &&
    typeof value.annual.incomeTax === 'number'
  );
}

function sanitizeTaxAmount(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return 0;
  }
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

/**
 * Calculate how an individual's annual Taiwan Individual Income Tax (個人綜合所得稅)
 * is distributed across the 9 official Central Government General Budget functions.
 *
 * Supports two call signatures:
 * 1. Options object: `calculateTwTaxAllocation({ annualTax, year = '2027', daysPerYear = 365 })`
 * 2. Positional: `calculateTwTaxAllocation(annualTaxOrTwSalaryResult, { year, daysPerYear })`
 *
 * Boundary guards:
 * - `annualTax <= 0` (or invalid/negative): returns all categories with `0` amounts,
 *   `isZeroTax: true`, and valid budget percentages (summing to 100%) — never `NaN%`.
 */
export function calculateTwTaxAllocation(inputOrAmount, maybeOptions = {}) {
  let rawTax;
  let requestedYear;
  let daysPerYear;
  let salaryTaxYear = null;
  let taxSource = 'direct_amount';

  if (isTwSalaryResult(inputOrAmount)) {
    rawTax = inputOrAmount.annual.incomeTax;
    salaryTaxYear = inputOrAmount.year ?? null;
    requestedYear = maybeOptions.year ?? salaryTaxYear ?? LATEST_TW_BUDGET_YEAR;
    daysPerYear = maybeOptions.daysPerYear ?? DAYS_PER_YEAR;
    taxSource = 'tw_tax_result';
  } else if (
    inputOrAmount !== null &&
    typeof inputOrAmount === 'object' &&
    !Array.isArray(inputOrAmount)
  ) {
    rawTax = inputOrAmount.annualTax ?? inputOrAmount.totalTax ?? inputOrAmount.amount ?? 0;
    requestedYear = inputOrAmount.year ?? maybeOptions.year ?? LATEST_TW_BUDGET_YEAR;
    daysPerYear = inputOrAmount.daysPerYear ?? maybeOptions.daysPerYear ?? DAYS_PER_YEAR;
  } else {
    rawTax = inputOrAmount;
    requestedYear = maybeOptions.year ?? LATEST_TW_BUDGET_YEAR;
    daysPerYear = maybeOptions.daysPerYear ?? DAYS_PER_YEAR;
  }

  if (!Number.isFinite(daysPerYear) || daysPerYear <= 0) {
    throw new RangeError('daysPerYear must be a positive finite number.');
  }

  const budgetYearKey = normalizeTwBudgetYear(requestedYear);
  const budget = TW_BUDGET_BY_YEAR[budgetYearKey];
  const amount = sanitizeTaxAmount(rawTax);
  const isZeroTax = amount === 0;

  const ordered = budget.functions;
  const shares = ordered.map((fn) => fn.share);

  const annualExactTotal = amount;
  const monthlyExactTotal = annualExactTotal / MONTHS_PER_YEAR;
  const weeklyExactTotal = annualExactTotal / WEEKS_PER_YEAR;
  const dailyExactTotal = annualExactTotal / daysPerYear;

  const annualExact2 = allocateWithLargestRemainder(annualExactTotal, shares, 2);
  const monthlyExact2 = allocateWithLargestRemainder(monthlyExactTotal, shares, 2);
  const weeklyExact2 = allocateWithLargestRemainder(weeklyExactTotal, shares, 2);
  const dailyExact2 = allocateWithLargestRemainder(dailyExactTotal, shares, 2);

  const annualRounded = allocateWithLargestRemainder(annualExactTotal, shares, 0);
  const monthlyRounded = allocateWithLargestRemainder(monthlyExactTotal, shares, 0);
  const weeklyRounded = allocateWithLargestRemainder(weeklyExactTotal, shares, 0);
  const dailyRounded = allocateWithLargestRemainder(dailyExactTotal, shares, 0);

  const categories = ordered.map((fn, idx) => {
    const exactAnnual = annualExactTotal * fn.share;
    const exactMonthly = exactAnnual / MONTHS_PER_YEAR;
    const exactWeekly = exactAnnual / WEEKS_PER_YEAR;
    const exactDaily = exactAnnual / daysPerYear;

    return Object.freeze({
      id: fn.id,
      nameZh: fn.nameZh,
      nameEn: fn.nameEn,
      officialOrder: fn.officialOrder,
      budgetAmountThousands: fn.amountThousands,
      budgetAmountTwd: fn.amountTwd,
      share: fn.share,
      percentage: fn.percentage,
      displayPercentage: fn.displayPercentage,
      // Reconciled 2-decimal TWD amounts
      annual: annualExact2[idx],
      monthly: monthlyExact2[idx],
      weekly: weeklyExact2[idx],
      daily: dailyExact2[idx],
      // Reconciled whole-TWD display integers
      annualRounded: annualRounded[idx],
      monthlyRounded: monthlyRounded[idx],
      weeklyRounded: weeklyRounded[idx],
      dailyRounded: dailyRounded[idx],
      exact: Object.freeze({
        annual: exactAnnual === 0 ? 0 : exactAnnual,
        monthly: exactMonthly === 0 ? 0 : exactMonthly,
        weekly: exactWeekly === 0 ? 0 : exactWeekly,
        daily: exactDaily === 0 ? 0 : exactDaily,
      }),
    });
  });

  const totals = Object.freeze({
    annual: round2(annualExactTotal),
    monthly: round2(monthlyExactTotal),
    weekly: round2(weeklyExactTotal),
    daily: round2(dailyExactTotal),
    annualRounded: roundInt(annualExactTotal),
    monthlyRounded: roundInt(monthlyExactTotal),
    weeklyRounded: roundInt(weeklyExactTotal),
    dailyRounded: roundInt(dailyExactTotal),
    exact: Object.freeze({
      annual: annualExactTotal,
      monthly: monthlyExactTotal,
      weekly: weeklyExactTotal,
      daily: dailyExactTotal,
    }),
    share: 1,
    percentage: 100,
    displayPercentage: 100,
  });

  return Object.freeze({
    year: budget.year,
    rocYear: budget.rocYear,
    budgetStage: budget.budgetStage,
    salaryTaxYear,
    taxSource,
    isZeroTax,
    inputTaxAmount: annualExactTotal,
    budgetTotalThousands: budget.totalThousands,
    budgetTotalTwd: budget.totalTwd,
    daysPerYear,
    totals,
    categories: Object.freeze(categories),
    source: Object.freeze({
      ...TW_BUDGET_METADATA,
      yearSourceFile: budget.sourceFile,
    }),
  });
}

/**
 * Convenience helper that computes Taiwan Individual Income Tax via `calculateTwSalary`
 * and directly allocates the resulting annual income tax across the Central Government
 * General Budget functions (strictly single-source-of-truth with `tw-tax.js`).
 */
export function calculateTwTaxAllocationFromSalary(salaryInput, options = {}) {
  const salaryResult = calculateTwSalary(salaryInput);
  return calculateTwTaxAllocation(salaryResult, options);
}
