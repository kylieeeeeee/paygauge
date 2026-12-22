// src/lib/tw/tw-invariants.test.mjs
// Combinatorial matrix invariant tests for PayGauge Taiwan (/tw).
// Run with: node --test src/lib/tw/tw-invariants.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SUPPORTED_TW_TAX_YEARS,
  TW_RESIDENCY_CAPABILITIES,
  calculateTwSalary,
  getTwCapabilities,
} from './tw-tax.js';
import { analyzeTwTaxInsights } from './tax-cliff-radar.js';
import {
  getTwTaxRatesSnapshot,
  buildTwPreviewTaxStepChartGeometry,
  buildTwTaxRatesStepChartGeometry,
} from './tw-insights.js';
import { TW_HISTORICAL_TAX_YEARS, TW_TAX_REFORM_MILESTONES } from './tw-historical-tax-data.js';
import { formatTwRuleCardsCopy, getTwCalcLabels, getTwTaxRatesLabels } from './tw-i18n.js';

const RESIDENCIES = ['resident', 'nonResident'];
const YEARS = ['2026', '2027'];
const MONTHLY_SALARIES = [28000, 30900, 44250, 46350, 65000, 120000, 250000];
const EXTRA_BONUSES = [0, 100000, 600000];
const EI_FLAGS = [true, false];
const LP_FLAGS = [true, false];
const VOL_RATES = [0, 6];
const NHI_DEPENDENTS = [0, 2, 5];

const ALL_LOCALES = ['zh-TW', 'zh-CN', 'en', 'ko', 'ja', 'es', 'vi', 'th', 'id'];

/**
 * Recursively verify no NaN, Infinity, or undefined anywhere in an object tree.
 */
function assertNoInvalidValues(obj, path = 'root') {
  if (obj === undefined) {
    assert.fail(`Found undefined at ${path}`);
  }
  if (typeof obj === 'number') {
    assert.ok(Number.isFinite(obj), `Found non-finite number (${obj}) at ${path}`);
    return;
  }
  if (obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      assertNoInvalidValues(obj[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    assertNoInvalidValues(v, `${path}.${k}`);
  }
}

describe('PayGauge TW — Combinatorial Matrix Invariants', () => {
  it('verifies conservation, capability gating, radar gating, and zero invalid values across all 2,016 combinations', () => {
    let totalCombinations = 0;

    for (const residency of RESIDENCIES) {
      for (const year of YEARS) {
        for (const monthlySalary of MONTHLY_SALARIES) {
          for (const extraBonus of EXTRA_BONUSES) {
            for (const includeEmploymentInsurance of EI_FLAGS) {
              for (const laborPensionEligible of LP_FLAGS) {
                for (const voluntaryPensionRate of VOL_RATES) {
                  for (const nhiDependents of NHI_DEPENDENTS) {
                    totalCombinations++;
                    const label = `${residency}|${year}|m=${monthlySalary}|b=${extraBonus}|ei=${includeEmploymentInsurance}|lp=${laborPensionEligible}|vol=${voluntaryPensionRate}|dep=${nhiDependents}`;

                    const input = {
                      year,
                      inputMode: 'monthly',
                      monthlySalary,
                      guaranteedMonths: 12,
                      extraBonus,
                      residency,
                      includeEmploymentInsurance,
                      laborPensionEligible,
                      voluntaryPensionRate,
                      nhiDependents,
                      extraDeductions: 50000, // Deliberately non-zero to verify forced zeroing for nonResident
                    };

                    const res = calculateTwSalary(input);
                    const radarRes = analyzeTwTaxInsights(res);

                    // 1. Recursive zero NaN / undefined / Infinity check
                    assertNoInvalidValues(res, `calc(${label})`);
                    assertNoInvalidValues(radarRes, `radar(${label})`);

                    // 2. Zero negative tax / insurance / pension amounts
                    assert.ok(res.annual.incomeTax >= 0, `negative incomeTax: ${label}`);
                    assert.ok(res.annual.laborInsurance >= 0, `negative laborInsurance: ${label}`);
                    assert.ok(res.annual.nhi >= 0, `negative nhi: ${label}`);
                    assert.ok(res.annual.supplementaryNhi >= 0, `negative suppNhi: ${label}`);
                    assert.ok(res.annual.voluntaryPension >= 0, `negative volPension: ${label}`);
                    assert.ok(res.annual.employerPension >= 0, `negative empPension: ${label}`);
                    assert.ok(res.voluntaryPensionTaxSaving >= 0, `negative taxSaving: ${label}`);

                    // 3. Annual conservation law (tolerance <= 1 TWD)
                    const expectedNet =
                      res.annual.gross -
                      res.annual.incomeTax -
                      res.annual.laborInsurance -
                      res.annual.nhi -
                      res.annual.supplementaryNhi -
                      res.annual.voluntaryPension;
                    assert.ok(
                      Math.abs(expectedNet - res.annual.netPay) <= 1,
                      `Conservation failed (${label}): expected ${expectedNet}, got ${res.annual.netPay}`
                    );

                    // 4. Capability gating invariants
                    const app = res.applicable;
                    assert.deepEqual(
                      app,
                      getTwCapabilities({
                        residency,
                        year,
                        laborPensionEligible,
                        includeEmploymentInsurance,
                        inputMode: 'monthly',
                      })
                    );

                    if (!app.exemptionsAndDeductions) {
                      assert.equal(res.tax.exemption, 0, `exemption not 0: ${label}`);
                      assert.equal(res.tax.standardDeduction, 0, `stdDed not 0: ${label}`);
                      assert.equal(res.tax.salarySpecialDeduction, 0, `salDed not 0: ${label}`);
                      assert.equal(res.tax.extraDeductions, 0, `extraDed not 0: ${label}`);
                      assert.equal(res.tax.totalDeductionsAndExemptions, 0, `totalDed not 0: ${label}`);
                    }

                    if (!app.laborPension) {
                      assert.equal(res.annual.employerPension, 0, `empPension not 0: ${label}`);
                      assert.equal(res.annual.voluntaryPension, 0, `volPension not 0: ${label}`);
                      assert.equal(res.monthly.employerPension, 0, `m.empPension not 0: ${label}`);
                      assert.equal(res.monthly.voluntaryPension, 0, `m.volPension not 0: ${label}`);
                      assert.equal(res.voluntaryPensionTaxSaving, 0, `taxSaving not 0: ${label}`);
                    }

                    if (!app.voluntaryPensionTaxSaving) {
                      assert.equal(res.voluntaryPensionTaxSaving, 0, `volTaxSaving not 0: ${label}`);
                      assert.equal(res.tax.voluntaryPensionTaxSaving, 0, `tax.volTaxSaving not 0: ${label}`);
                      assert.equal(res.tax.voluntaryPensionExclusion, 0, `volExclusion not 0: ${label}`);
                    }

                    // 5. Tax Cliff Radar strict capability gating
                    const insightTypes = new Set(radarRes.insights.map((i) => i.type));
                    if (!app.taxCliffRadar.incomeTaxBracket) {
                      assert.ok(!insightTypes.has('income_tax_bracket'), `unexpected income_tax_bracket: ${label}`);
                    }
                    if (!app.taxCliffRadar.nonResident15xMinWageCliff) {
                      assert.ok(
                        !insightTypes.has('non_resident_15x_min_wage_cliff'),
                        `unexpected non_resident_15x_min_wage_cliff: ${label}`
                      );
                    }
                    if (!app.taxCliffRadar.voluntaryPension) {
                      assert.ok(!insightTypes.has('voluntary_pension'), `unexpected voluntary_pension: ${label}`);
                    }
                    if (!app.taxCliffRadar.nhiBonus4x) {
                      assert.ok(!insightTypes.has('nhi_bonus_4x'), `unexpected nhi_bonus_4x: ${label}`);
                    }
                    if (!app.taxCliffRadar.bracketJump) {
                      assert.ok(!insightTypes.has('bracket_jump'), `unexpected bracket_jump: ${label}`);
                    }

                    // 6. NHI dependents clamp check (dep=5 must equal dep=3)
                    if (nhiDependents === 5) {
                      assert.equal(res.tiers.nhi.dependents, 3, `dependents not clamped to 3: ${label}`);
                      const dep3Res = calculateTwSalary({ ...input, nhiDependents: 3 });
                      assert.equal(res.monthly.nhi, dep3Res.monthly.nhi, `dep5 !== dep3 monthly NHI: ${label}`);
                      assert.equal(res.annual.nhi, dep3Res.annual.nhi, `dep5 !== dep3 annual NHI: ${label}`);
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    assert.equal(totalCombinations, 2016);
  });

  it('enforces /tw/tax-rates card layout, non-overlapping preview chart ticks, and glossary compliance across all 9 locales', () => {
    for (const year of SUPPORTED_TW_TAX_YEARS) {
      for (const residency of RESIDENCIES) {
        const snapshot = getTwTaxRatesSnapshot({ salary: 1200000, year, residency });
        assert.equal(snapshot.taxProvisional, false, `${year} income tax should be finalized, not provisional`);
        assert.equal(
          snapshot.calc.applicable.taxRatesCardLayout,
          TW_RESIDENCY_CAPABILITIES[residency].taxRatesCardLayout
        );

        for (const lang of ALL_LOCALES) {
          const cards = formatTwRuleCardsCopy(lang, snapshot);
          const ids = cards.map((c) => c.id);

          if (residency === 'resident') {
            assert.equal(cards.length, 5, `${lang}/${year}/resident should render 5 symmetric cards`);
            assert.ok(ids.includes('deductions'));
            assert.ok(ids.includes('lp'));
            assert.ok(!ids.includes('non-res'));
          } else {
            assert.equal(cards.length, 4, `${lang}/${year}/nonResident should render 4 symmetric cards (2x2)`);
            assert.equal(snapshot.calc.applicable.taxRatesCardLayout, '2col');
            assert.ok(!ids.includes('deductions'));
            assert.ok(!ids.includes('lp'));
            assert.ok(ids.includes('non-res'));
          }

          // Verify no / NT$0 or NaN in any card headline or detail
          for (const card of cards) {
            assert.ok(!card.detail.includes('NT$0'), `Found NT$0 cap in ${lang}/${year}/${card.id}: ${card.detail}`);
            assert.ok(!card.detail.includes('NaN'), `Found NaN in ${lang}/${year}/${card.id}: ${card.detail}`);
            assert.ok(!card.headline.includes('NaN'), `Found NaN headline in ${lang}/${year}/${card.id}`);
          }

          // Verify glossary banned terms are absent from Taiwan UI dictionaries
          const calcLabels = getTwCalcLabels(lang);
          const trLabels = getTwTaxRatesLabels(lang);
          const allText = [...Object.values(calcLabels), ...Object.values(trLabels)].join(' ');
          assert.ok(!allText.includes('Consolidated Income Tax'), `Banned term in ${lang}`);
          assert.ok(!allText.includes('Duty-payer'), `Banned term in ${lang}`);
          assert.ok(!allText.includes('ค่าประกันสังคม'), `Banned term in ${lang}`);
          assert.ok(!allText.includes('Bảo hiểm xã hội'), `Banned term in ${lang}`);
          assert.ok(!allText.includes('Bảo hiểm nghề nghiệp'), `Banned term in ${lang}`);
          assert.ok(!allText.includes('保険料月額'), `Banned term in ${lang}`);
        }
      }
    }

    // Verify preview step chart X-axis ticks have >= 62px spacing and >= 72px right-edge spacing
    for (const residency of RESIDENCIES) {
      for (const year of SUPPORTED_TW_TAX_YEARS) {
        const chart = buildTwPreviewTaxStepChartGeometry(1200000, year, residency);
        for (let i = 1; i < chart.xTicks.length; i++) {
          const gap = chart.xTicks[i].x - chart.xTicks[i - 1].x;
          const minRequired = i === chart.xTicks.length - 1 ? 72 : 62;
          assert.ok(gap >= minRequired, `Preview chart X-axis ticks overlap (${year}/${residency}): gap=${gap}`);
        }
      }
    }

    // Verify ALL 38 historical years (resident) dual-curve X-axis ticks never overlap (rightmost >= 86px)
    for (const yr of TW_HISTORICAL_TAX_YEARS) {
      for (const sal of [500000, 1500000, 6000000, 12000000]) {
        const dualChart = buildTwTaxRatesStepChartGeometry({ salary: sal, year: yr, residency: 'resident' });
        assertNoInvalidValues(dualChart, `dualChart(${yr},${sal})`);
        assert.ok(dualChart.fullLinePath.startsWith('M '), `Missing fullLinePath for ${yr}`);
        assert.ok(dualChart.effectiveLinePath.startsWith('M '), `Missing effectiveLinePath for ${yr}`);
        for (let i = 1; i < dualChart.xTicks.length; i++) {
          const gap = dualChart.xTicks[i].x - dualChart.xTicks[i - 1].x;
          const minRequired = i === dualChart.xTicks.length - 1 ? 86 : 62;
          assert.ok(gap >= minRequired, `Dual-curve X-axis ticks overlap in ${yr} (sal=${sal}): gap=${gap}`);
        }
      }
    }

    // Verify Non-Resident dual-curve step chart (6% -> 18% cliff at 1.5x min wage * 12, defaultDomain 1,500,000)
    const expectedNonResCliff = { '2026': 531000, '2027': 556200 };
    for (const yr of SUPPORTED_TW_TAX_YEARS) {
      const nrChart = buildTwTaxRatesStepChartGeometry({ salary: 900000, year: yr, residency: 'nonResident' });
      assertNoInvalidValues(nrChart, `nrChart(${yr})`);
      assert.equal(nrChart.defaultDomain, 1500000, `${yr} nonResident defaultDomain must be 1,500,000`);
      assert.equal(nrChart.xMax, 1500000, `${yr} nonResident xMax at 900k must be 1,500,000`);
      assert.equal(nrChart.stepSegments.length, 2);
      assert.equal(nrChart.stepSegments[0].rate, 0.06);
      assert.equal(nrChart.stepSegments[1].rate, 0.18);
      if (expectedNonResCliff[yr] !== undefined) {
        assert.equal(nrChart.stepSegments[1].threshold, expectedNonResCliff[yr]);
      } else {
        assert.ok(nrChart.stepSegments[1].threshold > 0);
      }
      assert.ok(nrChart.fullLinePath.startsWith('M '));
      assert.ok(nrChart.effectiveLinePath.startsWith('M '));
      for (let i = 1; i < nrChart.xTicks.length; i++) {
        const gap = nrChart.xTicks[i].x - nrChart.xTicks[i - 1].x;
        const minRequired = i === nrChart.xTicks.length - 1 ? 86 : 62;
        assert.ok(gap >= minRequired, `Non-resident X-axis ticks overlap in ${yr}: gap=${gap}`);
      }
    }

    // Verify key historical snapshots & 2-col historical rule cards
    for (const yr of ['1990', '2009', '2010', '2015', '2017', '2018', '2024', '2026', '2027']) {
      const histSnap = getTwTaxRatesSnapshot({ salary: 1500000, year: yr, residency: 'resident' });
      if (yr === '2015' || yr === '2017') {
        assert.equal(histSnap.bracketRows.length, 6, `${yr} must have 6 brackets (45% era)`);
      } else {
        assert.equal(histSnap.bracketRows.length, 5, `${yr} must have 5 brackets`);
      }
      if (Number(yr) <= 2012) {
        assert.equal(histSnap.isHistoricalOnly, true);
        assert.equal(histSnap.applicable.laborInsurance, false);
        assert.equal(histSnap.applicable.nhiStandard, false);
        for (const lang of ALL_LOCALES) {
          const histCards = formatTwRuleCardsCopy(lang, histSnap);
          assert.equal(histCards.length, 2, `Historical year ${yr} (${lang}) should render 2 symmetric cards`);
        }
      }
    }
    assert.equal(TW_HISTORICAL_TAX_YEARS.length, 38);

    for (const lang of ALL_LOCALES) {
      const trLabels = getTwTaxRatesLabels(lang);
      assert.ok(trLabels.historicalScopeNote && trLabels.reformTitle, `Missing historical/reform labels in ${lang}`);
      assert.ok(trLabels.heroKickerNonRes && trLabels.colRateNonRes && trLabels.colFormulaNonRes, `Missing non-res labels in ${lang}`);
      assert.ok(trLabels.formulaNonRes && trLabels.nonResTableNote && trLabels.rulesTitleNonRes, `Missing non-res note/title in ${lang}`);
      assert.ok(trLabels.reformColMarginal && trLabels.reformColEffective, `Missing reform columns in ${lang}`);
      for (const m of TW_TAX_REFORM_MILESTONES) {
        assert.ok(trLabels[`${m.key}Title`], `Missing ${m.key}Title in ${lang}`);
      }
      const calcLabels = getTwCalcLabels(lang);
      assert.ok(calcLabels.advIncludeEiHint && calcLabels.advIncludeEiHint.includes('APRC'), `Missing APRC 2026 EI hint in ${lang}`);
      assert.ok(calcLabels.advLpEligibleHint && calcLabels.advLpEligibleHint.includes('2026'), `Missing 2026 LP hint in ${lang}`);
    }
  });
});
