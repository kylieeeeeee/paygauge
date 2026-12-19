// src/lib/tw/tw-cpi.js
// Taiwan CPI inflation & real-wage purchasing-power calculation engine.
// Built on official DGBAS (行政院主計總處) Consumer Price Index (總指數, 2021 = 100)
// extracted into ./tw-cpi-data.js.

import {
  TW_CPI_ANNUAL,
  TW_CPI_METADATA,
  TW_CPI_MONTHLY,
  TW_CPI_MONTHS,
  TW_CPI_YEARS,
} from './tw-cpi-data.js';

export {
  TW_CPI_ANNUAL,
  TW_CPI_METADATA,
  TW_CPI_MONTHLY,
  TW_CPI_MONTHS,
  TW_CPI_YEARS,
};

const ROC_OFFSET = 1911;

function round2(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function roundTo(n, decimals) {
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** decimals;
  const r = Math.round((n + Number.EPSILON) * factor) / factor;
  return r === 0 ? 0 : r;
}

function sanitizeNonNegativeAmount(value) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    typeof value === 'boolean'
  ) {
    return 0;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return num;
}

function lookupCalendarYear(year) {
  const key = String(year);
  const cpi = TW_CPI_ANNUAL[key];
  if (cpi === undefined) {
    throw new RangeError(
      `Calendar year "${key}" is outside available complete annual DGBAS CPI data (${TW_CPI_METADATA.firstFullYear} to ${TW_CPI_METADATA.latestFullYear}).`
    );
  }
  return Object.freeze({
    key,
    type: 'year',
    label: key,
    rocYear: year - ROC_OFFSET,
    year,
    month: null,
    cpi,
    // Midpoint of calendar year = year + 0.5
    midpoint: year + 0.5,
  });
}

function lookupMonth(year, month) {
  const mm = String(month).padStart(2, '0');
  const key = `${year}-${mm}`;
  const cpi = TW_CPI_MONTHLY[key];
  if (cpi === undefined) {
    throw new RangeError(
      `Month "${key}" is outside available DGBAS CPI data (${TW_CPI_METADATA.firstMonth} to ${TW_CPI_METADATA.latestMonth}).`
    );
  }
  return Object.freeze({
    key,
    type: 'month',
    label: key,
    rocYear: year - ROC_OFFSET,
    year,
    month,
    cpi,
    // Midpoint of month within calendar year: Jan = +0.5/12, ..., Dec = +11.5/12
    midpoint: year + (month - 0.5) / 12,
  });
}

/**
 * Resolve a calendar year or year-month specification into a canonical Taiwan CPI period descriptor.
 *
 * Supported formats:
 * - `'latest'` / `'latest-month'` -> latest available DGBAS month (e.g. `'2026-11'`)
 * - `'latest-year'` -> latest complete calendar year (e.g. `'2025'`)
 * - Calendar year: `2000`, `'2000'`, `'89年'`, `'民國89年'`
 * - Year-month: `'2026-11'`, `'2026/11'`, `'2026-1'`, `'115年11月'`, `'民國115年11月'`, `{ year: 2026, month: 11 }`
 *
 * @param {string | number | { year: number, month?: number | null }} period
 */
export function resolveTwCpiPeriod(period) {
  if (period === null || period === undefined || period === '') {
    throw new RangeError('CPI period is required.');
  }

  if (typeof period === 'object') {
    const year = Number(period.year);
    if (!Number.isInteger(year)) {
      throw new RangeError(`Invalid period object: ${JSON.stringify(period)}`);
    }
    if (period.month === null || period.month === undefined) {
      return lookupCalendarYear(year);
    }
    const month = Number(period.month);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new RangeError(`Invalid month in period object: ${JSON.stringify(period)}`);
    }
    return lookupMonth(year, month);
  }

  if (typeof period === 'number') {
    if (!Number.isInteger(period)) {
      throw new RangeError(`Calendar year must be an integer (received: ${period}).`);
    }
    // Accept ROC year 70..199 or Western year >= 1912
    const westYear = period >= 1 && period < 1000 ? period + ROC_OFFSET : period;
    return lookupCalendarYear(westYear);
  }

  const raw = String(period).trim();
  const lower = raw.toLowerCase();

  if (lower === 'latest' || lower === 'latest-month') {
    return resolveTwCpiPeriod(TW_CPI_METADATA.latestMonth);
  }
  if (lower === 'latest-year') {
    return lookupCalendarYear(TW_CPI_METADATA.latestFullYear);
  }

  // 'YYYY-MM' or 'YYYY/MM' or 'YYYY-M'
  let match = /^(\d{4})[-/](\d{1,2})$/.exec(raw);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) {
      throw new RangeError(`Invalid month "${month}" in period "${raw}".`);
    }
    return lookupMonth(year, month);
  }

  // ROC year-month: '115年11月' or '民國115年11月'
  match = /^(?:民國)?\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月$/.exec(raw);
  if (match) {
    const year = Number(match[1]) + ROC_OFFSET;
    const month = Number(match[2]);
    if (month < 1 || month > 12) {
      throw new RangeError(`Invalid month "${month}" in period "${raw}".`);
    }
    return lookupMonth(year, month);
  }

  // ROC year: '110年' or '民國110年'
  match = /^(?:民國)?\s*(\d{2,3})\s*年$/.exec(raw);
  if (match) {
    return lookupCalendarYear(Number(match[1]) + ROC_OFFSET);
  }

  // Western year: '2025'
  match = /^(\d{4})$/.exec(raw);
  if (match) {
    return lookupCalendarYear(Number(match[1]));
  }

  throw new RangeError(`Unrecognized Taiwan CPI period format: "${period}".`);
}

/**
 * Safely check whether a period resolves within the available DGBAS CPI dataset.
 */
export function isValidTwCpiPeriod(period) {
  try {
    resolveTwCpiPeriod(period);
    return true;
  } catch {
    return false;
  }
}

function tryShiftPeriodByYears(periodDescriptor, deltaYears) {
  try {
    if (periodDescriptor.type === 'month') {
      return lookupMonth(periodDescriptor.year + deltaYears, periodDescriptor.month);
    }
    return lookupCalendarYear(periodDescriptor.year + deltaYears);
  } catch {
    return null;
  }
}

/**
 * 1. Cross-period purchasing power conversion (跨期購買力換算).
 *
 * Converts an amount from `fromPeriod` into equivalent purchasing power at `toPeriod`:
 *   equivalentAmount = amount * (endIndex / startIndex)
 *   cumulativeInflationRate = (endIndex / startIndex) - 1
 *   cagr = (endIndex / startIndex)^(1 / |yearsElapsed|) - 1
 *
 * Boundary guards:
 * - `amount <= 0` or non-finite returns `0` amounts with `isZeroAmount: true` (never NaN/Infinity).
 * - If `fromPeriod > toPeriod`:
 *   - When `autoSwap: true`, swaps `from` and `to` chronologically and sets `swapped: true`.
 *   - When `autoSwap: false` (default), computes exact backward equivalence with `direction: 'backward'`.
 *
 * @param {object} params
 * @param {number} params.amount - Original nominal amount in TWD.
 * @param {string | number | { year: number, month?: number | null }} params.fromPeriod - Start period.
 * @param {string | number | { year: number, month?: number | null }} [params.toPeriod='latest'] - End period.
 * @param {boolean} [params.autoSwap=false] - Auto-swap start and end when start > end.
 */
export function calculateTwPurchasingPower({
  amount,
  fromPeriod,
  toPeriod = TW_CPI_METADATA.latestMonth,
  autoSwap = false,
} = {}) {
  const baseAmount = sanitizeNonNegativeAmount(amount);
  const isZeroAmount = baseAmount === 0;

  let from = resolveTwCpiPeriod(fromPeriod);
  let to = resolveTwCpiPeriod(toPeriod);
  let swapped = false;

  if (autoSwap && from.midpoint > to.midpoint) {
    [from, to] = [to, from];
    swapped = true;
  }

  const cpiRatio = from.cpi > 0 ? to.cpi / from.cpi : 1;
  const equivalentAmountRaw = baseAmount * cpiRatio;
  const equivalentAmount = round2(equivalentAmountRaw);
  const amountDifference = round2(equivalentAmount - baseAmount);

  const cumulativeInflationRate = cpiRatio - 1;
  const cumulativeInflationPct = round2(cumulativeInflationRate * 100);

  const yearsElapsed = roundTo(to.midpoint - from.midpoint, 4);
  const absYears = Math.abs(yearsElapsed);
  const cagr = absYears === 0 ? 0 : Math.pow(cpiRatio, 1 / absYears) - 1;
  const cagrPct = round2(cagr * 100);

  const direction = yearsElapsed > 0 ? 'forward' : yearsElapsed < 0 ? 'backward' : 'same';

  return Object.freeze({
    amount: round2(baseAmount),
    isZeroAmount,
    swapped,
    from,
    to,
    cpiRatio: roundTo(cpiRatio, 6),
    equivalentAmount,
    equivalentAmountRounded: Math.round(equivalentAmountRaw),
    amountDifference,
    cumulativeInflationRate,
    cumulativeInflationPct,
    yearsElapsed,
    cagr,
    cagrPct,
    direction,
    metadata: TW_CPI_METADATA,
  });
}

/**
 * 2. Nominal vs. Real Wage Check (名目薪資 vs. 實質薪資檢驗).
 *
 * Compares a past nominal wage against a current nominal wage across two periods:
 * - `breakEvenSalary`: Nominal wage needed at `currentPeriod` to preserve purchasing power
 *   (`pastSalary * currentCpi / pastCpi`).
 * - `realChangeRate`: Exact Fisher real change `(1 + nominal) / (1 + inflation) - 1`.
 * - `realGapAmount`: `currentSalary - breakEvenSalary` in current TWD.
 *
 * Boundary guards:
 * - `pastSalary <= 0`: returns safe zero-base result (`isZeroBaseSalary: true`, no NaN/Infinity).
 * - `currentSalary <= 0`: returns finite -100% real change (no NaN/Infinity).
 * - `pastPeriod > currentPeriod`: auto-swaps when `autoSwap: true`, otherwise computes direction `'backward'`.
 *
 * @param {object} params
 * @param {number} params.pastSalary - Past nominal salary in TWD.
 * @param {number} params.currentSalary - Current nominal salary in TWD.
 * @param {string | number | { year: number, month?: number | null }} params.pastPeriod - Base period.
 * @param {string | number | { year: number, month?: number | null }} [params.currentPeriod='latest'] - Comparison period.
 * @param {boolean} [params.autoSwap=false] - Auto-swap periods (and corresponding salaries) if pastPeriod > currentPeriod.
 */
export function compareTwNominalVsRealSalary({
  pastSalary,
  currentSalary,
  pastPeriod,
  currentPeriod = TW_CPI_METADATA.latestMonth,
  autoSwap = false,
} = {}) {
  let pastAmt = sanitizeNonNegativeAmount(pastSalary);
  let currentAmt = sanitizeNonNegativeAmount(currentSalary);

  let past = resolveTwCpiPeriod(pastPeriod);
  let current = resolveTwCpiPeriod(currentPeriod);
  let swapped = false;

  if (autoSwap && past.midpoint > current.midpoint) {
    [past, current] = [current, past];
    [pastAmt, currentAmt] = [currentAmt, pastAmt];
    swapped = true;
  }

  const cpiRatio = past.cpi > 0 ? current.cpi / past.cpi : 1;
  const cumulativeInflationRate = cpiRatio - 1;
  const cumulativeInflationPct = round2(cumulativeInflationRate * 100);

  const yearsElapsed = roundTo(current.midpoint - past.midpoint, 4);
  const absYears = Math.abs(yearsElapsed);
  const direction = yearsElapsed > 0 ? 'forward' : yearsElapsed < 0 ? 'backward' : 'same';
  const inflationCagr = absYears === 0 ? 0 : Math.pow(cpiRatio, 1 / absYears) - 1;

  if (pastAmt === 0) {
    const currentInPast = round2(currentAmt / cpiRatio);
    return Object.freeze({
      pastPeriod: past,
      currentPeriod: current,
      swapped,
      direction,
      isZeroBaseSalary: true,
      pastSalary: 0,
      currentSalary: round2(currentAmt),
      cpiRatio: roundTo(cpiRatio, 6),
      cumulativeInflationRate,
      cumulativeInflationPct,
      breakEvenSalary: 0,
      nominalChangeAmount: round2(currentAmt),
      nominalChangeRate: 0,
      nominalChangePct: 0,
      realChangeRate: 0,
      realChangePct: 0,
      realGapAmount: round2(currentAmt),
      currentSalaryInPastDollars: currentInPast,
      realChangeInPastDollars: currentInPast,
      yearsElapsed,
      inflationCagrPct: round2(inflationCagr * 100),
      nominalCagrPct: 0,
      realCagrPct: 0,
      status: currentAmt > 0 ? 'ahead' : 'matched',
      beatInflation: currentAmt > 0,
      keptUpWithInflation: true,
      metadata: TW_CPI_METADATA,
    });
  }

  const breakEvenSalaryRaw = pastAmt * cpiRatio;
  const breakEvenSalary = round2(breakEvenSalaryRaw);

  const nominalChangeAmount = round2(currentAmt - pastAmt);
  const nominalChangeRate = (currentAmt - pastAmt) / pastAmt;
  const nominalChangePct = round2(nominalChangeRate * 100);

  // Exact Fisher equation: (1 + real) = (1 + nominal) / (1 + inflation) = currentAmt / breakEvenSalaryRaw
  const realChangeRate = breakEvenSalaryRaw > 0 ? currentAmt / breakEvenSalaryRaw - 1 : 0;
  const realChangePct = round2(realChangeRate * 100);

  const realGapAmount = round2(currentAmt - breakEvenSalary);
  const currentSalaryInPastDollars = round2(currentAmt / cpiRatio);
  const realChangeInPastDollars = round2(currentSalaryInPastDollars - pastAmt);

  const nominalCagr =
    absYears === 0
      ? 0
      : currentAmt === 0
        ? -1
        : Math.pow(currentAmt / pastAmt, 1 / absYears) - 1;
  const realCagr =
    absYears === 0
      ? 0
      : currentAmt === 0
        ? -1
        : Math.pow(currentAmt / breakEvenSalaryRaw, 1 / absYears) - 1;

  const status =
    realGapAmount > 0 ? 'ahead' : realGapAmount < 0 ? 'behind' : 'matched';

  return Object.freeze({
    pastPeriod: past,
    currentPeriod: current,
    swapped,
    direction,
    isZeroBaseSalary: false,
    pastSalary: round2(pastAmt),
    currentSalary: round2(currentAmt),
    cpiRatio: roundTo(cpiRatio, 6),
    cumulativeInflationRate,
    cumulativeInflationPct,
    breakEvenSalary,
    nominalChangeAmount,
    nominalChangeRate,
    nominalChangePct,
    realChangeRate,
    realChangePct,
    realGapAmount,
    currentSalaryInPastDollars,
    realChangeInPastDollars,
    yearsElapsed,
    inflationCagrPct: round2(inflationCagr * 100),
    nominalCagrPct: round2(nominalCagr * 100),
    realCagrPct: round2(realCagr * 100),
    status,
    beatInflation: status === 'ahead',
    keptUpWithInflation: status !== 'behind',
    metadata: TW_CPI_METADATA,
  });
}

/**
 * 3. Multi-year salary purchasing power trend series (多年期薪資購買力趨勢).
 *
 * Returns an annual sequence spanning up to `years` prior to `asOfPeriod` (inclusive)
 * at the same seasonal anchor (month or full calendar year) for chart rendering.
 * Gracefully clamps `years` if it would extend before the earliest available DGBAS period.
 *
 * @param {number | { currentSalary: number, years?: number, asOfPeriod?: string | number }} input
 */
export function getTwSalaryPurchasingPowerTrend(input) {
  const options =
    typeof input === 'number' ? { currentSalary: input } : (input ?? {});
  const {
    currentSalary,
    years = 5,
    asOfPeriod = TW_CPI_METADATA.latestMonth,
  } = options;

  const salary = sanitizeNonNegativeAmount(currentSalary);
  const requestedYears = Number.isInteger(years) && years >= 1 ? years : 5;

  const end = resolveTwCpiPeriod(asOfPeriod);
  const periods = [];
  for (let offset = -requestedYears; offset <= 0; offset++) {
    const p = tryShiftPeriodByYears(end, offset);
    if (p) periods.push(p);
  }

  const start = periods[0];
  const actualYears = Math.max(0, periods.length - 1);

  const series = periods.map((p) => {
    const prevYear = tryShiftPeriodByYears(p, -1);
    const yoyInflationPct = prevYear ? round2(((p.cpi / prevYear.cpi) - 1) * 100) : null;

    return Object.freeze({
      period: p.key,
      label: p.label,
      year: p.year,
      rocYear: p.rocYear,
      month: p.month,
      cpi: p.cpi,
      equivalentSalary: round2(salary * (p.cpi / end.cpi)),
      realPurchasingPower: round2(salary * (start.cpi / p.cpi)),
      requiredTodayToMatch: round2(salary * (end.cpi / p.cpi)),
      purchasingPowerIndex: round2((start.cpi / p.cpi) * 100),
      cumulativeInflationFromStartPct: round2(((p.cpi / start.cpi) - 1) * 100),
      yoyInflationPct,
    });
  });

  const cpiRatio = end.cpi / start.cpi;
  const cumulativeInflationRate = cpiRatio - 1;
  const cumulativeInflationPct = round2(cumulativeInflationRate * 100);
  const cagr = actualYears === 0 ? 0 : Math.pow(cpiRatio, 1 / actualYears) - 1;
  const cagrPct = round2(cagr * 100);
  const purchasingPowerRetainedPct = round2((start.cpi / end.cpi) * 100);
  const purchasingPowerLossPct = round2((1 - start.cpi / end.cpi) * 100);

  return Object.freeze({
    currentSalary: round2(salary),
    isZeroAmount: salary === 0,
    years: actualYears,
    startPeriod: start,
    endPeriod: end,
    cumulativeInflationRate,
    cumulativeInflationPct,
    cagr,
    cagrPct,
    equivalentAtStart: series[0].equivalentSalary,
    requiredTodayToMatchStart: series[0].requiredTodayToMatch,
    purchasingPowerRetainedPct,
    purchasingPowerLossPct,
    series: Object.freeze(series),
    metadata: TW_CPI_METADATA,
  });
}
