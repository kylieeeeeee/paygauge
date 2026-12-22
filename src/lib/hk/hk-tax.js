// src/lib/hk/hk-tax.js
// Pure backend Hong Kong Salaries Tax & MPF calculation engine (/hk).
// Covers Years of Assessment 1989/90 – 2026/27 (default: 2026/27).
// Strictly follows Cap. 112 Inland Revenue Ordinance & MPFA statutory rules.

import {
  DEFAULT_HK_TAX_YEAR,
  FIRST_HK_CALC_YEAR,
  HK_CALC_SUPPORTED_YEARS,
  HK_MPF_PHASES,
  HK_MPF_RATE,
  formatHkTaxYear,
  getHkMpfLimitsForTaxYear,
  getHkTaxYearSchedule,
  normalizeHkTaxYear,
  parseHkTaxYearStart,
} from './hk-tax-rates.js';

export {
  DEFAULT_HK_TAX_YEAR,
  HK_CALC_SUPPORTED_YEARS,
  HK_MPF_PHASES,
  HK_MPF_RATE,
  normalizeHkTaxYear,
  parseHkTaxYearStart,
  getHkTaxYearSchedule,
  getHkMpfLimitsForTaxYear,
};

export const HK_EMPLOYMENT_CAPABILITIES = Object.freeze({
  hkEmployment: Object.freeze({
    daysInHkApportionment: false,
    defaultMpfExempt: false,
    taxRatesCardLayout: 'hkEmployment',
  }),
  nonHkEmployment: Object.freeze({
    daysInHkApportionment: true,
    defaultMpfExempt: true,
    taxRatesCardLayout: '2col',
  }),
});

function round2(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function roundHkd(n) {
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(n + Number.EPSILON);
  return r === 0 ? 0 : r;
}

function sanitizeNonNeg(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function sanitizeInt(val, min = 0, max = 999) {
  const n = Math.floor(sanitizeNonNeg(val));
  return Math.max(min, Math.min(max, n));
}

export function normalizeHkEmploymentMode(mode = 'hkEmployment') {
  if (mode === 'nonHkEmployment' || mode === 'non_hk_employment' || mode === 'expat') {
    return 'nonHkEmployment';
  }
  return 'hkEmployment';
}

/**
 * Single Source of Truth for Hong Kong employment mode & statutory capability flags.
 * Frontend controls, /hk/tax-rates cards, and Tax Cliff Radar MUST read `applicable.*`.
 */
export function getHkCapabilities({
  employmentMode = 'hkEmployment',
  taxYear = DEFAULT_HK_TAX_YEAR,
  daysInHk = 365,
  mpfExempt = false,
} = {}) {
  const cleanMode = normalizeHkEmploymentMode(employmentMode);
  const startYear = parseHkTaxYearStart(taxYear);
  if (startYear < FIRST_HK_CALC_YEAR) {
    throw new RangeError(
      `Salaries tax calculation requires Schedule 4 allowances (${formatHkTaxYear(FIRST_HK_CALC_YEAR)} onwards; received "${taxYear}").`
    );
  }
  const cleanYear = formatHkTaxYear(startYear);
  const schedule = getHkTaxYearSchedule(cleanYear);
  const base = HK_EMPLOYMENT_CAPABILITIES[cleanMode];

  const cleanDays =
    cleanMode === 'nonHkEmployment'
      ? Math.max(0, Math.min(365, Math.floor(Number.isFinite(Number(daysInHk)) ? Number(daysInHk) : 365)))
      : 365;
  const isSixtyDayExempt = cleanMode === 'nonHkEmployment' && cleanDays <= 60;
  const taxActive = !isSixtyDayExempt;
  const cleanMpfExempt = Boolean(mpfExempt);
  const mpfStatutoryActive = schedule.mpf.applicable && !cleanMpfExempt;
  const twoTieredStandardRate = taxActive && schedule.standardRate.type === 'twoTiered';
  const oneOffTaxReduction = taxActive && Boolean(schedule.taxReduction?.applicable);

  return {
    employmentMode: cleanMode,
    taxYear: cleanYear,
    daysInHk: cleanDays,
    isSixtyDayExempt,
    mpfExempt: cleanMpfExempt,
    progressiveTax: taxActive,
    twoTieredStandardRate,
    allowances: taxActive,
    deductions: taxActive,
    oneOffTaxReduction,
    daysInHkApportionment: base.daysInHkApportionment,
    mpfEmployee: mpfStatutoryActive,
    mpfEmployer: mpfStatutoryActive,
    mpfExemptToggle: schedule.mpf.applicable,
    taxCliffRadar: {
      standardRateSwitch: taxActive,
      progressiveBracket: taxActive,
      twoTierStandard5M: twoTieredStandardRate,
      mpfThresholds: mpfStatutoryActive,
      tvcQdapSweetSpot: taxActive && schedule.deductions.qdapTvcCombined > 0,
    },
    taxRatesCardLayout: base.taxRatesCardLayout,
  };
}

/**
 * Calculate Hong Kong Mandatory Provident Fund (MPF) contributions per MPFA practice:
 * - Fixed monthly salary is assessed across regular contribution periods.
 * - Double pay (13th month) & bonuses are included in the payout month's Relevant Income
 *   and subject to that single month's Maximum Relevant Income cap (currently $30,000),
 *   NEVER averaged across 12 months.
 * - Asymmetric lower threshold: when monthly RI < minMonthly ($7,100), employee pays $0,
 *   while employer STILL pays 5% of RI.
 */
export function calculateHkMpf({
  monthlySalary = 0,
  doublePayMonths = 0,
  bonus = 0,
  taxYear = DEFAULT_HK_TAX_YEAR,
  mpfExempt = false,
} = {}) {
  const limits = getHkMpfLimitsForTaxYear(taxYear);
  const baseMonthly = sanitizeNonNeg(monthlySalary);
  const dpMonths = sanitizeNonNeg(doublePayMonths);
  const extraBonus = sanitizeNonNeg(bonus);
  const doublePayAmount = round2(baseMonthly * dpMonths);
  const totalBonusAndDoublePay = round2(doublePayAmount + extraBonus);

  if (mpfExempt || !limits.applicable || limits.activeMonthsInYear <= 0) {
    return {
      applicable: false,
      exempt: Boolean(mpfExempt),
      phase: limits.phase,
      rate: 0,
      minMonthly: limits.minMonthly,
      maxMonthly: limits.maxMonthly,
      regularMonthEmployee: 0,
      regularMonthEmployer: 0,
      bonusMonthRelevantIncome: 0,
      bonusMonthEmployee: 0,
      bonusMonthEmployer: 0,
      extraMpfFromBonus: 0,
      annualEmployee: 0,
      annualEmployer: 0,
      annualTotal: 0,
    };
  }

  const rate = limits.rate;
  const minM = limits.minMonthly;
  const maxM = limits.maxMonthly;
  const activeMonths = limits.activeMonthsInYear;

  const calcSingleMonth = (ri) => {
    if (ri <= 0) return { ee: 0, er: 0 };
    const capped = Math.min(ri, maxM);
    const ee = ri < minM ? 0 : round2(capped * rate);
    // Employer ALWAYS contributes 5% even when RI < minMonthly
    const er = round2(capped * rate);
    return { ee, er };
  };

  const reg = calcSingleMonth(baseMonthly);

  let annualEmployee;
  let annualEmployer;
  let bonusMonthRelevantIncome = baseMonthly;
  let bonusMonthEmployee = reg.ee;
  let bonusMonthEmployer = reg.er;
  let extraMpfFromBonus = 0;

  if (totalBonusAndDoublePay > 0 && activeMonths >= 1) {
    const regularMonths = activeMonths - 1;
    bonusMonthRelevantIncome = round2(baseMonthly + totalBonusAndDoublePay);
    const bm = calcSingleMonth(bonusMonthRelevantIncome);
    bonusMonthEmployee = bm.ee;
    bonusMonthEmployer = bm.er;
    extraMpfFromBonus = round2(bm.ee - reg.ee);
    annualEmployee = round2(reg.ee * regularMonths + bm.ee);
    annualEmployer = round2(reg.er * regularMonths + bm.er);
  } else {
    annualEmployee = round2(reg.ee * activeMonths);
    annualEmployer = round2(reg.er * activeMonths);
  }

  return {
    applicable: true,
    exempt: false,
    phase: limits.phase,
    rate,
    minMonthly: minM,
    maxMonthly: maxM,
    regularMonthEmployee: reg.ee,
    regularMonthEmployer: reg.er,
    bonusMonthRelevantIncome,
    bonusMonthEmployee,
    bonusMonthEmployer,
    extraMpfFromBonus,
    annualEmployee,
    annualEmployer,
    annualTotal: round2(annualEmployee + annualEmployer),
  };
}

/**
 * Compute progressive salaries tax from Schedule 2 brackets.
 */
export function calculateProgressiveTax(netChargeableIncome, brackets) {
  const nci = Math.max(0, netChargeableIncome);
  if (nci <= 0) {
    return { tax: 0, marginalRate: 0, bracketIndex: -1, breakdown: [] };
  }

  let remaining = nci;
  let totalTax = 0;
  let marginalRate = brackets[0].rate;
  let bracketIndex = 0;
  const breakdown = [];

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    if (remaining <= 0) break;
    const taxableInBracket = b.width === null ? remaining : Math.min(remaining, b.width);
    const taxInBracket = taxableInBracket * b.rate;
    totalTax += taxInBracket;
    marginalRate = b.rate;
    bracketIndex = i;
    breakdown.push({
      index: i,
      min: b.min,
      max: b.max,
      width: b.width,
      rate: b.rate,
      taxableAmount: round2(taxableInBracket),
      taxAmount: round2(taxInBracket),
    });
    remaining -= taxableInBracket;
  }

  return {
    tax: Math.floor(totalTax + 1e-9),
    marginalRate,
    bracketIndex,
    breakdown,
  };
}

/**
 * Compute standard rate salaries tax from Schedule 1 (single flat or 2024/25+ two-tiered 15%/16%).
 */
export function calculateStandardTax(netIncome, standardRateConfig) {
  const ni = Math.max(0, netIncome);
  if (ni <= 0) {
    return { tax: 0, marginalRate: 0, tier1Tax: 0, tier2Tax: 0 };
  }
  if (standardRateConfig.type === 'twoTiered') {
    const tier1Income = Math.min(ni, standardRateConfig.tier1Limit);
    const tier2Income = Math.max(0, ni - standardRateConfig.tier1Limit);
    const tier1Tax = tier1Income * standardRateConfig.tier1Rate;
    const tier2Tax = tier2Income * standardRateConfig.tier2Rate;
    const total = Math.floor(tier1Tax + tier2Tax + 1e-9);
    const marginalRate = tier2Income > 0 ? standardRateConfig.tier2Rate : standardRateConfig.tier1Rate;
    return {
      tax: total,
      marginalRate,
      tier1Tax: round2(tier1Tax),
      tier2Tax: round2(tier2Tax),
    };
  }
  const total = Math.floor(ni * standardRateConfig.rate + 1e-9);
  return {
    tax: total,
    marginalRate: standardRateConfig.rate,
    tier1Tax: total,
    tier2Tax: 0,
  };
}

/**
 * Compute the exact Net Income threshold where standard rate becomes cheaper than progressive rate.
 * Returns null if standard rate is >= top progressive rate (never switches).
 */
export function findStandardRateSwitchPoint(totalAllowances, schedule) {
  const brackets = schedule.progressiveBrackets;
  const topBracket = brackets[brackets.length - 1];
  const stdRate1 = schedule.standardRate.type === 'twoTiered'
    ? schedule.standardRate.tier1Rate
    : schedule.standardRate.rate;

  if (topBracket.rate <= stdRate1) return null;

  // Tax on lower progressive brackets (all finite brackets before remainder)
  let lowerWidth = 0;
  let lowerTax = 0;
  for (let i = 0; i < brackets.length - 1; i++) {
    lowerWidth += brackets[i].width;
    lowerTax += brackets[i].width * brackets[i].rate;
  }

  // In top bracket: progTax(N) = lowerTax + topRate * (N - A - lowerWidth)
  // Solve lowerTax + topRate * (N - A - lowerWidth) = stdRate1 * N
  // => N * (topRate - stdRate1) = topRate * (A + lowerWidth) - lowerTax
  const numerator = topBracket.rate * (totalAllowances + lowerWidth) - lowerTax;
  const denominator = topBracket.rate - stdRate1;
  const nSwitch = numerator / denominator;

  if (!Number.isFinite(nSwitch) || nSwitch <= 0) return null;

  // Verify whether switch happens above $5M two-tier threshold (rare, huge allowances)
  if (schedule.standardRate.type === 'twoTiered' && nSwitch > schedule.standardRate.tier1Limit) {
    const t2Rate = schedule.standardRate.tier2Rate;
    if (topBracket.rate <= t2Rate) return null;
    const t1Limit = schedule.standardRate.tier1Limit;
    // stdTax(N) = t1Limit * stdRate1 + (N - t1Limit) * t2Rate = N * t2Rate - t1Limit * (t2Rate - stdRate1)
    const num2 = topBracket.rate * (totalAllowances + lowerWidth) - lowerTax - t1Limit * (t2Rate - stdRate1);
    const den2 = topBracket.rate - t2Rate;
    return roundHkd(num2 / den2);
  }

  return roundHkd(nSwitch);
}

/**
 * Calculate total statutory allowances for a given year and taxpayer profile.
 */
function calculateAllowances(input, schedule, applicable) {
  const zero = {
    basic: 0,
    married: 0,
    singleParent: 0,
    child: 0,
    childNewbornAdditional: 0,
    dependentParent60Plus: 0,
    dependentParent60PlusAdditional: 0,
    dependentParent55to59: 0,
    dependentParent55to59Additional: 0,
    dependentSibling: 0,
    disabledDependant: 0,
    personalDisability: 0,
    total: 0,
  };
  if (!applicable.allowances || !schedule.allowances) return zero;

  const a = schedule.allowances;
  const isMarried = Boolean(
    input.isMarried || input.married || input.maritalStatus === 'married'
  );
  const basic = isMarried ? 0 : a.basic;
  const married = isMarried ? a.married : 0;

  const childrenCount = sanitizeInt(input.childrenCount ?? input.children, 0, 9);
  const singleParent = !isMarried && childrenCount >= 1 && Boolean(input.singleParent)
    ? a.singleParent
    : 0;

  // Base child allowance
  let child = 0;
  if (childrenCount > 0) {
    if (Array.isArray(a.childSchedule)) {
      for (let i = 0; i < childrenCount; i++) {
        child += a.childSchedule[Math.min(i, a.childSchedule.length - 1)];
      }
      child = Math.min(child, a.childCap);
    } else {
      child = Math.min(childrenCount * a.childPerChild, a.childCap);
    }
  }

  // Additional child allowance for newborn(s) (2007/08–2025/26: birth year; 2026/27+: first 2 years)
  const newbornCount = sanitizeInt(input.newbornChildrenCount ?? input.newbornChildren, 0, childrenCount);
  const childNewbornAdditional = a.childNewbornAdditional > 0
    ? Math.min(newbornCount * a.childNewbornAdditional, a.childCap)
    : 0;

  // Dependent parents / grandparents
  const p60 = sanitizeInt(input.parents60PlusCount, 0, 12);
  const p60Res = sanitizeInt(input.parents60PlusResidingCount, 0, p60);
  const p55 = sanitizeInt(input.parents55to59Count, 0, 12);
  const p55Res = sanitizeInt(input.parents55to59ResidingCount, 0, p55);

  const dependentParent60Plus = p60 * a.parent60;
  const dependentParent60PlusAdditional = p60Res * a.parent60Additional;
  const dependentParent55to59 = p55 * a.parent55;
  const dependentParent55to59Additional = p55Res * a.parent55Additional;

  const dependentSibling = sanitizeInt(input.dependentSiblingsCount, 0, 12) * a.sibling;
  const disabledDependant = sanitizeInt(input.disabledDependantsCount, 0, 12) * a.disabledDependant;
  const personalDisability = Boolean(input.personalDisability) ? a.personalDisability : 0;

  const total =
    basic +
    married +
    singleParent +
    child +
    childNewbornAdditional +
    dependentParent60Plus +
    dependentParent60PlusAdditional +
    dependentParent55to59 +
    dependentParent55to59Additional +
    dependentSibling +
    disabledDependant +
    personalDisability;

  return {
    basic,
    married,
    singleParent,
    child,
    childNewbornAdditional,
    dependentParent60Plus,
    dependentParent60PlusAdditional,
    dependentParent55to59,
    dependentParent55to59Additional,
    dependentSibling,
    disabledDependant,
    personalDisability,
    total,
  };
}

/**
 * Calculate statutory concessionary deductions clamped to Cap. 112 Schedules 3A–3G.
 */
function calculateDeductions(input, assessableIncome, mpfResult, schedule, applicable) {
  const zero = {
    mpfMandatory: 0,
    vhis: 0,
    qdap: 0,
    tvc: 0,
    qdapTvcTotal: 0,
    homeLoanInterest: 0,
    domesticRent: 0,
    elderlyResidentialCare: 0,
    selfEducation: 0,
    assistedReproductiveService: 0,
    charitableDonations: 0,
    total: 0,
  };
  if (!applicable.deductions || assessableIncome <= 0) return zero;

  const caps = schedule.deductions;

  // 1. Mandatory MPF contributions (Schedule 3B)
  const disableAutoMpf = Boolean(input.disableAutoMpfDeduction);
  const rawMpfDed =
    !applicable.mpfEmployee || disableAutoMpf
      ? 0
      : mpfResult.annualEmployee;
  const mpfMandatory = Math.min(rawMpfDed, caps.mpfMandatory);

  // 2. VHIS (Schedule 3E, 2019/20+)
  const vhisInsuredCount = Math.max(1, sanitizeInt(input.vhisInsuredCount ?? 1, 1, 20));
  const vhis = caps.vhisPerInsured > 0
    ? Math.min(sanitizeNonNeg(input.vhis), vhisInsuredCount * caps.vhisPerInsured)
    : 0;

  // 3. QDAP + TVC combined ceiling (Schedule 3F, 2019/20+, $60,000)
  const rawQdap = sanitizeNonNeg(input.qdap);
  const rawTvc = sanitizeNonNeg(input.tvc);
  const qdapTvcTotal = caps.qdapTvcCombined > 0
    ? Math.min(rawQdap + rawTvc, caps.qdapTvcCombined)
    : 0;
  // Attribute deductible split cleanly (TVC first up to cap, then QDAP)
  const tvc = Math.min(rawTvc, qdapTvcTotal);
  const qdap = Math.min(rawQdap, Math.max(0, qdapTvcTotal - tvc));

  // 4. Home Loan Interest (Schedule 3D) vs Domestic Rent (Schedule 3G) — mutually exclusive
  const hasNewbornHousingBonus = Boolean(
    input.hasQualifyingNewbornForHousing ||
    input.useAdditionalHousingCeiling ||
    sanitizeInt(input.newbornChildrenCount ?? input.newbornChildren, 0, 9) > 0
  );
  const hliCap =
    caps.homeLoanInterestBasic +
    (hasNewbornHousingBonus ? caps.homeLoanInterestAdditional : 0);
  const rentCap =
    caps.domesticRentBasic > 0
      ? caps.domesticRentBasic + (hasNewbornHousingBonus ? caps.domesticRentAdditional : 0)
      : 0;

  const candidateHli = Math.min(sanitizeNonNeg(input.homeLoanInterest), hliCap);
  const candidateRent = Math.min(sanitizeNonNeg(input.domesticRent), rentCap);

  let homeLoanInterest = 0;
  let domesticRent = 0;
  if (input.housingDeductionType === 'homeLoanInterest') {
    homeLoanInterest = candidateHli;
  } else if (input.housingDeductionType === 'domesticRent') {
    domesticRent = candidateRent;
  } else if (candidateHli >= candidateRent) {
    homeLoanInterest = candidateHli;
  } else {
    domesticRent = candidateRent;
  }

  // 5. Elderly Residential Care Expenses (Schedule 3C)
  const elderlyCareParentsCount = Math.max(1, sanitizeInt(input.elderlyCareParentsCount ?? 1, 1, 8));
  const elderlyResidentialCare = caps.elderlyResidentialCare > 0
    ? Math.min(
        sanitizeNonNeg(input.elderlyResidentialCare),
        elderlyCareParentsCount * caps.elderlyResidentialCare
      )
    : 0;

  // 6. Self-Education Expenses (Schedule 3A)
  const selfEducation = caps.selfEducation > 0
    ? Math.min(sanitizeNonNeg(input.selfEducation), caps.selfEducation)
    : 0;

  // 7. Assisted Reproductive Service Expenses (2024/25+)
  const assistedReproductiveService = caps.assistedReproductiveService > 0
    ? Math.min(
        sanitizeNonNeg(input.assistedReproductiveService),
        caps.assistedReproductiveService
      )
    : 0;

  // 8. Approved Charitable Donations (>= $100, capped at % of assessable income less other expenses)
  const rawDonation = sanitizeNonNeg(input.charitableDonations);
  const donationBase = Math.max(0, assessableIncome - selfEducation);
  const donationCap = Math.floor(donationBase * caps.charitableDonationRate);
  const charitableDonations = rawDonation >= 100 ? Math.min(rawDonation, donationCap) : 0;

  const total = round2(
    mpfMandatory +
      vhis +
      qdapTvcTotal +
      homeLoanInterest +
      domesticRent +
      elderlyResidentialCare +
      selfEducation +
      assistedReproductiveService +
      charitableDonations
  );

  return {
    mpfMandatory: round2(mpfMandatory),
    vhis: round2(vhis),
    qdap: round2(qdap),
    tvc: round2(tvc),
    qdapTvcTotal: round2(qdapTvcTotal),
    homeLoanInterest: round2(homeLoanInterest),
    domesticRent: round2(domesticRent),
    elderlyResidentialCare: round2(elderlyResidentialCare),
    selfEducation: round2(selfEducation),
    assistedReproductiveService: round2(assistedReproductiveService),
    charitableDonations: round2(charitableDonations),
    total,
  };
}

/**
 * Hong Kong Tax Cliff Radar & optimization analysis engine.
 * Strictly gated by `res.applicable.taxCliffRadar` — disabled capabilities never emit alerts.
 */
export function analyzeHkTaxInsights(calcResult) {
  const res = calcResult && calcResult.applicable && calcResult.tax
    ? calcResult
    : calculateHkSalary(calcResult);

  const radar = res.applicable.taxCliffRadar;
  const schedule = getHkTaxYearSchedule(res.taxYear);
  const insights = [];

  if (res.applicable.isSixtyDayExempt) {
    insights.push({
      type: 'sixty_day_exemption',
      status: 'active',
      severity: 'positive',
      daysInHk: res.applicable.daysInHk,
      thresholdDays: 60,
    });
  }

  // 1. Standard Rate Switch Point Detection
  if (radar.standardRateSwitch && res.tax.netIncome > 0) {
    const switchPoint = findStandardRateSwitchPoint(res.allowances.total, schedule);
    if (res.tax.usedStandardRate) {
      insights.push({
        type: 'standard_rate_switch',
        status: 'active',
        severity: 'info',
        switchPointNetIncome: switchPoint,
        netIncome: res.tax.netIncome,
        taxSavedVsProgressive: Math.max(0, res.tax.progressiveTax - res.tax.standardTax),
        marginalRate: res.tax.marginalTaxRate,
      });
    } else if (switchPoint !== null) {
      const distance = Math.max(0, switchPoint - res.tax.netIncome);
      if (distance <= 300000) {
        insights.push({
          type: 'standard_rate_switch',
          status: 'approaching',
          severity: 'info',
          switchPointNetIncome: switchPoint,
          netIncome: res.tax.netIncome,
          distanceToSwitch: distance,
        });
      }
    }
  }

  // 2. Next Progressive Bracket OR Two-Tiered Standard Rate $5M (15% -> 16%) Threshold
  if (radar.progressiveBracket && res.tax.taxMethod === 'progressive' && res.tax.netChargeableIncome > 0) {
    const brackets = schedule.progressiveBrackets;
    const idx = res.tax.progressiveBracketIndex;
    const current = idx >= 0 ? brackets[idx] : brackets[0];
    const next = idx >= 0 && idx + 1 < brackets.length ? brackets[idx + 1] : null;
    if (next && current.max !== null) {
      const distanceToNext = Math.max(0, current.max - res.tax.netChargeableIncome);
      insights.push({
        type: 'progressive_bracket',
        status: distanceToNext <= 25000 ? 'approaching' : 'active',
        severity: 'info',
        currentRate: current.rate,
        nextRate: next.rate,
        threshold: current.max,
        netChargeableIncome: res.tax.netChargeableIncome,
        distanceToNext,
      });
    }
  }

  if (radar.twoTierStandard5M && schedule.standardRate.type === 'twoTiered' && res.tax.netIncome > 0) {
    const limit = schedule.standardRate.tier1Limit; // $5,000,000
    if (res.tax.netIncome > limit) {
      insights.push({
        type: 'two_tier_standard_5m',
        status: 'triggered',
        severity: 'warning',
        threshold: limit,
        netIncome: res.tax.netIncome,
        excessOver5M: round2(res.tax.netIncome - limit),
        tier1Rate: schedule.standardRate.tier1Rate,
        tier2Rate: schedule.standardRate.tier2Rate,
      });
    } else if (res.tax.usedStandardRate || limit - res.tax.netIncome <= 500000) {
      insights.push({
        type: 'two_tier_standard_5m',
        status: 'approaching',
        severity: 'info',
        threshold: limit,
        netIncome: res.tax.netIncome,
        distanceTo5M: round2(limit - res.tax.netIncome),
        tier1Rate: schedule.standardRate.tier1Rate,
        tier2Rate: schedule.standardRate.tier2Rate,
      });
    }
  }

  // 3. MPF $7,100 Start Cliff & $30,000 Cap
  if (radar.mpfThresholds && res.monthly.gross > 0) {
    const minM = res.mpf.minMonthly;
    const maxM = res.mpf.maxMonthly;
    const mGross = res.monthly.gross;

    if (mGross < minM && minM - mGross <= 1500) {
      insights.push({
        type: 'mpf_min_cliff',
        status: 'approaching',
        severity: 'warning',
        minRelevantIncome: minM,
        monthlyGross: mGross,
        distanceToCliff: round2(minM - mGross),
        cliffJumpMonthly: round2(minM * res.mpf.rate),
      });
    } else if (mGross >= minM && mGross <= minM + 500) {
      insights.push({
        type: 'mpf_min_cliff',
        status: 'triggered',
        severity: 'warning',
        minRelevantIncome: minM,
        monthlyGross: mGross,
        monthlyEmployeeMpf: res.mpf.regularMonthEmployee,
      });
    }

    if (mGross >= maxM) {
      insights.push({
        type: 'mpf_max_cap',
        status: 'capped',
        severity: 'positive',
        maxRelevantIncome: maxM,
        monthlyGross: mGross,
        monthlyCapContribution: round2(maxM * res.mpf.rate),
      });
    } else if (maxM - mGross <= 5000) {
      insights.push({
        type: 'mpf_max_cap',
        status: 'approaching',
        severity: 'info',
        maxRelevantIncome: maxM,
        monthlyGross: mGross,
        distanceToCap: round2(maxM - mGross),
      });
    }
  }

  // 4. TVC / QDAP Tax-Saving Sweet Spot (strictly only under progressive tax & salariesTax > 0)
  if (
    radar.tvcQdapSweetSpot &&
    res.tax.taxMethod === 'progressive' &&
    res.tax.salariesTax > 0 &&
    res.tax.netChargeableIncome > 0
  ) {
    const cap = schedule.deductions.qdapTvcCombined;
    const used = res.deductions.qdapTvcTotal;
    const remainingCap = Math.max(0, cap - used);
    if (remainingCap > 0) {
      // Exact tax saving by reducing netChargeableIncome by remainingCap
      const reducedNci = Math.max(0, res.tax.netChargeableIncome - remainingCap);
      const reducedProg = calculateProgressiveTax(reducedNci, schedule.progressiveBrackets).tax;
      const estimatedTaxSaving = Math.max(0, res.tax.progressiveTax - reducedProg);
      if (estimatedTaxSaving > 0) {
        insights.push({
          type: 'tvc_qdap_sweet_spot',
          status: 'opportunity',
          severity: 'positive',
          cap,
          used,
          remainingCap,
          marginalRate: res.tax.marginalTaxRate,
          estimatedTaxSaving: Math.min(estimatedTaxSaving, res.tax.salariesTax),
        });
      }
    }
  }

  return {
    taxYear: res.taxYear,
    employmentMode: res.employmentMode,
    insights,
  };
}

/**
 * Main Hong Kong Salaries Tax & MPF Calculator Engine.
 *
 * @param {object} [input]
 */
export function calculateHkSalary(input = {}) {
  const taxYear = normalizeHkTaxYear(input.taxYear ?? input.year ?? DEFAULT_HK_TAX_YEAR);
  const startYear = parseHkTaxYearStart(taxYear);
  if (startYear < FIRST_HK_CALC_YEAR) {
    throw new RangeError(
      `Hong Kong salaries tax calculation supports ${formatHkTaxYear(FIRST_HK_CALC_YEAR)} onwards (received "${taxYear}").`
    );
  }

  const employmentMode = normalizeHkEmploymentMode(input.employmentMode);
  const daysInYear = sanitizeInt(input.daysInYear ?? 365, 365, 366);
  const daysInHk =
    employmentMode === 'nonHkEmployment'
      ? Math.max(0, Math.min(daysInYear, Math.floor(Number.isFinite(Number(input.daysInHk)) ? Number(input.daysInHk) : daysInYear)))
      : daysInYear;
  const mpfExempt = Boolean(input.mpfExempt);

  const schedule = getHkTaxYearSchedule(taxYear);
  const applicable = getHkCapabilities({
    employmentMode,
    taxYear,
    daysInHk,
    mpfExempt,
  });

  // 1. Resolve income components (fixed monthly salary, double pay, bonus)
  const hasExplicitMonthly =
    input.monthlySalary !== undefined &&
    input.monthlySalary !== null &&
    input.inputMode !== 'annual';
  const inputMode = input.inputMode === 'monthly' || hasExplicitMonthly ? 'monthly' : 'annual';

  const doublePayMonths =
    input.doublePayMonths !== undefined
      ? sanitizeNonNeg(input.doublePayMonths)
      : input.guaranteedMonths !== undefined
        ? Math.max(0, sanitizeNonNeg(input.guaranteedMonths) - 12)
        : 0;
  const bonus = sanitizeNonNeg(input.bonus ?? input.extraBonus);

  let monthlySalary;
  let baseAnnualSalary;
  let doublePayAmount;
  let annualGross;

  if (inputMode === 'monthly') {
    monthlySalary = sanitizeNonNeg(input.monthlySalary);
    baseAnnualSalary = round2(monthlySalary * 12);
    doublePayAmount = round2(monthlySalary * doublePayMonths);
    annualGross = round2(baseAnnualSalary + doublePayAmount + bonus);
  } else {
    const rawAnnual = sanitizeNonNeg(input.annualSalary ?? input.grossSalary ?? input.amount);
    if (doublePayMonths > 0 || bonus > 0) {
      // If annualSalary is base + double pay + bonus supplied separately:
      // treat rawAnnual as base 12-month salary if bonus/doublePayMonths also passed,
      // otherwise divide by 12.
      monthlySalary = round2(rawAnnual / 12);
      baseAnnualSalary = round2(rawAnnual);
      doublePayAmount = round2(monthlySalary * doublePayMonths);
      annualGross = round2(baseAnnualSalary + doublePayAmount + bonus);
    } else {
      annualGross = round2(rawAnnual);
      baseAnnualSalary = annualGross;
      monthlySalary = round2(annualGross / 12);
      doublePayAmount = 0;
    }
  }

  // 2. MPF Calculation (strictly payout-month capped; employer 5% even below $7,100)
  const mpf = calculateHkMpf({
    monthlySalary,
    doublePayMonths,
    bonus,
    taxYear,
    mpfExempt,
  });

  // 3. Assessable Income (with non-HK employment 60-day exemption & days-in-HK apportionment)
  let apportionmentRatio = 1;
  let assessableIncome = annualGross;
  if (employmentMode === 'nonHkEmployment') {
    if (daysInHk <= 60) {
      apportionmentRatio = 0;
      assessableIncome = 0;
    } else {
      apportionmentRatio = daysInHk / daysInYear;
      assessableIncome = roundHkd(annualGross * apportionmentRatio);
    }
  }

  // 4. Allowances & Concessionary Deductions
  const allowances = calculateAllowances(input, schedule, applicable);
  const deductions = calculateDeductions(input, assessableIncome, mpf, schedule, applicable);

  // 5. Dual-Track Lower-of-Two Salaries Tax
  const netIncome = applicable.isSixtyDayExempt
    ? 0
    : round2(Math.max(0, assessableIncome - deductions.total));
  const netChargeableIncome = applicable.isSixtyDayExempt
    ? 0
    : round2(Math.max(0, netIncome - allowances.total));

  let progressiveResult = { tax: 0, marginalRate: 0, bracketIndex: -1, breakdown: [] };
  let standardResult = { tax: 0, marginalRate: 0, tier1Tax: 0, tier2Tax: 0 };
  let taxBeforeReduction = 0;
  let usedStandardRate = false;
  let taxMethod = 'exempt';
  let oneOffTaxReduction = 0;
  let salariesTax = 0;
  let marginalTaxRate = 0;

  if (!applicable.isSixtyDayExempt && netIncome > 0) {
    progressiveResult = calculateProgressiveTax(netChargeableIncome, schedule.progressiveBrackets);
    standardResult = calculateStandardTax(netIncome, schedule.standardRate);

    usedStandardRate = standardResult.tax < progressiveResult.tax;
    taxBeforeReduction = Math.min(progressiveResult.tax, standardResult.tax);

    if (taxBeforeReduction === 0) {
      taxMethod = 'exempt';
      marginalTaxRate = 0;
    } else if (usedStandardRate) {
      taxMethod = 'standard';
      marginalTaxRate = standardResult.marginalRate;
    } else {
      taxMethod = 'progressive';
      marginalTaxRate = progressiveResult.marginalRate;
    }

    if (applicable.oneOffTaxReduction && taxBeforeReduction > 0) {
      oneOffTaxReduction = Math.min(
        Math.floor(taxBeforeReduction * schedule.taxReduction.rate + 1e-9),
        schedule.taxReduction.cap
      );
    }
    salariesTax = Math.max(0, taxBeforeReduction - oneOffTaxReduction);
  }

  // 6. Cashflow & Conservation: annualGross - salariesTax - mpfEmployee - tvc === takeHomePay
  const annualTvc = sanitizeNonNeg(input.tvc);
  const annualTotalDeductions = round2(salariesTax + mpf.annualEmployee + annualTvc);
  const annualNetPay = round2(annualGross - annualTotalDeductions);
  const annualEmployerTotalCost = round2(annualGross + mpf.annualEmployer);

  const effectiveTaxRate = annualGross > 0 ? round2((salariesTax / annualGross) * 100) : 0;
  const effectiveTotalDeductionRate =
    annualGross > 0 ? round2((annualTotalDeductions / annualGross) * 100) : 0;

  const result = {
    taxYear,
    inputMode,
    employmentMode,
    applicable,
    effectiveTaxRate,
    effectiveTotalDeductionRate,
    marginalTaxRate,
    marginalTaxRatePercent: round2(marginalTaxRate * 100),
    monthly: {
      gross: round2(monthlySalary),
      mpfEmployee: mpf.regularMonthEmployee,
      mpfEmployer: mpf.regularMonthEmployer,
      salariesTaxAverage: round2(salariesTax / 12),
      tvcAverage: round2(annualTvc / 12),
      netPayAverage: round2(annualNetPay / 12),
      regularMonthNetBeforeTax: round2(monthlySalary - mpf.regularMonthEmployee),
    },
    annual: {
      baseSalary: baseAnnualSalary,
      doublePayMonths,
      doublePayAmount,
      bonus,
      gross: annualGross,
      assessableIncome,
      apportionmentRatio,
      mpfEmployee: mpf.annualEmployee,
      mpfEmployer: mpf.annualEmployer,
      tvc: annualTvc,
      salariesTax,
      taxBeforeReduction,
      oneOffTaxReduction,
      totalDeductions: annualTotalDeductions,
      netPay: annualNetPay,
      takeHomePay: annualNetPay,
      employerTotalCost: annualEmployerTotalCost,
      totalCompensationIncludingMpf: annualEmployerTotalCost,
    },
    mpf,
    allowances,
    deductions,
    tax: {
      assessableIncome,
      netIncome,
      netChargeableIncome,
      progressiveTax: progressiveResult.tax,
      progressiveBracketIndex: progressiveResult.bracketIndex,
      progressiveBreakdown: progressiveResult.breakdown,
      standardTax: standardResult.tax,
      standardRateType: schedule.standardRate.type,
      usedStandardRate,
      taxMethod,
      taxBeforeReduction,
      oneOffTaxReduction,
      oneOffTaxReductionCap: applicable.oneOffTaxReduction ? schedule.taxReduction.cap : 0,
      oneOffTaxReductionRate: applicable.oneOffTaxReduction ? schedule.taxReduction.rate : 0,
      salariesTax,
      effectiveTaxRate,
      marginalTaxRate,
      marginalTaxRatePercent: round2(marginalTaxRate * 100),
      standardRateSwitchPoint: findStandardRateSwitchPoint(allowances.total, schedule),
    },
  };

  result.taxCliffRadar = analyzeHkTaxInsights(result);
  return result;
}

// ---------------------------------------------------------------------------
// Currency Formatters (HKD)
// ---------------------------------------------------------------------------

/**
 * Format an amount in Hong Kong Dollars (HKD).
 * Default prefix is '$' (PayGauge HK single-site convention); pass `{ showCode: true }` for 'HK$'.
 */
export function formatHkd(n, options = {}) {
  const prefix = options.prefix ?? (options.showCode ? 'HK$' : '$');
  const decimals = options.decimals ?? 0;
  const num = Number(n);
  const safe = Number.isFinite(num) ? num : 0;
  const factor = 10 ** decimals;
  const rounded = Math.round((safe + Number.EPSILON) * factor) / factor;
  const absFormatted = Math.abs(rounded).toLocaleString('en-HK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return rounded < 0 ? `-${prefix}${absFormatted}` : `${prefix}${absFormatted}`;
}

/**
 * Compact HKD formatter (e.g. $5M, $1.25M, $380k, $950).
 */
export function formatHkCompact(n, options = {}) {
  const prefix = options.prefix ?? (options.showCode ? 'HK$' : '$');
  const num = Number(n);
  const safe = Number.isFinite(num) ? num : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs >= 1000000) {
    const m = abs / 1000000;
    return `${sign}${prefix}${Number.isInteger(m) ? m : Number(m.toFixed(2))}M`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}${prefix}${Number.isInteger(k) ? k : Number(k.toFixed(1))}k`;
  }
  return `${sign}${prefix}${Math.round(abs).toLocaleString('en-HK')}`;
}

/**
 * Signed HKD formatter (+$1,200 / -$1,200 / $0).
 */
export function formatSignedHkd(n, options = {}) {
  const rounded = roundHkd(Number.isFinite(Number(n)) ? Number(n) : 0);
  if (rounded === 0) return formatHkd(0, options);
  return `${rounded > 0 ? '+' : '-'}${formatHkd(Math.abs(rounded), options)}`;
}
