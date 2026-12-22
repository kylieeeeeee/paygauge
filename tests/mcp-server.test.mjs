// tests/mcp-server.test.mjs
// Automated unit & integration test suite for PayGauge Remote MCP Server (/api/mcp).
// Verifies JSON-RPC 2.0 compliance, tools/list returning exact 10 read-only tools (5 AU + 5 TW),
// and tools/call output parity against src/lib/au/ and src/lib/tw/ calculation engines.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { TOOLS, handleMcpMessage } from '../api/mcp.js';
import { calculateAuSalary } from '../src/lib/au-tax.js';
import {
  calculatePurchasingPower,
  compareNominalVsRealSalary,
} from '../src/lib/au/inflation.js';
import {
  calculateTaxAllocation,
  calculateTaxAllocationFromSalary,
} from '../src/lib/au/tax-allocation.js';
import { calculateIncomePercentile } from '../src/lib/au/income-percentile.js';
import { analyzeTaxInsights } from '../src/lib/au/tax-cliff-radar.js';
import { calculateTwSalary } from '../src/lib/tw/tw-tax.js';
import {
  calculateTwPurchasingPower,
  compareTwNominalVsRealSalary,
} from '../src/lib/tw/tw-cpi.js';
import {
  calculateTwTaxAllocation,
  calculateTwTaxAllocationFromSalary,
} from '../src/lib/tw/tw-tax-allocation.js';
import { calculateTwIncomePercentile } from '../src/lib/tw/tw-income-percentile.js';
import { getHistoricalTwTaxSchedule } from '../src/lib/tw/tw-historical-tax-data.js';
import { getTwNonResWithholdingRuleForYear } from '../src/lib/tw/tw-nonres-withholding-history.js';

const EXPECTED_TOOL_NAMES = [
  'calculate_au_salary',
  'calculate_au_inflation',
  'calculate_au_tax_allocation',
  'calculate_au_income_percentile',
  'analyze_au_tax_insights',
  'calculate_tw_salary',
  'calculate_tw_inflation',
  'calculate_tw_tax_allocation',
  'calculate_tw_income_percentile',
  'get_tw_tax_rates',
];

function callTool(name, args = {}) {
  const res = handleMcpMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args },
  });
  assert.equal(res.jsonrpc, '2.0');
  assert.equal(res.error, undefined, `Unexpected JSON-RPC error: ${JSON.stringify(res.error)}`);
  assert.equal(res.result.isError, false, `Tool ${name} returned isError=true: ${res.result.content?.[0]?.text}`);
  return JSON.parse(res.result.content[0].text);
}

describe('PayGauge Remote MCP Server (/api/mcp — 10 read-only tools)', () => {
  it('registers exact 10 read-only tools (5 AU + 5 TW) in tools/list', () => {
    const res = handleMcpMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal(res.result.tools.length, 10);
    assert.deepEqual(
      res.result.tools.map((t) => t.name),
      EXPECTED_TOOL_NAMES
    );
    assert.equal(TOOLS.length, 10);
    for (const tool of res.result.tools) {
      assert.equal(tool.inputSchema.type, 'object');
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.destructiveHint, false);
    }
  });

  it('keeps all 5 Australia tools 100% backward compatible with src/lib/au/', () => {
    const auSalaryArgs = { amount: 120000, financialYear: '2026-27', residency: 'resident', hasHelpDebt: true };
    const auSalary = callTool('calculate_au_salary', auSalaryArgs);
    assert.deepEqual(auSalary.annual, calculateAuSalary(auSalaryArgs).annual);
    assert.equal(auSalary.currency, 'AUD');

    const auInflArgs = { mode: 'purchasing_power', amount: 100000, fromPeriod: '2020-Q3', toPeriod: '2026-Q3' };
    const auInfl = callTool('calculate_au_inflation', auInflArgs);
    assert.equal(auInfl.equivalentAmount, calculatePurchasingPower(auInflArgs).equivalentAmount);

    const auRwArgs = { mode: 'real_wage_check', pastSalary: 85000, currentSalary: 105000, pastPeriod: '2021-Q3', currentPeriod: '2026-Q3' };
    const auRw = callTool('calculate_au_inflation', auRwArgs);
    assert.equal(auRw.realChangePct, compareNominalVsRealSalary(auRwArgs).realChangePct);

    const auAlloc = callTool('calculate_au_tax_allocation', { totalTaxAmount: 25000, includeMedicareLevy: true });
    assert.deepEqual(auAlloc.totals, calculateTaxAllocation(25000, { includeMedicareLevy: true }).totals);
    const auAllocSal = callTool('calculate_au_tax_allocation', { annualSalary: 110000, financialYear: '2026-27' });
    assert.deepEqual(auAllocSal.totals, calculateTaxAllocationFromSalary({ amount: 110000, financialYear: '2026-27', residency: 'resident' }, {}).totals);

    const auPct = callTool('calculate_au_income_percentile', { annualIncome: 120000, cohort: 'fullTime' });
    assert.equal(auPct.percentile, calculateIncomePercentile(120000, { cohort: 'fullTime' }).percentile);

    const auInsightsArgs = { amount: 106000, financialYear: '2026-27', residency: 'resident', hasPrivateHospitalCover: false };
    const auInsights = callTool('analyze_au_tax_insights', auInsightsArgs);
    assert.deepEqual(auInsights.mlsCliff, analyzeTaxInsights(auInsightsArgs).mlsCliff);
  });

  it('calculate_tw_salary matches src/lib/tw/tw-tax.js for both resident and 183-day non-resident', () => {
    const residentArgs = {
      amount: 80000,
      year: '2027',
      inputMode: 'monthly',
      guaranteedMonths: 14,
      extraBonus: 200000,
      voluntaryPensionRate: 0.06,
      nhiDependents: 1,
      residency: 'resident',
    };
    const expectedRes = calculateTwSalary(residentArgs);
    const actualRes = callTool('calculate_tw_salary', residentArgs);
    assert.equal(actualRes.currency, 'TWD');
    assert.deepEqual(actualRes.annual, expectedRes.annual);
    assert.deepEqual(actualRes.monthly, expectedRes.monthly);
    assert.equal(actualRes.voluntaryPensionTaxSaving, expectedRes.voluntaryPensionTaxSaving);
    assert.ok(actualRes.annual.supplementaryNhi > 0, 'Expected Supplementary NHI on large bonus');

    const nonResArgs = {
      amount: 60000,
      year: '2027',
      inputMode: 'monthly',
      residency: 'non_resident',
    };
    const expectedNonRes = calculateTwSalary(nonResArgs);
    const actualNonRes = callTool('calculate_tw_salary', nonResArgs);
    assert.equal(actualNonRes.residency, 'nonResident');
    assert.equal(actualNonRes.annual.incomeTax, expectedNonRes.annual.incomeTax);
    assert.equal(actualNonRes.tax.nonResidentRegularMonthRate, 0.18);
  });

  it('calculate_tw_inflation matches src/lib/tw/tw-cpi.js for purchasing_power and real_wage_check', () => {
    const ppArgs = { mode: 'purchasing_power', amount: 100000, fromPeriod: '2000', toPeriod: '2026-11' };
    const ppActual = callTool('calculate_tw_inflation', ppArgs);
    const ppExpected = calculateTwPurchasingPower(ppArgs);
    assert.equal(ppActual.currency, 'TWD');
    assert.equal(ppActual.equivalentAmount, ppExpected.equivalentAmount);
    assert.equal(ppActual.cumulativeInflationPct, ppExpected.cumulativeInflationPct);

    const rwArgs = {
      mode: 'real_wage_check',
      pastSalary: 600000,
      currentSalary: 720000,
      pastPeriod: '2020',
      currentPeriod: '2026-11',
    };
    const rwActual = callTool('calculate_tw_inflation', rwArgs);
    const rwExpected = compareTwNominalVsRealSalary(rwArgs);
    assert.equal(rwActual.realChangePct, rwExpected.realChangePct);
    assert.equal(rwActual.breakEvenSalary, rwExpected.breakEvenSalary);
    assert.equal(rwActual.status, rwExpected.status);
  });

  it('calculate_tw_tax_allocation matches src/lib/tw/tw-tax-allocation.js for direct tax and annualSalary', () => {
    const directActual = callTool('calculate_tw_tax_allocation', { totalTaxAmount: 100000, year: '2027' });
    const directExpected = calculateTwTaxAllocation(100000, { year: '2027' });
    assert.equal(directActual.currency, 'TWD');
    assert.equal(directActual.categories.length, 9);
    assert.deepEqual(directActual.totals, directExpected.totals);

    const salaryActual = callTool('calculate_tw_tax_allocation', { annualSalary: 1200000, year: '2026', taxYear: '2026' });
    const salaryExpected = calculateTwTaxAllocationFromSalary(
      { amount: 1200000, inputMode: 'annual', year: '2026', residency: 'resident', filingStatus: 'single' },
      { year: '2026' }
    );
    assert.deepEqual(salaryActual.totals, salaryExpected.totals);
  });

  it('calculate_tw_income_percentile matches src/lib/tw/tw-income-percentile.js', () => {
    const actual = callTool('calculate_tw_income_percentile', { annualIncome: 1000000, basis: 'domesticFullTime' });
    const expected = calculateTwIncomePercentile(1000000, 'domesticFullTime');
    assert.equal(actual.currency, 'TWD');
    assert.equal(actual.percentile, expected.percentile);
    assert.equal(actual.topPercent, expected.topPercent);
    assert.deepEqual(actual.vsMedian, expected.vsMedian);
    assert.deepEqual(actual.vsMean, expected.vsMean);
    assert.equal(actual.distributionCurve, undefined);
  });

  it('get_tw_tax_rates returns accurate 1990–2027 resident brackets, non-resident rules, and 2013–2027 social insurance summaries', () => {
    const r2027 = callTool('get_tw_tax_rates', { year: 2027, includeNonResidentHistory: true });
    assert.equal(r2027.year, 2027);
    assert.equal(r2027.rocYear, 116);
    assert.deepEqual(r2027.residentIncomeTax, getHistoricalTwTaxSchedule(2027));
    assert.equal(r2027.nonResidentWithholding.monthlyThreshold, getTwNonResWithholdingRuleForYear(2027).monthlyThreshold);
    assert.equal(r2027.nonResidentHistory.length, 19);
    assert.equal(r2027.socialInsurance.laborInsurance.maxInsuredSalary, 45800);
    assert.equal(r2027.socialInsurance.nhi.supplementaryRate, 0.0211);
    assert.equal(r2027.socialInsurance.laborPension.maxInsuredWage, 150000);
    assert.equal(r2027.socialInsuranceAndPension.laborInsurance.maxInsuredSalary, 45800);
    assert.equal(r2027.socialInsuranceAndPension.nhi.supplementaryRate, 0.0211);
    assert.equal(r2027.socialInsuranceAndPension.laborPension.maxMonthlyInsuredWage, 150000);

    const r2025 = callTool('get_tw_tax_rates', { year: 2025 });
    assert.equal(r2025.year, 2025);
    assert.equal(r2025.socialInsurance.year, '2025');
    assert.equal(r2025.socialInsurance.laborInsurance.maxInsuredSalary, 45800);
    assert.equal(r2025.socialInsurance.nhi.rate, 0.0517);
    assert.equal(r2025.socialInsurance.nhi.supplementaryRate, 0.0211);

    const r2013 = callTool('get_tw_tax_rates', { year: 2013 });
    assert.equal(r2013.year, 2013);
    assert.equal(r2013.socialInsurance.year, '2013');
    assert.equal(r2013.socialInsurance.laborInsurance.maxInsuredSalary, 43900);
    assert.equal(r2013.socialInsurance.nhi.rate, 0.0491);
    assert.equal(r2013.socialInsurance.nhi.supplementaryRate, 0.02);

    const r1995 = callTool('get_tw_tax_rates', { year: '1995' });
    assert.equal(r1995.year, 1995);
    assert.equal(r1995.nonResidentWithholding.isFlatOnly, true);
    assert.equal(r1995.nonResidentWithholding.highRate, 0.2);
    assert.equal(r1995.socialInsurance, null);
    assert.equal(r1995.socialInsuranceAndPension, null);
  });

  it('calculate_tw_salary supports historical 2013–2025 years (e.g. 2016 45% bracket & 2013 LI cap)', () => {
    const exp2016 = calculateTwSalary({
      amount: 12000000,
      year: '2016',
      inputMode: 'annual',
      residency: 'resident',
    });
    const res2016 = callTool('calculate_tw_salary', {
      amount: 12000000,
      year: 2016,
      inputMode: 'annual',
      residency: 'resident',
    });
    assert.equal(res2016.year, '2016');
    assert.equal(res2016.marginalTaxRate, 0.45);
    assert.equal(res2016.tiers.laborInsurance.insuredSalary, 45800);
    assert.equal(res2016.tiers.nhi.insuredAmount, 182000);
    assert.equal(res2016.tiers.nhi.employeeMonthly, exp2016.tiers.nhi.employeeMonthly);
    assert.equal(res2016.tiers.nhi.sourceYear, '2016');

    const exp2013 = calculateTwSalary({
      amount: 60000,
      year: '2013',
      inputMode: 'monthly',
      residency: 'resident',
    });
    const res2013 = callTool('calculate_tw_salary', {
      amount: 60000,
      year: 2013,
      inputMode: 'monthly',
      residency: 'resident',
    });
    assert.equal(res2013.year, '2013');
    assert.equal(res2013.tiers.laborInsurance.insuredSalary, 43900);
    assert.equal(res2013.tiers.nhi.employeeMonthly, exp2013.tiers.nhi.employeeMonthly);
    assert.equal(res2013.tiers.nhi.sourceYear, '2013');
  });

  it('returns isError=true on invalid ROC (Taiwan) tool arguments', () => {
    const bad = handleMcpMessage({
      jsonrpc: '2.0',
      id: 99,
      method: 'tools/call',
      params: { name: 'calculate_tw_salary', arguments: { amount: -100 } },
    });
    assert.equal(bad.result.isError, true);

    const badYear = handleMcpMessage({
      jsonrpc: '2.0',
      id: 100,
      method: 'tools/call',
      params: { name: 'get_tw_tax_rates', arguments: { year: 1980 } },
    });
    assert.equal(badYear.result.isError, true);
  });
});
