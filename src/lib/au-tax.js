// src/lib/au-tax.js
import {
  ATO_SOURCES,
  AU_TAX_TABLES,
  DEFAULT_FINANCIAL_YEAR,
  LATEST_MEDICARE_LEVY_REDUCTION_YEAR,
  MEDICARE_LEVY_REDUCTION_THRESHOLDS,
  SUPPORTED_FINANCIAL_YEARS,
  getTaxTable,
} from './au-tax-tables.js';

export { DEFAULT_FINANCIAL_YEAR, AU_TAX_TABLES, getTaxTable };

/** Primary financial years exposed in the calculator UI (2020-21 to 2026-27). */
export const CALCULATOR_FINANCIAL_YEARS = Object.freeze(
  SUPPORTED_FINANCIAL_YEARS.filter((fy) => fy >= '2020-21')
);

/** Default 2026-27 configuration kept for backwards compatibility with existing imports. */
export const AU_TAX_CONFIG = Object.freeze({
  ...getTaxTable(DEFAULT_FINANCIAL_YEAR),
  sourceUrl: ATO_SOURCES.residentTaxRates.url,
});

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
 * Calculate gross annual salary and statutory employer superannuation,
 * respecting the financial year's Maximum Contribution Base (MCB) cap.
 */
export function calculateSuperannuation(rawAnnual, table, includesSuper = false) {
  const rate = table.superGuarantee?.rate ?? table.superRate ?? 0;
  const mcb = table.superGuarantee?.maxContributionBase ?? null;

  let annualCap = null;
  let maxSuperAnnual = null;

  if (mcb) {
    if (mcb.period === 'annual') {
      annualCap = mcb.amount;
      maxSuperAnnual = round2(annualCap * rate);
    } else if (mcb.period === 'quarterly') {
      annualCap = mcb.amount * 4;
      maxSuperAnnual = round2((mcb.maxSuperPerQuarter ?? mcb.amount * rate) * 4);
    }
  }

  if (includesSuper) {
    if (annualCap !== null && rawAnnual > annualCap + maxSuperAnnual) {
      return {
        grossAnnual: round2(rawAnnual - maxSuperAnnual),
        superAnnual: maxSuperAnnual,
        superCapped: true,
        annualCap,
      };
    }
    const grossAnnual = rawAnnual / (1 + rate);
    return {
      grossAnnual,
      superAnnual: round2(grossAnnual * rate),
      superCapped: false,
      annualCap,
    };
  }

  const grossAnnual = rawAnnual;
  if (annualCap !== null && grossAnnual > annualCap) {
    return {
      grossAnnual,
      superAnnual: maxSuperAnnual,
      superCapped: true,
      annualCap,
    };
  }

  return {
    grossAnnual,
    superAnnual: round2(grossAnnual * rate),
    superCapped: false,
    annualCap,
  };
}

export function calculateAuSalary(input, config) {
  const table = config || getTaxTable(input.financialYear || DEFAULT_FINANCIAL_YEAR);
  const mode = input.mode || 'annual';
  const amount = Math.max(0, Number(input.amount) || 0);
  const hours = Math.max(0, Number(input.hoursPerWeek) || 38);
  const casual = input.casualLoading ? 0.25 : 0;
  const residency = input.residency || 'resident';

  const rawAnnual = mode === 'hourly' ? amount * (1 + casual) * hours * 52 : amount;
  const { grossAnnual, superAnnual, superCapped, annualCap } = calculateSuperannuation(
    rawAnnual,
    table,
    Boolean(input.includesSuper)
  );

  const brackets = table.brackets[residency] || table.brackets.resident;
  const grossIncomeTax = calculateBracketTax(grossAnnual, brackets);

  // LITO: resident only, non-refundable, offsets income tax only (never Medicare Levy)
  const litoEntitlement =
    residency === 'resident' ? calculateLito(grossAnnual, table.lito) : 0;
  const litoOffset = round2(Math.min(grossIncomeTax, litoEntitlement));
  const incomeTax = round2(Math.max(0, grossIncomeTax - litoOffset));

  // Medicare Levy: resident only (unless exempt), with low-income reduction
  const appliesMedicare = residency === 'resident' && !input.medicareExempt;
  const medicareResult = appliesMedicare
    ? calculateMedicareLevy(grossAnnual, table, { sapto: Boolean(input.sapto) })
    : {
        amount: 0,
        fullLevy: 0,
        reductionApplied: false,
        isProvisionalFallback: false,
        sourceYear: null,
      };
  const medicareLevy = medicareResult.amount;

  const totalTax = round2(incomeTax + medicareLevy);
  const netAnnual = round2(grossAnnual - totalTax);

  const period = (d) => ({
    gross: round2(grossAnnual / d),
    grossIncomeTax: round2(grossIncomeTax / d),
    lito: round2(litoOffset / d),
    incomeTax: round2(incomeTax / d),
    medicareLevy: round2(medicareLevy / d),
    totalTax: round2(totalTax / d),
    netPay: round2(netAnnual / d),
    superannuation: round2(superAnnual / d),
  });

  return {
    financialYear: table.financialYear,
    effectiveTaxRate: grossAnnual > 0 ? round2((totalTax / grossAnnual) * 100) : 0,
    annual: period(1),
    monthly: period(12),
    fortnightly: period(26),
    weekly: period(52),
    flags: {
      medicareReductionProvisional: medicareResult.isProvisionalFallback,
      medicareReductionSourceYear: medicareResult.sourceYear,
      medicareReductionApplied: medicareResult.reductionApplied,
      whmProvisionalFrom: residency === 'whm' ? (table.notes?.whmProvisionalFrom ?? null) : null,
      superCapped,
      superAnnualCap: annualCap,
    },
  };
}

export function formatAud(n) {
  return '$' + Math.round(n).toLocaleString('en-AU');
}
