// src/lib/au-tax.js
import {
  ATO_SOURCES,
  AU_TAX_TABLES,
  CONCESSIONAL_CONTRIBUTIONS_CAPS,
  DEFAULT_FINANCIAL_YEAR,
  HELP_REPAYMENT_SCHEDULES,
  LATEST_MEDICARE_LEVY_REDUCTION_YEAR,
  MEDICARE_LEVY_REDUCTION_THRESHOLDS,
  MLS_SCHEDULES,
  SUPPORTED_FINANCIAL_YEARS,
  getTaxTable,
} from './au-tax-tables.js';

import {
  AU_RESIDENCY_CAPABILITIES,
  STANDARD_WORK_DEDUCTION_AMOUNT,
  getAuCapabilities,
  normalizeAuResidency,
} from './au/capabilities.js';

export {
  DEFAULT_FINANCIAL_YEAR,
  AU_TAX_TABLES,
  HELP_REPAYMENT_SCHEDULES,
  MLS_SCHEDULES,
  CONCESSIONAL_CONTRIBUTIONS_CAPS,
  AU_RESIDENCY_CAPABILITIES,
  getAuCapabilities,
  normalizeAuResidency,
  getTaxTable,
};

/** Primary financial years exposed in the calculator UI (2020-21 to 2026-27). */
export const CALCULATOR_FINANCIAL_YEARS = Object.freeze(
  SUPPORTED_FINANCIAL_YEARS.filter((fy) => fy >= '2020-21')
);

/** Default 2026-27 configuration kept for backwards compatibility with existing imports. */
export const AU_TAX_CONFIG = Object.freeze({
  ...getTaxTable(DEFAULT_FINANCIAL_YEAR),
  sourceUrl: ATO_SOURCES.residentTaxRates.url,
});

export const SUPER_CONTRIBUTIONS_TAX_RATE = 0.15;

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateBracketTax(taxableIncome, brackets) {
  const whole = Math.max(0, Math.floor(taxableIncome));
  let tax = 0;
  for (const b of brackets) {
    if (whole <= b.threshold) break;
    const upper = b.limit === null ? whole : Math.min(whole, b.limit);
    tax += Math.max(0, upper - b.threshold) * b.rate;
  }
  return round2(tax);
}

/**
 * Calculate Low Income Tax Offset (LITO) entitlement before capping at tax payable.
 * Only applies to Australian tax residents when a LITO schedule is present.
 */
export function calculateLito(taxableIncome, litoSchedule) {
  if (!litoSchedule) return 0;
  const whole = Math.max(0, Math.floor(taxableIncome));
  if (whole > litoSchedule.maxIncome) return 0;

  for (const tier of litoSchedule.tiers) {
    if (whole <= tier.limit) {
      const reduction = Math.max(0, whole - tier.threshold) * tier.taperRate;
      return round2(Math.max(0, tier.baseOffset - reduction));
    }
  }
  return 0;
}

/**
 * Calculate Medicare Levy including low-income reduction thresholds for singles.
 * If the table's reduction is null for the latest year ('2026-27'), falls back
 * to LATEST_MEDICARE_LEVY_REDUCTION_YEAR ('2025-26') and flags the result.
 */
export function calculateMedicareLevy(taxableIncome, table, options = {}) {
  const whole = Math.max(0, Math.floor(taxableIncome));
  const rate = table.medicareLevy?.rate ?? table.medicareLevyRate ?? 0.02;
  const fullLevy = round2(whole * rate);

  if (whole <= 0) {
    return {
      amount: 0,
      fullLevy: 0,
      reductionApplied: false,
      isProvisionalFallback: false,
      sourceYear: table.financialYear,
    };
  }

  let reduction = table.medicareLevy?.reduction ?? null;
  let isProvisionalFallback = false;
  let sourceYear = table.financialYear;

  if (!reduction && table.financialYear === DEFAULT_FINANCIAL_YEAR) {
    reduction = MEDICARE_LEVY_REDUCTION_THRESHOLDS[LATEST_MEDICARE_LEVY_REDUCTION_YEAR] ?? null;
    if (reduction) {
      isProvisionalFallback = true;
      sourceYear = LATEST_MEDICARE_LEVY_REDUCTION_YEAR;
    }
  }

  if (!reduction) {
    return {
      amount: fullLevy,
      fullLevy,
      reductionApplied: false,
      isProvisionalFallback: false,
      sourceYear: null,
    };
  }

  const thresholds = options.sapto ? reduction.singleSapto : reduction.single;
  const phaseInRate = reduction.phaseInRate ?? table.medicareLevy?.phaseInRate ?? 0.10;

  if (whole <= thresholds.lowerThreshold) {
    return {
      amount: 0,
      fullLevy,
      reductionApplied: true,
      isProvisionalFallback,
      sourceYear,
    };
  }

  if (whole <= thresholds.upperThreshold) {
    const reduced = round2((whole - thresholds.lowerThreshold) * phaseInRate);
    const amount = Math.min(fullLevy, reduced);
    return {
      amount,
      fullLevy,
      reductionApplied: amount < fullLevy,
      isProvisionalFallback,
      sourceYear,
    };
  }

  return {
    amount: fullLevy,
    fullLevy,
    reductionApplied: false,
    isProvisionalFallback,
    sourceYear,
  };
}

/**
 * Calculate compulsory HECS-HELP / study & training loan repayment.
 * Supports both:
 * - Marginal system (2025-26 onwards): marginal rate over threshold, switching to
 *   10% of total repayment income at the top tier.
 * - Total-income rate system (2024-25 and earlier): flat % of total repayment income.
 */
export function calculateHelpRepayment(repaymentIncome, helpSchedule) {
  if (!helpSchedule) {
    return { amount: 0, rate: 0, system: null };
  }
  const whole = Math.max(0, Math.floor(repaymentIncome));
  if (whole <= 0) {
    return { amount: 0, rate: 0, system: helpSchedule.system };
  }

  for (const tier of helpSchedule.tiers) {
    const withinMax = tier.max === null || whole <= tier.max;
    if (whole >= tier.min && withinMax) {
      if (helpSchedule.system === 'marginal') {
        if (tier.type === 'nil') {
          return { amount: 0, rate: 0, system: 'marginal' };
        }
        if (tier.type === 'marginal') {
          const amount = round2(tier.base + (whole - tier.threshold) * tier.rate);
          return { amount, rate: tier.rate, system: 'marginal' };
        }
        // flat_total (top tier: 10% of total repayment income)
        return { amount: round2(whole * tier.rate), rate: tier.rate, system: 'marginal' };
      }

      // total_income system (2024-25 and earlier)
      return {
        amount: round2(whole * tier.rate),
        rate: tier.rate,
        system: 'total_income',
      };
    }
  }

  return { amount: 0, rate: 0, system: helpSchedule.system };
}

/**
 * Calculate Medicare Levy Surcharge (MLS).
 * Per ATO rules:
 * - Threshold tier & rate are determined using "Income for MLS purposes"
 *   (taxable income + reportable super contributions such as salary sacrifice).
 * - Actual surcharge liability is levied on taxable income (plus reportable
 *   fringe benefits if applicable; not reportable super contributions).
 * - Family threshold applies if `isFamily` is true OR `dependentsCount > 0`,
 *   increasing by $1,500 for each dependent child after the first.
 */
export function calculateMedicareLevySurcharge(
  mlsIncome,
  taxableIncome,
  mlsSchedule,
  options = {}
) {
  const hasPrivateHospitalCover =
    options.hasPrivateHospitalCover === undefined ? true : Boolean(options.hasPrivateHospitalCover);

  if (!mlsSchedule || hasPrivateHospitalCover) {
    return {
      amount: 0,
      rate: 0,
      tier: 'exempt',
      thresholdUsed: null,
      isFamilyThreshold: false,
    };
  }

  const dependents = Math.max(0, Math.floor(Number(options.dependentsCount) || 0));
  const isFamilyThreshold = Boolean(options.isFamily) || dependents > 0;
  const childAdjustment = isFamilyThreshold
    ? Math.max(0, dependents - 1) * (mlsSchedule.dependentChildIncrement ?? 1500)
    : 0;

  const baseThresholds = isFamilyThreshold ? mlsSchedule.family : mlsSchedule.single;
  const baseMax = baseThresholds.baseMax + childAdjustment;
  const tier1Max = baseThresholds.tier1Max + childAdjustment;
  const tier2Max = baseThresholds.tier2Max + childAdjustment;

  const wholeMlsIncome = Math.max(0, Math.floor(mlsIncome));
  const wholeTaxableIncome = Math.max(0, Math.floor(taxableIncome));

  let tier = 'base';
  let rate = mlsSchedule.rates.base;

  if (wholeMlsIncome > tier2Max) {
    tier = 'tier3';
    rate = mlsSchedule.rates.tier3;
  } else if (wholeMlsIncome > tier1Max) {
    tier = 'tier2';
    rate = mlsSchedule.rates.tier2;
  } else if (wholeMlsIncome > baseMax) {
    tier = 'tier1';
    rate = mlsSchedule.rates.tier1;
  }

  return {
    amount: rate > 0 ? round2(wholeTaxableIncome * rate) : 0,
    rate,
    tier,
    thresholdUsed: baseMax,
    isFamilyThreshold,
  };
}

/**
 * Calculate gross annual salary and employer superannuation,
 * respecting the financial year's Maximum Contribution Base (MCB) cap,
 * optional custom super rate override, and no-SG (ABN / self-employed) mode.
 */
export function calculateSuperannuation(
  rawAnnual,
  table,
  includesSuper = false,
  customSuperRate = null,
  noSuperGuarantee = false
) {
  if (noSuperGuarantee) {
    return {
      grossAnnual: rawAnnual,
      superAnnual: 0,
      superCapped: false,
      annualCap: null,
      superRate: 0,
      customSuperRateApplied: false,
    };
  }

  const statutoryRate = table.superGuarantee?.rate ?? table.superRate ?? 0;
  const hasCustomRate =
    customSuperRate !== null &&
    customSuperRate !== undefined &&
    customSuperRate !== '' &&
    Number.isFinite(Number(customSuperRate));
  const rate = hasCustomRate ? Math.max(0, Number(customSuperRate)) : statutoryRate;
  const mcb = table.superGuarantee?.maxContributionBase ?? null;

  let annualCap = null;
  let maxSuperAnnual = null;

  if (mcb) {
    if (mcb.period === 'annual') {
      annualCap = mcb.amount;
      maxSuperAnnual = round2(annualCap * rate);
    } else if (mcb.period === 'quarterly') {
      annualCap = mcb.amount * 4;
      maxSuperAnnual = hasCustomRate
        ? round2(annualCap * rate)
        : round2((mcb.maxSuperPerQuarter ?? mcb.amount * rate) * 4);
    }
  }

  if (includesSuper) {
    if (annualCap !== null && rawAnnual > annualCap + maxSuperAnnual) {
      return {
        grossAnnual: round2(rawAnnual - maxSuperAnnual),
        superAnnual: maxSuperAnnual,
        superCapped: true,
        annualCap,
        superRate: rate,
        customSuperRateApplied: hasCustomRate,
      };
    }
    const grossAnnual = rawAnnual / (1 + rate);
    return {
      grossAnnual,
      superAnnual: round2(grossAnnual * rate),
      superCapped: false,
      annualCap,
      superRate: rate,
      customSuperRateApplied: hasCustomRate,
    };
  }

  const grossAnnual = rawAnnual;
  if (annualCap !== null && grossAnnual > annualCap) {
    return {
      grossAnnual,
      superAnnual: maxSuperAnnual,
      superCapped: true,
      annualCap,
      superRate: rate,
      customSuperRateApplied: hasCustomRate,
    };
  }

  return {
    grossAnnual,
    superAnnual: round2(grossAnnual * rate),
    superCapped: false,
    annualCap,
    superRate: rate,
    customSuperRateApplied: hasCustomRate,
  };
}

export function calculateAuSalary(input, config) {
  const table = config || getTaxTable(input.financialYear || DEFAULT_FINANCIAL_YEAR);
  const mode = input.mode || 'annual';
  const amount = Math.max(0, Number(input.amount) || 0);
  const hours = Math.max(0, Number(input.hoursPerWeek) || 38);
  const residency = normalizeAuResidency(input.residency || 'resident');
  const rawMedicareExemption = Boolean(input.medicareExempt || input.medicareExemption);
  const noSuperGuarantee = Boolean(input.noSuperGuarantee);

  const applicable = getAuCapabilities({
    residency,
    fy: table.financialYear,
    medicareExemption: rawMedicareExemption,
    noSuperGuarantee,
    inputMode: mode,
  });

  const casual = applicable.casualLoading && input.casualLoading ? 0.25 : 0;
  const rawAnnual = mode === 'hourly' ? amount * (1 + casual) * hours * 52 : amount;
  const {
    grossAnnual,
    superAnnual,
    superCapped,
    annualCap,
    superRate,
    customSuperRateApplied,
  } = calculateSuperannuation(
    rawAnnual,
    table,
    applicable.superSG && Boolean(input.includesSuper),
    input.customSuperRate,
    !applicable.superSG
  );

  // Advanced optional inputs (defaults preserve baseline calculations)
  const concessionalCap = table.superGuarantee?.concessionalCap ?? null;
  const maximiseConcessionalSuper = Boolean(input.maximiseConcessionalSuper);
  const rawSalarySacrifice = maximiseConcessionalSuper
    ? concessionalCap !== null
      ? Math.max(0, round2(concessionalCap - superAnnual))
      : 0
    : Math.max(0, Number(input.salarySacrifice) || 0);
  const salarySacrifice = applicable.salarySacrifice
    ? round2(Math.min(grossAnnual, rawSalarySacrifice))
    : 0;

  // Deductions: mutually exclusive best-of between $1,000 standard deduction (2026-27+ resident) and manual deductions
  const manualDeductions = applicable.manualDeductions
    ? round2(Math.max(0, Number(input.deductions) || 0))
    : 0;
  const applyStandardDeduction =
    Boolean(input.applyStandardDeduction) && applicable.standardDeduction1000;
  const standardDeductionAmount = applyStandardDeduction ? STANDARD_WORK_DEDUCTION_AMOUNT : 0;
  const deductions = round2(Math.max(standardDeductionAmount, manualDeductions));

  const hasHelpDebt = Boolean(input.hasHelpDebt);
  const hasPrivateHospitalCover =
    input.hasPrivateHospitalCover === undefined ? true : Boolean(input.hasPrivateHospitalCover);
  const isFamily = Boolean(input.isFamily);
  const dependentsCount = Math.max(0, Math.floor(Number(input.dependentsCount) || 0));

  // Income bases per ATO rules:
  // - Taxable income is reduced by both pre-tax salary sacrifice and deductions.
  // - HECS-HELP Repayment Income and MLS Income add back reportable super contributions (salary sacrifice).
  const taxableIncome = round2(Math.max(0, grossAnnual - salarySacrifice - deductions));
  const repaymentIncome = round2(taxableIncome + salarySacrifice);
  const mlsIncome = round2(taxableIncome + salarySacrifice);

  const brackets = table.brackets[residency] || table.brackets.resident;
  const grossIncomeTax = calculateBracketTax(taxableIncome, brackets);

  // LITO: resident only, non-refundable, offsets income tax only (never Medicare Levy)
  const litoEntitlement = applicable.lito ? calculateLito(taxableIncome, table.lito) : 0;
  const litoOffset = round2(Math.min(grossIncomeTax, litoEntitlement));
  const incomeTax = round2(Math.max(0, grossIncomeTax - litoOffset));

  // Medicare Levy: governed strictly by applicable.medicareLevy
  const medicareExemption = applicable.medicareExemptionToggle && rawMedicareExemption;
  const appliesMedicare = applicable.medicareLevy;
  const medicareResult = appliesMedicare
    ? calculateMedicareLevy(taxableIncome, table, { sapto: Boolean(input.sapto) })
    : {
        amount: 0,
        fullLevy: 0,
        reductionApplied: false,
        isProvisionalFallback: false,
        sourceYear: null,
      };
  const medicareLevy = medicareResult.amount;

  // Medicare Levy Surcharge (MLS): governed strictly by applicable.mls
  const mlsResult =
    applicable.mls && !hasPrivateHospitalCover
      ? calculateMedicareLevySurcharge(mlsIncome, taxableIncome, table.medicareLevySurcharge, {
          hasPrivateHospitalCover,
          isFamily,
          dependentsCount,
        })
      : {
          amount: 0,
          rate: 0,
          tier: 'exempt',
          thresholdUsed: null,
          isFamilyThreshold: false,
        };
  const medicareLevySurcharge = mlsResult.amount;

  // HECS-HELP compulsory repayment: governed strictly by applicable.hecsHelp
  const helpResult =
    applicable.hecsHelp && hasHelpDebt
      ? calculateHelpRepayment(repaymentIncome, table.helpRepayment)
      : { amount: 0, rate: 0, system: null };
  const helpRepayment = helpResult.amount;

  // Concessional super cap tracking (employer SG + pre-tax salary sacrifice)
  const totalSuperAnnual = round2(superAnnual + salarySacrifice);
  const availableConcessionalSacrificeCap =
    concessionalCap !== null ? Math.max(0, round2(concessionalCap - superAnnual)) : null;
  const remainingConcessionalCap =
    concessionalCap !== null ? Math.max(0, round2(concessionalCap - totalSuperAnnual)) : null;
  const concessionalCapExceeded =
    concessionalCap !== null && totalSuperAnnual > concessionalCap;
  const concessionalCapExcess = concessionalCapExceeded
    ? round2(totalSuperAnnual - concessionalCap)
    : 0;

  // Salary sacrifice tax savings vs baseline (salarySacrifice = 0) and net savings after 15% super contributions tax
  let salarySacrificeSavings;
  if (salarySacrifice > 0) {
    const baseTaxableIncome = round2(Math.max(0, grossAnnual - deductions));
    const baseGrossIncomeTax = calculateBracketTax(baseTaxableIncome, brackets);
    const baseLitoEntitlement = applicable.lito ? calculateLito(baseTaxableIncome, table.lito) : 0;
    const baseLitoOffset = round2(Math.min(baseGrossIncomeTax, baseLitoEntitlement));
    const baseIncomeTax = round2(Math.max(0, baseGrossIncomeTax - baseLitoOffset));
    const baseMedicareLevy = appliesMedicare
      ? calculateMedicareLevy(baseTaxableIncome, table, { sapto: Boolean(input.sapto) }).amount
      : 0;
    const baseMls =
      applicable.mls && !hasPrivateHospitalCover
        ? calculateMedicareLevySurcharge(
            baseTaxableIncome,
            baseTaxableIncome,
            table.medicareLevySurcharge,
            { hasPrivateHospitalCover, isFamily, dependentsCount }
          ).amount
        : 0;

    const incomeTaxSaved = round2(Math.max(0, baseIncomeTax - incomeTax));
    const medicareLevySaved = round2(Math.max(0, baseMedicareLevy - medicareLevy));
    const mlsSaved = round2(Math.max(0, baseMls - medicareLevySurcharge));
    const totalTaxSaved = round2(incomeTaxSaved + medicareLevySaved + mlsSaved);
    const superContributionsTax = round2(salarySacrifice * SUPER_CONTRIBUTIONS_TAX_RATE);
    const netIncomeTaxSaved = round2(incomeTaxSaved - superContributionsTax);
    const netTaxSaved = round2(totalTaxSaved - superContributionsTax);

    salarySacrificeSavings = {
      salarySacrifice,
      incomeTaxSaved,
      medicareLevySaved,
      mlsSaved,
      totalTaxSaved,
      superContributionsTaxRate: SUPER_CONTRIBUTIONS_TAX_RATE,
      superContributionsTax,
      netIncomeTaxSaved,
      netTaxSaved,
    };
  } else {
    salarySacrificeSavings = {
      salarySacrifice: 0,
      incomeTaxSaved: 0,
      medicareLevySaved: 0,
      mlsSaved: 0,
      totalTaxSaved: 0,
      superContributionsTaxRate: SUPER_CONTRIBUTIONS_TAX_RATE,
      superContributionsTax: 0,
      netIncomeTaxSaved: 0,
      netTaxSaved: 0,
    };
  }

  const totalTax = round2(incomeTax + medicareLevy + medicareLevySurcharge + helpRepayment);
  const netAnnual = round2(grossAnnual - salarySacrifice - totalTax);

  const period = (d) => ({
    gross: round2(grossAnnual / d),
    salarySacrifice: round2(salarySacrifice / d),
    deductions: round2(deductions / d),
    taxableIncome: round2(taxableIncome / d),
    repaymentIncome: round2(repaymentIncome / d),
    mlsIncome: round2(mlsIncome / d),
    grossIncomeTax: round2(grossIncomeTax / d),
    lito: round2(litoOffset / d),
    incomeTax: round2(incomeTax / d),
    medicareLevy: round2(medicareLevy / d),
    medicareLevySurcharge: round2(medicareLevySurcharge / d),
    helpRepayment: round2(helpRepayment / d),
    totalTax: round2(totalTax / d),
    netPay: round2(netAnnual / d),
    superannuation: round2(superAnnual / d),
    totalSuperannuation: round2(totalSuperAnnual / d),
  });

  return {
    financialYear: table.financialYear,
    residency,
    applicable,
    effectiveTaxRate: grossAnnual > 0 ? round2((totalTax / grossAnnual) * 100) : 0,
    annual: period(1),
    monthly: period(12),
    fortnightly: period(26),
    weekly: period(52),
    salarySacrificeSavings,
    flags: {
      medicareExemption,
      medicareReductionProvisional: medicareResult.isProvisionalFallback,
      medicareReductionSourceYear: medicareResult.sourceYear,
      medicareReductionApplied: medicareResult.reductionApplied,
      whmProvisionalFrom: residency === 'whm' ? (table.notes?.whmProvisionalFrom ?? null) : null,
      superCapped,
      superAnnualCap: annualCap,
      superRateUsed: superRate,
      customSuperRateApplied,
      noSuperGuarantee,
      maximiseConcessionalSuper,
      concessionalCap,
      availableConcessionalSacrificeCap,
      remainingConcessionalCap,
      concessionalCapExceeded,
      concessionalCapExcess,
      applyStandardDeduction,
      standardDeductionApplied: applyStandardDeduction && deductions === STANDARD_WORK_DEDUCTION_AMOUNT,
      manualDeductions,
      helpApplied: applicable.hecsHelp && hasHelpDebt && helpRepayment > 0,
      helpSystem: helpResult.system,
      helpRate: helpResult.rate,
      mlsApplied: applicable.mls && medicareLevySurcharge > 0,
      mlsTier: mlsResult.tier,
      mlsRate: mlsResult.rate,
      mlsThresholdUsed: mlsResult.thresholdUsed,
      mlsIsFamilyThreshold: mlsResult.isFamilyThreshold,
    },
  };
}

export function formatAud(n, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const safe = Number(n || 0);
  const rounded = Math.round(safe);
  if (rounded < 0) return `-${sym}${Math.abs(rounded).toLocaleString('en-AU')}`;
  return `${sym}${rounded.toLocaleString('en-AU')}`;
}
