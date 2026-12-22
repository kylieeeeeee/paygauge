// src/lib/tw/tw-tax.js
import {
  DEFAULT_TW_TAX_YEAR,
  HISTORICAL_TW_SOCIAL_SOURCES,
  INCOME_TAX_SCHEDULES,
  LABOR_INSURANCE_SCHEDULES,
  LABOR_PENSION_SCHEDULES,
  LATEST_COMPLETE_TW_TAX_YEAR,
  LATEST_INCOME_TAX_YEAR,
  LATEST_NHI_YEAR,
  MINIMUM_WAGES,
  NHI_SCHEDULES,
  SUPPORTED_TW_TAX_YEARS,
  TW_SALARY_YEARS,
  TW_SOCIAL_INSURANCE_YEARS,
  TW_SOURCES,
  TW_TAX_TABLES,
  getTwTaxTable,
  normalizeTwTaxYear,
} from './tw-tax-tables.js';
import { TW_HISTORICAL_TAX_SCHEDULES } from './tw-historical-tax-data.js';

export {
  DEFAULT_TW_TAX_YEAR,
  LATEST_COMPLETE_TW_TAX_YEAR,
  SUPPORTED_TW_TAX_YEARS,
  TW_SALARY_YEARS,
  TW_SOCIAL_INSURANCE_YEARS,
  HISTORICAL_TW_SOCIAL_SOURCES,
  TW_SOURCES,
  TW_TAX_TABLES,
  LABOR_INSURANCE_SCHEDULES,
  LABOR_PENSION_SCHEDULES,
  NHI_SCHEDULES,
  INCOME_TAX_SCHEDULES,
  MINIMUM_WAGES,
  normalizeTwTaxYear,
  getTwTaxTable,
};

export const TW_RESIDENCY_CAPABILITIES = Object.freeze({
  resident: Object.freeze({
    progressiveTaxBrackets: true,
    exemptionsAndDeductions: true,
    nonResidentWithholding: false,
    laborInsurance: true,
    employmentInsuranceToggle: true,
    nhiStandard: true,
    nhiSupplementary: true,
    defaultLaborPensionEligible: true,
    taxRatesCardLayout: 'resident',
  }),
  nonResident: Object.freeze({
    progressiveTaxBrackets: false,
    exemptionsAndDeductions: false,
    nonResidentWithholding: true,
    laborInsurance: true,
    employmentInsuranceToggle: true,
    nhiStandard: true,
    nhiSupplementary: true,
    defaultLaborPensionEligible: false,
    taxRatesCardLayout: '2col',
  }),
});

/**
 * Single Source of Truth for Taiwan residency & statutory capability flags.
 * All calculation gates, frontend controls, /tw/tax-rates cards, and tax-cliff
 * radar alerts MUST read `applicable.*` from this function.
 */
export function getTwCapabilities({
  residency = 'resident',
  year = DEFAULT_TW_TAX_YEAR,
  laborPensionEligible,
  includeEmploymentInsurance = true,
  inputMode = 'monthly',
} = {}) {
  const cleanResidency =
    residency === 'nonResident' || residency === 'non_resident' ? 'nonResident' : 'resident';
  const cleanYear = normalizeTwTaxYear(year);
  const cleanInputMode = inputMode === 'annual' ? 'annual' : 'monthly';
  const base = TW_RESIDENCY_CAPABILITIES[cleanResidency];
  const lpEligible =
    laborPensionEligible === undefined
      ? base.defaultLaborPensionEligible
      : Boolean(laborPensionEligible);
  const includeEi =
    includeEmploymentInsurance === undefined ? true : Boolean(includeEmploymentInsurance);
  const voluntaryPensionTaxSaving = cleanResidency === 'resident' && lpEligible;

  return {
    residency: cleanResidency,
    year: cleanYear,
    inputMode: cleanInputMode,
    progressiveTaxBrackets: base.progressiveTaxBrackets,
    exemptionsAndDeductions: base.exemptionsAndDeductions,
    nonResidentWithholding: base.nonResidentWithholding,
    laborInsurance: base.laborInsurance,
    employmentInsuranceToggle: base.employmentInsuranceToggle,
    includeEmploymentInsurance: includeEi,
    nhiStandard: base.nhiStandard,
    nhiSupplementary: base.nhiSupplementary,
    laborPension: lpEligible,
    voluntaryPensionTaxSaving,
    taxCliffRadar: {
      incomeTaxBracket: base.progressiveTaxBrackets,
      nonResident15xMinWageCliff: base.nonResidentWithholding,
      voluntaryPension: voluntaryPensionTaxSaving,
      nhiBonus4x: base.nhiSupplementary,
      bracketJump: base.laborInsurance || base.nhiStandard,
    },
    taxRatesCardLayout: base.taxRatesCardLayout,
  };
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function roundTwd(n) {
  return Math.round(n + Number.EPSILON);
}

/**
 * Find the matching tier for a monthly salary in an ascending official tier list.
 * Follows Taiwan statutory tiering: any salary exceeding a tier's `max` advances to
 * the next tier, up to the open-ended top tier (`max === null`).
 *
 * @param {number} monthlySalary
 * @param {readonly Array<{ min: number, max: number | null }>} tiers
 */
export function findTierByMonthlySalary(monthlySalary, tiers) {
  if (!tiers || tiers.length === 0 || !Number.isFinite(monthlySalary) || monthlySalary <= 0) {
    return null;
  }
  for (const tier of tiers) {
    if (tier.max === null || monthlySalary <= tier.max) {
      return tier;
    }
  }
  return tiers[tiers.length - 1];
}

/**
 * Resolve NHI schedule for a given year table, falling back to LATEST_NHI_YEAR
 * when the requested year's official NHI table is pending.
 */
export function resolveNhiSchedule(table) {
  if (table.nhi) {
    return {
      schedule: table.nhi,
      isProvisionalFallback: false,
      sourceYear: table.year,
    };
  }
  const fallbackYear = table.notes?.nhiPendingFallbackYear || LATEST_NHI_YEAR;
  return {
    schedule: NHI_SCHEDULES[fallbackYear],
    isProvisionalFallback: true,
    sourceYear: fallbackYear,
  };
}

/**
 * Resolve Individual Income Tax schedule for a given year table.
 * - Uses `table.incomeTax` for 2026–2027 (official finalized).
 * - Reuses `TW_HISTORICAL_TAX_SCHEDULES` for 2013–2025 (Single Source of Truth, zero cycle).
 * - Falls back to `LATEST_INCOME_TAX_YEAR` only if neither exists.
 */
export function resolveIncomeTaxSchedule(table) {
  if (table.incomeTax) {
    return {
      schedule: table.incomeTax,
      isProvisionalFallback: false,
      sourceYear: table.year,
    };
  }
  const historical = TW_HISTORICAL_TAX_SCHEDULES[table.year];
  if (historical) {
    return {
      schedule: historical,
      isProvisionalFallback: false,
      sourceYear: table.year,
    };
  }
  const fallbackYear = table.notes?.incomeTaxPendingFallbackYear || LATEST_INCOME_TAX_YEAR;
  return {
    schedule: INCOME_TAX_SCHEDULES[fallbackYear],
    isProvisionalFallback: true,
    sourceYear: fallbackYear,
  };
}

/**
 * Retrieve a unified social insurance & labor pension summary for `/tw/tax-rates`
 * and `/api/mcp`. Returns complete metadata for 2013–2027 (ROC 102–116),
 * and `null` for 1990–2012 (pure Individual Income Tax historical range).
 *
 * @param {string | number} [year]
 */
export function getTwSocialInsuranceSummary(year = DEFAULT_TW_TAX_YEAR) {
  const normalized = normalizeTwTaxYear(year);
  const table = TW_TAX_TABLES[normalized];
  if (!table) {
    return null;
  }

  const li = table.laborInsurance;
  const lp = table.laborPension;
  const nhiInfo = resolveNhiSchedule(table);
  const nhi = nhiInfo.schedule;
  const histSrc = HISTORICAL_TW_SOCIAL_SOURCES[normalized] ?? null;

  const liSourceFile =
    histSrc?.laborInsurance?.file ??
    (normalized === '2027'
      ? TW_SOURCES.laborInsurance2027.files[0]
      : TW_SOURCES.laborInsurance2026.files[0]);
  const nhiSourceFile =
    histSrc?.nhi?.file ?? TW_SOURCES.nhi2026.files[0];
  const lpSourceFile =
    histSrc?.laborPension?.file ??
    (normalized === '2027'
      ? TW_SOURCES.laborPension2027.files[0]
      : TW_SOURCES.laborPension2026.files[0]);

  return Object.freeze({
    year: table.year,
    rocYear: table.rocYear,
    minimumWage: table.minimumWage,
    laborInsurance: Object.freeze({
      effectiveDate: li.effectiveDate,
      combinedRate: li.combinedRate,
      ordinaryRate: li.ordinaryRate,
      employmentInsuranceRate: li.employmentInsuranceRate,
      employeeShareRatio: li.employeeShareRatio,
      employerShareRatio: li.employerShareRatio,
      governmentShareRatio: li.governmentShareRatio,
      minInsuredSalary: li.tiers[0].insuredSalary,
      maxInsuredSalary: li.maxInsuredSalary,
      tierCount: li.tiers.length,
      sourceFile: liSourceFile,
    }),
    nhi: Object.freeze({
      effectiveDate: nhi.effectiveDate,
      rate: nhi.rate,
      supplementaryRate: nhi.supplementary.rate,
      supplementaryBonusMultiplier: nhi.supplementary.bonusMultiplier,
      supplementarySinglePaymentCap: nhi.supplementary.singlePaymentCap,
      employerAvgDependentsFactor: nhi.employerAvgDependentsFactor,
      avgDependents: round2(nhi.employerAvgDependentsFactor - 1),
      maxCountedDependents: nhi.maxCountedDependents,
      minInsuredAmount: nhi.tiers[0].insuredAmount,
      maxInsuredAmount: nhi.maxInsuredAmount,
      tierCount: nhi.tiers.length,
      isProvisionalFallback: nhiInfo.isProvisionalFallback,
      sourceYear: nhiInfo.sourceYear,
      carriedOverFromYear: nhi.carriedOverFromYear ?? null,
      sourceFile: nhiSourceFile,
    }),
    laborPension: Object.freeze({
      effectiveDate: lp.effectiveDate,
      employerRate: lp.employerRate,
      voluntaryRateMax: lp.voluntaryRateMax,
      annualVoluntaryCap: Math.round(lp.maxInsuredWage * lp.voluntaryRateMax * 12),
      minInsuredWage: lp.tiers[0].insuredWage,
      maxInsuredWage: lp.maxInsuredWage,
      tierCount: lp.tiers.length,
      carriedOverFromYear: lp.carriedOverFromYear ?? null,
      sourceFile: lpSourceFile,
    }),
  });
}

/**
 * Calculate monthly Labor Insurance (勞工保險) employee & employer contributions
 * directly from the official 30-day BLI share tables (exact 1-TWD alignment).
 */
export function calculateLaborInsurance(monthlySalary, laborInsuranceSchedule, options = {}) {
  const includeEmploymentInsurance =
    options.includeEmploymentInsurance === undefined
      ? true
      : Boolean(options.includeEmploymentInsurance);

  const effectiveRate = includeEmploymentInsurance
    ? laborInsuranceSchedule.combinedRate
    : laborInsuranceSchedule.ordinaryRate;

  const tier = findTierByMonthlySalary(monthlySalary, laborInsuranceSchedule.tiers);
  if (!tier) {
    return {
      grade: null,
      min: null,
      max: null,
      insuredSalary: 0,
      includeEmploymentInsurance,
      effectiveRate,
      employeeMonthly: 0,
      employerMonthly: 0,
    };
  }

  const share = includeEmploymentInsurance
    ? tier.withEmploymentInsurance
    : tier.withoutEmploymentInsurance;

  return {
    grade: tier.grade,
    min: tier.min,
    max: tier.max,
    insuredSalary: tier.insuredSalary,
    includeEmploymentInsurance,
    effectiveRate,
    employeeMonthly: share.employee,
    employerMonthly: share.employer,
  };
}

/**
 * Calculate monthly Labor Pension (勞工退休金) employer 6% and optional employee
 * voluntary contribution (0% to 6%), rounded to nearest TWD (角以下四捨五入).
 */
export function calculateLaborPension(monthlySalary, laborPensionSchedule, options = {}) {
  const eligible =
    options.laborPensionEligible === undefined ? true : Boolean(options.laborPensionEligible);
  const rawVoluntaryPct = Math.max(0, Number(options.voluntaryPensionRate) || 0);
  const maxVoluntaryPct = Math.round((laborPensionSchedule.voluntaryRateMax ?? 0.06) * 100);
  const voluntaryRatePercent = eligible ? Math.min(maxVoluntaryPct, rawVoluntaryPct) : 0;
  const voluntaryRate = voluntaryRatePercent / 100;

  if (!eligible) {
    return {
      eligible: false,
      grade: null,
      min: null,
      max: null,
      insuredWage: 0,
      employerRate: 0,
      employerMonthly: 0,
      voluntaryRate: 0,
      voluntaryRatePercent: 0,
      voluntaryMonthly: 0,
    };
  }

  const tier = findTierByMonthlySalary(monthlySalary, laborPensionSchedule.tiers);
  if (!tier) {
    return {
      eligible: true,
      grade: null,
      min: null,
      max: null,
      insuredWage: 0,
      employerRate: laborPensionSchedule.employerRate,
      employerMonthly: 0,
      voluntaryRate,
      voluntaryRatePercent,
      voluntaryMonthly: 0,
    };
  }

  const employerMonthly = roundTwd(tier.insuredWage * laborPensionSchedule.employerRate);
  const voluntaryMonthly =
    voluntaryRate > 0 ? roundTwd(tier.insuredWage * voluntaryRate) : 0;

  return {
    eligible: true,
    grade: tier.grade,
    min: tier.min,
    max: tier.max,
    insuredWage: tier.insuredWage,
    employerRate: laborPensionSchedule.employerRate,
    employerMonthly,
    voluntaryRate,
    voluntaryRatePercent,
    voluntaryMonthly,
  };
}

/**
 * Calculate monthly National Health Insurance (全民健康保險) premiums directly
 * from the official Category 1 employed-worker share table (exact 1-TWD alignment).
 * Dependents above 3 are capped at 3 per 全民健康保險法 §18.
 */
export function calculateNhi(monthlySalary, table, options = {}) {
  const { schedule, isProvisionalFallback, sourceYear } = resolveNhiSchedule(table);
  const rawDependents = Math.max(0, Math.floor(Number(options.nhiDependents) || 0));
  const countedDependents = Math.min(schedule.maxCountedDependents, rawDependents);

  const tier = findTierByMonthlySalary(monthlySalary, schedule.tiers);
  if (!tier) {
    return {
      grade: null,
      min: null,
      max: null,
      insuredAmount: 0,
      rawDependents,
      dependents: countedDependents,
      employeeMonthly: 0,
      employerMonthly: 0,
      governmentMonthly: 0,
      isProvisionalFallback,
      sourceYear,
    };
  }

  return {
    grade: tier.grade,
    min: tier.min,
    max: tier.max,
    insuredAmount: tier.insuredAmount,
    rawDependents,
    dependents: countedDependents,
    employeeMonthly: tier.employeeByDependents[countedDependents],
    employerMonthly: tier.employer,
    governmentMonthly: tier.government,
    isProvisionalFallback,
    sourceYear,
  };
}

/**
 * Calculate 2nd-Generation NHI Supplementary Premium (二代健保補充保費) on annual
 * cumulative bonuses from the same employer exceeding 4x monthly NHI insured amount,
 * capped at NT$10,000,000 chargeable base (全民健康保險法 §31).
 */
export function calculateSupplementaryNhi(annualBonus, nhiInsuredAmount, supplementaryRules) {
  const bonusTotal = Math.max(0, round2(Number(annualBonus) || 0));
  const insured = Math.max(0, Number(nhiInsuredAmount) || 0);
  const multiplier = supplementaryRules.bonusMultiplier ?? 4;
  const rate = supplementaryRules.rate ?? 0.0211;
  const singlePaymentCap = supplementaryRules.singlePaymentCap ?? 10000000;
  const threshold = insured * multiplier;

  if (bonusTotal <= 0 || insured <= 0) {
    return {
      applicable: false,
      bonusTotal,
      threshold,
      excessBonus: 0,
      chargeableAmount: 0,
      capApplied: false,
      rate,
      amount: 0,
    };
  }

  const excessBonus = Math.max(0, round2(bonusTotal - threshold));
  const capApplied = excessBonus > singlePaymentCap;
  const chargeableAmount = Math.min(excessBonus, singlePaymentCap);
  const amount = chargeableAmount > 0 ? roundTwd(chargeableAmount * rate) : 0;

  return {
    applicable: amount > 0,
    bonusTotal,
    threshold,
    excessBonus,
    chargeableAmount,
    capApplied,
    rate,
    amount,
  };
}

/**
 * Calculate Taiwan resident progressive income tax from net taxable income (綜合所得淨額)
 * using the official MOF quick-calculation formula (速算公式):
 *   應納稅額 = floor(綜合所得淨額 * 稅率 - 累進差額)
 */
export function calculateResidentBracketTax(netTaxableIncome, brackets) {
  const whole = Math.max(0, Math.floor(netTaxableIncome));
  if (whole <= 0) {
    return {
      amount: 0,
      marginalRate: 0,
      bracketLevel: 1,
      progressiveDifference: 0,
    };
  }

  for (const b of brackets) {
    const withinMax = b.max === null || whole <= b.max;
    if (whole >= b.min && withinMax) {
      const amount = Math.max(0, Math.floor(whole * b.rate - b.progressiveDifference + 1e-9));
      return {
        amount,
        marginalRate: b.rate,
        bracketLevel: b.level,
        progressiveDifference: b.progressiveDifference,
      };
    }
  }

  const top = brackets[brackets.length - 1];
  return {
    amount: Math.max(0, Math.floor(whole * top.rate - top.progressiveDifference + 1e-9)),
    marginalRate: top.rate,
    bracketLevel: top.level,
    progressiveDifference: top.progressiveDifference,
  };
}

/**
 * Calculate resident Individual Income Tax (個人綜合所得稅) under the default
 * standard deduction + salary special deduction + personal exemption basis,
 * plus exact tax saving attributable to voluntary labor pension contributions.
 */
export function calculateResidentIncomeTax(
  annualGross,
  voluntaryPensionAnnual,
  incomeTaxSchedule,
  options = {}
) {
  const filingStatus = options.filingStatus === 'married' ? 'married' : 'single';
  const extraDeductions = Math.max(0, Number(options.extraDeductions) || 0);
  const grossIncome = Math.max(0, round2(Number(annualGross) || 0));
  const voluntaryPensionExclusion = Math.min(
    grossIncome,
    Math.max(0, round2(Number(voluntaryPensionAnnual) || 0))
  );

  const exemption =
    filingStatus === 'married'
      ? incomeTaxSchedule.exemption.general * 2
      : incomeTaxSchedule.exemption.general;
  const standardDeduction =
    filingStatus === 'married'
      ? incomeTaxSchedule.standardDeduction.married
      : incomeTaxSchedule.standardDeduction.single;

  const evaluate = (exclusion) => {
    const taxableGrossIncome = Math.max(0, round2(grossIncome - exclusion));
    const salarySpecialDeduction = Math.min(
      taxableGrossIncome,
      incomeTaxSchedule.specialDeductions.salary
    );
    const totalDeductionsAndExemptions = round2(
      exemption + standardDeduction + salarySpecialDeduction + extraDeductions
    );
    const netTaxableIncome = Math.max(
      0,
      Math.floor(taxableGrossIncome - totalDeductionsAndExemptions)
    );
    const bracketResult = calculateResidentBracketTax(
      netTaxableIncome,
      incomeTaxSchedule.brackets
    );
    return {
      taxableGrossIncome,
      salarySpecialDeduction,
      totalDeductionsAndExemptions,
      netTaxableIncome,
      ...bracketResult,
    };
  };

  const actual = evaluate(voluntaryPensionExclusion);
  const baseline = voluntaryPensionExclusion > 0 ? evaluate(0) : actual;
  const voluntaryPensionTaxSaving = Math.max(0, baseline.amount - actual.amount);

  return {
    filingStatus,
    grossIncome,
    voluntaryPensionExclusion,
    taxableGrossIncome: actual.taxableGrossIncome,
    exemption,
    standardDeduction,
    salarySpecialDeduction: actual.salarySpecialDeduction,
    extraDeductions,
    totalDeductionsAndExemptions: actual.totalDeductionsAndExemptions,
    netTaxableIncome: actual.netTaxableIncome,
    incomeTax: actual.amount,
    marginalTaxRate: actual.marginalRate,
    bracketLevel: actual.bracketLevel,
    progressiveDifference: actual.progressiveDifference,
    voluntaryPensionTaxSaving,
  };
}

/**
 * Calculate Non-Resident (< 183 days in Taiwan) salary withholding tax
 * per 各類所得扣繳率標準 §3 第1項第2款:
 * - Monthly total payment <= 1.5x minimum wage -> 6% flat
 * - Monthly total payment >  1.5x minimum wage -> 18% flat
 *
 * When bonuses are present, assumes bonuses are paid in the final month together
 * with regular monthly salary to evaluate the 1.5x threshold for that payment month.
 */
export function calculateNonResidentIncomeTax(
  monthlySalary,
  totalBonus,
  monthlyVoluntaryPension,
  withholdingRules,
  activeMonths = 12
) {
  const grossMonthly = Math.max(0, Number(monthlySalary) || 0);
  const bonus = Math.max(0, Number(totalBonus) || 0);
  const months = Math.max(0, Number(activeMonths) || 0);
  const threshold = withholdingRules.threshold;
  const lowRate = withholdingRules.lowRate;
  const highRate = withholdingRules.highRate;

  const evaluate = (monthlyVolPension) => {
    if (grossMonthly <= 0 && bonus <= 0) {
      return {
        regularMonthRate: 0,
        regularMonthTax: 0,
        bonusMonthRate: null,
        bonusMonthTax: 0,
        annualIncomeTax: 0,
        marginalTaxRate: 0,
      };
    }

    const regularMonthRate = grossMonthly <= threshold ? lowRate : highRate;
    const regularMonthTaxable = Math.max(0, grossMonthly - monthlyVolPension);
    const regularMonthTax = Math.floor(regularMonthTaxable * regularMonthRate + 1e-9);

    if (bonus > 0) {
      const regularMonths = Math.max(0, months - 1);
      const bonusMonthPayment = grossMonthly + bonus;
      const bonusMonthRate = bonusMonthPayment <= threshold ? lowRate : highRate;
      const bonusMonthTaxable = Math.max(0, bonusMonthPayment - monthlyVolPension);
      const bonusMonthTax = Math.floor(bonusMonthTaxable * bonusMonthRate + 1e-9);
      const annualIncomeTax = roundTwd(regularMonthTax * regularMonths + bonusMonthTax);
      return {
        regularMonthRate,
        regularMonthTax,
        bonusMonthRate,
        bonusMonthTax,
        annualIncomeTax,
        marginalTaxRate: bonusMonthRate,
      };
    }

    return {
      regularMonthRate,
      regularMonthTax,
      bonusMonthRate: null,
      bonusMonthTax: 0,
      annualIncomeTax: roundTwd(regularMonthTax * months),
      marginalTaxRate: regularMonthRate,
    };
  };

  const volPension = Math.max(0, Number(monthlyVoluntaryPension) || 0);
  const actual = evaluate(volPension);
  const baseline = volPension > 0 ? evaluate(0) : actual;
  const voluntaryPensionTaxSaving = Math.max(
    0,
    baseline.annualIncomeTax - actual.annualIncomeTax
  );

  return {
    threshold,
    lowRate,
    highRate,
    ...actual,
    voluntaryPensionTaxSaving,
  };
}

/**
 * Core Taiwan Salary, Social Insurance (勞保 / 健保 / 勞退), and Income Tax calculator.
 *
 * @param {object} [input]
 * @param {string | number} [input.year] - Tax year ('2013'..'2027' or ROC '102'..'116'); defaults to latest included year
 * @param {'monthly' | 'annual'} [input.inputMode='monthly']
 * @param {number} [input.monthlySalary]
 * @param {number} [input.annualSalary]
 * @param {number} [input.guaranteedMonths=12] - Guaranteed months of salary per year (e.g. 12, 13, 14)
 * @param {number} [input.extraBonus=0] - Additional year-end / performance bonus
 * @param {'resident' | 'nonResident'} [input.residency='resident']
 * @param {'single' | 'married'} [input.filingStatus='single']
 * @param {boolean} [input.includeEmploymentInsurance=true]
 * @param {boolean} [input.laborPensionEligible=true]
 * @param {number} [input.voluntaryPensionRate=0] - 0 to 6 (%)
 * @param {number} [input.nhiDependents=0] - 0, 1, 2, or 3 (values > 3 capped at 3)
 * @param {number} [input.extraDeductions=0] - Optional extra deductions for residents
 * @param {object} [config] - Optional table override
 */
export function calculateTwSalary(input = {}, config = null) {
  const table = config || getTwTaxTable(input.year ?? DEFAULT_TW_TAX_YEAR);
  const inputMode = input.inputMode === 'annual' ? 'annual' : 'monthly';
  const rawGuaranteedMonths = Number(input.guaranteedMonths);
  const guaranteedMonths =
    Number.isFinite(rawGuaranteedMonths) && rawGuaranteedMonths > 0
      ? rawGuaranteedMonths
      : 12;
  const activeMonths = Math.min(12, guaranteedMonths);
  const extraBonus = Math.max(0, round2(Number(input.extraBonus) || 0));

  const rawResidency = input.residency || 'resident';
  const residency =
    rawResidency === 'nonResident' || rawResidency === 'non_resident'
      ? 'nonResident'
      : 'resident';

  const applicable = getTwCapabilities({
    residency,
    year: table.year,
    laborPensionEligible: input.laborPensionEligible,
    includeEmploymentInsurance: input.includeEmploymentInsurance,
    inputMode,
  });

  let monthlySalary;
  let baseAnnualSalary;
  let guaranteedBonus;

  if (inputMode === 'annual') {
    const annualSalaryInput = Math.max(0, Number(input.annualSalary ?? input.amount) || 0);
    monthlySalary = guaranteedMonths > 0 ? annualSalaryInput / guaranteedMonths : 0;
    baseAnnualSalary = round2(monthlySalary * activeMonths);
    guaranteedBonus =
      guaranteedMonths > 12 ? Math.max(0, round2(annualSalaryInput - baseAnnualSalary)) : 0;
  } else {
    monthlySalary = Math.max(0, Number(input.monthlySalary ?? input.amount) || 0);
    baseAnnualSalary = round2(monthlySalary * activeMonths);
    guaranteedBonus =
      guaranteedMonths > 12 ? round2(monthlySalary * (guaranteedMonths - 12)) : 0;
  }

  const totalBonus = round2(guaranteedBonus + extraBonus);
  const annualGross = round2(baseAnnualSalary + totalBonus);

  // 1. Labor Insurance (勞保)
  const laborInsurance = calculateLaborInsurance(monthlySalary, table.laborInsurance, {
    includeEmploymentInsurance: applicable.includeEmploymentInsurance,
  });

  // 2. Labor Pension (勞退) — forced zero when applicable.laborPension === false
  const laborPension = calculateLaborPension(monthlySalary, table.laborPension, {
    laborPensionEligible: applicable.laborPension,
    voluntaryPensionRate: applicable.laborPension ? input.voluntaryPensionRate : 0,
  });

  // 3. National Health Insurance (健保) & 2nd-Gen Supplementary Premium (二代健保補充保費)
  const nhi = calculateNhi(monthlySalary, table, {
    nhiDependents: input.nhiDependents,
  });
  const nhiScheduleInfo = resolveNhiSchedule(table);
  const supplementaryNhi = calculateSupplementaryNhi(
    totalBonus,
    nhi.insuredAmount,
    nhiScheduleInfo.schedule.supplementary
  );

  // Annual social insurance & pension totals (12 regular months, or activeMonths if < 12)
  const annualLaborInsurance = roundTwd(laborInsurance.employeeMonthly * activeMonths);
  const annualEmployerLaborInsurance = roundTwd(laborInsurance.employerMonthly * activeMonths);
  const annualNhi = roundTwd(nhi.employeeMonthly * activeMonths);
  const annualEmployerNhi = roundTwd(nhi.employerMonthly * activeMonths);
  const annualVoluntaryPension = roundTwd(laborPension.voluntaryMonthly * activeMonths);
  const annualEmployerPension = roundTwd(laborPension.employerMonthly * activeMonths);

  // 4. Individual Income Tax (居住者綜所稅 vs. 非居住者扣繳)
  const incomeTaxScheduleInfo = resolveIncomeTaxSchedule(table);
  let tax;
  let monthlyIncomeTax;

  if (applicable.progressiveTaxBrackets) {
    const residentTax = calculateResidentIncomeTax(
      annualGross,
      applicable.voluntaryPensionTaxSaving ? annualVoluntaryPension : 0,
      incomeTaxScheduleInfo.schedule,
      {
        filingStatus: input.filingStatus,
        extraDeductions: applicable.exemptionsAndDeductions ? input.extraDeductions : 0,
      }
    );
    monthlyIncomeTax = activeMonths > 0 ? round2(residentTax.incomeTax / activeMonths) : 0;
    tax = {
      residency: 'resident',
      filingStatus: residentTax.filingStatus,
      grossIncome: residentTax.grossIncome,
      voluntaryPensionExclusion: applicable.voluntaryPensionTaxSaving
        ? residentTax.voluntaryPensionExclusion
        : 0,
      taxableGrossIncome: residentTax.taxableGrossIncome,
      exemption: residentTax.exemption,
      standardDeduction: residentTax.standardDeduction,
      salarySpecialDeduction: residentTax.salarySpecialDeduction,
      extraDeductions: residentTax.extraDeductions,
      totalDeductionsAndExemptions: residentTax.totalDeductionsAndExemptions,
      netTaxableIncome: residentTax.netTaxableIncome,
      incomeTax: residentTax.incomeTax,
      effectiveTaxRate:
        annualGross > 0 ? round2((residentTax.incomeTax / annualGross) * 100) : 0,
      marginalTaxRate: residentTax.marginalTaxRate,
      marginalTaxRatePercent: round2(residentTax.marginalTaxRate * 100),
      bracketLevel: residentTax.bracketLevel,
      progressiveDifference: residentTax.progressiveDifference,
      voluntaryPensionTaxSaving: applicable.voluntaryPensionTaxSaving
        ? residentTax.voluntaryPensionTaxSaving
        : 0,
      nonResidentThreshold: table.nonResidentWithholding.threshold,
      nonResidentRegularMonthRate: null,
      nonResidentBonusMonthRate: null,
    };
  } else {
    // Non-resident flat withholding (6% / 18%): no exemptions, deductions, or voluntary pension tax saving
    const nonResTax = calculateNonResidentIncomeTax(
      monthlySalary,
      totalBonus,
      0,
      table.nonResidentWithholding,
      activeMonths
    );
    monthlyIncomeTax = nonResTax.regularMonthTax;
    tax = {
      residency: 'nonResident',
      filingStatus: null,
      grossIncome: annualGross,
      voluntaryPensionExclusion: 0,
      taxableGrossIncome: annualGross,
      exemption: 0,
      standardDeduction: 0,
      salarySpecialDeduction: 0,
      extraDeductions: 0,
      totalDeductionsAndExemptions: 0,
      netTaxableIncome: Math.floor(annualGross),
      incomeTax: nonResTax.annualIncomeTax,
      effectiveTaxRate:
        annualGross > 0 ? round2((nonResTax.annualIncomeTax / annualGross) * 100) : 0,
      marginalTaxRate: nonResTax.marginalTaxRate,
      marginalTaxRatePercent: round2(nonResTax.marginalTaxRate * 100),
      bracketLevel: null,
      progressiveDifference: 0,
      voluntaryPensionTaxSaving: 0,
      nonResidentThreshold: nonResTax.threshold,
      nonResidentRegularMonthRate: nonResTax.regularMonthRate,
      nonResidentBonusMonthRate: nonResTax.bonusMonthRate,
    };
  }

  // 5. Monthly fixed paycheck summary & Annual full summary
  const monthlyMandatoryInsurance = laborInsurance.employeeMonthly + nhi.employeeMonthly;
  const monthlyDeductionsBeforeTax =
    monthlyMandatoryInsurance + laborPension.voluntaryMonthly;
  const monthlyNetPayBeforeTax = round2(monthlySalary - monthlyDeductionsBeforeTax);
  const monthlyTotalDeductions = round2(monthlyDeductionsBeforeTax + monthlyIncomeTax);
  const monthlyNetPay = round2(monthlySalary - monthlyTotalDeductions);
  const monthlyEmployerStatutoryCost =
    laborInsurance.employerMonthly + nhi.employerMonthly + laborPension.employerMonthly;
  const monthlyEmployerTotalCost = round2(monthlySalary + monthlyEmployerStatutoryCost);

  const annualTotalNhi = annualNhi + supplementaryNhi.amount;
  const annualTotalDeductions = round2(
    annualLaborInsurance +
      annualTotalNhi +
      annualVoluntaryPension +
      tax.incomeTax
  );
  const annualNetPay = round2(annualGross - annualTotalDeductions);
  const annualEmployerStatutoryCost =
    annualEmployerLaborInsurance + annualEmployerNhi + annualEmployerPension;
  const annualEmployerTotalCost = round2(annualGross + annualEmployerStatutoryCost);

  return {
    year: table.year,
    rocYear: table.rocYear,
    inputMode,
    residency,
    applicable,
    effectiveTaxRate: tax.effectiveTaxRate,
    effectiveTotalDeductionRate:
      annualGross > 0 ? round2((annualTotalDeductions / annualGross) * 100) : 0,
    marginalTaxRate: tax.marginalTaxRate,
    voluntaryPensionTaxSaving: tax.voluntaryPensionTaxSaving,
    monthly: {
      gross: round2(monthlySalary),
      laborInsurance: laborInsurance.employeeMonthly,
      nhi: nhi.employeeMonthly,
      mandatoryInsurance: monthlyMandatoryInsurance,
      voluntaryPension: laborPension.voluntaryMonthly,
      incomeTax: monthlyIncomeTax,
      totalDeductionsBeforeTax: monthlyDeductionsBeforeTax,
      netPayBeforeTax: monthlyNetPayBeforeTax,
      totalDeductions: monthlyTotalDeductions,
      netPay: monthlyNetPay,
      employerLaborInsurance: laborInsurance.employerMonthly,
      employerNhi: nhi.employerMonthly,
      employerPension: laborPension.employerMonthly,
      employerStatutoryCost: monthlyEmployerStatutoryCost,
      employerTotalCost: monthlyEmployerTotalCost,
    },
    annual: {
      guaranteedMonths,
      baseSalary: baseAnnualSalary,
      guaranteedBonus,
      extraBonus,
      totalBonus,
      gross: annualGross,
      laborInsurance: annualLaborInsurance,
      nhi: annualNhi,
      supplementaryNhi: supplementaryNhi.amount,
      totalNhi: annualTotalNhi,
      voluntaryPension: annualVoluntaryPension,
      incomeTax: tax.incomeTax,
      totalDeductions: annualTotalDeductions,
      netPay: annualNetPay,
      averageMonthlyNetPay: round2(annualNetPay / 12),
      employerLaborInsurance: annualEmployerLaborInsurance,
      employerNhi: annualEmployerNhi,
      employerPension: annualEmployerPension,
      employerStatutoryCost: annualEmployerStatutoryCost,
      employerTotalCost: annualEmployerTotalCost,
      totalCompensationIncludingPension: round2(annualGross + annualEmployerPension),
    },
    tiers: {
      laborInsurance,
      nhi,
      laborPension,
    },
    supplementaryNhi,
    tax,
    metadata: {
      year: table.year,
      rocYear: table.rocYear,
      minimumWage: table.minimumWage,
      taxBasis:
        residency === 'resident'
          ? tax.filingStatus === 'married'
            ? '標準扣除額（有配偶）＋薪資所得特別扣除額＋免稅額（2人）'
            : '標準扣除額（單身）＋薪資所得特別扣除額＋免稅額（1人）'
          : '非居住者（同一課稅年度在臺未滿183天）就源扣繳（最低工資1.5倍以下6%，超過18%，不適用免稅額及扣除額）',
      excludesOccupationalAccidentInsurance: true,
      provisionalFlags: {
        nhiProvisionalFallback: nhi.isProvisionalFallback,
        nhiSourceYear: nhi.sourceYear,
        incomeTaxProvisionalFallback: incomeTaxScheduleInfo.isProvisionalFallback,
        incomeTaxSourceYear: incomeTaxScheduleInfo.sourceYear,
      },
      supplementalConstantsUsed: {
        nhiSupplementaryRate: nhiScheduleInfo.schedule.supplementary.rate,
        nhiSupplementaryBonusMultiplier: nhiScheduleInfo.schedule.supplementary.bonusMultiplier,
        nhiSupplementarySinglePaymentCap: nhiScheduleInfo.schedule.supplementary.singlePaymentCap,
        nonResidentThresholdMultiplier: table.nonResidentWithholding.thresholdMultiplier,
        nonResidentThreshold: table.nonResidentWithholding.threshold,
        nonResidentLowRate: table.nonResidentWithholding.lowRate,
        nonResidentHighRate: table.nonResidentWithholding.highRate,
      },
    },
  };
}

/**
 * Format an amount in New Taiwan Dollars (TWD).
 * @param {number} n
 * @param {{ prefix?: string }} [options]
 */
export function formatTwd(n, options = {}) {
  const prefix = options.prefix ?? (options.showCode ? 'NT$' : '$');
  const rounded = Math.round(Number(n) || 0);
  if (rounded < 0) {
    return `-${prefix}${Math.abs(rounded).toLocaleString('zh-TW')}`;
  }
  return `${prefix}${rounded.toLocaleString('zh-TW')}`;
}
