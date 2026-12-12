/**
 * Australian income tax tables, Low Income Tax Offset (LITO),
 * Medicare levy low-income reduction thresholds, Medicare Levy Surcharge (MLS),
 * HECS-HELP study & training loan repayment schedules, and Superannuation rates/caps.
 *
 * Compiled from official ATO documents in `docs/ato-2026-27/` and `docs/ato-advanced/`:
 * - Tax rates – Australian resident (QC 73320, updated 13 August 2026)
 * - Tax rates – foreign resident (QC 73321, updated 19 November 2026)
 * - Tax rates – working holiday maker (QC 73322, updated 1 June 2026)
 * - Low income tax offset (QC 105020, updated 8 June 2026)
 * - Medicare levy reduction for low-income earners (QC 27031, updated 30 June 2026)
 * - Super guarantee (QC 18123, updated 17 April 2026)
 * - Study and training loan repayment thresholds and rates (QC 16176, updated 30 June 2026)
 * - Medicare levy surcharge income, thresholds and rates (QC 49961, updated 22 June 2026)
 * - Concessional contributions cap (QC 19749, updated 7 December 2026)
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
  helpRepayment: Object.freeze({
    qc: 'QC 16176',
    lastUpdated: '2026-06-30',
    url: 'https://www.ato.gov.au/tax-rates-and-codes/study-and-training-loan-minimum-repayment-income-and-rates',
  }),
  medicareLevySurcharge: Object.freeze({
    qc: 'QC 49961',
    lastUpdated: '2026-06-22',
    url: 'https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy-surcharge/medicare-levy-surcharge-income-thresholds-and-rates',
  }),
  concessionalContributionsCap: Object.freeze({
    qc: 'QC 19749',
    lastUpdated: '2026-12-07',
    url: 'https://www.ato.gov.au/individuals-and-families/super-for-individuals-and-families/super/growing-and-keeping-track-of-your-super/caps-limits-and-tax-on-super-contributions/concessional-contributions-cap',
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
// Concessional superannuation contributions caps (QC 19749)
// ---------------------------------------------------------------------------

export const CONCESSIONAL_CONTRIBUTIONS_CAPS = Object.freeze({
  '2026-27': 32500,
  '2025-26': 30000,
  '2024-25': 30000,
  '2023-24': 27500,
  '2022-23': 27500,
  '2021-22': 27500,
  '2020-21': 25000,
  '2019-20': 25000,
});

// ---------------------------------------------------------------------------
// Medicare Levy Surcharge (MLS) thresholds and rates (QC 49961)
//
// Family threshold increases by $1,500 for each MLS dependent child after the first.
// MLS thresholds were frozen at $90k/$105k/$140k (single) from 2014-15 to 2022-23.
// ---------------------------------------------------------------------------

const MLS_RATES = Object.freeze({
  base: 0,
  tier1: 0.01,
  tier2: 0.0125,
  tier3: 0.015,
});

const MLS_2014_23 = Object.freeze({
  dependentChildIncrement: 1500,
  rates: MLS_RATES,
  single: Object.freeze({ baseMax: 90000, tier1Max: 105000, tier2Max: 140000 }),
  family: Object.freeze({ baseMax: 180000, tier1Max: 210000, tier2Max: 280000 }),
});

export const MLS_SCHEDULES = Object.freeze({
  '2026-27': Object.freeze({
    dependentChildIncrement: 1500,
    rates: MLS_RATES,
    single: Object.freeze({ baseMax: 105000, tier1Max: 123000, tier2Max: 164000 }),
    family: Object.freeze({ baseMax: 210000, tier1Max: 246000, tier2Max: 328000 }),
  }),
  '2025-26': Object.freeze({
    dependentChildIncrement: 1500,
    rates: MLS_RATES,
    single: Object.freeze({ baseMax: 101000, tier1Max: 118000, tier2Max: 158000 }),
    family: Object.freeze({ baseMax: 202000, tier1Max: 236000, tier2Max: 316000 }),
  }),
  '2024-25': Object.freeze({
    dependentChildIncrement: 1500,
    rates: MLS_RATES,
    single: Object.freeze({ baseMax: 97000, tier1Max: 113000, tier2Max: 151000 }),
    family: Object.freeze({ baseMax: 194000, tier1Max: 226000, tier2Max: 302000 }),
  }),
  '2023-24': Object.freeze({
    dependentChildIncrement: 1500,
    rates: MLS_RATES,
    single: Object.freeze({ baseMax: 93000, tier1Max: 108000, tier2Max: 144000 }),
    family: Object.freeze({ baseMax: 186000, tier1Max: 216000, tier2Max: 288000 }),
  }),
  '2022-23': MLS_2014_23,
  '2021-22': MLS_2014_23,
  '2020-21': MLS_2014_23,
  '2019-20': MLS_2014_23,
});

// ---------------------------------------------------------------------------
// Study and training loan (HECS-HELP) repayment thresholds & rates (QC 16176)
//
// - 2025-26 onwards (`system: 'marginal'`): marginal rates above threshold,
//   switching to 10% of total repayment income at the top tier.
// - 2024-25 and earlier (`system: 'total_income'`): single percentage applied
//   to total repayment income once within the band.
// ---------------------------------------------------------------------------

const freezeBands = (bands) => Object.freeze(bands.map((b) => Object.freeze(b)));

export const HELP_REPAYMENT_SCHEDULES = Object.freeze({
  '2026-27': Object.freeze({
    system: 'marginal',
    tiers: freezeBands([
      { min: 0, max: 69528, type: 'nil', rate: 0, base: 0, threshold: 0 },
      { min: 69529, max: 129717, type: 'marginal', rate: 0.15, base: 0, threshold: 69528 },
      { min: 129718, max: 186050, type: 'marginal', rate: 0.17, base: 9028, threshold: 129717 },
      { min: 186051, max: null, type: 'flat_total', rate: 0.10, base: 0, threshold: 0 },
    ]),
  }),

  '2025-26': Object.freeze({
    system: 'marginal',
    tiers: freezeBands([
      { min: 0, max: 67000, type: 'nil', rate: 0, base: 0, threshold: 0 },
      { min: 67001, max: 125000, type: 'marginal', rate: 0.15, base: 0, threshold: 67000 },
      { min: 125001, max: 179285, type: 'marginal', rate: 0.17, base: 8700, threshold: 125000 },
      { min: 179286, max: null, type: 'flat_total', rate: 0.10, base: 0, threshold: 0 },
    ]),
  }),

  '2024-25': Object.freeze({
    system: 'total_income',
    tiers: freezeBands([
      { min: 0, max: 54434, rate: 0 },
      { min: 54435, max: 62850, rate: 0.01 },
      { min: 62851, max: 66620, rate: 0.02 },
      { min: 66621, max: 70618, rate: 0.025 },
      { min: 70619, max: 74855, rate: 0.03 },
      { min: 74856, max: 79346, rate: 0.035 },
      { min: 79347, max: 84107, rate: 0.04 },
      { min: 84108, max: 89154, rate: 0.045 },
      { min: 89155, max: 94503, rate: 0.05 },
      { min: 94504, max: 100174, rate: 0.055 },
      { min: 100175, max: 106185, rate: 0.06 },
      { min: 106186, max: 112556, rate: 0.065 },
      { min: 112557, max: 119309, rate: 0.07 },
      { min: 119310, max: 126467, rate: 0.075 },
      { min: 126468, max: 134056, rate: 0.08 },
      { min: 134057, max: 142100, rate: 0.085 },
      { min: 142101, max: 150626, rate: 0.09 },
      { min: 150627, max: 159663, rate: 0.095 },
      { min: 159664, max: null, rate: 0.10 },
    ]),
  }),

  '2023-24': Object.freeze({
    system: 'total_income',
    tiers: freezeBands([
      { min: 0, max: 51549, rate: 0 },
      { min: 51550, max: 59518, rate: 0.01 },
      { min: 59519, max: 63089, rate: 0.02 },
      { min: 63090, max: 66875, rate: 0.025 },
      { min: 66876, max: 70888, rate: 0.03 },
      { min: 70889, max: 75140, rate: 0.035 },
      { min: 75141, max: 79649, rate: 0.04 },
      { min: 79650, max: 84429, rate: 0.045 },
      { min: 84430, max: 89494, rate: 0.05 },
      { min: 89495, max: 94865, rate: 0.055 },
      { min: 94866, max: 100557, rate: 0.06 },
      { min: 100558, max: 106590, rate: 0.065 },
      { min: 106591, max: 112985, rate: 0.07 },
      { min: 112986, max: 119764, rate: 0.075 },
      { min: 119765, max: 126950, rate: 0.08 },
      { min: 126951, max: 134568, rate: 0.085 },
      { min: 134569, max: 142642, rate: 0.09 },
      { min: 142643, max: 151200, rate: 0.095 },
      { min: 151201, max: null, rate: 0.10 },
    ]),
  }),

  '2022-23': Object.freeze({
    system: 'total_income',
    tiers: freezeBands([
      { min: 0, max: 48360, rate: 0 },
      { min: 48361, max: 55836, rate: 0.01 },
      { min: 55837, max: 59186, rate: 0.02 },
      { min: 59187, max: 62738, rate: 0.025 },
      { min: 62739, max: 66502, rate: 0.03 },
      { min: 66503, max: 70492, rate: 0.035 },
      { min: 70493, max: 74722, rate: 0.04 },
      { min: 74723, max: 79206, rate: 0.045 },
      { min: 79207, max: 83958, rate: 0.05 },
      { min: 83959, max: 88996, rate: 0.055 },
      { min: 88997, max: 94336, rate: 0.06 },
      { min: 94337, max: 99996, rate: 0.065 },
      { min: 99997, max: 105996, rate: 0.07 },
      { min: 105997, max: 112355, rate: 0.075 },
      { min: 112356, max: 119097, rate: 0.08 },
      { min: 119098, max: 126243, rate: 0.085 },
      { min: 126244, max: 133818, rate: 0.09 },
      { min: 133819, max: 141847, rate: 0.095 },
      { min: 141848, max: null, rate: 0.10 },
    ]),
  }),

  '2021-22': Object.freeze({
    system: 'total_income',
    tiers: freezeBands([
      { min: 0, max: 47013, rate: 0 },
      { min: 47014, max: 54282, rate: 0.01 },
      { min: 54283, max: 57538, rate: 0.02 },
      { min: 57539, max: 60991, rate: 0.025 },
      { min: 60992, max: 64651, rate: 0.03 },
      { min: 64652, max: 68529, rate: 0.035 },
      { min: 68530, max: 72641, rate: 0.04 },
      { min: 72642, max: 77001, rate: 0.045 },
      { min: 77002, max: 81620, rate: 0.05 },
      { min: 81621, max: 86518, rate: 0.055 },
      { min: 86519, max: 91709, rate: 0.06 },
      { min: 91710, max: 97212, rate: 0.065 },
      { min: 97213, max: 103045, rate: 0.07 },
      { min: 103046, max: 109227, rate: 0.075 },
      { min: 109228, max: 115781, rate: 0.08 },
      { min: 115782, max: 122728, rate: 0.085 },
      { min: 122729, max: 130092, rate: 0.09 },
      { min: 130093, max: 137897, rate: 0.095 },
      { min: 137898, max: null, rate: 0.10 },
    ]),
  }),

  '2020-21': Object.freeze({
    system: 'total_income',
    tiers: freezeBands([
      { min: 0, max: 46619, rate: 0 },
      { min: 46620, max: 53826, rate: 0.01 },
      { min: 53827, max: 57055, rate: 0.02 },
      { min: 57056, max: 60479, rate: 0.025 },
      { min: 60480, max: 64108, rate: 0.03 },
      { min: 64109, max: 67954, rate: 0.035 },
      { min: 67955, max: 72031, rate: 0.04 },
      { min: 72032, max: 76354, rate: 0.045 },
      { min: 76355, max: 80935, rate: 0.05 },
      { min: 80936, max: 85792, rate: 0.055 },
      { min: 85793, max: 90939, rate: 0.06 },
      { min: 90940, max: 96396, rate: 0.065 },
      { min: 96397, max: 102179, rate: 0.07 },
      { min: 102180, max: 108309, rate: 0.075 },
      { min: 108310, max: 114809, rate: 0.08 },
      { min: 114810, max: 121698, rate: 0.085 },
      { min: 121699, max: 128999, rate: 0.09 },
      { min: 129000, max: 136739, rate: 0.095 },
      { min: 136740, max: null, rate: 0.10 },
    ]),
  }),
});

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
    medicareLevySurcharge: MLS_SCHEDULES['2026-27'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2026-27'],
    superGuarantee: Object.freeze({
      rate: 0.12,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2026-27'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2025-26'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2025-26'],
    superGuarantee: Object.freeze({
      rate: 0.12,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2025-26'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2024-25'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2024-25'],
    superGuarantee: Object.freeze({
      rate: 0.115,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2024-25'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2023-24'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2023-24'],
    superGuarantee: Object.freeze({
      rate: 0.11,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2023-24'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2022-23'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2022-23'],
    superGuarantee: Object.freeze({
      rate: 0.105,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2022-23'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2021-22'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2021-22'],
    superGuarantee: Object.freeze({
      rate: 0.10,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2021-22'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2020-21'],
    helpRepayment: HELP_REPAYMENT_SCHEDULES['2020-21'],
    superGuarantee: Object.freeze({
      rate: 0.095,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2020-21'],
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
    medicareLevySurcharge: MLS_SCHEDULES['2019-20'],
    helpRepayment: null,
    superGuarantee: Object.freeze({
      rate: 0.095,
      concessionalCap: CONCESSIONAL_CONTRIBUTIONS_CAPS['2019-20'],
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
