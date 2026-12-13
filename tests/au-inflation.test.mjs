// tests/au-inflation.test.mjs
// Run with: node --test tests/au-inflation.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  AU_CPI_ANNUAL,
  AU_CPI_FINANCIAL_YEAR,
  AU_CPI_FINANCIAL_YEARS,
  AU_CPI_METADATA,
  AU_CPI_QUARTERLY,
  AU_CPI_QUARTERS,
  AU_CPI_YEARS,
  calculatePurchasingPower,
  compareNominalVsRealSalary,
  getSalaryPurchasingPowerTrend,
  resolveCpiPeriod,
} from '../src/lib/au/inflation.js';
import {
  buildFiveYearPreviewChartGeometry,
  buildPurchasingPowerChartGeometry,
  buildRealWageChartGeometry,
} from '../src/lib/au/inflation-charts.js';
import {
  formatNumberWithCommas,
  parseFormattedNumber,
} from '../src/lib/format-number-input.js';

describe('ABS CPI data layer integrity (Series A2325846C)', () => {
  it('exposes complete metadata and immutable exports', () => {
    assert.equal(AU_CPI_METADATA.seriesId, 'A2325846C');
    assert.equal(AU_CPI_METADATA.firstQuarter, '1948-Q3');
    assert.equal(AU_CPI_METADATA.latestQuarter, '2026-Q3');
    assert.equal(AU_CPI_METADATA.latestQuarterLabel, 'Sep 2026');
    assert.equal(AU_CPI_METADATA.indexReferencePeriod, 'September 2025 = 100.0');
    assert.equal(AU_CPI_METADATA.quarterCount, 313);
    assert.equal(AU_CPI_METADATA.firstFullYear, 1949);
    assert.equal(AU_CPI_METADATA.latestFullYear, 2025);
    assert.equal(AU_CPI_METADATA.fullYearCount, 77);
    assert.equal(AU_CPI_METADATA.firstFinancialYear, '1948-49');
    assert.equal(AU_CPI_METADATA.latestFinancialYear, '2025-26');
    assert.equal(AU_CPI_METADATA.financialYearCount, 78);

    assert.ok(Object.isFrozen(AU_CPI_METADATA));
    assert.ok(Object.isFrozen(AU_CPI_QUARTERLY));
    assert.ok(Object.isFrozen(AU_CPI_ANNUAL));
    assert.ok(Object.isFrozen(AU_CPI_FINANCIAL_YEAR));
  });

  it('contains strictly contiguous quarterly observations with no gaps', () => {
    assert.equal(AU_CPI_QUARTERS.length, AU_CPI_METADATA.quarterCount);
    assert.equal(AU_CPI_QUARTERS[0], '1948-Q3');
    assert.equal(AU_CPI_QUARTERS[AU_CPI_QUARTERS.length - 1], '2026-Q3');

    for (let i = 0; i < AU_CPI_QUARTERS.length; i++) {
      const key = AU_CPI_QUARTERS[i];
      const val = AU_CPI_QUARTERLY[key];
      assert.equal(typeof val, 'number', `${key} should be numeric`);
      assert.ok(val > 0 && Number.isFinite(val), `${key} should be positive finite`);

      if (i > 0) {
        const [py, pq] = AU_CPI_QUARTERS[i - 1].split('-Q').map(Number);
        const [cy, cq] = key.split('-Q').map(Number);
        const expectedY = pq === 4 ? py + 1 : py;
        const expectedQ = pq === 4 ? 1 : pq + 1;
        assert.equal(cy, expectedY, `Year discontinuity between ${AU_CPI_QUARTERS[i - 1]} and ${key}`);
        assert.equal(cq, expectedQ, `Quarter discontinuity between ${AU_CPI_QUARTERS[i - 1]} and ${key}`);
      }
    }
  });

  it('matches official ABS TABLE 17 spot values and exact 4-quarter annual averages', () => {
    // Official ABS TABLE 17 / TABLE 18 spot values (Reference: Sep 2025 = 100.0)
    assert.equal(AU_CPI_QUARTERLY['1948-Q3'], 2.59);
    assert.equal(AU_CPI_QUARTERLY['2000-Q3'], 50.59);
    assert.equal(AU_CPI_QUARTERLY['2015-Q3'], 74.98);
    assert.equal(AU_CPI_QUARTERLY['2021-Q3'], 83.17);
    assert.equal(AU_CPI_QUARTERLY['2025-Q3'], 99.73);
    assert.equal(AU_CPI_QUARTERLY['2026-Q3'], 103.64);

    // Annual averages must equal the exact arithmetic mean of Q1–Q4
    for (const year of AU_CPI_YEARS) {
      const qSum =
        AU_CPI_QUARTERLY[`${year}-Q1`] +
        AU_CPI_QUARTERLY[`${year}-Q2`] +
        AU_CPI_QUARTERLY[`${year}-Q3`] +
        AU_CPI_QUARTERLY[`${year}-Q4`];
      const expected = Math.round((qSum / 4 + Number.EPSILON) * 10000) / 10000;
      assert.equal(AU_CPI_ANNUAL[String(year)], expected, `Annual average mismatch for ${year}`);
    }

    // Incomplete years (1948 and 2026) should not appear in complete calendar-year averages
    assert.equal(AU_CPI_ANNUAL['1948'], undefined);
    assert.equal(AU_CPI_ANNUAL['2026'], undefined);

    // Financial year averages must equal exact mean of Y-Q3, Y-Q4, (Y+1)-Q1, (Y+1)-Q2
    for (const fy of AU_CPI_FINANCIAL_YEARS) {
      const y = Number(fy.slice(0, 4));
      const qSum =
        AU_CPI_QUARTERLY[`${y}-Q3`] +
        AU_CPI_QUARTERLY[`${y}-Q4`] +
        AU_CPI_QUARTERLY[`${y + 1}-Q1`] +
        AU_CPI_QUARTERLY[`${y + 1}-Q2`];
      const expected = Math.round((qSum / 4 + Number.EPSILON) * 10000) / 10000;
      assert.equal(AU_CPI_FINANCIAL_YEAR[fy], expected, `FY average mismatch for ${fy}`);
    }
  });
});

describe('resolveCpiPeriod', () => {
  it('parses all supported quarter, calendar-year, financial-year, and alias formats', () => {
    const latest = resolveCpiPeriod('latest');
    assert.equal(latest.key, '2026-Q3');
    assert.equal(latest.type, 'quarter');
    assert.equal(latest.label, 'Sep 2026');
    assert.equal(latest.cpi, 103.64);
    assert.equal(latest.midpoint, 2026.625);

    for (const alias of ['2026-Q3', '2026Q3', 'Q3 2026', 'Sep 2026', 'September 2026', { year: 2026, quarter: 3 }]) {
      const p = resolveCpiPeriod(alias);
      assert.equal(p.key, '2026-Q3');
      assert.equal(p.cpi, 103.64);
    }

    const y2000Num = resolveCpiPeriod(2000);
    const y2000Str = resolveCpiPeriod('2000');
    assert.deepEqual(y2000Num, y2000Str);
    assert.equal(y2000Num.type, 'year');
    assert.equal(y2000Num.cpi, 49.63);
    assert.equal(y2000Num.midpoint, 2000.5);

    const latestYear = resolveCpiPeriod('latest-year');
    assert.equal(latestYear.key, '2025');
    assert.equal(latestYear.cpi, 99.045);

    const fy = resolveCpiPeriod('2025-26');
    const fyPrefix = resolveCpiPeriod('FY2025-26');
    const latestFy = resolveCpiPeriod('latest-fy');
    assert.deepEqual(fy, fyPrefix);
    assert.deepEqual(fy, latestFy);
    assert.equal(fy.type, 'fy');
    assert.equal(fy.label, 'FY 2025-26');
    assert.equal(fy.cpi, 101.015);
    assert.equal(fy.midpoint, 2026);
  });

  it('throws RangeError for malformed or out-of-range periods', () => {
    assert.throws(() => resolveCpiPeriod(''), RangeError);
    assert.throws(() => resolveCpiPeriod('1940-Q1'), RangeError);
    assert.throws(() => resolveCpiPeriod('2026-Q4'), RangeError);
    assert.throws(() => resolveCpiPeriod('2026'), RangeError); // incomplete calendar year
    assert.throws(() => resolveCpiPeriod('2025-27'), RangeError); // invalid FY pair
    assert.throws(() => resolveCpiPeriod('Jan 2025'), RangeError);
    assert.throws(() => resolveCpiPeriod({ year: 2025, quarter: 5 }), RangeError);
  });
});

describe('calculatePurchasingPower', () => {
  it('computes exact purchasing power, cumulative inflation, and CAGR across quarters', () => {
    // 2000-Q3 (50.59) -> 2026-Q3 (103.64), exact 26.0 years
    const res = calculatePurchasingPower({
      amount: 100,
      fromPeriod: '2000-Q3',
      toPeriod: '2026-Q3',
    });

    const expectedRatio = 103.64 / 50.59;
    const expectedEquiv = Math.round(100 * expectedRatio * 100) / 100;
    const expectedCumPct = Math.round((expectedRatio - 1) * 10000) / 100;
    const expectedCagrPct = Math.round((Math.pow(expectedRatio, 1 / 26) - 1) * 10000) / 100;

    assert.equal(res.from.cpi, 50.59);
    assert.equal(res.to.cpi, 103.64);
    assert.equal(res.yearsElapsed, 26);
    assert.equal(res.direction, 'forward');
    assert.equal(res.equivalentAmount, expectedEquiv); // $204.86
    assert.equal(res.cumulativeInflationPct, expectedCumPct); // 104.86%
    assert.equal(res.cagrPct, expectedCagrPct); // 2.80%

    // Verify compounding identity: amount * (1 + cagr)^years === equivalentAmountRaw
    const compounded = res.amount * Math.pow(1 + res.cagr, res.yearsElapsed);
    assert.ok(Math.abs(compounded - res.equivalentAmount) < 0.01);
  });

  it('supports calendar-year comparisons matching RBA annual calculator methodology', () => {
    // 2000 (49.63) -> 2025 (99.045), exact 25.0 years
    const res = calculatePurchasingPower({
      amount: 100,
      fromPeriod: 2000,
      toPeriod: 2025,
    });
    assert.equal(res.yearsElapsed, 25);
    assert.equal(res.equivalentAmount, 199.57);
    assert.equal(res.cumulativeInflationPct, 99.57);
    assert.equal(res.cagrPct, 2.8);
  });

  it('supports mixed-granularity conversion (e.g. Calendar Year 2000 -> latest 2026-Q3)', () => {
    const res = calculatePurchasingPower({
      amount: 100000,
      fromPeriod: 2000,
      toPeriod: 'latest',
    });
    assert.equal(res.from.key, '2000');
    assert.equal(res.to.key, '2026-Q3');
    // 2026.625 - 2000.5 = 26.125 years
    assert.equal(res.yearsElapsed, 26.125);
    assert.equal(res.equivalentAmount, Math.round((100000 * 103.64) / 49.63 * 100) / 100);
  });

  it('handles backward conversion and round-trip reversibility', () => {
    const forward = calculatePurchasingPower({
      amount: 100000,
      fromPeriod: '2021-Q3',
      toPeriod: '2026-Q3',
    });
    const back = calculatePurchasingPower({
      amount: forward.equivalentAmount,
      fromPeriod: '2026-Q3',
      toPeriod: '2021-Q3',
    });

    assert.equal(back.direction, 'backward');
    assert.equal(back.yearsElapsed, -5);
    assert.ok(back.cumulativeInflationPct < 0);
    assert.ok(back.cagrPct < 0);
    assert.ok(Math.abs(back.equivalentAmount - 100000) <= 0.02);

    // Compounding identity holds in reverse direction too: amount * (1 + cagr)^|years| = equivalentAmount
    const compoundedBack = back.amount * Math.pow(1 + back.cagr, Math.abs(back.yearsElapsed));
    assert.ok(Math.abs(compoundedBack - back.equivalentAmount) < 0.02);
  });

  it('handles same-period and zero-amount edge cases', () => {
    const same = calculatePurchasingPower({
      amount: 85000,
      fromPeriod: '2026-Q3',
      toPeriod: '2026-Q3',
    });
    assert.equal(same.direction, 'same');
    assert.equal(same.yearsElapsed, 0);
    assert.equal(same.equivalentAmount, 85000);
    assert.equal(same.amountDifference, 0);
    assert.equal(same.cumulativeInflationPct, 0);
    assert.equal(same.cagrPct, 0);

    const zero = calculatePurchasingPower({
      amount: 0,
      fromPeriod: '2021-Q3',
      toPeriod: '2026-Q3',
    });
    assert.equal(zero.equivalentAmount, 0);
    assert.ok(zero.cumulativeInflationPct > 20);
  });

  it('rejects negative or non-finite amounts', () => {
    assert.throws(
      () => calculatePurchasingPower({ amount: -100, fromPeriod: '2021-Q3', toPeriod: '2026-Q3' }),
      RangeError
    );
    assert.throws(
      () => calculatePurchasingPower({ amount: Number.NaN, fromPeriod: '2021-Q3', toPeriod: '2026-Q3' }),
      RangeError
    );
  });
});

describe('getSalaryPurchasingPowerTrend', () => {
  it('returns a 6-point 5-year quarterly purchasing power trend ending at latest quarter', () => {
    const trend = getSalaryPurchasingPowerTrend(100000);
    const trendObj = getSalaryPurchasingPowerTrend({ currentSalary: 100000 });
    assert.deepEqual(trend, trendObj);

    assert.equal(trend.years, 5);
    assert.equal(trend.startPeriod.key, '2021-Q3');
    assert.equal(trend.endPeriod.key, '2026-Q3');
    assert.equal(trend.series.length, 6);
    assert.deepEqual(
      trend.series.map((p) => p.period),
      ['2021-Q3', '2022-Q3', '2023-Q3', '2024-Q3', '2025-Q3', '2026-Q3']
    );

    const first = trend.series[0];
    const last = trend.series[trend.series.length - 1];

    // Key invariants for Bento chart curves
    assert.equal(first.realPurchasingPower, 100000);
    assert.equal(first.purchasingPowerIndex, 100);
    assert.equal(first.cumulativeInflationFromStartPct, 0);
    assert.equal(last.equivalentSalary, 100000);
    assert.equal(last.requiredTodayToMatch, 100000);

    // Symmetry: today's $100k expressed in 2021-Q3 dollars equals real value of flat $100k in 2026-Q3
    assert.equal(first.equivalentSalary, last.realPurchasingPower);
    assert.equal(trend.equivalentAtStart, first.equivalentSalary);
    assert.equal(trend.requiredTodayToMatchStart, first.requiredTodayToMatch);
    assert.equal(
      Math.round((trend.purchasingPowerRetainedPct + trend.purchasingPowerLossPct) * 100) / 100,
      100
    );

    // Check YoY inflation on 2026-Q3 vs 2025-Q3: (103.64 / 99.73 - 1) * 100 = 3.92%
    assert.equal(last.yoyInflationPct, 3.92);
    // Check YoY inflation on 2022-Q3 vs 2021-Q3: (89.20 / 83.17 - 1) * 100 = 7.25%
    assert.equal(trend.series[1].yoyInflationPct, 7.25);
  });

  it('supports calendar-year and financial-year trend anchors', () => {
    const annualTrend = getSalaryPurchasingPowerTrend({
      currentSalary: 120000,
      years: 5,
      asOfPeriod: 'latest-year',
    });
    assert.deepEqual(
      annualTrend.series.map((p) => p.period),
      ['2020', '2021', '2022', '2023', '2024', '2025']
    );

    const fyTrend = getSalaryPurchasingPowerTrend({
      currentSalary: 120000,
      years: 5,
      asOfPeriod: 'latest-fy',
    });
    assert.deepEqual(
      fyTrend.series.map((p) => p.period),
      ['2020-21', '2021-22', '2022-23', '2023-24', '2024-25', '2025-26']
    );
  });

  it('rejects invalid salary or year spans', () => {
    assert.throws(() => getSalaryPurchasingPowerTrend({ currentSalary: -1 }), RangeError);
    assert.throws(() => getSalaryPurchasingPowerTrend({ currentSalary: 100000, years: 0 }), RangeError);
    assert.throws(() => getSalaryPurchasingPowerTrend({ currentSalary: 100000, years: 2.5 }), RangeError);
  });
});

describe('compareNominalVsRealSalary', () => {
  it('identifies exact break-even salary and zero real change', () => {
    // 2021-Q3 (83.17) -> 2026-Q3 (103.64): break-even for $100,000 is $124,612.24
    const res = compareNominalVsRealSalary({
      pastSalary: 100000,
      currentSalary: 124612.24,
      pastPeriod: '2021-Q3',
      currentPeriod: '2026-Q3',
    });

    assert.equal(res.breakEvenSalary, 124612.24);
    assert.equal(res.cumulativeInflationPct, 24.61);
    assert.equal(res.nominalChangePct, 24.61);
    assert.equal(res.realChangePct, 0);
    assert.equal(res.realGapAmount, 0);
    assert.equal(res.status, 'matched');
    assert.equal(res.beatInflation, false);
    assert.equal(res.keptUpWithInflation, true);
  });

  it('uses exact Fisher equation (not naive subtraction) when salary lags inflation', () => {
    // Nominal raise +15% vs +24.61% inflation -> real = 1.15 / (103.64 / 83.17) - 1 = -7.71% (NOT -9.61%)
    const res = compareNominalVsRealSalary({
      pastSalary: 100000,
      currentSalary: 115000,
      pastPeriod: '2021-Q3',
      currentPeriod: '2026-Q3',
    });

    assert.equal(res.nominalChangePct, 15);
    assert.equal(res.cumulativeInflationPct, 24.61);
    assert.equal(res.breakEvenSalary, 124612.24);
    assert.equal(res.realChangePct, -7.71);
    assert.equal(res.realGapAmount, -9612.24);
    assert.equal(res.status, 'behind');
    assert.equal(res.beatInflation, false);
    assert.equal(res.keptUpWithInflation, false);

    // Exact Fisher check: (1 + realChangeRate) * (1 + cumulativeInflationRate) === (1 + nominalChangeRate)
    const lhs = (1 + res.realChangeRate) * (1 + res.cumulativeInflationRate);
    const rhs = 1 + res.nominalChangeRate;
    assert.ok(Math.abs(lhs - rhs) < 1e-12);
  });

  it('reports real gain when salary outpaces inflation', () => {
    const res = compareNominalVsRealSalary({
      pastSalary: 100000,
      currentSalary: 140000,
      pastPeriod: '2021-Q3',
      currentPeriod: '2026-Q3',
    });

    assert.equal(res.nominalChangePct, 40);
    assert.equal(res.realChangePct, 12.35);
    assert.equal(res.realGapAmount, 15387.76);
    assert.equal(res.status, 'ahead');
    assert.equal(res.beatInflation, true);
    assert.equal(res.keptUpWithInflation, true);
    assert.ok(res.realCagrPct > 0);
  });

  it('handles zero current salary and invalid pastSalary', () => {
    const zeroCurrent = compareNominalVsRealSalary({
      pastSalary: 80000,
      currentSalary: 0,
      pastPeriod: '2021-Q3',
      currentPeriod: '2026-Q3',
    });
    assert.equal(zeroCurrent.realChangePct, -100);
    assert.equal(zeroCurrent.nominalChangePct, -100);
    assert.equal(zeroCurrent.status, 'behind');

    assert.throws(
      () =>
        compareNominalVsRealSalary({
          pastSalary: 0,
          currentSalary: 90000,
          pastPeriod: '2021-Q3',
        }),
      RangeError
    );
  });
});

describe('SVG inflation chart geometry builders', () => {
  it('generates valid non-NaN coordinates and clean spacing for 5Y Bento preview', () => {
    const chart = buildFiveYearPreviewChartGeometry(110000);
    assert.equal(chart.points.length, 6);
    assert.equal(chart.hasSalary, true);
    assert.ok(chart.linePath.startsWith('M '));
    assert.ok(chart.areaPath.endsWith(' Z'));
    for (const p of chart.points) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    }
    assert.ok(chart.last.y < chart.first.y, 'Needed salary should rise over 5 years of positive CPI');

    const zeroChart = buildFiveYearPreviewChartGeometry(0);
    assert.equal(zeroChart.hasSalary, false);
    assert.equal(zeroChart.points.length, 6);
  });

  it('prevents X-axis label overlap across full 78-year span and short spans', () => {
    const longSpan = buildPurchasingPowerChartGeometry({
      amount: 100,
      fromPeriod: '1948-Q3',
      toPeriod: '2026-Q3',
    });
    assert.equal(longSpan.points.length, 313);
    assert.ok(longSpan.xTicks.length <= 6);
    for (let i = 1; i < longSpan.xTicks.length; i++) {
      assert.ok(
        longSpan.xTicks[i].x - longSpan.xTicks[i - 1].x >= 75,
        'Adjacent X-axis labels must stay at least 75px apart'
      );
    }

    const annualSpan = buildPurchasingPowerChartGeometry({
      amount: 1000,
      fromPeriod: 2000,
      toPeriod: 2025,
    });
    assert.equal(annualSpan.points.length, 26);
    assert.equal(annualSpan.first.key, '2000');
    assert.equal(annualSpan.last.key, '2025');
  });

  it('builds real wage break-even vs actual trajectory geometry cleanly', () => {
    const chart = buildRealWageChartGeometry({
      pastSalary: 85000,
      currentSalary: 115000,
      pastPeriod: '2021-Q3',
      currentPeriod: '2026-Q3',
    });
    assert.equal(chart.points.length, 21);
    assert.ok(chart.breakEvenLinePath.startsWith('M '));
    assert.ok(chart.actualLinePath.startsWith('M '));
    assert.ok(chart.diffAreaPath.endsWith(' Z'));
    assert.equal(chart.result.status, 'ahead');
  });
});

describe('Currency input thousands-separator formatting', () => {
  it('formats integers, decimals, and pasted currency strings cleanly', () => {
    assert.equal(formatNumberWithCommas(''), '');
    assert.equal(formatNumberWithCommas(80000), '80,000');
    assert.equal(formatNumberWithCommas('1200000'), '1,200,000');
    assert.equal(formatNumberWithCommas('26.5'), '26.5');
    assert.equal(formatNumberWithCommas('26.'), '26.');
    assert.equal(formatNumberWithCommas('$125,000.50'), '125,000.50');
    assert.equal(formatNumberWithCommas('0080'), '80');
    assert.equal(formatNumberWithCommas('0.5'), '0.5');
    assert.equal(parseFormattedNumber('1,250,000.50'), 1250000.5);
    assert.equal(parseFormattedNumber('$80,000'), 80000);
    assert.equal(parseFormattedNumber(''), 0);
  });
});
