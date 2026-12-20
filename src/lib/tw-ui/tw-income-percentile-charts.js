// src/lib/tw-ui/tw-income-percentile-charts.js
// Pure inline SVG geometry builders for:
// 1. Full /tw/income-percentile earnings distribution curve
// 2. Compact /tw homepage Bento TwIncomePercentilePreviewCard curve

import { calculateTwIncomePercentile } from '../tw/tw-income-percentile.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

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

function interpolateDensityAt(curve, annualSalary) {
  if (annualSalary <= 0) return 0;
  if (annualSalary <= curve[0].annualIncome) {
    return (annualSalary / curve[0].annualIncome) * curve[0].smoothedDensity;
  }
  for (let i = 1; i < curve.length; i++) {
    if (annualSalary <= curve[i].annualIncome) {
      const a = curve[i - 1];
      const b = curve[i];
      const t = (annualSalary - a.annualIncome) / (b.annualIncome - a.annualIncome);
      return a.smoothedDensity + t * (b.smoothedDensity - a.smoothedDensity);
    }
  }
  return curve[curve.length - 1].smoothedDensity;
}

function formatTickTwd(v) {
  if (v === 0) return '$0';
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return `$${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return `$${Math.round(v / 1000)}k`;
}

function buildTwDistributionGeometry({
  annualSalary,
  basis = 'all',
  vbW,
  vbH,
  padL,
  padR,
  padT,
  padB,
  xTickValues,
}) {
  const result = calculateTwIncomePercentile(annualSalary, basis);
  const curve = result.distributionCurve;
  const maxXVal = curve[curve.length - 1].annualMax; // NT$3,000,000
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const toX = (val) => padL + (clamp(val, 0, maxXVal) / maxXVal) * plotW;
  const toY = (dens) => baseY - clamp(dens, 0, 1) * plotH;

  const svgPoints = [
    { x: toX(0), y: baseY },
    ...curve.map((pt) => ({
      x: toX(pt.annualIncome),
      y: toY(pt.smoothedDensity),
    })),
    {
      x: toX(maxXVal),
      y: toY(curve[curve.length - 1].smoothedDensity * 0.78),
    },
  ];

  const linePath = buildSmoothCurvePath(svgPoints);
  const areaPath =
    `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(2)} ${baseY.toFixed(2)}` +
    ` L ${svgPoints[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`;

  const medianX = toX(result.vsMedian.officialAnnual);
  const meanX = toX(result.vsMean.officialAnnual);
  const clampedIncome = clamp(result.annualSalary, 0, maxXVal);
  const userX = toX(clampedIncome);
  const userDensity = interpolateDensityAt(curve, clampedIncome);
  const userY = toY(userDensity);
  const isClampedRight = result.annualSalary > maxXVal;

  const xTicks = xTickValues.map((v) => ({
    value: v,
    x: toX(v),
    label: formatTickTwd(v),
  }));

  const gridYs = [0.25, 0.5, 0.75, 1.0].map((frac) => ({
    y: toY(frac),
  }));

  return {
    result,
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    plotW,
    plotH,
    baseY,
    maxXVal,
    linePath,
    areaPath,
    medianX,
    meanX,
    userX,
    userY,
    isClampedRight,
    hasUserMarker: result.annualSalary > 0,
    xTicks,
    gridYs,
  };
}

/** Full-width SVG chart geometry for /tw/income-percentile. */
export function buildTwIncomeDistributionChartGeometry(
  annualSalary,
  basis = 'all',
  { compact = false } = {}
) {
  return buildTwDistributionGeometry({
    annualSalary,
    basis,
    vbW: compact ? 340 : 680,
    vbH: compact ? 196 : 224,
    padL: compact ? 12 : 16,
    padR: compact ? 14 : 18,
    padT: 26,
    padB: 28,
    xTickValues: compact
      ? [0, 1000000, 2000000, 3000000]
      : [0, 500000, 1000000, 1500000, 2000000, 2500000, 3000000],
  });
}

/** Compact SVG preview chart geometry for /tw homepage Bento TwIncomePercentilePreviewCard. */
export function buildTwIncomePreviewChartGeometry(
  annualSalary,
  basis = 'all',
  { compact = false } = {}
) {
  return buildTwDistributionGeometry({
    annualSalary,
    basis,
    vbW: compact ? 320 : 360,
    vbH: compact ? 164 : 136,
    padL: compact ? 10 : 12,
    padR: compact ? 10 : 12,
    padT: compact ? 18 : 16,
    padB: compact ? 24 : 22,
    xTickValues: compact ? [0, 1000000, 2000000, 3000000] : [0, 600000, 1200000, 2000000, 3000000],
  });
}
