// src/lib/tw/tw-nonres-withholding-history.test.mjs
// Run with: node --test src/lib/tw/tw-nonres-withholding-history.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TW_NONRES_WITHHOLDING_HISTORY,
  TW_NONRES_WITHHOLDING_HISTORY_METADATA,
  formatTwNonResHistoryYear,
  formatTwThresholdTwd,
  getTwNonResWithholdingHistoryRows,
} from './tw-nonres-withholding-history.js';
import { getTwTaxRatesLabels } from './tw-i18n.js';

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

  it('highlights only the active 2026 or 2027 row', () => {
    const r2026 = getTwNonResWithholdingHistoryRows('2026');
    assert.deepEqual(
      r2026.filter((r) => r.isSelected).map((r) => r.id),
      ['2026']
    );
    const r2027 = getTwNonResWithholdingHistoryRows('2027');
    assert.deepEqual(
      r2027.filter((r) => r.isSelected).map((r) => r.id),
      ['2027']
    );
    const r2020 = getTwNonResWithholdingHistoryRows('2020');
    assert.equal(r2020.filter((r) => r.isSelected).length, 0);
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
      }
      if (locale === 'zh-CN') {
        assert.ok(labels.nrHistTitle.includes('中华民国'));
      }
      if (locale === 'en') {
        assert.ok(labels.nrHistTitle.includes('ROC (Taiwan)'));
        assert.ok(labels.nrHistTitle.includes('Withholding'));
        assert.ok(!labels.nrHistNote1.includes('Marginal'));
        assert.ok(labels.nrHistNote1.includes('Withholding Rate'));
      }
      assert.ok(formatTwNonResHistoryYear(TW_NONRES_WITHHOLDING_HISTORY[18], locale).length > 0);
    }
  });
});
