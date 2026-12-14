// scripts/verify-budget.mjs
// Run with: node scripts/verify-budget.mjs
// Verifies Australian Federal Budget FY 2026-27 expenditure proportions,
// boundary cases ($0), and rounding reconciliation, and prints:
//   1. Complete official expenditure amounts & percentages table (Table 6.3)
//   2. $25,000 annual income tax allocation breakdown (Year / Month / Week / Day)
//   3. Sample au-tax.js integration comparison (Income Tax only vs + Medicare Levy)

import assert from 'node:assert/strict';

import { calculateAuSalary } from '../src/lib/au-tax.js';
import {
  AU_BUDGET_FUNCTIONS,
  AU_BUDGET_METADATA,
  TAX_ALLOCATION_BASIS,
  calculateTaxAllocation,
} from '../src/lib/au/tax-allocation.js';

function fmtAud(n) {
  return (
    '$' +
    n.toLocaleString('en-AU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function fmtAudInt(n) {
  return '$' + Math.round(n).toLocaleString('en-AU');
}

function fmtMillions(m) {
  return `$${m.toLocaleString('en-AU')}m`;
}

function sumCents(arr) {
  return arr.reduce((s, v) => s + Math.round(v * 100), 0);
}

// ---------------------------------------------------------------------------
// 1. Automated Verification Assertions
// ---------------------------------------------------------------------------

const shareSum = AU_BUDGET_FUNCTIONS.reduce((s, c) => s + c.share, 0);
const exactPctSum = AU_BUDGET_FUNCTIONS.reduce((s, c) => s + c.percentage, 0);
const displayPctBpSum = AU_BUDGET_FUNCTIONS.reduce(
  (s, c) => s + Math.round(c.displayPercentage * 100),
  0
);

assert.ok(Math.abs(shareSum - 1) < 1e-12, `Expected share sum = 1, got ${shareSum}`);
assert.ok(Math.abs(exactPctSum - 100) < 1e-10, `Expected exact % sum = 100, got ${exactPctSum}`);
assert.equal(displayPctBpSum, 10000, `Expected display % sum = 100.00%, got ${displayPctBpSum / 100}%`);

// $0 edge case check
const zeroResult = calculateTaxAllocation(0);
assert.equal(zeroResult.totals.annual, 0);
assert.equal(zeroResult.categories.length, 14);
assert.ok(zeroResult.categories.every((c) => c.annual === 0 && c.monthly === 0 && c.weekly === 0 && c.daily === 0));

// $25,000 standard allocation check
const sample25k = calculateTaxAllocation(25000);
assert.equal(sumCents(sample25k.categories.map((c) => c.annual)), 2500000);
assert.equal(
  sumCents(sample25k.categories.map((c) => c.monthly)),
  Math.round(sample25k.totals.monthly * 100)
);
assert.equal(
  sumCents(sample25k.categories.map((c) => c.weekly)),
  Math.round(sample25k.totals.weekly * 100)
);
assert.equal(
  sumCents(sample25k.categories.map((c) => c.daily)),
  Math.round(sample25k.totals.daily * 100)
);
assert.equal(
  sample25k.categories.reduce((s, c) => s + c.annualRounded, 0),
  25000
);

// au-tax.js integration check ($110,000 FY 2026-27 resident)
const sampleSalary = calculateAuSalary({
  amount: 110000,
  residency: 'resident',
  financialYear: '2026-27',
});
const allocIncomeOnly = calculateTaxAllocation(sampleSalary, { includeMedicareLevy: false });
const allocWithMedicare = calculateTaxAllocation(sampleSalary, { includeMedicareLevy: true });
assert.equal(allocIncomeOnly.taxBasis.code, TAX_ALLOCATION_BASIS.INCOME_TAX_ONLY);
assert.equal(allocWithMedicare.taxBasis.code, TAX_ALLOCATION_BASIS.INCOME_TAX_AND_MEDICARE);
assert.equal(
  sumCents(allocIncomeOnly.categories.map((c) => c.annual)),
  Math.round(sampleSalary.annual.incomeTax * 100)
);
assert.equal(
  sumCents(allocWithMedicare.categories.map((c) => c.annual)),
  Math.round((sampleSalary.annual.incomeTax + sampleSalary.annual.medicareLevy) * 100)
);

// ---------------------------------------------------------------------------
// 2. Reconciliation Printout
// ---------------------------------------------------------------------------

console.log('========================================================================================');
console.log('Australian Federal Budget Data Summary (Official Source Verification)');
console.log('========================================================================================');
console.log(`Source           : ${AU_BUDGET_METADATA.source}`);
console.log(`Publication      : ${AU_BUDGET_METADATA.publication}`);
console.log(`Statement        : ${AU_BUDGET_METADATA.statement}`);
console.log(`Table            : ${AU_BUDGET_METADATA.table} (Page ${AU_BUDGET_METADATA.documentPage})`);
console.log(`Target FY        : ${AU_BUDGET_METADATA.financialYear}`);
console.log(`Basis            : ${AU_BUDGET_METADATA.basis}`);
console.log(`Published Total  : ${fmtMillions(AU_BUDGET_METADATA.publishedTotalExpensesMillions)}`);
console.log(
  `Sum of 14 Rows   : ${fmtMillions(AU_BUDGET_METADATA.sumOfFunctionsMillions)} (Table rounding diff: +$${AU_BUDGET_METADATA.tableRoundingDifferenceMillions}m)`
);
console.log(
  `Assertions       : PASS (shareSum=${shareSum.toFixed(15)}, displayPctSum=${(displayPctBpSum / 100).toFixed(2)}%, $0 edge PASS, $25,000 zero-drift PASS)`
);

console.log('\n========================================================================================');
console.log('1. Official FY 2026-27 Expenses by Function (Table 6.3 Reconciliation)');
console.log('========================================================================================');

const officialTableRows = AU_BUDGET_FUNCTIONS.map((fn, idx) => ({
  Rank: idx + 1,
  'Official Function (EN)': fn.nameEn,
  '繁體中文名稱': fn.nameZh,
  'FY 2026-27 ($m)': fmtMillions(fn.amountMillions),
  'Exact %': `${fn.percentage.toFixed(4)}%`,
  'Display % (2dp)': `${fn.displayPercentage.toFixed(2)}%`,
  'Stmt 6 (1dp)': `${fn.percentage.toFixed(1)}%`,
}));

officialTableRows.push({
  Rank: '-',
  'Official Function (EN)': 'Sum of 14 functions',
  '繁體中文名稱': '14 項功能支出加總',
  'FY 2026-27 ($m)': fmtMillions(AU_BUDGET_METADATA.sumOfFunctionsMillions),
  'Exact %': `${exactPctSum.toFixed(4)}%`,
  'Display % (2dp)': `${(displayPctBpSum / 100).toFixed(2)}%`,
  'Stmt 6 (1dp)': '-',
});

officialTableRows.push({
  Rank: '-',
  'Official Function (EN)': 'Published Total expenses (Table 6.3)',
  '繁體中文名稱': '官方表列總支出（四捨五入差額 -$2m）',
  'FY 2026-27 ($m)': fmtMillions(AU_BUDGET_METADATA.publishedTotalExpensesMillions),
  'Exact %': '-',
  'Display % (2dp)': '-',
  'Stmt 6 (1dp)': '-',
});

console.table(officialTableRows);

console.log('\n========================================================================================');
console.log('2. Sample Tax Allocation Breakdown — Annual Income Tax = $25,000.00');
console.log(`   Basis: ${sample25k.taxBasis.labelZh}`);
console.log('========================================================================================');

const breakdownRows = sample25k.categories.map((c, idx) => ({
  Rank: idx + 1,
  'Function (EN)': c.nameEn,
  '支出類別': c.nameZh,
  '佔比': `${c.displayPercentage.toFixed(2)}%`,
  '年金額 ($)': fmtAud(c.annual),
  '年整數 ($)': fmtAudInt(c.annualRounded),
  '月金額 ($)': fmtAud(c.monthly),
  '週金額 ($)': fmtAud(c.weekly),
  '日金額 ($)': fmtAud(c.daily),
}));

breakdownRows.push({
  Rank: '-',
  'Function (EN)': 'TOTAL (Zero rounding drift)',
  '支出類別': '加總對帳（零誤差）',
  '佔比': `${sample25k.totals.displayPercentage.toFixed(2)}%`,
  '年金額 ($)': fmtAud(sample25k.categories.reduce((s, c) => s + c.annual, 0)),
  '年整數 ($)': fmtAudInt(sample25k.categories.reduce((s, c) => s + c.annualRounded, 0)),
  '月金額 ($)': fmtAud(sample25k.categories.reduce((s, c) => s + c.monthly, 0)),
  '週金額 ($)': fmtAud(sample25k.categories.reduce((s, c) => s + c.weekly, 0)),
  '日金額 ($)': fmtAud(sample25k.categories.reduce((s, c) => s + c.daily, 0)),
});

console.table(breakdownRows);

console.log('\n========================================================================================');
console.log('3. Integration Check with src/lib/au-tax.js (FY 2026-27 Resident, Gross $110,000)');
console.log('========================================================================================');
console.table([
  {
    Mode: 'Income Tax Only',
    '計算口徑': allocIncomeOnly.taxBasis.labelZh,
    '納入稅額': fmtAud(allocIncomeOnly.inputTaxAmount),
    'Top 1 (社福)': fmtAud(allocIncomeOnly.categories[0].annual),
    'Top 2 (其他用途)': fmtAud(allocIncomeOnly.categories[1].annual),
    'Top 3 (醫療)': fmtAud(allocIncomeOnly.categories[2].annual),
    '加總驗證': fmtAud(allocIncomeOnly.categories.reduce((s, c) => s + c.annual, 0)),
  },
  {
    Mode: 'Income Tax + Medicare',
    '計算口徑': allocWithMedicare.taxBasis.labelZh,
    '納入稅額': fmtAud(allocWithMedicare.inputTaxAmount),
    'Top 1 (社福)': fmtAud(allocWithMedicare.categories[0].annual),
    'Top 2 (其他用途)': fmtAud(allocWithMedicare.categories[1].annual),
    'Top 3 (醫療)': fmtAud(allocWithMedicare.categories[2].annual),
    '加總驗證': fmtAud(allocWithMedicare.categories.reduce((s, c) => s + c.annual, 0)),
  },
]);
