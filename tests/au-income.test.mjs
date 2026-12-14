// tests/au-income.test.mjs
// Run with: node --test tests/au-income.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  AU_INCOME_BRACKETS,
  AU_INCOME_COHORTS,
  AU_INCOME_METADATA,
  INCOME_COHORTS,
  MILESTONE_PERCENTILES,
  calculateIncomePercentile,
  getIncomeForPercentile,
  getIncomeMilestones,
  getNormalizedDistributionCurve,
} from '../src/lib/au/income-percentile.js';

describe('ABS 6337.0 Employee Earnings data layer integrity (August 2025)', () => {
  it('exposes complete immutable metadata, official Table 1 benchmarks, and 51 contiguous brackets', () => {
    assert.equal(AU_INCOME_METADATA.surveyMonthCode, 'Aug-25');
    assert.equal(AU_INCOME_METADATA.surveyPeriod, 'August 2025');
    assert.equal(AU_INCOME_METADATA.applicableFinancialYear, '2025-26');
    assert.equal(AU_INCOME_METADATA.weeksPerYear, 52);
    assert.equal(AU_INCOME_METADATA.bracketCount, 51);
    assert.equal(AU_INCOME_BRACKETS.length, 51);

    // Official ABS Table 1 benchmarks (Australia, Persons, Total, Aug-25)
    assert.equal(AU_INCOME_METADATA.benchmarks.all.medianWeekly, 1425);
    assert.equal(AU_INCOME_METADATA.benchmarks.all.medianAnnual, 74100);
    assert.equal(AU_INCOME_METADATA.benchmarks.all.meanWeekly, 1665.38);
    assert.equal(AU_INCOME_METADATA.benchmarks.all.meanAnnual, 86599.76);
    assert.equal(AU_INCOME_METADATA.benchmarks.fullTime.medianWeekly, 1741);
    assert.equal(AU_INCOME_METADATA.benchmarks.fullTime.medianAnnual, 90532);
    assert.equal(AU_INCOME_METADATA.benchmarks.fullTime.meanWeekly, 2041.78);
    assert.equal(AU_INCOME_METADATA.benchmarks.fullTime.meanAnnual, 106172.56);

    assert.ok(Object.isFrozen(AU_INCOME_METADATA));
    assert.ok(Object.isFrozen(AU_INCOME_COHORTS));
    assert.ok(Object.isFrozen(AU_INCOME_BRACKETS));

    for (const cohortKey of ['all', 'fullTime']) {
      const cohort = AU_INCOME_COHORTS[cohortKey];
      assert.ok(Object.isFrozen(cohort));
      assert.equal(cohort.brackets.length, 51);

      let runningCount = 0;
      for (let i = 0; i < cohort.brackets.length; i++) {
        const b = cohort.brackets[i];
        assert.ok(Object.isFrozen(b));
        assert.ok(b.count > 0, `${cohortKey}[${i}] count must be positive`);
        runningCount += b.count;
        assert.equal(b.cumulativeCount, runningCount);

        if (i > 0) {
          assert.equal(b.annualMin, cohort.brackets[i - 1].annualMax);
        }
      }

      assert.equal(runningCount, cohort.totalEmployees);
      assert.equal(cohort.brackets[50].annualMin, 260000);
      assert.equal(cohort.brackets[50].annualMax, null);
      assert.equal(cohort.brackets[50].cumulativePct, 100);
    }
  });
});

describe('calculateIncomePercentile — monotonicity, boundaries & interpolation', () => {
  it('enforces strict monotonic non-decreasing percentiles across $0 to $5,000,000', () => {
    const grid = [
      0, 1, 500, 2600, 5200, 10400, 20000, 35000, 50000, 65000, 74100, 80000, 90532, 100000,
      110000, 125000, 150000, 175000, 190000, 220000, 259999, 260000, 260001, 300000, 350000,
      500000, 1000000, 2000000, 5000000, 10000000,
    ];

    for (const cohort of [INCOME_COHORTS.ALL, INCOME_COHORTS.FULL_TIME]) {
      let prevExact = -1;
      let prevDisplay = -1;
      for (const inc of grid) {
        const res = calculateIncomePercentile(inc, { cohort });
        assert.ok(
          res.exactPercentile > prevExact,
          `[${cohort}] exactPercentile must strictly increase at $${inc}: ${res.exactPercentile} <= ${prevExact}`
        );
        assert.ok(
          res.percentile >= prevDisplay,
          `[${cohort}] display percentile must not decrease at $${inc}: ${res.percentile} < ${prevDisplay}`
        );
        assert.ok(res.exactPercentile >= 0 && res.exactPercentile < 100);
        assert.ok(res.percentile >= 0 && res.percentile < 100);
        prevExact = res.exactPercentile;
        prevDisplay = res.percentile;
      }
    }
  });

  it('handles $0 and extreme high income ($5,000,000) boundaries cleanly without exceeding 100%', () => {
    const zero = calculateIncomePercentile(0);
    assert.equal(zero.percentile, 0);
    assert.equal(zero.exactPercentile, 0);
    assert.equal(zero.topPercent, 100);
    assert.equal(zero.exactTopPercent, 100);
    assert.equal(zero.estimatedBelowCount, 0);
    assert.equal(zero.estimatedAboveCount, zero.totalEmployees);
    assert.equal(zero.bracket.index, 0);
    assert.equal(zero.bracket.weeklyLabel, '$1 - $99');
    assert.equal(zero.vsMedian.multiple, 0);

    const fiveMillion = calculateIncomePercentile(5_000_000);
    assert.equal(fiveMillion.bracket.index, 50);
    assert.equal(fiveMillion.bracket.isOpenEnded, true);
    assert.equal(fiveMillion.bracket.weeklyLabel, '$5,000 and over');
    assert.equal(fiveMillion.interpolationMethod, 'pareto-type-1-tail');
    assert.ok(fiveMillion.exactPercentile > 99.99 && fiveMillion.exactPercentile < 100);
    assert.equal(fiveMillion.percentile, 99.99);
    assert.equal(fiveMillion.topPercent, 0.01);
    assert.ok(fiveMillion.exactTopPercent > 0 && fiveMillion.exactTopPercent < 0.01);
  });

  it('is continuous across the $260,000 bounded-to-Pareto seam', () => {
    for (const cohort of [INCOME_COHORTS.ALL, INCOME_COHORTS.FULL_TIME]) {
      const below = calculateIncomePercentile(259999.99, { cohort });
      const atBoundary = calculateIncomePercentile(260000, { cohort });
      const above = calculateIncomePercentile(260000.01, { cohort });

      assert.equal(below.interpolationMethod, 'piecewise-linear');
      assert.equal(atBoundary.interpolationMethod, 'pareto-type-1-tail');
      assert.ok(Math.abs(atBoundary.exactPercentile - below.exactPercentile) < 1e-4);
      assert.ok(Math.abs(above.exactPercentile - atBoundary.exactPercentile) < 1e-4);
      assert.ok(below.exactPercentile < atBoundary.exactPercentile);
      assert.ok(atBoundary.exactPercentile < above.exactPercentile);
    }
  });

  it('computes accurate Median & Mean comparisons and full-time vs all-employees ordering', () => {
    const rAll = calculateIncomePercentile(110000, { cohort: 'all' });
    const rFt = calculateIncomePercentile(110000, { cohort: 'fullTime' });

    // For the same $110k salary, percentile among all employees > percentile among full-time employees
    assert.ok(rAll.exactPercentile > rFt.exactPercentile);

    // Exact difference & multiple against ABS Table 1 official Median ($74,100) and Mean ($86,599.76)
    assert.equal(rAll.vsMedian.officialAnnual, 74100);
    assert.equal(rAll.vsMedian.difference, 35900);
    assert.equal(rAll.vsMedian.multiple, Math.round((110000 / 74100) * 10000) / 10000);
    assert.equal(rAll.vsMean.officialAnnual, 86599.76);
    assert.equal(rAll.vsMean.difference, 23400.24);
  });

  it('returns valid pure-numeric normalized distribution curve points for charting', () => {
    const curve = getNormalizedDistributionCurve({ cohort: 'all' });
    assert.equal(curve.length, 70); // 50 empirical ABS bins + 20 Pareto tail bins

    const maxRaw = Math.max(...curve.map((pt) => pt.density));
    const maxSmooth = Math.max(...curve.map((pt) => pt.smoothedDensity));
    assert.equal(maxRaw, 1);
    assert.equal(maxSmooth, 1);

    for (let i = 0; i < curve.length; i++) {
      const pt = curve[i];
      assert.ok(Number.isFinite(pt.annualIncome) && pt.annualIncome > 0);
      assert.ok(pt.density >= 0 && pt.density <= 1);
      assert.ok(pt.smoothedDensity >= 0 && pt.smoothedDensity <= 1);
      if (i > 0) {
        assert.ok(pt.annualIncome > curve[i - 1].annualIncome);
        assert.ok(pt.cumulativePct > curve[i - 1].cumulativePct);
      }
    }
  });
});

describe('getIncomeForPercentile — inverse lookup & round-trip consistency', () => {
  it('inverts calculateIncomePercentile accurately across bounded brackets and Pareto tail', () => {
    const targets = [0, 1, 5, 10, 25, 50, 75, 90, 95, 98, 99, 99.5, 99.9];

    for (const cohort of [INCOME_COHORTS.ALL, INCOME_COHORTS.FULL_TIME]) {
      let prevIncome = -1;
      for (const targetPct of targets) {
        const income = getIncomeForPercentile(targetPct, { cohort });
        assert.ok(income > prevIncome, `[${cohort}] income for P${targetPct} must strictly increase`);
        prevIncome = income;

        const back = calculateIncomePercentile(income, { cohort });
        assert.ok(
          Math.abs(back.exactPercentile - targetPct) < 1e-4,
          `[${cohort}] Round-trip drift for P${targetPct}: got ${back.exactPercentile} from $${income}`
        );
      }

      // Unrounded exact inverse round-trips to machine precision
      for (const targetPct of [10, 50, 90, 99, 99.9]) {
        const exactIncome = getIncomeForPercentile(targetPct, { cohort, round: false });
        const back = calculateIncomePercentile(exactIncome, { cohort });
        assert.ok(
          Math.abs(back.exactPercentile - targetPct) < 1e-10,
          `[${cohort}] Exact round-trip drift for P${targetPct}`
        );
      }
    }
  });

  it('exposes all 7 key milestones strictly increasing and anchored exactly to official ABS Table 1 medians', () => {
    for (const [cohort, expectedMedianAnnual, expectedMedianWeekly] of [
      [INCOME_COHORTS.ALL, 74100, 1425],
      [INCOME_COHORTS.FULL_TIME, 90532, 1741],
    ]) {
      const milestones = getIncomeMilestones({ cohort });
      let prev = 0;
      for (const p of MILESTONE_PERCENTILES) {
        const m = milestones[`p${p}`];
        assert.equal(m.percentile, p);
        assert.ok(m.annualIncome > prev);
        prev = m.annualIncome;
      }

      // Exact P50 match to ABS Table 1 official median
      assert.equal(milestones.p50.annualIncome, expectedMedianAnnual);
      assert.equal(milestones.p50.weeklyIncome, expectedMedianWeekly);
      assert.equal(milestones.p50.isMedianAnchored, true);
      assert.equal(milestones.p50.interpolationMethod, 'median-anchored-piecewise-linear');
      assert.equal(getIncomeForPercentile(50, { cohort }), expectedMedianAnnual);

      // Forward query at official median returns exact 50.00% / Top 50.00%
      const atMedian = calculateIncomePercentile(expectedMedianAnnual, { cohort });
      assert.equal(atMedian.percentile, 50);
      assert.equal(atMedian.topPercent, 50);
      assert.equal(atMedian.exactPercentile, 50);
      assert.equal(atMedian.exactTopPercent, 50);
      assert.equal(atMedian.interpolationMethod, 'median-anchored-piecewise-linear');
      assert.equal(atMedian.bracket.isMedianAnchored, true);
      assert.equal(atMedian.bracket.medianAnchorAnnual, expectedMedianAnnual);
      assert.equal(atMedian.bracket.medianAnchorWeekly, expectedMedianWeekly);
    }
  });

  it('maintains strict monotonicity and zero round-trip error around the P50 median anchor', () => {
    for (const [cohort, medianAnnual] of [
      [INCOME_COHORTS.ALL, 74100],
      [INCOME_COHORTS.FULL_TIME, 90532],
    ]) {
      const probes = [
        medianAnnual - 1000,
        medianAnnual - 100,
        medianAnnual - 1,
        medianAnnual,
        medianAnnual + 1,
        medianAnnual + 100,
        medianAnnual + 1000,
      ];

      let prevExactPct = -1;
      for (const income of probes) {
        const res = calculateIncomePercentile(income, { cohort });
        assert.ok(
          res.exactPercentile > prevExactPct,
          `[${cohort}] Monotonicity failed near median at $${income}`
        );
        if (income < medianAnnual) assert.ok(res.exactPercentile < 50);
        if (income === medianAnnual) assert.equal(res.exactPercentile, 50);
        if (income > medianAnnual) assert.ok(res.exactPercentile > 50);

        const invIncome = getIncomeForPercentile(res.exactPercentile, { cohort, round: false });
        assert.ok(
          Math.abs(invIncome - income) < 1e-9,
          `[${cohort}] Round-trip drift at $${income}: got $${invIncome}`
        );
        prevExactPct = res.exactPercentile;
      }

      // Also check percentile-to-income-to-percentile round-trip across both halves of median bracket
      for (const pct of [49.0, 49.5, 49.99, 50.0, 50.01, 50.5, 51.0]) {
        const inc = getIncomeForPercentile(pct, { cohort, round: false });
        const back = calculateIncomePercentile(inc, { cohort });
        assert.ok(
          Math.abs(back.exactPercentile - pct) < 1e-10,
          `[${cohort}] Percentile round-trip drift at P${pct}: got ${back.exactPercentile}`
        );
      }
    }
  });

  it('rejects out-of-range or malformed inputs with RangeError', () => {
    assert.throws(() => calculateIncomePercentile(-1), RangeError);
    assert.throws(() => calculateIncomePercentile(NaN), RangeError);
    assert.throws(() => calculateIncomePercentile(Infinity), RangeError);
    assert.throws(() => calculateIncomePercentile(''), RangeError);
    assert.throws(() => calculateIncomePercentile(null), RangeError);
    assert.throws(() => calculateIncomePercentile(50000, { cohort: 'unknown' }), RangeError);

    assert.throws(() => getIncomeForPercentile(-0.1), RangeError);
    assert.throws(() => getIncomeForPercentile(100), RangeError);
    assert.throws(() => getIncomeForPercentile(105), RangeError);
    assert.throws(() => getIncomeForPercentile(NaN), RangeError);
    assert.throws(() => getIncomeForPercentile(''), RangeError);
  });
});
