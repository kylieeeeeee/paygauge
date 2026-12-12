/**
 * Australian income tax tables, Low Income Tax Offset (LITO),
 * Medicare levy low-income reduction thresholds, and Super Guarantee rates.
 *
 * Compiled from official ATO documents in `docs/ato-2026-27/`:
 * - Tax rates – Australian resident (QC 73320, updated 13 August 2026)
 * - Tax rates – foreign resident (QC 73321, updated 19 November 2026)
 * - Tax rates – working holiday maker (QC 73322, updated 1 June 2026)
 * - Low income tax offset (QC 105020, updated 8 June 2026)
 * - Medicare levy reduction for low-income earners (QC 27031, updated 30 June 2026)
 * - Super guarantee (QC 18123, updated 17 April 2026)
 */

export const DEFAULT_FINANCIAL_YEAR = '2026-27';

export const ATO_SOURCES = Object.freeze({
  residentTaxRates: Object.freeze({
    qc: 'QC 73320',
    lastUpdated: '2026-08-13',
    url: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents',
  }),
  foreignResidentTaxRates: Object.freeze({
    qc: 'QC 73321',
    lastUpdated: '2026-11-19',
    url: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-foreign-residents',
  }),
  whmTaxRates: Object.freeze({
    qc: 'QC 73322',
    lastUpdated: '2026-06-01',
    url: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-working-holiday-makers',
  }),
  lito: Object.freeze({
    qc: 'QC 105020',
    lastUpdated: '2026-06-08',
    url: 'https://www.ato.gov.au/individuals-and-families/income-deductions-offsets-and-records/tax-offsets/low-income-tax-offset',
  }),
  medicareLevyReduction: Object.freeze({
    qc: 'QC 27031',
    lastUpdated: '2026-06-30',
    url: 'https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy/medicare-levy-reduction/medicare-levy-reduction-for-low-income-earners',
  }),
  superGuarantee: Object.freeze({
    qc: 'QC 18123',
    lastUpdated: '2026-04-17',
    url: 'https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/super-guarantee',
  }),
});

/**
 * Low Income Tax Offset (LITO) — applies to Australian tax residents (2020–21 onwards).
 * Non-refundable: can only reduce tax payable to $0.
 *
 * - Taxable income <= $37,500: $700
 * - $37,501 – $45,000: $700 minus 5c for every $1 over $37,500
 * - $45,001 – $66,667: $325 minus 1.5c for every $1 over $45,000
 */
export const LITO_SCHEDULE = Object.freeze({
  nonRefundable: true,
  eligibleResidencies: Object.freeze(['resident']),
  maxOffset: 700,
  maxIncome: 66667,
  tiers: Object.freeze([
    Object.freeze({ threshold: 0, limit: 37500, baseOffset: 700, taperRate: 0 }),
    Object.freeze({ threshold: 37500, limit: 45000, baseOffset: 700, taperRate: 0.05 }),
    Object.freeze({ threshold: 45000, limit: 66667, baseOffset: 325, taperRate: 0.015 }),
  ]),
});

/**
 * Medicare levy low-income reduction thresholds for singles.
 *
 * Reduction formula when `lowerThreshold < taxableIncome <= upperThreshold`:
 *   medicareLevy = (taxableIncome - lowerThreshold) * phaseInRate (10%)
 * (Verified against ATO example in QC 27031: $29,000 -> ($29,000 - $28,011) * 0.10 = $98.90)
 *
 * Note: Only 2025–26 thresholds are published in `Medicare levy reduction for low-income earners.pdf`.
 */
export const MEDICARE_LEVY_REDUCTION_THRESHOLDS = Object.freeze({
  '2025-26': Object.freeze({
    rate: 0.02,
    phaseInRate: 0.10,
    single: Object.freeze({
      lowerThreshold: 28011,
      upperThreshold: 35013,
    }),
    singleSapto: Object.freeze({
      lowerThreshold: 44268,
      upperThreshold: 55335,
      saptoRebateIncomeCutout: 52759,
    }),
  }),
});

export const LATEST_MEDICARE_LEVY_REDUCTION_YEAR = '2025-26';

// ---------------------------------------------------------------------------
// Shared bracket schedules (deduplicated across identical financial years)
// Each bracket: { threshold, limit, rate, base }
//   - threshold: taxable income lower bound (exclusive for marginal rate)
//   - limit: taxable income upper bound (inclusive), or null for top bracket
//   - rate: marginal tax rate as decimal
//   - base: cumulative tax at `threshold` per ATO published tables
// ---------------------------------------------------------------------------

const RESIDENT_2026_27 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 18200, rate: 0, base: 0 }),
  Object.freeze({ threshold: 18200, limit: 45000, rate: 0.15, base: 0 }),
  Object.freeze({ threshold: 45000, limit: 135000, rate: 0.30, base: 4020 }),
  Object.freeze({ threshold: 135000, limit: 190000, rate: 0.37, base: 31020 }),
  Object.freeze({ threshold: 190000, limit: null, rate: 0.45, base: 51370 }),
]);

const RESIDENT_2024_26 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 18200, rate: 0, base: 0 }),
  Object.freeze({ threshold: 18200, limit: 45000, rate: 0.16, base: 0 }),
  Object.freeze({ threshold: 45000, limit: 135000, rate: 0.30, base: 4288 }),
  Object.freeze({ threshold: 135000, limit: 190000, rate: 0.37, base: 31288 }),
  Object.freeze({ threshold: 190000, limit: null, rate: 0.45, base: 51638 }),
]);

const RESIDENT_2020_24 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 18200, rate: 0, base: 0 }),
  Object.freeze({ threshold: 18200, limit: 45000, rate: 0.19, base: 0 }),
  Object.freeze({ threshold: 45000, limit: 120000, rate: 0.325, base: 5092 }),
  Object.freeze({ threshold: 120000, limit: 180000, rate: 0.37, base: 29467 }),
  Object.freeze({ threshold: 180000, limit: null, rate: 0.45, base: 51667 }),
]);

const RESIDENT_2019_20 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 18200, rate: 0, base: 0 }),
  Object.freeze({ threshold: 18200, limit: 37000, rate: 0.19, base: 0 }),
  Object.freeze({ threshold: 37000, limit: 90000, rate: 0.325, base: 3572 }),
  Object.freeze({ threshold: 90000, limit: 180000, rate: 0.37, base: 20797 }),
  Object.freeze({ threshold: 180000, limit: null, rate: 0.45, base: 54097 }),
]);

const FOREIGN_2024_27 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 135000, rate: 0.30, base: 0 }),
  Object.freeze({ threshold: 135000, limit: 190000, rate: 0.37, base: 40500 }),
  Object.freeze({ threshold: 190000, limit: null, rate: 0.45, base: 60850 }),
]);

const FOREIGN_2020_24 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 120000, rate: 0.325, base: 0 }),
  Object.freeze({ threshold: 120000, limit: 180000, rate: 0.37, base: 39000 }),
  Object.freeze({ threshold: 180000, limit: null, rate: 0.45, base: 61200 }),
]);

const FOREIGN_2019_20 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 90000, rate: 0.325, base: 0 }),
  Object.freeze({ threshold: 90000, limit: 180000, rate: 0.37, base: 29250 }),
  Object.freeze({ threshold: 180000, limit: null, rate: 0.45, base: 62550 }),
]);

const WHM_2024_26 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 45000, rate: 0.15, base: 0 }),
  Object.freeze({ threshold: 45000, limit: 135000, rate: 0.30, base: 6750 }),
  Object.freeze({ threshold: 135000, limit: 190000, rate: 0.37, base: 33750 }),
  Object.freeze({ threshold: 190000, limit: null, rate: 0.45, base: 54100 }),
]);

const WHM_2020_24 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 45000, rate: 0.15, base: 0 }),
  Object.freeze({ threshold: 45000, limit: 120000, rate: 0.325, base: 6750 }),
  Object.freeze({ threshold: 120000, limit: 180000, rate: 0.37, base: 31125 }),
  Object.freeze({ threshold: 180000, limit: null, rate: 0.45, base: 53325 }),
]);

const WHM_2019_20 = Object.freeze([
  Object.freeze({ threshold: 0, limit: 37000, rate: 0.15, base: 0 }),
  Object.freeze({ threshold: 37000, limit: 90000, rate: 0.325, base: 5550 }),
  Object.freeze({ threshold: 90000, limit: 180000, rate: 0.37, base: 22775 }),
  Object.freeze({ threshold: 180000, limit: null, rate: 0.45, base: 56075 }),
]);

// ---------------------------------------------------------------------------
// Financial year tax tables (2019–20 to 2026–27, matching ATO "2020 to 2027")
// ---------------------------------------------------------------------------

export const AU_TAX_TABLES = Object.freeze({
  '2026-27': Object.freeze({
    financialYear: '2026-27',
    superRate: 0.12,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2026_27,
      whm: WHM_2024_26,
      non_resident: FOREIGN_2024_27,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.12,
      maxContributionBase: Object.freeze({
        period: 'annual',
        amount: 270830,
      }),
    }),
    notes: Object.freeze({
      whmProvisionalFrom: '2025-26',
      medicareLevyReductionPending: true,
    }),
  }),

  '2025-26': Object.freeze({
    financialYear: '2025-26',
    superRate: 0.12,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2024_26,
      whm: WHM_2024_26,
      non_resident: FOREIGN_2024_27,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: MEDICARE_LEVY_REDUCTION_THRESHOLDS['2025-26'],
    }),
    superGuarantee: Object.freeze({
      rate: 0.12,
      maxContributionBase: Object.freeze({
        period: 'quarterly',
        amount: 62500,
        maxSuperPerQuarter: 7500,
      }),
    }),
  }),

  '2024-25': Object.freeze({
    financialYear: '2024-25',
    superRate: 0.115,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2024_26,
      whm: WHM_2024_26,
      non_resident: FOREIGN_2024_27,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.115,
      maxContributionBase: Object.freeze({
        period: 'quarterly',
        amount: 65070,
        maxSuperPerQuarter: 7483.05,
      }),
    }),
  }),

  '2023-24': Object.freeze({
    financialYear: '2023-24',
    superRate: 0.11,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2020_24,
      whm: WHM_2020_24,
      non_resident: FOREIGN_2020_24,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.11,
      maxContributionBase: Object.freeze({
        period: 'quarterly',
        amount: 62270,
        maxSuperPerQuarter: 6849.7,
      }),
    }),
  }),

  '2022-23': Object.freeze({
    financialYear: '2022-23',
    superRate: 0.105,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2020_24,
      whm: WHM_2020_24,
      non_resident: FOREIGN_2020_24,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.105,
      maxContributionBase: Object.freeze({
        period: 'quarterly',
        amount: 60220,
        maxSuperPerQuarter: 6323.1,
      }),
    }),
  }),

  '2021-22': Object.freeze({
    financialYear: '2021-22',
    superRate: 0.10,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2020_24,
      whm: WHM_2020_24,
      non_resident: FOREIGN_2020_24,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.10,
      maxContributionBase: Object.freeze({
        period: 'quarterly',
        amount: 58920,
        maxSuperPerQuarter: 5892,
      }),
    }),
  }),

  '2020-21': Object.freeze({
    financialYear: '2020-21',
    superRate: 0.095,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2020_24,
      whm: WHM_2020_24,
      non_resident: FOREIGN_2020_24,
    }),
    lito: LITO_SCHEDULE,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.095,
      maxContributionBase: null,
    }),
  }),

  '2019-20': Object.freeze({
    financialYear: '2019-20',
    superRate: 0.095,
    medicareLevyRate: 0.02,
    brackets: Object.freeze({
      resident: RESIDENT_2019_20,
      whm: WHM_2019_20,
      non_resident: FOREIGN_2019_20,
    }),
    lito: null,
    medicareLevy: Object.freeze({
      rate: 0.02,
      phaseInRate: 0.10,
      reduction: null,
    }),
    superGuarantee: Object.freeze({
      rate: 0.095,
      maxContributionBase: null,
    }),
  }),
});

export const SUPPORTED_FINANCIAL_YEARS = Object.freeze(Object.keys(AU_TAX_TABLES));

/**
 * Retrieve the tax table for a given financial year (defaults to 2026-27).
 * @param {string} [financialYear]
 */
export function getTaxTable(financialYear = DEFAULT_FINANCIAL_YEAR) {
  const table = AU_TAX_TABLES[financialYear];
  if (!table) {
    throw new Error(
      `Unsupported financial year "${financialYear}". Supported: ${SUPPORTED_FINANCIAL_YEARS.join(', ')}`
    );
  }
  return table;
}
