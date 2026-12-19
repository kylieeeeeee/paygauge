// src/lib/tw/tw-cpi.test.mjs
// Run with: node --test src/lib/tw/tw-cpi.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TW_CPI_ANNUAL,
  TW_CPI_METADATA,
  TW_CPI_MONTHLY,
  TW_CPI_MONTHS,
  TW_CPI_YEARS,
  calculateTwPurchasingPower,
  compareTwNominalVsRealSalary,
  getTwSalaryPurchasingPowerTrend,
  isValidTwCpiPeriod,
  resolveTwCpiPeriod,
} from './tw-cpi.js';

describe('TW CPI dataset integrity (DGBAS 1981–2026)', () => {
  it('covers 1981–2025 annual (45 years) and 1981-01–2026-11 monthly (551 months) with zero gaps', () => {
    assert.equal(TW_CPI_YEARS.length, 45);
    assert.equal(TW_CPI_YEARS[0], '1981');
    assert.equal(TW_CPI_YEARS[TW_CPI_YEARS.length - 1], '2025');

    assert.equal(TW_CPI_MONTHS.length, 551);
    assert.equal(TW_CPI_MONTHS[0], '1981-01');
    assert.equal(TW_CPI_MONTHS[TW_CPI_MONTHS.length - 1], '2026-11');

    assert.equal(TW_CPI_ANNUAL['2021'], 100);
    assert.equal(TW_CPI_METADATA.baseYear, 2021);
    assert.equal(TW_CPI_METADATA.baseRocYear, 110);
    assert.match(TW_CPI_METADATA.source, /主計總處/);
  });

  it('resolves Western years, ROC years, ISO year-months, and latest aliases', () => {
    assert.equal(resolveTwCpiPeriod(2000).cpi, TW_CPI_ANNUAL['2000']);
    assert.equal(resolveTwCpiPeriod('89年').cpi, TW_CPI_ANNUAL['2000']);
    assert.equal(resolveTwCpiPeriod('民國110年').cpi, 100);
    assert.equal(resolveTwCpiPeriod('2026-11').cpi, TW_CPI_MONTHLY['2026-11']);
    assert.equal(resolveTwCpiPeriod('115年11月').cpi, TW_CPI_MONTHLY['2026-11']);
    assert.equal(resolveTwCpiPeriod('latest').key, '2026-11');
    assert.equal(resolveTwCpiPeriod('latest-year').key, '2025');
    assert.equal(isValidTwCpiPeriod('2026-11'), true);
    assert.equal(isValidTwCpiPeriod('1970'), false);
    assert.equal(isValidTwCpiPeriod('2030-01'), false);
  });
});

describe('TW CPI purchasing power & real wage calculations', () => {
  it('computes exact purchasing power conversion amount * (endIndex / startIndex)', () => {
    const res = calculateTwPurchasingPower({
      amount: 100000,
      fromPeriod: 2000,
      toPeriod: 2025,
    });
    const expected = Math.round((100000 * (TW_CPI_ANNUAL['2025'] / TW_CPI_ANNUAL['2000']) + Number.EPSILON) * 100) / 100;
    assert.equal(res.equivalentAmount, expected);
    assert.equal(res.direction, 'forward');
    assert.equal(res.swapped, false);
    assert.equal(res.yearsElapsed, 25);
    assert.ok(res.cumulativeInflationPct > 30);
    assert.ok(Number.isFinite(res.cagrPct) && res.cagrPct > 0);
  });

  it('handles start > end safely in both default backward and autoSwap modes', () => {
    const backward = calculateTwPurchasingPower({
      amount: 100000,
      fromPeriod: 2025,
      toPeriod: 2000,
    });
    assert.equal(backward.direction, 'backward');
    assert.equal(backward.swapped, false);
    assert.ok(backward.equivalentAmount < 100000);
    assert.ok(Number.isFinite(backward.cagrPct));

    const swapped = calculateTwPurchasingPower({
      amount: 100000,
      fromPeriod: 2025,
      toPeriod: 2000,
      autoSwap: true,
    });
    assert.equal(swapped.direction, 'forward');
    assert.equal(swapped.swapped, true);
    assert.equal(swapped.from.key, '2000');
    assert.equal(swapped.to.key, '2025');
    assert.ok(swapped.equivalentAmount > 100000);
  });

  it('never produces NaN or Infinity for zero, negative, or invalid amounts', () => {
    for (const bad of [0, -50000, NaN, null, undefined, '']) {
      const pp = calculateTwPurchasingPower({
        amount: bad,
        fromPeriod: 2015,
        toPeriod: 2025,
      });
      assert.equal(pp.isZeroAmount, true);
      assert.equal(pp.equivalentAmount, 0);
      assert.ok(Number.isFinite(pp.cumulativeInflationPct));
      assert.ok(Number.isFinite(pp.cagrPct));

      const cmp = compareTwNominalVsRealSalary({
        pastSalary: bad,
        currentSalary: 800000,
        pastPeriod: 2015,
        currentPeriod: 2025,
      });
      assert.equal(cmp.isZeroBaseSalary, true);
      assert.ok(Number.isFinite(cmp.realChangePct));
      assert.ok(Number.isFinite(cmp.nominalChangePct));
      assert.ok(Number.isFinite(cmp.breakEvenSalary));
    }
  });

  it('computes exact Fisher real wage check and break-even nominal salary', () => {
    const res = compareTwNominalVsRealSalary({
      pastSalary: 600000,
      currentSalary: 700000,
      pastPeriod: 2015,
      currentPeriod: 2025,
    });
    const ratio = TW_CPI_ANNUAL['2025'] / TW_CPI_ANNUAL['2015'];
    const expectedBreakEven = Math.round((600000 * ratio + Number.EPSILON) * 100) / 100;
    assert.equal(res.breakEvenSalary, expectedBreakEven);
    assert.equal(res.status, 'ahead');
    assert.equal(res.beatInflation, true);
    assert.ok(Math.abs(res.realGapAmount - (700000 - expectedBreakEven)) < 0.02);

    const trend = getTwSalaryPurchasingPowerTrend({
      currentSalary: 800000,
      years: 5,
      asOfPeriod: '2026-11',
    });
    assert.equal(trend.series.length, 6);
    assert.equal(trend.series[0].period, '2021-11');
    assert.equal(trend.series[5].period, '2026-11');
    assert.equal(trend.series[5].equivalentSalary, 800000);
  });
});
