// src/lib/hk-ui/hk-inflation-charts.js
// Pure SVG geometry builders for /hk/inflation (Tab A Purchasing Power & Tab B Real Wage).
// Zero DOM dependencies — runs identically in Astro SSR and client controller.

import {
  HK_CPI_SERIES,
  calculateHkInflation,
  calculateHkRealSalary,
  normalizeHkCpiSeries,
} from '../hk/hk-inflation.js';

function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

export function formatHkChartCurrency(val) {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${Number((abs / 1_000_000).toFixed(2))}M`;
  if (abs >= 10_000) {
    const k = abs / 1000;
    return `${sign}$${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}k`;
  }
  if (abs >= 1_000) return `${sign}$${Number((abs / 1000).toFixed(1))}k`;
  return `${sign}$${Math.round(abs)}`;
}

function niceStep(range, targetSteps = 3) {
  if (!Number.isFinite(range) || range <= 0) return 1;
  const rough = range / targetSteps;
  const exp = Math.floor(Math.log10(rough));
  const pow10 = 10 ** exp;
  const frac = rough / pow10;
  let niceFrac = 1;
  if (frac <= 1.2) niceFrac = 1;
  else if (frac <= 2.4) niceFrac = 2;
  else if (frac <= 3.5) niceFrac = 2.5;
  else if (frac <= 6) niceFrac = 5;
  else niceFrac = 10;
  return niceFrac * pow10;
}

function computeNiceAxis(minVal, maxVal, tickCount = 3) {
  let lo = Number.isFinite(minVal) ? minVal : 0;
  let hi = Number.isFinite(maxVal) ? maxVal : 100;
  if (hi - lo < 1e-6) {
    const pad = Math.max(1, Math.abs(hi) * 0.15);
    lo = Math.max(0, hi - pad);
    hi = hi + pad;
  }
  const span = hi - lo;
  const step = niceStep(span, tickCount);
  let axisMin = Math.floor(lo / step) * step;
  if (minVal >= 0 && axisMin < 0) axisMin = 0;
  let axisMax = Math.ceil((hi + span * 0.14) / step) * step;
  if (axisMax <= axisMin) axisMax = axisMin + step * tickCount;

  const ticks = [];
  for (let v = axisMin; v <= axisMax + step * 0.001; v += step) {
    ticks.push(Number(v.toFixed(6)));
    if (ticks.length > 8) break;
  }
  return { axisMin, axisMax: ticks[ticks.length - 1], ticks };
}

function selectSpacedIndices(count, maxLabels) {
  if (count <= 0) return [];
  if (count <= maxLabels) return Array.from({ length: count }, (_, i) => i);
  const indices = new Set([0, count - 1]);
  const innerSlots = maxLabels - 2;
  for (let i = 1; i <= innerSlots; i++) {
    indices.add(Math.round((i * (count - 1)) / (innerSlots + 1)));
  }
  return [...indices].sort((a, b) => a - b);
}

/**
 * Resolve valid year/month options for a given HK CPI series.
 */
export function getHkCpiAvailableYears(series = 'composite') {
  const sData = HK_CPI_SERIES[normalizeHkCpiSeries(series)];
  const months = Object.keys(sData.monthly).sort();
  const yearsSet = new Set(Object.keys(sData.annual).map(Number));
  for (const m of months) {
    yearsSet.add(Number(m.slice(0, 4)));
  }
  return [...yearsSet].sort((a, b) => b - a);
}

export function getHkCpiMonthsForYear(year, series = 'composite') {
  const sData = HK_CPI_SERIES[normalizeHkCpiSeries(series)];
  const yrStr = String(year);
  const out = [];
  if (sData.annual[yrStr] !== undefined) {
    out.push('annual');
  }
  for (let m = 1; m <= 12; m++) {
    const key = `${yrStr}-${String(m).padStart(2, '0')}`;
    if (sData.monthly[key] !== undefined) {
      out.push(String(m));
    }
  }
  return out;
}

export function formatHkPeriodKey(year, month) {
  if (!month || month === 'annual') return String(year);
  return `${year}-${String(Number(month)).padStart(2, '0')}`;
}

function buildCpiSlice(start, end, series) {
  const sData = HK_CPI_SERIES[normalizeHkCpiSeries(series)];
  const pts = [];
  const startYr = start.year;
  const endYr = end.year;

  // Use monthly if span <= 3 years, otherwise annual with exact start/end endpoints
  const spanYears = Math.max(0, end.midpoint - start.midpoint);
  if (spanYears <= 3) {
    const allMonths = Object.keys(sData.monthly).sort();
    for (const key of allMonths) {
      const [y, m] = key.split('-').map(Number);
      const mid = y + (m - 0.5) / 12;
      if (mid >= start.midpoint - 1e-6 && mid <= end.midpoint + 1e-6) {
        pts.push({ label: key, cpi: sData.monthly[key], midpoint: mid });
      }
    }
  } else {
    pts.push({ label: start.key, cpi: start.cpi, midpoint: start.midpoint });
    for (let y = startYr; y <= endYr; y++) {
      const key = String(y);
      if (sData.annual[key] !== undefined) {
        const mid = y + 0.5;
        if (mid > start.midpoint + 0.05 && mid < end.midpoint - 0.05) {
          pts.push({ label: key, cpi: sData.annual[key], midpoint: mid });
        }
      }
    }
    if (end.key !== start.key) {
      pts.push({ label: end.key, cpi: end.cpi, midpoint: end.midpoint });
    }
  }

  if (pts.length === 0) {
    pts.push({ label: start.key, cpi: start.cpi, midpoint: start.midpoint });
  }
  if (pts.length === 1) {
    pts.push({ label: end.key, cpi: end.cpi, midpoint: end.midpoint });
  }
  return pts;
}

/**
 * Tab A: Purchasing Power SVG Chart Geometry.
 */
export function buildHkPurchasingPowerChartGeometry({
  amount = 360000,
  startPeriod = '2020',
  endPeriod = '2025',
  series = 'composite',
  compact = false,
} = {}) {
  const result = calculateHkInflation({ amount, startPeriod, endPeriod, series });
  const rawSlice = buildCpiSlice(result.start, result.end, result.series);
  const startCpi = result.start.cpi || 1;
  const baseAmt = result.amount;

  const vbW = compact ? 340 : 680;
  const vbH = compact ? 198 : 224;
  const padL = compact ? 48 : 56;
  const padR = compact ? 12 : 18;
  const padT = compact ? 24 : 26;
  const padB = 28;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const rawPoints = rawSlice.map((pt) => {
    const val = result.isZeroAmount ? 0 : Math.round(baseAmt * (pt.cpi / startCpi));
    return {
      label: pt.label,
      cpi: pt.cpi,
      value: val,
      formatted: formatHkChartCurrency(val),
    };
  });

  const values = rawPoints.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const { axisMin, axisMax, ticks } = computeNiceAxis(minVal * 0.96, maxVal, 3);

  const xOf = (idx) =>
    round1(padL + (rawPoints.length > 1 ? (idx / (rawPoints.length - 1)) * plotW : plotW / 2));
  const yOf = (v) =>
    round1(padT + plotH - ((v - axisMin) / Math.max(1e-6, axisMax - axisMin)) * plotH);

  const points = rawPoints.map((pt, idx) => ({
    ...pt,
    x: xOf(idx),
    y: yOf(pt.value),
  }));

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${baseY} L ${points[0].x} ${baseY} Z`
      : '';

  const yTickValues =
    ticks.length <= 4 ? ticks : selectSpacedIndices(ticks.length, 4).map((idx) => ticks[idx]);
  const yTicks = yTickValues.map((v) => ({
    value: v,
    y: yOf(v),
    label: formatHkChartCurrency(v),
  }));

  const maxXLabels = compact ? 4 : 6;
  const minXGap = compact ? 58 : 70;
  const candidateIdx = selectSpacedIndices(points.length, maxXLabels);
  const xTicks = [];
  for (const idx of candidateIdx) {
    const pt = points[idx];
    const prev = xTicks[xTicks.length - 1];
    if (prev && Math.abs(pt.x - prev.x) < minXGap && idx !== points.length - 1) continue;
    if (prev && idx === points.length - 1 && Math.abs(pt.x - prev.x) < minXGap) {
      xTicks.pop();
    }
    xTicks.push({
      x: pt.x,
      label: compact && pt.label.includes('-') ? pt.label.slice(0, 4) : pt.label,
      anchor: idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle',
    });
  }

  const first = points[0];
  const last = points[points.length - 1];

  return {
    result,
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    baselineY: first.y,
    points,
    first,
    last,
    linePath,
    areaPath,
    yTicks,
    xTicks,
  };
}

/**
 * Tab B: Nominal vs. Real Salary SVG Chart Geometry.
 */
export function buildHkRealWageChartGeometry({
  startSalary = 300000,
  endSalary = 360000,
  startPeriod = '2020',
  endPeriod = '2025',
  series = 'composite',
  compact = false,
} = {}) {
  const result = calculateHkRealSalary({
    startSalary,
    endSalary,
    startPeriod,
    endPeriod,
    series,
  });
  const rawSlice = buildCpiSlice(result.start, result.end, result.series);
  const startCpi = result.start.cpi || 1;
  const nPts = rawSlice.length;

  const vbW = compact ? 340 : 680;
  const vbH = compact ? 196 : 224;
  const padL = compact ? 48 : 56;
  const padR = compact ? 12 : 18;
  const padT = compact ? 24 : 26;
  const padB = 28;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const rawPoints = rawSlice.map((pt, idx) => {
    const frac = nPts > 1 ? idx / (nPts - 1) : 1;
    const breakEven = result.startSalary * (pt.cpi / startCpi);
    const actual = result.startSalary + (result.endSalary - result.startSalary) * frac;
    return {
      label: pt.label,
      breakEven: Math.round(breakEven),
      actual: Math.round(actual),
    };
  });

  const allVals = rawPoints.flatMap((p) => [p.breakEven, p.actual]);
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const { axisMin, axisMax, ticks } = computeNiceAxis(minVal * 0.94, maxVal, 3);

  const xOf = (idx) => round1(padL + (nPts > 1 ? (idx / (nPts - 1)) * plotW : plotW / 2));
  const yOf = (v) =>
    round1(padT + plotH - ((v - axisMin) / Math.max(1e-6, axisMax - axisMin)) * plotH);

  const points = rawPoints.map((pt, idx) => ({
    ...pt,
    x: xOf(idx),
    yBreakEven: yOf(pt.breakEven),
    yActual: yOf(pt.actual),
  }));

  const breakEvenLinePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yBreakEven}`)
    .join(' ');
  const actualLinePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yActual}`)
    .join(' ');
  const reversedBreakEven = [...points]
    .reverse()
    .map((p) => `L ${p.x} ${p.yBreakEven}`)
    .join(' ');
  const diffAreaPath =
    points.length > 1 ? `${actualLinePath} ${reversedBreakEven} Z` : '';

  const yTickValues =
    ticks.length <= 4 ? ticks : selectSpacedIndices(ticks.length, 4).map((idx) => ticks[idx]);
  const yTicks = yTickValues.map((v) => ({
    value: v,
    y: yOf(v),
    label: formatHkChartCurrency(v),
  }));

  const maxXLabels = compact ? 4 : 6;
  const minXGap = compact ? 58 : 70;
  const candidateIdx = selectSpacedIndices(points.length, maxXLabels);
  const xTicks = [];
  for (const idx of candidateIdx) {
    const pt = points[idx];
    const prev = xTicks[xTicks.length - 1];
    if (prev && Math.abs(pt.x - prev.x) < minXGap && idx !== points.length - 1) continue;
    if (prev && idx === points.length - 1 && Math.abs(pt.x - prev.x) < minXGap) {
      xTicks.pop();
    }
    xTicks.push({
      x: pt.x,
      label: compact && pt.label.includes('-') ? pt.label.slice(0, 4) : pt.label,
      anchor: idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle',
    });
  }

  const status = result.isInvalidSalary
    ? 'even'
    : result.realChangeAmount > 0
      ? 'ahead'
      : result.realChangeAmount < 0
        ? 'behind'
        : 'even';

  return {
    result: { ...result, status },
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    points,
    first: points[0],
    last: points[points.length - 1],
    breakEvenLinePath,
    actualLinePath,
    diffAreaPath,
    yTicks,
    xTicks,
  };
}
