// src/lib/tw/tw-nonres-withholding-history.js
// Official ROC (Taiwan) non-resident (<183 days) salary withholding rate
// and 1.5x monthly Minimum/Basic Wage threshold history (2009–2027, plus pre-2009 baseline).
//
// Official sources (internal audit trail — decree numbers):
// - Ministry of Finance (MOF), Standards of Withholding Rates for Various Incomes, Article 3:
//   * 台財稅字第09504551080號 (pre-2009 withholding baseline)
//   * 台財稅字第09800011120號 (2009-01-16, introduced 6% tier for monthly pay <= 1.5x Basic Wage)
//   * 台財稅字第09804570160號 (2009-10-28, lowered above-threshold rate from 20% to 18% effective 2010-01-01)
//   * 台財稅字第11004573610號 (2021-06-30, latest amendment)
// - Ministry of Labor (MOL), Historical Monthly Basic Wage / Minimum Wage Adjustments (2009–2027).

export const TW_NONRES_WITHHOLDING_HISTORY_METADATA = Object.freeze({
  firstYear: 2009,
  latestYear: 2027,
  effectiveRowCount: 18,
  totalRowCount: 19,
  thresholdMultiplier: 1.5,
});

const RAW_ROWS = [
  {
    id: '2027',
    yearKey: '2027',
    year: 2027,
    rocYear: 116,
    effectiveDate: '2027-01-01',
    changeKey: 'minWageRaise',
    minWage: 30900,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2026',
    yearKey: '2026',
    year: 2026,
    rocYear: 115,
    effectiveDate: '2026-01-01',
    changeKey: 'minWageRaise',
    minWage: 29500,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2025',
    yearKey: '2025',
    year: 2025,
    rocYear: 114,
    effectiveDate: '2025-01-01',
    changeKey: 'firstMinWage',
    minWage: 28590,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: true,
    milestoneVariant: 'latest',
    isBaseline: false,
  },
  {
    id: '2024',
    yearKey: '2024',
    year: 2024,
    rocYear: 113,
    effectiveDate: '2024-01-01',
    changeKey: 'basicWageRaise',
    minWage: 27470,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2023',
    yearKey: '2023',
    year: 2023,
    rocYear: 112,
    effectiveDate: '2023-01-01',
    changeKey: 'basicWageRaise',
    minWage: 26400,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2022',
    yearKey: '2022',
    year: 2022,
    rocYear: 111,
    effectiveDate: '2022-01-01',
    changeKey: 'basicWageRaise',
    minWage: 25250,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2021',
    yearKey: '2021',
    year: 2021,
    rocYear: 110,
    effectiveDate: '2021-01-01',
    changeKey: 'basicWageRaise',
    minWage: 24000,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2020',
    yearKey: '2020',
    year: 2020,
    rocYear: 109,
    effectiveDate: '2020-01-01',
    changeKey: 'basicWageRaise',
    minWage: 23800,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2019',
    yearKey: '2019',
    year: 2019,
    rocYear: 108,
    effectiveDate: '2019-01-01',
    changeKey: 'basicWageRaise',
    minWage: 23100,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2018',
    yearKey: '2018',
    year: 2018,
    rocYear: 107,
    effectiveDate: '2018-01-01',
    changeKey: 'basicWageRaise',
    minWage: 22000,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2017',
    yearKey: '2017',
    year: 2017,
    rocYear: 106,
    effectiveDate: '2017-01-01',
    changeKey: 'basicWageRaise',
    minWage: 21009,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2015-2016',
    yearKey: '2015-2016',
    year: 2015,
    endYear: 2016,
    rocYear: 104,
    endRocYear: 105,
    effectiveDate: '2015-07-01',
    changeKey: 'midYear2015',
    minWage: 20008,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2014',
    yearKey: '2014',
    year: 2014,
    rocYear: 103,
    effectiveDate: '2014-07-01',
    changeKey: 'midYear2014',
    minWage: 19273,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2013',
    yearKey: '2013',
    year: 2013,
    rocYear: 102,
    effectiveDate: '2013-04-01',
    changeKey: 'midYear2013',
    minWage: 19047,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2012',
    yearKey: '2012',
    year: 2012,
    rocYear: 101,
    effectiveDate: '2012-01-01',
    changeKey: 'basicWageRaise',
    minWage: 18780,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2011',
    yearKey: '2011',
    year: 2011,
    rocYear: 100,
    effectiveDate: '2011-01-01',
    changeKey: 'basicWageRaise',
    minWage: 17880,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: false,
  },
  {
    id: '2010',
    yearKey: '2010',
    year: 2010,
    rocYear: 99,
    effectiveDate: '2010-01-01',
    changeKey: 'rateCut20to18',
    minWage: 17280,
    rateBelow: 0.06,
    rateAbove: 0.18,
    isMilestone: true,
    milestoneVariant: 'latest',
    isBaseline: false,
  },
  {
    id: '2009',
    yearKey: '2009',
    year: 2009,
    rocYear: 98,
    effectiveDate: '2009-01-01',
    changeKey: 'tier6Added',
    minWage: 17280,
    rateBelow: 0.06,
    rateAbove: 0.2,
    isMilestone: true,
    milestoneVariant: 'cpi',
    isBaseline: false,
  },
  {
    id: 'pre-2009',
    yearKey: 'pre-2009',
    year: 2008,
    rocYear: 97,
    effectiveDate: null,
    changeKey: 'noThreshold',
    minWage: null,
    rateBelow: null,
    rateAbove: 0.2,
    isMilestone: false,
    milestoneVariant: null,
    isBaseline: true,
  },
];

export const TW_NONRES_WITHHOLDING_HISTORY = Object.freeze(
  RAW_ROWS.map((row) => {
    const thresholdExact = row.minWage === null ? null : row.minWage * 1.5;
    const hasHalfTwd = thresholdExact !== null && thresholdExact % 1 !== 0;
    return Object.freeze({
      ...row,
      thresholdExact,
      hasHalfTwd,
    });
  })
);

/**
 * Format a numeric TWD threshold preserving `.5*` for half-dollar 1.5× thresholds
 * (e.g. `31513.5` → `"$31,513.5*"`), matching project currency style (`$`).
 */
export function formatTwThresholdTwd(value, { hasHalf = false, prefix = '$' } = {}) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (hasHalf || value % 1 !== 0) {
    const formatted = value.toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `${prefix}${formatted}*`;
  }
  return `${prefix}${Math.round(value).toLocaleString('en-US')}`;
}

/**
 * Format the year label for a non-resident withholding history row in the given locale.
 */
export function formatTwNonResHistoryYear(row, locale = 'en') {
  if (row.yearKey === '2015-2016') {
    if (locale === 'zh-TW') return '2015–16 (民國 104–105)';
    if (locale === 'zh-CN') return '2015–16 (民国 104–105)';
    return '2015–16 (ROC 104–105)';
  }
  if (row.isBaseline) {
    if (locale === 'zh-TW') return '2008 以前 (民國 97 以前)';
    if (locale === 'zh-CN') return '2008 以前 (民国 97 以前)';
    if (locale === 'ja') return '2008以前 (ROC 97以前)';
    if (locale === 'ko') return '2008 이전 (ROC 97 이전)';
    if (locale === 'es') return '2008 y ant. (ROC ≤97)';
    if (locale === 'vi') return 'Trước 2009 (ROC ≤97)';
    if (locale === 'th') return 'ก่อน 2009 (ROC ≤97)';
    if (locale === 'id') return 'Sebelum 2009 (ROC ≤97)';
    return 'Pre-2009 (ROC ≤97)';
  }
  if (locale === 'zh-TW') return `${row.year} (民國 ${row.rocYear})`;
  if (locale === 'zh-CN') return `${row.year} (民国 ${row.rocYear})`;
  return `${row.year} (ROC ${row.rocYear})`;
}

/**
 * Look up the official non-resident (<183 days) salary withholding rule for any
 * Gregorian year (1990–2027) from the single-source-of-truth history table.
 * - 2015 & 2016 map to the `2015-2016` row ($20,008 / $30,012).
 * - 2008 and earlier map to the `pre-2009` baseline (flat 20%, no 1.5x threshold).
 */
export function getTwNonResWithholdingRuleForYear(year) {
  const num = Number(year);
  if (!Number.isFinite(num)) {
    throw new RangeError(`Invalid Taiwan tax year: ${year}`);
  }
  const yr = Math.trunc(num);

  let row;
  if (yr <= 2008) {
    row = TW_NONRES_WITHHOLDING_HISTORY.find((r) => r.isBaseline);
  } else if (yr === 2015 || yr === 2016) {
    row = TW_NONRES_WITHHOLDING_HISTORY.find((r) => r.id === '2015-2016');
  } else {
    row = TW_NONRES_WITHHOLDING_HISTORY.find((r) => !r.isBaseline && r.year === yr);
  }

  if (!row) {
    throw new RangeError(`No non-resident withholding rule found for year: ${year}`);
  }

  const isFlatOnly = row.isBaseline || row.thresholdExact === null;
  return Object.freeze({
    ruleId: row.id,
    year: yr,
    rocYear: yr - 1911,
    row,
    isBaseline: row.isBaseline,
    isFlatOnly,
    minWage: row.minWage,
    thresholdExact: row.thresholdExact,
    monthlyThreshold: row.thresholdExact,
    annualThreshold: row.thresholdExact === null ? null : row.thresholdExact * 12,
    hasHalfTwd: row.hasHalfTwd,
    lowRate: row.rateBelow,
    highRate: row.rateAbove,
  });
}

/**
 * Calculate annual non-resident (<183 days) salary withholding using the exact
 * statutory step-up rule matching `calculateNonResidentIncomeTax()` in `tw-tax.js`.
 * - Pre-2009 (1990–2008): flat 20% withholding with no 1.5x threshold tier.
 * - 2009–2027: 6% if monthly pay <= 1.5x Basic/Minimum Wage, else 20% (2009) or 18% (2010–2027).
 */
export function calculateHistoricalTwNonResWithholding(annualSalary, year) {
  const gross = Math.max(0, Number(annualSalary) || 0);
  const rule = getTwNonResWithholdingRuleForYear(year);
  const monthlySalary = gross / 12;

  if (gross <= 0) {
    return Object.freeze({
      rule,
      year: rule.year,
      rocYear: rule.rocYear,
      annualGross: 0,
      monthlySalary: 0,
      withholdingRate: 0,
      withholdingRatePct: 0,
      monthlyIncomeTax: 0,
      incomeTax: 0,
      afterTaxSalaryBeforeSocialInsurance: 0,
      effectiveTaxRate: 0,
      effectiveTaxRatePct: 0,
      bracketLevel: null,
    });
  }

  const withholdingRate = rule.isFlatOnly
    ? rule.highRate
    : monthlySalary <= rule.monthlyThreshold
      ? rule.lowRate
      : rule.highRate;
  const monthlyIncomeTax = Math.floor(monthlySalary * withholdingRate + 1e-9);
  const incomeTax = Math.round(monthlyIncomeTax * 12);
  const afterTaxSalaryBeforeSocialInsurance = Math.max(0, Math.round(gross - incomeTax));
  const effectiveTaxRate = incomeTax / gross;
  const effectiveTaxRatePct = Math.round((effectiveTaxRate + Number.EPSILON) * 10000) / 100;
  const bracketLevel = rule.isFlatOnly ? 1 : monthlySalary <= rule.monthlyThreshold ? 1 : 2;

  return Object.freeze({
    rule,
    year: rule.year,
    rocYear: rule.rocYear,
    annualGross: Math.round(gross),
    monthlySalary,
    withholdingRate,
    withholdingRatePct: Math.round(withholdingRate * 10000) / 100,
    monthlyIncomeTax,
    incomeTax,
    afterTaxSalaryBeforeSocialInsurance,
    effectiveTaxRate,
    effectiveTaxRatePct,
    bracketLevel,
  });
}

/**
 * Return a frozen copy of the history rows annotated with `isSelected`
 * matching any Gregorian year (1990–2027), including `2015`/`2016` -> `2015-2016`
 * and `<= 2008` -> `pre-2009`.
 */
export function getTwNonResWithholdingHistoryRows(selectedYear) {
  let activeRuleId = null;
  const yrStr = String(selectedYear ?? '').trim();
  if (yrStr !== '') {
    try {
      activeRuleId = getTwNonResWithholdingRuleForYear(yrStr).ruleId;
    } catch {
      activeRuleId = null;
    }
  }
  return Object.freeze(
    TW_NONRES_WITHHOLDING_HISTORY.map((row) =>
      Object.freeze({
        ...row,
        isSelected: activeRuleId !== null && row.id === activeRuleId,
      })
    )
  );
}
