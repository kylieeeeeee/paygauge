// src/lib/au/income-percentile.js
// Pure calculation engine for Australian National Income Percentile (全國收入百分位).
//
// Mathematical Methodology:
// 1. Bounded brackets ($0 to $260,000/yr — 50 contiguous $100/wk = $5,200/yr ABS 6337.0 bins):
//    Uses piecewise-linear CDF interpolation between exact empirical cumulative knots
//    F_i = cumulativeCount_i / totalEmployees:
//      F(x) = F_{i-1} + ((x - L_i) / (U_i - L_i)) * (F_i - F_{i-1})   for x in [L_i, U_i)
//    Because every ABS bracket has strictly positive employee count (count_i > 0),
//    F(x) is strictly increasing, exact at all 51 bracket boundaries, and has an exact
//    closed-form inverse F^{-1}(p).
//
// 1b. Official Median (P50) Knot Anchoring:
//    For the unique bounded bracket [L, U] spanning 50% (F_L < 0.5 < F_U), when the
//    official ABS Table 1 median M (annualised: $74,100 for all employees, $90,532 for
//    full-time employees) lies strictly inside the open interval (L, U), that bracket is
//    split into two continuous linear segments anchored at (M, 50%):
//      - Lower segment [L, M]: F(x) = F_L + ((x - L) / (M - L)) * (0.5 - F_L)
//      - Upper segment [M, U]: F(x) = 0.5 + ((x - M) / (U - M)) * (F_U - 0.5)
//    The inverse lookup `getIncomeForPercentile` applies the exact matching two-segment
//    inverse so forward and inverse lookups are exact inverses across [F_L, F_U] and
//    P50 matches the official ABS Table 1 median exactly. If a future dataset ever has
//    M outside (L, U), interpolation safely falls back to single-segment linear.
//
// 2. Top open-ended bracket ($260,000+/yr, i.e., "$5,000 and over" per week):
//    Uses a Pareto Type I right-tail distribution anchored seamlessly at the official
//    boundary knot (x_0 = $260,000, S(x_0) = p_tail = count_50 / totalEmployees):
//      F(x) = 1 - p_tail * (x_0 / x)^alpha   for x >= x_0
//    where the tail exponent `alpha` is estimated via log-log OLS on the empirical ABS
//    upper-decile survival curve ($3,000/wk to $5,000/wk, 21 knots; alpha ≈ 2.95, R^2 > 0.97).
//    Properties:
//      - Continuous at x_0: F(x_0) = 1 - p_tail = F_49 (zero seam discontinuity)
//      - Strictly increasing for all x >= x_0 with lim_{x -> inf} F(x) = 1 (never exceeds 100%)
//      - Exact analytical inverse: F^{-1}(p) = x_0 * (p_tail / (1 - p))^(1 / alpha)

import {
  AU_INCOME_BRACKETS,
  AU_INCOME_COHORTS,
  AU_INCOME_METADATA,
} from './income-distribution-data.js';

export {
  AU_INCOME_METADATA,
  AU_INCOME_COHORTS,
  AU_INCOME_BRACKETS,
};

export const INCOME_COHORTS = Object.freeze({
  ALL: 'all',
  FULL_TIME: 'fullTime',
});

export const MILESTONE_PERCENTILES = Object.freeze([10, 25, 50, 75, 90, 95, 99]);

const WEEKS_PER_YEAR = AU_INCOME_METADATA.weeksPerYear;
const PARETO_CURVE_TAIL_BINS = 20; // 20 x $5,200 bins = $260,000 -> $364,000 (beyond P99)

function round2(n) {
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function round4(n) {
  const r = Math.round((n + Number.EPSILON) * 10000) / 10000;
  return r === 0 ? 0 : r;
}

function formatAnnualRangeLabel(min, max) {
  const fmtMin = '$' + min.toLocaleString('en-AU');
  if (max === null) return `${fmtMin}+`;
  const fmtMax = '$' + (max - 1).toLocaleString('en-AU');
  return `${fmtMin} - ${fmtMax}`;
}

function resolveCohort(cohortName = INCOME_COHORTS.ALL) {
  const cohort = AU_INCOME_COHORTS[cohortName];
  if (!cohort) {
    throw new RangeError(
      `Unsupported cohort "${cohortName}". Expected one of: ${Object.keys(AU_INCOME_COHORTS).join(', ')}.`
    );
  }
  return cohort;
}

function validateAnnualIncome(annualIncome) {
  const val = Number(annualIncome);
  if (
    annualIncome === null ||
    annualIncome === undefined ||
    annualIncome === '' ||
    typeof annualIncome === 'boolean' ||
    !Number.isFinite(val) ||
    val < 0
  ) {
    throw new RangeError('annualIncome must be a finite non-negative number.');
  }
  return val === 0 ? 0 : val;
}

/**
 * Resolve the official ABS Table 1 median anchor M for a bounded bracket [L, U]
 * spanning 50% (startCdf < 0.5 < endCdf). Returns M if L < M < U, otherwise null
 * (triggering safe fallback to single-segment linear interpolation).
 */
function getMedianAnchorAnnual(bracket, startCdf, endCdf, cohort) {
  if (bracket.annualMax === null) return null;
  if (!(startCdf < 0.5 && endCdf > 0.5)) return null;
  const medianAnnual = cohort.officialMedianAnnual;
  if (
    Number.isFinite(medianAnnual) &&
    medianAnnual > bracket.annualMin &&
    medianAnnual < bracket.annualMax
  ) {
    return medianAnnual;
  }
  return null;
}

function evaluateCdfFraction(annualIncome, cohort) {
  if (annualIncome <= 0) {
    return {
      cdf: 0,
      bracket: cohort.brackets[0],
      interpolationMethod: 'boundary-zero',
      isMedianAnchored: false,
    };
  }

  const total = cohort.totalEmployees;
  const brackets = cohort.brackets;
  let prevCum = 0;

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];

    if (b.annualMax !== null) {
      if (annualIncome < b.annualMax) {
        const startCdf = prevCum / total;
        const endCdf = b.cumulativeCount / total;
        const anchor = getMedianAnchorAnnual(b, startCdf, endCdf, cohort);

        if (anchor !== null) {
          let cdf;
          if (annualIncome <= anchor) {
            const t = (annualIncome - b.annualMin) / (anchor - b.annualMin);
            cdf = startCdf + t * (0.5 - startCdf);
          } else {
            const t = (annualIncome - anchor) / (b.annualMax - anchor);
            cdf = 0.5 + t * (endCdf - 0.5);
          }
          return {
            cdf,
            bracket: b,
            interpolationMethod: 'median-anchored-piecewise-linear',
            isMedianAnchored: true,
          };
        }

        const width = b.annualMax - b.annualMin;
        const t = (annualIncome - b.annualMin) / width;
        return {
          cdf: startCdf + t * (endCdf - startCdf),
          bracket: b,
          interpolationMethod: 'piecewise-linear',
          isMedianAnchored: false,
        };
      }
      prevCum = b.cumulativeCount;
    } else {
      // Open-ended Pareto Type I right tail: F(x) = 1 - p_tail * (x_0 / x)^alpha
      const x0 = b.annualMin;
      const tailShare = b.count / total;
      const alpha = cohort.paretoTail.alpha;
      const survival = tailShare * Math.pow(x0 / annualIncome, alpha);
      const cdf = Math.min(1 - Number.EPSILON, Math.max(1 - tailShare, 1 - survival));
      return {
        cdf,
        bracket: b,
        interpolationMethod: 'pareto-type-1-tail',
        isMedianAnchored: false,
      };
    }
  }

  // Unreachable for valid datasets ending in an open-ended bracket
  return {
    cdf: 1 - Number.EPSILON,
    bracket: brackets[brackets.length - 1],
    interpolationMethod: 'pareto-type-1-tail',
    isMedianAnchored: false,
  };
}

/**
 * Inverse CDF lookup: given a target percentile in [0, 100), return the
 * corresponding required annual income in AUD.
 *
 * Uses the exact analytical inverse of the piecewise-linear CDF on bounded
 * brackets (including the two-segment ABS Table 1 median-anchored bracket
 * spanning 50%) and the Pareto Type I quantile function in the open-ended tail.
 *
 * @param {number} percentile Target percentile in [0, 100) (e.g. 50, 90, 99).
 * @param {object} [options]
 * @param {'all' | 'fullTime'} [options.cohort='all']
 * @param {boolean} [options.round=true] Round returned annual income to 2 decimal places.
 * @returns {number} Required annual income in AUD.
 */
export function getIncomeForPercentile(percentile, options = {}) {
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
    throw new RangeError('percentile must be a finite number in the half-open interval [0, 100).');
  }

  const cohort = resolveCohort(options.cohort ?? INCOME_COHORTS.ALL);
  if (pInput === 0) return 0;

  const targetCdf = pInput / 100;
  const total = cohort.totalEmployees;
  const brackets = cohort.brackets;
  let prevCum = 0;
  let exactAnnual = 0;

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    const startCdf = prevCum / total;
    const endCdf = b.cumulativeCount / total;

    if (b.annualMax !== null) {
      if (targetCdf <= endCdf) {
        const anchor = getMedianAnchorAnnual(b, startCdf, endCdf, cohort);
        if (anchor !== null) {
          if (targetCdf <= 0.5) {
            const frac = (targetCdf - startCdf) / (0.5 - startCdf);
            exactAnnual = b.annualMin + frac * (anchor - b.annualMin);
          } else {
            const frac = (targetCdf - 0.5) / (endCdf - 0.5);
            exactAnnual = anchor + frac * (b.annualMax - anchor);
          }
        } else {
          const span = endCdf - startCdf;
          const frac = span > 0 ? (targetCdf - startCdf) / span : 0;
          exactAnnual = b.annualMin + frac * (b.annualMax - b.annualMin);
        }
        break;
      }
      prevCum = b.cumulativeCount;
    } else {
      // Exact Pareto Type I inverse: x = x_0 * (p_tail / (1 - p))^(1 / alpha)
      const x0 = b.annualMin;
      const tailShare = b.count / total;
      const alpha = cohort.paretoTail.alpha;
      const survival = 1 - targetCdf;
      exactAnnual = x0 * Math.pow(tailShare / survival, 1 / alpha);
      break;
    }
  }

  return options.round === false ? exactAnnual : round2(exactAnnual);
}

const milestonesCache = new Map();

/**
 * Compute key income milestones (P10, P25, P50, P75, P90, P95, P99) for a cohort.
 */
export function getIncomeMilestones(options = {}) {
  const cohortName = options.cohort ?? INCOME_COHORTS.ALL;
  resolveCohort(cohortName);

  if (milestonesCache.has(cohortName)) {
    return milestonesCache.get(cohortName);
  }

  const cohort = AU_INCOME_COHORTS[cohortName];
  const tailThresholdAnnual = cohort.paretoTail.thresholdAnnual;
  const out = {};

  for (const p of MILESTONE_PERCENTILES) {
    const annualIncome = getIncomeForPercentile(p, { cohort: cohortName, round: true });
    const evalInfo = evaluateCdfFraction(annualIncome, cohort);
    out[`p${p}`] = Object.freeze({
      percentile: p,
      annualIncome,
      annualRounded: Math.round(annualIncome),
      weeklyIncome: round2(annualIncome / WEEKS_PER_YEAR),
      isMedianAnchored: evalInfo.isMedianAnchored,
      isTailExtrapolated: annualIncome >= tailThresholdAnnual,
      interpolationMethod: evalInfo.interpolationMethod,
    });
  }

  const frozen = Object.freeze(out);
  milestonesCache.set(cohortName, frozen);
  return frozen;
}

const curveCache = new Map();

/**
 * Build a pure numeric normalized distribution curve array suitable for charting
 * (not coupled to any chart library).
 *
 * Includes all 50 empirical $5,200/yr ABS brackets plus 20 uniform-width Pareto
 * tail continuation bins ($260,000 -> $364,000) so the density curve tapers smoothly.
 */
export function getNormalizedDistributionCurve(options = {}) {
  const cohortName = options.cohort ?? INCOME_COHORTS.ALL;
  const cohort = resolveCohort(cohortName);

  if (curveCache.has(cohortName)) {
    return curveCache.get(cohortName);
  }

  const total = cohort.totalEmployees;
  const bounded = cohort.brackets.filter((b) => b.annualMax !== null);
  const openBracket = cohort.brackets[cohort.brackets.length - 1];
  const binWidth = bounded[0].annualMax - bounded[0].annualMin; // $5,200/yr ($100/wk)

  // Empirical bounded bins
  const rawBins = bounded.map((b) => {
    const midpoint = (b.annualMin + b.annualMax) / 2;
    const midCumPct = evaluateCdfFraction(midpoint, cohort).cdf * 100;
    return {
      annualIncome: midpoint,
      annualMin: b.annualMin,
      annualMax: b.annualMax,
      weeklyIncome: midpoint / WEEKS_PER_YEAR,
      count: b.count,
      sharePct: (b.count / total) * 100,
      cumulativePct: midCumPct,
      isOpenTail: false,
    };
  });

  // Pareto tail continuation bins with matching uniform $5,200/yr bin width
  const x0 = openBracket.annualMin;
  const tailShare = openBracket.count / total;
  const alpha = cohort.paretoTail.alpha;

  for (let k = 0; k < PARETO_CURVE_TAIL_BINS; k++) {
    const a = x0 + k * binWidth;
    const b = a + binWidth;
    const mid = (a + b) / 2;
    const survA = tailShare * Math.pow(x0 / a, alpha);
    const survB = tailShare * Math.pow(x0 / b, alpha);
    const binShare = survA - survB;
    const midCumPct = (1 - tailShare * Math.pow(x0 / mid, alpha)) * 100;
    rawBins.push({
      annualIncome: mid,
      annualMin: a,
      annualMax: b,
      weeklyIncome: mid / WEEKS_PER_YEAR,
      count: Math.round(binShare * total),
      sharePct: binShare * 100,
      cumulativePct: midCumPct,
      isOpenTail: true,
    });
  }

  const maxCount = Math.max(...rawBins.map((pt) => pt.count));

  // 3-point binomial smoothing [0.25, 0.5, 0.25] to dampen ABS round-salary reporting spikes
  const smoothedCounts = rawBins.map((pt, i) => {
    const prev = i > 0 ? rawBins[i - 1].count : pt.count;
    const next = i < rawBins.length - 1 ? rawBins[i + 1].count : pt.count;
    return 0.25 * prev + 0.5 * pt.count + 0.25 * next;
  });
  const maxSmoothed = Math.max(...smoothedCounts);

  const curve = Object.freeze(
    rawBins.map((pt, i) =>
      Object.freeze({
        annualIncome: pt.annualIncome,
        annualMin: pt.annualMin,
        annualMax: pt.annualMax,
        weeklyIncome: pt.weeklyIncome,
        count: pt.count,
        sharePct: round4(pt.sharePct),
        cumulativePct: round4(pt.cumulativePct),
        density: maxCount > 0 ? round4(pt.count / maxCount) : 0,
        smoothedDensity: maxSmoothed > 0 ? round4(smoothedCounts[i] / maxSmoothed) : 0,
        isOpenTail: pt.isOpenTail,
      })
    )
  );

  curveCache.set(cohortName, curve);
  return curve;
}

function buildComparison(annualIncome, officialAnnual, officialWeekly) {
  const difference = round2(annualIncome - officialAnnual);
  const multiple = officialAnnual > 0 ? round4(annualIncome / officialAnnual) : 0;
  const differencePct = officialAnnual > 0 ? round2(((annualIncome - officialAnnual) / officialAnnual) * 100) : 0;
  return Object.freeze({
    officialAnnual,
    officialWeekly,
    difference,
    differencePct,
    multiple,
  });
}

/**
 * Calculate an individual's income percentile among Australian employees.
 *
 * @param {number} annualIncome Gross annual salary / earnings in AUD (>= 0).
 * @param {object} [options]
 * @param {'all' | 'fullTime'} [options.cohort='all']
 *   Compare against all Australian employees (`'all'`) or full-time employees (`'fullTime'`).
 */
export function calculateIncomePercentile(annualIncome, options = {}) {
  const income = validateAnnualIncome(annualIncome);
  const cohortName = options.cohort ?? INCOME_COHORTS.ALL;
  const cohort = resolveCohort(cohortName);

  const { cdf, bracket, interpolationMethod, isMedianAnchored } = evaluateCdfFraction(
    income,
    cohort
  );
  const exactPercentile = cdf * 100;
  const exactTopPercent = 100 - exactPercentile;

  // Clamp display-rounded percentile below 100% for any finite positive income
  // so extreme high incomes never falsely display as 100.00% / Top 0.00%.
  let percentile;
  if (income === 0) {
    percentile = 0;
  } else {
    percentile = Math.min(99.99, Math.max(0, round2(exactPercentile)));
  }
  const topPercent = income === 0 ? 100 : round2(100 - percentile);

  const estimatedBelowCount = Math.round(cdf * cohort.totalEmployees);
  const estimatedAboveCount = Math.max(0, cohort.totalEmployees - estimatedBelowCount);

  return Object.freeze({
    annualIncome: income,
    weeklyIncome: round2(income / WEEKS_PER_YEAR),
    cohort: cohortName,
    surveyPeriod: AU_INCOME_METADATA.surveyPeriod,
    applicableFinancialYear: AU_INCOME_METADATA.applicableFinancialYear,
    totalEmployees: cohort.totalEmployees,
    percentile,
    topPercent,
    exactPercentile,
    exactTopPercent,
    estimatedBelowCount,
    estimatedAboveCount,
    interpolationMethod,
    bracket: Object.freeze({
      index: bracket.index,
      weeklyLabel: bracket.weeklyLabel,
      annualLabel: formatAnnualRangeLabel(bracket.annualMin, bracket.annualMax),
      weeklyMin: bracket.weeklyMin,
      weeklyMax: bracket.weeklyMax,
      annualMin: bracket.annualMin,
      annualMax: bracket.annualMax,
      count: bracket.count,
      bracketPct: round2(bracket.bracketPct),
      cumulativePct: round2(bracket.cumulativePct),
      isOpenEnded: bracket.annualMax === null,
      isMedianAnchored,
      medianAnchorAnnual: isMedianAnchored ? cohort.officialMedianAnnual : null,
      medianAnchorWeekly: isMedianAnchored ? cohort.officialMedianWeekly : null,
    }),
    vsMedian: buildComparison(income, cohort.officialMedianAnnual, cohort.officialMedianWeekly),
    vsMean: buildComparison(income, cohort.officialMeanAnnual, cohort.officialMeanWeekly),
    benchmarks: AU_INCOME_METADATA.benchmarks,
    milestones: getIncomeMilestones({ cohort: cohortName }),
    distributionCurve: getNormalizedDistributionCurve({ cohort: cohortName }),
    source: AU_INCOME_METADATA,
  });
}
