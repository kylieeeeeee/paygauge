// scripts/verify-mcp.mjs
// Local end-to-end verification script for PayGauge Remote MCP Server (/api/mcp).
// Spins up an ephemeral in-process HTTP server wrapping `api/mcp.js`, tests Streamable HTTP
// transport, CORS, JSON-RPC 2.0 compliance, error handling, and verifies 100% output parity
// against the underlying `src/lib/` calculation engines.

import assert from 'node:assert/strict';
import http from 'node:http';

import handler from '../api/mcp.js';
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
import { calculateTwPurchasingPower } from '../src/lib/tw/tw-cpi.js';
import { calculateTwTaxAllocation } from '../src/lib/tw/tw-tax-allocation.js';
import { calculateTwIncomePercentile } from '../src/lib/tw/tw-income-percentile.js';
import { getHistoricalTwTaxSchedule } from '../src/lib/tw/tw-historical-tax-data.js';

const EXPECTED_TOOLS = [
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

let passed = 0;

async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

async function postRpc(baseUrl, payload) {
  const res = await fetch(`${baseUrl}/api/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { res, json, text };
}

function parseToolPayload(rpcResponse) {
  assert.equal(rpcResponse.jsonrpc, '2.0');
  assert.equal(rpcResponse.error, undefined, `Unexpected JSON-RPC error: ${JSON.stringify(rpcResponse.error)}`);
  assert.equal(rpcResponse.result.isError, false);
  assert.ok(Array.isArray(rpcResponse.result.content) && rpcResponse.result.content.length === 1);
  assert.equal(rpcResponse.result.content[0].type, 'text');
  return JSON.parse(rpcResponse.result.content[0].text);
}

const server = http.createServer((req, res) => {
  handler(req, res).catch((err) => {
    res.statusCode = 500;
    res.end(String(err));
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

console.log(`Running PayGauge MCP Server verification against ${baseUrl}/api/mcp ...\n`);

try {
  await check('OPTIONS preflight returns 204 with CORS and no-store headers', async () => {
    const res = await fetch(`${baseUrl}/api/mcp`, { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.match(res.headers.get('access-control-allow-methods') || '', /POST/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });

  await check('GET returns 405 Method Not Allowed for stateless Streamable HTTP', async () => {
    const res = await fetch(`${baseUrl}/api/mcp`, { method: 'GET' });
    assert.equal(res.status, 405);
    assert.match(res.headers.get('allow') || '', /POST/);
    const json = await res.json();
    assert.equal(json.jsonrpc, '2.0');
    assert.equal(json.error.code, -32000);
  });

  await check('POST with malformed JSON returns 400 and JSON-RPC -32700 Parse error', async () => {
    const res = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error.code, -32700);
  });

  await check('initialize negotiates protocolVersion and advertises tools capability', async () => {
    const { res, json } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'verify-mcp', version: '1.0.0' },
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(json.id, 1);
    assert.equal(json.result.protocolVersion, '2025-03-26');
    assert.equal(json.result.serverInfo.name, 'paygauge-au-mcp');
    assert.deepEqual(json.result.capabilities.tools, { listChanged: false });
  });

  await check('notifications/initialized returns 202 Accepted with empty body', async () => {
    const { res, text } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    });
    assert.equal(res.status, 202);
    assert.equal(text, '');
  });

  await check('ping returns empty result object', async () => {
    const { res, json } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 2,
      method: 'ping',
    });
    assert.equal(res.status, 200);
    assert.deepEqual(json.result, {});
  });

  await check('tools/list registers all 10 read-only tools (5 AU + 5 TW) with JSON Schemas', async () => {
    const { res, json } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/list',
    });
    assert.equal(res.status, 200);
    const names = json.result.tools.map((t) => t.name);
    assert.deepEqual(names, EXPECTED_TOOLS);
    for (const tool of json.result.tools) {
      assert.equal(tool.inputSchema.type, 'object');
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.destructiveHint, false);
    }
  });

  await check('tools/call calculate_au_salary matches src/lib/au-tax.js exactly', async () => {
    const input = {
      amount: 120000,
      financialYear: '2026-27',
      residency: 'resident',
      hasHelpDebt: true,
      hasPrivateHospitalCover: false,
      salarySacrifice: 5000,
    };
    const expected = calculateAuSalary(input);
    const { res, json } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'calculate_au_salary', arguments: input },
    });
    assert.equal(res.status, 200);
    const actual = parseToolPayload(json);
    assert.equal(actual.financialYear, expected.financialYear);
    assert.equal(actual.effectiveTaxRate, expected.effectiveTaxRate);
    assert.deepEqual(actual.annual, expected.annual);
    assert.deepEqual(actual.monthly, expected.monthly);
    assert.deepEqual(actual.fortnightly, expected.fortnightly);
    assert.deepEqual(actual.weekly, expected.weekly);
    assert.deepEqual(actual.salarySacrificeSavings, expected.salarySacrificeSavings);
    assert.deepEqual(actual.flags, expected.flags);
    assert.ok(actual.sources.residentTaxRates.qc === 'QC 73320');
  });

  await check('tools/call calculate_au_inflation (purchasing_power & real_wage_check) matches src/lib/au/inflation.js', async () => {
    const ppInput = { mode: 'purchasing_power', amount: 100000, fromPeriod: '2020-Q3', toPeriod: '2026-Q3' };
    const ppExpected = calculatePurchasingPower(ppInput);
    const ppRes = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'calculate_au_inflation', arguments: ppInput },
    });
    const ppActual = parseToolPayload(ppRes.json);
    assert.equal(ppActual.equivalentAmount, ppExpected.equivalentAmount);
    assert.equal(ppActual.cumulativeInflationPct, ppExpected.cumulativeInflationPct);
    assert.equal(ppActual.cagrPct, ppExpected.cagrPct);

    const rwInput = {
      mode: 'real_wage_check',
      pastSalary: 85000,
      currentSalary: 105000,
      pastPeriod: '2021-Q3',
      currentPeriod: '2026-Q3',
    };
    const rwExpected = compareNominalVsRealSalary(rwInput);
    const rwRes = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'calculate_au_inflation', arguments: rwInput },
    });
    const rwActual = parseToolPayload(rwRes.json);
    assert.equal(rwActual.breakEvenSalary, rwExpected.breakEvenSalary);
    assert.equal(rwActual.realChangePct, rwExpected.realChangePct);
    assert.equal(rwActual.realGapAmount, rwExpected.realGapAmount);
    assert.equal(rwActual.status, rwExpected.status);
  });

  await check('tools/call calculate_au_tax_allocation (direct & salary) matches src/lib/au/tax-allocation.js', async () => {
    const directExpected = calculateTaxAllocation(25000, { includeMedicareLevy: true });
    const directRes = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'calculate_au_tax_allocation',
        arguments: { totalTaxAmount: 25000, includeMedicareLevy: true },
      },
    });
    const directActual = parseToolPayload(directRes.json);
    assert.deepEqual(directActual.totals, directExpected.totals);
    assert.deepEqual(directActual.categories, directExpected.categories);

    const salaryExpected = calculateTaxAllocationFromSalary(
      { amount: 110000, financialYear: '2026-27', residency: 'resident' },
      { includeMedicareLevy: true }
    );
    const salaryRes = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'calculate_au_tax_allocation',
        arguments: { annualSalary: 110000, financialYear: '2026-27', includeMedicareLevy: true },
      },
    });
    const salaryActual = parseToolPayload(salaryRes.json);
    assert.deepEqual(salaryActual.totals, salaryExpected.totals);
    assert.equal(salaryActual.categories.length, 14);
  });

  await check('tools/call calculate_au_income_percentile matches src/lib/au/income-percentile.js', async () => {
    const expected = calculateIncomePercentile(120000, { cohort: 'fullTime' });
    const { json } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: {
        name: 'calculate_au_income_percentile',
        arguments: { annualIncome: 120000, cohort: 'fullTime' },
      },
    });
    const actual = parseToolPayload(json);
    assert.equal(actual.percentile, expected.percentile);
    assert.equal(actual.topPercent, expected.topPercent);
    assert.deepEqual(actual.vsMedian, expected.vsMedian);
    assert.deepEqual(actual.vsMean, expected.vsMean);
    assert.deepEqual(actual.milestones, expected.milestones);
    assert.equal(actual.distributionCurve, undefined);
  });

  await check('tools/call analyze_au_tax_insights matches src/lib/au/tax-cliff-radar.js', async () => {
    const input = {
      amount: 106000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
    };
    const expected = analyzeTaxInsights(input);
    const { json } = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 10,
      method: 'tools/call',
      params: { name: 'analyze_au_tax_insights', arguments: input },
    });
    const actual = parseToolPayload(json);
    assert.deepEqual(actual.mlsCliff, expected.mlsCliff);
    assert.deepEqual(actual.marginalBracketJump, expected.marginalBracketJump);
    assert.deepEqual(actual.superSweetSpot, expected.superSweetSpot);
    assert.equal(actual.mlsCliff.status, 'in_cliff_zone');
  });

  await check('tools/call 5 ROC (Taiwan) tools match src/lib/tw/ engines', async () => {
    const twSalArgs = { amount: 80000, year: '2027', inputMode: 'monthly', guaranteedMonths: 14, voluntaryPensionRate: 0.06 };
    const twSal = parseToolPayload((await postRpc(baseUrl, { jsonrpc: '2.0', id: 20, method: 'tools/call', params: { name: 'calculate_tw_salary', arguments: twSalArgs } })).json);
    assert.deepEqual(twSal.annual, calculateTwSalary(twSalArgs).annual);

    const twInfArgs = { mode: 'purchasing_power', amount: 100000, fromPeriod: '2000', toPeriod: '2026-11' };
    const twInf = parseToolPayload((await postRpc(baseUrl, { jsonrpc: '2.0', id: 21, method: 'tools/call', params: { name: 'calculate_tw_inflation', arguments: twInfArgs } })).json);
    assert.equal(twInf.equivalentAmount, calculateTwPurchasingPower(twInfArgs).equivalentAmount);

    const twAlloc = parseToolPayload((await postRpc(baseUrl, { jsonrpc: '2.0', id: 22, method: 'tools/call', params: { name: 'calculate_tw_tax_allocation', arguments: { totalTaxAmount: 100000, year: '2027' } } })).json);
    assert.deepEqual(twAlloc.totals, calculateTwTaxAllocation(100000, { year: '2027' }).totals);

    const twPct = parseToolPayload((await postRpc(baseUrl, { jsonrpc: '2.0', id: 23, method: 'tools/call', params: { name: 'calculate_tw_income_percentile', arguments: { annualIncome: 1000000, basis: 'all' } } })).json);
    assert.equal(twPct.percentile, calculateTwIncomePercentile(1000000, 'all').percentile);

    const twRates = parseToolPayload((await postRpc(baseUrl, { jsonrpc: '2.0', id: 24, method: 'tools/call', params: { name: 'get_tw_tax_rates', arguments: { year: 2027 } } })).json);
    assert.deepEqual(twRates.residentIncomeTax, getHistoricalTwTaxSchedule(2027));
  });

  await check('Error handling returns JSON-RPC -32601/-32602 and tool isError=true for invalid inputs', async () => {
    const unknownMethod = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 11,
      method: 'resources/list',
    });
    assert.equal(unknownMethod.json.error.code, -32601);

    const unknownTool = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 12,
      method: 'tools/call',
      params: { name: 'non_existent_tool', arguments: {} },
    });
    assert.equal(unknownTool.json.error.code, -32602);

    const invalidArgs = await postRpc(baseUrl, {
      jsonrpc: '2.0',
      id: 13,
      method: 'tools/call',
      params: { name: 'calculate_au_salary', arguments: { amount: -500 } },
    });
    assert.equal(invalidArgs.res.status, 200);
    assert.equal(invalidArgs.json.result.isError, true);
  });

  console.log(`\nAll ${passed} MCP verification checks passed.`);
} finally {
  server.close();
}
