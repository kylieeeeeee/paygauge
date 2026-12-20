// src/lib/au/tax-rates-data.js
// Pure data derivation and SVG chart geometry helpers for the standalone
// /au/tax-rates page. Strictly reads from verified ATO tables and formulas in
// `src/lib/au-tax.js` and `src/lib/au-tax-tables.js` without modifying them.

import {
  CALCULATOR_FINANCIAL_YEARS,
  DEFAULT_FINANCIAL_YEAR,
  calculateAuSalary,
  getTaxTable,
} from '../au-tax.js';
import {
  ATO_SOURCES,
  LATEST_MEDICARE_LEVY_REDUCTION_YEAR,
  MEDICARE_LEVY_REDUCTION_THRESHOLDS,
} from '../au-tax-tables.js';
import {
  formatCompactAud,
  formatRatePct,
  getMarginalBracketInfo,
} from '../au-insights.js';

export const VALID_RESIDENCIES = Object.freeze(['resident', 'whm', 'non_resident']);
export const DEFAULT_TAX_RATES_SALARY = 110000;
export const STANDARD_WORK_DEDUCTION_2026_27 = 1000;

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function normalizeFinancialYear(fy) {
  return CALCULATOR_FINANCIAL_YEARS.includes(fy) ? fy : DEFAULT_FINANCIAL_YEAR;
}

export function normalizeResidency(residency) {
  return VALID_RESIDENCIES.includes(residency) ? residency : 'resident';
}

export function normalizeSalary(salary) {
  const n = Number(salary);
  if (!Number.isFinite(n) || n < 0) return 0;
  return round2(n);
}

/**
 * Compute full tax rate snapshot for a given salary, financial year, and residency.
 */
export function getTaxRatesSnapshot({
  salary = DEFAULT_TAX_RATES_SALARY,
  financialYear = DEFAULT_FINANCIAL_YEAR,
  residency = 'resident',
} = {}) {
  const fy = normalizeFinancialYear(financialYear);
  const resType = normalizeResidency(residency);
  const cleanSalary = normalizeSalary(salary);
  const table = getTaxTable(fy);

  const calc = calculateAuSalary({
    amount: cleanSalary,
    financialYear: fy,
    residency: resType,
  });

  const taxableIncome = calc.annual.taxableIncome;
  const bracketInfo = getMarginalBracketInfo(taxableIncome, fy, resType);
  const wholeIncome = Math.max(0, Math.floor(taxableIncome));

  const bracketRows = bracketInfo.brackets.map((b, index) => {
    let taxableInBracket = 0;
    if (wholeIncome > b.threshold) {
      const upper = b.limit === null ? wholeIncome : Math.min(wholeIncome, b.limit);
      taxableInBracket = Math.max(0, upper - b.threshold);
    }
    const taxInBracket = round2(taxableInBracket * b.rate);
    return {
      index,
      threshold: b.threshold,
      limit: b.limit,
      rate: b.rate,
      ratePct: formatRatePct(b.rate),
      base: b.base,
      taxableInBracket,
      taxInBracket,
      isCurrent: cleanSalary > 0 && index === bracketInfo.currentIndex,
      isPassed: cleanSalary > 0 && index < bracketInfo.currentIndex,
    };
  });

  const effectiveIncomeTaxRate =
    cleanSalary > 0 ? round2((calc.annual.incomeTax / cleanSalary) * 100) : 0;

  return {
    salary: cleanSalary,
    financialYear: fy,
    residency: resType,
    table,
    calc,
    bracketInfo,
    bracketRows,
    marginalRate: bracketInfo.marginalRate,
    marginalPct: bracketInfo.marginalPct,
    effectiveIncomeTaxRate,
    effectiveTotalTaxRate: calc.effectiveTaxRate,
    applicable: calc.applicable,
    hasMedicareLevy: calc.applicable.medicareLevy,
    whmProvisionalFrom: resType === 'whm' ? (table.notes?.whmProvisionalFrom ?? null) : null,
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
 * Build deterministic SVG geometry for the standalone /au/tax-rates step chart
 * (viewBox 640 x 228). Includes both the stepped Marginal Rate curve and the
 * smooth Effective Income Tax Rate curve, plus the user's exact salary position.
 */
export function buildTaxRatesStepChartGeometry({
  salary = DEFAULT_TAX_RATES_SALARY,
  financialYear = DEFAULT_FINANCIAL_YEAR,
  residency = 'resident',
  xMaxOverride = null,
  compact = false,
} = {}) {
  const snapshot = getTaxRatesSnapshot({ salary, financialYear, residency });
  const { bracketInfo, effectiveIncomeTaxRate } = snapshot;
  const { brackets, currentIndex, current } = bracketInfo;
  const income = snapshot.salary;

  const vbW = compact ? 340 : 640;
  const vbH = compact ? 196 : 228;
  const padL = compact ? 36 : 42;
  const padR = compact ? 12 : 18;
  const padT = compact ? 24 : 26;
  const padB = compact ? 28 : 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const topBracket = brackets[brackets.length - 1];
  const defaultDomain = Math.max(
    300000,
    Math.ceil((topBracket.threshold * 1.45) / 10000) * 10000
  );
  // Match the salary slider's 1.1x headroom above $300k so chart domain & green dot
  // expand and recoil in exact lockstep with the slider.
  const autoXMax =
    income >= defaultDomain
      ? Math.min(2000000, Math.ceil((income * 1.1) / 50000) * 50000)
      : defaultDomain;
  const xMax =
    Number.isFinite(xMaxOverride) && xMaxOverride >= defaultDomain
      ? xMaxOverride
      : autoXMax;
  const yMax = 0.50;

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
      rateLabel: `${formatRatePct(b.rate)}%`,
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

  // Smooth Effective Income Tax Rate curve sampled across [0, xMax]
  const sampleCount = 60;
  const effPts = [];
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
  const firstBracketRate = brackets[0]?.rate ?? 0;
  for (const amt of sortedSamples) {
    let effRate = firstBracketRate;
    if (amt > 0) {
      const sampleRes = calculateAuSalary({
        amount: amt,
        financialYear: snapshot.financialYear,
        residency: snapshot.residency,
      });
      effRate = sampleRes.annual.incomeTax / amt;
    }
    effPts.push([xOf(amt), yOf(effRate)]);
  }
  const effectiveLinePath = effPts
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`)
    .join(' ');

  const hasUserMarker = income > 0;
  // Once in the open-ended top bracket (45%), fill 100% edge-to-edge with no grey tail
  const fillToEnd = hasUserMarker && bracketInfo.isTopBracket;
  const userX = !hasUserMarker ? padL : fillToEnd ? xOf(xMax) : xOf(income);
  const userMarginalY = yOf(current.rate);
  // Keep the effective-rate dot locked directly onto the green effective-rate curve
  const userEffectiveX = !hasUserMarker ? padL : xOf(Math.min(income, xMax));
  const userEffectiveY =
    income > xMax && effPts.length > 0
      ? effPts[effPts.length - 1][1]
      : yOf(effectiveIncomeTaxRate / 100);
  const showDropLine = hasUserMarker && !fillToEnd;

  // Clip width for active filled stepped region
  const clipWidth = !hasUserMarker ? 0 : fillToEnd ? vbW : userX;

  // Y gridlines
  const yTicks = [0, 0.15, 0.30, 0.45].map((rate) => ({
    rate,
    label: `${Math.round(rate * 100)}%`,
    y: yOf(rate),
  }));

  // X ticks: $0 + each bracket threshold + xMax, spaced cleanly to avoid overlap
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
      xTicks.push({ value: val, label: '$0', x, anchor: 'start' });
      continue;
    }
    const prev = xTicks[xTicks.length - 1];
    const minGap = compact ? (isLast ? 54 : 46) : (isLast ? 40 : 34);
    if (x - prev.x >= minGap) {
      xTicks.push({
        value: val,
        label: isLast ? `${formatCompactAud(val)}+` : formatCompactAud(val),
        x,
        anchor: isLast ? 'end' : 'middle',
      });
    } else if (isLast && xTicks.length > 1) {
      // Always prefer showing the rightmost domain label cleanly
      xTicks[xTicks.length - 1] = {
        value: val,
        label: `${formatCompactAud(val)}+`,
        x,
        anchor: 'end',
      };
    }
  }

  // Callout alignment so user badge never clips outside SVG bounds
  const rightEdgeMargin = compact ? 105 : 135;
  const leftEdgeMargin = compact ? 75 : 100;
  const userLabelAnchor =
    userX > vbW - rightEdgeMargin ? 'end' : userX < padL + leftEdgeMargin ? 'start' : 'middle';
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
    userSalaryCompact: formatCompactAud(income),
  };
}

/**
 * Derive structured levies, offsets, super, HECS-HELP, and deduction rules
 * directly from the ATO tables for the selected financial year.
 */
export function getTaxRulesSummary(
  financialYear = DEFAULT_FINANCIAL_YEAR,
  residency = 'resident',
  salary = DEFAULT_TAX_RATES_SALARY
) {
  const fy = normalizeFinancialYear(financialYear);
  const resType = normalizeResidency(residency);
  const cleanSalary = normalizeSalary(salary);
  const table = getTaxTable(fy);

  const calc = calculateAuSalary({
    amount: cleanSalary,
    financialYear: fy,
    residency: resType,
  });

  const applicable = calc.applicable;

  // 1. Medicare Levy & low-income reduction
  const directReduction = table.medicareLevy?.reduction ?? null;
  const provisionalReduction =
    !directReduction && fy === DEFAULT_FINANCIAL_YEAR
      ? MEDICARE_LEVY_REDUCTION_THRESHOLDS[LATEST_MEDICARE_LEVY_REDUCTION_YEAR] ?? null
      : null;
  const activeReduction = directReduction || provisionalReduction;

  const medicare = {
    rate: table.medicareLevy?.rate ?? 0.02,
    ratePct: formatRatePct(table.medicareLevy?.rate ?? 0.02),
    appliesToResidency: applicable.medicareLevy,
    reduction: activeReduction
      ? {
          singleLower: activeReduction.single.lowerThreshold,
          singleUpper: activeReduction.single.upperThreshold,
          phaseInRatePct: formatRatePct(activeReduction.phaseInRate ?? 0.10),
          saptoLower: activeReduction.singleSapto?.lowerThreshold ?? null,
          isProvisional: Boolean(provisionalReduction),
          sourceYear: provisionalReduction ? LATEST_MEDICARE_LEVY_REDUCTION_YEAR : fy,
        }
      : null,
    currentAmount: calc.annual.medicareLevy,
  };

  // 2. Medicare Levy Surcharge (MLS)
  const mlsTable = table.medicareLevySurcharge;
  const mls = {
    appliesToResidency: applicable.mls,
    singleBaseMax: mlsTable.single.baseMax,
    singleTier1Max: mlsTable.single.tier1Max,
    singleTier2Max: mlsTable.single.tier2Max,
    familyBaseMax: mlsTable.family.baseMax,
    childIncrement: mlsTable.dependentChildIncrement,
    ratesPct: {
      tier1: formatRatePct(mlsTable.rates.tier1),
      tier2: formatRatePct(mlsTable.rates.tier2),
      tier3: formatRatePct(mlsTable.rates.tier3),
    },
  };

  // 3. Low Income Tax Offset (LITO)
  const litoTable = table.lito;
  const lito = {
    available: Boolean(litoTable),
    appliesToResidency: applicable.lito,
    maxOffset: litoTable?.maxOffset ?? 0,
    fullThreshold: litoTable?.tiers?.[0]?.limit ?? 37500,
    midThreshold: litoTable?.tiers?.[1]?.limit ?? 45000,
    maxIncome: litoTable?.maxIncome ?? 66667,
    currentOffset: calc.annual.lito,
  };

  // 4. Superannuation Guarantee & Caps
  const sg = table.superGuarantee;
  const mcb = sg.maxContributionBase;
  const superannuation = {
    rate: sg.rate,
    ratePct: formatRatePct(sg.rate),
    concessionalCap: sg.concessionalCap,
    mcbPeriod: mcb?.period ?? null,
    mcbAmount: mcb?.amount ?? null,
    mcbAnnualEquivalent:
      mcb?.period === 'annual'
        ? mcb.amount
        : mcb?.period === 'quarterly'
          ? mcb.amount * 4
          : null,
    currentEmployerSuper: calc.annual.superannuation,
  };

  // 5. HECS-HELP Repayment Threshold & System
  const helpTable = table.helpRepayment;
  const nilTier = helpTable.tiers.find((t) => t.rate === 0) ?? helpTable.tiers[0];
  const firstPaidTier = helpTable.tiers.find((t) => t.rate > 0) ?? helpTable.tiers[1];
  const topTier = helpTable.tiers[helpTable.tiers.length - 1];
  const help = {
    appliesToResidency: applicable.hecsHelp,
    system: helpTable.system, // 'marginal' | 'total_income'
    nilMax: nilTier.max,
    minRepaymentStart: firstPaidTier.min,
    firstPaidRatePct: formatRatePct(firstPaidTier.rate),
    topMin: topTier.min,
    topRatePct: formatRatePct(topTier.rate),
    tiersCount: helpTable.tiers.length,
  };

  // 6. 2026–27 Standard Work Deduction ($1,000)
  const isStdDeductionActive = applicable.standardDeduction1000;
  let stdDeductionTaxSaved = 0;
  if (isStdDeductionActive && cleanSalary > 0) {
    const withDeduction = calculateAuSalary({
      amount: cleanSalary,
      financialYear: fy,
      residency: resType,
      applyStandardDeduction: true,
    });
    stdDeductionTaxSaved = Math.max(0, round2(calc.annual.totalTax - withDeduction.annual.totalTax));
  }
  const standardDeduction = {
    amount: STANDARD_WORK_DEDUCTION_2026_27,
    isActiveForSelection: isStdDeductionActive,
    estimatedTaxSaved: stdDeductionTaxSaved,
  };

  return {
    financialYear: fy,
    residency: resType,
    applicable,
    medicare,
    mls,
    lito,
    superannuation,
    help,
    standardDeduction,
    sources: ATO_SOURCES,
  };
}

/**
 * Classify each supported financial year's major income-tax regime tag.
 */
export function getFinancialYearRegimeKey(fy) {
  if (fy === '2026-27') return 'fy2627Cut';
  if (fy === '2025-26' || fy === '2024-25') return 'stage3';
  return 'preStage3';
}

/**
 * Compare the exact same salary across all supported financial years (2020-21 to 2026-27),
 * highlighting Stage 3 tax cut savings (2023-24 -> 2024-25) and the 2026-27 first-bracket cut.
 */
export function getHistoricalTaxComparison({
  salary = DEFAULT_TAX_RATES_SALARY,
  residency = 'resident',
  selectedYear = DEFAULT_FINANCIAL_YEAR,
} = {}) {
  const cleanSalary = normalizeSalary(salary);
  const resType = normalizeResidency(residency);
  const activeFy = normalizeFinancialYear(selectedYear);

  const rawRows = CALCULATOR_FINANCIAL_YEARS.map((fy) => {
    const calc = calculateAuSalary({
      amount: cleanSalary,
      financialYear: fy,
      residency: resType,
    });
    const bracketInfo = getMarginalBracketInfo(calc.annual.taxableIncome, fy, resType);
    const table = getTaxTable(fy);

    return {
      financialYear: fy,
      regimeKey: getFinancialYearRegimeKey(fy),
      marginalRate: bracketInfo.marginalRate,
      marginalPct: bracketInfo.marginalPct,
      incomeTax: calc.annual.incomeTax,
      medicareLevy: calc.annual.medicareLevy,
      totalTax: calc.annual.totalTax,
      netPay: calc.annual.netPay,
      effectiveTaxRate: calc.effectiveTaxRate,
      superRatePct: formatRatePct(table.superRate),
      superannuation: calc.annual.superannuation,
      isSelected: fy === activeFy,
      isBaseline: fy === '2023-24',
    };
  });

  const byYear = Object.fromEntries(rawRows.map((r) => [r.financialYear, r]));
  const baseline = byYear['2023-24'];

  const rows = rawRows.map((r) => ({
    ...r,
    netDiffVs2324: baseline ? round2(r.netPay - baseline.netPay) : 0,
    taxDiffVs2324: baseline ? round2(r.incomeTax - baseline.incomeTax) : 0,
  }));

  const fy2324 = byYear['2023-24'];
  const fy2425 = byYear['2024-25'];
  const fy2526 = byYear['2025-26'];
  const fy2627 = byYear['2026-27'];

  return {
    salary: cleanSalary,
    residency: resType,
    selectedYear: activeFy,
    rows,
    highlights: {
      stage3NetDiff: fy2425 && fy2324 ? round2(fy2425.netPay - fy2324.netPay) : 0,
      stage3TaxDiff: fy2425 && fy2324 ? round2(fy2425.incomeTax - fy2324.incomeTax) : 0,
      cut2627NetDiff: fy2627 && fy2526 ? round2(fy2627.netPay - fy2526.netPay) : 0,
      cut2627TaxDiff: fy2627 && fy2526 ? round2(fy2627.incomeTax - fy2526.incomeTax) : 0,
      totalSince2324NetDiff: fy2627 && fy2324 ? round2(fy2627.netPay - fy2324.netPay) : 0,
    },
  };
}
