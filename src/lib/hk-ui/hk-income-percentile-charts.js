// src/lib/hk-ui/hk-income-percentile-charts.js
// Pure inline SVG distribution curve geometry for /hk/income-percentile.
// Consumes official C&SD GHS 2026 Q1 & AEHS 2025 data from src/lib/hk/hk-income-percentile.js.

import {
  HK_GHS_ALL,
  HK_GHS_BRACKETS,
  HK_GHS_EXCL_FDH,
  HK_INCOME_COHORT,
  HK_INCOME_METADATA,
  calculateHkIncomePercentile,
  normalizeHkIncomeCohort,
} from '../hk/hk-income-percentile.js';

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

function buildDensityCurve(cohort) {
  const cleanCohort = normalizeHkIncomeCohort(cohort);
  const table = cleanCohort === HK_INCOME_COHORT.ALL ? HK_GHS_ALL : HK_GHS_EXCL_FDH;
  const row = table[HK_INCOME_METADATA.defaultPeriod];
  const counts = row.both;
  const total = counts.reduce((a, b) => a + b, 0) || 1;

  // Build density per $1,000/month width for each bracket
  const rawPts = [];
  for (let i = 0; i < HK_GHS_BRACKETS.length; i++) {
    const b = HK_GHS_BRACKETS[i];
    const lo = b.min;
    const hi = b.max === null ? 150000 : b.max + 1;
    const width = Math.max(1000, hi - lo);
    const midAnnual = ((lo + hi) / 2) * 12;
    const density = (counts[i] / total) / (width / 1000);
    rawPts.push({ annualIncome: midAnnual, density });
  }

  // Smooth with 3-point weighted moving average
  const smoothed = rawPts.map((pt, i) => {
    const prev = rawPts[Math.max(0, i - 1)].density;
    const curr = pt.density;
    const next = rawPts[Math.min(rawPts.length - 1, i + 1)].density;
    return {
      annualIncome: pt.annualIncome,
      density: prev * 0.2 + curr * 0.6 + next * 0.2,
    };
  });

  const maxDens = Math.max(...smoothed.map((p) => p.density), 1e-9);
  return smoothed.map((p) => ({
    annualIncome: p.annualIncome,
    smoothedDensity: p.density / maxDens,
  }));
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
      const t = (annualIncome - a.annualIncome) / Math.max(1, b.annualIncome - a.annualIncome);
      return a.smoothedDensity + t * (b.smoothedDensity - a.smoothedDensity);
    }
  }
  return curve[curve.length - 1].smoothedDensity * 0.7;
}

export function buildHkIncomeDistributionChartGeometry(
  annualSalary,
  cohort = HK_INCOME_COHORT.EXCL_FDH,
  { compact = false } = {}
) {
  const cleanCohort = normalizeHkIncomeCohort(cohort);
  const result = calculateHkIncomePercentile({
    annualEarnings: Math.max(0, Number(annualSalary) || 0),
    inputMode: 'annual',
    cohort: cleanCohort,
  });

  const curve = buildDensityCurve(cleanCohort);
  const maxXVal = 1500000; // $1.5M/yr ($125k/mo) covers full interior + upper tail clearly
  const vbW = compact ? 340 : 680;
  const vbH = compact ? 196 : 224;
  const padL = compact ? 12 : 16;
  const padR = compact ? 14 : 18;
  const padT = 26;
  const padB = 28;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const baseY = padT + plotH;

  const toX = (val) => padL + (clamp(val, 0, maxXVal) / maxXVal) * plotW;
  const toY = (dens) => baseY - clamp(dens, 0, 1) * plotH;

  const svgPoints = [
    { x: toX(0), y: baseY },
    ...curve
      .filter((pt) => pt.annualIncome <= maxXVal)
      .map((pt) => ({
        x: toX(pt.annualIncome),
        y: toY(pt.smoothedDensity),
      })),
    {
      x: toX(maxXVal),
      y: toY(interpolateDensityAt(curve, maxXVal)),
    },
  ];

  const linePath = buildSmoothCurvePath(svgPoints);
  const areaPath =
    `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(2)} ${baseY.toFixed(2)}` +
    ` L ${svgPoints[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`;

  const medianAnnual = result.medianMonthly * 12;
  const aehsMonthlyP50 = result.aehsBenchmark?.all?.p50 ?? result.aehsBenchmark?.p50 ?? 0;
  const aehsMedianAnnual = aehsMonthlyP50 * 12;

  const medianX = toX(medianAnnual);
  const aehsX = toX(aehsMedianAnnual);
  const clampedIncome = clamp(result.annualEquivalent, 0, maxXVal);
  const userX = toX(clampedIncome);
  const userY = toY(interpolateDensityAt(curve, clampedIncome));

  const xTickValues = compact
    ? [0, 500000, 1000000, 1500000]
    : [0, 240000, 480000, 720000, 960000, 1200000, 1500000];
  const xTicks = xTickValues.map((v) => ({
    value: v,
    x: toX(v),
    label: v === 0 ? '$0' : v >= 1000000 ? `$${Number((v / 1000000).toFixed(1))}M` : `$${Math.round(v / 1000)}k`,
  }));

  const gridYs = [0.25, 0.5, 0.75, 1.0].map((frac) => ({ y: toY(frac) }));

  return {
    result,
    medianAnnual,
    aehsMedianAnnual,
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
    aehsX,
    userX,
    userY,
    hasUserMarker: result.annualEquivalent > 0,
    xTicks,
    gridYs,
  };
}
