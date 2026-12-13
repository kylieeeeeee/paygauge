// src/lib/au-insights.js
// Pure UI derivation & visualization helpers built on top of the verified
// `au-tax.js` engine. Does not alter any core tax formulas.

import { calculateAuSalary, getTaxTable } from './au-tax.js';

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatRatePct(rate) {
  return String(Number((rate * 100).toFixed(2)));
}

export function formatCompactAud(n) {
  const abs = Math.abs(n);
  if (abs >= 1000000) {
    return '$' + Number((n / 1000000).toFixed(2)) + 'M';
  }
  if (abs >= 1000) {
    const k = n / 1000;
    return '$' + (Number.isInteger(k) ? k : Number(k.toFixed(1))) + 'k';
  }
  return '$' + Math.round(n).toLocaleString('en-AU');
}

/**
 * Estimate annual income tax saved by pre-tax salary sacrifice to super,
 * comparing baseline (salarySacrifice = 0) against current result.
 */
export function getSalarySacrificeSavings(input, currentRes) {
  const sacrifice = currentRes?.annual?.salarySacrifice ?? 0;
  if (sacrifice <= 0) {
    return {
      salarySacrifice: 0,
      incomeTaxSaved: 0,
      totalTaxSaved: 0,
    };
  }

  const baseline = calculateAuSalary({
    ...input,
    salarySacrifice: 0,
    maximiseConcessionalSuper: false,
  });

  const incomeTaxSaved = Math.max(
    0,
    round2(baseline.annual.incomeTax - currentRes.annual.incomeTax)
  );
  const totalTaxSaved = Math.max(
    0,
    round2(baseline.annual.totalTax - currentRes.annual.totalTax)
  );

  return {
    salarySacrifice: sacrifice,
    incomeTaxSaved,
    totalTaxSaved,
  };
}

/**
 * Compute Total Compensation Donut breakdown and Concessional Super Cap status.
 * Note: Net Pay + Total Tax + Total Super === Gross + Employer Super (exact).
 */
export function getTotalPackageBreakdown(res) {
  const a = res.annual;
  const totalPackage = round2(a.gross + a.superannuation);
  const netPay = Math.max(0, a.netPay);
  const totalTax = Math.max(0, a.totalTax);
  const totalSuper = Math.max(0, a.totalSuperannuation);
  const employerSuper = Math.max(0, a.superannuation);
  const salarySacrifice = Math.max(0, a.salarySacrifice);

  const safeDiv = (v) => (totalPackage > 0 ? round2((v / totalPackage) * 100) : 0);
  const netPct = safeDiv(netPay);
  const taxPct = safeDiv(totalTax);
  const superPct = totalPackage > 0 ? Math.max(0, round2(100 - netPct - taxPct)) : 0;

  const concessionalCap = res.flags?.concessionalCap ?? 32500;
  const remainingCap = Math.max(0, round2(concessionalCap - totalSuper));
  const excessCap = Math.max(0, round2(totalSuper - concessionalCap));
  const capExceeded = totalSuper > concessionalCap;
  const usedPct = concessionalCap > 0 ? round2((totalSuper / concessionalCap) * 100) : 0;
  let employerPctOfCap =
    concessionalCap > 0 ? Math.min(100, round2((employerSuper / concessionalCap) * 100)) : 0;
  let sacrificePctOfCap =
    concessionalCap > 0
      ? Math.min(Math.max(0, 100 - employerPctOfCap), round2((salarySacrifice / concessionalCap) * 100))
      : 0;

  // Ensure the bar fills 100% edge-to-edge whenever usage displays as 100.0% or above
  if (usedPct >= 99.95 && totalSuper > 0) {
    if (salarySacrifice <= 0) {
      employerPctOfCap = 100;
      sacrificePctOfCap = 0;
    } else if (employerSuper <= 0) {
      employerPctOfCap = 0;
      sacrificePctOfCap = 100;
    } else {
      if (capExceeded) {
        employerPctOfCap = Math.min(100, round2((employerSuper / totalSuper) * 100));
      }
      sacrificePctOfCap = round2(Math.max(0, 100 - employerPctOfCap));
    }
  }

  return {
    totalPackage,
    netPay,
    totalTax,
    totalSuper,
    employerSuper,
    salarySacrifice,
    netPct,
    taxPct,
    superPct,
    concessionalCap,
    remainingCap,
    excessCap,
    capExceeded,
    usedPct,
    employerPctOfCap,
    sacrificePctOfCap,
  };
}

/**
 * Determine which marginal tax bracket the user's taxable income falls into
 * for the active financial year and residency status.
 */
export function getMarginalBracketInfo(taxableIncome, financialYear, residency = 'resident') {
  const table = getTaxTable(financialYear);
  const brackets = table.brackets[residency] || table.brackets.resident;
  const income = Math.max(0, Number(taxableIncome) || 0);

  let currentIndex = 0;
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    if (income > b.threshold && (b.limit === null || income <= b.limit)) {
      currentIndex = i;
      break;
    }
    if (b.limit === null && income > b.threshold) {
      currentIndex = i;
      break;
    }
  }
  if (income === 0) {
    currentIndex = 0;
  }

  const current = brackets[currentIndex];
  const next = brackets[currentIndex + 1] ?? null;

  let progressInBracket = 0;
  if (income > 0) {
    if (current.limit !== null) {
      const span = Math.max(1, current.limit - current.threshold);
      progressInBracket = Math.min(100, Math.max(0, ((income - current.threshold) / span) * 100));
    } else {
      // Open-ended top bracket: once reached, there is no higher bracket — fill 100% immediately
      progressInBracket = 100;
    }
  }

  const amountToNext =
    current.limit !== null ? Math.max(0, round2(current.limit - income)) : null;

  return {
    brackets,
    currentIndex,
    current,
    next,
    taxableIncome: income,
    marginalRate: current.rate,
    marginalPct: formatRatePct(current.rate),
    progressInBracket: round2(progressInBracket),
    amountToNext,
    isTopBracket: current.limit === null,
  };
}

/**
 * Build deterministic SVG geometry for the minimalist stepped/area
 * Income Tax marginal rate chart (viewBox 420 x 176).
 */
export function buildTaxStepChartGeometry(taxableIncome, financialYear, residency = 'resident') {
  const info = getMarginalBracketInfo(taxableIncome, financialYear, residency);
  const { brackets, currentIndex, current } = info;
  const income = info.taxableIncome;

  const vbW = 460;
  const vbH = 148;
  const padL = 34;
  const padR = 14;
  const padT = 18;
  const padB = 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const topBracket = brackets[brackets.length - 1];
  const baseDomain = Math.max(240000, Math.ceil((topBracket.threshold * 1.32) / 10000) * 10000);
  const xMax = baseDomain;
  const yMax = 0.50; // 50% top axis (Australian top rate is 45%)

  const xOf = (val) => round2(padL + (Math.min(Math.max(val, 0), xMax) / xMax) * plotW);
  const yOf = (rate) => round2(padT + plotH - (Math.min(Math.max(rate, 0), yMax) / yMax) * plotH);
  const baseY = yOf(0);

  // Full stepped schedule path
  const fullLinePts = [];
  const stepSegments = [];
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    const segStart = b.threshold;
    const segEnd = b.limit === null ? xMax : Math.min(b.limit, xMax);
    const x1 = xOf(segStart);
    const x2 = xOf(segEnd);
    const y = yOf(b.rate);
    if (i === 0) {
      fullLinePts.push(`M ${x1} ${y}`);
    } else {
      fullLinePts.push(`L ${x1} ${y}`);
    }
    fullLinePts.push(`L ${x2} ${y}`);

    stepSegments.push({
      index: i,
      threshold: b.threshold,
      limit: b.limit,
      rate: b.rate,
      rateLabel: `${formatRatePct(b.rate)}%`,
      x1,
      x2,
      midX: round2((x1 + x2) / 2),
      width: round2(x2 - x1),
      y,
      isCurrent: i === currentIndex && income > 0,
      isPassed: i < currentIndex && income > 0,
    });
  }

  const fullLinePath = fullLinePts.join(' ');
  const fullAreaPath = `${fullLinePath} L ${xOf(xMax)} ${baseY} L ${xOf(0)} ${baseY} Z`;

  // Active filled stepped path from $0 up to user's taxable income
  // When in the open-ended top bracket, fill all the way to the right edge (no grey tail).
  let activeLinePath = '';
  let activeAreaPath = '';
  const fillToEnd = info.isTopBracket && income > 0;
  const userX = fillToEnd ? xOf(xMax) : xOf(income);
  const userY = yOf(current.rate);

  if (income > 0) {
    const activePts = [];
    for (let i = 0; i <= currentIndex; i++) {
      const b = brackets[i];
      const segStart = b.threshold;
      const segEnd =
        i === currentIndex ? (fillToEnd ? xMax : Math.min(income, xMax)) : b.limit;
      const x1 = xOf(segStart);
      const x2 = xOf(segEnd);
      const y = yOf(b.rate);
      if (i === 0) {
        activePts.push(`M ${x1} ${y}`);
      } else {
        activePts.push(`L ${x1} ${y}`);
      }
      activePts.push(`L ${x2} ${y}`);
    }
    activeLinePath = activePts.join(' ');
    activeAreaPath = `${activeLinePath} L ${userX} ${baseY} L ${xOf(0)} ${baseY} Z`;
  }

  // Y gridlines
  const yTicks = [0, 0.15, 0.30, 0.45].map((rate) => ({
    rate,
    label: `${Math.round(rate * 100)}%`,
    y: yOf(rate),
  }));

  // X ticks: $0 plus each non-zero bracket threshold, filtered for spacing
  const rawXValues = [0, ...brackets.map((b) => b.threshold).filter((t) => t > 0)];
  const xTicks = [];
  for (const val of rawXValues) {
    const x = xOf(val);
    if (xTicks.length === 0 || x - xTicks[xTicks.length - 1].x >= 25) {
      xTicks.push({
        value: val,
        label: val === 0 ? '$0' : formatCompactAud(val),
        x,
      });
    }
  }

  return {
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    xMax,
    info,
    fullLinePath,
    fullAreaPath,
    activeLinePath,
    activeAreaPath,
    stepSegments,
    yTicks,
    xTicks,
    userX,
    userY,
    hasUserMarker: income > 0,
    showDropLine: income > 0 && !info.isTopBracket,
    userLabel: formatCompactAud(income),
  };
}
