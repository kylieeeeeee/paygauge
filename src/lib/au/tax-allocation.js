// src/lib/au/tax-allocation.js
// Pure calculation engine for "Where Your Tax Dollars Go" (政府稅金去向).
// Allocates an individual's annual Australian federal tax contribution across
// all 14 official General Government Sector expenditure functions from
// Budget Paper No. 1, Statement 6 (Table 6.3).

import { calculateAuSalary } from '../au-tax.js';
import {
  AU_BUDGET_FUNCTIONS,
  AU_BUDGET_FUNCTIONS_BY_ID,
  AU_BUDGET_METADATA,
} from './budget-data.js';

export {
  AU_BUDGET_METADATA,
  AU_BUDGET_FUNCTIONS,
  AU_BUDGET_FUNCTIONS_BY_ID,
};

export const MONTHS_PER_YEAR = 12;
export const WEEKS_PER_YEAR = 52;
export const DAYS_PER_YEAR = 365;

export const TAX_ALLOCATION_BASIS = Object.freeze({
  INCOME_TAX_ONLY: 'income_tax_only',
  INCOME_TAX_AND_MEDICARE: 'income_tax_and_medicare',
  INCOME_TAX_MEDICARE_AND_MLS: 'income_tax_medicare_and_mls',
});

const BASIS_LABELS = Object.freeze({
  [TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY]: Object.freeze({
    labelEn: 'Personal Income Tax only (excluding Medicare Levy & HECS-HELP)',
    labelZh: '僅含個人所得稅（不含健保稅 Medicare Levy 與學貸還款）',
  }),
  [TAX_ALLOCATION_BASIS.INCOME_TAX_AND_MEDICARE]: Object.freeze({
    labelEn: 'Personal Income Tax + Medicare Levy (excluding MLS & HECS-HELP)',
    labelZh: '個人所得稅＋健保稅 Medicare Levy（不含 MLS 附加費與學貸還款）',
  }),
  [TAX_ALLOCATION_BASIS.INCOME_TAX_MEDICARE_AND_MLS]: Object.freeze({
    labelEn: 'Personal Income Tax + Medicare Levy + Medicare Levy Surcharge (excluding HECS-HELP)',
    labelZh: '個人所得稅＋健保稅 Medicare Levy＋MLS 附加費（不含學貸還款）',
  }),
});

function round2(n) {
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function roundInt(n) {
  const rounded = Math.round(n + Number.EPSILON);
  return rounded === 0 ? 0 : rounded;
}

/**
 * Allocate a target total across weighted categories using the Largest Remainder
 * Method (Hamilton's method) at a given decimal precision (`decimals = 2` for cents,
 * `decimals = 0` for whole dollars).
 *
 * Guarantees that the sum of allocated values matches `round(total, decimals)`
 * with zero rounding drift.
 */
export function allocateWithLargestRemainder(total, shares, decimals = 2) {
  const scale = 10 ** decimals;
  const targetUnits = Math.round((total + Number.EPSILON) * scale);

  if (targetUnits <= 0) {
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

  let remainingUnits = targetUnits - parts.reduce((sum, p) => sum + p.floored, 0);

  // Distribute leftover units to items with the largest fractional remainders.
  // Deterministic tie-breakers: higher share first, then earlier index.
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

function isAuTaxResult(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    value.annual !== null &&
    typeof value.annual === 'object' &&
    typeof value.annual.incomeTax === 'number'
  );
}

function resolveTaxInput(totalTaxOrResult, options = {}) {
  const includeMedicareLevy = Boolean(options.includeMedicareLevy);
  const includeMedicareLevySurcharge = Boolean(options.includeMedicareLevySurcharge);

  if (isAuTaxResult(totalTaxOrResult)) {
    const a = totalTaxOrResult.annual;
    const incomeTax = Number(a.incomeTax);
    const medicareLevy = Number(a.medicareLevy ?? 0);
    const medicareLevySurcharge = Number(a.medicareLevySurcharge ?? 0);
    const helpRepayment = Number(a.helpRepayment ?? 0);

    if (
      !Number.isFinite(incomeTax) ||
      !Number.isFinite(medicareLevy) ||
      !Number.isFinite(medicareLevySurcharge) ||
      incomeTax < 0 ||
      medicareLevy < 0 ||
      medicareLevySurcharge < 0
    ) {
      throw new RangeError('Invalid tax figures in au-tax.js calculation result.');
    }

    let basisCode = TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY;
    let effectiveAmount = incomeTax;

    if (includeMedicareLevy && includeMedicareLevySurcharge) {
      basisCode = TAX_ALLOCATION_BASIS.INCOME_TAX_MEDICARE_AND_MLS;
      effectiveAmount = round2(incomeTax + medicareLevy + medicareLevySurcharge);
    } else if (includeMedicareLevy) {
      basisCode = TAX_ALLOCATION_BASIS.INCOME_TAX_AND_MEDICARE;
      effectiveAmount = round2(incomeTax + medicareLevy);
    } else if (includeMedicareLevySurcharge) {
      throw new RangeError(
        'includeMedicareLevySurcharge requires includeMedicareLevy: true.'
      );
    }

    const labels = BASIS_LABELS[basisCode];
    return {
      amount: effectiveAmount,
      salaryFinancialYear: totalTaxOrResult.financialYear ?? null,
      taxBasis: Object.freeze({
        code: basisCode,
        source: 'au_tax_result',
        includeIncomeTax: true,
        includeMedicareLevy,
        includeMedicareLevySurcharge,
        includeHelpRepayment: false,
        labelEn: labels.labelEn,
        labelZh: labels.labelZh,
        components: Object.freeze({
          incomeTax: round2(incomeTax),
          medicareLevy: includeMedicareLevy ? round2(medicareLevy) : 0,
          medicareLevySurcharge: includeMedicareLevySurcharge
            ? round2(medicareLevySurcharge)
            : 0,
          excludedMedicareLevy: includeMedicareLevy ? 0 : round2(medicareLevy),
          excludedMedicareLevySurcharge: includeMedicareLevySurcharge
            ? 0
            : round2(medicareLevySurcharge),
          excludedHelpRepayment: round2(helpRepayment),
        }),
      }),
    };
  }

  const numericAmount = Number(totalTaxOrResult);
  if (
    totalTaxOrResult === null ||
    totalTaxOrResult === undefined ||
    totalTaxOrResult === '' ||
    typeof totalTaxOrResult === 'boolean' ||
    !Number.isFinite(numericAmount) ||
    numericAmount < 0
  ) {
    throw new RangeError(
      'totalTaxAmount must be a finite non-negative number or an au-tax.js calculation result.'
    );
  }

  let basisCode = options.taxBasis ?? null;
  if (!basisCode) {
    if (includeMedicareLevy && includeMedicareLevySurcharge) {
      basisCode = TAX_ALLOCATION_BASIS.INCOME_TAX_MEDICARE_AND_MLS;
    } else if (includeMedicareLevy) {
      basisCode = TAX_ALLOCATION_BASIS.INCOME_TAX_AND_MEDICARE;
    } else {
      basisCode = TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY;
    }
  }

  if (!BASIS_LABELS[basisCode]) {
    throw new RangeError(`Unsupported taxBasis "${basisCode}".`);
  }

  const labels = BASIS_LABELS[basisCode];
  return {
    amount: numericAmount,
    salaryFinancialYear: options.salaryFinancialYear ?? null,
    taxBasis: Object.freeze({
      code: basisCode,
      source: 'direct_amount',
      includeIncomeTax: true,
      includeMedicareLevy: basisCode !== TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY,
      includeMedicareLevySurcharge:
        basisCode === TAX_ALLOCATION_BASIS.INCOME_TAX_MEDICARE_AND_MLS,
      includeHelpRepayment: false,
      labelEn: labels.labelEn,
      labelZh: labels.labelZh,
      components: null,
    }),
  };
}

/**
 * Calculate how an individual's annual Australian federal tax contribution is
 * distributed across Australian Government general government sector functions.
 *
 * @param {number | ReturnType<typeof calculateAuSalary>} totalTaxAmount
 *   Either a non-negative annual tax amount in AUD, or a result object returned
 *   by `calculateAuSalary()` from `src/lib/au-tax.js`.
 * @param {object} [options]
 * @param {boolean} [options.includeMedicareLevy=false]
 *   When passing an `au-tax.js` result, include the 2% Medicare Levy in addition
 *   to personal income tax. When passing a direct amount, records the basis label.
 * @param {boolean} [options.includeMedicareLevySurcharge=false]
 *   Optional: also include MLS (requires `includeMedicareLevy: true`).
 * @param {string} [options.taxBasis]
 *   Optional explicit basis code (`TAX_ALLOCATION_BASIS.*`) for direct amounts.
 * @param {number} [options.daysPerYear=365]
 *   Divisor used for daily amounts (defaults to 365).
 * @param {readonly object[]} [options.functions=AU_BUDGET_FUNCTIONS]
 *   Optional override for budget function dataset (defaults to official FY 2026-27 data).
 */
export function calculateTaxAllocation(totalTaxAmount, options = {}) {
  const { amount, salaryFinancialYear, taxBasis } = resolveTaxInput(totalTaxAmount, options);

  const daysPerYear = options.daysPerYear ?? DAYS_PER_YEAR;
  if (!Number.isFinite(daysPerYear) || daysPerYear <= 0) {
    throw new RangeError('daysPerYear must be a positive finite number.');
  }

  const dataset = options.functions ?? AU_BUDGET_FUNCTIONS;
  if (!Array.isArray(dataset) || dataset.length === 0) {
    throw new RangeError('Budget functions dataset must be a non-empty array.');
  }

  // Sort strictly descending by exact share (tie-breaker: official budget amount, then table order)
  const ordered = [...dataset].sort((a, b) => {
    if (b.share !== a.share) return b.share - a.share;
    if (b.amountMillions !== a.amountMillions) return b.amountMillions - a.amountMillions;
    return (a.officialTableOrder ?? 0) - (b.officialTableOrder ?? 0);
  });

  const shares = ordered.map((c) => c.share);
  const shareSum = shares.reduce((sum, s) => sum + s, 0);
  if (!Number.isFinite(shareSum) || Math.abs(shareSum - 1) > 1e-6) {
    throw new RangeError(
      `Budget function shares must sum to 1 (received ${shareSum}).`
    );
  }

  // Exact unrounded period totals
  const annualExactTotal = amount === 0 ? 0 : amount;
  const monthlyExactTotal = annualExactTotal / MONTHS_PER_YEAR;
  const weeklyExactTotal = annualExactTotal / WEEKS_PER_YEAR;
  const dailyExactTotal = annualExactTotal / daysPerYear;

  // Cent-reconciled (2dp) allocations per period using Largest Remainder Method
  const annualCents = allocateWithLargestRemainder(annualExactTotal, shares, 2);
  const monthlyCents = allocateWithLargestRemainder(monthlyExactTotal, shares, 2);
  const weeklyCents = allocateWithLargestRemainder(weeklyExactTotal, shares, 2);
  const dailyCents = allocateWithLargestRemainder(dailyExactTotal, shares, 2);

  // Whole-dollar display integer allocations per period using Largest Remainder Method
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
      nameEn: fn.nameEn,
      nameZh: fn.nameZh,
      budgetAmountMillions: fn.amountMillions,
      budgetAmountAud: fn.amountAud,
      share: fn.share,
      percentage: fn.percentage,
      displayPercentage: fn.displayPercentage,
      // Reconciled 2-decimal amounts (sum strictly equals totals.<period>)
      annual: annualCents[idx],
      monthly: monthlyCents[idx],
      weekly: weeklyCents[idx],
      daily: dailyCents[idx],
      // Reconciled whole-dollar display integers (sum strictly equals totals.<period>Rounded)
      annualRounded: annualRounded[idx],
      monthlyRounded: monthlyRounded[idx],
      weeklyRounded: weeklyRounded[idx],
      dailyRounded: dailyRounded[idx],
      // Unrounded exact floating-point amounts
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
    budgetFinancialYear: AU_BUDGET_METADATA.financialYear,
    salaryFinancialYear,
    source: AU_BUDGET_METADATA,
    taxBasis,
    inputTaxAmount: annualExactTotal,
    daysPerYear,
    totals,
    categories: Object.freeze(categories),
  });
}

/**
 * Convenience helper that computes Australian salary tax via `calculateAuSalary`
 * and directly allocates the resulting tax across Federal Budget functions.
 */
export function calculateTaxAllocationFromSalary(salaryInput, options = {}) {
  const salaryResult = calculateAuSalary(salaryInput, options.taxConfig);
  return calculateTaxAllocation(salaryResult, options);
}
