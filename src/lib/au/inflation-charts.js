// src/lib/au/inflation-charts.js
// Pure SVG geometry builders for PayGauge's inflation charts.
// Zero DOM dependencies — runs identically during Astro SSR and live client updates.

import {
  AU_CPI_ANNUAL,
  AU_CPI_FINANCIAL_YEAR,
  AU_CPI_FINANCIAL_YEARS,
  AU_CPI_QUARTERLY,
  AU_CPI_QUARTERS,
  AU_CPI_YEARS,
  calculatePurchasingPower,
  compareNominalVsRealSalary,
  getSalaryPurchasingPowerTrend,
} from './inflation.js';

function round1(n) {
  return Math.round(n * 10) / 10;
}

export function formatChartCurrency(val, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${sym}${Number((abs / 1_000_000).toFixed(2))}M`;
  }
  if (abs >= 10_000) {
    const k = abs / 1000;
    return `${sign}${sym}${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}k`;
  }
  if (abs >= 1_000) {
    const k = abs / 1000;
    return `${sign}${sym}${Number(k.toFixed(1))}k`;
  }
  if (abs >= 100) {
    return `${sign}${sym}${Math.round(abs)}`;
  }
  return `${sign}${sym}${Number(abs.toFixed(2))}`;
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
  let lo = minVal;
  let hi = maxVal;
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
  if (count <= maxLabels) {
    return Array.from({ length: count }, (_, i) => i);
  }
  const indices = new Set([0, count - 1]);
  const innerSlots = maxLabels - 2;
  for (let i = 1; i <= innerSlots; i++) {
    const idx = Math.round((i * (count - 1)) / (innerSlots + 1));
    indices.add(idx);
  }
  return [...indices].sort((a, b) => a - b);
}

/**
 * 1. Geometry for Layer 3 Bento Card: 5-Year Inflation Impact Sparkline/Area Chart.
 * Dimensions (460 x 148) match TaxBracketCard so both Bento cards align symmetrically.
 */
export function buildFiveYearPreviewChartGeometry(annualSalary, { compact = false } = {}) {
  const safeSalary = Math.max(0, Number(annualSalary) || 0);
  const trend = getSalaryPurchasingPowerTrend({ currentSalary: safeSalary, years: 5 });
  const hasSalary = safeSalary > 0;

  const vbW = compact ? 330 : 460;
  const vbH = compact ? 174 : 148;
  const padL = compact ? 44 : 48;
  const padR = compact ? 12 : 14;
  const padT = compact ? 22 : 24;
  const padB = compact ? 26 : 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const startCpi = trend.startPeriod.cpi;
  const rawPoints = trend.series.map((pt) => {
    // Rising salary needed each year to match the purchasing power of `safeSalary` 5 years ago
    const value = hasSalary
      ? Math.round((safeSalary * (pt.cpi / startCpi) + Number.EPSILON) * 100) / 100
      : pt.cpi;
    return {
      period: pt.period,
      yearLabel: compact ? `'${String(pt.year).slice(-2)}` : String(pt.year),
      cpi: pt.cpi,
      value,
      formatted: hasSalary ? formatChartCurrency(value) : pt.cpi.toFixed(1),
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
    `${linePath} L ${points[points.length - 1].x} ${baseY} L ${points[0].x} ${baseY} Z`;

  // Pick up to 4 clean Y ticks
  const yTickValues =
    ticks.length <= 4
      ? ticks
      : selectSpacedIndices(ticks.length, 4).map((idx) => ticks[idx]);

  const yTicks = yTickValues.map((v) => ({
    value: v,
    y: yOf(v),
    label: hasSalary ? formatChartCurrency(v) : String(Math.round(v)),
  }));

  const first = points[0];
  const last = points[points.length - 1];

  return {
    trend,
    hasSalary,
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
  };
}

/**
 * Helper: extract chronological CPI sequence between two resolved periods.
 */
function buildChronologicalSeries(from, to) {
  const isReverse = to.midpoint < from.midpoint;
  const start = isReverse ? to : from;
  const end = isReverse ? from : to;

  // Annual-only comparison
  if (start.type === 'year' && end.type === 'year') {
    return AU_CPI_YEARS.filter((y) => y >= start.year && y <= end.year).map((y) => ({
      key: String(y),
      shortLabel: String(y),
      cpi: AU_CPI_ANNUAL[String(y)],
    }));
  }

  // Financial-year-only comparison
  if (start.type === 'fy' && end.type === 'fy') {
    return AU_CPI_FINANCIAL_YEARS.filter(
      (fy) => Number(fy.slice(0, 4)) >= start.year && Number(fy.slice(0, 4)) <= end.year
    ).map((fy) => ({
      key: fy,
      shortLabel: fy,
      cpi: AU_CPI_FINANCIAL_YEAR[fy],
    }));
  }

  // Default: continuous quarterly series
  const startQKey =
    start.type === 'quarter'
      ? start.key
      : start.type === 'year'
        ? `${start.year}-Q2`
        : `${start.year}-Q4`;
  const endQKey =
    end.type === 'quarter'
      ? end.key
      : end.type === 'year'
        ? `${end.year}-Q3`
        : `${end.year + 1}-Q1`;

  const startIdx = Math.max(0, AU_CPI_QUARTERS.indexOf(startQKey));
  const endIdx = Math.max(startIdx, AU_CPI_QUARTERS.indexOf(endQKey));

  const slice = AU_CPI_QUARTERS.slice(startIdx, endIdx + 1).map((key) => ({
    key,
    shortLabel: key.slice(0, 4),
    cpi: AU_CPI_QUARTERLY[key],
  }));

  // Anchor exact endpoints if mixed granularity (e.g. calendar year -> quarter)
  if (slice.length > 0) {
    slice[0] = { key: start.key, shortLabel: String(start.year), cpi: start.cpi };
    slice[slice.length - 1] = { key: end.key, shortLabel: String(end.year), cpi: end.cpi };
  }
  return slice;
}

/**
 * 2. Geometry for /au/inflation Tab 1: Cross-Period Purchasing Power Trajectory Chart.
 */
export function buildPurchasingPowerChartGeometry({ amount, fromPeriod, toPeriod, compact = false }) {
  const result = calculatePurchasingPower({ amount, fromPeriod, toPeriod });
  const chronological = buildChronologicalSeries(result.from, result.to);
  const baseCpi = result.from.cpi;
  const safeAmount = result.amount;

  const vbW = compact ? 340 : 760;
  const vbH = compact ? 198 : 232;
  const padL = compact ? 48 : 62;
  const padR = compact ? 12 : 24;
  const padT = compact ? 24 : 28;
  const padB = compact ? 28 : 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const hasAmount = safeAmount > 0;
  const rawPoints = chronological.map((item) => {
    const equivalent = hasAmount
      ? Math.round((safeAmount * (item.cpi / baseCpi) + Number.EPSILON) * 100) / 100
      : item.cpi;
    return {
      ...item,
      value: equivalent,
      formatted: hasAmount ? formatChartCurrency(equivalent) : item.cpi.toFixed(2),
    };
  });

  const values = rawPoints.map((p) => p.value);
  const refBaseline = hasAmount ? safeAmount : baseCpi;
  const minVal = Math.min(...values, refBaseline);
  const maxVal = Math.max(...values, refBaseline);
  const { axisMin, axisMax, ticks } = computeNiceAxis(minVal * 0.96, maxVal, 4);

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
    ticks.length <= 5 ? ticks : selectSpacedIndices(ticks.length, 5).map((idx) => ticks[idx]);
  const yTicks = yTickValues.map((v) => ({
    value: v,
    y: yOf(v),
    label: hasAmount ? formatChartCurrency(v) : String(Math.round(v)),
  }));

  // Non-overlapping X ticks (enforcing min 90px gap)
  const maxXLabels = compact ? 4 : 6;
  const minXGap = compact ? 62 : 75;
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
      label: points.length <= 8 && !compact ? pt.key : pt.shortLabel,
      anchor: idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle',
    });
  }

  return {
    result,
    hasAmount,
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    baselineY: yOf(refBaseline),
    points,
    first: points[0],
    last: points[points.length - 1],
    linePath,
    areaPath,
    yTicks,
    xTicks,
  };
}

/**
 * 3. Geometry for /au/inflation Tab 2: Real Wage Check (Break-Even CPI Curve vs. Actual Salary).
 */
export function buildRealWageChartGeometry({
  pastSalary,
  currentSalary,
  pastPeriod,
  currentPeriod,
  compact = false,
}) {
  const result = compareNominalVsRealSalary({
    pastSalary,
    currentSalary,
    pastPeriod,
    currentPeriod,
  });

  const chronological = buildChronologicalSeries(result.pastPeriod, result.currentPeriod);
  const isReverse = result.currentPeriod.midpoint < result.pastPeriod.midpoint;
  const ordered = isReverse ? [...chronological].reverse() : chronological;

  const vbW = compact ? 340 : 760;
  const vbH = compact ? 196 : 222;
  const padL = compact ? 48 : 62;
  const padR = compact ? 12 : 24;
  const padT = compact ? 24 : 28;
  const padB = compact ? 28 : 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const pastCpi = result.pastPeriod.cpi;
  const n = ordered.length;

  const rawPoints = ordered.map((item, idx) => {
    const t = n > 1 ? idx / (n - 1) : 1;
    const breakEven = Math.round((result.pastSalary * (item.cpi / pastCpi) + Number.EPSILON) * 100) / 100;
    const actual = Math.round((result.pastSalary + (result.currentSalary - result.pastSalary) * t + Number.EPSILON) * 100) / 100;
    return {
      ...item,
      breakEven,
      actual,
    };
  });

  const allVals = rawPoints.flatMap((p) => [p.breakEven, p.actual]);
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const { axisMin, axisMax, ticks } = computeNiceAxis(minVal * 0.94, maxVal, 4);

  const xOf = (idx) => round1(padL + (n > 1 ? (idx / (n - 1)) * plotW : plotW / 2));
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

  // Shaded polygon between actual salary line and break-even CPI curve
  const forwardActual = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yActual}`).join(' ');
  const backwardBreakEven = [...points]
    .reverse()
    .map((p) => `L ${p.x} ${p.yBreakEven}`)
    .join(' ');
  const diffAreaPath = points.length > 1 ? `${forwardActual} ${backwardBreakEven} Z` : '';

  const yTickValues =
    ticks.length <= 5 ? ticks : selectSpacedIndices(ticks.length, 5).map((idx) => ticks[idx]);
  const yTicks = yTickValues.map((v) => ({
    value: v,
    y: yOf(v),
    label: formatChartCurrency(v),
  }));

  const maxXLabels = compact ? 4 : 6;
  const minXGap = compact ? 62 : 75;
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
      label: points.length <= 8 && !compact ? pt.key : pt.shortLabel,
      anchor: idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle',
    });
  }

  return {
    result,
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
