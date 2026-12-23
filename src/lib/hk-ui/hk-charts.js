// src/lib/hk-ui/hk-charts.js
// Pure inline SVG geometry & view-model builders for PayGauge Hong Kong (/hk).
// Consumes verified src/lib/hk/* engines directly without duplicating tax/MPF formulas.
// Zero DOM dependencies — runs identically in Astro SSR and client-side updates.

import {
  DEFAULT_HK_TAX_YEAR,
  formatHkd,
  formatHkCompact,
  getHkTaxYearSchedule,
} from '../hk/hk-tax.js';
import {
  HK_CPI_YEARS,
  calculateHkInflation,
  getHkCpiSeriesRange,
} from '../hk/hk-inflation.js';
import {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  calculateHkTaxAllocation,
} from '../hk/hk-tax-allocation.js';
import {
  HK_GHS_BRACKETS,
  HK_GHS_EXCL_FDH,
  HK_INCOME_COHORT,
  HK_INCOME_METADATA,
  calculateHkIncomePercentile,
} from '../hk/hk-income-percentile.js';
import {
  formatHkTemplate,
  getHkCalcLabels,
  getHkPolicyAreaLabel,
} from './hk-i18n.js';
import { buildRoundedStepPath } from '../charts/tax-step-chart-animator.js';

function round1(n) {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 1. Compute HK 100% nominal gross split segments for Hero split bar & Donut chart.
 * Conservation: net + tax + mpf + tvc === gross (100% fill).
 */
export function getHkGrossSplit(res) {
  const a = res?.annual || {};
  const gross = Math.max(0, Number(a.gross) || 0);
  const net = Math.max(0, Number(a.netPay) || 0);
  const tax = Math.max(0, Number(a.salariesTax) || 0);
  const mpf = Math.max(0, Number(a.mpfEmployee) || 0);
  const tvc = Math.max(0, Number(a.tvc) || 0);

  const pctOf = (amount) => (gross > 0 ? (amount / gross) * 100 : 0);

  const segments = [
    { key: 'net', amount: net, pct: pctOf(net), alwaysShow: true },
    { key: 'tax', amount: tax, pct: pctOf(tax), alwaysShow: true },
    { key: 'mpf', amount: mpf, pct: pctOf(mpf), alwaysShow: true },
    { key: 'tvc', amount: tvc, pct: pctOf(tvc), alwaysShow: false },
  ];

  const hasFill = gross > 0 && segments.some((s) => s.amount > 0);
  return { gross, segments, hasFill };
}

/**
 * 2. Compute MPF Cap Band view-model for VisualDashboard right card.
 * Uses statutory annual employee cap (maxMonthly * 5% * 12 = $18,000 currently)
 * and combined cap (EE + ER = $36,000 currently) to show exact proportion.
 */
export function getHkMpfBandBreakdown(res) {
  const mpf = res?.mpf || {};
  const applicable = Boolean(res?.applicable?.mpfEmployee);
  const exempt = Boolean(res?.applicable?.mpfExempt);
  const preMpf = !res?.applicable?.mpfExemptToggle;
  const maxMonthly = preMpf ? 0 : (Number(mpf.maxMonthly) || 30000);
  const minMonthly = preMpf ? 0 : (Number(mpf.minMonthly) || 7100);
  const rate = preMpf ? 0 : (Number(mpf.rate) || 0.05);
  const annualEmployeeCap = round2(maxMonthly * rate * 12);
  const annualCombinedCap = round2(annualEmployeeCap * 2);

  const employeeAnnual = Math.max(0, Number(res?.annual?.mpfEmployee) || 0);
  const employerAnnual = Math.max(0, Number(res?.annual?.mpfEmployer) || 0);
  const totalMandatory = round2(employeeAnnual + employerAnnual);
  const remainingCombinedCap = preMpf
    ? 0
    : Math.max(0, round2(annualCombinedCap - totalMandatory));

  const usedPct =
    applicable && annualCombinedCap > 0
      ? Math.min(100, round2((totalMandatory / annualCombinedCap) * 100))
      : 0;
  const eePctOfCap =
    applicable && annualCombinedCap > 0
      ? Math.min(100, round2((employeeAnnual / annualCombinedCap) * 100))
      : 0;
  const erPctOfCap =
    applicable && annualCombinedCap > 0
      ? Math.min(Math.max(0, 100 - eePctOfCap), round2((employerAnnual / annualCombinedCap) * 100))
      : 0;

  const isBelowMin =
    applicable &&
    Number(res?.monthly?.gross || 0) > 0 &&
    Number(res?.monthly?.gross || 0) < minMonthly;

  return {
    applicable,
    exempt,
    preMpf,
    minMonthly,
    maxMonthly,
    annualEmployeeCap,
    annualCombinedCap,
    remainingCombinedCap,
    employeeAnnual,
    employerAnnual,
    totalMandatory,
    usedPct,
    eePctOfCap,
    erPctOfCap,
    isBelowMin,
  };
}

/**
 * 3. Bento Card 1: Salaries Tax Progressive Step Chart (460 x 148, matching AU TaxBracketCard).
 */
export function buildHkTaxStepChartGeometry(res, { compact = false } = {}) {
  const taxYear = res?.taxYear || DEFAULT_HK_TAX_YEAR;
  const schedule = getHkTaxYearSchedule(taxYear);
  const brackets = schedule.progressiveBrackets || [];
  const nci = Math.max(0, Number(res?.tax?.netChargeableIncome) || 0);
  const isExempt = Boolean(res?.applicable?.isSixtyDayExempt);
  const usedStandard = Boolean(res?.tax?.usedStandardRate);

  const vbW = compact ? 330 : 460;
  const vbH = compact ? 174 : 148;
  const padL = 34;
  const padR = compact ? 12 : 14;
  const padT = compact ? 20 : 18;
  const padB = compact ? 26 : 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const topBracket = brackets[brackets.length - 1] || { min: 200000, rate: 0.17 };
  const baseDomain = Math.max(260000, Math.ceil((topBracket.min * 1.45) / 10000) * 10000);
  const domainMax = Math.max(baseDomain, nci > baseDomain ? Math.ceil((nci * 1.12) / 50000) * 50000 : baseDomain);
  const maxRate = Math.max(0.20, ...brackets.map((b) => b.rate)) + 0.02;

  const xOf = (val) => round1(padL + (clamp(val, 0, domainMax) / domainMax) * plotW);
  const yOf = (rate) => round1(baseY - (clamp(rate, 0, maxRate) / maxRate) * plotH);

  // Build step polyline points
  const pts = [];
  const stepSegments = [];
  let activeIndex = -1;

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    const x1 = xOf(b.min);
    const x2 = xOf(b.max === null ? domainMax : b.max);
    const y = yOf(b.rate);
    if (i === 0) {
      pts.push([x1, y]);
    } else {
      pts.push([x1, y]);
    }
    pts.push([x2, y]);

    const isCurrent = !isExempt && nci > 0 && res?.tax?.progressiveBracketIndex === i;
    if (isCurrent) activeIndex = i;

    stepSegments.push({
      index: i,
      x1,
      x2,
      midX: round1((x1 + x2) / 2),
      width: round1(x2 - x1),
      y,
      rateLabel: `${Math.round(b.rate * 1000) / 10}%`,
      isCurrent,
    });
  }

  const fullLinePath = buildRoundedStepPath(pts, 4);
  const fullAreaPath = `${fullLinePath} L ${pts[pts.length - 1][0]} ${baseY} L ${pts[0][0]} ${baseY} Z`;

  const hasUserMarker = !isExempt && nci > 0;
  const userX = xOf(nci);
  const activeBracket = activeIndex >= 0 ? brackets[activeIndex] : brackets[0];
  const userY = yOf(activeBracket ? activeBracket.rate : 0);
  const isTopBracket = activeIndex === brackets.length - 1;

  const yTickRates = [0, 0.05, 0.10, 0.15, 0.20].filter((r) => r <= maxRate + 0.001);
  const yTicks = yTickRates.map((r) => ({
    rate: r,
    y: yOf(r),
    label: `${Math.round(r * 100)}%`,
  }));

  const xTickVals = [0, 50000, 100000, 150000, 200000].filter((v) => v <= domainMax);
  const minXGap = compact ? 52 : 25;
  const xTicks = [];
  for (const v of xTickVals) {
    const x = xOf(v);
    const prev = xTicks[xTicks.length - 1];
    if (prev && Math.abs(x - prev.x) < minXGap) continue;
    xTicks.push({
      value: v,
      x,
      label: v === 0 ? '$0' : formatHkCompact(v),
    });
  }

  return {
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    fullLinePath,
    fullAreaPath,
    stepSegments,
    yTicks,
    xTicks,
    hasUserMarker,
    usedStandard,
    userX,
    userY,
    isTopBracket,
    initialClipWidth: !hasUserMarker ? 0 : isTopBracket ? vbW : userX,
  };
}

/**
 * 4. Bento Card 2: 5-Year Hong Kong Composite CPI Inflation Preview (460 x 148).
 */
export function buildHkFiveYearInflationPreviewGeometry(annualSalary, { compact = false } = {}) {
  const safeSalary = Math.max(0, Number(annualSalary) || 0);
  const hasSalary = safeSalary > 0;
  const latestYear = Number(HK_CPI_YEARS[HK_CPI_YEARS.length - 1]); // 2025
  const startYear = latestYear - 5; // 2020
  const slice = getHkCpiSeriesRange(startYear, latestYear, 'composite');
  const inf = calculateHkInflation({
    amount: hasSalary ? safeSalary : 100,
    startPeriod: String(startYear),
    endPeriod: String(latestYear),
    series: 'composite',
  });

  const vbW = compact ? 330 : 460;
  const vbH = compact ? 174 : 148;
  const padL = compact ? 44 : 48;
  const padR = compact ? 12 : 14;
  const padT = compact ? 22 : 24;
  const padB = compact ? 26 : 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const startCpi = slice[0]?.cpi || 100;
  const rawPoints = slice.map((pt) => {
    const value = hasSalary ? round2(safeSalary * (pt.cpi / startCpi)) : pt.cpi;
    return {
      year: pt.year,
      yearLabel: compact ? `'${String(pt.year).slice(-2)}` : String(pt.year),
      cpi: pt.cpi,
      value,
      formatted: hasSalary ? formatHkCompact(value) : pt.cpi.toFixed(1),
    };
  });

  const values = rawPoints.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);
  const axisMin = Math.max(0, minVal - span * 0.25);
  const axisMax = maxVal + span * 0.3;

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
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${baseY} L ${points[0].x} ${baseY} Z`;

  const yTicks = [0, 0.5, 1].map((frac) => {
    const v = axisMin + frac * (axisMax - axisMin);
    return {
      value: v,
      y: yOf(v),
      label: hasSalary ? formatHkCompact(v) : v.toFixed(0),
    };
  });

  return {
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    baselineY: points[0].y,
    points,
    first: points[0],
    last: points[points.length - 1],
    linePath,
    areaPath,
    yTicks,
    cumulativeInflationPercent: inf.cumulativeInflationPercent,
    startYear,
    endYear: latestYear,
  };
}

/**
 * 5. Bento Card 3: Hong Kong Government Tax Allocation Preview (Top 4 + Other 6).
 */
const BAR_TONES = Object.freeze([
  'var(--accent)',
  'var(--chart-super)',
  'var(--warn)',
  'var(--chart-super-sac)',
  'var(--text-3)',
]);

function estimateSvgLabelWidth(text, fontSize) {
  let w = 0;
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x2e80 && cp <= 0x9fff) w += fontSize * 1.05;
    else if (cp >= 0xac00 && cp <= 0xd7af) w += fontSize * 0.98;
    else if (cp >= 0x3040 && cp <= 0x30ff) w += fontSize * 1.0;
    else if (cp >= 0x0e00 && cp <= 0x0e7f) w += fontSize * 0.52;
    else if (ch === ' ') w += fontSize * 0.28;
    else w += fontSize * 0.58;
  }
  return w;
}

export function buildHkTaxAllocationPreviewGeometry(annualTax, lang = 'en') {
  const allocation = calculateHkTaxAllocation({
    annualTax: Math.max(0, Number(annualTax) || 0),
    year: DEFAULT_HK_BUDGET_YEAR,
    scope: DEFAULT_HK_BUDGET_SCOPE,
  });
  const labels = getHkCalcLabels(lang);
  const ranked = allocation.rankedItems;
  const top4 = ranked.slice(0, 4);
  const rest = ranked.slice(4);

  const items = top4.map((item, idx) => ({
    id: item.id,
    label: getHkPolicyAreaLabel(item.id, lang),
    sharePct: item.sharePercent,
    annual: item.annualAmount,
    annualLabel: allocation.isZeroTax ? `${item.sharePercent.toFixed(1)}%` : formatHkd(item.annualAmount),
    color: BAR_TONES[idx % BAR_TONES.length],
  }));

  if (rest.length > 0) {
    const restShare = round2(rest.reduce((s, r) => s + r.sharePercent, 0));
    const restAnnual = rest.reduce((s, r) => s + r.annualAmount, 0);
    items.push({
      id: 'other',
      label: formatHkTemplate(labels.taxAllocOther, { count: rest.length }),
      sharePct: restShare,
      annual: restAnnual,
      annualLabel: allocation.isZeroTax ? `${restShare.toFixed(1)}%` : formatHkd(restAnnual),
      color: BAR_TONES[4],
    });
  }

  const maxShare = Math.max(...items.map((x) => x.sharePct), 1);
  const vbW = 460;
  const rowH = 26;
  const padT = 9;
  const padB = 9;
  const widest = Math.max(...items.map((x) => estimateSvgLabelWidth(x.label, 10)), 0);
  const barStartX = Math.max(106, Math.min(168, Math.ceil(widest + 12)));
  const rightValuePad = 66;
  const barMaxW = vbW - barStartX - rightValuePad;
  const barH = 9;
  const vbH = padT + items.length * rowH + padB;

  const rows = items.map((item, idx) => {
    const yCenter = padT + idx * rowH + rowH / 2;
    const barY = yCenter - barH / 2;
    const barW = Math.max(4, round2((item.sharePct / maxShare) * barMaxW));
    return {
      ...item,
      index: idx,
      yCenter,
      barY,
      barH,
      barX: barStartX,
      barW,
      barMaxW,
      valueX: vbW - 2,
    };
  });

  return {
    allocation,
    vbW,
    vbH,
    rows,
    totalBadge: formatHkd(allocation.annualTax),
  };
}

/**
 * 6. Bento Card 4: Hong Kong Income Percentile Preview Curve (exclFdh cohort, 460 x 148).
 */
function buildSmoothCurvePath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function buildHkIncomePreviewChartGeometry(annualSalary, { compact = false } = {}) {
  const safeAnnual = Math.max(0, Number(annualSalary) || 0);
  const result = calculateHkIncomePercentile({
    annualEarnings: safeAnnual,
    inputMode: 'annual',
    cohort: HK_INCOME_COHORT.EXCL_FDH,
  });

  const periodRow = HK_GHS_EXCL_FDH[result.period] || HK_GHS_EXCL_FDH[HK_INCOME_METADATA.defaultPeriod];
  const counts = periodRow.both;

  // Build normalized density curve across monthly brackets up to $100k/mo ($1.2M/yr)
  const maxXMonthly = 100000;
  const rawPts = [];
  for (let i = 0; i < HK_GHS_BRACKETS.length - 1; i++) {
    const b = HK_GHS_BRACKETS[i];
    const width = Math.max(1000, (b.max + 1) - b.min);
    const mid = b.min + width / 2;
    const density = (counts[i] || 0) / (width / 1000);
    rawPts.push({ monthly: mid, density });
  }
  // Smooth with 3-point moving average
  const smoothed = rawPts.map((pt, i) => {
    const prev = rawPts[Math.max(0, i - 1)].density;
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)].density;
    return { monthly: pt.monthly, density: (prev + pt.density * 2 + next) / 4 };
  });
  const maxDens = Math.max(...smoothed.map((p) => p.density), 1);
  const curve = smoothed.map((p) => ({
    monthly: p.monthly,
    norm: p.density / maxDens,
  }));

  const vbW = compact ? 320 : 460;
  const vbH = compact ? 164 : 148;
  const padL = compact ? 10 : 12;
  const padR = compact ? 10 : 12;
  const padT = compact ? 18 : 16;
  const padB = 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const toX = (m) => padL + (clamp(m, 0, maxXMonthly) / maxXMonthly) * plotW;
  const toY = (norm) => baseY - clamp(norm, 0, 1) * plotH;

  const svgPoints = [
    { x: toX(0), y: baseY },
    ...curve.map((pt) => ({ x: toX(pt.monthly), y: toY(pt.norm) })),
    { x: toX(maxXMonthly), y: toY(curve[curve.length - 1].norm * 0.72) },
  ];

  const linePath = buildSmoothCurvePath(svgPoints);
  const areaPath =
    `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(2)} ${baseY.toFixed(2)}` +
    ` L ${svgPoints[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`;

  const medianX = toX(result.medianMonthly);
  const userMonthly = clamp(result.monthlyEarnings, 0, maxXMonthly);
  const userX = toX(userMonthly);

  // Interpolate userY on curve
  let userNorm = curve[curve.length - 1].norm * 0.72;
  if (userMonthly <= curve[0].monthly) {
    userNorm = (userMonthly / curve[0].monthly) * curve[0].norm;
  } else {
    for (let i = 1; i < curve.length; i++) {
      if (userMonthly <= curve[i].monthly) {
        const a = curve[i - 1];
        const b = curve[i];
        const t = (userMonthly - a.monthly) / Math.max(1, b.monthly - a.monthly);
        userNorm = a.norm + t * (b.norm - a.norm);
        break;
      }
    }
  }
  const userY = toY(userNorm);

  const xTickValues = compact
    ? [0, 30000, 60000, 100000]
    : [0, 20000, 40000, 60000, 80000, 100000];
  const xTicks = xTickValues.map((m) => ({
    value: m,
    x: toX(m),
    label: m === 0 ? '$0' : m === 100000 ? '$100k+' : `$${m / 1000}k`,
  }));

  return {
    result,
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    linePath,
    areaPath,
    medianX,
    userX,
    userY,
    hasUserMarker: result.monthlyEarnings > 0,
    xTicks,
  };
}
