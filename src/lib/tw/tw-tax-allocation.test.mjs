// src/lib/tw/tw-tax-allocation.test.mjs
// Run with: node --test src/lib/tw/tw-tax-allocation.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calculateTwSalary } from './tw-tax.js';
import {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_BY_YEAR,
  TW_BUDGET_METADATA,
  TW_BUDGET_YEARS,
  calculateTwTaxAllocation,
  calculateTwTaxAllocationFromSalary,
  normalizeTwBudgetYear,
} from './tw-tax-allocation.js';

describe('TW Central Government General Budget dataset (ROC 90–116 / 2001–2027)', () => {
  it('covers 27 consecutive calendar fiscal years 2001–2027 excluding ROC 88 H2 & 89', () => {
    assert.equal(TW_BUDGET_YEARS.length, 27);
    assert.equal(TW_BUDGET_YEARS[0], '2001');
    assert.equal(TW_BUDGET_YEARS[TW_BUDGET_YEARS.length - 1], '2027');
    assert.equal(LATEST_TW_BUDGET_YEAR, '2027');
    assert.equal(TW_BUDGET_METADATA.firstYear, 2001);
    assert.equal(TW_BUDGET_METADATA.latestYear, 2027);
    assert.throws(() => normalizeTwBudgetYear(2000), RangeError);
    assert.throws(() => normalizeTwBudgetYear(89), RangeError);
  });

  it('verifies every single year has 9 categories summing to exact 100% and exact official total', () => {
    for (const yearKey of TW_BUDGET_YEARS) {
      const entry = TW_BUDGET_BY_YEAR[yearKey];
      assert.equal(entry.functions.length, 9, `Year ${yearKey} must have 9 functions`);

      const sumThousands = entry.functions.reduce((acc, fn) => acc + fn.amountThousands, 0);
      assert.equal(sumThousands, entry.totalThousands, `Year ${yearKey} sum must match totalThousands`);

      const shareSum = entry.functions.reduce((acc, fn) => acc + fn.share, 0);
      assert.ok(Math.abs(shareSum - 1) < 1e-12, `Year ${yearKey} shares must sum to 1`);

      const displayPctSum = Math.round(
        entry.functions.reduce((acc, fn) => acc + fn.displayPercentage, 0) * 100
      ) / 100;
      assert.equal(displayPctSum, 100, `Year ${yearKey} displayPercentage must sum to 100.00`);
    }
  });
});

describe('TW tax allocation engine', () => {
  it('allocates NT$100,000 across 9 functions with zero rounding drift across annual/monthly/weekly/daily', () => {
    const res = calculateTwTaxAllocation({ annualTax: 100000, year: 2027 });
    assert.equal(res.year, 2027);
    assert.equal(res.rocYear, 116);
    assert.equal(res.isZeroTax, false);
    assert.equal(res.categories.length, 9);

    const sumAnnual = Math.round(res.categories.reduce((s, c) => s + c.annual, 0) * 100) / 100;
    const sumAnnualRounded = res.categories.reduce((s, c) => s + c.annualRounded, 0);
    const sumMonthly = Math.round(res.categories.reduce((s, c) => s + c.monthly, 0) * 100) / 100;
    const sumWeekly = Math.round(res.categories.reduce((s, c) => s + c.weekly, 0) * 100) / 100;
    const sumDaily = Math.round(res.categories.reduce((s, c) => s + c.daily, 0) * 100) / 100;

    assert.equal(sumAnnual, res.totals.annual);
    assert.equal(sumAnnualRounded, res.totals.annualRounded);
    assert.equal(sumMonthly, res.totals.monthly);
    assert.equal(sumWeekly, res.totals.weekly);
    assert.equal(sumDaily, res.totals.daily);

    // Categories sorted descending by share
    for (let i = 1; i < res.categories.length; i++) {
      assert.ok(res.categories[i - 1].share >= res.categories[i].share);
    }
  });

  it('supports switching any year 2001–2027 via Western or ROC year', () => {
    const y2001 = calculateTwTaxAllocation({ annualTax: 50000, year: 2001 });
    const y90 = calculateTwTaxAllocation({ annualTax: 50000, year: 90 });
    assert.equal(y2001.year, 2001);
    assert.equal(y90.year, 2001);
    assert.equal(y2001.budgetTotalThousands, y90.budgetTotalThousands);
  });

  it('handles zero or negative tax safely without NaN%', () => {
    for (const badTax of [0, -1000, NaN, null, undefined]) {
      const res = calculateTwTaxAllocation({ annualTax: badTax });
      assert.equal(res.isZeroTax, true);
      assert.equal(res.totals.annual, 0);
      assert.equal(res.totals.displayPercentage, 100);
      for (const c of res.categories) {
        assert.equal(c.annual, 0);
        assert.equal(c.monthly, 0);
        assert.equal(c.weekly, 0);
        assert.equal(c.daily, 0);
        assert.ok(Number.isFinite(c.percentage) && c.percentage > 0);
        assert.ok(Number.isFinite(c.displayPercentage) && c.displayPercentage > 0);
      }
    }
  });

  it('matches tw-tax.js calculateTwSalary incomeTax as single source of truth', () => {
    const salaryResult = calculateTwSalary({
      inputMode: 'annual',
      annualSalary: 1200000,
      year: '2027',
    });
    const alloc = calculateTwTaxAllocationFromSalary({
      inputMode: 'annual',
      annualSalary: 1200000,
      year: '2027',
    });
    assert.equal(alloc.inputTaxAmount, salaryResult.annual.incomeTax);
    assert.equal(alloc.taxSource, 'tw_tax_result');
    assert.equal(alloc.year, 2027);
  });
});
