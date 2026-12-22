// src/lib/hk/hk-inflation.js
// Hong Kong CPI inflation & real-wage purchasing-power calculation engine (/hk/inflation).
// Built on official C&SD Table 510-60001 (Base: Oct 2019 – Sep 2020 = 100).

import {
  HK_CPI_ANNUAL,
  HK_CPI_METADATA,
  HK_CPI_MONTHLY,
  HK_CPI_MONTHS,
  HK_CPI_SERIES,
  HK_CPI_YEARS,
} from './hk-cpi-data.js';

export {
  HK_CPI_ANNUAL,
  HK_CPI_METADATA,
  HK_CPI_MONTHLY,
  HK_CPI_MONTHS,
  HK_CPI_SERIES,
  HK_CPI_YEARS,
};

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

function sanitizeNonNeg(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeHkCpiSeries(series = 'composite') {
  const s = String(series || 'composite').trim();
  const upper = s.toUpperCase();
  if (upper === 'A' || upper === 'CPI(A)') return 'A';
  if (upper === 'B' || upper === 'CPI(B)') return 'B';
  if (upper === 'C' || upper === 'CPI(C)') return 'C';
  return 'composite';
}

function getSeriesData(series = 'composite') {
  return HK_CPI_SERIES[normalizeHkCpiSeries(series)];
}

/**
 * Resolve a year ('2025', 2025), year-month ('2026-11'), or alias ('latest', 'latest-year')
 * into a canonical HK CPI period descriptor.
 */
export function resolveHkCpiPeriod(period, series = 'composite') {
  if (period === null || period === undefined || period === '') {
    throw new RangeError('HK CPI period is required.');
  }
  const sKey = normalizeHkCpiSeries(series);
  const sData = HK_CPI_SERIES[sKey];

  const lookupYear = (yr) => {
    const key = String(yr);
    const cpi = sData.annual[key];
    if (cpi === undefined) {
      const years = Object.keys(sData.annual).sort();
      throw new RangeError(
        `Year "${key}" is outside available HK CPI (${sKey}) annual data (${years[0]} to ${years.at(-1)}).`
      );
    }
    return Object.freeze({
      key,
      type: 'year',
      series: sKey,
      year: Number(yr),
      month: null,
      cpi,
      midpoint: Number(yr) + 0.5,
    });
  };

  const lookupMonth = (yr, mo) => {
    const mm = String(mo).padStart(2, '0');
    const key = `${yr}-${mm}`;
    const cpi = sData.monthly[key];
    if (cpi === undefined) {
      const months = Object.keys(sData.monthly).sort();
      throw new RangeError(
        `Month "${key}" is outside available HK CPI (${sKey}) monthly data (${months[0]} to ${months.at(-1)}).`
      );
    }
    return Object.freeze({
      key,
      type: 'month',
      series: sKey,
      year: Number(yr),
      month: Number(mo),
      cpi,
      midpoint: Number(yr) + (Number(mo) - 0.5) / 12,
    });
  };

  if (typeof period === 'object') {
    const yr = Number(period.year);
    if (!Number.isInteger(yr)) throw new RangeError(`Invalid period object: ${JSON.stringify(period)}`);
    if (period.month === null || period.month === undefined) return lookupYear(yr);
    const mo = Number(period.month);
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) {
      throw new RangeError(`Invalid month in period object: ${JSON.stringify(period)}`);
    }
    return lookupMonth(yr, mo);
  }

  if (typeof period === 'number') {
    if (!Number.isInteger(period)) throw new RangeError(`Year must be an integer: ${period}`);
    return lookupYear(period);
  }

  const raw = String(period).trim();
  const lower = raw.toLowerCase();
  if (lower === 'latest' || lower === 'latest-month') {
    const months = Object.keys(sData.monthly).sort();
    const [y, m] = months.at(-1).split('-');
    return lookupMonth(Number(y), Number(m));
  }
  if (lower === 'latest-year') {
    const years = Object.keys(sData.annual).sort();
    return lookupYear(Number(years.at(-1)));
  }

  const ym = /^(\d{4})[-/](\d{1,2})$/.exec(raw);
  if (ym) {
    const mo = Number(ym[2]);
    if (mo < 1 || mo > 12) throw new RangeError(`Invalid month "${mo}" in period "${raw}".`);
    return lookupMonth(Number(ym[1]), mo);
  }

  const yOnly = /^(\d{4})$/.exec(raw);
  if (yOnly) {
    return lookupYear(Number(yOnly[1]));
  }

  throw new RangeError(`Unrecognized HK CPI period format: "${period}".`);
}

/**
 * Historical purchasing-power conversion between two HK CPI periods.
 * Guards:
 * - `start > end`: automatically swaps chronologically and sets `swapped: true`.
 * - `amount <= 0`: returns safe zeroed figures with `isZeroAmount: true` (never NaN).
 */
export function calculateHkInflation({
  amount = 0,
  startPeriod = '2015',
  endPeriod = '2025',
  series = 'composite',
} = {}) {
  const sKey = normalizeHkCpiSeries(series);
  let start = resolveHkCpiPeriod(startPeriod, sKey);
  let end = resolveHkCpiPeriod(endPeriod, sKey);
  let swapped = false;

  if (start.midpoint > end.midpoint) {
    const tmp = start;
    start = end;
    end = tmp;
    swapped = true;
  }

  const cleanAmount = sanitizeNonNeg(amount);
  const multiplier = start.cpi > 0 ? end.cpi / start.cpi : 1;
  const cumulativeInflationPercent = round2((multiplier - 1) * 100);
  const spanYears = Math.max(0, end.midpoint - start.midpoint);
  const annualizedInflationPercent =
    spanYears > 0 && multiplier > 0
      ? round2((Math.pow(multiplier, 1 / spanYears) - 1) * 100)
      : 0;

  if (cleanAmount <= 0) {
    return {
      series: sKey,
      swapped,
      isZeroAmount: true,
      start,
      end,
      amount: 0,
      adjustedAmount: 0,
      difference: 0,
      purchasingPowerOfOriginal: 0,
      multiplier: round4(multiplier),
      cumulativeInflationPercent,
      annualizedInflationPercent,
      spanYears: round2(spanYears),
    };
  }

  const adjustedAmount = round2(cleanAmount * multiplier);
  const difference = round2(adjustedAmount - cleanAmount);
  const purchasingPowerOfOriginal = round2(cleanAmount / multiplier);

  return {
    series: sKey,
    swapped,
    isZeroAmount: false,
    start,
    end,
    amount: round2(cleanAmount),
    adjustedAmount,
    difference,
    purchasingPowerOfOriginal,
    multiplier: round4(multiplier),
    cumulativeInflationPercent,
    annualizedInflationPercent,
    spanYears: round2(spanYears),
  };
}

/**
 * Nominal vs. Real Salary check between two HK CPI periods.
 * Guards against `start > end` and non-positive salaries with zero NaN.
 */
export function calculateHkRealSalary({
  startSalary = 0,
  endSalary = 0,
  startPeriod = '2015',
  endPeriod = '2025',
  series = 'composite',
} = {}) {
  const sKey = normalizeHkCpiSeries(series);
  let start = resolveHkCpiPeriod(startPeriod, sKey);
  let end = resolveHkCpiPeriod(endPeriod, sKey);
  let sSal = sanitizeNonNeg(startSalary);
  let eSal = sanitizeNonNeg(endSalary);
  let swapped = false;

  if (start.midpoint > end.midpoint) {
    const tmpP = start;
    start = end;
    end = tmpP;
    const tmpS = sSal;
    sSal = eSal;
    eSal = tmpS;
    swapped = true;
  }

  const multiplier = start.cpi > 0 ? end.cpi / start.cpi : 1;
  const cumulativeInflationPercent = round2((multiplier - 1) * 100);
  const spanYears = Math.max(0, end.midpoint - start.midpoint);

  if (sSal <= 0 || eSal <= 0) {
    return {
      series: sKey,
      swapped,
      isInvalidSalary: true,
      start,
      end,
      startSalary: round2(sSal),
      endSalary: round2(eSal),
      requiredEndSalaryToKeepUp: round2(sSal * multiplier),
      realEndSalaryInStartDollars: multiplier > 0 ? round2(eSal / multiplier) : 0,
      nominalChangeAmount: round2(eSal - sSal),
      nominalChangePercent: 0,
      realChangeAmount: 0,
      realChangePercent: 0,
      cumulativeInflationPercent,
      beatInflation: false,
      spanYears: round2(spanYears),
    };
  }

  const requiredEndSalaryToKeepUp = round2(sSal * multiplier);
  const realEndSalaryInStartDollars = round2(eSal / multiplier);
  const nominalChangeAmount = round2(eSal - sSal);
  const nominalChangePercent = round2(((eSal - sSal) / sSal) * 100);
  const realChangeAmount = round2(eSal - requiredEndSalaryToKeepUp);
  const realChangePercent = round2(((eSal / requiredEndSalaryToKeepUp) - 1) * 100);

  return {
    series: sKey,
    swapped,
    isInvalidSalary: false,
    start,
    end,
    startSalary: round2(sSal),
    endSalary: round2(eSal),
    requiredEndSalaryToKeepUp,
    realEndSalaryInStartDollars,
    nominalChangeAmount,
    nominalChangePercent,
    realChangeAmount,
    realChangePercent,
    cumulativeInflationPercent,
    beatInflation: realChangeAmount >= 0,
    spanYears: round2(spanYears),
  };
}

/**
 * Retrieve an ordered annual CPI series slice for charting.
 */
export function getHkCpiSeriesRange(startYear, endYear, series = 'composite') {
  const sData = getSeriesData(series);
  const years = Object.keys(sData.annual).sort();
  const from = startYear ? Number(startYear) : Number(years[0]);
  const to = endYear ? Number(endYear) : Number(years.at(-1));
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return years
    .filter((y) => Number(y) >= lo && Number(y) <= hi)
    .map((y) => ({ year: Number(y), label: y, cpi: sData.annual[y] }));
}
