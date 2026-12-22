// src/lib/tw/tw-nonres-withholding-history.test.mjs
// Run with: node --test src/lib/tw/tw-nonres-withholding-history.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TW_NONRES_WITHHOLDING_HISTORY,
  TW_NONRES_WITHHOLDING_HISTORY_METADATA,
  calculateHistoricalTwNonResWithholding,
  formatTwNonResHistoryYear,
  formatTwThresholdTwd,
  getTwNonResWithholdingHistoryRows,
  getTwNonResWithholdingRuleForYear,
} from './tw-nonres-withholding-history.js';
import { formatTwRuleCardsCopy, getTwTaxRatesLabels } from './tw-i18n.js';
import { calculateTwSalary } from './tw-tax.js';
import {
  buildTwTaxRatesStepChartGeometry,
  getTwTaxRatesSnapshot,
} from './tw-insights.js';

const ALL_LOCALES = ['en', 'zh-TW', 'zh-CN', 'ko', 'ja', 'es', 'vi', 'th', 'id'];

const REQUIRED_I18N_KEYS = [
  'nrHistTitle',
  'nrHistColYear',
  'nrHistColEffectiveDate',
  'nrHistColChange',
  'nrHistColMinWage',
  'nrHistColThreshold',
  'nrHistColRateBelow',
  'nrHistColRateAbove',
  'nrHistChangeMinWageRaise',
  'nrHistChangeFirstMinWage',
  'nrHistChangeBasicWageRaiseLaw',
  'nrHistChangeBasicWageRaise',
  'nrHistChangeMidYear2015',
  'nrHistChangeMidYear2014',
  'nrHistChangeMidYear2013',
  'nrHistChangeRateCut20to18',
  'nrHistChangeTier6Added',
  'nrHistChangeNoThreshold',
  'nrHistNote1',
  'nrHistNote2',
  'rulesTitleNonResHist',
  'allSalaryRangeLabel',
  'nonResTableNoteHist',
  'nonResTableNotePre2009',
  'ruleNonResHistDetail',
  'ruleNonResPre2009Detail',
  'chartTitleNonRes',
];

describe('TW non-resident salary withholding history dataset (2009–2027)', () => {
  it('contains 19 rows (18 effective + pre-2009 baseline) in strict descending order with no duplicates', () => {
    assert.equal(TW_NONRES_WITHHOLDING_HISTORY.length, 19);
    assert.equal(TW_NONRES_WITHHOLDING_HISTORY_METADATA.effectiveRowCount, 18);
    assert.equal(TW_NONRES_WITHHOLDING_HISTORY_METADATA.totalRowCount, 19);

    const ids = TW_NONRES_WITHHOLDING_HISTORY.map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length, 'Duplicate row ids found');
    assert.equal(TW_NONRES_WITHHOLDING_HISTORY[0].id, '2027');
    assert.equal(TW_NONRES_WITHHOLDING_HISTORY[18].id, 'pre-2009');
    assert.equal(TW_NONRES_WITHHOLDING_HISTORY[18].isBaseline, true);

    for (let i = 1; i < TW_NONRES_WITHHOLDING_HISTORY.length; i++) {
      assert.ok(
        TW_NONRES_WITHHOLDING_HISTORY[i - 1].year > TW_NONRES_WITHHOLDING_HISTORY[i].year,
        `Rows out of descending order at index ${i}`
      );
    }
  });

  it('satisfies thresholdExact === minWage * 1.5 for all 18 effective rows', () => {
    const effective = TW_NONRES_WITHHOLDING_HISTORY.filter((r) => !r.isBaseline);
    assert.equal(effective.length, 18);

    for (const row of effective) {
      assert.equal(typeof row.minWage, 'number');
      assert.equal(
        row.thresholdExact,
        row.minWage * 1.5,
        `Threshold mismatch for ${row.id}`
      );
      assert.equal(row.rateBelow, 0.06, `Expected 6% low tier for ${row.id}`);
    }
  });

  it('has 20% upper rate in 2009 and pre-2009, and 18% from 2010 onward', () => {
    for (const row of TW_NONRES_WITHHOLDING_HISTORY) {
      if (row.year >= 2010) {
        assert.equal(row.rateAbove, 0.18, `Expected 18% upper rate in ${row.id}`);
      } else {
        assert.equal(row.rateAbove, 0.2, `Expected 20% upper rate in ${row.id}`);
      }
    }
  });

  it('preserves .5* formatting for half-dollar thresholds (2017, 2014, 2013)', () => {
    assert.equal(formatTwThresholdTwd(31513.5, { hasHalf: true }), '$31,513.5*');
    assert.equal(formatTwThresholdTwd(28909.5, { hasHalf: true }), '$28,909.5*');
    assert.equal(formatTwThresholdTwd(28570.5, { hasHalf: true }), '$28,570.5*');
    assert.equal(formatTwThresholdTwd(46350), '$46,350');
    assert.equal(formatTwThresholdTwd(null), '—');
  });

  it('highlights the active row across all years 1990–2027 including 2015–16 and pre-2009', () => {
    const cases = [
      ['2027', ['2027']],
      ['2026', ['2026']],
      ['2025', ['2025']],
      ['2016', ['2015-2016']],
      ['2015', ['2015-2016']],
      ['2009', ['2009']],
      ['2008', ['pre-2009']],
      ['2005', ['pre-2009']],
      ['1990', ['pre-2009']],
    ];
    for (const [yr, expected] of cases) {
      const rows = getTwNonResWithholdingHistoryRows(yr);
      assert.deepEqual(
        rows.filter((r) => r.isSelected).map((r) => r.id),
        expected,
        `Unexpected highlight for year ${yr}`
      );
    }
    assert.equal(getTwNonResWithholdingHistoryRows('').filter((r) => r.isSelected).length, 0);
  });

  it('resolves official rules and calculates withholding accurately across all three eras (1990–2027)', () => {
    // 2027: threshold 46,350, 6% / 18%
    const r2027 = getTwNonResWithholdingRuleForYear(2027);
    assert.equal(r2027.monthlyThreshold, 46350);
    assert.equal(r2027.lowRate, 0.06);
    assert.equal(r2027.highRate, 0.18);
    assert.equal(r2027.isFlatOnly, false);

    // 2025: threshold 42,885, 6% / 18%
    const r2025 = getTwNonResWithholdingRuleForYear(2025);
    assert.equal(r2025.monthlyThreshold, 42885);
    assert.equal(r2025.lowRate, 0.06);
    assert.equal(r2025.highRate, 0.18);
    assert.equal(calculateHistoricalTwNonResWithholding(42885 * 12, 2025).withholdingRate, 0.06);
    assert.equal(calculateHistoricalTwNonResWithholding(42886 * 12, 2025).withholdingRate, 0.18);
    assert.equal(calculateHistoricalTwNonResWithholding(42886 * 12, 2025).incomeTax, Math.floor(42886 * 0.18 + 1e-9) * 12);

    // 2015: maps to 2015-2016 row (threshold 30,012, 6% / 18%)
    const r2015 = getTwNonResWithholdingRuleForYear(2015);
    assert.equal(r2015.ruleId, '2015-2016');
    assert.equal(r2015.minWage, 20008);
    assert.equal(r2015.monthlyThreshold, 30012);
    assert.equal(r2015.lowRate, 0.06);
    assert.equal(r2015.highRate, 0.18);
    assert.equal(calculateHistoricalTwNonResWithholding(30012 * 12, 2015).withholdingRate, 0.06);
    assert.equal(calculateHistoricalTwNonResWithholding(30013 * 12, 2015).withholdingRate, 0.18);

    // 2009: threshold 25,920, 6% / 20%
    const r2009 = getTwNonResWithholdingRuleForYear(2009);
    assert.equal(r2009.minWage, 17280);
    assert.equal(r2009.monthlyThreshold, 25920);
    assert.equal(r2009.lowRate, 0.06);
    assert.equal(r2009.highRate, 0.2);
    assert.equal(calculateHistoricalTwNonResWithholding(25920 * 12, 2009).withholdingRate, 0.06);
    assert.equal(calculateHistoricalTwNonResWithholding(25921 * 12, 2009).withholdingRate, 0.2);
    assert.equal(calculateHistoricalTwNonResWithholding(900000, 2009).incomeTax, 180000);

    // 2008 & 1990: pre-2009 flat 20% (no threshold tier)
    for (const yr of [2008, 1990]) {
      const r = getTwNonResWithholdingRuleForYear(yr);
      assert.equal(r.ruleId, 'pre-2009');
      assert.equal(r.isFlatOnly, true);
      assert.equal(r.monthlyThreshold, null);
      assert.equal(r.lowRate, null);
      assert.equal(r.highRate, 0.2);
      const lowCalc = calculateHistoricalTwNonResWithholding(240000, yr);
      assert.equal(lowCalc.withholdingRate, 0.2);
      assert.equal(lowCalc.incomeTax, 48000);
      const highCalc = calculateHistoricalTwNonResWithholding(900000, yr);
      assert.equal(highCalc.withholdingRate, 0.2);
      assert.equal(highCalc.incomeTax, 180000);
    }

    // Zero salary
    const zeroCalc = calculateHistoricalTwNonResWithholding(0, 2015);
    assert.equal(zeroCalc.incomeTax, 0);
    assert.equal(zeroCalc.withholdingRate, 0);
  });

  it('matches calculateTwSalary() with 0-TWD diff for 2026 and 2027 non-resident', () => {
    const salaries = [0, 300000, 44250 * 12, 44251 * 12, 46350 * 12, 46351 * 12, 900000, 2000000];
    for (const year of ['2026', '2027']) {
      for (const salary of salaries) {
        const mainRes = calculateTwSalary({
          year,
          inputMode: 'annual',
          annualSalary: salary,
          guaranteedMonths: 12,
          extraBonus: 0,
          residency: 'nonResident',
        });
        const histRes = calculateHistoricalTwNonResWithholding(salary, year);
        assert.equal(
          histRes.incomeTax,
          mainRes.annual.incomeTax,
          `Mismatch in ${year} at salary ${salary}`
        );
        assert.equal(histRes.withholdingRate, mainRes.marginalTaxRate);
      }
    }
  });

  it('produces valid non-resident snapshots, SVG step charts, and single rule cards for historical years', () => {
    for (const yr of ['2027', '2025', '2015', '2009', '2008', '1990']) {
      const snap = getTwTaxRatesSnapshot({ salary: 900000, year: yr, residency: 'nonResident' });
      assert.equal(snap.residency, 'nonResident');
      assert.equal(snap.applicable.nonResidentWithholding, true);
      assert.ok(Number.isFinite(snap.effectiveIncomeTaxRate));
      assert.ok(Number.isFinite(snap.calc.annual.incomeTax));
      assert.ok(Number.isFinite(snap.calc.annual.netPay));

      const chart = buildTwTaxRatesStepChartGeometry({
        salary: 900000,
        year: yr,
        residency: 'nonResident',
      });
      assert.ok(chart.fullLinePath.startsWith('M '));
      assert.ok(chart.effectiveLinePath.startsWith('M '));
      assert.ok(!chart.fullLinePath.includes('NaN'));
      assert.ok(!chart.effectiveLinePath.includes('NaN'));

      if (Number(yr) <= 2008) {
        assert.equal(snap.bracketRows.length, 1);
        assert.equal(snap.bracketRows[0].rate, 0.2);
        assert.equal(chart.stepSegments.length, 1);
        assert.equal(chart.stepSegments[0].rate, 0.2);
      } else {
        assert.equal(snap.bracketRows.length, 2);
        assert.equal(chart.stepSegments.length, 2);
        assert.equal(chart.stepSegments[0].rate, 0.06);
        assert.equal(chart.stepSegments[1].rate, Number(yr) === 2009 ? 0.2 : 0.18);
      }

      if (Number(yr) <= 2012) {
        assert.equal(snap.isHistoricalOnly, true);
        assert.equal(snap.applicable.laborInsurance, false);
        assert.equal(snap.applicable.nhiStandard, false);
        assert.equal(snap.applicable.laborPension, false);
        for (const locale of ALL_LOCALES) {
          const cards = formatTwRuleCardsCopy(locale, snap);
          assert.equal(cards.length, 1, `Expected 1 non-res card for ${yr}/${locale}`);
          assert.equal(cards[0].id, 'non-res');
        }
      }
    }
  });

  it('exposes complete 9-locale keys adhering to country naming and glossary rules', () => {
    for (const locale of ALL_LOCALES) {
      const labels = getTwTaxRatesLabels(locale);
      for (const key of REQUIRED_I18N_KEYS) {
        assert.ok(
          typeof labels[key] === 'string' && labels[key].trim().length > 0,
          `Missing i18n key "${key}" for locale "${locale}"`
        );
      }
      if (locale === 'zh-TW') {
        assert.ok(labels.nrHistTitle.includes('中華民國'));
        assert.ok(!labels.nrHistTitle.includes('台灣') && !labels.nrHistTitle.includes('臺灣'));
        assert.ok(!labels.nrHistNote1.includes('資料來源') && !labels.nrHistNote2.includes('資料來源'));
        assert.ok(!labels.nonResTableNoteHist.includes('台灣') && !labels.nonResTableNoteHist.includes('臺灣'));
        assert.ok(!labels.nonResTableNotePre2009.includes('台灣') && !labels.nonResTableNotePre2009.includes('臺灣'));
        assert.ok(labels.chartTitleNonRes.includes('扣繳率') && !labels.chartTitleNonRes.includes('邊際稅率'));
      }
      if (locale === 'zh-CN') {
        assert.ok(labels.nrHistTitle.includes('中华民国'));
      }
      if (locale === 'en') {
        assert.ok(labels.nrHistTitle.includes('ROC (Taiwan)'));
        assert.ok(labels.nrHistTitle.includes('Withholding'));
        assert.ok(!labels.nrHistNote1.includes('Marginal'));
        assert.ok(labels.nrHistNote1.includes('Withholding Rate'));
        assert.ok(!labels.nonResTableNoteHist.includes('Marginal'));
        assert.ok(labels.nonResTableNoteHist.includes('Withholding Rate'));
        assert.ok(!labels.nonResTableNotePre2009.includes('Marginal'));
        assert.ok(labels.nonResTableNotePre2009.includes('Withholding Rate'));
        assert.ok(!labels.chartTitleNonRes.includes('Marginal') && labels.chartTitleNonRes.includes('Withholding Rate'));
      }
      assert.ok(formatTwNonResHistoryYear(TW_NONRES_WITHHOLDING_HISTORY[18], locale).length > 0);
    }
  });
});
