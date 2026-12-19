// src/lib/tw/tw-income-percentile.test.mjs
// Run with: node --test src/lib/tw/tw-income-percentile.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TW_INCOME_BASIS,
  TW_INCOME_COHORTS,
  TW_INCOME_METADATA,
  calculateTwIncomePercentile,
  getTwIncomeForPercentile,
  getTwIncomeMilestones,
  getTwNormalizedDistributionCurve,
} from './tw-income-percentile.js';

describe('TW employee earnings distribution dataset (DGBAS 114年 / 2025)', () => {
  it('stores verified official medians, means, quartiles, and D1–D9 for both cohorts', () => {
    assert.equal(TW_INCOME_METADATA.populationType, 'Employees');
    assert.equal(TW_INCOME_METADATA.surveyYear, 2025);
    assert.equal(TW_INCOME_METADATA.surveyRocYear, 114);

    assert.equal(TW_INCOME_COHORTS.all.officialMedianAnnual, 566000);
    assert.equal(TW_INCOME_COHORTS.all.officialMeanAnnual, 761000);
    assert.equal(TW_INCOME_COHORTS.all.deciles.length, 9);

    assert.equal(TW_INCOME_COHORTS.domesticFullTime.officialMedianAnnual, 602000);
    assert.equal(TW_INCOME_COHORTS.domesticFullTime.officialMeanAnnual, 806000);
    assert.equal(TW_INCOME_COHORTS.domesticFullTime.deciles.length, 9);
  });
});

describe('TW income percentile calculation & inverse consistency', () => {
  it('reproduces every official D1–D9 and Q1/Q3 knot exactly on both forward and inverse lookup', () => {
    for (const basis of [TW_INCOME_BASIS.ALL, TW_INCOME_BASIS.DOMESTIC_FULL_TIME]) {
      const cohort = TW_INCOME_COHORTS[basis];
      for (const knot of cohort.knots) {
        const fwd = calculateTwIncomePercentile(knot.annual, basis);
        assert.ok(
          Math.abs(fwd.exactPercentile - knot.percentile) < 1e-9,
          `${basis} ${knot.label}: expected ${knot.percentile}%, got ${fwd.exactPercentile}%`
        );
        const inv = getTwIncomeForPercentile(knot.percentile, basis);
        assert.equal(inv, knot.annual, `${basis} inverse P${knot.percentile} mismatch`);
      }
    }
  });

  it('maintains strict monotonicity across 0 to NT$50,000,000 and caps display percentile at 99.9%', () => {
    const samples = [
      0, 100000, 250000, 343000, 400000, 566000, 600000, 800000,
      1000000, 1374000, 1500000, 2000000, 3000000, 5000000, 10000000, 50000000,
    ];
    for (const basis of [TW_INCOME_BASIS.ALL, TW_INCOME_BASIS.DOMESTIC_FULL_TIME]) {
      let prevExact = -1;
      for (const salary of samples) {
        const res = calculateTwIncomePercentile(salary, basis);
        assert.ok(
          res.exactPercentile > prevExact,
          `${basis}: non-monotonic at ${salary} (${res.exactPercentile} <= ${prevExact})`
        );
        assert.ok(res.percentile <= 99.9, `${basis}: percentile exceeded 99.9% at ${salary}`);
        assert.ok(res.topPercent >= 0.1 || salary === 0);
        prevExact = res.exactPercentile;
      }

      const ultra = calculateTwIncomePercentile(50000000, basis);
      assert.equal(ultra.percentile, 99.9);
      assert.equal(ultra.topPercent, 0.1);
      assert.equal(ultra.isCappedAtMax, true);
    }
  });

  it('handles zero, negative, and invalid inputs safely without throwing', () => {
    for (const bad of [0, -100000, NaN, null, undefined]) {
      const res = calculateTwIncomePercentile(bad, TW_INCOME_BASIS.ALL);
      assert.equal(res.isZeroIncome, true);
      assert.equal(res.percentile, 0);
      assert.equal(res.topPercent, 100);
      assert.equal(res.exactPercentile, 0);
    }
  });

  it('round-trips arbitrary percentiles across lower ramp, piecewise interior, and Pareto tail', () => {
    for (const basis of [TW_INCOME_BASIS.ALL, TW_INCOME_BASIS.DOMESTIC_FULL_TIME]) {
      for (const p of [3, 10, 25, 37.5, 50, 68, 75, 90, 95, 99]) {
        const income = getTwIncomeForPercentile(p, { basis, round: false });
        const back = calculateTwIncomePercentile(income, basis).exactPercentile;
        assert.ok(Math.abs(back - p) < 1e-6, `${basis} P${p} round-trip drift: ${back}`);
      }
    }
  });

  it('generates valid milestones and pure numeric distribution curve arrays', () => {
    const milestones = getTwIncomeMilestones(TW_INCOME_BASIS.ALL);
    assert.equal(milestones.p10.annualIncome, 343000);
    assert.equal(milestones.p25.annualIncome, 419000);
    assert.equal(milestones.p50.annualIncome, 566000);
    assert.equal(milestones.p75.annualIncome, 871000);
    assert.equal(milestones.p90.annualIncome, 1374000);
    assert.ok(milestones.p95.annualIncome > milestones.p90.annualIncome);
    assert.ok(milestones.p99.annualIncome > milestones.p95.annualIncome);

    const curve = getTwNormalizedDistributionCurve(TW_INCOME_BASIS.ALL);
    assert.equal(curve.length, 60);
    for (const pt of curve) {
      assert.ok(Number.isFinite(pt.density) && pt.density >= 0 && pt.density <= 1);
      assert.ok(Number.isFinite(pt.smoothedDensity) && pt.smoothedDensity >= 0 && pt.smoothedDensity <= 1);
    }
  });
});
