// src/lib/hk/hk-income-percentile.js
// Pure calculation engine for Hong Kong Employment Earnings Percentile (/hk/income-percentile).
// Built on official C&SD datasets:
// - Table 210-06318A (Employed persons excluding foreign domestic helpers, 1993 Q1 – 2026 Q1, default)
// - Table 210-06318  (All employed persons, 1985 Q1 – 2026 Q1)
// - Table 220-23011  (AEHS official P25 / P50 / P75 monthly wage calibration anchors, 2009 – 2025)
//
// Methodology:
// - GHS tables measure monthly employment earnings (excluding CNY bonus/double pay, before MPF).
// - Annual input is converted via `monthly = annual / 12` (clearly flagged in output metadata).
// - Interior brackets (< $3,000 up to $80,000–$99,999): continuous piecewise-linear empirical CDF.
// - Upper right tail (>= $100,000/month): smooth Pareto Type I tail anchored at x0 = $100,000
//   with zero seam discontinuity; display percentile strictly clamped to [0, 99.9].

import {
  HK_AEHS_BENCHMARKS,
  HK_AEHS_YEARS,
  HK_GHS_ALL,
  HK_GHS_ALL_PERIODS,
  HK_GHS_BRACKETS,
  HK_GHS_EXCL_FDH,
  HK_GHS_EXCL_FDH_PERIODS,
  HK_INCOME_METADATA,
} from './hk-income-distribution-data.js';

export {
  HK_AEHS_BENCHMARKS,
  HK_AEHS_YEARS,
  HK_GHS_ALL,
  HK_GHS_ALL_PERIODS,
  HK_GHS_BRACKETS,
  HK_GHS_EXCL_FDH,
  HK_GHS_EXCL_FDH_PERIODS,
  HK_INCOME_METADATA,
};

export const HK_INCOME_COHORT = Object.freeze({
  EXCL_FDH: 'exclFdh',
  ALL: 'all',
});

export const HK_INCOME_SEX = Object.freeze({
  BOTH: 'both',
  MALE: 'male',
  FEMALE: 'female',
});

export const HK_MILESTONE_PERCENTILES = Object.freeze([10, 25, 50, 75, 90, 95, 99]);

const MAX_DISPLAY_PERCENTILE = 99.9;
const TOP_BRACKET_THRESHOLD = 100000;
const PREV_BRACKET_LOWER = 80000;

function round1(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 10) / 10;
  return r === 0 ? 0 : r;
}

function round2(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function sanitizeNonNeg(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeHkIncomeCohort(cohort = HK_INCOME_COHORT.EXCL_FDH) {
  if (cohort === 'all' || cohort === 'allEmployed') return HK_INCOME_COHORT.ALL;
  return HK_INCOME_COHORT.EXCL_FDH;
}

export function normalizeHkIncomeSex(sex = HK_INCOME_SEX.BOTH) {
  const s = String(sex || 'both').trim().toLowerCase();
  if (s === 'male' || s === 'm') return HK_INCOME_SEX.MALE;
  if (s === 'female' || s === 'f') return HK_INCOME_SEX.FEMALE;
  return HK_INCOME_SEX.BOTH;
}

function resolvePeriodDistribution({
  cohort = HK_INCOME_COHORT.EXCL_FDH,
  period = HK_INCOME_METADATA.defaultPeriod,
  sex = HK_INCOME_SEX.BOTH,
} = {}) {
  const cleanCohort = normalizeHkIncomeCohort(cohort);
  const cleanSex = normalizeHkIncomeSex(sex);
  const table = cleanCohort === HK_INCOME_COHORT.ALL ? HK_GHS_ALL : HK_GHS_EXCL_FDH;
  const periods = cleanCohort === HK_INCOME_COHORT.ALL ? HK_GHS_ALL_PERIODS : HK_GHS_EXCL_FDH_PERIODS;

  const periodKey =
    !period || String(period).toLowerCase() === 'latest'
      ? periods[periods.length - 1]
      : String(period).trim();

  const row = table[periodKey];
  if (!row) {
    throw new RangeError(
      `Period "${periodKey}" not found in HK GHS (${cleanCohort}) dataset (${periods[0]} to ${periods.at(-1)}).`
    );
  }

  const counts = row[cleanSex];
  const sumCounts = counts.reduce((a, b) => a + b, 0);
  if (sumCounts <= 0) {
    throw new Error(`Invalid zero total count for ${cleanCohort} ${periodKey} ${cleanSex}.`);
  }

  // Build cumulative knots: [0, 3000, 4000, ..., 80000, 100000]
  const knots = [{ monthly: 0, cdf: 0 }];
  let cum = 0;
  for (let i = 0; i < HK_GHS_BRACKETS.length - 1; i++) {
    cum += counts[i] / sumCounts;
    const upper = HK_GHS_BRACKETS[i].max + 1;
    knots.push({ monthly: upper, cdf: Math.min(1, cum) });
  }

  const topCount = counts[counts.length - 1];
  const prevCount = counts[counts.length - 2];
  const tailShare = topCount / sumCounts; // S(100,000)

  // Fit Pareto alpha from S(80,000) / S(100,000), clamped to [1.2, 6.0] for numerical stability
  let alpha = 2.2;
  if (topCount > 0 && prevCount > 0) {
    const sPrev = (topCount + prevCount) / sumCounts;
    const rawAlpha = Math.log(sPrev / tailShare) / Math.log(TOP_BRACKET_THRESHOLD / PREV_BRACKET_LOWER);
    if (Number.isFinite(rawAlpha)) {
      alpha = Math.max(1.2, Math.min(6.0, rawAlpha));
    }
  }

  return {
    cohort: cleanCohort,
    period: periodKey,
    sex: cleanSex,
    counts,
    sumCounts: round1(sumCounts),
    publishedTotalThousands: row.total[cleanSex],
    knots,
    tailShare,
    paretoAlpha: alpha,
  };
}

function evaluateMonthlyCdf(monthly, dist) {
  if (monthly <= 0) return { cdf: 0, method: 'boundary-zero' };

  const knots = dist.knots;
  const lastKnot = knots[knots.length - 1]; // monthly === 100,000

  if (monthly <= lastKnot.monthly) {
    for (let i = 1; i < knots.length; i++) {
      const prev = knots[i - 1];
      const curr = knots[i];
      if (monthly <= curr.monthly) {
        const span = curr.monthly - prev.monthly;
        const t = span > 0 ? (monthly - prev.monthly) / span : 0;
        const cdf = prev.cdf + t * (curr.cdf - prev.cdf);
        return { cdf: Math.max(0, Math.min(1, cdf)), method: 'piecewise-linear' };
      }
    }
  }

  // Right tail (>= $100,000): Pareto Type I
  if (dist.tailShare <= 0) {
    return { cdf: 0.999, method: 'pareto-type-1-tail' };
  }
  const survival = dist.tailShare * Math.pow(TOP_BRACKET_THRESHOLD / monthly, dist.paretoAlpha);
  const cdf = Math.min(1 - Number.EPSILON, Math.max(1 - dist.tailShare, 1 - survival));
  return { cdf, method: 'pareto-type-1-tail' };
}

/**
 * Inverse CDF lookup: given a target percentile in [0, 100),
 * returns the corresponding monthly employment earnings in HKD.
 */
export function getHkIncomeForPercentile(percentile, options = {}) {
  const p = Number(percentile);
  if (
    percentile === null ||
    percentile === undefined ||
    percentile === '' ||
    typeof percentile === 'boolean' ||
    !Number.isFinite(p) ||
    p < 0 ||
    p >= 100
  ) {
    throw new RangeError('percentile must be a finite number in [0, 100).');
  }
  if (p === 0) return 0;

  const dist = resolvePeriodDistribution(options);
  const targetCdf = p / 100;
  const knots = dist.knots;
  const lastKnot = knots[knots.length - 1];

  if (targetCdf <= lastKnot.cdf) {
    for (let i = 1; i < knots.length; i++) {
      const prev = knots[i - 1];
      const curr = knots[i];
      if (targetCdf <= curr.cdf) {
        const dc = curr.cdf - prev.cdf;
        const t = dc > 0 ? (targetCdf - prev.cdf) / dc : 0;
        const val = prev.monthly + t * (curr.monthly - prev.monthly);
        return options.round === false ? round2(val) : Math.round(val);
      }
    }
  }

  // Pareto tail inverse: F^{-1}(c) = x0 * (tailShare / (1 - c))^(1 / alpha)
  const survival = Math.max(1e-9, 1 - targetCdf);
  const val = TOP_BRACKET_THRESHOLD * Math.pow(dist.tailShare / survival, 1 / dist.paretoAlpha);
  return options.round === false ? round2(val) : Math.round(val);
}

/**
 * Retrieve official AEHS P25 / P50 / P75 monthly wage calibration anchors (Table 220-23011).
 */
export function getHkAehsBenchmark(year = '2025', sex = HK_INCOME_SEX.BOTH) {
  const cleanYear = String(year || '2025').trim();
  const cleanSex = normalizeHkIncomeSex(sex);
  const row = HK_AEHS_BENCHMARKS[cleanYear];
  if (!row) {
    throw new RangeError(
      `AEHS year "${cleanYear}" not found (${HK_AEHS_YEARS[0]} to ${HK_AEHS_YEARS.at(-1)}).`
    );
  }
  const sexBench = row[cleanSex];
  const primary = sexBench?.all ?? sexBench?.fullTime ?? null;
  return {
    year: cleanYear,
    sex: cleanSex,
    p25: primary?.p25 ?? null,
    p50: primary?.p50 ?? null,
    p75: primary?.p75 ?? null,
    annualP50: primary?.p50 != null ? primary.p50 * 12 : null,
    ...sexBench,
  };
}

/**
 * Calculate Hong Kong employment earnings percentile.
 *
 * @param {object} [input]
 * @param {number} [input.monthlyEarnings] - Monthly earnings in HKD (if inputMode === 'monthly')
 * @param {number} [input.annualEarnings] - Annual earnings in HKD (converted via /12 if inputMode === 'annual')
 * @param {'monthly' | 'annual'} [input.inputMode='monthly']
 * @param {'exclFdh' | 'all'} [input.cohort='exclFdh']
 * @param {string} [input.period='2026 Q1']
 * @param {'both' | 'male' | 'female'} [input.sex='both']
 */
export function calculateHkIncomePercentile(input = {}) {
  const inputMode = input.inputMode === 'annual' ? 'annual' : 'monthly';
  const rawMonthly =
    inputMode === 'annual'
      ? sanitizeNonNeg(input.annualEarnings ?? input.amount ?? input.monthlyEarnings) / 12
      : sanitizeNonNeg(input.monthlyEarnings ?? input.amount);
  const monthlyEarnings = round2(rawMonthly);
  const annualEquivalent = round2(monthlyEarnings * 12);

  const dist = resolvePeriodDistribution({
    cohort: input.cohort ?? HK_INCOME_COHORT.EXCL_FDH,
    period: input.period ?? HK_INCOME_METADATA.defaultPeriod,
    sex: input.sex ?? HK_INCOME_SEX.BOTH,
  });

  const { cdf, method } = evaluateMonthlyCdf(monthlyEarnings, dist);
  const rawPercentile = cdf * 100;
  const percentile =
    monthlyEarnings <= 0
      ? 0
      : round1(Math.min(MAX_DISPLAY_PERCENTILE, Math.max(0, rawPercentile)));
  const topPercent = round1(Math.max(0.1, Math.min(100, 100 - percentile)));

  const milestones = HK_MILESTONE_PERCENTILES.map((p) => {
    const monthly = getHkIncomeForPercentile(p, {
      cohort: dist.cohort,
      period: dist.period,
      sex: dist.sex,
    });
    return {
      percentile: p,
      monthly,
      annualEquivalent: monthly * 12,
    };
  });

  const medianMonthly = milestones.find((m) => m.percentile === 50)?.monthly ?? 0;

  // Match bracket index
  let bracketIndex = 0;
  for (let i = 0; i < HK_GHS_BRACKETS.length; i++) {
    const b = HK_GHS_BRACKETS[i];
    if (monthlyEarnings >= b.min && (b.max === null || monthlyEarnings <= b.max)) {
      bracketIndex = i;
      break;
    }
  }

  return {
    cohort: dist.cohort,
    period: dist.period,
    sex: dist.sex,
    inputMode,
    monthlyEarnings,
    annualEquivalent,
    percentile,
    topPercent,
    rawCdf: Number(cdf.toFixed(6)),
    interpolationMethod: method,
    bracketIndex,
    bracketLabel: HK_GHS_BRACKETS[bracketIndex].label,
    medianMonthly,
    ratioToMedian: medianMonthly > 0 ? round2(monthlyEarnings / medianMonthly) : 0,
    totalEmployedThousands: dist.publishedTotalThousands,
    milestones,
    aehsBenchmark: getHkAehsBenchmark(HK_AEHS_YEARS.at(-1), dist.sex),
    basisNotes: Object.freeze({
      excludesBonusAndDoublePay: true,
      beforeMpf: true,
      annualConversionFormula: 'annual / 12',
    }),
  };
}
