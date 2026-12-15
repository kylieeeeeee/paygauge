// api/mcp.js
// PayGauge Remote MCP Server (Stateless Streamable HTTP over Vercel Serverless Function)
// Exposes verified Australian tax, inflation, federal budget tax allocation,
// income percentile, and tax cliff radar engines from `src/lib/` as read-only MCP tools.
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

export const SUPPORTED_PROTOCOL_VERSIONS = Object.freeze([
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);
export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

export const MCP_SERVER_INFO = Object.freeze({
  name: 'paygauge-au-mcp',
  title: 'PayGauge Australia Financial & Tax MCP Server',
  version: '1.0.0',
});

const MCP_INSTRUCTIONS =
  'Read-only Australian salary, tax, CPI inflation, federal budget tax allocation, national income percentile, and tax cliff optimization tools powered by official ATO, ABS, and Australian Treasury public datasets. All amounts are in AUD. Stateless with zero data retention. Estimates are for informational purposes only and do not constitute tax, financial, or legal advice.';

const GENERAL_DISCLAIMER =
  'Estimates are for general informational and educational purposes only and do not constitute tax, accounting, financial, superannuation, or legal advice.';

const MAX_BODY_BYTES = 256 * 1024;
const VALID_RESIDENCIES = Object.freeze(['resident', 'whm', 'non_resident']);
const VALID_SALARY_MODES = Object.freeze(['annual', 'hourly']);
const VALID_INFLATION_MODES = Object.freeze(['purchasing_power', 'real_wage_check']);
const VALID_COHORTS = Object.freeze([INCOME_COHORTS.ALL, INCOME_COHORTS.FULL_TIME]);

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

const TOOL_HANDLERS = Object.freeze({
  calculate_au_salary: executeCalculateAuSalary,
  calculate_au_inflation: executeCalculateAuInflation,
  calculate_au_tax_allocation: executeCalculateAuTaxAllocation,
  calculate_au_income_percentile: executeCalculateAuIncomePercentile,
  analyze_au_tax_insights: executeAnalyzeAuTaxInsights,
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
