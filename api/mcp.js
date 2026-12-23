// api/mcp.js
// PayGauge Remote MCP Server (Stateless Streamable HTTP over Vercel Serverless Function)
// Exposes verified Australia (5 tools), ROC (Taiwan) (5 tools), and Hong Kong (5 tools)
// calculation engines from `src/lib/` as 15 read-only MCP tools.
// Zero data retention: no salary or financial inputs are logged, cached, or stored.

import {
  CALCULATOR_FINANCIAL_YEARS,
  DEFAULT_FINANCIAL_YEAR,
  calculateAuSalary,
} from '../src/lib/au-tax.js';
import { ATO_SOURCES } from '../src/lib/au-tax-tables.js';
import {
  AU_CPI_METADATA,
  calculatePurchasingPower,
  compareNominalVsRealSalary,
} from '../src/lib/au/inflation.js';
import {
  AU_BUDGET_METADATA,
  calculateTaxAllocation,
  calculateTaxAllocationFromSalary,
} from '../src/lib/au/tax-allocation.js';
import {
  AU_INCOME_METADATA,
  INCOME_COHORTS,
  calculateIncomePercentile,
} from '../src/lib/au/income-percentile.js';
import {
  DEFAULT_BRACKET_PROXIMITY_WINDOW,
  DEFAULT_MLS_PROXIMITY_WINDOW,
  analyzeTaxInsights,
} from '../src/lib/au/tax-cliff-radar.js';
import {
  DEFAULT_TW_TAX_YEAR,
  SUPPORTED_TW_TAX_YEARS,
  TW_SOURCES,
  calculateTwSalary,
  getTwSocialInsuranceSummary,
  normalizeTwTaxYear,
} from '../src/lib/tw/tw-tax.js';
import {
  TW_CPI_METADATA,
  calculateTwPurchasingPower,
  compareTwNominalVsRealSalary,
} from '../src/lib/tw/tw-cpi.js';
import {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_METADATA,
  calculateTwTaxAllocation,
  calculateTwTaxAllocationFromSalary,
} from '../src/lib/tw/tw-tax-allocation.js';
import {
  TW_INCOME_BASIS,
  TW_INCOME_METADATA,
  calculateTwIncomePercentile,
} from '../src/lib/tw/tw-income-percentile.js';
import {
  LATEST_HISTORICAL_TW_TAX_YEAR,
  TW_HISTORICAL_TAX_METADATA,
  getHistoricalTwTaxSchedule,
  normalizeHistoricalTwTaxYear,
} from '../src/lib/tw/tw-historical-tax-data.js';
import {
  TW_NONRES_WITHHOLDING_HISTORY,
  TW_NONRES_WITHHOLDING_HISTORY_METADATA,
  getTwNonResWithholdingRuleForYear,
} from '../src/lib/tw/tw-nonres-withholding-history.js';
import {
  DEFAULT_HK_TAX_YEAR,
  HK_CALC_SUPPORTED_YEARS,
  HK_MPF_PHASES,
  calculateHkSalary,
  normalizeHkEmploymentMode,
} from '../src/lib/hk/hk-tax.js';
import {
  HK_HISTORICAL_TAX_YEARS,
  HK_SCHEDULE_43_TAX_REDUCTIONS,
  getHkTaxRatesSnapshot,
} from '../src/lib/hk/hk-tax-rates.js';
import {
  HK_CPI_METADATA,
  calculateHkInflation,
  calculateHkRealSalary,
} from '../src/lib/hk/hk-inflation.js';
import {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  HK_BUDGET_METADATA,
  HK_BUDGET_SCOPES,
  HK_BUDGET_YEARS,
  calculateHkTaxAllocation,
  normalizeHkBudgetYear,
} from '../src/lib/hk/hk-tax-allocation.js';
import {
  HK_INCOME_COHORT,
  HK_INCOME_METADATA,
  HK_INCOME_SEX,
  calculateHkIncomePercentile,
} from '../src/lib/hk/hk-income-percentile.js';

export const SUPPORTED_PROTOCOL_VERSIONS = Object.freeze([
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);
export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

export const MCP_SERVER_INFO = Object.freeze({
  name: 'paygauge-au-mcp',
  title: 'PayGauge Australia, ROC (Taiwan) & Hong Kong Financial & Tax MCP Server',
  version: '3.0.0',
});

const MCP_INSTRUCTIONS =
  'Read-only Australia (AUD), ROC (Taiwan) (TWD), and Hong Kong (HKD) salary, income/salaries tax, retirement/social insurance (Super, Labor Insurance/NHI/LP, MPF), CPI inflation, government budget tax allocation, income percentile, and historical tax rate tools powered by official ATO, ABS, Australian Treasury, MOF, BLI, NHIA, DGBAS, IRD (Cap. 112), MPFA, C&SD, and HKSAR Budget public datasets. Stateless with zero data retention. Estimates are for informational purposes only and do not constitute tax, financial, or legal advice.';

const GENERAL_DISCLAIMER =
  'Estimates are for general informational and educational purposes only and do not constitute tax, accounting, financial, superannuation, or legal advice.';

const MAX_BODY_BYTES = 256 * 1024;
const VALID_RESIDENCIES = Object.freeze(['resident', 'whm', 'non_resident']);
const VALID_SALARY_MODES = Object.freeze(['annual', 'hourly']);
const VALID_INFLATION_MODES = Object.freeze(['purchasing_power', 'real_wage_check']);
const VALID_COHORTS = Object.freeze([INCOME_COHORTS.ALL, INCOME_COHORTS.FULL_TIME]);
const VALID_TW_INPUT_MODES = Object.freeze(['monthly', 'annual']);
const VALID_TW_RESIDENCIES = Object.freeze(['resident', 'nonResident', 'non_resident']);
const VALID_TW_FILING_STATUSES = Object.freeze(['single', 'married']);
const VALID_TW_INCOME_BASES = Object.freeze([TW_INCOME_BASIS.ALL, TW_INCOME_BASIS.DOMESTIC_FULL_TIME]);
const VALID_HK_INPUT_MODES = Object.freeze(['annual', 'monthly']);
const VALID_HK_EMPLOYMENT_MODES = Object.freeze(['hkEmployment', 'nonHkEmployment', 'non_hk_employment']);
const VALID_HK_CPI_SERIES = Object.freeze(['composite', 'A', 'B', 'C']);
const VALID_HK_BUDGET_SCOPES = Object.freeze(Object.keys(HK_BUDGET_SCOPES));
const VALID_HK_INCOME_COHORTS = Object.freeze([HK_INCOME_COHORT.EXCL_FDH, HK_INCOME_COHORT.ALL]);
const VALID_HK_INCOME_SEXES = Object.freeze([HK_INCOME_SEX.BOTH, HK_INCOME_SEX.MALE, HK_INCOME_SEX.FEMALE]);

const HK_TAX_SOURCES = Object.freeze({
  ird: 'Inland Revenue Department (IRD), HKSAR Government — Cap. 112 Inland Revenue Ordinance (Schedules 1, 2, 3A–3G, 4, 43)',
  mpfa: 'Mandatory Provident Fund Schemes Authority (MPFA) — Summary Tables of Legislative Amendment History (EE & SEP)',
});

const SALARY_INPUT_PROPERTIES = Object.freeze({
  amount: {
    type: 'number',
    minimum: 0,
    description:
      'Gross salary or wage in AUD. Interpreted as annual salary when mode="annual", or hourly rate when mode="hourly".',
  },
  financialYear: {
    type: 'string',
    enum: [...CALCULATOR_FINANCIAL_YEARS],
    default: DEFAULT_FINANCIAL_YEAR,
    description: `Australian financial year (${CALCULATOR_FINANCIAL_YEARS[0]} to ${DEFAULT_FINANCIAL_YEAR}). Defaults to "${DEFAULT_FINANCIAL_YEAR}".`,
  },
  mode: {
    type: 'string',
    enum: [...VALID_SALARY_MODES],
    default: 'annual',
    description: 'Input pay basis: "annual" (default) or "hourly".',
  },
  hoursPerWeek: {
    type: 'number',
    minimum: 0,
    maximum: 168,
    default: 38,
    description: 'Hours worked per week (used when mode="hourly"; defaults to 38).',
  },
  casualLoading: {
    type: 'boolean',
    default: false,
    description: 'Apply 25% casual loading (used when mode="hourly").',
  },
  includesSuper: {
    type: 'boolean',
    default: false,
    description:
      'Set true if amount is a Total Remuneration Package inclusive of employer Superannuation Guarantee.',
  },
  residency: {
    type: 'string',
    enum: [...VALID_RESIDENCIES],
    default: 'resident',
    description:
      'Tax residency status: "resident" (Australian tax resident), "whm" (Working Holiday Maker 417/462), or "non_resident" (foreign resident).',
  },
  medicareExempt: {
    type: 'boolean',
    default: false,
    description:
      'Set true if exempt from the 2% Medicare Levy and MLS (e.g. eligible temporary visa holders).',
  },
  sapto: {
    type: 'boolean',
    default: false,
    description:
      'Set true if eligible for Seniors and Pensioners Tax Offset (SAPTO) Medicare Levy low-income reduction thresholds.',
  },
  hasHelpDebt: {
    type: 'boolean',
    default: false,
    description: 'Set true to include compulsory HECS-HELP / study and training loan repayments.',
  },
  hasPrivateHospitalCover: {
    type: 'boolean',
    default: true,
    description:
      'Set false if the taxpayer does not hold appropriate private patient hospital cover (may trigger Medicare Levy Surcharge).',
  },
  isFamily: {
    type: 'boolean',
    default: false,
    description: 'Set true to apply the family Medicare Levy Surcharge (MLS) threshold.',
  },
  dependentsCount: {
    type: 'integer',
    minimum: 0,
    default: 0,
    description:
      'Number of dependent children for MLS threshold calculation (adds $1,500 per child after the first; > 0 activates family threshold).',
  },
  salarySacrifice: {
    type: 'number',
    minimum: 0,
    default: 0,
    description: 'Annual pre-tax salary sacrifice into superannuation in AUD.',
  },
  maximiseConcessionalSuper: {
    type: 'boolean',
    default: false,
    description:
      'Automatically set salary sacrifice to fill the remaining annual concessional superannuation cap.',
  },
  noSuperGuarantee: {
    type: 'boolean',
    default: false,
    description: 'ABN / self-employed mode with 0% employer Superannuation Guarantee.',
  },
  customSuperRate: {
    type: 'number',
    minimum: 0,
    maximum: 1,
    description:
      'Optional custom employer superannuation rate as a decimal (e.g. 0.15 for 15%), overriding the statutory SG rate.',
  },
  deductions: {
    type: 'number',
    minimum: 0,
    default: 0,
    description: 'Annual allowable tax deductions in AUD.',
  },
});

const READ_ONLY_ANNOTATIONS = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});

export const TOOLS = Object.freeze([
  {
    name: 'calculate_au_salary',
    title: 'Australia Salary & Take-Home Pay Calculator',
    description:
      'Calculate Australian annual, monthly, fortnightly, and weekly take-home pay, income tax, LITO, 2% Medicare Levy (with low-income reduction & exemption), Medicare Levy Surcharge (MLS), HECS-HELP repayment, Superannuation Guarantee (with Maximum Contribution Base & concessional cap tracking), salary sacrifice net tax savings, and effective tax rate. Data sources: Official ATO schedules (QC 73320, QC 73321, QC 73322, QC 105020, QC 27031, QC 49961, QC 16176, QC 18123, QC 19749).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['amount'],
      properties: { ...SALARY_INPUT_PROPERTIES },
    },
  },
  {
    name: 'calculate_au_inflation',
    title: 'Australia CPI Inflation & Real Wage Calculator',
    description:
      'Calculate Australian cross-period purchasing power equivalence ("purchasing_power" mode, matching RBA methodology) or run a Nominal vs. Real Wage Check using the exact Fisher equation ("real_wage_check" mode). Data source: Official ABS 6401.0 Consumer Price Index, Australia — Table 17 All Groups CPI (Weighted average of eight capital cities, Series ID A2325846C, 1948-Q3 to 2026-Q3).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        mode: {
          type: 'string',
          enum: [...VALID_INFLATION_MODES],
          default: 'purchasing_power',
          description:
            '"purchasing_power" converts an amount between two periods; "real_wage_check" compares pastSalary vs currentSalary against cumulative CPI inflation.',
        },
        amount: {
          type: 'number',
          minimum: 0,
          description: 'Required for mode="purchasing_power": original nominal AUD amount (>= 0).',
        },
        fromPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description:
            'Required for mode="purchasing_power": base period — quarter ("2020-Q3", "Sep 2020"), calendar year (2000 or "2000"), financial year ("2020-21"), or alias ("latest", "latest-year", "latest-fy").',
        },
        toPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: 'latest',
          description:
            'Optional for mode="purchasing_power": target period (same formats as fromPeriod; defaults to "latest", i.e. 2026-Q3).',
        },
        pastSalary: {
          type: 'number',
          exclusiveMinimum: 0,
          description: 'Required for mode="real_wage_check": past nominal salary in AUD (> 0).',
        },
        currentSalary: {
          type: 'number',
          minimum: 0,
          description: 'Required for mode="real_wage_check": current nominal salary in AUD (>= 0).',
        },
        pastPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description:
            'Required for mode="real_wage_check": past salary period (quarter, calendar year, or financial year).',
        },
        currentPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: 'latest',
          description:
            'Optional for mode="real_wage_check": current salary period (defaults to "latest", i.e. 2026-Q3).',
        },
      },
    },
  },
  {
    name: 'calculate_au_tax_allocation',
    title: 'Australia Federal Budget Tax Allocation Calculator',
    description:
      'Split an individual taxpayer\'s annual Australian federal tax contribution across all 14 official General Government Sector spending functions (annual, monthly, weekly, and daily with zero rounding drift via Largest Remainder Method). Provide either totalTaxAmount directly OR annualSalary to compute tax automatically via ATO tables. Data source: Australian Government Budget 2026–27, Budget Paper No. 1, Statement 6, Table 6.3 ($833,264m total expenses).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        totalTaxAmount: {
          type: 'number',
          minimum: 0,
          description:
            'Direct annual federal tax amount in AUD (>= 0). Provide either totalTaxAmount or annualSalary.',
        },
        annualSalary: {
          type: 'number',
          minimum: 0,
          description:
            'Optional gross annual salary in AUD (>= 0). When provided instead of totalTaxAmount, tax is computed via calculateAuSalary before allocation.',
        },
        financialYear: {
          type: 'string',
          enum: [...CALCULATOR_FINANCIAL_YEARS],
          default: DEFAULT_FINANCIAL_YEAR,
          description:
            'Financial year for salary tax calculation (only used when annualSalary is provided; defaults to "2026-27").',
        },
        residency: {
          type: 'string',
          enum: [...VALID_RESIDENCIES],
          default: 'resident',
          description:
            'Tax residency status for salary tax calculation (only used when annualSalary is provided).',
        },
        hasPrivateHospitalCover: {
          type: 'boolean',
          default: true,
          description:
            'Private hospital cover flag for salary tax calculation (only used when annualSalary is provided).',
        },
        medicareExempt: {
          type: 'boolean',
          default: false,
          description:
            'Medicare Levy exemption flag for salary tax calculation (only used when annualSalary is provided).',
        },
        salarySacrifice: {
          type: 'number',
          minimum: 0,
          default: 0,
          description:
            'Pre-tax salary sacrifice in AUD (only used when annualSalary is provided).',
        },
        deductions: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Allowable tax deductions in AUD (only used when annualSalary is provided).',
        },
        includeMedicareLevy: {
          type: 'boolean',
          default: false,
          description:
            'Include the 2% Medicare Levy in addition to personal income tax (HECS-HELP is always excluded).',
        },
        includeMedicareLevySurcharge: {
          type: 'boolean',
          default: false,
          description:
            'Also include Medicare Levy Surcharge (MLS). Requires includeMedicareLevy: true.',
        },
        daysPerYear: {
          type: 'number',
          exclusiveMinimum: 0,
          default: 365,
          description: 'Divisor used for daily tax allocation figures (defaults to 365).',
        },
      },
    },
  },
  {
    name: 'calculate_au_income_percentile',
    title: 'Australia National Income Percentile Calculator',
    description:
      'Map a gross annual salary in AUD to a national percentile rank among Australian employees ("all" or "fullTime" cohort), including Top X% rank, ABS median and mean comparisons, weekly bracket details, and P10–P99 milestones. Uses piecewise-linear CDF interpolation anchored to the official ABS median with a Pareto Type I right tail above $260,000/yr. Data source: ABS 6337.0 Employee Earnings, August 2025 (Tables 1 & 7).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['annualIncome'],
      properties: {
        annualIncome: {
          type: 'number',
          minimum: 0,
          description: 'Gross annual salary or earnings in AUD (>= 0).',
        },
        cohort: {
          type: 'string',
          enum: [...VALID_COHORTS],
          default: INCOME_COHORTS.ALL,
          description:
            'Comparison cohort: "all" (12,257,650 all Australian employees) or "fullTime" (8,450,044 full-time employees).',
        },
        includeDistributionCurve: {
          type: 'boolean',
          default: false,
          description:
            'Set true to include the 70-point normalized distribution curve array (omitted by default to keep responses compact).',
        },
      },
    },
  },
  {
    name: 'analyze_au_tax_insights',
    title: 'Australia Tax Cliff Radar & Super Optimization Analyzer',
    description:
      'Analyze an Australian taxpayer\'s salary profile for: (1) Medicare Levy Surcharge (MLS) tax cliffs, negative take-home dead zones, break-even gross recovery income, and private cover break-even cost; (2) distance to the next marginal tax bracket jump and effective marginal rate; and (3) Superannuation concessional cap remaining headroom and exact optimal salary sacrifice sweet spot after 15% super contributions tax. Data sources: Official ATO tables (QC 73320, QC 49961, QC 19749, QC 18123, QC 27031).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['amount'],
      properties: {
        ...SALARY_INPUT_PROPERTIES,
        mlsProximityWindow: {
          type: 'number',
          minimum: 0,
          default: DEFAULT_MLS_PROXIMITY_WINDOW,
          description: `Distance in AUD below an MLS threshold that triggers an approaching-cliff warning (defaults to ${DEFAULT_MLS_PROXIMITY_WINDOW}).`,
        },
        bracketProximityWindow: {
          type: 'number',
          minimum: 0,
          default: DEFAULT_BRACKET_PROXIMITY_WINDOW,
          description: `Distance in AUD below the next marginal tax bracket that triggers an approaching-jump warning (defaults to ${DEFAULT_BRACKET_PROXIMITY_WINDOW}).`,
        },
        targetSacrificeAmount: {
          type: 'number',
          minimum: 0,
          description:
            'Optional custom additional pre-tax salary sacrifice amount in AUD to simulate alongside the optimal sweet-spot scenario.',
        },
      },
    },
  },
  {
    name: 'calculate_tw_salary',
    title: 'ROC (Taiwan) Salary, Social Insurance & Income Tax Calculator',
    description:
      'Calculate ROC (Taiwan) 2013–2027 (ROC 102–116) monthly and annual take-home pay, Labor Insurance (with/without 1% Employment Insurance), National Health Insurance (NHI, 0–3 dependents), 2nd-Gen Supplementary NHI Premium (2.00% / 1.91% / 2.11% over 4x monthly Salary Basis), Labor Pension (6% employer + 0–6% voluntary tax-exempt contribution), Individual Income Tax (progressive brackets incl. 45% tier in 2015–2017 for residents >=183 days), and 183-day non-resident 6%/18% Tax Withheld at Source. Data sources: Official MOF, BLI, and NHIA schedules.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['amount'],
      properties: {
        amount: {
          type: 'number',
          minimum: 0,
          description:
            'Gross salary in TWD. Interpreted as monthly base salary when inputMode="monthly" (default), or annual salary when inputMode="annual".',
        },
        year: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: DEFAULT_TW_TAX_YEAR,
          description: `ROC (Taiwan) tax year from 2013 to 2027 (ROC 102–116). Defaults to "${DEFAULT_TW_TAX_YEAR}".`,
        },
        inputMode: {
          type: 'string',
          enum: [...VALID_TW_INPUT_MODES],
          default: 'monthly',
          description: 'Input pay basis: "monthly" (default) or "annual".',
        },
        guaranteedMonths: {
          type: 'number',
          minimum: 1,
          maximum: 36,
          default: 12,
          description: 'Guaranteed pay months per year (e.g. 12, 13, 14). Defaults to 12.',
        },
        extraBonus: {
          type: 'number',
          minimum: 0,
          default: 0,
          description:
            'Additional non-guaranteed annual bonus in TWD (combined with guaranteed bonus for 2.11% Supplementary NHI over 4x monthly Salary Basis).',
        },
        residency: {
          type: 'string',
          enum: [...VALID_TW_RESIDENCIES],
          default: 'resident',
          description:
            'Tax residency status: "resident" (>=183 days, progressive 5%–40% tax) or "nonResident" / "non_resident" (<183 days, 6%/18% withholding at 1.5x Minimum Wage).',
        },
        filingStatus: {
          type: 'string',
          enum: [...VALID_TW_FILING_STATUSES],
          default: 'single',
          description: 'Resident Individual Income Tax filing status: "single" (default) or "married".',
        },
        includeEmploymentInsurance: {
          type: 'boolean',
          default: true,
          description: 'Include 1% Employment Insurance with Labor Insurance (defaults to true).',
        },
        laborPensionEligible: {
          type: 'boolean',
          description:
            'Labor Pension eligibility (defaults to true for residents and false for non-residents).',
        },
        voluntaryPensionRate: {
          type: 'number',
          minimum: 0,
          maximum: 0.06,
          default: 0,
          description:
            'Employee voluntary Labor Pension contribution rate as a decimal from 0 to 0.06 (0%–6%, tax-exempt for eligible residents).',
        },
        nhiDependents: {
          type: 'integer',
          minimum: 0,
          maximum: 10,
          default: 0,
          description: 'Number of NHI dependents (capped at 3 per NHIA rules).',
        },
        extraDeductions: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Optional extra deductions in TWD (applicable to residents only).',
        },
      },
    },
  },
  {
    name: 'calculate_tw_inflation',
    title: 'ROC (Taiwan) CPI Inflation & Real Wage Calculator',
    description:
      'Calculate ROC (Taiwan) cross-period purchasing power equivalence ("purchasing_power" mode) or run a Nominal vs. Real Wage Check using the exact Fisher equation ("real_wage_check" mode) in TWD. Data source: Official DGBAS Consumer Price Index (CPI, base: 2021 = 100, Jan 1981 to Nov 2026).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        mode: {
          type: 'string',
          enum: [...VALID_INFLATION_MODES],
          default: 'purchasing_power',
          description:
            '"purchasing_power" converts a TWD amount between two periods; "real_wage_check" compares pastSalary vs currentSalary against cumulative DGBAS CPI inflation.',
        },
        amount: {
          type: 'number',
          minimum: 0,
          description: 'Required for mode="purchasing_power": original nominal TWD amount (>= 0).',
        },
        fromPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description:
            'Required for mode="purchasing_power": start period — year (2000 or "2000"), year-month ("2020-01"), ROC year ("89年"), or alias ("latest", "latest-year").',
        },
        toPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: 'latest',
          description:
            'Optional for mode="purchasing_power": end period (defaults to "latest", i.e. 2026-11).',
        },
        pastSalary: {
          type: 'number',
          exclusiveMinimum: 0,
          description: 'Required for mode="real_wage_check": past nominal salary in TWD (> 0).',
        },
        currentSalary: {
          type: 'number',
          minimum: 0,
          description: 'Required for mode="real_wage_check": current nominal salary in TWD (>= 0).',
        },
        pastPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description: 'Required for mode="real_wage_check": past salary period.',
        },
        currentPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: 'latest',
          description: 'Optional for mode="real_wage_check": current salary period (defaults to "latest").',
        },
        autoSwap: {
          type: 'boolean',
          default: false,
          description: 'Automatically swap start and end periods chronologically if start > end.',
        },
      },
    },
  },
  {
    name: 'calculate_tw_tax_allocation',
    title: 'ROC (Taiwan) Central Government Budget Tax Allocation Calculator',
    description:
      'Split an individual taxpayer\'s annual ROC (Taiwan) Individual Income Tax across all 9 official Central Government General Budget expenditure functions (2001–2027 / ROC 90–116) at annual, monthly, weekly, and daily granularity with zero rounding drift via Largest Remainder Method. Provide either totalTaxAmount directly OR annualSalary to compute income tax via calculateTwSalary first. Data source: DGBAS Central Government General Budget.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        totalTaxAmount: {
          type: 'number',
          minimum: 0,
          description:
            'Direct annual Individual Income Tax in TWD (>= 0). Provide either totalTaxAmount or annualSalary.',
        },
        annualSalary: {
          type: 'number',
          minimum: 0,
          description:
            'Optional gross annual salary in TWD (>= 0). When provided instead of totalTaxAmount, Individual Income Tax is computed via calculateTwSalary before allocation.',
        },
        year: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: LATEST_TW_BUDGET_YEAR,
          description: `Central Government General Budget fiscal year (2001–2027 or ROC 90–116, or "latest"). Defaults to "${LATEST_TW_BUDGET_YEAR}".`,
        },
        taxYear: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: DEFAULT_TW_TAX_YEAR,
          description:
            'Tax year ("2026" or "2027") used to compute income tax when annualSalary is provided.',
        },
        residency: {
          type: 'string',
          enum: [...VALID_TW_RESIDENCIES],
          default: 'resident',
          description: 'Tax residency status (only used when annualSalary is provided).',
        },
        filingStatus: {
          type: 'string',
          enum: [...VALID_TW_FILING_STATUSES],
          default: 'single',
          description: 'Filing status (only used when annualSalary is provided).',
        },
        voluntaryPensionRate: {
          type: 'number',
          minimum: 0,
          maximum: 0.06,
          default: 0,
          description: 'Voluntary Labor Pension rate 0–0.06 (only used when annualSalary is provided).',
        },
        extraDeductions: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Extra deductions in TWD (only used when annualSalary is provided).',
        },
        daysPerYear: {
          type: 'number',
          exclusiveMinimum: 0,
          default: 365,
          description: 'Divisor used for daily tax allocation figures (defaults to 365).',
        },
      },
    },
  },
  {
    name: 'calculate_tw_income_percentile',
    title: 'ROC (Taiwan) Employee Earnings Percentile Calculator',
    description:
      'Map gross annual total earnings in TWD to a national percentile rank among ROC (Taiwan) industrial and services employees ("all" or "domesticFullTime" cohort), including Top X% rank, official DGBAS 2025 (ROC 114) median/mean comparisons, official deciles/quartiles, and P10–P99 milestones. Data source: DGBAS 2025 (ROC 114) Industrial and Services Employees Annual Total Earnings Distribution.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['annualIncome'],
      properties: {
        annualIncome: {
          type: 'number',
          minimum: 0,
          description: 'Gross annual total earnings in TWD (>= 0).',
        },
        basis: {
          type: 'string',
          enum: [...VALID_TW_INCOME_BASES],
          default: TW_INCOME_BASIS.ALL,
          description:
            'Comparison cohort: "all" (all industrial & services employees) or "domesticFullTime" (domestic full-time employees).',
        },
        includeDistributionCurve: {
          type: 'boolean',
          default: false,
          description:
            'Set true to include the 60-point normalized distribution curve array (omitted by default).',
        },
      },
    },
  },
  {
    name: 'get_tw_tax_rates',
    title: 'ROC (Taiwan) Historical Tax Rates & Social Insurance Schedules',
    description:
      'Retrieve ROC (Taiwan) Individual Income Tax progressive brackets, exemptions, and deductions for any year from 1990 to 2027 (ROC 79–116), 183-day non-resident salary withholding thresholds & rates (1990–2027), and 2013–2027 (ROC 102–116) Labor Insurance, National Health Insurance (including Supplementary Premium), and Labor Pension statutory rates and caps (null for 1990–2012). Data sources: Official MOF, BLI, and NHIA schedules.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        year: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: LATEST_HISTORICAL_TW_TAX_YEAR,
          description: `Tax year from 1990 to 2027 (or ROC 79–116, or "latest"). Defaults to "${LATEST_HISTORICAL_TW_TAX_YEAR}".`,
        },
        includeNonResidentHistory: {
          type: 'boolean',
          default: false,
          description:
            'Set true to include the full 19-row historical non-resident 1.5x Minimum Wage withholding table (pre-2009 to 2027).',
        },
      },
    },
  },
  {
    name: 'calculate_hk_salary',
    title: 'Hong Kong Salaries Tax, MPF & Tax Cliff Radar Calculator',
    description:
      'Calculate Hong Kong 1989/90–2026/27 take-home pay, dual-track Salaries Tax (lower of Schedule 2 Progressive Rates and Schedule 1 Standard / Two-tiered Standard Rates 15%/16% above $5M), Schedule 43 historical one-off tax reduction, Hong Kong Employment vs. Non-Hong Kong Employment (60-day visit exemption & days-in-HK time-apportionment), Mandatory Provident Fund (MPF asymmetric $7,100 lower threshold, payout-month $30,000 cap for 13th month pay / bonus, and 13-month expat exemption), Schedule 4 allowances, Schedule 3A–3G concessionary deductions, and Hong Kong Tax Cliff Radar. Data sources: Official IRD (Cap. 112) & MPFA.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['amount'],
      properties: {
        amount: {
          type: 'number',
          minimum: 0,
          description:
            'Gross salary in HKD. Interpreted as annual salary when inputMode="annual" (default), or fixed monthly salary when inputMode="monthly".',
        },
        taxYear: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: DEFAULT_HK_TAX_YEAR,
          description: `Hong Kong Year of Assessment from ${HK_CALC_SUPPORTED_YEARS[0]} to ${DEFAULT_HK_TAX_YEAR} (or "latest"). Defaults to "${DEFAULT_HK_TAX_YEAR}".`,
        },
        inputMode: {
          type: 'string',
          enum: [...VALID_HK_INPUT_MODES],
          default: 'annual',
          description: 'Input pay basis: "annual" (default) or "monthly".',
        },
        employmentMode: {
          type: 'string',
          enum: [...VALID_HK_EMPLOYMENT_MODES],
          default: 'hkEmployment',
          description:
            'Employment location: "hkEmployment" (default) or "nonHkEmployment" / "non_hk_employment" (enables 60-day visit exemption & days-in-HK time-apportionment).',
        },
        daysInHk: {
          type: 'integer',
          minimum: 0,
          maximum: 366,
          default: 365,
          description:
            'Days spent in Hong Kong during the Year of Assessment (used when employmentMode="nonHkEmployment"; <= 60 triggers full Salaries Tax exemption).',
        },
        daysInYear: {
          type: 'integer',
          minimum: 365,
          maximum: 366,
          default: 365,
          description: 'Calendar days in the Year of Assessment (365 or 366 for leap years).',
        },
        doublePayMonths: {
          type: 'number',
          minimum: 0,
          maximum: 24,
          default: 0,
          description:
            'Additional guaranteed pay months (e.g. 1 for 13th month / double pay; assessed in payout month under the single-month $30,000 MPF cap).',
        },
        bonus: {
          type: 'number',
          minimum: 0,
          default: 0,
          description:
            'Additional discretionary annual bonus in HKD (included in payout month Relevant Income for MPF cap).',
        },
        mpfExempt: {
          type: 'boolean',
          default: false,
          description:
            'Set true if exempt from statutory MPF (e.g. expat on 13-month exemption or overseas retirement scheme).',
        },
        isMarried: {
          type: 'boolean',
          default: false,
          description: 'Set true to apply Married Person\'s Allowance instead of Basic Allowance.',
        },
        singleParent: {
          type: 'boolean',
          default: false,
          description: 'Set true to claim Single Parent Allowance (requires unmarried & childrenCount >= 1).',
        },
        childrenCount: {
          type: 'integer',
          minimum: 0,
          maximum: 9,
          default: 0,
          description: 'Number of qualifying children for Child Allowance (capped at 9).',
        },
        newbornChildrenCount: {
          type: 'integer',
          minimum: 0,
          maximum: 9,
          default: 0,
          description:
            'Number of qualifying newborn children eligible for Additional Child Allowance (birth year in 2007/08–2025/26; first 2 years from 2026/27).',
        },
        parents60PlusCount: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          default: 0,
          description: 'Number of dependent parents/grandparents aged 60 or above.',
        },
        parents60PlusResidingCount: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          default: 0,
          description: 'Number of those aged 60+ parents/grandparents residing continuously with the taxpayer.',
        },
        parents55to59Count: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          default: 0,
          description: 'Number of dependent parents/grandparents aged 55–59.',
        },
        parents55to59ResidingCount: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          default: 0,
          description: 'Number of those aged 55–59 parents/grandparents residing continuously with the taxpayer.',
        },
        dependentSiblingsCount: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          default: 0,
          description: 'Number of dependent brothers or sisters.',
        },
        disabledDependantsCount: {
          type: 'integer',
          minimum: 0,
          maximum: 12,
          default: 0,
          description: 'Number of qualifying disabled dependants.',
        },
        personalDisability: {
          type: 'boolean',
          default: false,
          description: 'Set true if eligible for Personal Disability Allowance.',
        },
        vhis: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Qualifying Voluntary Health Insurance Scheme (VHIS) premiums in HKD (Schedule 3E).',
        },
        vhisInsuredCount: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          default: 1,
          description: 'Number of insured persons under VHIS ($8,000 cap per insured person).',
        },
        qdap: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Qualifying Deferred Annuity Policy (QDAP) premiums in HKD (shares $60,000 combined cap with TVC).',
        },
        tvc: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Tax Deductible MPF Voluntary Contributions (TVC) in HKD (shares $60,000 combined cap with QDAP).',
        },
        homeLoanInterest: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Home Loan Interest (HLI) deduction in HKD (Schedule 3D; mutually exclusive with domesticRent).',
        },
        domesticRent: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Deduction for Domestic Rents in HKD (Schedule 3G; mutually exclusive with homeLoanInterest).',
        },
        hasQualifyingNewbornForHousing: {
          type: 'boolean',
          default: false,
          description:
            'Set true if eligible for the additional $20,000 housing deduction ceiling (HLI / Domestic Rent) for residing with a qualifying newborn child.',
        },
        elderlyResidentialCare: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Elderly Residential Care Expenses in HKD (Schedule 3C; $110,000 cap per parent in 2026/27).',
        },
        elderlyCareParentsCount: {
          type: 'integer',
          minimum: 1,
          maximum: 8,
          default: 1,
          description: 'Number of qualifying parents/grandparents for Elderly Residential Care Expenses.',
        },
        selfEducation: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Expenses of Self-Education in HKD (Schedule 3A; $100,000 cap).',
        },
        assistedReproductiveService: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Qualifying Assisted Reproductive Service Expenses in HKD (2024/25+, $100,000 cap).',
        },
        charitableDonations: {
          type: 'number',
          minimum: 0,
          default: 0,
          description: 'Approved Charitable Donations in HKD (>= $100, capped at 35% of assessable income).',
        },
      },
    },
  },
  {
    name: 'calculate_hk_inflation',
    title: 'Hong Kong CPI Inflation & Real Wage Calculator',
    description:
      'Calculate Hong Kong cross-period purchasing power equivalence ("purchasing_power" mode) or run a Nominal vs. Real Wage Check ("real_wage_check" mode) in HKD using Composite CPI (1981–2025 annual, 1980-10 to 2026-11 monthly) or CPI(A) / CPI(B) / CPI(C) sub-series (1975–2025 annual, 1974-07 to 2026-11 monthly). Data source: Official C&SD Table 510-60001 (Base: Oct 2019 – Sep 2020 = 100).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        mode: {
          type: 'string',
          enum: [...VALID_INFLATION_MODES],
          default: 'purchasing_power',
          description:
            '"purchasing_power" converts an HKD amount between two periods; "real_wage_check" compares pastSalary vs currentSalary against cumulative C&SD CPI inflation.',
        },
        series: {
          type: 'string',
          enum: [...VALID_HK_CPI_SERIES],
          default: 'composite',
          description: 'CPI series: "composite" (default Composite CPI), "A" (CPI(A)), "B" (CPI(B)), or "C" (CPI(C)).',
        },
        amount: {
          type: 'number',
          minimum: 0,
          description: 'Required for mode="purchasing_power": original nominal HKD amount (>= 0).',
        },
        fromPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description:
            'Required for mode="purchasing_power": start period — year (2015 or "2015"), year-month ("2020-01"), or alias ("latest", "latest-year").',
        },
        toPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: 'latest',
          description:
            'Optional for mode="purchasing_power": end period (defaults to "latest", i.e. 2026-11).',
        },
        pastSalary: {
          type: 'number',
          exclusiveMinimum: 0,
          description: 'Required for mode="real_wage_check": past nominal salary in HKD (> 0).',
        },
        currentSalary: {
          type: 'number',
          minimum: 0,
          description: 'Required for mode="real_wage_check": current nominal salary in HKD (>= 0).',
        },
        pastPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description: 'Required for mode="real_wage_check": past salary period.',
        },
        currentPeriod: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: 'latest',
          description: 'Optional for mode="real_wage_check": current salary period (defaults to "latest").',
        },
      },
    },
  },
  {
    name: 'calculate_hk_tax_allocation',
    title: 'Hong Kong Government Budget Tax Allocation Calculator',
    description:
      'Split an individual\'s annual Hong Kong Salaries Tax across all 10 statutory Policy Area Groups (Education, Social Welfare, Health / 衞生, Security, Infrastructure, Environment and Food, Economic, Housing, Community and External Affairs, Support) across 8 fiscal years: 2024-25 to 2026-27 (HKSAR Budget Appendix B, 4 scopes: totalPublic, totalGovernment, recurrentPublic, recurrentGovernment) and 2015-16, 2020-21 to 2023-24 (C&SD Hong Kong Statistics Annual 2026 Table 10.5(A), totalPublic only with automatic safe fallback). Provide either totalTaxAmount directly OR annualSalary to compute Salaries Tax via calculateHkSalary first.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        totalTaxAmount: {
          type: 'number',
          minimum: 0,
          description:
            'Direct annual Hong Kong Salaries Tax in HKD (>= 0). Provide either totalTaxAmount or annualSalary.',
        },
        annualSalary: {
          type: 'number',
          minimum: 0,
          description:
            'Optional gross annual salary in HKD (>= 0). When provided instead of totalTaxAmount, Salaries Tax is computed via calculateHkSalary before allocation.',
        },
        year: {
          type: 'string',
          enum: [...HK_BUDGET_YEARS, 'latest'],
          default: DEFAULT_HK_BUDGET_YEAR,
          description: `Hong Kong fiscal year (${HK_BUDGET_YEARS.join(', ')}, or "latest"). Defaults to "${DEFAULT_HK_BUDGET_YEAR}".`,
        },
        scope: {
          type: 'string',
          enum: [...VALID_HK_BUDGET_SCOPES],
          default: DEFAULT_HK_BUDGET_SCOPE,
          description:
            'Expenditure basis: "totalPublic" (default, $904,724M in 2026-27), "totalGovernment", "recurrentPublic", or "recurrentGovernment". Historical years (2023-24 and earlier) safely fall back to "totalPublic".',
        },
        taxYear: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          description:
            'Optional Salaries Tax Year of Assessment (only used when annualSalary is provided; defaults to the matching budget year, e.g. "2026/27").',
        },
        employmentMode: {
          type: 'string',
          enum: [...VALID_HK_EMPLOYMENT_MODES],
          default: 'hkEmployment',
          description: 'Employment location (only used when annualSalary is provided).',
        },
        daysInHk: {
          type: 'integer',
          minimum: 0,
          maximum: 366,
          default: 365,
          description: 'Days in Hong Kong (only used when annualSalary is provided and employmentMode="nonHkEmployment").',
        },
        isMarried: {
          type: 'boolean',
          default: false,
          description: 'Apply Married Person\'s Allowance (only used when annualSalary is provided).',
        },
        mpfExempt: {
          type: 'boolean',
          default: false,
          description: 'MPF exemption flag (only used when annualSalary is provided).',
        },
        daysPerYear: {
          type: 'number',
          exclusiveMinimum: 0,
          default: 365,
          description: 'Divisor used for daily tax allocation figures (defaults to 365).',
        },
      },
    },
  },
  {
    name: 'calculate_hk_income_percentile',
    title: 'Hong Kong Employed Persons Earnings Percentile Calculator',
    description:
      'Map monthly or annual employment earnings in HKD to a Hong Kong percentile rank among employed persons ("exclFdh" excluding foreign domestic helpers, default, Table 210-06318A; or "all" all employed persons, Table 210-06318), including Top X% rank, P10–P99 milestones, median ratio, and official 2025 AEHS Table 220-23011 P25/P50/P75 & annualized median calibration anchors. Data source: Official C&SD GHS (2026 Q1) & AEHS (2025).',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['amount'],
      properties: {
        amount: {
          type: 'number',
          minimum: 0,
          description:
            'Employment earnings in HKD (>= 0; excluding CNY bonus/double pay, before MPF). Interpreted as monthly earnings when inputMode="monthly" (default) or annual earnings divided by 12 when inputMode="annual".',
        },
        inputMode: {
          type: 'string',
          enum: [...VALID_HK_INPUT_MODES],
          default: 'monthly',
          description: 'Input earnings basis: "monthly" (default, native C&SD GHS basis) or "annual" (converted via annual / 12).',
        },
        cohort: {
          type: 'string',
          enum: [...VALID_HK_INCOME_COHORTS],
          default: HK_INCOME_COHORT.EXCL_FDH,
          description:
            'Comparison population of employed persons: "exclFdh" (excluding foreign domestic helpers, default, Table 210-06318A) or "all" (all employed persons, Table 210-06318).',
        },
        period: {
          type: 'string',
          default: HK_INCOME_METADATA.defaultPeriod,
          description:
            'C&SD GHS quarter (e.g. "2026 Q1", "2025 Q1", or "latest"). Defaults to "2026 Q1".',
        },
        sex: {
          type: 'string',
          enum: [...VALID_HK_INCOME_SEXES],
          default: HK_INCOME_SEX.BOTH,
          description: 'Demographic filter: "both" (default), "male", or "female".',
        },
      },
    },
  },
  {
    name: 'get_hk_tax_rates',
    title: 'Hong Kong Historical Salaries Tax Schedules & MPF Limits',
    description:
      'Retrieve Hong Kong statutory Cap. 112 Inland Revenue Ordinance schedules for any Year of Assessment from 1947/48 to 2026/27 (80 years): Schedule 1 Standard / Two-tiered Standard Rates (15%/16% above $5M from 2024/25), Schedule 2 Progressive Brackets, Schedule 4 Allowances (1989/90–2026/27), Schedules 3A–3G Concessionary Deduction caps (1996/97–2026/27), Schedule 43 One-off Tax Reductions, and MPFA Employee (EE) & Self-Employed Person (SEP) Relevant Income limits across all 6 statutory phases since 2000-12-01. Data sources: Official IRD (Cap. 112) & MPFA.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        year: {
          oneOf: [{ type: 'string' }, { type: 'integer' }],
          default: DEFAULT_HK_TAX_YEAR,
          description: `Hong Kong Year of Assessment from ${HK_HISTORICAL_TAX_YEARS[0]} to ${DEFAULT_HK_TAX_YEAR} (or "latest"). Defaults to "${DEFAULT_HK_TAX_YEAR}".`,
        },
        includeMpfHistory: {
          type: 'boolean',
          default: true,
          description:
            'Include all 6 MPFA Employee (EE) and Self-Employed Person (SEP) Relevant Income limit phases since 2000-12-01 (defaults to true).',
        },
        includeTaxReductionHistory: {
          type: 'boolean',
          default: false,
          description:
            'Set true to include the full Schedule 43 historical one-off tax reduction table (defaults to false).',
        },
      },
    },
  },
]);

class ToolInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ToolInputError';
  }
}

function assertObject(value, label = 'arguments') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ToolInputError(`${label} must be a JSON object.`);
  }
  return value;
}

function assertFiniteNumber(value, fieldName, { min = -Infinity, max = Infinity, exclusiveMin } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ToolInputError(`${fieldName} must be a finite number.`);
  }
  if (exclusiveMin !== undefined && value <= exclusiveMin) {
    throw new ToolInputError(`${fieldName} must be greater than ${exclusiveMin}.`);
  }
  if (value < min) {
    throw new ToolInputError(`${fieldName} must be >= ${min}.`);
  }
  if (value > max) {
    throw new ToolInputError(`${fieldName} must be <= ${max}.`);
  }
  return value;
}

function validateSalaryInput(args) {
  const obj = assertObject(args);
  assertFiniteNumber(obj.amount, 'amount', { min: 0 });

  if (obj.financialYear !== undefined && !CALCULATOR_FINANCIAL_YEARS.includes(obj.financialYear)) {
    throw new ToolInputError(
      `Unsupported financialYear "${obj.financialYear}". Supported: ${CALCULATOR_FINANCIAL_YEARS.join(', ')}.`
    );
  }
  if (obj.mode !== undefined && !VALID_SALARY_MODES.includes(obj.mode)) {
    throw new ToolInputError(`Unsupported mode "${obj.mode}". Expected "annual" or "hourly".`);
  }
  if (obj.residency !== undefined && !VALID_RESIDENCIES.includes(obj.residency)) {
    throw new ToolInputError(
      `Unsupported residency "${obj.residency}". Expected one of: ${VALID_RESIDENCIES.join(', ')}.`
    );
  }
  if (obj.hoursPerWeek !== undefined) {
    assertFiniteNumber(obj.hoursPerWeek, 'hoursPerWeek', { min: 0, max: 168 });
  }
  if (obj.salarySacrifice !== undefined) {
    assertFiniteNumber(obj.salarySacrifice, 'salarySacrifice', { min: 0 });
  }
  if (obj.deductions !== undefined) {
    assertFiniteNumber(obj.deductions, 'deductions', { min: 0 });
  }
  if (obj.dependentsCount !== undefined) {
    const dep = assertFiniteNumber(obj.dependentsCount, 'dependentsCount', { min: 0 });
    if (!Number.isInteger(dep)) {
      throw new ToolInputError('dependentsCount must be an integer.');
    }
  }
  if (obj.customSuperRate !== undefined) {
    assertFiniteNumber(obj.customSuperRate, 'customSuperRate', { min: 0, max: 1 });
  }

  return {
    amount: obj.amount,
    financialYear: obj.financialYear ?? DEFAULT_FINANCIAL_YEAR,
    mode: obj.mode ?? 'annual',
    hoursPerWeek: obj.hoursPerWeek,
    casualLoading: Boolean(obj.casualLoading),
    includesSuper: Boolean(obj.includesSuper),
    residency: obj.residency ?? 'resident',
    medicareExempt: Boolean(obj.medicareExempt),
    sapto: Boolean(obj.sapto),
    hasHelpDebt: Boolean(obj.hasHelpDebt),
    hasPrivateHospitalCover:
      obj.hasPrivateHospitalCover === undefined ? true : Boolean(obj.hasPrivateHospitalCover),
    isFamily: Boolean(obj.isFamily),
    dependentsCount: obj.dependentsCount ?? 0,
    salarySacrifice: obj.salarySacrifice ?? 0,
    maximiseConcessionalSuper: Boolean(obj.maximiseConcessionalSuper),
    noSuperGuarantee: Boolean(obj.noSuperGuarantee),
    customSuperRate: obj.customSuperRate,
    deductions: obj.deductions ?? 0,
  };
}

function executeCalculateAuSalary(args) {
  const input = validateSalaryInput(args);
  const result = calculateAuSalary(input);
  return {
    ...result,
    currency: 'AUD',
    sources: ATO_SOURCES,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateAuInflation(args) {
  const obj = assertObject(args);
  const mode = obj.mode ?? 'purchasing_power';

  if (!VALID_INFLATION_MODES.includes(mode)) {
    throw new ToolInputError(
      `Unsupported mode "${mode}". Expected "purchasing_power" or "real_wage_check".`
    );
  }

  if (mode === 'real_wage_check') {
    assertFiniteNumber(obj.pastSalary, 'pastSalary', { exclusiveMin: 0 });
    assertFiniteNumber(obj.currentSalary, 'currentSalary', { min: 0 });
    if (obj.pastPeriod === undefined || obj.pastPeriod === null || obj.pastPeriod === '') {
      throw new ToolInputError('pastPeriod is required when mode="real_wage_check".');
    }
    const result = compareNominalVsRealSalary({
      pastSalary: obj.pastSalary,
      currentSalary: obj.currentSalary,
      pastPeriod: obj.pastPeriod,
      currentPeriod: obj.currentPeriod ?? AU_CPI_METADATA.latestQuarter,
    });
    return {
      mode,
      currency: 'AUD',
      ...result,
      disclaimer: GENERAL_DISCLAIMER,
    };
  }

  assertFiniteNumber(obj.amount, 'amount', { min: 0 });
  if (obj.fromPeriod === undefined || obj.fromPeriod === null || obj.fromPeriod === '') {
    throw new ToolInputError('fromPeriod is required when mode="purchasing_power".');
  }
  const result = calculatePurchasingPower({
    amount: obj.amount,
    fromPeriod: obj.fromPeriod,
    toPeriod: obj.toPeriod ?? AU_CPI_METADATA.latestQuarter,
  });
  return {
    mode,
    currency: 'AUD',
    ...result,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateAuTaxAllocation(args) {
  const obj = assertObject(args);
  const hasDirectTax = obj.totalTaxAmount !== undefined && obj.totalTaxAmount !== null;
  const hasSalary = obj.annualSalary !== undefined && obj.annualSalary !== null;

  if (!hasDirectTax && !hasSalary) {
    throw new ToolInputError('Provide either totalTaxAmount or annualSalary.');
  }
  if (hasDirectTax && hasSalary) {
    throw new ToolInputError('Provide either totalTaxAmount or annualSalary, not both.');
  }

  const options = {
    includeMedicareLevy: Boolean(obj.includeMedicareLevy),
    includeMedicareLevySurcharge: Boolean(obj.includeMedicareLevySurcharge),
  };
  if (obj.daysPerYear !== undefined) {
    options.daysPerYear = assertFiniteNumber(obj.daysPerYear, 'daysPerYear', { exclusiveMin: 0 });
  }

  let result;
  if (hasSalary) {
    assertFiniteNumber(obj.annualSalary, 'annualSalary', { min: 0 });
    if (obj.financialYear !== undefined && !CALCULATOR_FINANCIAL_YEARS.includes(obj.financialYear)) {
      throw new ToolInputError(
        `Unsupported financialYear "${obj.financialYear}". Supported: ${CALCULATOR_FINANCIAL_YEARS.join(', ')}.`
      );
    }
    if (obj.residency !== undefined && !VALID_RESIDENCIES.includes(obj.residency)) {
      throw new ToolInputError(
        `Unsupported residency "${obj.residency}". Expected one of: ${VALID_RESIDENCIES.join(', ')}.`
      );
    }
    if (obj.salarySacrifice !== undefined) {
      assertFiniteNumber(obj.salarySacrifice, 'salarySacrifice', { min: 0 });
    }
    if (obj.deductions !== undefined) {
      assertFiniteNumber(obj.deductions, 'deductions', { min: 0 });
    }

    result = calculateTaxAllocationFromSalary(
      {
        amount: obj.annualSalary,
        financialYear: obj.financialYear ?? DEFAULT_FINANCIAL_YEAR,
        residency: obj.residency ?? 'resident',
        hasPrivateHospitalCover:
          obj.hasPrivateHospitalCover === undefined ? true : Boolean(obj.hasPrivateHospitalCover),
        medicareExempt: Boolean(obj.medicareExempt),
        salarySacrifice: obj.salarySacrifice ?? 0,
        deductions: obj.deductions ?? 0,
      },
      options
    );
  } else {
    assertFiniteNumber(obj.totalTaxAmount, 'totalTaxAmount', { min: 0 });
    result = calculateTaxAllocation(obj.totalTaxAmount, options);
  }

  return {
    ...result,
    currency: 'AUD',
    budgetSource: AU_BUDGET_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateAuIncomePercentile(args) {
  const obj = assertObject(args);
  assertFiniteNumber(obj.annualIncome, 'annualIncome', { min: 0 });

  const cohort = obj.cohort ?? INCOME_COHORTS.ALL;
  if (!VALID_COHORTS.includes(cohort)) {
    throw new ToolInputError(
      `Unsupported cohort "${cohort}". Expected one of: ${VALID_COHORTS.join(', ')}.`
    );
  }

  const fullResult = calculateIncomePercentile(obj.annualIncome, { cohort });
  const includeCurve = Boolean(obj.includeDistributionCurve);

  if (includeCurve) {
    return {
      ...fullResult,
      currency: 'AUD',
      disclaimer: GENERAL_DISCLAIMER,
    };
  }

  const { distributionCurve: _omitted, ...compactResult } = fullResult;
  return {
    ...compactResult,
    currency: 'AUD',
    source: AU_INCOME_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeAnalyzeAuTaxInsights(args) {
  const obj = assertObject(args);
  const salaryInput = validateSalaryInput(obj);

  const options = {};
  if (obj.mlsProximityWindow !== undefined) {
    options.mlsProximityWindow = assertFiniteNumber(obj.mlsProximityWindow, 'mlsProximityWindow', {
      min: 0,
    });
  }
  if (obj.bracketProximityWindow !== undefined) {
    options.bracketProximityWindow = assertFiniteNumber(
      obj.bracketProximityWindow,
      'bracketProximityWindow',
      { min: 0 }
    );
  }
  if (obj.targetSacrificeAmount !== undefined) {
    options.targetSacrificeAmount = assertFiniteNumber(
      obj.targetSacrificeAmount,
      'targetSacrificeAmount',
      { min: 0 }
    );
  }

  const result = analyzeTaxInsights(salaryInput, null, options);
  return {
    ...result,
    currency: 'AUD',
    sources: {
      residentTaxRates: ATO_SOURCES.residentTaxRates,
      medicareLevySurcharge: ATO_SOURCES.medicareLevySurcharge,
      concessionalContributionsCap: ATO_SOURCES.concessionalContributionsCap,
      superGuarantee: ATO_SOURCES.superGuarantee,
      medicareLevyReduction: ATO_SOURCES.medicareLevyReduction,
    },
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateTwSalary(args) {
  const obj = assertObject(args);
  assertFiniteNumber(obj.amount, 'amount', { min: 0 });

  const year = obj.year === undefined ? DEFAULT_TW_TAX_YEAR : normalizeTwTaxYear(obj.year);
  if (!SUPPORTED_TW_TAX_YEARS.includes(year)) {
    throw new ToolInputError(
      `Unsupported ROC (Taiwan) tax year "${obj.year}". Supported: ${SUPPORTED_TW_TAX_YEARS.join(', ')} (or ROC 115, 116).`
    );
  }

  const inputMode = obj.inputMode ?? 'monthly';
  if (!VALID_TW_INPUT_MODES.includes(inputMode)) {
    throw new ToolInputError(
      `Unsupported inputMode "${inputMode}". Expected "monthly" or "annual".`
    );
  }

  const residency = obj.residency ?? 'resident';
  if (!VALID_TW_RESIDENCIES.includes(residency)) {
    throw new ToolInputError(
      `Unsupported residency "${residency}". Expected one of: ${VALID_TW_RESIDENCIES.join(', ')}.`
    );
  }

  const filingStatus = obj.filingStatus ?? 'single';
  if (!VALID_TW_FILING_STATUSES.includes(filingStatus)) {
    throw new ToolInputError(
      `Unsupported filingStatus "${filingStatus}". Expected "single" or "married".`
    );
  }

  if (obj.guaranteedMonths !== undefined) {
    assertFiniteNumber(obj.guaranteedMonths, 'guaranteedMonths', { min: 1, max: 36 });
  }
  if (obj.extraBonus !== undefined) {
    assertFiniteNumber(obj.extraBonus, 'extraBonus', { min: 0 });
  }
  if (obj.voluntaryPensionRate !== undefined) {
    assertFiniteNumber(obj.voluntaryPensionRate, 'voluntaryPensionRate', { min: 0, max: 0.06 });
  }
  if (obj.nhiDependents !== undefined) {
    const dep = assertFiniteNumber(obj.nhiDependents, 'nhiDependents', { min: 0, max: 10 });
    if (!Number.isInteger(dep)) {
      throw new ToolInputError('nhiDependents must be an integer.');
    }
  }
  if (obj.extraDeductions !== undefined) {
    assertFiniteNumber(obj.extraDeductions, 'extraDeductions', { min: 0 });
  }

  const result = calculateTwSalary({
    amount: obj.amount,
    year,
    inputMode,
    guaranteedMonths: obj.guaranteedMonths ?? 12,
    extraBonus: obj.extraBonus ?? 0,
    residency,
    filingStatus,
    includeEmploymentInsurance:
      obj.includeEmploymentInsurance === undefined ? true : Boolean(obj.includeEmploymentInsurance),
    laborPensionEligible:
      obj.laborPensionEligible === undefined ? undefined : Boolean(obj.laborPensionEligible),
    voluntaryPensionRate: obj.voluntaryPensionRate ?? 0,
    nhiDependents: obj.nhiDependents ?? 0,
    extraDeductions: obj.extraDeductions ?? 0,
  });

  return {
    ...result,
    currency: 'TWD',
    sources: TW_SOURCES,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateTwInflation(args) {
  const obj = assertObject(args);
  const mode = obj.mode ?? 'purchasing_power';

  if (!VALID_INFLATION_MODES.includes(mode)) {
    throw new ToolInputError(
      `Unsupported mode "${mode}". Expected "purchasing_power" or "real_wage_check".`
    );
  }

  if (mode === 'real_wage_check') {
    assertFiniteNumber(obj.pastSalary, 'pastSalary', { exclusiveMin: 0 });
    assertFiniteNumber(obj.currentSalary, 'currentSalary', { min: 0 });
    if (obj.pastPeriod === undefined || obj.pastPeriod === null || obj.pastPeriod === '') {
      throw new ToolInputError('pastPeriod is required when mode="real_wage_check".');
    }
    const result = compareTwNominalVsRealSalary({
      pastSalary: obj.pastSalary,
      currentSalary: obj.currentSalary,
      pastPeriod: obj.pastPeriod,
      currentPeriod: obj.currentPeriod ?? TW_CPI_METADATA.latestMonth,
      autoSwap: Boolean(obj.autoSwap),
    });
    return {
      mode,
      currency: 'TWD',
      ...result,
      disclaimer: GENERAL_DISCLAIMER,
    };
  }

  assertFiniteNumber(obj.amount, 'amount', { min: 0 });
  if (obj.fromPeriod === undefined || obj.fromPeriod === null || obj.fromPeriod === '') {
    throw new ToolInputError('fromPeriod is required when mode="purchasing_power".');
  }
  const result = calculateTwPurchasingPower({
    amount: obj.amount,
    fromPeriod: obj.fromPeriod,
    toPeriod: obj.toPeriod ?? TW_CPI_METADATA.latestMonth,
    autoSwap: Boolean(obj.autoSwap),
  });
  return {
    mode,
    currency: 'TWD',
    ...result,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateTwTaxAllocation(args) {
  const obj = assertObject(args);
  const hasDirectTax = obj.totalTaxAmount !== undefined && obj.totalTaxAmount !== null;
  const hasSalary = obj.annualSalary !== undefined && obj.annualSalary !== null;

  if (!hasDirectTax && !hasSalary) {
    throw new ToolInputError('Provide either totalTaxAmount or annualSalary.');
  }
  if (hasDirectTax && hasSalary) {
    throw new ToolInputError('Provide either totalTaxAmount or annualSalary, not both.');
  }

  const options = {
    year: obj.year ?? LATEST_TW_BUDGET_YEAR,
  };
  if (obj.daysPerYear !== undefined) {
    options.daysPerYear = assertFiniteNumber(obj.daysPerYear, 'daysPerYear', { exclusiveMin: 0 });
  }

  let result;
  if (hasSalary) {
    assertFiniteNumber(obj.annualSalary, 'annualSalary', { min: 0 });
    const taxYear = obj.taxYear === undefined ? DEFAULT_TW_TAX_YEAR : normalizeTwTaxYear(obj.taxYear);
    if (!SUPPORTED_TW_TAX_YEARS.includes(taxYear)) {
      throw new ToolInputError(
        `Unsupported taxYear "${obj.taxYear}". Supported: ${SUPPORTED_TW_TAX_YEARS.join(', ')}.`
      );
    }
    const residency = obj.residency ?? 'resident';
    if (!VALID_TW_RESIDENCIES.includes(residency)) {
      throw new ToolInputError(
        `Unsupported residency "${residency}". Expected one of: ${VALID_TW_RESIDENCIES.join(', ')}.`
      );
    }
    const filingStatus = obj.filingStatus ?? 'single';
    if (!VALID_TW_FILING_STATUSES.includes(filingStatus)) {
      throw new ToolInputError(
        `Unsupported filingStatus "${filingStatus}". Expected "single" or "married".`
      );
    }
    if (obj.voluntaryPensionRate !== undefined) {
      assertFiniteNumber(obj.voluntaryPensionRate, 'voluntaryPensionRate', { min: 0, max: 0.06 });
    }
    if (obj.extraDeductions !== undefined) {
      assertFiniteNumber(obj.extraDeductions, 'extraDeductions', { min: 0 });
    }

    result = calculateTwTaxAllocationFromSalary(
      {
        amount: obj.annualSalary,
        inputMode: 'annual',
        year: taxYear,
        residency,
        filingStatus,
        voluntaryPensionRate: obj.voluntaryPensionRate ?? 0,
        extraDeductions: obj.extraDeductions ?? 0,
      },
      options
    );
  } else {
    assertFiniteNumber(obj.totalTaxAmount, 'totalTaxAmount', { min: 0 });
    result = calculateTwTaxAllocation(obj.totalTaxAmount, options);
  }

  return {
    ...result,
    currency: 'TWD',
    budgetSource: TW_BUDGET_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateTwIncomePercentile(args) {
  const obj = assertObject(args);
  assertFiniteNumber(obj.annualIncome, 'annualIncome', { min: 0 });

  const basis = obj.basis ?? TW_INCOME_BASIS.ALL;
  if (!VALID_TW_INCOME_BASES.includes(basis)) {
    throw new ToolInputError(
      `Unsupported basis "${basis}". Expected one of: ${VALID_TW_INCOME_BASES.join(', ')}.`
    );
  }

  const fullResult = calculateTwIncomePercentile(obj.annualIncome, basis);
  const includeCurve = Boolean(obj.includeDistributionCurve);

  if (includeCurve) {
    return {
      ...fullResult,
      currency: 'TWD',
      disclaimer: GENERAL_DISCLAIMER,
    };
  }

  const { distributionCurve: _omitted, ...compactResult } = fullResult;
  return {
    ...compactResult,
    currency: 'TWD',
    source: TW_INCOME_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeGetTwTaxRates(args) {
  const obj = assertObject(args);
  const yearKey = normalizeHistoricalTwTaxYear(obj.year ?? LATEST_HISTORICAL_TW_TAX_YEAR);
  const residentSchedule = getHistoricalTwTaxSchedule(yearKey);
  const nonResidentRule = getTwNonResWithholdingRuleForYear(residentSchedule.year);

  const socialInsurance = getTwSocialInsuranceSummary(yearKey);
  const socialInsuranceAndPension = socialInsurance
    ? {
        statutoryYear: socialInsurance.year,
        laborInsurance: {
          effectiveDate: socialInsurance.laborInsurance.effectiveDate,
          ordinaryRate: socialInsurance.laborInsurance.ordinaryRate,
          employmentInsuranceRate: socialInsurance.laborInsurance.employmentInsuranceRate,
          combinedRate: socialInsurance.laborInsurance.combinedRate,
          employeeShareRatio: socialInsurance.laborInsurance.employeeShareRatio,
          employerShareRatio: socialInsurance.laborInsurance.employerShareRatio,
          governmentShareRatio: socialInsurance.laborInsurance.governmentShareRatio,
          minInsuredSalary: socialInsurance.laborInsurance.minInsuredSalary,
          maxInsuredSalary: socialInsurance.laborInsurance.maxInsuredSalary,
          tierCount: socialInsurance.laborInsurance.tierCount,
        },
        nhi: {
          sourceYear: socialInsurance.nhi.sourceYear,
          effectiveDate: socialInsurance.nhi.effectiveDate,
          standardRate: socialInsurance.nhi.rate,
          employeeShareRatio: 0.3,
          employerShareRatio: 0.6,
          governmentShareRatio: 0.1,
          maxCountedDependents: socialInsurance.nhi.maxCountedDependents,
          minInsuredAmount: socialInsurance.nhi.minInsuredAmount,
          maxInsuredAmount: socialInsurance.nhi.maxInsuredAmount,
          tierCount: socialInsurance.nhi.tierCount,
          supplementaryRate: socialInsurance.nhi.supplementaryRate,
          supplementaryBonusMultiplier: socialInsurance.nhi.supplementaryBonusMultiplier,
          supplementarySinglePaymentCap: socialInsurance.nhi.supplementarySinglePaymentCap,
          isProvisionalFallback: socialInsurance.nhi.isProvisionalFallback,
          carriedOverFromYear: socialInsurance.nhi.carriedOverFromYear,
        },
        laborPension: {
          effectiveDate: socialInsurance.laborPension.effectiveDate,
          employerRate: socialInsurance.laborPension.employerRate,
          voluntaryRateMin: 0,
          voluntaryRateMax: socialInsurance.laborPension.voluntaryRateMax,
          annualVoluntaryCap: socialInsurance.laborPension.annualVoluntaryCap,
          minInsuredWage: socialInsurance.laborPension.minInsuredWage,
          maxMonthlyInsuredWage: socialInsurance.laborPension.maxInsuredWage,
          tierCount: socialInsurance.laborPension.tierCount,
          carriedOverFromYear: socialInsurance.laborPension.carriedOverFromYear,
        },
      }
    : null;

  const payload = {
    year: residentSchedule.year,
    rocYear: residentSchedule.rocYear,
    currency: 'TWD',
    residentIncomeTax: residentSchedule,
    nonResidentWithholding: {
      ruleId: nonResidentRule.ruleId,
      year: nonResidentRule.year,
      rocYear: nonResidentRule.rocYear,
      isFlatOnly: nonResidentRule.isFlatOnly,
      minWage: nonResidentRule.minWage,
      monthlyThreshold: nonResidentRule.monthlyThreshold,
      annualThreshold: nonResidentRule.annualThreshold,
      hasHalfTwd: nonResidentRule.hasHalfTwd,
      lowRate: nonResidentRule.lowRate,
      highRate: nonResidentRule.highRate,
    },
    socialInsurance,
    socialInsuranceAndPension,
    sources: {
      historicalIncomeTax: TW_HISTORICAL_TAX_METADATA,
      nonResidentWithholding: TW_NONRES_WITHHOLDING_HISTORY_METADATA,
      socialInsuranceAndPension: TW_SOURCES,
    },
    disclaimer: GENERAL_DISCLAIMER,
  };

  if (obj.includeNonResidentHistory) {
    payload.nonResidentHistory = TW_NONRES_WITHHOLDING_HISTORY;
  }

  return payload;
}

function assertOptionalInt(value, fieldName, { min = 0, max = Infinity } = {}) {
  if (value === undefined) return undefined;
  const n = assertFiniteNumber(value, fieldName, { min, max });
  if (!Number.isInteger(n)) {
    throw new ToolInputError(`${fieldName} must be an integer.`);
  }
  return n;
}

function assertOptionalNonNeg(value, fieldName, max = Infinity) {
  if (value === undefined) return undefined;
  return assertFiniteNumber(value, fieldName, { min: 0, max });
}

function executeCalculateHkSalary(args) {
  const obj = assertObject(args);
  assertFiniteNumber(obj.amount, 'amount', { min: 0 });

  const inputMode = obj.inputMode ?? 'annual';
  if (!VALID_HK_INPUT_MODES.includes(inputMode)) {
    throw new ToolInputError(
      `Unsupported inputMode "${inputMode}". Expected "annual" or "monthly".`
    );
  }

  const rawEmpMode = obj.employmentMode ?? 'hkEmployment';
  if (!VALID_HK_EMPLOYMENT_MODES.includes(rawEmpMode)) {
    throw new ToolInputError(
      `Unsupported employmentMode "${rawEmpMode}". Expected one of: ${VALID_HK_EMPLOYMENT_MODES.join(', ')}.`
    );
  }
  const employmentMode = normalizeHkEmploymentMode(rawEmpMode);

  const daysInHk = assertOptionalInt(obj.daysInHk, 'daysInHk', { min: 0, max: 366 });
  const daysInYear = assertOptionalInt(obj.daysInYear, 'daysInYear', { min: 365, max: 366 });
  const doublePayMonths = assertOptionalNonNeg(obj.doublePayMonths, 'doublePayMonths', 24);
  const bonus = assertOptionalNonNeg(obj.bonus, 'bonus');

  const childrenCount = assertOptionalInt(obj.childrenCount, 'childrenCount', { min: 0, max: 9 });
  const newbornChildrenCount = assertOptionalInt(obj.newbornChildrenCount, 'newbornChildrenCount', { min: 0, max: 9 });
  const parents60PlusCount = assertOptionalInt(obj.parents60PlusCount, 'parents60PlusCount', { min: 0, max: 12 });
  const parents60PlusResidingCount = assertOptionalInt(obj.parents60PlusResidingCount, 'parents60PlusResidingCount', { min: 0, max: 12 });
  const parents55to59Count = assertOptionalInt(obj.parents55to59Count, 'parents55to59Count', { min: 0, max: 12 });
  const parents55to59ResidingCount = assertOptionalInt(obj.parents55to59ResidingCount, 'parents55to59ResidingCount', { min: 0, max: 12 });
  const dependentSiblingsCount = assertOptionalInt(obj.dependentSiblingsCount, 'dependentSiblingsCount', { min: 0, max: 12 });
  const disabledDependantsCount = assertOptionalInt(obj.disabledDependantsCount, 'disabledDependantsCount', { min: 0, max: 12 });
  const vhisInsuredCount = assertOptionalInt(obj.vhisInsuredCount, 'vhisInsuredCount', { min: 1, max: 20 });
  const elderlyCareParentsCount = assertOptionalInt(obj.elderlyCareParentsCount, 'elderlyCareParentsCount', { min: 1, max: 8 });

  const vhis = assertOptionalNonNeg(obj.vhis, 'vhis');
  const qdap = assertOptionalNonNeg(obj.qdap, 'qdap');
  const tvc = assertOptionalNonNeg(obj.tvc, 'tvc');
  const homeLoanInterest = assertOptionalNonNeg(obj.homeLoanInterest, 'homeLoanInterest');
  const domesticRent = assertOptionalNonNeg(obj.domesticRent, 'domesticRent');
  const elderlyResidentialCare = assertOptionalNonNeg(obj.elderlyResidentialCare, 'elderlyResidentialCare');
  const selfEducation = assertOptionalNonNeg(obj.selfEducation, 'selfEducation');
  const assistedReproductiveService = assertOptionalNonNeg(obj.assistedReproductiveService, 'assistedReproductiveService');
  const charitableDonations = assertOptionalNonNeg(obj.charitableDonations, 'charitableDonations');

  const calcInput = {
    taxYear: obj.taxYear ?? DEFAULT_HK_TAX_YEAR,
    inputMode,
    ...(inputMode === 'monthly' ? { monthlySalary: obj.amount } : { annualSalary: obj.amount }),
    employmentMode,
    daysInHk: daysInHk ?? 365,
    daysInYear: daysInYear ?? 365,
    doublePayMonths: doublePayMonths ?? 0,
    bonus: bonus ?? 0,
    mpfExempt: Boolean(obj.mpfExempt),
    isMarried: Boolean(obj.isMarried),
    singleParent: Boolean(obj.singleParent),
    childrenCount: childrenCount ?? 0,
    newbornChildrenCount: newbornChildrenCount ?? 0,
    parents60PlusCount: parents60PlusCount ?? 0,
    parents60PlusResidingCount: parents60PlusResidingCount ?? 0,
    parents55to59Count: parents55to59Count ?? 0,
    parents55to59ResidingCount: parents55to59ResidingCount ?? 0,
    dependentSiblingsCount: dependentSiblingsCount ?? 0,
    disabledDependantsCount: disabledDependantsCount ?? 0,
    personalDisability: Boolean(obj.personalDisability),
    vhis: vhis ?? 0,
    vhisInsuredCount: vhisInsuredCount ?? 1,
    qdap: qdap ?? 0,
    tvc: tvc ?? 0,
    homeLoanInterest: homeLoanInterest ?? 0,
    domesticRent: domesticRent ?? 0,
    hasQualifyingNewbornForHousing: Boolean(obj.hasQualifyingNewbornForHousing),
    elderlyResidentialCare: elderlyResidentialCare ?? 0,
    elderlyCareParentsCount: elderlyCareParentsCount ?? 1,
    selfEducation: selfEducation ?? 0,
    assistedReproductiveService: assistedReproductiveService ?? 0,
    charitableDonations: charitableDonations ?? 0,
  };

  const result = calculateHkSalary(calcInput);
  return {
    ...result,
    currency: 'HKD',
    sources: HK_TAX_SOURCES,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateHkInflation(args) {
  const obj = assertObject(args);
  const mode = obj.mode ?? 'purchasing_power';

  if (!VALID_INFLATION_MODES.includes(mode)) {
    throw new ToolInputError(
      `Unsupported mode "${mode}". Expected "purchasing_power" or "real_wage_check".`
    );
  }

  const series = obj.series ?? 'composite';
  if (!VALID_HK_CPI_SERIES.includes(series)) {
    throw new ToolInputError(
      `Unsupported series "${series}". Expected one of: ${VALID_HK_CPI_SERIES.join(', ')}.`
    );
  }

  if (mode === 'real_wage_check') {
    assertFiniteNumber(obj.pastSalary, 'pastSalary', { exclusiveMin: 0 });
    assertFiniteNumber(obj.currentSalary, 'currentSalary', { min: 0 });
    if (obj.pastPeriod === undefined || obj.pastPeriod === null || obj.pastPeriod === '') {
      throw new ToolInputError('pastPeriod is required when mode="real_wage_check".');
    }
    const result = calculateHkRealSalary({
      startSalary: obj.pastSalary,
      endSalary: obj.currentSalary,
      startPeriod: obj.pastPeriod,
      endPeriod: obj.currentPeriod ?? 'latest',
      series,
    });
    return {
      mode,
      currency: 'HKD',
      ...result,
      source: HK_CPI_METADATA,
      disclaimer: GENERAL_DISCLAIMER,
    };
  }

  assertFiniteNumber(obj.amount, 'amount', { min: 0 });
  if (obj.fromPeriod === undefined || obj.fromPeriod === null || obj.fromPeriod === '') {
    throw new ToolInputError('fromPeriod is required when mode="purchasing_power".');
  }
  const result = calculateHkInflation({
    amount: obj.amount,
    startPeriod: obj.fromPeriod,
    endPeriod: obj.toPeriod ?? 'latest',
    series,
  });
  return {
    mode,
    currency: 'HKD',
    ...result,
    source: HK_CPI_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateHkTaxAllocation(args) {
  const obj = assertObject(args);
  const hasDirectTax = obj.totalTaxAmount !== undefined && obj.totalTaxAmount !== null;
  const hasSalary = obj.annualSalary !== undefined && obj.annualSalary !== null;

  if (!hasDirectTax && !hasSalary) {
    throw new ToolInputError('Provide either totalTaxAmount or annualSalary.');
  }
  if (hasDirectTax && hasSalary) {
    throw new ToolInputError('Provide either totalTaxAmount or annualSalary, not both.');
  }

  const year = normalizeHkBudgetYear(obj.year ?? DEFAULT_HK_BUDGET_YEAR);
  const scope = obj.scope ?? DEFAULT_HK_BUDGET_SCOPE;
  if (!VALID_HK_BUDGET_SCOPES.includes(scope)) {
    throw new ToolInputError(
      `Unsupported scope "${scope}". Expected one of: ${VALID_HK_BUDGET_SCOPES.join(', ')}.`
    );
  }
  const daysPerYear =
    obj.daysPerYear !== undefined
      ? assertFiniteNumber(obj.daysPerYear, 'daysPerYear', { exclusiveMin: 0 })
      : 365;

  let result;
  let salarySummary = null;

  if (hasSalary) {
    assertFiniteNumber(obj.annualSalary, 'annualSalary', { min: 0 });
    const rawEmpMode = obj.employmentMode ?? 'hkEmployment';
    if (!VALID_HK_EMPLOYMENT_MODES.includes(rawEmpMode)) {
      throw new ToolInputError(
        `Unsupported employmentMode "${rawEmpMode}". Expected one of: ${VALID_HK_EMPLOYMENT_MODES.join(', ')}.`
      );
    }
    const daysInHk = assertOptionalInt(obj.daysInHk, 'daysInHk', { min: 0, max: 366 });
    const salaryResult = calculateHkSalary({
      annualSalary: obj.annualSalary,
      inputMode: 'annual',
      taxYear: obj.taxYear ?? year.replace('-', '/'),
      employmentMode: normalizeHkEmploymentMode(rawEmpMode),
      daysInHk: daysInHk ?? 365,
      isMarried: Boolean(obj.isMarried),
      mpfExempt: Boolean(obj.mpfExempt),
    });
    result = calculateHkTaxAllocation(salaryResult, { year, scope, daysPerYear });
    salarySummary = {
      taxYear: salaryResult.taxYear,
      annualGross: salaryResult.annual.gross,
      salariesTax: salaryResult.annual.salariesTax,
      taxMethod: salaryResult.tax.taxMethod,
      effectiveTaxRate: salaryResult.effectiveTaxRate,
    };
  } else {
    assertFiniteNumber(obj.totalTaxAmount, 'totalTaxAmount', { min: 0 });
    result = calculateHkTaxAllocation({
      annualTax: obj.totalTaxAmount,
      year,
      scope,
      daysPerYear,
    });
  }

  return {
    ...result,
    ...(salarySummary ? { salarySummary } : {}),
    currency: 'HKD',
    budgetSource: HK_BUDGET_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeCalculateHkIncomePercentile(args) {
  const obj = assertObject(args);
  assertFiniteNumber(obj.amount, 'amount', { min: 0 });

  const inputMode = obj.inputMode ?? 'monthly';
  if (!VALID_HK_INPUT_MODES.includes(inputMode)) {
    throw new ToolInputError(
      `Unsupported inputMode "${inputMode}". Expected "monthly" or "annual".`
    );
  }

  const cohort = obj.cohort ?? HK_INCOME_COHORT.EXCL_FDH;
  if (!VALID_HK_INCOME_COHORTS.includes(cohort)) {
    throw new ToolInputError(
      `Unsupported cohort "${cohort}". Expected one of: ${VALID_HK_INCOME_COHORTS.join(', ')}.`
    );
  }

  const sex = obj.sex ?? HK_INCOME_SEX.BOTH;
  if (!VALID_HK_INCOME_SEXES.includes(sex)) {
    throw new ToolInputError(
      `Unsupported sex "${sex}". Expected one of: ${VALID_HK_INCOME_SEXES.join(', ')}.`
    );
  }

  const result = calculateHkIncomePercentile({
    inputMode,
    ...(inputMode === 'annual' ? { annualEarnings: obj.amount } : { monthlyEarnings: obj.amount }),
    cohort,
    period: obj.period ?? HK_INCOME_METADATA.defaultPeriod,
    sex,
  });

  return {
    ...result,
    currency: 'HKD',
    source: HK_INCOME_METADATA,
    disclaimer: GENERAL_DISCLAIMER,
  };
}

function executeGetHkTaxRates(args) {
  const obj = assertObject(args);
  const snapshot = getHkTaxRatesSnapshot(obj.year ?? DEFAULT_HK_TAX_YEAR);
  const includeMpfHistory = obj.includeMpfHistory === undefined ? true : Boolean(obj.includeMpfHistory);
  const includeTaxReductionHistory = Boolean(obj.includeTaxReductionHistory);

  return {
    ...snapshot,
    currency: 'HKD',
    ...(includeMpfHistory ? { mpfHistory: HK_MPF_PHASES } : {}),
    ...(includeTaxReductionHistory ? { taxReductionHistory: HK_SCHEDULE_43_TAX_REDUCTIONS } : {}),
    disclaimer: GENERAL_DISCLAIMER,
  };
}

const TOOL_HANDLERS = Object.freeze({
  calculate_au_salary: executeCalculateAuSalary,
  calculate_au_inflation: executeCalculateAuInflation,
  calculate_au_tax_allocation: executeCalculateAuTaxAllocation,
  calculate_au_income_percentile: executeCalculateAuIncomePercentile,
  analyze_au_tax_insights: executeAnalyzeAuTaxInsights,
  calculate_tw_salary: executeCalculateTwSalary,
  calculate_tw_inflation: executeCalculateTwInflation,
  calculate_tw_tax_allocation: executeCalculateTwTaxAllocation,
  calculate_tw_income_percentile: executeCalculateTwIncomePercentile,
  get_tw_tax_rates: executeGetTwTaxRates,
  calculate_hk_salary: executeCalculateHkSalary,
  calculate_hk_inflation: executeCalculateHkInflation,
  calculate_hk_tax_allocation: executeCalculateHkTaxAllocation,
  calculate_hk_income_percentile: executeCalculateHkIncomePercentile,
  get_hk_tax_rates: executeGetHkTaxRates,
});

function jsonRpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function jsonRpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id: id ?? null, error };
}

/**
 * Process a single JSON-RPC 2.0 MCP message in stateless mode.
 * Returns `null` for valid notifications (which require HTTP 202 with no body).
 */
export function handleMcpMessage(message) {
  if (message === null || typeof message !== 'object' || Array.isArray(message)) {
    return jsonRpcError(null, -32600, 'Invalid Request: expected a JSON-RPC 2.0 object.');
  }

  const { jsonrpc, id, method, params } = message;
  const isNotification = !Object.prototype.hasOwnProperty.call(message, 'id');

  if (jsonrpc !== '2.0' || typeof method !== 'string' || method.length === 0) {
    return jsonRpcError(
      isNotification ? null : id,
      -32600,
      'Invalid Request: "jsonrpc" must be "2.0" and "method" must be a non-empty string.'
    );
  }

  // Notifications (e.g. notifications/initialized, notifications/cancelled) have no id and expect no response body.
  if (isNotification) {
    return null;
  }

  if (method === 'initialize') {
    const requestedVersion = params && typeof params === 'object' ? params.protocolVersion : null;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
      ? requestedVersion
      : LATEST_PROTOCOL_VERSION;

    return jsonRpcResult(id, {
      protocolVersion,
      capabilities: {
        tools: { listChanged: false },
      },
      serverInfo: MCP_SERVER_INFO,
      instructions: MCP_INSTRUCTIONS,
    });
  }

  if (method === 'ping') {
    return jsonRpcResult(id, {});
  }

  if (method === 'tools/list') {
    return jsonRpcResult(id, { tools: TOOLS });
  }

  if (method === 'tools/call') {
    if (!params || typeof params !== 'object' || typeof params.name !== 'string') {
      return jsonRpcError(id, -32602, 'Invalid params: "name" is required for tools/call.');
    }

    const toolFn = TOOL_HANDLERS[params.name];
    if (!toolFn) {
      return jsonRpcError(id, -32602, `Unknown tool: "${params.name}".`);
    }

    try {
      const output = toolFn(params.arguments ?? {});
      return jsonRpcResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify(output, null, 2),
          },
        ],
        isError: false,
      });
    } catch (err) {
      if (err instanceof ToolInputError || err instanceof RangeError) {
        return jsonRpcResult(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: err.message }),
            },
          ],
          isError: true,
        });
      }
      return jsonRpcError(id, -32603, 'Internal error executing tool.');
    }
  }

  return jsonRpcError(id, -32601, `Method not found: "${method}".`);
}

function setCommonHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, MCP-Protocol-Version');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)) {
      return req.body;
    }
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (!raw.trim()) return undefined;
    return JSON.parse(raw);
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Payload too large.');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (parseErr) {
        parseErr.statusCode = 400;
        reject(parseErr);
      }
    });

    req.on('error', reject);
  });
}

/**
 * Vercel Serverless Function entrypoint for `/api/mcp` (MCP Streamable HTTP, stateless).
 */
export default async function handler(req, res) {
  setCommonHeaders(res);

  const method = (req.method || '').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJson(
      res,
      405,
      jsonRpcError(
        null,
        -32000,
        'Method Not Allowed: PayGauge MCP runs in stateless Streamable HTTP mode and accepts POST JSON-RPC 2.0 requests only.'
      )
    );
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err.statusCode === 413) {
      sendJson(res, 413, jsonRpcError(null, -32600, 'Request payload too large.'));
      return;
    }
    sendJson(res, 400, jsonRpcError(null, -32700, 'Parse error: invalid JSON payload.'));
    return;
  }

  if (body === undefined) {
    sendJson(res, 400, jsonRpcError(null, -32600, 'Invalid Request: empty request body.'));
    return;
  }

  if (Array.isArray(body)) {
    if (body.length === 0) {
      sendJson(res, 400, jsonRpcError(null, -32600, 'Invalid Request: empty JSON-RPC batch.'));
      return;
    }
    const responses = body.map((item) => handleMcpMessage(item)).filter((item) => item !== null);
    if (responses.length === 0) {
      res.statusCode = 202;
      res.end();
      return;
    }
    sendJson(res, 200, responses);
    return;
  }

  const response = handleMcpMessage(body);
  if (response === null) {
    res.statusCode = 202;
    res.end();
    return;
  }

  sendJson(res, 200, response);
}
