// tests/tw-modules-and-nav.test.mjs
// Unit tests for:
// 1. Bidirectional 5-module context-preserving country switching (AU <-> TW) & query clearing
// 2. /tw/tax-rates non-resident 5th card (Labor Pension conditional 0% / 6%) across 9 locales
// 3. Taiwan Inflation, Tax Allocation, and Income Percentile UI charts & 9-locale i18n guards

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LOCALES } from '../src/i18n/index.js';
import {
  COUNTRY_AVAILABLE_MODULES,
  COUNTRY_TOOLS,
  detectModuleFromPath,
  resolveCountrySwitchPath,
} from '../src/lib/site-nav.js';
import { getTwTaxRatesSnapshot } from '../src/lib/tw/tw-insights.js';
import { formatTwRuleCardsCopy } from '../src/lib/tw/tw-i18n.js';
import {
  buildTwFiveYearPreviewChartGeometry,
  buildTwPurchasingPowerChartGeometry,
  buildTwRealWageChartGeometry,
} from '../src/lib/tw-ui/tw-inflation-charts.js';
import { getTwInflationPageLabels } from '../src/lib/tw-ui/tw-inflation-i18n.js';
import {
  TW_BUDGET_YEARS,
  computeTwTaxAllocationSnapshot,
  getTwBudgetCategoryDisplayName,
  getTwBudgetCategoryShortName,
  getTwBudgetStageLabel,
  getTwTaxAllocationLabels,
} from '../src/lib/tw-ui/tw-tax-allocation-i18n.js';
import {
  buildTwTaxAllocationBarChartGeometry,
  buildTwTaxAllocationPreviewGeometry,
} from '../src/lib/tw-ui/tw-tax-allocation-charts.js';
import {
  buildTwIncomeDistributionChartGeometry,
  buildTwIncomePreviewChartGeometry,
} from '../src/lib/tw-ui/tw-income-percentile-charts.js';
import { getTwIncomePercentileLabels } from '../src/lib/tw-ui/tw-income-percentile-i18n.js';

const EXPECTED_MODULES = ['home', 'tax-rates', 'inflation', 'tax-allocation', 'income-percentile'];

describe('Context-preserving country switch (AU <-> TW across all 5 modules)', () => {
  it('unlocks all 5 modules for both Australia and Taiwan', () => {
    assert.deepEqual([...COUNTRY_AVAILABLE_MODULES.au], EXPECTED_MODULES);
    assert.deepEqual([...COUNTRY_AVAILABLE_MODULES.tw], EXPECTED_MODULES);
    assert.equal(COUNTRY_TOOLS.au.length, 5);
    assert.equal(COUNTRY_TOOLS.tw.length, 5);
  });

  it('switches bidirectionally on every module across all 9 locales, strips country-specific query strings, and preserves whitelisted inflation mode', () => {
    const pairs = [
      ['/au', '/tw', 'home'],
      ['/au/tax-rates', '/tw/tax-rates', 'tax-rates'],
      ['/au/inflation', '/tw/inflation', 'inflation'],
      ['/au/tax-allocation', '/tw/tax-allocation', 'tax-allocation'],
      ['/au/income-percentile', '/tw/income-percentile', 'income-percentile'],
    ];

    for (const loc of LOCALES) {
      const prefix = loc.prefix;
      const globalRoot = prefix || '/';

      // Global root switches cleanly to /au or /tw
      assert.equal(resolveCountrySwitchPath(globalRoot, 'au', loc.code), `${prefix}/au`);
      assert.equal(resolveCountrySwitchPath(globalRoot, 'tw', loc.code), `${prefix}/tw`);

      for (const [auBase, twBase, mod] of pairs) {
        const auPath = `${prefix}${auBase}`;
        const twPath = `${prefix}${twBase}`;

        assert.equal(detectModuleFromPath(`${auPath}?salary=100000&year=2026-27`), mod);
        assert.equal(detectModuleFromPath(`${twPath}?salary=1200000&residency=resident`), mod);

        // AU -> TW preserves module and drops AU query string
        assert.equal(
          resolveCountrySwitchPath(`${auPath}?salary=100000&year=2026-27`, 'tw', loc.code),
          twPath
        );
        // TW -> AU preserves module and drops TW query string
        assert.equal(
          resolveCountrySwitchPath(`${twPath}?salary=1200000&residency=nonResident`, 'au', loc.code),
          auPath
        );
      }

      // Inflation sub-tab (?mode=wage) is preserved bidirectionally while country-specific params are stripped
      assert.equal(
        resolveCountrySwitchPath(`${prefix}/tw/inflation?mode=wage&amount=800000&from=2020`, 'au', loc.code),
        `${prefix}/au/inflation?mode=wage`
      );
      assert.equal(
        resolveCountrySwitchPath(`${prefix}/au/inflation?mode=wage&amount=80000&from=2020`, 'tw', loc.code),
        `${prefix}/tw/inflation?mode=wage`
      );
      // Default purchasing-power mode omits mode param
      assert.equal(
        resolveCountrySwitchPath(`${prefix}/tw/inflation?mode=power&amount=800000`, 'au', loc.code),
        `${prefix}/au/inflation`
      );
    }
  });
});

describe('/tw/tax-rates non-resident hides Labor Pension 5th card & uses 2x2 grid (9 locales)', () => {
  it('shows 5 cards including Labor Pension for resident and 4 symmetric cards without lp for nonResident across all 9 locales', () => {
    const resSnap = getTwTaxRatesSnapshot({ salary: 1200000, year: '2026', residency: 'resident' });
    const nonResSnap = getTwTaxRatesSnapshot({ salary: 1200000, year: '2026', residency: 'nonResident' });

    assert.equal(nonResSnap.applicable.taxRatesCardLayout, '2col');

    for (const loc of LOCALES) {
      const resCards = formatTwRuleCardsCopy(loc.code, resSnap);
      const nonResCards = formatTwRuleCardsCopy(loc.code, nonResSnap);
      const resLp = resCards.find((c) => c.id === 'lp');
      const nonResLp = nonResCards.find((c) => c.id === 'lp');

      assert.equal(resCards.length, 5, `${loc.code} resident should have 5 cards`);
      assert.ok(resLp, `Missing lp card for ${loc.code} resident`);
      assert.equal(resLp.headline, '6% + 6%');

      assert.equal(nonResCards.length, 4, `${loc.code} nonResident should have 4 cards (2x2)`);
      assert.equal(nonResLp, undefined, `${loc.code} nonResident must hide lp card`);
      assert.deepEqual(
        nonResCards.map((c) => c.id),
        ['non-res', 'li', 'nhi', 'supp-nhi']
      );
    }
  });
});

describe('Taiwan 3 new modules: UI charts, zero/boundary guards & 9-locale glossary compliance', () => {
  it('renders valid TW inflation charts including start > end and amount <= 0 without NaN/Infinity', () => {
    const fwd = buildTwPurchasingPowerChartGeometry({ amount: 720000, fromPeriod: '2021-11', toPeriod: '2026-11' });
    const rev = buildTwPurchasingPowerChartGeometry({ amount: 720000, fromPeriod: '2026-11', toPeriod: '2021-11' });
    const zero = buildTwPurchasingPowerChartGeometry({ amount: 0, fromPeriod: '2021-11', toPeriod: '2026-11' });
    const rwZero = buildTwRealWageChartGeometry({ pastSalary: 0, currentSalary: 720000, pastPeriod: '2021-11', currentPeriod: '2026-11' });
    const prev = buildTwFiveYearPreviewChartGeometry(720000);

    for (const chart of [fwd, rev, zero, rwZero, prev]) {
      assert.ok(!JSON.stringify(chart).includes('NaN'));
      assert.ok(!JSON.stringify(chart).includes('Infinity'));
    }
    assert.equal(zero.result.equivalentAmount, 0);
    assert.equal(rwZero.result.isZeroBaseSalary, true);

    for (const loc of LOCALES) {
      const labels = getTwInflationPageLabels(loc.code);
      assert.ok(labels.sourceNote.includes('DGBAS'), `Missing DGBAS source note in ${loc.code}`);
    }
  });

  it('renders valid TW tax allocation across 2001–2027, budgetStage badges, and zero-tax guard', () => {
    assert.equal(TW_BUDGET_YEARS.length, 27);
    const zeroSnap = computeTwTaxAllocationSnapshot({ salary: 400000, mode: 'annual', year: '2027', residency: 'resident' });
    assert.equal(zeroSnap.allocation.isZeroTax, true);
    assert.equal(zeroSnap.annualTax, 0);

    const normalSnap = computeTwTaxAllocationSnapshot({ salary: 1200000, mode: 'annual', year: '2026', residency: 'resident' });
    assert.equal(normalSnap.allocation.isZeroTax, false);
    assert.ok(normalSnap.annualTax > 0);

    for (const loc of LOCALES) {
      const labels = getTwTaxAllocationLabels(loc.code);
      assert.ok(labels.zeroTaxTitle && labels.sourceNote);
      assert.ok(getTwBudgetStageLabel('enacted', loc.code).length > 0);
      assert.ok(getTwBudgetStageLabel('proposal', loc.code).length > 0);

      const barChart = buildTwTaxAllocationBarChartGeometry(zeroSnap.allocation, loc.code);
      const prevChart = buildTwTaxAllocationPreviewGeometry(normalSnap.allocation, loc.code);
      assert.equal(barChart.rows.length, 9);
      assert.equal(prevChart.rows.length, 5);
      assert.ok(!JSON.stringify(barChart).includes('NaN'));

      for (const cat of normalSnap.allocation.categories) {
        assert.ok(getTwBudgetCategoryDisplayName(cat, loc.code).length > 0);
        assert.ok(getTwBudgetCategoryShortName(cat, loc.code).length > 0);
      }
    }
  });

  it('renders valid TW income percentile charts with <=0 guard, 99.9% cap, and Employees-only glossary', () => {
    const zeroChart = buildTwIncomeDistributionChartGeometry(0, 'all');
    const highChart = buildTwIncomeDistributionChartGeometry(50000000, 'domesticFullTime');
    const prevChart = buildTwIncomePreviewChartGeometry(720000, 'all');

    assert.equal(zeroChart.result.percentile, 0);
    assert.equal(highChart.result.percentile, 99.9);
    assert.ok(prevChart.linePath.startsWith('M '));

    for (const loc of LOCALES) {
      const labels = getTwIncomePercentileLabels(loc.code);
      const combined = `${labels.optAll} ${labels.optDomesticFullTime} ${labels.heroKickerAll} ${labels.heroKickerFullTime} ${labels.sourceNote}`;
      assert.ok(!/taxpayer/i.test(combined), `Forbidden term "Taxpayer" found in ${loc.code}`);
      assert.ok(!combined.includes('納稅人') && !combined.includes('纳税人'), `Forbidden term "納稅人" found in ${loc.code}`);
    }
  });
});
