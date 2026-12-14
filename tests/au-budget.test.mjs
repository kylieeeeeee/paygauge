// tests/au-budget.test.mjs
// Run with: node --test tests/au-budget.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calculateAuSalary } from '../src/lib/au-tax.js';
import {
  AU_BUDGET_FUNCTIONS,
  AU_BUDGET_FUNCTIONS_BY_ID,
  AU_BUDGET_METADATA,
  DAYS_PER_YEAR,
  MONTHS_PER_YEAR,
  TAX_ALLOCATION_BASIS,
  WEEKS_PER_YEAR,
  allocateWithLargestRemainder,
  calculateTaxAllocation,
  calculateTaxAllocationFromSalary,
} from '../src/lib/au/tax-allocation.js';

function sumCents(values) {
  return values.reduce((sum, v) => sum + Math.round(v * 100), 0);
}

describe('Australian Federal Budget 2026-27 data layer (BP1 Statement 6 Table 6.3)', () => {
  it('exposes complete immutable metadata and all 14 official functions', () => {
    assert.equal(AU_BUDGET_METADATA.financialYear, '2026-27');
    assert.equal(AU_BUDGET_METADATA.documentPage, 225);
    assert.equal(AU_BUDGET_METADATA.categoryCount, 14);
    assert.equal(AU_BUDGET_METADATA.publishedTotalExpensesMillions, 833262);
    assert.equal(AU_BUDGET_METADATA.sumOfFunctionsMillions, 833264);
    assert.equal(AU_BUDGET_METADATA.tableRoundingDifferenceMillions, 2);
    assert.equal(AU_BUDGET_FUNCTIONS.length, 14);

    assert.ok(Object.isFrozen(AU_BUDGET_METADATA));
    assert.ok(Object.isFrozen(AU_BUDGET_FUNCTIONS));
    assert.ok(Object.isFrozen(AU_BUDGET_FUNCTIONS_BY_ID));
    for (const item of AU_BUDGET_FUNCTIONS) {
      assert.ok(Object.isFrozen(item));
      assert.ok(item.id && item.nameEn && item.nameZh);
      assert.equal(item.amountAud, item.amountMillions * 1_000_000);
      assert.equal(AU_BUDGET_FUNCTIONS_BY_ID[item.id], item);
    }
  });

  it('matches official Table 6.3 FY 2026-27 figures and sorts descending by budget amount', () => {
    const expectedMillions = {
      'social-security-and-welfare': 308737,
      'other-purposes': 163622,
      health: 136918,
      education: 57349,
      defence: 52055,
      'general-public-services': 32499,
      'transport-and-communication': 15338,
      'fuel-and-energy': 15207,
      'other-economic-affairs': 13773,
      'housing-and-community-amenities': 11454,
      'public-order-and-safety': 9709,
      'recreation-and-culture': 6292,
      'mining-manufacturing-and-construction': 5563,
      'agriculture-forestry-and-fishing': 4748,
    };

    for (const [id, amt] of Object.entries(expectedMillions)) {
      assert.equal(AU_BUDGET_FUNCTIONS_BY_ID[id].amountMillions, amt, `Mismatch for ${id}`);
    }

    for (let i = 1; i < AU_BUDGET_FUNCTIONS.length; i++) {
      assert.ok(
        AU_BUDGET_FUNCTIONS[i - 1].amountMillions >= AU_BUDGET_FUNCTIONS[i].amountMillions,
        'Functions must be sorted descending by budget amount'
      );
    }
  });

  it('guarantees shares sum to 1.0, exact percentages sum to 100%, and display percentages sum to 100.00%', () => {
    const shareSum = AU_BUDGET_FUNCTIONS.reduce((s, c) => s + c.share, 0);
    const pctSum = AU_BUDGET_FUNCTIONS.reduce((s, c) => s + c.percentage, 0);
    const displayBasisPointsSum = AU_BUDGET_FUNCTIONS.reduce(
      (s, c) => s + Math.round(c.displayPercentage * 100),
      0
    );

    assert.ok(Math.abs(shareSum - 1) < 1e-12, `shareSum=${shareSum}`);
    assert.ok(Math.abs(pctSum - 100) < 1e-10, `pctSum=${pctSum}`);
    assert.equal(displayBasisPointsSum, 10000);
  });
});

describe('calculateTaxAllocation — core engine & rounding reconciliation', () => {
  it('handles $0 boundary cleanly with zero amounts and preserved official order & shares', () => {
    const result = calculateTaxAllocation(0);

    assert.equal(result.inputTaxAmount, 0);
    assert.equal(result.budgetFinancialYear, '2026-27');
    assert.equal(result.taxBasis.code, TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY);
    assert.equal(result.taxBasis.source, 'direct_amount');
    assert.equal(result.categories.length, 14);

    assert.equal(result.totals.annual, 0);
    assert.equal(result.totals.monthly, 0);
    assert.equal(result.totals.weekly, 0);
    assert.equal(result.totals.daily, 0);
    assert.equal(result.totals.annualRounded, 0);

    for (const cat of result.categories) {
      assert.equal(cat.annual, 0);
      assert.equal(cat.monthly, 0);
      assert.equal(cat.weekly, 0);
      assert.equal(cat.daily, 0);
      assert.equal(cat.annualRounded, 0);
      assert.equal(cat.monthlyRounded, 0);
      assert.equal(cat.weeklyRounded, 0);
      assert.equal(cat.dailyRounded, 0);
      assert.equal(cat.exact.annual, 0);
      assert.ok(!Object.is(cat.annual, -0));
      assert.ok(cat.share > 0);
    }

    assert.equal(result.categories[0].id, 'social-security-and-welfare');
    assert.equal(result.categories[13].id, 'agriculture-forestry-and-fishing');
  });

  it('splits $25,000 across all 14 functions with zero rounding discrepancy across every period', () => {
    const result = calculateTaxAllocation(25000);

    assert.equal(result.inputTaxAmount, 25000);
    assert.equal(result.totals.annual, 25000);
    assert.equal(result.totals.annualRounded, 25000);
    assert.equal(result.totals.monthly, Math.round((25000 / MONTHS_PER_YEAR) * 100) / 100);
    assert.equal(result.totals.weekly, Math.round((25000 / WEEKS_PER_YEAR) * 100) / 100);
    assert.equal(result.totals.daily, Math.round((25000 / DAYS_PER_YEAR) * 100) / 100);

    // Cent-level reconciliation across annual, monthly, weekly, daily
    assert.equal(sumCents(result.categories.map((c) => c.annual)), 2500000);
    assert.equal(
      sumCents(result.categories.map((c) => c.monthly)),
      Math.round(result.totals.monthly * 100)
    );
    assert.equal(
      sumCents(result.categories.map((c) => c.weekly)),
      Math.round(result.totals.weekly * 100)
    );
    assert.equal(
      sumCents(result.categories.map((c) => c.daily)),
      Math.round(result.totals.daily * 100)
    );

    // Whole-dollar reconciliation across all periods
    assert.equal(
      result.categories.reduce((s, c) => s + c.annualRounded, 0),
      result.totals.annualRounded
    );
    assert.equal(
      result.categories.reduce((s, c) => s + c.monthlyRounded, 0),
      result.totals.monthlyRounded
    );
    assert.equal(
      result.categories.reduce((s, c) => s + c.weeklyRounded, 0),
      result.totals.weeklyRounded
    );
    assert.equal(
      result.categories.reduce((s, c) => s + c.dailyRounded, 0),
      result.totals.dailyRounded
    );

    // Exact unrounded float sum
    const exactSum = result.categories.reduce((s, c) => s + c.exact.annual, 0);
    assert.ok(Math.abs(exactSum - 25000) < 1e-9);

    // Strictly sorted descending
    for (let i = 1; i < result.categories.length; i++) {
      assert.ok(result.categories[i - 1].exact.annual >= result.categories[i].exact.annual);
      assert.ok(result.categories[i - 1].annual >= result.categories[i].annual);
    }

    // Spot check top category: Social security and welfare (~37.0515% of $25,000 = $9,262.88)
    assert.equal(result.categories[0].id, 'social-security-and-welfare');
    assert.equal(result.categories[0].annual, 9262.88);
    assert.equal(result.categories[0].annualRounded, 9263);
  });

  it('maintains zero cent and whole-dollar drift across varied edge amounts', () => {
    const testAmounts = [0.01, 0.13, 1, 7.77, 100, 1234.56, 19876.54, 99999.99, 250000];
    for (const amt of testAmounts) {
      const r = calculateTaxAllocation(amt);
      assert.equal(
        sumCents(r.categories.map((c) => c.annual)),
        Math.round(r.totals.annual * 100),
        `Annual cent mismatch for ${amt}`
      );
      assert.equal(
        sumCents(r.categories.map((c) => c.monthly)),
        Math.round(r.totals.monthly * 100),
        `Monthly cent mismatch for ${amt}`
      );
      assert.equal(
        sumCents(r.categories.map((c) => c.weekly)),
        Math.round(r.totals.weekly * 100),
        `Weekly cent mismatch for ${amt}`
      );
      assert.equal(
        sumCents(r.categories.map((c) => c.daily)),
        Math.round(r.totals.daily * 100),
        `Daily cent mismatch for ${amt}`
      );
      assert.equal(
        r.categories.reduce((s, c) => s + c.annualRounded, 0),
        r.totals.annualRounded,
        `Annual rounded integer mismatch for ${amt}`
      );
    }
  });

  it('allocates $0.01 entirely to the largest category via Largest Remainder Method', () => {
    const r = calculateTaxAllocation(0.01);
    assert.equal(r.categories[0].annual, 0.01);
    for (let i = 1; i < r.categories.length; i++) {
      assert.equal(r.categories[i].annual, 0);
    }
  });

  it('reconciles largest remainder distribution on equal 3-way split', () => {
    const split = allocateWithLargestRemainder(100, [1 / 3, 1 / 3, 1 / 3], 2);
    assert.deepEqual(split, [33.34, 33.33, 33.33]);
    assert.equal(sumCents(split), 10000);
  });
});

describe('Integration with src/lib/au-tax.js & tax basis selection', () => {
  it('connects directly to calculateAuSalary output for income-tax-only vs including Medicare Levy', () => {
    const salary = calculateAuSalary({
      amount: 110000,
      residency: 'resident',
      financialYear: '2026-27',
      hasHelpDebt: true,
      hasPrivateHospitalCover: false,
    });

    // 1. Default: Personal Income Tax only (excludes Medicare Levy, MLS, HECS-HELP)
    const incomeOnly = calculateTaxAllocation(salary);
    assert.equal(incomeOnly.salaryFinancialYear, '2026-27');
    assert.equal(incomeOnly.inputTaxAmount, salary.annual.incomeTax);
    assert.equal(incomeOnly.taxBasis.code, TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY);
    assert.equal(incomeOnly.taxBasis.source, 'au_tax_result');
    assert.equal(incomeOnly.taxBasis.includeMedicareLevy, false);
    assert.equal(incomeOnly.taxBasis.includeMedicareLevySurcharge, false);
    assert.equal(incomeOnly.taxBasis.includeHelpRepayment, false);
    assert.equal(incomeOnly.taxBasis.components.incomeTax, salary.annual.incomeTax);
    assert.equal(incomeOnly.taxBasis.components.medicareLevy, 0);
    assert.equal(incomeOnly.taxBasis.components.excludedMedicareLevy, salary.annual.medicareLevy);
    assert.equal(incomeOnly.taxBasis.components.excludedHelpRepayment, salary.annual.helpRepayment);
    assert.equal(
      sumCents(incomeOnly.categories.map((c) => c.annual)),
      Math.round(salary.annual.incomeTax * 100)
    );

    // 2. Including Medicare Levy (excludes MLS and HECS-HELP)
    const withMedicare = calculateTaxAllocation(salary, { includeMedicareLevy: true });
    const expectedIncMed = Math.round((salary.annual.incomeTax + salary.annual.medicareLevy) * 100) / 100;
    assert.equal(withMedicare.inputTaxAmount, expectedIncMed);
    assert.equal(withMedicare.taxBasis.code, TAX_ALLOCATION_BASIS.INCOME_TAX_AND_MEDICARE);
    assert.equal(withMedicare.taxBasis.includeMedicareLevy, true);
    assert.equal(withMedicare.taxBasis.includeMedicareLevySurcharge, false);
    assert.equal(withMedicare.taxBasis.components.medicareLevy, salary.annual.medicareLevy);
    assert.equal(
      withMedicare.taxBasis.components.excludedMedicareLevySurcharge,
      salary.annual.medicareLevySurcharge
    );
    assert.equal(
      sumCents(withMedicare.categories.map((c) => c.annual)),
      Math.round(expectedIncMed * 100)
    );

    // 3. Including Medicare Levy + MLS (still excludes HECS-HELP)
    const withMls = calculateTaxAllocation(salary, {
      includeMedicareLevy: true,
      includeMedicareLevySurcharge: true,
    });
    const expectedIncMls =
      Math.round(
        (salary.annual.incomeTax +
          salary.annual.medicareLevy +
          salary.annual.medicareLevySurcharge) *
          100
      ) / 100;
    assert.equal(withMls.inputTaxAmount, expectedIncMls);
    assert.equal(withMls.taxBasis.code, TAX_ALLOCATION_BASIS.INCOME_TAX_MEDICARE_AND_MLS);
    assert.ok(withMls.taxBasis.components.medicareLevySurcharge > 0);
    assert.equal(withMls.taxBasis.components.excludedHelpRepayment, salary.annual.helpRepayment);
  });

  it('produces identical results via calculateTaxAllocationFromSalary helper', () => {
    const input = { amount: 120000, residency: 'resident', financialYear: '2026-27' };
    const viaHelper = calculateTaxAllocationFromSalary(input, { includeMedicareLevy: true });
    const viaDirect = calculateTaxAllocation(calculateAuSalary(input), {
      includeMedicareLevy: true,
    });

    assert.equal(viaHelper.inputTaxAmount, viaDirect.inputTaxAmount);
    assert.deepEqual(viaHelper.totals, viaDirect.totals);
    assert.deepEqual(viaHelper.categories, viaDirect.categories);
  });

  it('rejects invalid inputs with RangeError', () => {
    assert.throws(() => calculateTaxAllocation(-1), RangeError);
    assert.throws(() => calculateTaxAllocation(NaN), RangeError);
    assert.throws(() => calculateTaxAllocation(Infinity), RangeError);
    assert.throws(() => calculateTaxAllocation(''), RangeError);
    assert.throws(() => calculateTaxAllocation(null), RangeError);
    assert.throws(() => calculateTaxAllocation(1000, { daysPerYear: 0 }), RangeError);
    assert.throws(() => calculateTaxAllocation(1000, { taxBasis: 'unknown' }), RangeError);
    assert.throws(
      () =>
        calculateTaxAllocation(calculateAuSalary({ amount: 120000 }), {
          includeMedicareLevy: false,
          includeMedicareLevySurcharge: true,
        }),
      RangeError
    );
  });
});
