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
import {
  TW_HISTORICAL_TAX_SCHEDULES,
  calculateHistoricalTwIncomeTax,
  getHistoricalTwTaxSchedule,
  normalizeHistoricalTwTaxYear,
} from './tw-historical-tax-data.js';
import {
  calculateHistoricalTwNonResWithholding,
  getTwNonResWithholdingRuleForYear,
} from './tw-nonres-withholding-history.js';
import {
  buildRoundedStepPath,
  resolveNonOverlappingXTicks,
} from '../charts/tax-step-chart-animator.js';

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
    return '$' + Number((num / 1000000).toFixed(2)) + 'M';
  }
  if (abs >= 1000) {
    const k = num / 1000;
    return '$' + (Number.isInteger(k) ? k : Number(k.toFixed(1))) + 'k';
  }
  return '$' + Math.round(num).toLocaleString('zh-TW');
}

export function normalizeTwResidency(residency) {
  return residency === 'nonResident' || residency === 'non_resident' ? 'nonResident' : 'resident';
}

export function normalizeTwSalary(salary) {
  const n = Number(salary);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

export function isTwFullSocialInsuranceYear(year) {
  return SUPPORTED_TW_TAX_YEARS.includes(String(year));
}

export function normalizeTwTaxRatesYear(year = DEFAULT_TW_TAX_YEAR) {
  try {
    return normalizeHistoricalTwTaxYear(year);
  } catch {
    return DEFAULT_TW_TAX_YEAR;
  }
}

export function getTwDefaultChartDomain(residency = 'resident', brackets = null) {
  if (normalizeTwResidency(residency) === 'nonResident') {
    return TW_NON_RESIDENT_DEFAULT_DOMAIN;
  }
  if (Array.isArray(brackets) && brackets.length > 0) {
    const topThreshold = brackets[brackets.length - 1]?.threshold ?? 0;
    if (topThreshold >= 9000000) {
      return Math.ceil((topThreshold * 1.25) / 500000) * 500000;
    }
    if (topThreshold > 0 && topThreshold < 4800000) {
      return Math.max(4000000, Math.ceil((topThreshold * 1.32) / 500000) * 500000);
    }
  }
  return TW_RESIDENT_DEFAULT_DOMAIN;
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
  const cleanYear = normalizeTwTaxRatesYear(year);
  const fullSocialYear = isTwFullSocialInsuranceYear(cleanYear);
  const resType = normalizeTwResidency(residency);

  if (resType === 'nonResident') {
    if (fullSocialYear) {
      const table = getTwTaxTable(cleanYear);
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

    const rule = getTwNonResWithholdingRuleForYear(cleanYear);
    if (rule.isFlatOnly) {
      return [
        {
          index: 0,
          threshold: 0,
          limit: null,
          rate: rule.highRate,
          netMin: 0,
          netMax: null,
          progressiveDifference: 0,
        },
      ];
    }

    const annualThreshold = rule.annualThreshold;
    return [
      {
        index: 0,
        threshold: 0,
        limit: annualThreshold,
        rate: rule.lowRate,
        netMin: 0,
        netMax: annualThreshold,
        progressiveDifference: 0,
      },
      {
        index: 1,
        threshold: annualThreshold,
        limit: null,
        rate: rule.highRate,
        netMin: annualThreshold,
        netMax: null,
        progressiveDifference: 0,
      },
    ];
  }

  const schedule = fullSocialYear
    ? resolveIncomeTaxSchedule(getTwTaxTable(cleanYear)).schedule
    : getHistoricalTwTaxSchedule(cleanYear);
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
 * Compute full tax rate snapshot for /tw/tax-rates across all 38 years (1990–2027).
 * - 2026 & 2027: Full Individual Income Tax + Labor Insurance / NHI / Labor Pension tables.
 * - 1990–2025: Historical Individual Income Tax schedules (exemptions, deductions, 5- or 6-tier brackets),
 *   strictly marking social insurance tables as 2026–2027 only.
 */
export function getTwTaxRatesSnapshot({
  salary = DEFAULT_TW_TAX_RATES_SALARY,
  year = DEFAULT_TW_TAX_YEAR,
  residency = 'resident',
} = {}) {
  const cleanYear = normalizeTwTaxRatesYear(year);
  const fullSocialYear = isTwFullSocialInsuranceYear(cleanYear);
  const resType = normalizeTwResidency(residency);
  const cleanSalary = normalizeTwSalary(salary);

  if (!fullSocialYear && resType === 'nonResident') {
    const taxSchedule = getHistoricalTwTaxSchedule(cleanYear);
    const histNrCalc = calculateHistoricalTwNonResWithholding(cleanSalary, cleanYear);
    const rule = histNrCalc.rule;
    const bracketInfo = getTwMarginalBracketInfo(cleanSalary, cleanYear, 'nonResident');
    const monthlySalary = cleanSalary / 12;

    const bracketRows = rule.isFlatOnly
      ? [
          {
            index: 0,
            level: 1,
            min: 0,
            max: null,
            rate: rule.highRate,
            ratePct: formatTwRatePct(rule.highRate),
            progressiveDifference: 0,
            isCurrent: cleanSalary > 0,
            isNonResident: true,
            isFlatOnly: true,
          },
        ]
      : [
          {
            index: 0,
            level: 1,
            min: 0,
            max: rule.monthlyThreshold,
            rate: rule.lowRate,
            ratePct: formatTwRatePct(rule.lowRate),
            progressiveDifference: 0,
            isCurrent: cleanSalary > 0 && monthlySalary <= rule.monthlyThreshold,
            isNonResident: true,
            isFlatOnly: false,
          },
          {
            index: 1,
            level: 2,
            min: rule.hasHalfTwd ? rule.monthlyThreshold : rule.monthlyThreshold + 1,
            max: null,
            rate: rule.highRate,
            ratePct: formatTwRatePct(rule.highRate),
            progressiveDifference: 0,
            isCurrent: cleanSalary > 0 && monthlySalary > rule.monthlyThreshold,
            isNonResident: true,
            isFlatOnly: false,
          },
        ];

    const applicable = Object.freeze({
      progressiveTaxBrackets: false,
      exemptionsAndDeductions: false,
      nonResidentWithholding: true,
      laborInsurance: false,
      employmentInsuranceToggle: false,
      nhiStandard: false,
      nhiSupplementary: false,
      laborPension: false,
      voluntaryPensionTaxSaving: false,
      taxRatesCardLayout: 'historical-1col',
    });

    return {
      salary: cleanSalary,
      year: cleanYear,
      rocYear: rule.rocYear,
      residency: 'nonResident',
      isHistoricalOnly: true,
      regime: rule.isFlatOnly
        ? 'nonres-flat-20'
        : rule.highRate >= 0.2
          ? 'nonres-2tier-6to20'
          : 'nonres-2tier-6to18',
      nonResRule: rule,
      table: null,
      taxSchedule,
      nhiSchedule: null,
      calc: {
        year: cleanYear,
        rocYear: rule.rocYear,
        residency: 'nonResident',
        applicable,
        effectiveTaxRate: histNrCalc.effectiveTaxRatePct,
        marginalTaxRate: histNrCalc.withholdingRate,
        annual: {
          gross: cleanSalary,
          incomeTax: histNrCalc.incomeTax,
          netPay: histNrCalc.afterTaxSalaryBeforeSocialInsurance,
        },
        tax: {
          netTaxableIncome: cleanSalary,
          bracketLevel: histNrCalc.bracketLevel,
          marginalTaxRatePercent: histNrCalc.withholdingRatePct,
          nonResidentThreshold: rule.monthlyThreshold,
        },
      },
      applicable,
      bracketInfo,
      bracketRows,
      marginalRate: histNrCalc.withholdingRate,
      marginalPct: formatTwRatePct(histNrCalc.withholdingRate),
      effectiveIncomeTaxRate: histNrCalc.effectiveTaxRatePct,
      provisionalNoteActive: false,
      taxProvisional: false,
      taxSourceYear: cleanYear,
      nhiProvisional: false,
      nhiSourceYear: null,
      sources: TW_SOURCES,
    };
  }

  if (!fullSocialYear) {
    const taxSchedule = getHistoricalTwTaxSchedule(cleanYear);
    const histCalc = calculateHistoricalTwIncomeTax(cleanSalary, cleanYear);
    const bracketInfo = getTwMarginalBracketInfo(cleanSalary, cleanYear, 'resident');
    const netTaxable = histCalc.netTaxableIncome;

    const bracketRows = taxSchedule.brackets.map((b, index) => {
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

    const applicable = Object.freeze({
      progressiveTaxBrackets: true,
      exemptionsAndDeductions: true,
      nonResidentWithholding: false,
      laborInsurance: false,
      employmentInsuranceToggle: false,
      nhiStandard: false,
      nhiSupplementary: false,
      laborPension: false,
      voluntaryPensionTaxSaving: false,
      taxRatesCardLayout: 'historical-2col',
    });

    return {
      salary: cleanSalary,
      year: cleanYear,
      rocYear: taxSchedule.rocYear,
      residency: 'resident',
      isHistoricalOnly: true,
      regime: taxSchedule.regime,
      table: null,
      taxSchedule,
      nhiSchedule: null,
      calc: {
        year: cleanYear,
        rocYear: taxSchedule.rocYear,
        residency: 'resident',
        applicable,
        effectiveTaxRate: histCalc.effectiveTaxRatePct,
        marginalTaxRate: histCalc.marginalTaxRate,
        annual: {
          gross: cleanSalary,
          incomeTax: histCalc.incomeTax,
          netPay: histCalc.afterTaxSalaryBeforeSocialInsurance,
        },
        tax: {
          netTaxableIncome: histCalc.netTaxableIncome,
          bracketLevel: histCalc.bracketLevel,
          marginalTaxRatePercent: histCalc.marginalTaxRatePct,
        },
      },
      applicable,
      bracketInfo,
      bracketRows,
      marginalRate: histCalc.marginalTaxRate,
      marginalPct: formatTwRatePct(histCalc.marginalTaxRate),
      effectiveIncomeTaxRate: histCalc.effectiveTaxRatePct,
      provisionalNoteActive: false,
      taxProvisional: false,
      taxSourceYear: cleanYear,
      nhiProvisional: false,
      nhiSourceYear: null,
      sources: TW_SOURCES,
    };
  }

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
    isHistoricalOnly: false,
    regime: TW_HISTORICAL_TAX_SCHEDULES[cleanYear]?.regime ?? '5-tier-5to40',
    nonResRule: getTwNonResWithholdingRuleForYear(cleanYear),
    table,
    taxSchedule,
    nhiSchedule,
    calc,
    applicable: calc.applicable,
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

/**
 * Build deterministic SVG geometry for Layer 3 TwTaxBracketCard (viewBox 460 x 148),
 * cloned 1:1 from AU's buildTaxStepChartGeometry().
 */
export function buildTwPreviewTaxStepChartGeometry(
  annualGross,
  year = DEFAULT_TW_TAX_YEAR,
  residency = 'resident',
  extraDeductions = 0,
  { compact = false } = {}
) {
  const info = getTwMarginalBracketInfo(annualGross, year, residency, extraDeductions);
  const { brackets, currentIndex, current } = info;
  const income = info.annualGross;
  const resType = normalizeTwResidency(residency);

  const vbW = compact ? 330 : 460;
  const vbH = compact ? 174 : 148;
  const padL = compact ? 34 : 34;
  const padR = compact ? 12 : 14;
  const padT = compact ? 20 : 18;
  const padB = compact ? 26 : 24;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const xMax = resType === 'nonResident' ? TW_NON_RESIDENT_DEFAULT_DOMAIN : TW_RESIDENT_DEFAULT_DOMAIN;
  const topRate = brackets[brackets.length - 1]?.rate ?? 0.4;
  const yMax = resType === 'nonResident' ? 0.25 : topRate >= 0.45 ? 0.50 : 0.45;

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

  const yTicks = (
    resType === 'nonResident'
      ? brackets.length === 1
        ? [0, 0.10, 0.20]
        : topRate >= 0.2
          ? [0, 0.06, 0.12, 0.20]
          : [0, 0.06, 0.12, 0.18]
      : topRate >= 0.45
        ? [0, 0.15, 0.30, 0.45]
        : [0, 0.15, 0.30, 0.40]
  ).map((rate) => ({
    rate,
    label: `${Math.round(rate * 100)}%`,
    y: yOf(rate),
  }));

function formatShortAxisTwd(n) {
  const num = Number(n) || 0;
  if (num === 0) return '$0';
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
  const rawXTicks = rawXValues.map((val) => {
    const x = xOf(val);
    const anchor = val === 0 ? 'start' : x > vbW - padR - 26 ? 'end' : 'middle';
    return {
      value: val,
      label: formatShortAxisTwd(val),
      x,
      anchor,
    };
  });
  const xTicks = resolveNonOverlappingXTicks(rawXTicks, {
    minMidGap: 62,
    minRightGap: 72,
    preserveRightmost: rawXTicks.length > 1,
  });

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
  compact = false,
} = {}) {
  const snapshot = getTwTaxRatesSnapshot({ salary, year, residency });
  const { bracketInfo, effectiveIncomeTaxRate } = snapshot;
  const { brackets, currentIndex, current } = bracketInfo;
  const income = snapshot.salary;
  const resType = snapshot.residency;

  const vbW = compact ? 340 : 640;
  const vbH = compact ? 196 : 228;
  const padL = compact ? 36 : 42;
  const padR = compact ? 12 : 18;
  const padT = compact ? 24 : 26;
  const padB = compact ? 28 : 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const defaultDomain = getTwDefaultChartDomain(resType, brackets);
  const autoXMax = getTwSliderMaxForSalary(income, defaultDomain);
  const xMax =
    Number.isFinite(xMaxOverride) && xMaxOverride >= defaultDomain
      ? xMaxOverride
      : autoXMax;
  const topRate = brackets[brackets.length - 1]?.rate ?? 0.4;
  const yMax = resType === 'nonResident' ? 0.25 : topRate >= 0.45 ? 0.50 : 0.45;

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
    if (brackets.length === 1) {
      const flatR = brackets[0].rate;
      const rawPts = [
        [xOf(0), yOf(flatR)],
        [xOf(xMax), yOf(flatR)],
      ];
      rawPts.forEach((p) => effPts.push(p));
      effectiveLinePath = rawPts
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`)
        .join(' ');
    } else {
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
    }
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
        const sampleRes = calculateHistoricalTwIncomeTax(amt, snapshot.year);
        effRate = sampleRes.effectiveTaxRate;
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

  const yTicks = (
    resType === 'nonResident'
      ? brackets.length === 1
        ? [0, 0.10, 0.20]
        : topRate >= 0.2
          ? [0, 0.06, 0.12, 0.20]
          : [0, 0.06, 0.12, 0.18]
      : topRate >= 0.45
        ? [0, 0.15, 0.30, 0.45]
        : [0, 0.15, 0.30, 0.40]
  ).map((rate) => ({
    rate,
    label: `${Math.round(rate * 100)}%`,
    y: yOf(rate),
  }));

  const rawXValues = [
    0,
    ...brackets.map((b) => b.threshold).filter((t) => t > 0 && t < xMax),
    xMax,
  ];
  const rawXTicks = rawXValues.map((val, idx) => {
    const x = xOf(val);
    const isFirst = idx === 0;
    const isLast = idx === rawXValues.length - 1;
    return {
      value: val,
      label: isFirst ? '$0' : isLast ? `${formatCompactTwd(val)}+` : formatCompactTwd(val),
      x,
      anchor: isFirst ? 'start' : isLast ? 'end' : 'middle',
    };
  });
  const xTicks = resolveNonOverlappingXTicks(rawXTicks, {
    minMidGap: 62,
    minRightGap: 86,
    preserveRightmost: true,
  });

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
