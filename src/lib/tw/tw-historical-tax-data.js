// src/lib/tw/tw-historical-tax-data.js
// Complete 38-year modern Taiwan Individual Income Tax (個人綜合所得稅) historical dataset
// and calculation engine covering ROC 79–116 (1990–2027) with zero gaps.
//
// Official MOF / National Taxation Bureau sources in `docs/tw/tax-rates/`:
// - 49-99綜合所得稅課稅級距及累進稅率.pdf (表 C-2, 財政部賦稅署)
// - 63-106綜合所得稅免稅額、寬減額及扣除額.pdf (表 C-3, 財政部賦稅署)
// - 99至107年度綜合所得稅免稅額、扣除額及課稅級距表[PDF].pdf
// - 103-114年度綜合所得稅免稅額、扣除額一覽表.pdf (113年11月28日製表)
// - 105-115累進稅率.pdf (財政部臺北國稅局, 114年12月03日更新)
// - 115年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf (114年11月27日製表)
// - 116年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf (115年12月1日製表)
//
// Scope notes:
// - ROC 49–78 (1960–1989) pre-1990 legacy 13–15 bracket regimes are intentionally excluded
//   to maintain modern 5–6 bracket formula consistency.
// - ROC 116 (2027) is officially finalized by MOF (115年12月1日製表) unchanged from ROC 115 (2026),
//   and matches `src/lib/tw/tw-tax-tables.js` 100%.

import { INCOME_TAX_SCHEDULES } from './tw-tax-tables.js';

const ROC_OFFSET = 1911;

export const TW_HISTORICAL_TAX_METADATA = Object.freeze({
  source: '財政部賦稅署／各地區國稅局',
  sourceEn: 'Taxation Administration, Ministry of Finance / National Taxation Bureau',
  publication: '歷年個人綜合所得稅免稅額、標準扣除額、薪資所得特別扣除額及課稅級距速算公式',
  publicationEn: 'Historical Individual Income Tax Exemptions, Deductions, and Progressive Tax Brackets',
  firstYear: 1990,
  firstRocYear: 79,
  latestYear: 2027,
  latestRocYear: 116,
  yearCount: 38,
  excludedLegacyNote: '民國 49–78 年度（1960–1989）舊制多級距結構不納入現代互動試算主序列。',
  year2027Note: '116 年度（2027）已由財政部 115 年 12 月 1 日正式公告沿用 115 年度（2026）額度與級距，非暫行推估。',
  sourceFiles: Object.freeze([
    'docs/tw/tax-rates/49-99綜合所得稅課稅級距及累進稅率.pdf',
    'docs/tw/tax-rates/63-106綜合所得稅免稅額、寬減額及扣除額.pdf',
    'docs/tw/tax-rates/99至107年度綜合所得稅免稅額、扣除額及課稅級距表[PDF].pdf',
    'docs/tw/tax-rates/103-114年度綜合所得稅免稅額、扣除額一覽表.pdf',
    'docs/tw/tax-rates/105-115累進稅率.pdf',
    'docs/tw/tax-rates/115年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf',
    'docs/tw/tax-rates/116年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf',
  ]),
});

/**
 * Build a frozen progressive bracket list with exact mathematically verified
 * progressive differences: D_k = D_{k-1} + U_{k-1} * (r_k - r_{k-1}).
 */
function buildBrackets(thresholds, rates) {
  const brackets = [];
  let prevMax = 0;
  let prevRate = 0;
  let progDiff = 0;

  for (let i = 0; i < rates.length; i++) {
    const min = i === 0 ? 0 : prevMax + 1;
    const max = i < thresholds.length ? thresholds[i] : null;
    const rate = rates[i];
    if (i > 0) {
      progDiff = Math.round(progDiff + prevMax * (rate - prevRate));
    }
    brackets.push(
      Object.freeze({
        level: i + 1,
        min,
        max,
        rate,
        progressiveDifference: progDiff,
      })
    );
    if (max !== null) prevMax = max;
    prevRate = rate;
  }
  return Object.freeze(brackets);
}

// Bracket schedules across the 12 historical periods from ROC 79 (1990) to ROC 116 (2027)
const BRACKETS_79_82 = buildBrackets([300000, 800000, 1600000, 3000000], [0.06, 0.13, 0.21, 0.3, 0.4]);
const BRACKETS_83_85 = buildBrackets([330000, 890000, 1780000, 3340000], [0.06, 0.13, 0.21, 0.3, 0.4]);
const BRACKETS_86_96 = buildBrackets([370000, 990000, 1980000, 3720000], [0.06, 0.13, 0.21, 0.3, 0.4]);
const BRACKETS_97_98 = buildBrackets([410000, 1090000, 2180000, 4090000], [0.06, 0.13, 0.21, 0.3, 0.4]);
const BRACKETS_99_101 = buildBrackets([500000, 1130000, 2260000, 4230000], [0.05, 0.12, 0.2, 0.3, 0.4]);
const BRACKETS_102_103 = buildBrackets([520000, 1170000, 2350000, 4400000], [0.05, 0.12, 0.2, 0.3, 0.4]);
const BRACKETS_104_105 = buildBrackets([520000, 1170000, 2350000, 4400000, 10000000], [0.05, 0.12, 0.2, 0.3, 0.4, 0.45]);
const BRACKETS_106 = buildBrackets([540000, 1210000, 2420000, 4530000, 10310000], [0.05, 0.12, 0.2, 0.3, 0.4, 0.45]);
const BRACKETS_107_110 = buildBrackets([540000, 1210000, 2420000, 4530000], [0.05, 0.12, 0.2, 0.3, 0.4]);
const BRACKETS_111_112 = buildBrackets([560000, 1260000, 2520000, 4720000], [0.05, 0.12, 0.2, 0.3, 0.4]);
const BRACKETS_113_114 = buildBrackets([590000, 1330000, 2660000, 4980000], [0.05, 0.12, 0.2, 0.3, 0.4]);
const BRACKETS_115_116 = INCOME_TAX_SCHEDULES['2026'].brackets; // Single source of truth with tw-tax-tables.js

function getBracketsForRocYear(rocYear) {
  if (rocYear <= 82) return { brackets: BRACKETS_79_82, regime: '5-tier-6to40' };
  if (rocYear <= 85) return { brackets: BRACKETS_83_85, regime: '5-tier-6to40' };
  if (rocYear <= 96) return { brackets: BRACKETS_86_96, regime: '5-tier-6to40' };
  if (rocYear <= 98) return { brackets: BRACKETS_97_98, regime: '5-tier-6to40' };
  if (rocYear <= 101) return { brackets: BRACKETS_99_101, regime: '5-tier-5to40' };
  if (rocYear <= 103) return { brackets: BRACKETS_102_103, regime: '5-tier-5to40' };
  if (rocYear <= 105) return { brackets: BRACKETS_104_105, regime: '6-tier-5to45' };
  if (rocYear === 106) return { brackets: BRACKETS_106, regime: '6-tier-5to45' };
  if (rocYear <= 110) return { brackets: BRACKETS_107_110, regime: '5-tier-5to40' };
  if (rocYear <= 112) return { brackets: BRACKETS_111_112, regime: '5-tier-5to40' };
  if (rocYear <= 114) return { brackets: BRACKETS_113_114, regime: '5-tier-5to40' };
  return { brackets: BRACKETS_115_116, regime: '5-tier-5to40' };
}

// Year-by-year official exemptions & deductions for ROC 79–116 (1990–2027)
// Tuple: [rocYear, exemptionGeneral, exemptionSenior70Plus, stdDedSingle, stdDedMarried, salaryDed]
const RAW_ANNUAL_PARAMETERS = [
  [79, 42000, 42000, 33000, 49500, 45000],
  [80, 50000, 50000, 33000, 49500, 45000],
  [81, 60000, 60000, 33000, 49500, 45000],
  [82, 63000, 94500, 38000, 57000, 52000],
  [83, 63000, 94500, 38000, 57000, 52000],
  [84, 68000, 102000, 41000, 61000, 56000],
  [85, 70000, 105000, 42000, 63000, 58000],
  [86, 72000, 108000, 43000, 65000, 60000],
  [87, 72000, 108000, 43000, 65000, 60000],
  [88, 72000, 108000, 43000, 65000, 60000],
  [89, 74000, 111000, 44000, 67000, 75000],
  [90, 74000, 111000, 44000, 67000, 75000],
  [91, 74000, 111000, 44000, 67000, 75000],
  [92, 74000, 111000, 44000, 67000, 75000],
  [93, 74000, 111000, 44000, 67000, 75000],
  [94, 74000, 111000, 44000, 88000, 75000],
  [95, 77000, 115500, 46000, 92000, 78000],
  [96, 77000, 115500, 46000, 92000, 78000],
  [97, 77000, 115500, 73000, 146000, 100000],
  [98, 82000, 123000, 76000, 152000, 104000],
  [99, 82000, 123000, 76000, 152000, 104000],
  [100, 82000, 123000, 76000, 152000, 104000],
  [101, 82000, 123000, 76000, 152000, 104000],
  [102, 85000, 127500, 79000, 158000, 108000],
  [103, 85000, 127500, 79000, 158000, 108000],
  [104, 85000, 127500, 90000, 180000, 128000],
  [105, 85000, 127500, 90000, 180000, 128000],
  [106, 88000, 132000, 90000, 180000, 128000],
  [107, 88000, 132000, 120000, 240000, 200000],
  [108, 88000, 132000, 120000, 240000, 200000],
  [109, 88000, 132000, 120000, 240000, 200000],
  [110, 88000, 132000, 120000, 240000, 200000],
  [111, 92000, 138000, 124000, 248000, 207000],
  [112, 92000, 138000, 124000, 248000, 207000],
  [113, 97000, 145500, 131000, 262000, 218000],
  [114, 97000, 145500, 131000, 262000, 218000],
  [
    115,
    INCOME_TAX_SCHEDULES['2026'].exemption.general,
    INCOME_TAX_SCHEDULES['2026'].exemption.senior70Plus,
    INCOME_TAX_SCHEDULES['2026'].standardDeduction.single,
    INCOME_TAX_SCHEDULES['2026'].standardDeduction.married,
    INCOME_TAX_SCHEDULES['2026'].specialDeductions.salary,
  ],
  [
    116,
    INCOME_TAX_SCHEDULES['2027'].exemption.general,
    INCOME_TAX_SCHEDULES['2027'].exemption.senior70Plus,
    INCOME_TAX_SCHEDULES['2027'].standardDeduction.single,
    INCOME_TAX_SCHEDULES['2027'].standardDeduction.married,
    INCOME_TAX_SCHEDULES['2027'].specialDeductions.salary,
  ],
];

const schedulesMap = {};
for (const [rocYear, genEx, senEx, stdSingle, stdMarried, salDed] of RAW_ANNUAL_PARAMETERS) {
  const year = rocYear + ROC_OFFSET;
  const { brackets, regime } = getBracketsForRocYear(rocYear);
  const singleTaxFreeThreshold = genEx + stdSingle + salDed;
  schedulesMap[String(year)] = Object.freeze({
    year,
    rocYear,
    regime,
    isFinalized: true,
    bracketCount: brackets.length,
    topRate: brackets[brackets.length - 1].rate,
    bottomRate: brackets[0].rate,
    exemption: Object.freeze({
      general: genEx,
      senior70Plus: senEx,
    }),
    standardDeduction: Object.freeze({
      single: stdSingle,
      married: stdMarried,
    }),
    specialDeductions: Object.freeze({
      salary: salDed,
    }),
    singleTaxFreeThreshold,
    brackets,
  });
}

export const TW_HISTORICAL_TAX_SCHEDULES = Object.freeze(schedulesMap);
export const TW_HISTORICAL_TAX_YEARS = Object.freeze(Object.keys(TW_HISTORICAL_TAX_SCHEDULES));
export const LATEST_HISTORICAL_TW_TAX_YEAR = '2027';

function round2(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

/**
 * Normalize a Western year (1990–2027), ROC year (79–116), or `'latest'`
 * into a canonical 4-digit Western year key.
 */
export function normalizeHistoricalTwTaxYear(year = LATEST_HISTORICAL_TW_TAX_YEAR) {
  if (year === null || year === undefined || year === '' || String(year).toLowerCase() === 'latest') {
    return LATEST_HISTORICAL_TW_TAX_YEAR;
  }

  let numeric;
  if (typeof year === 'number') {
    numeric = year;
  } else {
    const cleaned = String(year).trim().replace(/^民國/, '').replace(/年度?$/, '');
    numeric = Number(cleaned);
  }

  if (!Number.isInteger(numeric)) {
    throw new RangeError(`Invalid Taiwan historical tax year: "${year}".`);
  }

  const westYear = numeric >= 1 && numeric < 1000 ? numeric + ROC_OFFSET : numeric;
  const key = String(westYear);
  if (!TW_HISTORICAL_TAX_SCHEDULES[key]) {
    throw new RangeError(
      `Taiwan historical tax year "${key}" is outside available modern series (${TW_HISTORICAL_TAX_METADATA.firstYear} to ${TW_HISTORICAL_TAX_METADATA.latestYear}).`
    );
  }
  return key;
}

/**
 * Retrieve the frozen Individual Income Tax schedule for any year in 1990–2027 (ROC 79–116).
 */
export function getHistoricalTwTaxSchedule(year = LATEST_HISTORICAL_TW_TAX_YEAR) {
  return TW_HISTORICAL_TAX_SCHEDULES[normalizeHistoricalTwTaxYear(year)];
}

/**
 * Apply the official progressive quick-formula (`netTaxableIncome * rate - progressiveDifference`)
 * identically to `calculateResidentBracketTax` in `src/lib/tw/tw-tax.js`.
 */
export function calculateHistoricalTwBracketTax(netTaxableIncome, brackets) {
  const whole = Math.max(0, Math.floor(Number(netTaxableIncome) || 0));
  if (whole === 0) {
    return Object.freeze({
      amount: 0,
      marginalRate: 0,
      bracketLevel: 0,
      progressiveDifference: 0,
    });
  }

  for (const b of brackets) {
    const withinMax = b.max === null || whole <= b.max;
    if (whole >= b.min && withinMax) {
      const amount = Math.max(0, Math.floor(whole * b.rate - b.progressiveDifference + 1e-9));
      return Object.freeze({
        amount,
        marginalRate: b.rate,
        bracketLevel: b.level,
        progressiveDifference: b.progressiveDifference,
      });
    }
  }

  const top = brackets[brackets.length - 1];
  return Object.freeze({
    amount: Math.max(0, Math.floor(whole * top.rate - top.progressiveDifference + 1e-9)),
    marginalRate: top.rate,
    bracketLevel: top.level,
    progressiveDifference: top.progressiveDifference,
  });
}

/**
 * Calculate Taiwan Individual Income Tax (個人綜合所得稅) for a given annual salary
 * in any historical year from 1990 (ROC 79) to 2027 (ROC 116).
 *
 * Matches `calculateTwSalary` / `calculateResidentIncomeTax` in `src/lib/tw/tw-tax.js`
 * with 0-TWD error for 2026 and 2027.
 *
 * @param {number} annualSalary - Gross annual salary in TWD.
 * @param {number | string} [year='2027'] - Western year (1990–2027) or ROC year (79–116).
 * @param {object} [options]
 * @param {'single' | 'married'} [options.filingStatus='single']
 * @param {number} [options.extraDeductions=0]
 * @param {number} [options.voluntaryPensionExclusion=0]
 */
export function calculateHistoricalTwIncomeTax(
  annualSalary,
  year = LATEST_HISTORICAL_TW_TAX_YEAR,
  options = {}
) {
  const schedule = getHistoricalTwTaxSchedule(year);
  const filingStatus = options.filingStatus === 'married' ? 'married' : 'single';
  const grossIncome = Math.max(0, round2(Number(annualSalary) || 0));
  const extraDeductions = Math.max(0, Number(options.extraDeductions) || 0);
  const voluntaryPensionExclusion = Math.min(
    grossIncome,
    Math.max(0, round2(Number(options.voluntaryPensionExclusion) || 0))
  );

  const exemption =
    filingStatus === 'married'
      ? schedule.exemption.general * 2
      : schedule.exemption.general;
  const standardDeduction =
    filingStatus === 'married'
      ? schedule.standardDeduction.married
      : schedule.standardDeduction.single;

  const taxableGrossIncome = Math.max(0, round2(grossIncome - voluntaryPensionExclusion));
  const salarySpecialDeduction = Math.min(
    taxableGrossIncome,
    schedule.specialDeductions.salary
  );
  const totalDeductionsAndExemptions = round2(
    exemption + standardDeduction + salarySpecialDeduction + extraDeductions
  );
  const netTaxableIncome = Math.max(
    0,
    Math.floor(taxableGrossIncome - totalDeductionsAndExemptions)
  );

  const bracketResult = calculateHistoricalTwBracketTax(netTaxableIncome, schedule.brackets);
  const effectiveTaxRate = grossIncome > 0 ? bracketResult.amount / grossIncome : 0;

  return Object.freeze({
    year: schedule.year,
    rocYear: schedule.rocYear,
    regime: schedule.regime,
    filingStatus,
    grossIncome,
    voluntaryPensionExclusion,
    taxableGrossIncome,
    exemption,
    standardDeduction,
    salarySpecialDeduction,
    extraDeductions,
    totalDeductionsAndExemptions,
    netTaxableIncome,
    incomeTax: bracketResult.amount,
    effectiveTaxRate,
    effectiveTaxRatePct: round2(effectiveTaxRate * 100),
    marginalTaxRate: bracketResult.marginalRate,
    marginalTaxRatePct: round2(bracketResult.marginalRate * 100),
    bracketLevel: bracketResult.bracketLevel,
    progressiveDifference: bracketResult.progressiveDifference,
    afterTaxSalaryBeforeSocialInsurance: round2(grossIncome - bracketResult.amount),
    schedule,
  });
}

/**
 * Compute historical Individual Income Tax across a list of years (defaults to all 38 years 1990–2027).
 */
export function compareHistoricalTwIncomeTaxSeries(
  annualSalary,
  years = TW_HISTORICAL_TAX_YEARS,
  options = {}
) {
  return Object.freeze(
    years.map((y) => calculateHistoricalTwIncomeTax(annualSalary, y, options))
  );
}

export const TW_HISTORICAL_TAX_YEARS_DESC = Object.freeze(
  [...TW_HISTORICAL_TAX_YEARS].reverse()
);

/**
 * Structured timeline of Taiwan's 6 major modern Individual Income Tax reforms
 * spanning ROC 79–116 (1990–2027). Each milestone references canonical schedule years
 * in `TW_HISTORICAL_TAX_SCHEDULES` for live tax-burden comparison.
 */
export const TW_TAX_REFORM_MILESTONES = Object.freeze([
  Object.freeze({
    id: 'reform-2026-2027',
    key: 'reform2026_2027',
    year: '2027',
    startYear: '2026',
    rocYear: 116,
    startRocYear: 115,
    periodYears: Object.freeze(['2026', '2027']),
    matchYears: Object.freeze(['2026', '2027']),
    compareFromYear: '2025',
    regime: '5-tier-5to40',
    stageVariant: 'latest',
    bracketCount: 5,
    rateRange: '5%–40%',
  }),
  Object.freeze({
    id: 'reform-2022-2024',
    key: 'reform2022_2024',
    year: '2024',
    startYear: '2022',
    rocYear: 113,
    startRocYear: 111,
    periodYears: Object.freeze(['2022', '2024']),
    matchYears: Object.freeze(['2022', '2023', '2024', '2025']),
    compareFromYear: '2021',
    regime: '5-tier-5to40',
    stageVariant: 'cpi',
    bracketCount: 5,
    rateRange: '5%–40%',
  }),
  Object.freeze({
    id: 'reform-2018',
    key: 'reform2018',
    year: '2018',
    rocYear: 107,
    periodYears: Object.freeze(['2018']),
    matchYears: Object.freeze(['2018', '2019', '2020', '2021']),
    compareFromYear: '2017',
    regime: '5-tier-5to40',
    stageVariant: 'optimization',
    bracketCount: 5,
    rateRange: '5%–40%',
  }),
  Object.freeze({
    id: 'reform-2015',
    key: 'reform2015',
    year: '2015',
    rocYear: 104,
    periodYears: Object.freeze(['2015', '2017']),
    matchYears: Object.freeze(['2015', '2016', '2017']),
    compareFromYear: '2014',
    regime: '6-tier-5to45',
    stageVariant: 'richTax45',
    bracketCount: 6,
    rateRange: '5%–45%',
  }),
  Object.freeze({
    id: 'reform-2010',
    key: 'reform2010',
    year: '2010',
    rocYear: 99,
    periodYears: Object.freeze(['2010']),
    matchYears: Object.freeze(['2010', '2011', '2012', '2013', '2014']),
    compareFromYear: '2009',
    regime: '5-tier-5to40',
    stageVariant: 'rateCut',
    bracketCount: 5,
    rateRange: '5%–40%',
  }),
  Object.freeze({
    id: 'reform-1990',
    key: 'reform1990',
    year: '1990',
    rocYear: 79,
    periodYears: Object.freeze(['1990']),
    matchYears: Object.freeze(
      Array.from({ length: 20 }, (_, i) => String(1990 + i))
    ),
    compareFromYear: null,
    regime: '5-tier-6to40',
    stageVariant: 'baseline',
    bracketCount: 5,
    rateRange: '6%–40%',
  }),
]);

/**
 * Compute live Individual Income Tax comparison across Taiwan's 6 major tax reform
 * milestones for a given annual salary, including tax delta vs. the 1990 baseline
 * and vs. the immediate pre-reform year.
 */
export function getTwTaxReformTimelineComparison({
  annualSalary = 1200000,
  selectedYear = LATEST_HISTORICAL_TW_TAX_YEAR,
  options = {},
} = {}) {
  const activeYear = normalizeHistoricalTwTaxYear(selectedYear);
  const cleanSalary = Math.max(0, round2(Number(annualSalary) || 0));
  const baseline1990 = calculateHistoricalTwIncomeTax(cleanSalary, '1990', options);

  const rows = TW_TAX_REFORM_MILESTONES.map((m) => {
    const calc = calculateHistoricalTwIncomeTax(cleanSalary, m.year, options);
    const prevCalc = m.compareFromYear
      ? calculateHistoricalTwIncomeTax(cleanSalary, m.compareFromYear, options)
      : null;
    const taxDiffVs1990 = Math.round(calc.incomeTax - baseline1990.incomeTax);
    const taxSavingsVs1990 = Math.round(baseline1990.incomeTax - calc.incomeTax);
    const taxDiffVsPrev = prevCalc ? Math.round(calc.incomeTax - prevCalc.incomeTax) : 0;

    return Object.freeze({
      ...m,
      schedule: calc.schedule,
      singleTaxFreeThreshold: calc.schedule.singleTaxFreeThreshold,
      marginalTaxRate: calc.marginalTaxRate,
      marginalTaxRatePct: calc.marginalTaxRatePct,
      effectiveTaxRatePct: calc.effectiveTaxRatePct,
      incomeTax: calc.incomeTax,
      afterTaxBeforeSocialInsurance: calc.afterTaxSalaryBeforeSocialInsurance,
      taxDiffVs1990,
      taxSavingsVs1990,
      taxDiffVsPrev,
      isBaseline: m.year === '1990',
      isSelected: m.matchYears.includes(activeYear),
      isExactSelected: m.year === activeYear,
    });
  });

  return Object.freeze({
    annualSalary: cleanSalary,
    selectedYear: activeYear,
    rows: Object.freeze(rows),
  });
}
