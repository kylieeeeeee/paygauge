// src/lib/au/inflation.js
// Australian CPI inflation & salary purchasing-power calculation engine.
// Built on official ABS 6401.0 All Groups CPI (Weighted average of eight capital cities,
// Series ID A2325846C) extracted into ./cpi-data.js.

import {
  AU_CPI_ANNUAL,
  AU_CPI_FINANCIAL_YEAR,
  AU_CPI_FINANCIAL_YEARS,
  AU_CPI_METADATA,
  AU_CPI_QUARTERLY,
  AU_CPI_QUARTERS,
  AU_CPI_YEARS,
} from './cpi-data.js';

export {
  AU_CPI_ANNUAL,
  AU_CPI_FINANCIAL_YEAR,
  AU_CPI_FINANCIAL_YEARS,
  AU_CPI_METADATA,
  AU_CPI_QUARTERLY,
  AU_CPI_QUARTERS,
  AU_CPI_YEARS,
};

const QUARTER_MONTH_NAMES = Object.freeze({
  1: 'Mar',
  2: 'Jun',
  3: 'Sep',
  4: 'Dec',
});

const MONTH_NAME_TO_QUARTER = Object.freeze({
  mar: 1,
  march: 1,
  jun: 2,
  june: 2,
  sep: 3,
  sept: 3,
  september: 3,
  dec: 4,
  december: 4,
});

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function roundTo(n, decimals) {
  const factor = 10 ** decimals;
  return Math.round((n + Number.EPSILON) * factor) / factor;
}

function assertFiniteAmount(value, fieldName, { allowZero = true } = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new RangeError(`${fieldName} must be a finite number (received: ${value}).`);
  }
  if (allowZero ? num < 0 : num <= 0) {
    throw new RangeError(
      `${fieldName} must be ${allowZero ? 'non-negative' : 'greater than 0'} (received: ${value}).`
    );
  }
  return num;
}

/**
 * Resolve a quarter, calendar year, or Australian financial year specification
 * into a canonical CPI period descriptor.
 *
 * Supported formats:
 * - `'latest'` / `'latest-quarter'` -> latest available ABS quarter (e.g. `'2026-Q3'`)
 * - `'latest-year'` -> latest complete calendar year (e.g. `'2025'`)
 * - `'latest-fy'` -> latest complete Australian financial year (e.g. `'2025-26'`)
 * - Quarter: `'2026-Q3'`, `'2026Q3'`, `'Q3 2026'`, `'Sep 2026'`, `{ year: 2026, quarter: 3 }`
 * - Calendar year: `2025` or `'2025'` (4-quarter average)
 * - Financial year: `'2025-26'` or `'FY2025-26'` (Q3, Q4, next Q1, next Q2 average)
 *
 * @param {string | number | { year: number, quarter: number }} period
 */
export function resolveCpiPeriod(period) {
  if (period === null || period === undefined || period === '') {
    throw new RangeError('CPI period is required.');
  }

  // Object form: { year, quarter }
  if (typeof period === 'object') {
    const year = Number(period.year);
    const quarter = Number(period.quarter);
    if (!Number.isInteger(year) || !Number.isInteger(quarter) || quarter < 1 || quarter > 4) {
      throw new RangeError(`Invalid quarter object: ${JSON.stringify(period)}`);
    }
    return lookupQuarter(year, quarter);
  }

  // Numeric calendar year: e.g. 2000
  if (typeof period === 'number') {
    if (!Number.isInteger(period)) {
      throw new RangeError(`Calendar year must be an integer (received: ${period}).`);
    }
    return lookupCalendarYear(period);
  }

  const raw = String(period).trim();
  const lower = raw.toLowerCase();

  if (lower === 'latest' || lower === 'latest-quarter') {
    return resolveCpiPeriod(AU_CPI_METADATA.latestQuarter);
  }
  if (lower === 'latest-year') {
    return lookupCalendarYear(AU_CPI_METADATA.latestFullYear);
  }
  if (lower === 'latest-fy') {
    return lookupFinancialYear(AU_CPI_METADATA.latestFinancialYear);
  }

  // 'YYYY-Q1' or 'YYYYQ1'
  let match = /^(\d{4})-?Q([1-4])$/i.exec(raw);
  if (match) {
    return lookupQuarter(Number(match[1]), Number(match[2]));
  }

  // 'Q1 2026' or 'Q1-2026'
  match = /^Q([1-4])[\s-]+(\d{4})$/i.exec(raw);
  if (match) {
    return lookupQuarter(Number(match[2]), Number(match[1]));
  }

  // 'Sep 2026' or 'September 2026'
  match = /^([a-z]+)[\s-]+(\d{4})$/i.exec(raw);
  if (match && MONTH_NAME_TO_QUARTER[match[1].toLowerCase()]) {
    return lookupQuarter(Number(match[2]), MONTH_NAME_TO_QUARTER[match[1].toLowerCase()]);
  }

  // '2025-26' or 'FY2025-26' or 'FY 2025-26'
  match = /^(?:FY\s*)?(\d{4})-(\d{2})$/i.exec(raw);
  if (match) {
    const startYear = Number(match[1]);
    const endSuffix = Number(match[2]);
    if ((startYear + 1) % 100 !== endSuffix) {
      throw new RangeError(`Invalid Australian financial year "${raw}".`);
    }
    return lookupFinancialYear(`${startYear}-${match[2]}`);
  }

  // '2025'
  match = /^(\d{4})$/.exec(raw);
  if (match) {
    return lookupCalendarYear(Number(match[1]));
  }

  throw new RangeError(`Unrecognized CPI period format: "${period}".`);
}

function lookupQuarter(year, quarter) {
  const key = `${year}-Q${quarter}`;
  const cpi = AU_CPI_QUARTERLY[key];
  if (cpi === undefined) {
    throw new RangeError(
      `Quarter "${key}" is outside available ABS CPI data (${AU_CPI_METADATA.firstQuarter} to ${AU_CPI_METADATA.latestQuarter}).`
    );
  }
  // Midpoint of quarter within calendar year: Q1=0.125, Q2=0.375, Q3=0.625, Q4=0.875
  const midpoint = year + (quarter - 0.5) / 4;
  return Object.freeze({
    key,
    type: 'quarter',
    label: `${QUARTER_MONTH_NAMES[quarter]} ${year}`,
    year,
    quarter,
    cpi,
    midpoint,
  });
}

function lookupCalendarYear(year) {
  const key = String(year);
  const cpi = AU_CPI_ANNUAL[key];
  if (cpi === undefined) {
    throw new RangeError(
      `Calendar year "${key}" is outside available complete annual ABS CPI data (${AU_CPI_METADATA.firstFullYear} to ${AU_CPI_METADATA.latestFullYear}).`
    );
  }
  // Average of Q1..Q4 midpoints = year + 0.5
  return Object.freeze({
    key,
    type: 'year',
    label: key,
    year,
    quarter: null,
    cpi,
    midpoint: year + 0.5,
  });
}

function lookupFinancialYear(fyKey) {
  const cpi = AU_CPI_FINANCIAL_YEAR[fyKey];
  if (cpi === undefined) {
    throw new RangeError(
      `Financial year "${fyKey}" is outside available complete ABS CPI data (${AU_CPI_METADATA.firstFinancialYear} to ${AU_CPI_METADATA.latestFinancialYear}).`
    );
  }
  const startYear = Number(fyKey.slice(0, 4));
  // Average of Y-Q3 (Y+0.625), Y-Q4 (Y+0.875), (Y+1)-Q1 (Y+1.125), (Y+1)-Q2 (Y+1.375) = Y + 1.0
  return Object.freeze({
    key: fyKey,
    type: 'fy',
    label: `FY ${fyKey}`,
    year: startYear,
    quarter: null,
    cpi,
    midpoint: startYear + 1,
  });
}

function shiftPeriodByYears(periodDescriptor, deltaYears) {
  if (periodDescriptor.type === 'quarter') {
    return lookupQuarter(periodDescriptor.year + deltaYears, periodDescriptor.quarter);
  }
  if (periodDescriptor.type === 'year') {
    return lookupCalendarYear(periodDescriptor.year + deltaYears);
  }
  const nextStart = periodDescriptor.year + deltaYears;
  const fyKey = `${nextStart}-${String((nextStart + 1) % 100).padStart(2, '0')}`;
  return lookupFinancialYear(fyKey);
}

function tryShiftPeriodByYears(periodDescriptor, deltaYears) {
  try {
    return shiftPeriodByYears(periodDescriptor, deltaYears);
  } catch {
    return null;
  }
}

/**
 * 1. Cross-period purchasing power conversion.
 *
 * Converts an amount from `fromPeriod` into equivalent purchasing power at `toPeriod`:
 *   equivalentAmount = amount * (targetCPI / baseCPI)
 *   cumulativeInflationRate = (targetCPI / baseCPI) - 1
 *   cagr = (targetCPI / baseCPI)^(1 / |yearsElapsed|) - 1
 *
 * Matches the Reserve Bank of Australia (RBA) Inflation Calculator formula.
 *
 * @param {object} params
 * @param {number} params.amount - Original nominal dollar amount (>= 0).
 * @param {string | number | { year: number, quarter: number }} params.fromPeriod - Base period.
 * @param {string | number | { year: number, quarter: number }} [params.toPeriod='latest'] - Target period.
 */
export function calculatePurchasingPower({
  amount,
  fromPeriod,
  toPeriod = AU_CPI_METADATA.latestQuarter,
}) {
  const baseAmount = assertFiniteAmount(amount, 'amount', { allowZero: true });
  const from = resolveCpiPeriod(fromPeriod);
  const to = resolveCpiPeriod(toPeriod);

  const cpiRatio = to.cpi / from.cpi;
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

  return {
    amount: round2(baseAmount),
    from,
    to,
    cpiRatio: roundTo(cpiRatio, 6),
    equivalentAmount,
    amountDifference,
    cumulativeInflationRate,
    cumulativeInflationPct,
    yearsElapsed,
    cagr,
    cagrPct,
    direction,
    metadata: AU_CPI_METADATA,
  };
}

/**
 * 2. Multi-year (default 5-year) salary purchasing power trend series.
 *
 * Given a current annual salary, returns an annual sequence spanning the past `years`
 * up to `asOfPeriod` (inclusive, i.e. `years + 1` points at the same seasonal anchor
 * each year) for rendering Bento sparklines / purchasing-power charts.
 *
 * Each point includes:
 * - `equivalentSalary`: What today's `currentSalary` was equivalent to in that year's dollars
 *   (`currentSalary * cpi / endCpi`, rising toward `currentSalary`).
 * - `realPurchasingPower`: Real purchasing power (in start-period dollars) of a flat nominal
 *   salary fixed at `currentSalary` (`currentSalary * startCpi / cpi`, eroding over time).
 * - `requiredTodayToMatch`: Salary needed today to match earning `currentSalary` in that year
 *   (`currentSalary * endCpi / cpi`).
 * - `yoyInflationPct`: Year-over-year CPI inflation (%) for that point vs 1 year earlier.
 *
 * @param {number | { currentSalary: number, years?: number, asOfPeriod?: string | number }} input
 */
export function getSalaryPurchasingPowerTrend(input) {
  const options =
    typeof input === 'number' ? { currentSalary: input } : (input ?? {});
  const {
    currentSalary,
    years = 5,
    asOfPeriod = AU_CPI_METADATA.latestQuarter,
  } = options;

  const salary = assertFiniteAmount(currentSalary, 'currentSalary', { allowZero: true });
  if (!Number.isInteger(years) || years < 1) {
    throw new RangeError(`years must be a positive integer (received: ${years}).`);
  }

  const end = resolveCpiPeriod(asOfPeriod);
  const periods = [];
  for (let offset = -years; offset <= 0; offset++) {
    periods.push(shiftPeriodByYears(end, offset));
  }
  const start = periods[0];

  const series = periods.map((p) => {
    const prevYear = tryShiftPeriodByYears(p, -1);
    const yoyInflationPct = prevYear ? round2(((p.cpi / prevYear.cpi) - 1) * 100) : null;

    return {
      period: p.key,
      label: p.label,
      year: p.year,
      quarter: p.quarter,
      cpi: p.cpi,
      equivalentSalary: round2(salary * (p.cpi / end.cpi)),
      realPurchasingPower: round2(salary * (start.cpi / p.cpi)),
      requiredTodayToMatch: round2(salary * (end.cpi / p.cpi)),
      purchasingPowerIndex: round2((start.cpi / p.cpi) * 100),
      cumulativeInflationFromStartPct: round2(((p.cpi / start.cpi) - 1) * 100),
      yoyInflationPct,
    };
  });

  const cpiRatio = end.cpi / start.cpi;
  const cumulativeInflationRate = cpiRatio - 1;
  const cumulativeInflationPct = round2(cumulativeInflationRate * 100);
  const cagr = Math.pow(cpiRatio, 1 / years) - 1;
  const cagrPct = round2(cagr * 100);
  const purchasingPowerRetainedPct = round2((start.cpi / end.cpi) * 100);
  const purchasingPowerLossPct = round2((1 - start.cpi / end.cpi) * 100);

  return {
    currentSalary: round2(salary),
    years,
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
    series,
    metadata: AU_CPI_METADATA,
  };
}

/**
 * 3. Nominal vs. real salary check.
 *
 * Compares a past nominal salary against a current nominal salary across two periods,
 * computing:
 * - `breakEvenSalary`: Minimum salary required at `currentPeriod` just to keep pace with CPI
 *   (`pastSalary * currentCpi / pastCpi`).
 * - `realChangePct`: Exact Fisher real percentage change after removing inflation
 *   (`((1 + nominalRate) / (1 + inflationRate) - 1) * 100`).
 * - `realGapAmount`: Current salary minus break-even salary in current dollars.
 *
 * @param {object} params
 * @param {number} params.pastSalary - Past nominal salary (> 0).
 * @param {number} params.currentSalary - Current nominal salary (>= 0).
 * @param {string | number | { year: number, quarter: number }} params.pastPeriod - Past period.
 * @param {string | number | { year: number, quarter: number }} [params.currentPeriod='latest'] - Current period.
 */
export function compareNominalVsRealSalary({
  pastSalary,
  currentSalary,
  pastPeriod,
  currentPeriod = AU_CPI_METADATA.latestQuarter,
}) {
  const pastAmt = assertFiniteAmount(pastSalary, 'pastSalary', { allowZero: false });
  const currentAmt = assertFiniteAmount(currentSalary, 'currentSalary', { allowZero: true });

  const past = resolveCpiPeriod(pastPeriod);
  const current = resolveCpiPeriod(currentPeriod);

  const cpiRatio = current.cpi / past.cpi;
  const cumulativeInflationRate = cpiRatio - 1;
  const cumulativeInflationPct = round2(cumulativeInflationRate * 100);

  const breakEvenSalaryRaw = pastAmt * cpiRatio;
  const breakEvenSalary = round2(breakEvenSalaryRaw);

  const nominalChangeAmount = round2(currentAmt - pastAmt);
  const nominalChangeRate = (currentAmt - pastAmt) / pastAmt;
  const nominalChangePct = round2(nominalChangeRate * 100);

  // Exact Fisher equation: (1 + real) = (1 + nominal) / (1 + inflation) = currentAmt / breakEvenSalaryRaw
  const realChangeRate = currentAmt / breakEvenSalaryRaw - 1;
  const realChangePct = round2(realChangeRate * 100);

  const realGapAmount = round2(currentAmt - breakEvenSalary);
  const currentSalaryInPastDollars = round2(currentAmt / cpiRatio);
  const realChangeInPastDollars = round2(currentSalaryInPastDollars - pastAmt);

  const yearsElapsed = roundTo(current.midpoint - past.midpoint, 4);
  const absYears = Math.abs(yearsElapsed);

  const inflationCagr = absYears === 0 ? 0 : Math.pow(cpiRatio, 1 / absYears) - 1;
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

  return {
    pastPeriod: past,
    currentPeriod: current,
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
    metadata: AU_CPI_METADATA,
  };
}
