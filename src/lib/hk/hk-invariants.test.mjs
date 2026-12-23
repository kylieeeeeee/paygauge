// src/lib/hk/hk-invariants.test.mjs
// Official IRD golden reconciliation, MPF boundary tests, combinatorial matrix invariants,
// and full unit tests for all 5 PayGauge Hong Kong (/hk) pure backend engines.
// Run with: node --test src/lib/hk/hk-invariants.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_HK_TAX_YEAR,
  HK_CALC_SUPPORTED_YEARS,
  analyzeHkTaxInsights,
  calculateHkMpf,
  calculateHkSalary,
  formatHkCompact,
  formatHkd,
  formatSignedHkd,
  getHkCapabilities,
  getHkMpfLimitsForTaxYear,
  getHkTaxYearSchedule,
} from './hk-tax.js';

import {
  HK_HISTORICAL_TAX_YEARS,
  HK_MPF_PHASES,
  HK_SCHEDULE_1_STANDARD_RATES,
  HK_SCHEDULE_2_PROGRESSIVE_RATES,
  HK_SCHEDULE_3_DEDUCTIONS,
  HK_SCHEDULE_43_TAX_REDUCTIONS,
  HK_SCHEDULE_4_ALLOWANCES,
  getHkTaxRatesSnapshot,
} from './hk-tax-rates.js';

import {
  HK_CPI_ANNUAL,
  HK_CPI_METADATA,
  HK_CPI_MONTHLY,
  HK_CPI_MONTHS,
  HK_CPI_SERIES,
  HK_CPI_YEARS,
  calculateHkInflation,
  calculateHkRealSalary,
  getHkCpiSeriesRange,
  resolveHkCpiPeriod,
} from './hk-inflation.js';

import {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  HK_BUDGET_BY_SCOPE,
  HK_BUDGET_SCOPES,
  HK_BUDGET_YEARS,
  HK_POLICY_AREA_DEFS,
  calculateHkTaxAllocation,
  getHkBudget,
} from './hk-tax-allocation.js';

import {
  HK_AEHS_BENCHMARKS,
  HK_AEHS_YEARS,
  HK_GHS_ALL_PERIODS,
  HK_GHS_BRACKETS,
  HK_GHS_EXCL_FDH_PERIODS,
  calculateHkIncomePercentile,
  getHkAehsBenchmark,
  getHkIncomeForPercentile,
} from './hk-income-percentile.js';
import { buildHkIncomeDistributionChartGeometry } from '../hk-ui/hk-income-percentile-charts.js';
import {
  buildHkTaxRatesStepChartGeometry,
  getHkTaxRatesQuickPresets,
} from '../hk-ui/hk-tax-rates-charts.js';
import { getHkTaxRatesLabels } from '../hk-ui/hk-tax-rates-i18n.js';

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

// ===========================================================================
// 1. Official IRD example2627_en.pdf — 5 Golden Reconciliation Tests ($0 tol)
// ===========================================================================
describe('HK Salaries Tax — Official IRD example2627_en.pdf Golden Reconciliation ($0 tolerance)', () => {
  it('Example 1: Mr. Cheung (single, $380,000)', () => {
    const r25 = calculateHkSalary({
      taxYear: '2025/26',
      annualSalary: 380000,
      mpfExempt: true,
    });
    assert.equal(r25.tax.netChargeableIncome, 248000);
    assert.equal(r25.tax.taxBeforeReduction, 24160);
    assert.equal(r25.tax.oneOffTaxReduction, 3000);
    assert.equal(r25.annual.salariesTax, 21160);
    assert.equal(r25.tax.taxMethod, 'progressive');

    const r26 = calculateHkSalary({
      taxYear: '2026/27',
      annualSalary: 380000,
      mpfExempt: true,
    });
    assert.equal(r26.tax.netChargeableIncome, 235000);
    assert.equal(r26.tax.taxBeforeReduction, 21950);
    assert.equal(r26.tax.oneOffTaxReduction, 0);
    assert.equal(r26.annual.salariesTax, 21950);
  });

  it('Example 2: Ms. Li (single parent + 1 child age 3, $500,000, TVC $60,000)', () => {
    const r25 = calculateHkSalary({
      taxYear: '2025/26',
      annualSalary: 500000,
      tvc: 60000,
      singleParent: true,
      childrenCount: 1,
      mpfExempt: true,
    });
    assert.equal(r25.tax.netIncome, 440000);
    assert.equal(r25.tax.netChargeableIncome, 46000);
    assert.equal(r25.tax.taxBeforeReduction, 920);
    assert.equal(r25.tax.oneOffTaxReduction, 920);
    assert.equal(r25.annual.salariesTax, 0);

    const r26 = calculateHkSalary({
      taxYear: '2026/27',
      annualSalary: 500000,
      tvc: 60000,
      singleParent: true,
      childrenCount: 1,
      mpfExempt: true,
    });
    assert.equal(r26.tax.netIncome, 440000);
    assert.equal(r26.tax.netChargeableIncome, 10000);
    assert.equal(r26.tax.taxBeforeReduction, 200);
    assert.equal(r26.tax.oneOffTaxReduction, 0);
    assert.equal(r26.annual.salariesTax, 200);
  });

  it('Example 3: Mr. & Mrs. Wong (joint $920k, VHIS $8k, Rent $120k, newborn + residing parents 64/58)', () => {
    const common = {
      annualSalary: 920000,
      isMarried: true,
      vhis: 8000,
      domesticRent: 120000,
      hasQualifyingNewbornForHousing: true,
      childrenCount: 1,
      newbornChildrenCount: 1, // Born 1 Apr 2025: eligible in 2025/26 (yr 1) & 2026/27 (yr 2 extended rule)
      parents60PlusCount: 1,
      parents60PlusResidingCount: 1,
      parents55to59Count: 1,
      parents55to59ResidingCount: 1,
      mpfExempt: true,
    };

    const r25 = calculateHkSalary({ ...common, taxYear: '2025/26' });
    assert.equal(r25.tax.netIncome, 792000);
    assert.equal(r25.allowances.total, 674000);
    assert.equal(r25.tax.netChargeableIncome, 118000);
    assert.equal(r25.tax.taxBeforeReduction, 5800);
    assert.equal(r25.tax.oneOffTaxReduction, 3000);
    assert.equal(r25.annual.salariesTax, 2800);

    const r26 = calculateHkSalary({ ...common, taxYear: '2026/27' });
    assert.equal(r26.tax.netIncome, 792000);
    assert.equal(r26.allowances.total, 735000);
    assert.equal(r26.tax.netChargeableIncome, 57000);
    assert.equal(r26.tax.taxBeforeReduction, 1420);
    assert.equal(r26.tax.oneOffTaxReduction, 0);
    assert.equal(r26.annual.salariesTax, 1420);
  });

  it('Example 4: Mr. Ho (married $5,300k, HLI $100k, Elderly Care $110k -> two-tiered standard rate)', () => {
    const common = {
      annualSalary: 5300000,
      isMarried: true,
      homeLoanInterest: 100000,
      elderlyResidentialCare: 110000,
      mpfExempt: true,
    };

    const r25 = calculateHkSalary({ ...common, taxYear: '2025/26' });
    assert.equal(r25.deductions.elderlyResidentialCare, 100000); // 2025/26 cap $100k
    assert.equal(r25.tax.netIncome, 5100000);
    assert.equal(r25.tax.progressiveTax, 804120);
    assert.equal(r25.tax.standardTax, 766000);
    assert.equal(r25.tax.taxMethod, 'standard');
    assert.equal(r25.tax.usedStandardRate, true);
    assert.equal(r25.tax.taxBeforeReduction, 766000);
    assert.equal(r25.tax.oneOffTaxReduction, 3000);
    assert.equal(r25.annual.salariesTax, 763000);

    const r26 = calculateHkSalary({ ...common, taxYear: '2026/27' });
    assert.equal(r26.deductions.elderlyResidentialCare, 110000); // 2026/27 cap $110k
    assert.equal(r26.tax.netIncome, 5090000);
    assert.equal(r26.tax.progressiveTax, 798000);
    assert.equal(r26.tax.standardTax, 764400);
    assert.equal(r26.tax.taxMethod, 'standard');
    assert.equal(r26.tax.taxBeforeReduction, 764400);
    assert.equal(r26.tax.oneOffTaxReduction, 0);
    assert.equal(r26.annual.salariesTax, 764400);
  });

  it('Example 5: Mr. & Mrs. Chan (separate salaries tax basis 2025/26)', () => {
    const mrChan = calculateHkSalary({
      taxYear: '2025/26',
      annualSalary: 335000,
      qdap: 60000,
      parents60PlusCount: 1,
      parents55to59Count: 1,
      mpfExempt: true,
    });
    assert.equal(mrChan.tax.netIncome, 275000);
    assert.equal(mrChan.tax.netChargeableIncome, 68000);
    assert.equal(mrChan.tax.taxBeforeReduction, 2080);
    assert.equal(mrChan.annual.salariesTax, 0);

    const mrsChan = calculateHkSalary({
      taxYear: '2025/26',
      annualSalary: 180000,
      mpfExempt: true,
    });
    assert.equal(mrsChan.tax.netIncome, 180000);
    assert.equal(mrsChan.tax.netChargeableIncome, 48000);
    assert.equal(mrsChan.tax.taxBeforeReduction, 960);
    assert.equal(mrsChan.annual.salariesTax, 0);
  });
});

// ===========================================================================
// 2. MPF Boundaries, Asymmetric Lower Threshold, Double Pay & Historical Phases
// ===========================================================================
describe('HK MPF — Boundaries, Asymmetric Lower Limit, Double Pay Cap & Historical Phases', () => {
  it('enforces asymmetric $7,100 lower threshold (EE = $0, ER = 5%) vs $7,100 start vs $30,000 cap', () => {
    const below = calculateHkMpf({ monthlySalary: 7099, taxYear: '2026/27' });
    assert.equal(below.regularMonthEmployee, 0);
    assert.equal(below.annualEmployee, 0);
    assert.equal(below.regularMonthEmployer, 354.95);
    assert.equal(below.annualEmployer, 4259.4);

    const atMin = calculateHkMpf({ monthlySalary: 7100, taxYear: '2026/27' });
    assert.equal(atMin.regularMonthEmployee, 355);
    assert.equal(atMin.regularMonthEmployer, 355);

    const aboveMax = calculateHkMpf({ monthlySalary: 35000, taxYear: '2026/27' });
    assert.equal(aboveMax.regularMonthEmployee, 1500);
    assert.equal(aboveMax.regularMonthEmployer, 1500);
    assert.equal(aboveMax.annualEmployee, 18000);
    assert.equal(aboveMax.annualEmployer, 18000);
  });

  it('caps double pay / bonus in payout month (never averaged over 12 months)', () => {
    // $30,000/mo + 1 month double pay -> annual EE MPF stays $18,000 (extra = $0)
    const caseA = calculateHkMpf({ monthlySalary: 30000, doublePayMonths: 1, taxYear: '2026/27' });
    assert.equal(caseA.extraMpfFromBonus, 0);
    assert.equal(caseA.annualEmployee, 18000);
    assert.equal(caseA.annualEmployer, 18000);

    // $20,000/mo + $15,000 bonus -> payout month RI = $35,000 capped at $30,000 ($1,500, +$500 extra not +$750)
    const caseB = calculateHkMpf({ monthlySalary: 20000, bonus: 15000, taxYear: '2026/27' });
    assert.equal(caseB.regularMonthEmployee, 1000);
    assert.equal(caseB.bonusMonthEmployee, 1500);
    assert.equal(caseB.extraMpfFromBonus, 500);
    assert.equal(caseB.annualEmployee, 12500);

    // $25,000/mo + 1 month double pay -> 11 * $1,250 + $1,500 = $15,250
    const caseC = calculateHkMpf({ monthlySalary: 25000, doublePayMonths: 1, taxYear: '2026/27' });
    assert.equal(caseC.annualEmployee, 15250);
  });

  it('zeroes EE MPF, ER MPF, and MPF tax deduction when mpfExempt is true', () => {
    const res = calculateHkSalary({
      taxYear: '2026/27',
      inputMode: 'monthly',
      monthlySalary: 40000,
      mpfExempt: true,
    });
    assert.equal(res.annual.mpfEmployee, 0);
    assert.equal(res.annual.mpfEmployer, 0);
    assert.equal(res.deductions.mpfMandatory, 0);
    assert.equal(res.applicable.mpfEmployee, false);
    assert.equal(res.applicable.mpfEmployer, false);
  });

  it('switches MPF limits accurately across historical phases (1999/00, 2001/02, 2012/13, 2026/27)', () => {
    const pre = getHkMpfLimitsForTaxYear('1999/00');
    assert.equal(pre.applicable, false);
    assert.equal(pre.minMonthly, 0);
    assert.equal(pre.maxMonthly, 0);

    const p2001 = getHkMpfLimitsForTaxYear('2001/02');
    assert.equal(p2001.applicable, true);
    assert.equal(p2001.minMonthly, 4000);
    assert.equal(p2001.maxMonthly, 20000);

    const p2012 = getHkMpfLimitsForTaxYear('2012/13');
    assert.equal(p2012.minMonthly, 6500);
    assert.equal(p2012.maxMonthly, 25000);

    const p2026 = getHkMpfLimitsForTaxYear('2026/27');
    assert.equal(p2026.minMonthly, 7100);
    assert.equal(p2026.maxMonthly, 30000);
  });
});

// ===========================================================================
// 3. Non-HK Employment (60-Day Visit Exemption & Time-Apportionment)
// ===========================================================================
describe('HK Salaries Tax — Non-HK Employment (60-day exemption & days-in-HK apportionment)', () => {
  it('exempts all salaries tax at daysInHk = 60 and apportions at daysInHk = 61 with full allowances', () => {
    const r60 = calculateHkSalary({
      taxYear: '2026/27',
      employmentMode: 'nonHkEmployment',
      annualSalary: 2000000,
      daysInHk: 60,
      mpfExempt: true,
    });
    assert.equal(r60.applicable.isSixtyDayExempt, true);
    assert.equal(r60.annual.assessableIncome, 0);
    assert.equal(r60.annual.salariesTax, 0);
    assert.equal(r60.tax.taxMethod, 'exempt');
    assert.ok(r60.taxCliffRadar.insights.some((i) => i.type === 'sixty_day_exemption'));

    const r61 = calculateHkSalary({
      taxYear: '2026/27',
      employmentMode: 'nonHkEmployment',
      annualSalary: 2000000,
      daysInHk: 61,
      mpfExempt: true,
    });
    assert.equal(r61.applicable.isSixtyDayExempt, false);
    assert.equal(r61.annual.assessableIncome, Math.round(2000000 * (61 / 365)));
    assert.equal(r61.allowances.basic, 145000); // Full basic allowance, not prorated
    assert.ok(r61.annual.salariesTax > 0);
  });
});

// ===========================================================================
// 4. Combinatorial Matrix Invariants (1,728 combinations)
// ===========================================================================
describe('PayGauge HK — Combinatorial Matrix Invariants', () => {
  const YEARS = ['2001/02', '2012/13', '2023/24', '2025/26', '2026/27'];
  const MODES = [
    { employmentMode: 'hkEmployment', daysInHk: 365 },
    { employmentMode: 'nonHkEmployment', daysInHk: 60 },
    { employmentMode: 'nonHkEmployment', daysInHk: 180 },
  ];
  const ANNUAL_SALARIES = [0, 72000, 150000, 380000, 800000, 2500000, 5500000, 10000000];
  const MPF_EXEMPTS = [false, true];
  const MARRIEDS = [false, true];
  const TVC_AMOUNTS = [0, 30000];

  it('verifies conservation, dual-track lower-of-two, capability gating, and zero invalid values across 960+ combinations', () => {
    let count = 0;

    for (const taxYear of YEARS) {
      for (const m of MODES) {
        for (const annualSalary of ANNUAL_SALARIES) {
          for (const mpfExempt of MPF_EXEMPTS) {
            for (const isMarried of MARRIEDS) {
              for (const tvc of TVC_AMOUNTS) {
                count++;
                const label = `${taxYear}|${m.employmentMode}(${m.daysInHk}d)|$${annualSalary}|mpfEx=${mpfExempt}|married=${isMarried}|tvc=${tvc}`;
                const res = calculateHkSalary({
                  taxYear,
                  employmentMode: m.employmentMode,
                  daysInHk: m.daysInHk,
                  annualSalary,
                  mpfExempt,
                  isMarried,
                  tvc,
                  vhis: 8000,
                  domesticRent: 60000,
                });

                // 1. No NaN / undefined / Infinity anywhere
                assertNoInvalidValues(res, label);

                // 2. Non-negative core figures
                assert.ok(res.annual.salariesTax >= 0, `neg tax: ${label}`);
                assert.ok(res.annual.mpfEmployee >= 0, `neg mpfEE: ${label}`);
                assert.ok(res.annual.mpfEmployer >= 0, `neg mpfER: ${label}`);
                assert.ok(res.annual.oneOffTaxReduction >= 0, `neg red: ${label}`);

                // 3. Conservation: annualGross - salariesTax - mpfEmployee - tvc === takeHomePay
                const expectedTakeHome =
                  res.annual.gross -
                  res.annual.salariesTax -
                  res.annual.mpfEmployee -
                  res.annual.tvc;
                assert.ok(
                  Math.abs(expectedTakeHome - res.annual.takeHomePay) <= 1,
                  `Conservation failed (${label}): expected ${expectedTakeHome}, got ${res.annual.takeHomePay}`
                );

                // 4. Dual-track lower-of-two
                assert.ok(
                  res.tax.taxBeforeReduction <= Math.min(res.tax.progressiveTax, res.tax.standardTax),
                  `Dual-track violated (${label})`
                );
                assert.ok(res.annual.salariesTax <= res.tax.taxBeforeReduction);

                // 5. Capability gating
                assert.deepEqual(
                  res.applicable,
                  getHkCapabilities({
                    employmentMode: m.employmentMode,
                    taxYear,
                    daysInHk: m.daysInHk,
                    mpfExempt,
                  })
                );

                if (!res.applicable.oneOffTaxReduction) {
                  assert.equal(res.annual.oneOffTaxReduction, 0, `unexpected reduction: ${label}`);
                }
                if (!res.applicable.mpfEmployee) {
                  assert.equal(res.annual.mpfEmployee, 0, `unexpected mpfEE: ${label}`);
                  assert.equal(res.deductions.mpfMandatory, 0, `unexpected mpfDed: ${label}`);
                }
                if (!res.applicable.mpfEmployer) {
                  assert.equal(res.annual.mpfEmployer, 0, `unexpected mpfER: ${label}`);
                }
                if (!res.applicable.progressiveTax) {
                  assert.equal(res.annual.salariesTax, 0, `unexpected tax when exempt: ${label}`);
                }
                // TVC/QDAP radar ONLY under progressive tax & salariesTax > 0
                const hasTvcInsight = res.taxCliffRadar.insights.some(
                  (i) => i.type === 'tvc_qdap_sweet_spot'
                );
                if (hasTvcInsight) {
                  assert.equal(res.tax.taxMethod, 'progressive', `tvc insight in non-progressive: ${label}`);
                  assert.ok(res.annual.salariesTax > 0, `tvc insight with 0 tax: ${label}`);
                }
              }
            }
          }
        }
      }
    }

    assert.ok(count >= 960, `Expected >= 960 combinations, ran ${count}`);
  });
});

// ===========================================================================
// 5. Unit Tests for the Other 4 Engines + Formatters
// ===========================================================================
describe('HK Tax Rates & MPF History Engine (hk-tax-rates.js)', () => {
  it('covers 1947/48–2026/27 (80 years), 2024/25 two-tier switch, Schedule 43, and 6 MPF phases (EE & SEP)', () => {
    assert.equal(HK_HISTORICAL_TAX_YEARS[0], '1947/48');
    assert.equal(HK_HISTORICAL_TAX_YEARS.at(-1), '2026/27');
    assert.equal(HK_HISTORICAL_TAX_YEARS.length, 80);
    assert.equal(HK_CALC_SUPPORTED_YEARS[0], '1989/90');
    assert.equal(HK_CALC_SUPPORTED_YEARS.length, 38);

    const s1947 = getHkTaxYearSchedule('1947/48');
    assert.equal(s1947.standardRate.rate, 0.10);
    assert.equal(s1947.hasAllowances, false);

    const s2023 = getHkTaxYearSchedule('2023/24');
    assert.equal(s2023.standardRate.type, 'flat');
    assert.equal(s2023.standardRate.rate, 0.15);

    const s2024 = getHkTaxYearSchedule('2024/25');
    assert.equal(s2024.standardRate.type, 'twoTiered');
    assert.equal(s2024.standardRate.tier1Limit, 5000000);
    assert.equal(s2024.standardRate.tier1Rate, 0.15);
    assert.equal(s2024.standardRate.tier2Rate, 0.16);

    assert.equal(HK_SCHEDULE_43_TAX_REDUCTIONS['2017/18'].cap, 30000);
    assert.equal(HK_SCHEDULE_43_TAX_REDUCTIONS['2025/26'].cap, 3000);
    assert.equal(HK_SCHEDULE_43_TAX_REDUCTIONS['2026/27'].applicable, false);
    assert.equal(HK_SCHEDULE_43_TAX_REDUCTIONS['2026/27'].cap, 0);

    assert.equal(HK_MPF_PHASES.length, 6);
    assert.equal(HK_MPF_PHASES[0].effectiveFrom, '2000-12-01');
    assert.equal(HK_MPF_PHASES[0].sep.minYearly, 48000);
    assert.equal(HK_MPF_PHASES[5].ee.maxMonthly, 30000);
    assert.equal(HK_MPF_PHASES[5].sep.maxYearly, 360000);

    const snap = getHkTaxRatesSnapshot(DEFAULT_HK_TAX_YEAR);
    assert.equal(snap.allowances.basic, 145000);
    assert.equal(snap.deductions.elderlyResidentialCare, 110000);
    assertNoInvalidValues(snap);
  });
});

describe('HK CPI Inflation & Real Salary Engine (hk-inflation.js)', () => {
  it('loads complete Composite CPI (1981–2025 annual, 1980-10–2026-11 monthly) and A/B/C sub-series', () => {
    assert.equal(HK_CPI_YEARS[0], '1981');
    assert.equal(HK_CPI_YEARS.at(-1), '2025');
    assert.equal(HK_CPI_YEARS.length, 45);
    assert.equal(HK_CPI_MONTHS[0], '1980-10');
    assert.equal(HK_CPI_MONTHS.at(-1), '2026-11');
    assert.equal(HK_CPI_MONTHS.length, 554);

    assert.equal(Object.keys(HK_CPI_SERIES.A.annual).length, 51);
    assert.equal(Object.keys(HK_CPI_SERIES.A.monthly).length, 629);
    assert.equal(resolveHkCpiPeriod('latest').key, '2026-11');
    assert.equal(resolveHkCpiPeriod('latest-year').key, '2025');
  });

  it('handles start > end swap and amount <= 0 guards with zero NaN', () => {
    const swapped = calculateHkInflation({ amount: 10000, startPeriod: '2025', endPeriod: '2015' });
    assert.equal(swapped.swapped, true);
    assert.equal(swapped.start.key, '2015');
    assert.equal(swapped.end.key, '2025');
    assert.ok(swapped.adjustedAmount > 10000);
    assertNoInvalidValues(swapped);

    const zeroAmt = calculateHkInflation({ amount: -500, startPeriod: '2015', endPeriod: '2025' });
    assert.equal(zeroAmt.isZeroAmount, true);
    assert.equal(zeroAmt.adjustedAmount, 0);
    assertNoInvalidValues(zeroAmt);

    const realSal = calculateHkRealSalary({
      startSalary: 20000,
      endSalary: 30000,
      startPeriod: '2015',
      endPeriod: '2025',
    });
    assert.equal(realSal.beatInflation, true);
    assert.ok(realSal.realChangePercent > 0);
    assertNoInvalidValues(realSal);

    const zeroSal = calculateHkRealSalary({
      startSalary: 0,
      endSalary: 30000,
      startPeriod: '2015',
      endPeriod: '2025',
    });
    assert.equal(zeroSal.isInvalidSalary, true);
    assertNoInvalidValues(zeroSal);

    const slice = getHkCpiSeriesRange(2020, 2025);
    assert.equal(slice.length, 6);
  });
});

describe('HK Government Budget Tax Allocation Engine (hk-tax-allocation.js)', () => {
  it('verifies all 3 years x 4 scopes sum with $0 error and preserves statutory glyph 衞生', () => {
    assert.equal(DEFAULT_HK_BUDGET_YEAR, '2026-27');
    assert.equal(DEFAULT_HK_BUDGET_SCOPE, 'totalPublic');
    assert.equal(HK_POLICY_AREA_DEFS.length, 10);

    const healthDef = HK_POLICY_AREA_DEFS.find((d) => d.id === 'health');
    assert.equal(healthDef.zhTW, '衞生');

    for (const scope of Object.keys(HK_BUDGET_SCOPES)) {
      for (const year of HK_BUDGET_YEARS) {
        const b = getHkBudget(year, scope);
        const sum = Object.values(b.categories).reduce((a, c) => a + c, 0);
        assert.equal(sum, b.totalMillionHkd, `Sum mismatch for ${scope} ${year}`);
      }
    }

    // Default 2026-27 Total Public Expenditure = $904,724M, Housing = 7.13%
    const alloc = calculateHkTaxAllocation({ annualTax: 50000 });
    assert.equal(alloc.totalBudgetMillionHkd, 904724);
    assert.equal(alloc.totalAllocatedTax, 50000);
    assert.equal(alloc.totalSharePercent, 100);
    const housing = alloc.items.find((i) => i.id === 'housing');
    assert.equal(housing.sharePercent, 7.13);
    assertNoInvalidValues(alloc);

    // $0 tax guard: never NaN%
    const zeroAlloc = calculateHkTaxAllocation({ annualTax: 0 });
    assert.equal(zeroAlloc.isZeroTax, true);
    assert.equal(zeroAlloc.totalAllocatedTax, 0);
    assert.equal(zeroAlloc.totalSharePercent, 100);
    for (const item of zeroAlloc.items) {
      assert.equal(item.annualAmount, 0);
      assert.ok(Number.isFinite(item.sharePercent) && item.sharePercent > 0);
    }
    assertNoInvalidValues(zeroAlloc);
  });
});

describe('HK Tax Allocation — 8 fiscal years (Appendix B + C&SD Table 10.5(A))', () => {
  const EXPECTED_TOTALS = {
    '2026-27': 904724,
    '2025-26': 844217,
    '2024-25': 801223,
    '2023-24': 762460,
    '2022-23': 847538,
    '2021-22': 730988,
    '2020-21': 854256,
    '2015-16': 468028,
  };
  const FULL_YEARS = ['2026-27', '2025-26', '2024-25'];
  const ALL_BASES = ['totalPublic', 'totalGovernment', 'recurrentPublic', 'recurrentGovernment'];

  it('lists exactly 8 years newest-first and totalPublic matches official totals', () => {
    assert.deepEqual([...HK_BUDGET_YEARS], Object.keys(EXPECTED_TOTALS));
    for (const [year, total] of Object.entries(EXPECTED_TOTALS)) {
      assert.equal(HK_BUDGET_BY_SCOPE.totalPublic[year].totalMillionHkd, total, year);
    }
  });

  it('every year x available basis: category sum error is $0 and shares total 100.00%', () => {
    for (const year of HK_BUDGET_YEARS) {
      const bases = HK_BUDGET_BY_SCOPE.totalPublic[year].availableBases;
      assert.deepEqual(bases, FULL_YEARS.includes(year) ? ALL_BASES : ['totalPublic'], year);
      for (const basis of bases) {
        const b = HK_BUDGET_BY_SCOPE[basis][year];
        assert.deepEqual(b.availableBases, bases);
        const sum = Object.values(b.categories).reduce((a, c) => a + c, 0);
        assert.equal(sum - b.totalMillionHkd, 0, `${year} ${basis}`);
        assert.equal(Object.keys(b.categories).length, 10);
        const alloc = calculateHkTaxAllocation({ annualTax: 123457, year, scope: basis });
        assert.equal(alloc.basis, basis);
        assert.equal(alloc.totalSharePercent, 100);
        assert.equal(alloc.totalAllocatedTax, 123457);
        assertNoInvalidValues(alloc);
      }
    }
  });

  it('non-totalPublic basis safely falls back to totalPublic for 2023-24 and earlier (no NaN)', () => {
    for (const year of HK_BUDGET_YEARS.filter((y) => !FULL_YEARS.includes(y))) {
      for (const scope of ALL_BASES) {
        const alloc = calculateHkTaxAllocation({ annualTax: 88888, year, scope });
        assert.equal(alloc.basis, 'totalPublic', `${year} ${scope}`);
        assert.equal(alloc.scope, 'totalPublic');
        assert.deepEqual(alloc.availableBases, ['totalPublic']);
        assert.equal(alloc.totalBudgetMillionHkd, EXPECTED_TOTALS[year]);
        assert.equal(alloc.totalAllocatedTax, 88888);
        assertNoInvalidValues(alloc);
        assert.equal(getHkBudget(year, scope).totalMillionHkd, EXPECTED_TOTALS[year]);
      }
    }
    // Recent years keep the requested basis
    assert.equal(calculateHkTaxAllocation({ annualTax: 1000, year: '2024-25', scope: 'recurrentGovernment' }).basis, 'recurrentGovernment');
  });

  it('links each budget year to the matching Salaries Tax year in hk-tax.js', () => {
    for (const year of HK_BUDGET_YEARS) {
      const taxYear = year.replace('-', '/');
      const res = calculateHkSalary({ annualSalary: 600000, inputMode: 'annual', taxYear, employmentMode: 'hkEmployment' });
      assert.ok(Number.isFinite(res.annual.salariesTax), taxYear);
      const alloc = calculateHkTaxAllocation(res, { year, scope: 'recurrentPublic' });
      assert.equal(alloc.annualTax, Math.round(res.annual.salariesTax));
      assert.equal(alloc.totalAllocatedTax, alloc.annualTax);
      assertNoInvalidValues(alloc);
    }
  });

  it('rendered dist HTML (9 locales): no hard-coded basis amounts and all 8 year options', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = path.resolve(import.meta.dirname, '../../../dist');
    if (!fs.existsSync(root)) return; // dist is produced by `npm run build`
    const locales = ['', 'zh-tw', 'zh-cn', 'ko', 'ja', 'es', 'vi', 'th', 'id'];
    for (const loc of locales) {
      const file = path.join(root, loc, 'hk', 'tax-allocation', 'index.html');
      if (!fs.existsSync(file)) continue;
      const html = fs.readFileSync(file, 'utf8');
      for (const bad of ['904,724M', '843,416M', '625,033M', '599,677M']) {
        assert.ok(!html.includes(bad), `${loc || 'en'} contains ${bad}`);
      }
      for (const year of HK_BUDGET_YEARS) {
        assert.ok(html.includes(`data-pg-option="${year}"`), `${loc || 'en'} missing year ${year}`);
      }
      assert.ok(html.includes('censtatd.gov.hk'), `${loc || 'en'} footer missing censtatd.gov.hk`);
      assert.ok(html.includes('10.5(A)'), `${loc || 'en'} footer missing Table 10.5(A)`);
    }
    const tw = path.join(root, 'zh-tw', 'hk', 'tax-allocation', 'index.html');
    if (fs.existsSync(tw)) assert.ok(fs.readFileSync(tw, 'utf8').includes('衞生'));
  });
});

describe('HK Employment Earnings Percentile Engine (hk-income-percentile.js)', () => {
  it('loads 34 exclFdh periods, 42 all periods, 17 AEHS years, enforces monotonicity, <=99.9% cap, and exclFdh <= all', async () => {
    assert.equal(HK_GHS_EXCL_FDH_PERIODS.length, 34);
    assert.equal(HK_GHS_EXCL_FDH_PERIODS[0], '1993 Q1');
    assert.equal(HK_GHS_EXCL_FDH_PERIODS.at(-1), '2026 Q1');

    assert.equal(HK_GHS_ALL_PERIODS.length, 42);
    assert.equal(HK_GHS_ALL_PERIODS[0], '1985 Q1');
    assert.equal(HK_GHS_ALL_PERIODS.at(-1), '2026 Q1');

    assert.equal(HK_AEHS_YEARS.length, 17);
    assert.equal(HK_AEHS_YEARS[0], '2009');
    assert.equal(HK_AEHS_YEARS.at(-1), '2025');
    assert.equal(HK_GHS_BRACKETS.length, 23);

    const aehs2025 = getHkAehsBenchmark('2025', 'both');
    assert.equal(aehs2025.fullTime.p50, 22200);
    assert.equal(aehs2025.all.p50, 21200);

    // Monotonicity & 99.9% upper cap
    const ladder = [0, 5000, 12000, 20000, 30000, 50000, 80000, 100000, 250000, 1000000, 10000000];
    let prevP = -1;
    for (const m of ladder) {
      const res = calculateHkIncomePercentile({ monthlyEarnings: m, cohort: 'exclFdh' });
      assertNoInvalidValues(res);
      assert.ok(res.percentile >= prevP, `Non-monotonic at $${m}: ${res.percentile} < ${prevP}`);
      assert.ok(res.percentile <= 99.9, `Exceeded 99.9% at $${m}: ${res.percentile}`);
      assert.ok(res.topPercent >= 0.1, `topPercent below 0.1% at $${m}`);
      prevP = res.percentile;
    }

    // Same monthly salary: exclFdh percentile <= all employed percentile (FDHs cluster at lower end)
    for (const m of [10000, 20000, 30000, 50000, 100000]) {
      const rExcl = calculateHkIncomePercentile({ monthlyEarnings: m, cohort: 'exclFdh' });
      const rAll = calculateHkIncomePercentile({ monthlyEarnings: m, cohort: 'all' });
      assert.ok(
        rExcl.percentile <= rAll.percentile,
        `Expected exclFdh (${rExcl.percentile}%) <= all (${rAll.percentile}%) at $${m}`
      );
    }

    // Annual conversion (annual / 12)
    const rAnnual = calculateHkIncomePercentile({ annualEarnings: 360000, inputMode: 'annual' });
    const rMonthly = calculateHkIncomePercentile({ monthlyEarnings: 30000, inputMode: 'monthly' });
    assert.equal(rAnnual.monthlyEarnings, 30000);
    assert.equal(rAnnual.percentile, rMonthly.percentile);

    // Inverse CDF sanity
    const p50 = getHkIncomeForPercentile(50, { cohort: 'exclFdh', period: '2026 Q1' });
    assert.ok(p50 >= 18000 && p50 <= 30000, `Unexpected 2026 Q1 median: ${p50}`);

    // AEHS 2025 annualized median regression guard (never $0 / undefined)
    assert.equal(aehs2025.p50, 21200);
    assert.equal(aehs2025.annualP50, 254400);
    assert.ok(aehs2025.annualP50 > 150000, `Expected AEHS 2025 annual median > $150,000, got ${aehs2025.annualP50}`);

    const chart360k = buildHkIncomeDistributionChartGeometry(360000, 'exclFdh');
    assert.ok(
      Number.isFinite(chart360k.aehsMedianAnnual) && chart360k.aehsMedianAnnual > 150000,
      `Expected chart aehsMedianAnnual > $150,000, got ${chart360k.aehsMedianAnnual}`
    );
    const diffAehs360k = Math.round(chart360k.result.annualEquivalent - chart360k.aehsMedianAnnual);
    assert.ok(
      diffAehs360k < 360000 && diffAehs360k > 0,
      `Expected $360,000 vs AEHS median diff strictly < $360,000, got ${diffAehs360k}`
    );
    assert.ok(
      chart360k.aehsX > chart360k.padL,
      `Expected AEHS reference line strictly right of $0 (${chart360k.padL}), got ${chart360k.aehsX}`
    );

    const fs = await import('node:fs');
    const path = await import('node:path');
    const builtIpHtml = path.resolve(import.meta.dirname, '../../../dist/zh-tw/hk/income-percentile/index.html');
    if (fs.existsSync(builtIpHtml)) {
      const html = fs.readFileSync(builtIpHtml, 'utf8');
      assert.ok(!html.includes('+$360,000'), 'Built zh-tw HK income-percentile HTML must not contain +$360,000');
      assert.ok(html.includes('+$105,600'), 'Built zh-tw HK income-percentile HTML should show +$105,600 vs AEHS median');
    }
  });
});

describe('HK Currency Formatters', () => {
  it('formats HKD, compact HKD, and signed HKD cleanly', () => {
    assert.equal(formatHkd(380000), '$380,000');
    assert.equal(formatHkd(380000, { showCode: true }), 'HK$380,000');
    assert.equal(formatHkd(-1500), '-$1,500');
    assert.equal(formatHkCompact(5000000), '$5M');
    assert.equal(formatHkCompact(380000), '$380k');
    assert.equal(formatHkCompact(950), '$950');
    assert.equal(formatSignedHkd(1200), '+$1,200');
    assert.equal(formatSignedHkd(-1200), '-$1,200');
    assert.equal(formatSignedHkd(0), '$0');
  });
});

// ===========================================================================
// 6. Early Historical Years (1947/48–1988/89) Honest Labels, X-Axis & Presets
// ===========================================================================
describe('HK Tax Rates — Pre-1989/90 Dynamic X-Axis, Presets & 9-Locale Honest Labels', () => {
  it('scales X-axis dynamically for 1955/56 ($30k input -> xMax < $200k) and expands if input exceeds 90%', () => {
    const c1955 = buildHkTaxRatesStepChartGeometry({
      salary: 30000,
      taxYear: '1955/56',
      employmentMode: 'hkEmployment',
    });
    assert.ok(c1955.xMax < 200000, `Expected 1955/56 xMax < $200,000, got ${c1955.xMax}`);
    assert.equal(c1955.xMax % 4, 0, 'xMax should be cleanly divisible by 4 axis intervals');
    assert.equal(c1955.xTicks.length, 5);
    assert.ok(c1955.userX <= c1955.vbW - c1955.padR);

    // High input expands xMax so markers never overflow
    const c1955High = buildHkTaxRatesStepChartGeometry({
      salary: 360000,
      taxYear: '1955/56',
      employmentMode: 'hkEmployment',
    });
    assert.ok(c1955High.xMax >= 360000, `Expected expanded xMax >= 360000, got ${c1955High.xMax}`);
    assert.equal(c1955High.xMax % 4, 0);

    // Modern years (1989/90–2026/27) keep exact default $600k axis & fixed presets
    const c2026 = buildHkTaxRatesStepChartGeometry({
      salary: 360000,
      taxYear: '2026/27',
      employmentMode: 'hkEmployment',
    });
    assert.equal(c2026.xMax, 600000);
    const c1989 = buildHkTaxRatesStepChartGeometry({
      salary: 360000,
      taxYear: '1989/90',
      employmentMode: 'hkEmployment',
    });
    assert.equal(c1989.xMax, 600000);
  });

  it('generates 4 strictly increasing historical quick presets and keeps modern presets unchanged', () => {
    const p1955 = getHkTaxRatesQuickPresets('1955/56');
    assert.equal(p1955.length, 4);
    assert.deepEqual(p1955.map((p) => p.label), ['$10k', '$25k', '$40k', '$60k']);

    for (const yr of HK_HISTORICAL_TAX_YEARS) {
      const presets = getHkTaxRatesQuickPresets(yr);
      assert.equal(presets.length, 4, `Expected 4 presets for ${yr}`);
      for (let i = 1; i < presets.length; i++) {
        assert.ok(presets[i].value > presets[i - 1].value, `Non-increasing presets for ${yr}`);
      }
    }

    const p2026 = getHkTaxRatesQuickPresets('2026/27');
    assert.deepEqual(p2026.map((p) => p.value), [240000, 360000, 600000, 1200000]);
    assert.deepEqual(p2026.map((p) => p.label), ['$240k', '$360k', '$600k', '$1.2M']);
  });

  it('provides pre-1989/90 honest terminology labels across all 9 locales with no missing keys', () => {
    const locales = ['en', 'zh-TW', 'zh-CN', 'ko', 'ja', 'es', 'vi', 'th', 'id'];
    for (const lang of locales) {
      const l = getHkTaxRatesLabels(lang);
      assert.ok(typeof l.salaryLabelPreAllow === 'string' && l.salaryLabelPreAllow.length > 0, `Missing salaryLabelPreAllow for ${lang}`);
      assert.ok(typeof l.statTakeHomePreAllow === 'string' && l.statTakeHomePreAllow.length > 0, `Missing statTakeHomePreAllow for ${lang}`);
      assert.notEqual(l.salaryLabelPreAllow, l.salaryLabel, `salaryLabelPreAllow should differ from salaryLabel in ${lang}`);
      assert.notEqual(l.statTakeHomePreAllow, l.statTakeHome, `statTakeHomePreAllow should differ from statTakeHome in ${lang}`);
    }
    assert.equal(getHkTaxRatesLabels('zh-TW').salaryLabelPreAllow, '應課稅入息實額（不含個人免稅額）');
    assert.equal(getHkTaxRatesLabels('zh-CN').salaryLabelPreAllow, '应课税入息实额（不含个人免税额）');
    assert.equal(getHkTaxRatesLabels('en').salaryLabelPreAllow, 'Net Chargeable Income (excl. allowances)');
    assert.equal(getHkTaxRatesLabels('zh-TW').statTakeHomePreAllow, '扣稅後淨額');
    assert.equal(getHkTaxRatesLabels('zh-CN').statTakeHomePreAllow, '扣税后净额');
    assert.equal(getHkTaxRatesLabels('en').statTakeHomePreAllow, 'Net After Tax');
  });
});
