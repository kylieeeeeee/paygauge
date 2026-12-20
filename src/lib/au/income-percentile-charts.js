// src/lib/au/income-percentile-charts.js
// Pure inline SVG geometry builders for:
// 1. Full /au/income-percentile distribution curve (with shaded cumulative area,
//    official Median & Mean markers, and user position drop-line/dot)
// 2. Compact homepage Bento IncomePercentilePreviewCard curve
// Zero external dependencies; consumes pure numeric data directly from
// src/lib/au/income-percentile.js without altering any calculation formulas.

import { calculateIncomePercentile } from './income-percentile.js';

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

function interpolateDensityAt(curve, annualIncome) {
  if (annualIncome <= 0) return 0;
  if (annualIncome <= curve[0].annualIncome) {
    return (annualIncome / curve[0].annualIncome) * curve[0].smoothedDensity;
  }
  for (let i = 1; i < curve.length; i++) {
    if (annualIncome <= curve[i].annualIncome) {
      const a = curve[i - 1];
      const b = curve[i];
      const t = (annualIncome - a.annualIncome) / (b.annualIncome - a.annualIncome);
      return a.smoothedDensity + t * (b.smoothedDensity - a.smoothedDensity);
    }
  }
  return curve[curve.length - 1].smoothedDensity;
}

function buildDistributionGeometry({
  annualIncome,
  cohort = 'all',
  vbW,
  vbH,
  padL,
  padR,
  padT,
  padB,
  xTickValues,
}) {
  const result = calculateIncomePercentile(annualIncome, { cohort });
  const curve = result.distributionCurve;
  const maxXVal = curve[curve.length - 1].annualMax; // $364,000
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const toX = (val) => padL + (clamp(val, 0, maxXVal) / maxXVal) * plotW;
  const toY = (dens) => baseY - clamp(dens, 0, 1) * plotH;

  // Anchor curve at (0, 0) on the left and taper at (maxXVal, lastDensity) on the right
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
  const clampedIncome = clamp(result.annualIncome, 0, maxXVal);
  const userX = toX(clampedIncome);
  const userDensity = interpolateDensityAt(curve, clampedIncome);
  const userY = toY(userDensity);
  const isClampedRight = result.annualIncome > maxXVal;

  const xTicks = xTickValues.map((v) => ({
    value: v,
    x: toX(v),
    label: v === 0 ? '$0' : `$${Math.round(v / 1000)}k`,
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
    hasUserMarker: result.annualIncome > 0,
    xTicks,
    gridYs,
  };
}

/** Full-width SVG chart geometry for /au/income-percentile. */
export function buildIncomeDistributionChartGeometry(
  annualIncome,
  cohort = 'all',
  { compact = false } = {}
) {
  return buildDistributionGeometry({
    annualIncome,
    cohort,
    vbW: compact ? 340 : 680,
    vbH: compact ? 196 : 224,
    padL: compact ? 12 : 16,
    padR: compact ? 14 : 18,
    padT: 26,
    padB: 28,
    xTickValues: compact
      ? [0, 100000, 200000, 350000]
      : [0, 50000, 100000, 150000, 200000, 260000, 350000],
  });
}

/** Compact SVG preview chart geometry for homepage Bento IncomePercentilePreviewCard. */
export function buildIncomePreviewChartGeometry(
  annualIncome,
  cohort = 'all',
  { compact = false } = {}
) {
  return buildDistributionGeometry({
    annualIncome,
    cohort,
    vbW: compact ? 320 : 360,
    vbH: compact ? 164 : 136,
    padL: compact ? 10 : 12,
    padR: compact ? 10 : 12,
    padT: compact ? 18 : 16,
    padB: compact ? 24 : 22,
    xTickValues: compact ? [0, 100000, 200000, 350000] : [0, 75000, 150000, 260000, 350000],
  });
}
