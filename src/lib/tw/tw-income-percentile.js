// src/lib/tw/tw-income-percentile.js
// Pure calculation engine for Taiwan National Employee Earnings Percentile (全國受僱員工薪資百分位).
//
// Mathematical Methodology:
// 1. Below D1 (0 < x < D1):
//    Smooth convex power ramp reflecting realistic low-density near NT$0:
//      F(x) = 0.10 * (x / D1)^beta   with beta = 1.5
//    Exact analytical inverse:
//      F^{-1}(p) = D1 * (p / 0.10)^(1 / beta)   for p in [0, 0.10]
//    Continuous at x = 0 (F = 0) and x = D1 (F = 0.10), strictly increasing.
//
// 2. Interior empirical knots (D1 <= x <= D9):
//    Piecewise-linear CDF interpolation across all 11 official DGBAS quantile knots
//    (D1, D2, Q1, D3, D4, D5/Median, D6, D7, Q3, D8, D9):
//      F(x) = F_{i-1} + ((x - x_{i-1}) / (x_i - x_{i-1})) * (F_i - F_{i-1})
//    Exact at every official decile and quartile (P10, P20, P25, P30, P40, P50, P60, P70, P75, P80, P90),
//    strictly increasing, and has an exact closed-form inverse F^{-1}(p).
//
// 3. Upper right tail (x > D9, top 10%):
//    Pareto Type I survival distribution seamlessly anchored at (x_0 = D9, S(x_0) = 0.10):
//      F(x) = 1 - 0.10 * (D9 / x)^alpha   for x >= D9
//    where alpha = ln(0.20 / 0.10) / ln(D9 / D8) = ln(2) / ln(D9 / D8):
//      - `all`: alpha ≈ 2.127811 (D8 = 992,000, D9 = 1,374,000)
//      - `domesticFullTime`: alpha ≈ 2.267617 (D8 = 1,060,000, D9 = 1,439,000)
//    Properties:
//      - Zero seam discontinuity at D9: F(D9) = 0.90
//      - Strictly increasing for all x >= D9 with lim_{x -> inf} F(x) = 1
//      - Display percentile strictly capped at 99.9% (topPercent >= 0.1%)
//      - Exact analytical inverse: F^{-1}(p) = D9 * (0.10 / (1 - p))^(1 / alpha)

import {
  TW_INCOME_COHORTS,
  TW_INCOME_METADATA,
} from './tw-income-distribution-data.js';

export {
  TW_INCOME_COHORTS,
  TW_INCOME_METADATA,
};

export const TW_INCOME_BASIS = Object.freeze({
  ALL: 'all',
  DOMESTIC_FULL_TIME: 'domesticFullTime',
});

export const TW_MILESTONE_PERCENTILES = Object.freeze([10, 25, 50, 75, 90, 95, 99]);

const MAX_DISPLAY_PERCENTILE = 99.9;
const CURVE_BIN_WIDTH = 50000; // NT$50,000 bins (0 -> NT$3,000,000 = 60 uniform bins)
const CURVE_BIN_COUNT = 60;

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

function round4(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 10000) / 10000;
  return r === 0 ? 0 : r;
}

function resolveBasis(basis = TW_INCOME_BASIS.ALL) {
  const key =
    basis === 'domestic_full_time' || basis === 'fullTime'
      ? TW_INCOME_BASIS.DOMESTIC_FULL_TIME
      : basis;
  const cohort = TW_INCOME_COHORTS[key];
  if (!cohort) {
    throw new RangeError(
      `Unsupported Taiwan income basis "${basis}". Expected one of: ${Object.keys(TW_INCOME_COHORTS).join(', ')}.`
    );
  }
  return cohort;
}

function sanitizeAnnualSalary(annualSalary) {
  if (
    annualSalary === null ||
    annualSalary === undefined ||
    annualSalary === '' ||
    typeof annualSalary === 'boolean'
  ) {
    return 0;
  }
  const num = Number(annualSalary);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num;
}

function evaluateCdf(annualSalary, cohort) {
  if (annualSalary <= 0) {
    return { cdf: 0, method: 'boundary-zero' };
  }

  const knots = cohort.knots;
  const first = knots[0]; // D1 (10%)
  if (annualSalary < first.annual) {
    const beta = cohort.lowerTailPowerBeta;
    const cdf = (first.percentile / 100) * Math.pow(annualSalary / first.annual, beta);
    return { cdf, method: 'lower-power-ramp' };
  }

  for (let i = 1; i < knots.length; i++) {
    const prev = knots[i - 1];
    const curr = knots[i];
    if (annualSalary <= curr.annual) {
      const t = (annualSalary - prev.annual) / (curr.annual - prev.annual);
      const cdf = (prev.percentile + t * (curr.percentile - prev.percentile)) / 100;
      return { cdf, method: 'piecewise-linear' };
    }
  }

  // Right tail above D9: Pareto Type I
  const { thresholdAnnual: x0, tailShare, alpha } = cohort.paretoTail;
  const survival = tailShare * Math.pow(x0 / annualSalary, alpha);
  const cdf = Math.min(1 - Number.EPSILON, Math.max(1 - tailShare, 1 - survival));
  return { cdf, method: 'pareto-type-1-tail' };
}

/**
 * Inverse CDF lookup (反查函式): given a target percentile in [0, 100),
 * returns the corresponding annual total earnings in TWD.
 *
 * @param {number} percentile - Target percentile in [0, 100) (e.g. 10, 25, 50, 90, 99).
 * @param {'all' | 'domesticFullTime' | { basis?: string, round?: boolean }} [basisOrOptions='all']
 * @returns {number} Required annual total earnings in TWD.
 */
export function getTwIncomeForPercentile(percentile, basisOrOptions = TW_INCOME_BASIS.ALL) {
  const pInput = Number(percentile);
  if (
    percentile === null ||
    percentile === undefined ||
    percentile === '' ||
    typeof percentile === 'boolean' ||
    !Number.isFinite(pInput) ||
    pInput < 0 ||
    pInput >= 100
  ) {
    throw new RangeError('percentile must be a finite number in [0, 100).');
  }

  const options =
    typeof basisOrOptions === 'string'
      ? { basis: basisOrOptions }
      : (basisOrOptions ?? {});
  const cohort = resolveBasis(options.basis ?? TW_INCOME_BASIS.ALL);

  if (pInput === 0) return 0;

  const targetCdf = pInput / 100;
  const knots = cohort.knots;
  const first = knots[0]; // D1 (10%)
  let exactAnnual = 0;

  if (targetCdf <= first.percentile / 100) {
    const beta = cohort.lowerTailPowerBeta;
    exactAnnual = first.annual * Math.pow(targetCdf / (first.percentile / 100), 1 / beta);
  } else {
    const last = knots[knots.length - 1]; // D9 (90%)
    if (targetCdf <= last.percentile / 100) {
      for (let i = 1; i < knots.length; i++) {
        const prev = knots[i - 1];
        const curr = knots[i];
        const pPrev = prev.percentile / 100;
        const pCurr = curr.percentile / 100;
        if (targetCdf <= pCurr) {
          const frac = (targetCdf - pPrev) / (pCurr - pPrev);
          exactAnnual = prev.annual + frac * (curr.annual - prev.annual);
          break;
        }
      }
    } else {
      // Exact Pareto Type I inverse: x = D9 * (0.10 / (1 - p))^(1 / alpha)
      const { thresholdAnnual: x0, tailShare, alpha } = cohort.paretoTail;
      const survival = 1 - targetCdf;
      exactAnnual = x0 * Math.pow(tailShare / survival, 1 / alpha);
    }
  }

  return options.round === false ? exactAnnual : Math.round(exactAnnual);
}

const milestonesCache = new Map();

/**
 * Compute key annual earnings milestones (P10, P25, P50, P75, P90, P95, P99) for a basis.
 */
export function getTwIncomeMilestones(basis = TW_INCOME_BASIS.ALL) {
  const cohort = resolveBasis(basis);
  if (milestonesCache.has(cohort.id)) {
    return milestonesCache.get(cohort.id);
  }

  const out = {};
  for (const p of TW_MILESTONE_PERCENTILES) {
    const annualIncome = getTwIncomeForPercentile(p, { basis: cohort.id, round: true });
    const evalInfo = evaluateCdf(annualIncome, cohort);
    out[`p${p}`] = Object.freeze({
      percentile: p,
      annualIncome,
      monthlyEquivalent: Math.round(annualIncome / 12),
      isOfficialKnot: p <= 90,
      isTailExtrapolated: p > 90,
      interpolationMethod: evalInfo.method,
    });
  }

  const frozen = Object.freeze(out);
  milestonesCache.set(cohort.id, frozen);
  return frozen;
}

const curveCache = new Map();

/**
 * Build a pure numeric normalized distribution curve array (60 uniform NT$50,000 bins
 * from NT$0 to NT$3,000,000) for rendering SVG distribution charts without external libraries.
 */
export function getTwNormalizedDistributionCurve(basis = TW_INCOME_BASIS.ALL) {
  const cohort = resolveBasis(basis);
  if (curveCache.has(cohort.id)) {
    return curveCache.get(cohort.id);
  }

  const rawBins = [];
  for (let i = 0; i < CURVE_BIN_COUNT; i++) {
    const annualMin = i * CURVE_BIN_WIDTH;
    const annualMax = annualMin + CURVE_BIN_WIDTH;
    const annualIncome = (annualMin + annualMax) / 2;
    const cdfLow = evaluateCdf(annualMin, cohort).cdf;
    const cdfHigh = evaluateCdf(annualMax, cohort).cdf;
    const cdfMid = evaluateCdf(annualIncome, cohort).cdf;
    const sharePct = Math.max(0, (cdfHigh - cdfLow) * 100);
    rawBins.push({
      annualIncome,
      annualMin,
      annualMax,
      sharePct,
      cumulativePct: cdfMid * 100,
      isOpenTail: annualMin >= cohort.paretoTail.thresholdAnnual,
    });
  }

  const maxShare = Math.max(...rawBins.map((b) => b.sharePct));
  const smoothedShares = rawBins.map((b, i) => {
    const prev = i > 0 ? rawBins[i - 1].sharePct : b.sharePct;
    const next = i < rawBins.length - 1 ? rawBins[i + 1].sharePct : b.sharePct;
    return 0.25 * prev + 0.5 * b.sharePct + 0.25 * next;
  });
  const maxSmoothed = Math.max(...smoothedShares);

  const curve = Object.freeze(
    rawBins.map((b, i) =>
      Object.freeze({
        annualIncome: b.annualIncome,
        annualMin: b.annualMin,
        annualMax: b.annualMax,
        sharePct: round4(b.sharePct),
        cumulativePct: round4(b.cumulativePct),
        density: maxShare > 0 ? round4(b.sharePct / maxShare) : 0,
        smoothedDensity: maxSmoothed > 0 ? round4(smoothedShares[i] / maxSmoothed) : 0,
        isOpenTail: b.isOpenTail,
      })
    )
  );

  curveCache.set(cohort.id, curve);
  return curve;
}

function buildComparison(annualSalary, officialAnnual) {
  const difference = Math.round(annualSalary - officialAnnual);
  const multiple = officialAnnual > 0 ? round4(annualSalary / officialAnnual) : 0;
  const differencePct =
    officialAnnual > 0 ? round2(((annualSalary - officialAnnual) / officialAnnual) * 100) : 0;
  return Object.freeze({
    officialAnnual,
    difference,
    differencePct,
    multiple,
  });
}

/**
 * Calculate an individual's annual total earnings percentile among Taiwan industrial
 * and services employees (工業及服務業受僱員工).
 *
 * Boundary guards:
 * - `annualSalary <= 0` (or non-finite): safely returns `0%` without throwing.
 * - Extreme high salaries (e.g. NT$50,000,000): `percentile` is strictly capped at `99.9%`
 *   while `exactPercentile` remains strictly monotonically increasing below `100%`.
 *
 * @param {number} annualSalary - Gross annual total earnings in TWD.
 * @param {'all' | 'domesticFullTime'} [basis='all'] - Official DGBAS employee cohort.
 */
export function calculateTwIncomePercentile(annualSalary, basis = TW_INCOME_BASIS.ALL) {
  const income = sanitizeAnnualSalary(annualSalary);
  const cohort = resolveBasis(basis);

  const { cdf, method } = evaluateCdf(income, cohort);
  const exactPercentile = cdf * 100;
  const exactTopPercent = 100 - exactPercentile;

  let percentile;
  if (income === 0) {
    percentile = 0;
  } else {
    percentile = Math.min(MAX_DISPLAY_PERCENTILE, Math.max(0, round1(exactPercentile)));
  }
  const topPercent = income === 0 ? 100 : round1(100 - percentile);

  return Object.freeze({
    annualSalary: income,
    monthlyEquivalent: Math.round(income / 12),
    isZeroIncome: income === 0,
    basis: cohort.id,
    cohortNameZh: cohort.nameZh,
    cohortNameEn: cohort.nameEn,
    populationType: TW_INCOME_METADATA.populationType,
    populationTypeZh: TW_INCOME_METADATA.populationTypeZh,
    surveyYear: TW_INCOME_METADATA.surveyYear,
    surveyRocYear: TW_INCOME_METADATA.surveyRocYear,
    percentile,
    topPercent,
    exactPercentile,
    exactTopPercent,
    isCappedAtMax: income > 0 && exactPercentile >= MAX_DISPLAY_PERCENTILE,
    interpolationMethod: method,
    vsMedian: buildComparison(income, cohort.officialMedianAnnual),
    vsMean: buildComparison(income, cohort.officialMeanAnnual),
    officialDeciles: cohort.deciles,
    officialQuartiles: cohort.quartiles,
    milestones: getTwIncomeMilestones(cohort.id),
    distributionCurve: getTwNormalizedDistributionCurve(cohort.id),
    source: TW_INCOME_METADATA,
  });
}
