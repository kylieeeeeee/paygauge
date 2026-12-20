// src/lib/tw-ui/tw-inflation-charts.js
// Pure inline SVG geometry builders for Taiwan CPI inflation charts.
// Zero DOM dependencies — runs identically during Astro SSR and live client updates.

import {
  TW_CPI_ANNUAL,
  TW_CPI_MONTHLY,
  TW_CPI_MONTHS,
  TW_CPI_YEARS,
  calculateTwPurchasingPower,
  compareTwNominalVsRealSalary,
  getTwSalaryPurchasingPowerTrend,
} from '../tw/tw-cpi.js';

function round1(n) {
  return Math.round(n * 10) / 10;
}

export function formatTwChartCurrency(val, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'NT$' : '$');
  const safe = Number.isFinite(Number(val)) ? Number(val) : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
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

function computeNiceAxis(minVal, maxVal, tickCount = 3, maxTicks = 5) {
  let lo = Number.isFinite(minVal) ? minVal : 0;
  let hi = Number.isFinite(maxVal) ? maxVal : 100;
  if (hi - lo < 1e-6) {
    const pad = Math.max(1, Math.abs(hi) * 0.15);
    lo = Math.max(0, hi - pad);
    hi = hi + pad;
  }
  const span = hi - lo;
  const paddedHi = hi + span * 0.14;
  let step = niceStep(span, tickCount);
  let axisMin = 0;
  let axisMax = 0;
  let ticks = [];

  for (let attempt = 0; attempt < 8; attempt++) {
    axisMin = Math.floor(lo / step) * step;
    if (minVal >= 0 && axisMin < 0) axisMin = 0;
    axisMax = Math.ceil(paddedHi / step) * step;
    if (axisMax <= axisMin) axisMax = axisMin + step * tickCount;

    ticks = [];
    for (let v = axisMin; v <= axisMax + step * 0.001; v += step) {
      ticks.push(Number(v.toFixed(6)));
      if (ticks.length > 20) break;
    }
    if (ticks.length <= maxTicks) break;
    step = niceStep(span + step * 0.5, Math.max(1, tickCount - 1));
    if (attempt >= 1) {
      const nextPow = Math.floor(Math.log10(step));
      const base = 10 ** nextPow;
      const frac = step / base;
      if (frac < 2) step = 2 * base;
      else if (frac < 2.5) step = 2.5 * base;
      else if (frac < 5) step = 5 * base;
      else step = 10 * base;
    }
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
 * 1. Geometry for /tw Layer 3 Bento Card: 5-Year Inflation Impact Sparkline/Area Chart.
 * Dimensions (460 x 148) match TwTaxBracketCard so Bento cards align symmetrically.
 */
export function buildTwFiveYearPreviewChartGeometry(annualSalary, { compact = false } = {}) {
  const safeSalary = Math.max(0, Number(annualSalary) || 0);
  const trend = getTwSalaryPurchasingPowerTrend({ currentSalary: safeSalary, years: 5 });
  const hasSalary = safeSalary > 0;

  const vbW = compact ? 330 : 460;
  const vbH = compact ? 174 : 148;
  const padL = compact ? 52 : 62;
  const padR = compact ? 12 : 14;
  const padT = compact ? 22 : 24;
  const padB = compact ? 26 : 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const startCpi = trend.startPeriod.cpi;
  const rawPoints = trend.series.map((pt) => {
    const value = hasSalary
      ? Math.round((safeSalary * (pt.cpi / startCpi) + Number.EPSILON) * 100) / 100
      : pt.cpi;
    return {
      period: pt.period,
      yearLabel: compact ? `'${String(pt.year).slice(-2)}` : String(pt.year),
      cpi: pt.cpi,
      value,
      formatted: hasSalary ? formatTwChartCurrency(value) : pt.cpi.toFixed(1),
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

  const yTickValues =
    ticks.length <= 4
      ? ticks
      : selectSpacedIndices(ticks.length, 4).map((idx) => ticks[idx]);

  const yTicks = yTickValues.map((v) => ({
    value: v,
    y: yOf(v),
    label: hasSalary ? formatTwChartCurrency(v) : String(Math.round(v)),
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
 * Extract chronological Taiwan CPI sequence between two resolved periods.
 */
function buildTwChronologicalSeries(from, to) {
  const isReverse = to.midpoint < from.midpoint;
  const start = isReverse ? to : from;
  const end = isReverse ? from : to;

  if (start.type === 'year' && end.type === 'year') {
    return TW_CPI_YEARS.filter((y) => y >= start.year && y <= end.year).map((y) => ({
      key: String(y),
      shortLabel: String(y),
      cpi: TW_CPI_ANNUAL[String(y)],
    }));
  }

  const startMKey = start.type === 'month' ? start.key : `${start.year}-06`;
  const endMKey = end.type === 'month' ? end.key : `${end.year}-07`;

  const startIdx = Math.max(0, TW_CPI_MONTHS.indexOf(startMKey));
  const endIdx = Math.max(startIdx, TW_CPI_MONTHS.indexOf(endMKey));

  const fullSlice = TW_CPI_MONTHS.slice(startIdx, endIdx + 1).map((key) => ({
    key,
    shortLabel: key.slice(0, 4),
    cpi: TW_CPI_MONTHLY[key],
  }));

  // Subsample cleanly if spanning many decades so SVG path stays light while keeping exact endpoints
  let slice = fullSlice;
  if (fullSlice.length > 140) {
    const stride = Math.ceil(fullSlice.length / 120);
    slice = fullSlice.filter((_, i) => i === 0 || i === fullSlice.length - 1 || i % stride === 0);
  }

  if (slice.length > 0) {
    slice[0] = { key: start.key, shortLabel: String(start.year), cpi: start.cpi };
    slice[slice.length - 1] = { key: end.key, shortLabel: String(end.year), cpi: end.cpi };
  }
  return slice;
}

/**
 * 2. Geometry for /tw/inflation Tab 1: Cross-Period Purchasing Power Trajectory Chart.
 */
export function buildTwPurchasingPowerChartGeometry({ amount, fromPeriod, toPeriod, compact = false }) {
  const result = calculateTwPurchasingPower({ amount, fromPeriod, toPeriod });
  const chronological = buildTwChronologicalSeries(result.from, result.to);
  const baseCpi = result.from.cpi;
  const safeAmount = result.amount;

  const vbW = compact ? 340 : 760;
  const vbH = compact ? 198 : 232;
  const padL = compact ? 56 : 74;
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
      formatted: hasAmount ? formatTwChartCurrency(equivalent) : item.cpi.toFixed(2),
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

  const yTicks = ticks.map((v) => ({
    value: v,
    y: yOf(v),
    label: hasAmount ? formatTwChartCurrency(v) : String(Math.round(v)),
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
 * 3. Geometry for /tw/inflation Tab 2: Real Wage Check (Break-Even CPI Curve vs. Actual Salary).
 */
export function buildTwRealWageChartGeometry({
  pastSalary,
  currentSalary,
  pastPeriod,
  currentPeriod,
  compact = false,
}) {
  const result = compareTwNominalVsRealSalary({
    pastSalary,
    currentSalary,
    pastPeriod,
    currentPeriod,
  });

  const chronological = buildTwChronologicalSeries(result.pastPeriod, result.currentPeriod);
  const isReverse = result.currentPeriod.midpoint < result.pastPeriod.midpoint;
  const ordered = isReverse ? [...chronological].reverse() : chronological;

  const vbW = compact ? 340 : 760;
  const vbH = compact ? 196 : 222;
  const padL = compact ? 56 : 74;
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
    const breakEven =
      Math.round((result.pastSalary * (item.cpi / pastCpi) + Number.EPSILON) * 100) / 100;
    const actual =
      Math.round(
        (result.pastSalary + (result.currentSalary - result.pastSalary) * t + Number.EPSILON) * 100
      ) / 100;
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

  const forwardActual = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.yActual}`).join(' ');
  const backwardBreakEven = [...points]
    .reverse()
    .map((p) => `L ${p.x} ${p.yBreakEven}`)
    .join(' ');
  const diffAreaPath = points.length > 1 ? `${forwardActual} ${backwardBreakEven} Z` : '';

  const yTicks = ticks.map((v) => ({
    value: v,
    y: yOf(v),
    label: formatTwChartCurrency(v),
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
