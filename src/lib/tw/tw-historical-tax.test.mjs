// src/lib/tw/tw-historical-tax.test.mjs
// Run with: node --test src/lib/tw/tw-historical-tax.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calculateTwSalary } from './tw-tax.js';
import {
  TW_HISTORICAL_TAX_METADATA,
  TW_HISTORICAL_TAX_SCHEDULES,
  TW_HISTORICAL_TAX_YEARS,
  TW_HISTORICAL_TAX_YEARS_DESC,
  TW_TAX_REFORM_MILESTONES,
  calculateHistoricalTwIncomeTax,
  compareHistoricalTwIncomeTaxSeries,
  getHistoricalTwTaxSchedule,
  getTwTaxReformTimelineComparison,
  normalizeHistoricalTwTaxYear,
} from './tw-historical-tax-data.js';

describe('TW 38-year historical Individual Income Tax dataset (1990–2027 / ROC 79–116)', () => {
  it('covers 38 consecutive years 1990–2027 with zero gaps and excludes pre-1990 legacy years', () => {
    assert.equal(TW_HISTORICAL_TAX_YEARS.length, 38);
    assert.equal(TW_HISTORICAL_TAX_YEARS[0], '1990');
    assert.equal(TW_HISTORICAL_TAX_YEARS[37], '2027');
    assert.equal(TW_HISTORICAL_TAX_METADATA.yearCount, 38);

    for (let y = 1990; y <= 2027; y++) {
      const sched = TW_HISTORICAL_TAX_SCHEDULES[String(y)];
      assert.ok(sched, `Missing year ${y}`);
      assert.equal(sched.year, y);
      assert.equal(sched.rocYear, y - 1911);
      assert.equal(sched.isFinalized, true);
    }

    assert.throws(() => normalizeHistoricalTwTaxYear(1989), RangeError);
    assert.throws(() => normalizeHistoricalTwTaxYear(78), RangeError);
  });

  it('verifies key historical transitions: ROC 97/98, 45% 6-tier era (104–106), and finalized 116 (2027)', () => {
    // ROC 97 (2008)
    const y97 = getHistoricalTwTaxSchedule(97);
    assert.equal(y97.year, 2008);
    assert.equal(y97.exemption.general, 77000);
    assert.equal(y97.standardDeduction.single, 73000);
    assert.equal(y97.specialDeductions.salary, 100000);
    assert.equal(y97.brackets[0].rate, 0.06);

    // ROC 98 (2009)
    const y98 = getHistoricalTwTaxSchedule(98);
    assert.equal(y98.year, 2009);
    assert.equal(y98.exemption.general, 82000);
    assert.equal(y98.standardDeduction.single, 76000);
    assert.equal(y98.specialDeductions.salary, 104000);
    assert.equal(y98.brackets[0].rate, 0.06);

    // ROC 104–106 (2015–2017): 6 brackets with 45% top rate
    for (const y of [2015, 2016, 2017]) {
      const s = getHistoricalTwTaxSchedule(y);
      assert.equal(s.bracketCount, 6);
      assert.equal(s.topRate, 0.45);
    }
    assert.equal(getHistoricalTwTaxSchedule(2015).brackets[5].progressiveDifference, 1305000);
    assert.equal(getHistoricalTwTaxSchedule(2017).brackets[5].progressiveDifference, 1345100);

    // ROC 116 (2027) finalized identical to ROC 115 (2026)
    const y2026 = getHistoricalTwTaxSchedule(2026);
    const y2027 = getHistoricalTwTaxSchedule(2027);
    assert.equal(y2027.exemption.general, y2026.exemption.general);
    assert.equal(y2027.standardDeduction.single, y2026.standardDeduction.single);
    assert.equal(y2027.specialDeductions.salary, y2026.specialDeductions.salary);
    assert.deepEqual(y2027.brackets, y2026.brackets);
  });

  it('verifies bracket continuity and mathematical progressiveDifference identity across all 38 years', () => {
    for (const yKey of TW_HISTORICAL_TAX_YEARS) {
      const { brackets } = TW_HISTORICAL_TAX_SCHEDULES[yKey];
      assert.equal(brackets[0].min, 0);
      assert.equal(brackets[0].progressiveDifference, 0);
      assert.equal(brackets[brackets.length - 1].max, null);

      for (let i = 1; i < brackets.length; i++) {
        const prev = brackets[i - 1];
        const curr = brackets[i];
        assert.equal(curr.min, prev.max + 1, `Gap at ${yKey} level ${curr.level}`);
        const expectedDiff = Math.round(
          prev.progressiveDifference + prev.max * (curr.rate - prev.rate)
        );
        assert.equal(
          curr.progressiveDifference,
          expectedDiff,
          `Progressive diff mismatch at ${yKey} level ${curr.level}`
        );
      }
    }
  });
});

describe('TW historical tax calculation parity with tw-tax.js', () => {
  it('matches calculateTwSalary() with 0-TWD error for both 2026 and 2027 across salary spectrum', () => {
    const salaries = [0, 300000, 464000, 600000, 1000000, 1500000, 3000000, 6000000, 12000000];
    for (const year of ['2026', '2027']) {
      for (const salary of salaries) {
        const mainRes = calculateTwSalary({
          inputMode: 'annual',
          annualSalary: salary,
          year,
          residency: 'resident',
          voluntaryPensionRate: 0,
        });
        const histRes = calculateHistoricalTwIncomeTax(salary, year);
        assert.equal(
          histRes.incomeTax,
          mainRes.annual.incomeTax,
          `Mismatch in ${year} at salary ${salary}: hist=${histRes.incomeTax}, main=${mainRes.annual.incomeTax}`
        );
        assert.equal(histRes.marginalTaxRate, mainRes.marginalTaxRate);
        assert.equal(histRes.effectiveTaxRatePct, mainRes.effectiveTaxRate);
      }
    }
  });

  it('handles zero/negative salary and generates full 38-year comparison series', () => {
    const zeroRes = calculateHistoricalTwIncomeTax(0, 2027);
    assert.equal(zeroRes.incomeTax, 0);
    assert.equal(zeroRes.effectiveTaxRate, 0);

    const series = compareHistoricalTwIncomeTaxSeries(1000000);
    assert.equal(series.length, 38);
    assert.equal(series[0].year, 1990);
    assert.equal(series[37].year, 2027);
    // Tax burden on fixed nominal NT$1,000,000 fell significantly from 1990 to 2027
    assert.ok(series[0].incomeTax > series[37].incomeTax);
  });

  it('exposes 6 structured Taiwan tax reform milestones and live timeline comparison', () => {
    assert.equal(TW_HISTORICAL_TAX_YEARS_DESC.length, 38);
    assert.equal(TW_HISTORICAL_TAX_YEARS_DESC[0], '2027');
    assert.equal(TW_HISTORICAL_TAX_YEARS_DESC[37], '1990');

    assert.equal(TW_TAX_REFORM_MILESTONES.length, 6);
    assert.deepEqual(
      TW_TAX_REFORM_MILESTONES.map((m) => m.year),
      ['2027', '2024', '2018', '2015', '2010', '1990']
    );

    const timeline = getTwTaxReformTimelineComparison({
      annualSalary: 1500000,
      selectedYear: '2016',
    });
    assert.equal(timeline.rows.length, 6);
    // Descending order: index 0 is 2027 (latest), index 5 is 1990 (baseline)
    assert.equal(timeline.rows[5].isBaseline, true);
    assert.equal(timeline.rows[5].taxDiffVs1990, 0);
    assert.equal(timeline.rows[5].taxSavingsVs1990, 0);
    // 2016 falls within the 2015–2017 Fiscal Health Plan milestone (index 3)
    assert.equal(timeline.rows[3].isSelected, true);
    assert.equal(timeline.rows[3].bracketCount, 6);
    assert.equal(timeline.rows[3].rateRange, '5%–45%');
    // 2026–2027 single tax-free threshold is NT$464,000 (index 0)
    assert.equal(timeline.rows[0].singleTaxFreeThreshold, 464000);
    assert.ok(timeline.rows[0].taxDiffVs1990 < 0);
    assert.ok(timeline.rows[0].taxSavingsVs1990 > 0);
  });
});
