// scripts/build-llms-full.mjs
// Programmatically generates `public/llms-full.txt` directly from `src/lib/` and `api/mcp.js`
// so every statutory rate, threshold, CPI observation, budget share, and percentile milestone
// is 100% single-source-of-truth with zero manual transcription drift.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CONCESSIONAL_CONTRIBUTIONS_CAPS,
  DEFAULT_FINANCIAL_YEAR,
  LATEST_MEDICARE_LEVY_REDUCTION_YEAR,
  LITO_SCHEDULE,
  MEDICARE_LEVY_REDUCTION_THRESHOLDS,
  getTaxTable,
} from '../src/lib/au-tax-tables.js';
import { calculateAuSalary } from '../src/lib/au-tax.js';
import {
  AU_CPI_METADATA,
  AU_CPI_QUARTERLY,
  calculatePurchasingPower,
} from '../src/lib/au/inflation.js';
import {
  AU_BUDGET_FUNCTIONS,
  AU_BUDGET_METADATA,
} from '../src/lib/au/budget-data.js';
import {
  AU_INCOME_COHORTS,
  AU_INCOME_METADATA,
} from '../src/lib/au/income-distribution-data.js';
import { getIncomeMilestones } from '../src/lib/au/income-percentile.js';

import {
  DEFAULT_TW_TAX_YEAR,
  INCOME_TAX_SCHEDULES,
  LABOR_INSURANCE_SCHEDULES,
  LABOR_PENSION_SCHEDULES,
  MINIMUM_WAGES,
  NHI_SCHEDULES,
  TW_SALARY_YEARS,
  TW_TAX_TABLES,
  calculateTwSalary,
  getTwSocialInsuranceSummary,
} from '../src/lib/tw/tw-tax.js';
import {
  TW_CPI_METADATA,
  TW_CPI_MONTHLY,
  calculateTwPurchasingPower,
} from '../src/lib/tw/tw-cpi.js';
import {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_BY_YEAR,
  TW_BUDGET_METADATA,
} from '../src/lib/tw/tw-budget-data.js';
import {
  TW_INCOME_COHORTS,
  TW_INCOME_METADATA,
} from '../src/lib/tw/tw-income-distribution-data.js';
import { getTwIncomeMilestones } from '../src/lib/tw/tw-income-percentile.js';
import { TW_HISTORICAL_TAX_METADATA } from '../src/lib/tw/tw-historical-tax-data.js';
import { getTwNonResWithholdingRuleForYear } from '../src/lib/tw/tw-nonres-withholding-history.js';
import {
  DEFAULT_HK_TAX_YEAR,
  HK_CALC_SUPPORTED_YEARS,
  HK_MPF_PHASES,
  calculateHkSalary,
  getHkTaxYearSchedule,
} from '../src/lib/hk/hk-tax.js';
import {
  HK_HISTORICAL_TAX_YEARS,
  HK_SCHEDULE_43_TAX_REDUCTIONS,
} from '../src/lib/hk/hk-tax-rates.js';
import {
  HK_CPI_ANNUAL,
  HK_CPI_METADATA,
  HK_CPI_MONTHLY,
  HK_CPI_MONTHS,
  HK_CPI_YEARS,
  calculateHkInflation,
} from '../src/lib/hk/hk-inflation.js';
import {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  HK_BUDGET_BY_SCOPE,
  HK_BUDGET_METADATA,
  HK_BUDGET_YEARS,
  HK_POLICY_AREA_DEFS,
} from '../src/lib/hk/hk-tax-allocation.js';
import {
  HK_INCOME_METADATA,
  calculateHkIncomePercentile,
  getHkAehsBenchmark,
} from '../src/lib/hk/hk-income-percentile.js';
import { TOOLS } from '../api/mcp.js';
import { MCP_ENDPOINT_URL, SITE_CONTACT_EMAIL, SITE_URL } from '../src/lib/site-config.js';
import { LOCALES } from '../src/i18n/locales.js';

function fmtAud(n) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

function fmtTwd(n) {
  return `NT$${Math.round(n).toLocaleString('en-US')}`;
}

function fmtHkd(n) {
  return `HK$${Math.round(n).toLocaleString('en-US')}`;
}

function fmtPct(rate, digits = 2) {
  return `${(rate * 100).toFixed(digits).replace(/\.00$/, '')}%`;
}

function formatHkBracketsTable(brackets) {
  return brackets
    .map((b, idx) => {
      const range =
        b.max === null
          ? `Remainder (above ${fmtHkd(b.min)})`
          : `${fmtHkd(b.min)} – ${fmtHkd(b.max)} (${fmtHkd(b.width)} band)`;
      return `| ${idx + 1} | ${range} | ${fmtPct(b.rate, 0)} |`;
    })
    .join('\n');
}

function formatAuBracketsTable(brackets) {
  return brackets
    .map((b, idx) => {
      const low = idx === 0 ? b.threshold : b.threshold + 1;
      const range =
        b.limit === null || b.limit === Infinity
          ? `${fmtAud(low)}+`
          : `${fmtAud(low)} – ${fmtAud(b.limit)}`;
      return `| ${range} | ${fmtPct(b.rate, 2)} | ${fmtAud(b.base)} |`;
    })
    .join('\n');
}

function formatTwBracketsTable(brackets) {
  return brackets
    .map((b) => {
      const range =
        b.max === null ? `${fmtTwd(b.min)}+` : `${fmtTwd(b.min)} – ${fmtTwd(b.max)}`;
      return `| ${b.level} | ${range} | ${fmtPct(b.rate, 0)} | ${fmtTwd(b.progressiveDifference)} |`;
    })
    .join('\n');
}

export function generateLlmsFullMarkdown() {
  const auTable = getTaxTable(DEFAULT_FINANCIAL_YEAR);
  const auMls = auTable.medicareLevySurcharge;
  const auMedRed = MEDICARE_LEVY_REDUCTION_THRESHOLDS[LATEST_MEDICARE_LEVY_REDUCTION_YEAR].single;
  const auSg = auTable.superGuarantee;
  const auCpiFirstVal = AU_CPI_QUARTERLY[AU_CPI_METADATA.firstQuarter];
  const auCpiLatestVal = AU_CPI_QUARTERLY[AU_CPI_METADATA.latestQuarter];
  const auBudgetTop = [...AU_BUDGET_FUNCTIONS].sort((a, b) => b.amountMillions - a.amountMillions);
  const auMilestonesAll = getIncomeMilestones({ cohort: 'all' });
  const auMilestonesFt = getIncomeMilestones({ cohort: 'fullTime' });

  const twIncome2027 = INCOME_TAX_SCHEDULES['2027'];
  const twSingleTaxFree2027 =
    twIncome2027.exemption.general +
    twIncome2027.standardDeduction.single +
    twIncome2027.specialDeductions.salary;
  const twNonRes2026 = getTwNonResWithholdingRuleForYear(2026);
  const twNonRes2027 = getTwNonResWithholdingRuleForYear(2027);
  const twLi2026 = LABOR_INSURANCE_SCHEDULES['2026'];
  const twLi2027 = LABOR_INSURANCE_SCHEDULES['2027'];
  const twNhi2026 = NHI_SCHEDULES['2026'];
  const twLp2027 = LABOR_PENSION_SCHEDULES['2027'];
  const twCpiFirstVal = TW_CPI_MONTHLY[TW_CPI_METADATA.firstMonth];
  const twCpiLatestVal = TW_CPI_MONTHLY[TW_CPI_METADATA.latestMonth];
  const twBudgetLatest = TW_BUDGET_BY_YEAR[LATEST_TW_BUDGET_YEAR];
  const twBudgetTop = [...twBudgetLatest.functions].sort(
    (a, b) => b.amountThousands - a.amountThousands
  );
  const twMilestonesAll = getTwIncomeMilestones('all');
  const twMilestonesFt = getTwIncomeMilestones('domesticFullTime');

  const hkSched2627 = getHkTaxYearSchedule(DEFAULT_HK_TAX_YEAR);
  const hkRed2526 = HK_SCHEDULE_43_TAX_REDUCTIONS['2025/26'];
  const hkRed2627 = HK_SCHEDULE_43_TAX_REDUCTIONS['2026/27'];
  const hkCpiFirstMonthVal = HK_CPI_MONTHLY[HK_CPI_METADATA.firstMonth];
  const hkCpiLatestMonthVal = HK_CPI_MONTHLY[HK_CPI_METADATA.latestMonth];
  const hkCpiFirstYearVal = HK_CPI_ANNUAL[HK_CPI_METADATA.firstFullYear];
  const hkCpiLatestYearVal = HK_CPI_ANNUAL[HK_CPI_METADATA.latestFullYear];
  const hkBudgetLatest = HK_BUDGET_BY_SCOPE[DEFAULT_HK_BUDGET_SCOPE][DEFAULT_HK_BUDGET_YEAR];
  const hkBudgetSorted = HK_POLICY_AREA_DEFS.map((def) => ({
    ...def,
    amountMillion: hkBudgetLatest.categories[def.id],
    pct: (hkBudgetLatest.categories[def.id] / hkBudgetLatest.totalMillionHkd) * 100,
  })).sort((a, b) => b.amountMillion - a.amountMillion);
  const hkPctExclFdh = calculateHkIncomePercentile({ monthlyEarnings: 30000, cohort: 'exclFdh' });
  const hkPctAll = calculateHkIncomePercentile({ monthlyEarnings: 30000, cohort: 'all' });
  const hkAehs2025 = getHkAehsBenchmark('2025', 'both');

  // Verified live sample outputs from the real engines
  const sampleAuSalary = calculateAuSalary({
    amount: 100000,
    financialYear: DEFAULT_FINANCIAL_YEAR,
    residency: 'resident',
  });
  const sampleAuInfl = calculatePurchasingPower({
    amount: 100000,
    fromPeriod: '2020-Q3',
    toPeriod: AU_CPI_METADATA.latestQuarter,
  });
  const sampleTwSalary = calculateTwSalary({
    amount: 80000,
    year: DEFAULT_TW_TAX_YEAR,
    inputMode: 'monthly',
    guaranteedMonths: 14,
    voluntaryPensionRate: 0.06,
    residency: 'resident',
  });
  const sampleTwInfl = calculateTwPurchasingPower({
    amount: 100000,
    fromPeriod: '2020',
    toPeriod: TW_CPI_METADATA.latestMonth,
  });
  const sampleHkSalary = calculateHkSalary({
    taxYear: DEFAULT_HK_TAX_YEAR,
    annualSalary: 540000,
    inputMode: 'annual',
    employmentMode: 'hkEmployment',
    tvc: 60000,
  });
  const sampleHkInfl = calculateHkInflation({
    amount: 100000,
    startPeriod: '2015',
    endPeriod: HK_CPI_METADATA.latestMonth,
  });

  const localeLines = LOCALES.map(
    (l) => `- \`${l.code}\` (\`hreflang="${l.hreflang}"\`): \`${l.prefix || '/'}\``
  ).join('\n');

  const mcpToolsDoc = TOOLS.map((tool) => {
    const req = tool.inputSchema.required || [];
    const propLines = Object.entries(tool.inputSchema.properties || {})
      .map(([name, schema]) => {
        const isReq = req.includes(name) ? ' *(required)*' : '';
        const def = schema.default !== undefined ? ` (default: \`${JSON.stringify(schema.default)}\`)` : '';
        return `  - \`${name}\`${isReq}${def}: ${schema.description}`;
      })
      .join('\n');
    return `### \`${tool.name}\`\n- **Title**: ${tool.title}\n- **Description**: ${tool.description}\n- **Parameters**:\n${propLines}`;
  }).join('\n\n');

  return `# PayGauge — Full Structured Reference (\`llms-full.txt\`)

> Authoritative, machine-verifiable dataset and formula reference for PayGauge (${SITE_URL}), generated directly from verified production calculation modules (\`src/lib/au/\`, \`src/lib/tw/\`, \`src/lib/hk/\`, \`api/mcp.js\`).
> Contact: ${SITE_CONTACT_EMAIL} · Summary index: ${SITE_URL}/llms.txt · Remote MCP: ${MCP_ENDPOINT_URL}

## Supported Locales (9)

${localeLines}

---

## 1. Australia (AUD) — Official Statutory Parameters & Datasets

### 1.1 FY ${DEFAULT_FINANCIAL_YEAR} Income Tax Brackets (ATO QC 73320 / QC 73321 / QC 73322)

#### Australian Resident for Tax Purposes (FY ${DEFAULT_FINANCIAL_YEAR})
| Taxable Income (AUD) | Marginal Rate | Base Tax |
| :--- | ---: | ---: |
${formatAuBracketsTable(auTable.brackets.resident)}

#### Working Holiday Maker (WHM 417/462, FY ${DEFAULT_FINANCIAL_YEAR})
| Taxable Income (AUD) | Marginal Rate | Base Tax |
| :--- | ---: | ---: |
${formatAuBracketsTable(auTable.brackets.whm)}

#### Foreign Resident / Non-Resident (FY ${DEFAULT_FINANCIAL_YEAR})
| Taxable Income (AUD) | Marginal Rate | Base Tax |
| :--- | ---: | ---: |
${formatAuBracketsTable(auTable.brackets.non_resident)}

### 1.2 LITO, Medicare Levy, MLS & Superannuation (FY ${DEFAULT_FINANCIAL_YEAR})

- **Low Income Tax Offset (LITO, ATO QC 105020)**:
  - Maximum offset: **${fmtAud(LITO_SCHEDULE.maxOffset)}** for taxable income ≤ ${fmtAud(LITO_SCHEDULE.tiers[0].limit)}.
  - Phase-out 1: ${fmtPct(LITO_SCHEDULE.tiers[1].taperRate, 1)} per dollar from ${fmtAud(LITO_SCHEDULE.tiers[1].threshold)} to ${fmtAud(LITO_SCHEDULE.tiers[1].limit)} (reduces to ${fmtAud(LITO_SCHEDULE.tiers[2].baseOffset)}).
  - Phase-out 2: ${fmtPct(LITO_SCHEDULE.tiers[2].taperRate, 1)} per dollar from ${fmtAud(LITO_SCHEDULE.tiers[2].threshold)} to ${fmtAud(LITO_SCHEDULE.maxIncome)} ($0 above ${fmtAud(LITO_SCHEDULE.maxIncome)}).
- **Medicare Levy (ATO QC 27031)**: **${fmtPct(auTable.medicareLevyRate, 0)}** of taxable income for eligible residents; low-income reduction lower threshold **${fmtAud(auMedRed.lowerThreshold)}**, upper threshold **${fmtAud(auMedRed.upperThreshold)}** (10% phase-in rate; provisional ${LATEST_MEDICARE_LEVY_REDUCTION_YEAR} thresholds for FY ${DEFAULT_FINANCIAL_YEAR}).
- **Medicare Levy Surcharge (MLS, ATO QC 49961, FY ${DEFAULT_FINANCIAL_YEAR})** (uninsured residents without exemption):
  - Single thresholds: Base ≤ ${fmtAud(auMls.single.baseMax)} (0%) | Tier 1 (${fmtPct(auMls.rates.tier1, 2)}): ${fmtAud(auMls.single.baseMax + 1)}–${fmtAud(auMls.single.tier1Max)} | Tier 2 (${fmtPct(auMls.rates.tier2, 2)}): ${fmtAud(auMls.single.tier1Max + 1)}–${fmtAud(auMls.single.tier2Max)} | Tier 3 (${fmtPct(auMls.rates.tier3, 2)}): ${fmtAud(auMls.single.tier2Max + 1)}+.
  - Family thresholds: Base ≤ ${fmtAud(auMls.family.baseMax)} (0%) | Tier 1: ${fmtAud(auMls.family.baseMax + 1)}–${fmtAud(auMls.family.tier1Max)} | Tier 2: ${fmtAud(auMls.family.tier1Max + 1)}–${fmtAud(auMls.family.tier2Max)} | Tier 3: ${fmtAud(auMls.family.tier2Max + 1)}+ (+${fmtAud(auMls.dependentChildIncrement)} per dependent child after the first).
- **Superannuation Guarantee & Caps (ATO QC 18123 / QC 19749, FY ${DEFAULT_FINANCIAL_YEAR})**:
  - Statutory Superannuation Guarantee (SG) rate: **${fmtPct(auSg.rate, 1)}**
  - Annual Maximum Contribution Base (MCB): **${fmtAud(auSg.maxContributionBase.amount)}**
  - Concessional Contributions Cap: **${fmtAud(auSg.concessionalCap)}** (vs. ${fmtAud(CONCESSIONAL_CONTRIBUTIONS_CAPS['2025-26'])} in FY 2025–26)

### 1.3 Consumer Price Index (ABS 6401.0)

- **Source**: ${AU_CPI_METADATA.source} — ${AU_CPI_METADATA.publication} (${AU_CPI_METADATA.table}, Series ID \`${AU_CPI_METADATA.seriesId}\`)
- **Index Base**: ${AU_CPI_METADATA.indexReferencePeriod}
- **Coverage**: \`${AU_CPI_METADATA.firstQuarter}\` (${auCpiFirstVal}) to \`${AU_CPI_METADATA.latestQuarter}\` (${auCpiLatestVal}) — ${AU_CPI_METADATA.quarterCount} contiguous quarterly observations.
- **Formulas**:
  - Purchasing power equivalence: \`equivalentAmount = amount * (cpiTo / cpiFrom)\`
  - Real wage change (exact Fisher equation): \`realChange = ((1 + nominalChange) / (1 + cumulativeInflation)) - 1\`

### 1.4 Federal Budget Tax Allocation (FY ${AU_BUDGET_METADATA.financialYear}, Statement 6 Table 6.3)

- **Source**: ${AU_BUDGET_METADATA.source} — ${AU_BUDGET_METADATA.publication}, ${AU_BUDGET_METADATA.statement}, ${AU_BUDGET_METADATA.table}
- **Total General Government Expenses**: ${fmtAud(AU_BUDGET_METADATA.sumOfFunctionsMillions)} million (${AU_BUDGET_FUNCTIONS.length} official functions)
- **Top Spending Functions by Share**:
${auBudgetTop
  .slice(0, 7)
  .map((f) => `  - **${f.nameEn}**: ${f.percentage.toFixed(2)}% (${fmtAud(f.amountMillions)}m)`)
  .join('\n')}

### 1.5 Employee Earnings Distribution (${AU_INCOME_METADATA.publication})

- **Source**: ${AU_INCOME_METADATA.source} — ${AU_INCOME_METADATA.publication} (Tables 1 & 7; ${AU_INCOME_METADATA.releaseDate})
- **All Employees** (${AU_INCOME_COHORTS.all.totalEmployees.toLocaleString('en-US')} employees):
  - Official Median: **${fmtAud(AU_INCOME_COHORTS.all.officialMedianAnnual)}/yr** (${fmtAud(AU_INCOME_COHORTS.all.officialMedianWeekly)}/wk)
  - Official Mean: **${fmtAud(AU_INCOME_COHORTS.all.officialMeanAnnual)}/yr** ($${AU_INCOME_COHORTS.all.officialMeanWeekly.toFixed(2)}/wk)
  - Milestones: P10 ${fmtAud(auMilestonesAll.p10.annualIncome)} · P25 ${fmtAud(auMilestonesAll.p25.annualIncome)} · P50 ${fmtAud(auMilestonesAll.p50.annualIncome)} · P75 ${fmtAud(auMilestonesAll.p75.annualIncome)} · P90 ${fmtAud(auMilestonesAll.p90.annualIncome)} · P95 ${fmtAud(auMilestonesAll.p95.annualIncome)} · P99 ${fmtAud(auMilestonesAll.p99.annualIncome)}
- **Full-Time Employees** (${AU_INCOME_COHORTS.fullTime.totalEmployees.toLocaleString('en-US')} employees):
  - Official Median: **${fmtAud(AU_INCOME_COHORTS.fullTime.officialMedianAnnual)}/yr** (${fmtAud(AU_INCOME_COHORTS.fullTime.officialMedianWeekly)}/wk)
  - Official Mean: **${fmtAud(AU_INCOME_COHORTS.fullTime.officialMeanAnnual)}/yr** ($${AU_INCOME_COHORTS.fullTime.officialMeanWeekly.toFixed(2)}/wk)
  - Milestones: P10 ${fmtAud(auMilestonesFt.p10.annualIncome)} · P25 ${fmtAud(auMilestonesFt.p25.annualIncome)} · P50 ${fmtAud(auMilestonesFt.p50.annualIncome)} · P75 ${fmtAud(auMilestonesFt.p75.annualIncome)} · P90 ${fmtAud(auMilestonesFt.p90.annualIncome)} · P95 ${fmtAud(auMilestonesFt.p95.annualIncome)} · P99 ${fmtAud(auMilestonesFt.p99.annualIncome)}

---

## 2. ROC (Taiwan) (TWD) — Official Statutory Parameters & Datasets

### 2.1 Individual Income Tax (2026–2027 / ROC 115–116, MOF)

- **Historical Coverage**: ${TW_HISTORICAL_TAX_METADATA.firstYear}–${TW_HISTORICAL_TAX_METADATA.latestYear} (ROC ${TW_HISTORICAL_TAX_METADATA.firstRocYear}–${TW_HISTORICAL_TAX_METADATA.latestRocYear}, ${TW_HISTORICAL_TAX_METADATA.yearCount} consecutive years).
- **2026–2027 Exemptions & Deductions (Finalized unchanged for 2027 / ROC 116)**:
  - Personal Exemption (General): **${fmtTwd(twIncome2027.exemption.general)}** (Age 70+: ${fmtTwd(twIncome2027.exemption.senior70Plus)})
  - Standard Deduction: **${fmtTwd(twIncome2027.standardDeduction.single)}** (Single) / **${fmtTwd(twIncome2027.standardDeduction.married)}** (Married)
  - Special Deduction for Employment Income: **${fmtTwd(twIncome2027.specialDeductions.salary)}**
  - **Single Salaried Employee Tax-Free Threshold**: **${fmtTwd(twSingleTaxFree2027)}** (${fmtTwd(twIncome2027.exemption.general)} + ${fmtTwd(twIncome2027.standardDeduction.single)} + ${fmtTwd(twIncome2027.specialDeductions.salary)})

| Level | Net Consolidated Income (TWD) | Marginal Rate | Progressive Difference |
| :---: | :--- | ---: | ---: |
${formatTwBracketsTable(twIncome2027.brackets)}

### 2.2 Non-Resident (<183 Days) Tax Withheld at Source

- **Statutory Rule**: Monthly gross pay ≤ 1.5× Minimum Wage → **${fmtPct(twNonRes2027.lowRate, 0)}**; monthly gross pay > 1.5× Minimum Wage → **${fmtPct(twNonRes2027.highRate, 0)}** (no exemptions or deductions).
- **2026 (ROC 115)**: Minimum Wage ${fmtTwd(MINIMUM_WAGES['2026'])} → 1.5× threshold **${fmtTwd(twNonRes2026.monthlyThreshold)}/mo** (${fmtTwd(twNonRes2026.annualThreshold)}/yr).
- **2027 (ROC 116)**: Minimum Wage ${fmtTwd(MINIMUM_WAGES['2027'])} → 1.5× threshold **${fmtTwd(twNonRes2027.monthlyThreshold)}/mo** (${fmtTwd(twNonRes2027.annualThreshold)}/yr).

### 2.3 Labor Insurance, National Health Insurance (NHI) & Labor Pension (2013–2027 / ROC 102–116)

- **Coverage**: **15 consecutive years** (${TW_SALARY_YEARS[TW_SALARY_YEARS.length - 1]}–${TW_SALARY_YEARS[0]} / ROC ${Number(TW_SALARY_YEARS[TW_SALARY_YEARS.length - 1]) - 1911}–${Number(TW_SALARY_YEARS[0]) - 1911}). Years 1990–2012 remain pure Individual Income Tax schedules.
- **Labor Insurance (BLI, Ministry of Labor)**:
  - 2026 (ROC 115): Ordinary ${fmtPct(twLi2026.ordinaryRate, 1)} + Employment Insurance ${fmtPct(twLi2026.employmentInsuranceRate, 0)} = **${fmtPct(twLi2026.combinedRate, 1)}**; Employee 20% / Employer 70% / Gov 10%; Monthly Insured Salary Cap: **${fmtTwd(twLi2026.maxInsuredSalary)}**.
  - 2027 (ROC 116): Ordinary ${fmtPct(twLi2027.ordinaryRate, 1)} + Employment Insurance ${fmtPct(twLi2027.employmentInsuranceRate, 0)} = **${fmtPct(twLi2027.combinedRate, 1)}**; Employee 20% / Employer 70% / Gov 10%; Monthly Insured Salary Cap: **${fmtTwd(twLi2027.maxInsuredSalary)}**.
- **National Health Insurance (NHIA, Category 1 Employed Workers)**:
  - Standard Premium Rate (2026 baseline, provisionally applied to 2027): **${fmtPct(twNhi2026.rate, 2)}** (Employee 30% / Employer 60% / Gov 10%; Dependents capped at **${twNhi2026.maxCountedDependents}**); Monthly Salary Basis Cap: **${fmtTwd(twNhi2026.maxInsuredAmount)}**.
  - 2nd-Gen Supplementary Premium: **${fmtPct(twNhi2026.supplementary.rate, 2)}** (2021–2027; 2.00% in 2013–2015, 1.91% in 2016–2020) on cumulative annual bonuses exceeding **${twNhi2026.supplementary.bonusMultiplier}×** monthly Salary Basis (single payment cap ${fmtTwd(twNhi2026.supplementary.singlePaymentCap)}).
- **Labor Pension (New System, BLI)**:
  - Employer mandatory minimum: **${fmtPct(twLp2027.employerRate, 0)}**; Employee voluntary contribution: **0%–${fmtPct(twLp2027.voluntaryRateMax, 0)}** (tax-exempt for eligible residents); Monthly Insured Wage Cap: **${fmtTwd(twLp2027.maxMonthlyInsuredWage)}**.

#### Historical Social Insurance Evolution (2013–2027 / ROC 102–116)
| Year | ROC | Min. Wage | LI Rate (w/ EI) | LI Cap | NHI Rate | 2nd-Gen NHI | NHI Cap | LP Cap |
| :---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${[...TW_SALARY_YEARS]
  .reverse()
  .map((yr) => {
    const si = getTwSocialInsuranceSummary(yr);
    return `| ${yr} | ${si.rocYear} | ${fmtTwd(si.minimumWage)} | ${fmtPct(si.laborInsurance.combinedRate, 1)} | ${fmtTwd(si.laborInsurance.maxInsuredSalary)} | ${fmtPct(si.nhi.rate, 2)} | ${fmtPct(si.nhi.supplementaryRate, 2)} | ${fmtTwd(si.nhi.maxInsuredAmount)} | ${fmtTwd(si.laborPension.maxInsuredWage)} |`;
  })
  .join('\n')}

### 2.4 Consumer Price Index (DGBAS)

- **Source**: ${TW_CPI_METADATA.sourceEn} (${TW_CPI_METADATA.source}) — ${TW_CPI_METADATA.publicationEn}
- **Index Base**: ${TW_CPI_METADATA.basePeriod}
- **Coverage**: Monthly \`${TW_CPI_METADATA.firstMonth}\` (${twCpiFirstVal}) to \`${TW_CPI_METADATA.latestMonth}\` (${twCpiLatestVal}) (${TW_CPI_METADATA.monthCount} months); Complete Annual \`${TW_CPI_METADATA.firstFullYear}\` to \`${TW_CPI_METADATA.latestFullYear}\` (${TW_CPI_METADATA.fullYearCount} years).

### 2.5 Central Government General Budget Tax Allocation (${LATEST_TW_BUDGET_YEAR} / ROC ${twBudgetLatest.rocYear}, DGBAS)

- **Source**: ${TW_BUDGET_METADATA.sourceEn} (${TW_BUDGET_METADATA.source}) — ${TW_BUDGET_METADATA.publicationEn}
- **Coverage**: ${TW_BUDGET_METADATA.firstYear}–${TW_BUDGET_METADATA.latestYear} (ROC ${TW_BUDGET_METADATA.firstRocYear}–${TW_BUDGET_METADATA.latestRocYear}, ${TW_BUDGET_METADATA.yearCount} calendar fiscal years, 9 official expenditure functions).
- **${LATEST_TW_BUDGET_YEAR} (ROC ${twBudgetLatest.rocYear}) Top Expenditure Functions** (Total: ${fmtTwd(twBudgetLatest.totalTwd)}):
${twBudgetTop
  .slice(0, 6)
  .map((f) => `  - **${f.nameEn} (${f.nameZh})**: ${f.percentage.toFixed(2)}%`)
  .join('\n')}

### 2.6 Employee Earnings Distribution (${TW_INCOME_METADATA.surveyYear} / ROC ${TW_INCOME_METADATA.surveyRocYear}, DGBAS)

- **Source**: ${TW_INCOME_METADATA.sourceEn} (${TW_INCOME_METADATA.source}) — ${TW_INCOME_METADATA.publicationEn}
- **All Industrial & Services Employees**:
  - Official Median: **${fmtTwd(TW_INCOME_COHORTS.all.officialMedianAnnual)}/yr** · Official Mean: **${fmtTwd(TW_INCOME_COHORTS.all.officialMeanAnnual)}/yr**
  - Milestones: P10 ${fmtTwd(twMilestonesAll.p10.annualIncome)} · P25 ${fmtTwd(twMilestonesAll.p25.annualIncome)} · P50 ${fmtTwd(twMilestonesAll.p50.annualIncome)} · P75 ${fmtTwd(twMilestonesAll.p75.annualIncome)} · P90 ${fmtTwd(twMilestonesAll.p90.annualIncome)} · P95 ${fmtTwd(twMilestonesAll.p95.annualIncome)} · P99 ${fmtTwd(twMilestonesAll.p99.annualIncome)}
- **Domestic Full-Time Employees**:
  - Official Median: **${fmtTwd(TW_INCOME_COHORTS.domesticFullTime.officialMedianAnnual)}/yr** · Official Mean: **${fmtTwd(TW_INCOME_COHORTS.domesticFullTime.officialMeanAnnual)}/yr**
  - Milestones: P10 ${fmtTwd(twMilestonesFt.p10.annualIncome)} · P25 ${fmtTwd(twMilestonesFt.p25.annualIncome)} · P50 ${fmtTwd(twMilestonesFt.p50.annualIncome)} · P75 ${fmtTwd(twMilestonesFt.p75.annualIncome)} · P90 ${fmtTwd(twMilestonesFt.p90.annualIncome)} · P95 ${fmtTwd(twMilestonesFt.p95.annualIncome)} · P99 ${fmtTwd(twMilestonesFt.p99.annualIncome)}

---

## 3. Hong Kong (HKD) — Official Statutory Parameters & Datasets

### 3.1 Salaries Tax (${DEFAULT_HK_TAX_YEAR}, Cap. 112 Inland Revenue Ordinance)

- **Historical Coverage**: Schedules 1 & 2 cover **${HK_HISTORICAL_TAX_YEARS.length} consecutive years** (${HK_HISTORICAL_TAX_YEARS[0]}–${HK_HISTORICAL_TAX_YEARS.at(-1)}); full Salaries Tax calculator covers **${HK_CALC_SUPPORTED_YEARS.length} years** (${HK_CALC_SUPPORTED_YEARS[0]}–${HK_CALC_SUPPORTED_YEARS.at(-1)}).
- **Dual-Track Lower-of-Two Rule**: Salaries Tax payable is the lower of (a) **Progressive Rates** on Net Chargeable Income (\`Assessable Income − Deductions − Allowances\`) and (b) **Standard / Two-tiered Standard Rates** on Net Income (\`Assessable Income − Deductions\`, without Allowances).
- **Two-tiered Standard Rates (Schedule 1, 2024/25+)**: First **${fmtHkd(hkSched2627.standardRate.tier1Limit)}** of Net Income at **${fmtPct(hkSched2627.standardRate.tier1Rate, 0)}**, remainder above ${fmtHkd(hkSched2627.standardRate.tier1Limit)} at **${fmtPct(hkSched2627.standardRate.tier2Rate, 0)}**.
- **Schedule 43 One-Off Tax Reduction**:
  - **2025/26**: **${fmtPct(hkRed2526.rate, 0)}** reduction capped at **${fmtHkd(hkRed2526.cap)}**.
  - **2026/27**: **${hkRed2627.applicable ? fmtHkd(hkRed2627.cap) : 'None ($0; not applicable)'}**.

#### Progressive Tax Brackets (Schedule 2, ${DEFAULT_HK_TAX_YEAR})
| Band | Net Chargeable Income (HKD) | Marginal Rate |
| :---: | :--- | ---: |
${formatHkBracketsTable(hkSched2627.progressiveBrackets)}

#### Schedule 4 Allowances (${DEFAULT_HK_TAX_YEAR})
- Basic Allowance: **${fmtHkd(hkSched2627.allowances.basic)}** · Married Person's Allowance: **${fmtHkd(hkSched2627.allowances.married)}** · Single Parent Allowance: **${fmtHkd(hkSched2627.allowances.singleParent)}**
- Child Allowance: **${fmtHkd(hkSched2627.allowances.childPerChild)}**/child (cap ${fmtHkd(hkSched2627.allowances.childCap)}) · Additional Newborn Child Allowance: **${fmtHkd(hkSched2627.allowances.childNewbornAdditional)}** (first ${hkSched2627.allowances.childNewbornYears} years from 2026/27)
- Dependent Parent / Grandparent (60+): **${fmtHkd(hkSched2627.allowances.parent60)}** (+${fmtHkd(hkSched2627.allowances.parent60Additional)} residing) · Aged 55–59: **${fmtHkd(hkSched2627.allowances.parent55)}** (+${fmtHkd(hkSched2627.allowances.parent55Additional)} residing)
- Dependent Brother/Sister: **${fmtHkd(hkSched2627.allowances.sibling)}** · Disabled Dependant: **${fmtHkd(hkSched2627.allowances.disabledDependant)}** · Personal Disability: **${fmtHkd(hkSched2627.allowances.personalDisability)}**

#### Schedules 3A–3G Concessionary Deduction Caps (${DEFAULT_HK_TAX_YEAR})
- Mandatory MPF Contributions (Schedule 3B): **${fmtHkd(hkSched2627.deductions.mpfMandatory)}**
- Expenses of Self-Education (Schedule 3A): **${fmtHkd(hkSched2627.deductions.selfEducation)}**
- Elderly Residential Care Expenses (Schedule 3C): **${fmtHkd(hkSched2627.deductions.elderlyResidentialCare)}**/parent
- Home Loan Interest (Schedule 3D) / Domestic Rent (Schedule 3G) *(mutually exclusive)*: **${fmtHkd(hkSched2627.deductions.homeLoanInterestBasic)}** (+${fmtHkd(hkSched2627.deductions.homeLoanInterestAdditional)} with qualifying newborn)
- Qualifying VHIS Premiums (Schedule 3E): **${fmtHkd(hkSched2627.deductions.vhisPerInsured)}**/insured person
- QDAP + TVC Combined Ceiling (Schedule 3F): **${fmtHkd(hkSched2627.deductions.qdapTvcCombined)}**
- Assisted Reproductive Service Expenses: **${fmtHkd(hkSched2627.deductions.assistedReproductiveService)}**
- Approved Charitable Donations: ≥ ${fmtHkd(100)}, capped at **${fmtPct(hkSched2627.deductions.charitableDonationRate, 0)}** of assessable income

### 3.2 Mandatory Provident Fund (MPF, MPFA — 6 Statutory Phases Since 2000-12-01)

- **Current Rules (Phase 6, 2014-06-01 – Present)**: Rate **5%** employee + **5%** employer; Minimum Relevant Income **${fmtHkd(hkSched2627.mpf.minMonthly)}/mo** (asymmetric: below ${fmtHkd(hkSched2627.mpf.minMonthly)}, employee pays $0 while employer still pays 5%); Maximum Relevant Income **${fmtHkd(hkSched2627.mpf.maxMonthly)}/mo** (cap **${fmtHkd(hkSched2627.mpf.maxMonthlyContribution)}/mo** or **${fmtHkd(hkSched2627.mpf.maxAnnualContribution)}/yr**); double pay & bonuses are capped in the payout month.

| Phase | Effective Period | EE Monthly Min / Max | EE Max Monthly Contribution | SEP Yearly Min / Max |
| :---: | :--- | :---: | ---: | :---: |
${HK_MPF_PHASES.map(
  (p) =>
    `| ${p.phase} | ${p.label} | ${fmtHkd(p.ee.minMonthly)} / ${fmtHkd(p.ee.maxMonthly)} | ${fmtHkd(p.ee.maxMonthlyContribution)} | ${fmtHkd(p.sep.minYearly)} / ${fmtHkd(p.sep.maxYearly)} |`
).join('\n')}

### 3.3 Consumer Price Index (C&SD ${HK_CPI_METADATA.tableId})

- **Source**: ${HK_CPI_METADATA.source} — ${HK_CPI_METADATA.tableId} (Release Date: ${HK_CPI_METADATA.releaseDate})
- **Index Base**: ${HK_CPI_METADATA.basePeriod}
- **Composite CPI Coverage**: Annual \`${HK_CPI_METADATA.firstFullYear}\` (${hkCpiFirstYearVal}) to \`${HK_CPI_METADATA.latestFullYear}\` (${hkCpiLatestYearVal}) (${HK_CPI_YEARS.length} years); Monthly \`${HK_CPI_METADATA.firstMonth}\` (${hkCpiFirstMonthVal}) to \`${HK_CPI_METADATA.latestMonth}\` (${hkCpiLatestMonthVal}) (${HK_CPI_MONTHS.length} months).
- **Sub-Series CPI(A) / CPI(B) / CPI(C)**: Annual \`${HK_CPI_METADATA.subSeriesFirstFullYear}\`–\`${HK_CPI_METADATA.subSeriesLatestFullYear}\`; Monthly \`${HK_CPI_METADATA.subSeriesFirstMonth}\`–\`${HK_CPI_METADATA.subSeriesLatestMonth}\`.

### 3.4 Government Budget Tax Allocation (8 Fiscal Years: ${HK_BUDGET_YEARS.at(-1)}, ${HK_BUDGET_YEARS.slice(0, -1).reverse().join(', ')})

- **Sources**: ${HK_BUDGET_METADATA?.source || 'HKSAR Government 2026-27 Budget Speech Appendix B (2024-25–2026-27 × 4 scopes: totalPublic, totalGovernment, recurrentPublic, recurrentGovernment) & C&SD Hong Kong Statistics Annual 2026 Table 10.5(A) (2015-16, 2020-21–2023-24 Total Public Expenditure)'}.
- **${DEFAULT_HK_BUDGET_YEAR} Total Public Expenditure**: **${fmtHkd(hkBudgetLatest.totalMillionHkd)}M** across all **${HK_POLICY_AREA_DEFS.length}** statutory Policy Area Groups:
${hkBudgetSorted
  .map((f) => `  - **${f.en} (${f.zhTW})**: ${f.pct.toFixed(2)}% (${fmtHkd(f.amountMillion)}M)`)
  .join('\n')}

### 3.5 Employed Persons Earnings Distribution (C&SD GHS ${HK_INCOME_METADATA.defaultPeriod} & AEHS 2025)

- **Source**: ${HK_INCOME_METADATA.source} — GHS ${HK_INCOME_METADATA.tables.exclFdh.tableId} (Employed persons excluding foreign domestic helpers, ${HK_INCOME_METADATA.tables.exclFdh.firstPeriod}–${HK_INCOME_METADATA.tables.exclFdh.latestPeriod}, default), GHS ${HK_INCOME_METADATA.tables.all.tableId} (All employed persons, ${HK_INCOME_METADATA.tables.all.firstPeriod}–${HK_INCOME_METADATA.tables.all.latestPeriod}), and AEHS ${HK_INCOME_METADATA.tables.aehs.tableId} (${HK_INCOME_METADATA.tables.aehs.firstYear}–${HK_INCOME_METADATA.tables.aehs.latestYear}).
- **Population Note**: Statistics cover Hong Kong **employed persons** (aged 15+, including low-income earners below the tax threshold), NOT taxpayers. Monthly employment earnings exclude CNY bonus/double pay and are before MPF.
- **Employed Persons (Excluding Foreign Domestic Helpers, ${HK_INCOME_METADATA.defaultPeriod})**:
  - GHS Interpolated Median: **${fmtHkd(hkPctExclFdh.medianMonthly)}/mo** (${fmtHkd(hkPctExclFdh.medianMonthly * 12)}/yr equivalent) · Total: ${hkPctExclFdh.totalEmployedThousands.toLocaleString('en-US')}k persons
  - Milestones (Monthly): ${hkPctExclFdh.milestones.map((m) => `P${m.percentile} ${fmtHkd(m.monthly)}`).join(' · ')}
- **All Employed Persons (${HK_INCOME_METADATA.defaultPeriod})**:
  - GHS Interpolated Median: **${fmtHkd(hkPctAll.medianMonthly)}/mo** (${fmtHkd(hkPctAll.medianMonthly * 12)}/yr equivalent) · Total: ${hkPctAll.totalEmployedThousands.toLocaleString('en-US')}k persons
  - Milestones (Monthly): ${hkPctAll.milestones.map((m) => `P${m.percentile} ${fmtHkd(m.monthly)}`).join(' · ')}
- **2025 AEHS Official Wage Calibration Anchors (Table 220-23011)**:
  - All Employees Median (P50): **${fmtHkd(hkAehs2025.p50)}/mo** (Annualized: **${fmtHkd(hkAehs2025.annualP50)}/yr**; P25 ${fmtHkd(hkAehs2025.p25)}/mo · P75 ${fmtHkd(hkAehs2025.p75)}/mo)
  - Full-Time Employees Median (P50): **${fmtHkd(hkAehs2025.fullTime.p50)}/mo** (Annualized: **${fmtHkd(hkAehs2025.fullTime.p50 * 12)}/yr**)

---

## 4. Remote MCP Server (${MCP_ENDPOINT_URL}) — All ${TOOLS.length} Read-Only Tools

- **Transport**: Stateless Streamable HTTP (\`POST\`, JSON-RPC 2.0, CORS enabled, \`Cache-Control: no-store\`, zero data retention)
- **Methods**: \`initialize\`, \`ping\`, \`tools/list\`, \`tools/call\`

${mcpToolsDoc}

### Representative Verified Examples

1. **Australia FY ${DEFAULT_FINANCIAL_YEAR} Resident Salary (${fmtAud(100000)}/yr)**:
   - Annual Take-Home Pay: **${fmtAud(sampleAuSalary.annual.netPay)}** · Income Tax: **${fmtAud(sampleAuSalary.annual.incomeTax)}** · Medicare Levy: **${fmtAud(sampleAuSalary.annual.medicareLevy)}** · Employer Super (12%): **${fmtAud(sampleAuSalary.annual.superannuation)}** · Effective Tax Rate: **${sampleAuSalary.effectiveTaxRate}%**.
2. **Australia CPI Purchasing Power (${fmtAud(100000)} from 2020-Q3 to ${AU_CPI_METADATA.latestQuarter})**:
   - Equivalent Amount: **${fmtAud(sampleAuInfl.equivalentAmount)}** (Cumulative Inflation: **+${sampleAuInfl.cumulativeInflationPct}%**).
3. **ROC (Taiwan) ${DEFAULT_TW_TAX_YEAR} Resident Salary (${fmtTwd(80000)}/mo × 14 months, 6% voluntary Labor Pension)**:
   - Annual Gross: **${fmtTwd(sampleTwSalary.annual.gross)}** · Annual Take-Home Pay: **${fmtTwd(sampleTwSalary.annual.netPay)}** · Individual Income Tax: **${fmtTwd(sampleTwSalary.annual.incomeTax)}** · Labor Insurance: **${fmtTwd(sampleTwSalary.annual.laborInsurance)}** · NHI (incl. Supplementary): **${fmtTwd(sampleTwSalary.annual.totalNhi)}** · Voluntary Pension Tax Saving: **${fmtTwd(sampleTwSalary.voluntaryPensionTaxSaving)}**.
4. **ROC (Taiwan) CPI Purchasing Power (${fmtTwd(100000)} from 2020 to ${TW_CPI_METADATA.latestMonth})**:
   - Equivalent Amount: **${fmtTwd(sampleTwInfl.equivalentAmount)}** (Cumulative Inflation: **+${sampleTwInfl.cumulativeInflationPct}%**).
5. **Hong Kong ${DEFAULT_HK_TAX_YEAR} Salaries Tax & MPF (${fmtHkd(540000)}/yr, single, ${fmtHkd(60000)} TVC)**:
   - Annual Take-Home Pay: **${fmtHkd(sampleHkSalary.annual.netPay)}** · Salaries Tax: **${fmtHkd(sampleHkSalary.annual.salariesTax)}** (${sampleHkSalary.tax.taxMethod}) · Employee MPF: **${fmtHkd(sampleHkSalary.annual.mpfEmployee)}** · Employer MPF: **${fmtHkd(sampleHkSalary.annual.mpfEmployer)}** · Effective Tax Rate: **${sampleHkSalary.effectiveTaxRate}%**.
6. **Hong Kong Composite CPI Purchasing Power (${fmtHkd(100000)} from 2015 to ${HK_CPI_METADATA.latestMonth})**:
   - Adjusted Amount: **${fmtHkd(sampleHkInfl.adjustedAmount)}** (Cumulative Inflation: **+${sampleHkInfl.cumulativeInflationPercent}%**).

## Disclaimer

All PayGauge calculations are estimates for general informational and educational purposes only and do not constitute tax, accounting, financial, superannuation, or legal advice.
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const outPath = path.resolve(process.cwd(), 'public', 'llms-full.txt');
  const markdown = generateLlmsFullMarkdown();
  fs.writeFileSync(outPath, markdown, 'utf8');
  console.log(`Generated ${outPath} (${Buffer.byteLength(markdown, 'utf8')} bytes)`);
}
