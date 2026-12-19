// src/lib/tw/tw-insights.js
// Pure UI derivation and SVG chart geometry helpers for Taiwan (/tw & /tw/tax-rates),
// cloned 1:1 from src/lib/au-insights.js & src/lib/au/tax-rates-data.js.
// Strictly reads from verified official formulas/tables in `tw-tax.js` without altering them.

import {
  DEFAULT_TW_TAX_YEAR,
  SUPPORTED_TW_TAX_YEARS,
  TW_SOURCES,
  calculateTwSalary,
  getTwTaxTable,
  normalizeTwTaxYear,
  resolveIncomeTaxSchedule,
  resolveNhiSchedule,
} from './tw-tax.js';

export const DEFAULT_TW_MONTHLY_SALARY = 60000;
export const DEFAULT_TW_TAX_RATES_SALARY = 1200000;
export const TW_VALID_RESIDENCIES = Object.freeze(['resident', 'nonResident']);
export const TW_PENSION_ANNUAL_COMBINED_CAP = 216000; // NT$150,000 * 12% * 12 months
export const TW_PENSION_ANNUAL_VOLUNTARY_CAP = 108000; // NT$150,000 * 6% * 12 months
export const TW_RESIDENT_DEFAULT_DOMAIN = 6500000;
export const TW_NON_RESIDENT_DEFAULT_DOMAIN = 1500000;
export const TW_CALC_SLIDER_DEFAULT_MAX = 3000000;

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatTwRatePct(rate) {
  return String(Number((rate * 100).toFixed(2)));
}

export function formatCompactTwd(n) {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  if (abs >= 1000000) {
    return 'NT$' + Number((num / 1000000).toFixed(2)) + 'M';
  }
  if (abs >= 1000) {
    const k = num / 1000;
    return 'NT$' + (Number.isInteger(k) ? k : Number(k.toFixed(1))) + 'k';
  }
  return 'NT$' + Math.round(num).toLocaleString('zh-TW');
}

export function normalizeTwResidency(residency) {
  return residency === 'nonResident' || residency === 'non_resident' ? 'nonResident' : 'resident';
}

export function normalizeTwSalary(salary) {
  const n = Number(salary);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

export function getTwDefaultChartDomain(residency = 'resident') {
  return normalizeTwResidency(residency) === 'nonResident'
    ? TW_NON_RESIDENT_DEFAULT_DOMAIN
    : TW_RESIDENT_DEFAULT_DOMAIN;
}

export function getTwSliderMaxForSalary(salary, defaultMax = TW_CALC_SLIDER_DEFAULT_MAX) {
  const safeVal = Math.max(0, Math.round(Number(salary) || 0));
  const stepUnit = defaultMax <= 1500000 ? 250000 : 500000;
  return Math.min(20000000, Math.max(defaultMax, Math.ceil((safeVal * 1.1) / stepUnit) * stepUnit));
}

/**
 * Compute Total Package Split (3 segments summing to 100.0% exactly) and
 * Labor Pension Cap Band metrics — exact mirror of AU's getTotalPackageBreakdown().
 * Identity: Net Pay + (Income Tax + LI + NHI + 2nd-gen NHI) + (Employer 6% + Voluntary 0-6%)
 *           === Annual Gross + Employer Labor Pension.
 */
export function getTwTotalPackageBreakdown(res) {
  const a = res.annual;
  const totalPackage = round2(a.totalCompensationIncludingPension);
  const netPay = Math.max(0, a.netPay);
  const totalTaxAndInsurance = Math.max(0, round2(a.incomeTax + a.laborInsurance + a.totalNhi));
  const employerPension = Math.max(0, a.employerPension);
  const voluntaryPension = Math.max(0, a.voluntaryPension);
  const totalPension = round2(employerPension + voluntaryPension);

  const safeDiv = (v) => (totalPackage > 0 ? round2((v / totalPackage) * 100) : 0);
  const netPct = safeDiv(netPay);
  const taxPct = safeDiv(totalTaxAndInsurance);
  const pensionPct = totalPackage > 0 ? Math.max(0, round2(100 - netPct - taxPct)) : 0;

  const combinedCap = TW_PENSION_ANNUAL_COMBINED_CAP;
  const usedPct = combinedCap > 0 ? round2((totalPension / combinedCap) * 100) : 0;
  let employerPctOfCap =
    combinedCap > 0 ? Math.min(100, round2((employerPension / combinedCap) * 100)) : 0;
  let voluntaryPctOfCap =
    combinedCap > 0
      ? Math.min(Math.max(0, 100 - employerPctOfCap), round2((voluntaryPension / combinedCap) * 100))
      : 0;

  if (usedPct >= 99.95 && totalPension > 0) {
    if (voluntaryPension <= 0) {
      employerPctOfCap = 100;
      voluntaryPctOfCap = 0;
    } else if (employerPension <= 0) {
      employerPctOfCap = 0;
      voluntaryPctOfCap = 100;
    } else {
      voluntaryPctOfCap = round2(Math.max(0, 100 - employerPctOfCap));
    }
  }

  const eligible = Boolean(res.tiers?.laborPension?.eligible);
  const tierWage = res.tiers?.laborPension?.insuredWage ?? 0;
  const activeMonths = Math.min(12, a.guaranteedMonths || 12);
  const maxVoluntaryAtTier = eligible
    ? Math.round(tierWage * 0.06 + Number.EPSILON) * activeMonths
    : 0;
  const remainingVoluntaryCap = Math.max(0, maxVoluntaryAtTier - voluntaryPension);

  return {
    totalPackage,
    netPay,
    totalTaxAndInsurance,
    totalPension,
    employerPension,
    voluntaryPension,
    netPct,
    taxPct,
    pensionPct,
    combinedCap,
    usedPct,
    employerPctOfCap,
    voluntaryPctOfCap,
    eligible,
    maxVoluntaryAtTier,
    remainingVoluntaryCap,
    voluntaryTaxSaving: res.voluntaryPensionTaxSaving ?? 0,
  };
}

/**
 * Build annual-gross-aligned bracket schedule for plotting step charts so X-axis is
 * always Annual Gross Salary (matching AU's step chart & slider lockstep).
 * - Resident: 0% tax-free threshold (exemption + std deduction + salary special deduction = NT$464k),
 *   then 5% / 12% / 20% / 30% / 40%.
 * - Non-Resident: 6% up to 12 * 1.5x minimum wage, then 18%.
 */
export function buildGrossBracketsSchedule(year = DEFAULT_TW_TAX_YEAR, residency = 'resident', extraDeductions = 0) {
  const table = getTwTaxTable(year);
  const resType = normalizeTwResidency(residency);

  if (resType === 'nonResident') {
    const annualThreshold = table.nonResidentWithholding.threshold * 12;
    return [
      {
        index: 0,
        threshold: 0,
        limit: annualThreshold,
        rate: table.nonResidentWithholding.lowRate,
        netMin: 0,
        netMax: annualThreshold,
        progressiveDifference: 0,
      },
      {
        index: 1,
        threshold: annualThreshold,
        limit: null,
        rate: table.nonResidentWithholding.highRate,
        netMin: annualThreshold,
        netMax: null,
        progressiveDifference: 0,
      },
    ];
  }

  const { schedule } = resolveIncomeTaxSchedule(table);
  const baseAllowance =
    schedule.exemption.general +
    schedule.standardDeduction.single +
    schedule.specialDeductions.salary +
    Math.max(0, Number(extraDeductions) || 0);

  const result = [
    {
      index: 0,
      threshold: 0,
      limit: baseAllowance,
      rate: 0,
      netMin: 0,
      netMax: 0,
      progressiveDifference: 0,
    },
  ];

  schedule.brackets.forEach((b, i) => {
    const prevNetMax = i === 0 ? 0 : schedule.brackets[i - 1].max;
    const grossThreshold = baseAllowance + prevNetMax;
    const grossLimit = b.max === null ? null : baseAllowance + b.max;
    result.push({
      index: i + 1,
      threshold: grossThreshold,
      limit: grossLimit,
      rate: b.rate,
      netMin: b.min,
      netMax: b.max,
      progressiveDifference: b.progressiveDifference,
    });
  });

  return result;
}

export function getTwMarginalBracketInfo(annualGross, year = DEFAULT_TW_TAX_YEAR, residency = 'resident', extraDeductions = 0) {
  const brackets = buildGrossBracketsSchedule(year, residency, extraDeductions);
  const income = Math.max(0, Number(annualGross) || 0);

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
  if (income === 0) currentIndex = 0;

  const current = brackets[currentIndex];
  const next = brackets[currentIndex + 1] ?? null;

  return {
    brackets,
    currentIndex,
    current,
    next,
    annualGross: income,
    marginalRate: current.rate,
    marginalPct: formatTwRatePct(current.rate),
    isTopBracket: current.limit === null,
  };
}

/**
 * Compute full tax rate snapshot for /tw/tax-rates (mirrors AU's getTaxRatesSnapshot).
 */
export function getTwTaxRatesSnapshot({
  salary = DEFAULT_TW_TAX_RATES_SALARY,
  year = DEFAULT_TW_TAX_YEAR,
  residency = 'resident',
} = {}) {
  const cleanYear = normalizeTwTaxYear(year);
  const resType = normalizeTwResidency(residency);
  const cleanSalary = normalizeTwSalary(salary);
  const table = getTwTaxTable(cleanYear);
  const { schedule: taxSchedule, isProvisionalFallback: taxProvisional, sourceYear: taxSourceYear } =
    resolveIncomeTaxSchedule(table);
  const { schedule: nhiSchedule, isProvisionalFallback: nhiProvisional, sourceYear: nhiSourceYear } =
    resolveNhiSchedule(table);

  const calc = calculateTwSalary({
    year: cleanYear,
    inputMode: 'annual',
    annualSalary: cleanSalary,
    guaranteedMonths: 12,
    extraBonus: 0,
    residency: resType,
  });

  const bracketInfo = getTwMarginalBracketInfo(cleanSalary, cleanYear, resType);
  const netTaxable = calc.tax.netTaxableIncome;

  let bracketRows;
  if (resType === 'resident') {
    bracketRows = taxSchedule.brackets.map((b, index) => {
      const isCurrent =
        cleanSalary > 0 &&
        netTaxable > 0 &&
        netTaxable >= b.min &&
        (b.max === null || netTaxable <= b.max);
      return {
        index,
        level: b.level,
        min: b.min,
        max: b.max,
        rate: b.rate,
        ratePct: formatTwRatePct(b.rate),
        progressiveDifference: b.progressiveDifference,
        isCurrent,
        isNonResident: false,
      };
    });
  } else {
    const monthlySalary = cleanSalary / 12;
    const th = table.nonResidentWithholding.threshold;
    bracketRows = [
      {
        index: 0,
        level: 1,
        min: 0,
        max: th,
        rate: table.nonResidentWithholding.lowRate,
        ratePct: formatTwRatePct(table.nonResidentWithholding.lowRate),
        progressiveDifference: 0,
        isCurrent: cleanSalary > 0 && monthlySalary <= th,
        isNonResident: true,
      },
      {
        index: 1,
        level: 2,
        min: th + 1,
        max: null,
        rate: table.nonResidentWithholding.highRate,
        ratePct: formatTwRatePct(table.nonResidentWithholding.highRate),
        progressiveDifference: 0,
        isCurrent: cleanSalary > 0 && monthlySalary > th,
        isNonResident: true,
      },
    ];
  }

  const effectiveIncomeTaxRate =
    cleanSalary > 0 ? round2((calc.annual.incomeTax / cleanSalary) * 100) : 0;

  return {
    salary: cleanSalary,
    year: cleanYear,
    rocYear: table.rocYear,
    residency: resType,
    table,
    taxSchedule,
    nhiSchedule,
    calc,
    bracketInfo,
    bracketRows,
    marginalRate: calc.marginalTaxRate,
    marginalPct: formatTwRatePct(calc.marginalTaxRate),
    effectiveIncomeTaxRate,
    provisionalNoteActive: taxProvisional || nhiProvisional,
    taxProvisional,
    taxSourceYear,
    nhiProvisional,
    nhiSourceYear,
    sources: TW_SOURCES,
  };
}

function buildRoundedStepPath(rawPts, radius = 4) {
  const pts = [];
  for (const p of rawPts) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > 0.01 || Math.abs(prev[1] - p[1]) > 0.01) {
      pts.push(p);
    }
  }
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;

  const cmds = [`M ${pts[0][0]} ${pts[0][1]}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const len1 = Math.hypot(dx1, dy1);
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len2 = Math.hypot(dx2, dy2);
    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 0.25) {
      cmds.push(`L ${curr[0]} ${curr[1]}`);
      continue;
    }
    const sx = round2(curr[0] - (dx1 / len1) * r);
    const sy = round2(curr[1] - (dy1 / len1) * r);
    const ex = round2(curr[0] + (dx2 / len2) * r);
    const ey = round2(curr[1] + (dy2 / len2) * r);
    cmds.push(`L ${sx} ${sy} Q ${curr[0]} ${curr[1]} ${ex} ${ey}`);
  }
  const last = pts[pts.length - 1];
  cmds.push(`L ${last[0]} ${last[1]}`);
  return cmds.join(' ');
}

/**
 * Build deterministic SVG geometry for Layer 3 TwTaxBracketCard (viewBox 460 x 148),
 * cloned 1:1 from AU's buildTaxStepChartGeometry().
 */
export function buildTwPreviewTaxStepChartGeometry(
  annualGross,
  year = DEFAULT_TW_TAX_YEAR,
  residency = 'resident',
  extraDeductions = 0
) {
  const info = getTwMarginalBracketInfo(annualGross, year, residency, extraDeductions);
  const { brackets, currentIndex, current } = info;
  const income = info.annualGross;
  const resType = normalizeTwResidency(residency);

  const vbW = 460;
  const vbH = 148;
  const padL = 34;
  const padR = 14;
  const padT = 18;
  const padB = 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const xMax = resType === 'nonResident' ? 1200000 : 6500000;
  const yMax = resType === 'nonResident' ? 0.25 : 0.45;

  const xOf = (val) => round2(padL + (Math.min(Math.max(val, 0), xMax) / xMax) * plotW);
  const yOf = (rate) => round2(padT + plotH - (Math.min(Math.max(rate, 0), yMax) / yMax) * plotH);
  const baseY = yOf(0);

  const fullLinePts = [];
  const stepSegments = [];
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    const segStart = b.threshold;
    const segEnd = b.limit === null ? xMax : Math.min(b.limit, xMax);
    if (segStart >= xMax) continue;
    const x1 = xOf(segStart);
    const x2 = xOf(segEnd);
    const y = yOf(b.rate);
    fullLinePts.push([x1, y], [x2, y]);

    stepSegments.push({
      index: i,
      threshold: b.threshold,
      limit: b.limit,
      rate: b.rate,
      rateLabel: `${formatTwRatePct(b.rate)}%`,
      x1,
      x2,
      midX: round2((x1 + x2) / 2),
      width: round2(x2 - x1),
      y,
      isCurrent: i === currentIndex && income > 0,
      isPassed: i < currentIndex && income > 0,
    });
  }

  const fullLinePath = buildRoundedStepPath(fullLinePts, 4);
  const fullAreaPath = `${fullLinePath} L ${xOf(xMax)} ${baseY} L ${xOf(0)} ${baseY} Z`;

  const fillToEnd = info.isTopBracket && income > 0;
  const userX = fillToEnd ? xOf(xMax) : xOf(income);
  const userY = yOf(current.rate);

  const yTicks = (resType === 'nonResident' ? [0, 0.06, 0.12, 0.18] : [0, 0.15, 0.30, 0.40]).map(
    (rate) => ({
      rate,
      label: `${Math.round(rate * 100)}%`,
      y: yOf(rate),
    })
  );

function formatShortAxisTwd(n) {
  const num = Number(n) || 0;
  if (num === 0) return 'NT$0';
  const abs = Math.abs(num);
  if (abs >= 1000000) {
    return '$' + Number((num / 1000000).toFixed(1)) + 'M';
  }
  if (abs >= 1000) {
    return '$' + Math.round(num / 1000) + 'k';
  }
  return '$' + Math.round(num).toLocaleString('zh-TW');
}

  const rawXValues = [0, ...brackets.map((b) => b.threshold).filter((t) => t > 0 && t < xMax)];
  const xTicks = [];
  for (const val of rawXValues) {
    const x = xOf(val);
    const minGap = xTicks.length === 1 ? 64 : 62;
    if (xTicks.length === 0 || x - xTicks[xTicks.length - 1].x >= minGap) {
      const anchor =
        val === 0 ? 'start' : x > vbW - padR - 26 ? 'end' : 'middle';
      xTicks.push({
        value: val,
        label: formatShortAxisTwd(val),
        x,
        anchor,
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
    stepSegments,
    yTicks,
    xTicks,
    userX,
    userY,
    hasUserMarker: income > 0,
    showDropLine: income > 0 && !info.isTopBracket,
    userLabel: formatCompactTwd(income),
  };
}

/**
 * Build deterministic SVG geometry for the standalone /tw/tax-rates step + effective
 * rate chart (viewBox 640 x 228), cloned 1:1 from AU's buildTaxRatesStepChartGeometry().
 */
export function buildTwTaxRatesStepChartGeometry({
  salary = DEFAULT_TW_TAX_RATES_SALARY,
  year = DEFAULT_TW_TAX_YEAR,
  residency = 'resident',
  xMaxOverride = null,
} = {}) {
  const snapshot = getTwTaxRatesSnapshot({ salary, year, residency });
  const { bracketInfo, effectiveIncomeTaxRate } = snapshot;
  const { brackets, currentIndex, current } = bracketInfo;
  const income = snapshot.salary;
  const resType = snapshot.residency;

  const vbW = 640;
  const vbH = 228;
  const padL = 42;
  const padR = 18;
  const padT = 26;
  const padB = 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const defaultDomain = getTwDefaultChartDomain(resType);
  const autoXMax = getTwSliderMaxForSalary(income, defaultDomain);
  const xMax =
    Number.isFinite(xMaxOverride) && xMaxOverride >= defaultDomain
      ? xMaxOverride
      : autoXMax;
  const yMax = resType === 'nonResident' ? 0.25 : 0.45;

  const xOf = (val) => round2(padL + (Math.min(Math.max(val, 0), xMax) / xMax) * plotW);
  const yOf = (rate) => round2(padT + plotH - (Math.min(Math.max(rate, 0), yMax) / yMax) * plotH);
  const baseY = yOf(0);

  // Full stepped marginal rate path
  const fullLinePts = [];
  const stepSegments = [];
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    const segStart = b.threshold;
    const segEnd = b.limit === null ? xMax : Math.min(b.limit, xMax);
    if (segStart >= xMax) continue;
    const x1 = xOf(segStart);
    const x2 = xOf(segEnd);
    const y = yOf(b.rate);
    fullLinePts.push([x1, y], [x2, y]);

    stepSegments.push({
      index: i,
      threshold: b.threshold,
      limit: b.limit,
      rate: b.rate,
      rateLabel: `${formatTwRatePct(b.rate)}%`,
      x1,
      x2,
      midX: round2((x1 + x2) / 2),
      width: round2(x2 - x1),
      y,
      isCurrent: i === currentIndex && income > 0,
    });
  }

  const fullLinePath = buildRoundedStepPath(fullLinePts, 4);
  const fullAreaPath = `${fullLinePath} L ${xOf(xMax)} ${baseY} L ${xOf(0)} ${baseY} Z`;

  // Smooth Effective Income Tax Rate curve (exact step for Non-Resident flat withholding)
  let effectiveLinePath;
  const effPts = [];

  if (resType === 'nonResident') {
    const th = brackets[0].limit;
    const lowR = brackets[0].rate;
    const highR = brackets[1].rate;
    const rawPts = [
      [xOf(0), yOf(lowR)],
      [xOf(Math.min(th, xMax)), yOf(lowR)],
    ];
    if (th < xMax) {
      rawPts.push([xOf(th), yOf(highR)], [xOf(xMax), yOf(highR)]);
    }
    rawPts.forEach((p) => effPts.push(p));
    effectiveLinePath = rawPts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`)
      .join(' ');
  } else {
    const sampleCount = 60;
    const keyIncomes = new Set([0, xMax]);
    for (let i = 1; i < sampleCount; i++) {
      keyIncomes.add(Math.round((xMax * i) / sampleCount));
    }
    for (const b of brackets) {
      if (b.threshold > 0 && b.threshold < xMax) keyIncomes.add(b.threshold);
      if (b.limit && b.limit < xMax) keyIncomes.add(b.limit);
    }
    if (income > 0 && income <= xMax) keyIncomes.add(Math.round(income));

    const sortedSamples = [...keyIncomes].sort((a, b) => a - b);
    for (const amt of sortedSamples) {
      let effRate = 0;
      if (amt > 0) {
        const sampleRes = calculateTwSalary({
          year: snapshot.year,
          inputMode: 'annual',
          annualSalary: amt,
          guaranteedMonths: 12,
          residency: 'resident',
        });
        effRate = sampleRes.annual.incomeTax / amt;
      }
      effPts.push([xOf(amt), yOf(effRate)]);
    }
    effectiveLinePath = effPts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`)
      .join(' ');
  }

  const hasUserMarker = income > 0;
  const fillToEnd = hasUserMarker && bracketInfo.isTopBracket;
  const userX = !hasUserMarker ? padL : fillToEnd ? xOf(xMax) : xOf(income);
  const userMarginalY = yOf(current.rate);
  const userEffectiveX = !hasUserMarker ? padL : xOf(Math.min(income, xMax));
  const userEffectiveY =
    income > xMax && effPts.length > 0
      ? effPts[effPts.length - 1][1]
      : yOf(effectiveIncomeTaxRate / 100);
  const showDropLine = hasUserMarker && !fillToEnd;
  const clipWidth = !hasUserMarker ? 0 : fillToEnd ? vbW : userX;

  const yTicks = (resType === 'nonResident' ? [0, 0.06, 0.12, 0.18] : [0, 0.15, 0.30, 0.40]).map(
    (rate) => ({
      rate,
      label: `${Math.round(rate * 100)}%`,
      y: yOf(rate),
    })
  );

  const rawXValues = [
    0,
    ...brackets.map((b) => b.threshold).filter((t) => t > 0 && t < xMax),
    xMax,
  ];
  const xTicks = [];
  for (let i = 0; i < rawXValues.length; i++) {
    const val = rawXValues[i];
    const x = xOf(val);
    const isLast = i === rawXValues.length - 1;
    if (xTicks.length === 0) {
      xTicks.push({ value: val, label: 'NT$0', x, anchor: 'start' });
      continue;
    }
    const prev = xTicks[xTicks.length - 1];
    const minGap = isLast ? 56 : 52;
    if (x - prev.x >= minGap) {
      xTicks.push({
        value: val,
        label: isLast ? `${formatCompactTwd(val)}+` : formatCompactTwd(val),
        x,
        anchor: isLast ? 'end' : 'middle',
      });
    } else if (isLast && xTicks.length > 1) {
      xTicks[xTicks.length - 1] = {
        value: val,
        label: `${formatCompactTwd(val)}+`,
        x,
        anchor: 'end',
      };
    }
  }

  const userLabelAnchor =
    userX > vbW - 145 ? 'end' : userX < padL + 110 ? 'start' : 'middle';
  const userLabelX =
    userLabelAnchor === 'end'
      ? Math.min(vbW - padR, userX - 6)
      : userLabelAnchor === 'start'
        ? Math.max(padL, userX + 6)
        : userX;

  return {
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    defaultDomain,
    xMax,
    snapshot,
    fullLinePath,
    fullAreaPath,
    effectiveLinePath,
    stepSegments,
    yTicks,
    xTicks,
    hasUserMarker,
    showDropLine,
    fillToEnd,
    userX,
    userMarginalY,
    userEffectiveX,
    userEffectiveY,
    userLabelX,
    userLabelAnchor,
    clipWidth,
    userSalaryCompact: formatCompactTwd(income),
  };
}

/**
 * Compare the exact same annual salary across supported Taiwan tax years (2027 vs 2026),
 * mirroring AU's getHistoricalTaxComparison().
 */
export function getTwYearComparison({
  salary = DEFAULT_TW_TAX_RATES_SALARY,
  residency = 'resident',
  selectedYear = DEFAULT_TW_TAX_YEAR,
} = {}) {
  const cleanSalary = normalizeTwSalary(salary);
  const resType = normalizeTwResidency(residency);
  const activeYear = normalizeTwTaxYear(selectedYear);

  const rawRows = SUPPORTED_TW_TAX_YEARS.map((yr) => {
    const table = getTwTaxTable(yr);
    const calc = calculateTwSalary({
      year: yr,
      inputMode: 'annual',
      annualSalary: cleanSalary,
      guaranteedMonths: 12,
      residency: resType,
    });
    return {
      year: yr,
      rocYear: table.rocYear,
      minimumWage: table.minimumWage,
      marginalPct: formatTwRatePct(calc.marginalTaxRate),
      incomeTax: calc.annual.incomeTax,
      socialInsurance: calc.annual.laborInsurance + calc.annual.nhi,
      netPay: calc.annual.netPay,
      employerPension: calc.annual.employerPension,
      isSelected: yr === activeYear,
      isBaseline: yr === '2026',
    };
  });

  const baseline = rawRows.find((r) => r.year === '2026') || rawRows[rawRows.length - 1];
  const rows = rawRows.map((r) => ({
    ...r,
    netDiffVs2026: baseline ? Math.round(r.netPay - baseline.netPay) : 0,
  }));

  return {
    salary: cleanSalary,
    residency: resType,
    selectedYear: activeYear,
    rows,
  };
}
