// scripts/verify-income.mjs
// Run with: node scripts/verify-income.mjs
// Verifies Australian National Income Percentile monotonicity, boundaries ($0 and $5,000,000),
// and inverse round-trip consistency, and prints:
//   1. Official ABS 6337.0 summary benchmarks & total employee counts
//   2. Key milestone thresholds (P10 / P25 / P50 / P75 / P90 / P95 / P99)
//   3. Percentile breakdown for $50,000, $80,000, $110,000, $150,000, $190,000
//      (both All Employees and Full-Time Employees cohorts)

import assert from 'node:assert/strict';

import {
  AU_INCOME_COHORTS,
  AU_INCOME_METADATA,
  MILESTONE_PERCENTILES,
  calculateIncomePercentile,
  getIncomeForPercentile,
  getIncomeMilestones,
} from '../src/lib/au/income-percentile.js';

function fmtAud(n) {
  const sign = n < 0 ? '-' : '';
  return (
    sign +
    '$' +
    Math.abs(n).toLocaleString('en-AU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function fmtAudInt(n) {
  const sign = n < 0 ? '-' : '';
  return sign + '$' + Math.round(Math.abs(n)).toLocaleString('en-AU');
}

// ---------------------------------------------------------------------------
// 1. Automated Verification Assertions
// ---------------------------------------------------------------------------

// Monotonicity sweep across $0 -> $5,000,000
const sweep = [
  0, 10000, 25000, 50000, 74100, 80000, 90532, 110000, 150000, 190000, 260000, 350000, 1000000,
  5000000,
];
let prevPct = -1;
for (const inc of sweep) {
  const r = calculateIncomePercentile(inc);
  assert.ok(r.exactPercentile > prevPct, `Monotonicity failed at $${inc}`);
  assert.ok(r.exactPercentile >= 0 && r.exactPercentile < 100);
  prevPct = r.exactPercentile;
}

// Boundary checks: $0 and $5,000,000
const rZero = calculateIncomePercentile(0);
assert.equal(rZero.percentile, 0);
assert.equal(rZero.topPercent, 100);

const rFiveM = calculateIncomePercentile(5_000_000);
assert.ok(rFiveM.exactPercentile > 99.99 && rFiveM.exactPercentile < 100);
assert.equal(rFiveM.percentile, 99.99);
assert.equal(rFiveM.topPercent, 0.01);

// Exact P50 median anchor checks (All = $74,100, Full-Time = $90,532)
for (const [cohort, medianAnnual] of [
  ['all', 74100],
  ['fullTime', 90532],
]) {
  const atM = calculateIncomePercentile(medianAnnual, { cohort });
  assert.equal(atM.percentile, 50);
  assert.equal(atM.topPercent, 50);
  assert.equal(atM.exactPercentile, 50);
  assert.equal(getIncomeForPercentile(50, { cohort }), medianAnnual);

  const mMinus100 = calculateIncomePercentile(medianAnnual - 100, { cohort });
  const mMinus1 = calculateIncomePercentile(medianAnnual - 1, { cohort });
  const mPlus1 = calculateIncomePercentile(medianAnnual + 1, { cohort });
  const mPlus100 = calculateIncomePercentile(medianAnnual + 100, { cohort });
  assert.ok(
    mMinus100.exactPercentile < mMinus1.exactPercentile &&
      mMinus1.exactPercentile < 50 &&
      50 < mPlus1.exactPercentile &&
      mPlus1.exactPercentile < mPlus100.exactPercentile
  );
  for (const x of [medianAnnual - 100, medianAnnual - 1, medianAnnual, medianAnnual + 1, medianAnnual + 100]) {
    const p = calculateIncomePercentile(x, { cohort }).exactPercentile;
    assert.ok(Math.abs(getIncomeForPercentile(p, { cohort, round: false }) - x) < 1e-9);
  }
}

// Inverse lookup round-trip check
for (const p of [10, 25, 50, 75, 90, 95, 99]) {
  const inc = getIncomeForPercentile(p);
  const back = calculateIncomePercentile(inc);
  assert.ok(Math.abs(back.exactPercentile - p) < 1e-4, `Inverse mismatch for P${p}`);
}

// ---------------------------------------------------------------------------
// 2. Reconciliation Printout
// ---------------------------------------------------------------------------

const allCohort = AU_INCOME_COHORTS.all;
const ftCohort = AU_INCOME_COHORTS.fullTime;

console.log('========================================================================================');
console.log('ABS 6337.0 Employee Earnings — Official Distribution Summary');
console.log('========================================================================================');
console.log(`Source             : ${AU_INCOME_METADATA.source} — ${AU_INCOME_METADATA.publication}`);
console.log(`Release            : ${AU_INCOME_METADATA.releaseDate}`);
console.log(`Survey Period      : ${AU_INCOME_METADATA.surveyPeriod} (FY ${AU_INCOME_METADATA.applicableFinancialYear})`);
console.log(`Scope              : ${AU_INCOME_METADATA.populationScope}`);
console.log(
  `All Employees      : ${allCohort.totalEmployees.toLocaleString('en-AU')} (Table 7 distribution) / ${allCohort.table1TotalEmployees.toLocaleString('en-AU')} (Table 1 total)`
);
console.log(
  `Full-Time          : ${ftCohort.totalEmployees.toLocaleString('en-AU')} (Table 7 distribution) / ${ftCohort.table1TotalEmployees.toLocaleString('en-AU')} (Table 1 total)`
);
console.log(
  `Official Median    : All = ${fmtAud(allCohort.officialMedianAnnual)}/yr (${fmtAud(allCohort.officialMedianWeekly)}/wk) | Full-Time = ${fmtAud(ftCohort.officialMedianAnnual)}/yr (${fmtAud(ftCohort.officialMedianWeekly)}/wk)`
);
console.log(
  `Official Mean      : All = ${fmtAud(allCohort.officialMeanAnnual)}/yr (${fmtAud(allCohort.officialMeanWeekly)}/wk) | Full-Time = ${fmtAud(ftCohort.officialMeanAnnual)}/yr (${fmtAud(ftCohort.officialMeanWeekly)}/wk)`
);
console.log(
  `Pareto Right Tail  : $260,000+/yr | All alpha=${allCohort.paretoTail.alpha} (R^2=${allCohort.paretoTail.rSquared}) | FT alpha=${ftCohort.paretoTail.alpha} (R^2=${ftCohort.paretoTail.rSquared})`
);
console.log(
  `Assertions         : PASS (monotonicity PASS, $0 -> 0.00%, $5,000,000 -> ${rFiveM.exactPercentile.toFixed(6)}% [display ${rFiveM.percentile}%], inverse round-trip PASS)`
);

console.log('\n========================================================================================');
console.log('1. Key Percentile Milestones (P10 / P25 / P50 / P75 / P90 / P95 / P99)');
console.log('========================================================================================');

const mAll = getIncomeMilestones({ cohort: 'all' });
const mFt = getIncomeMilestones({ cohort: 'fullTime' });

console.table(
  MILESTONE_PERCENTILES.map((p) => {
    const a = mAll[`p${p}`];
    const f = mFt[`p${p}`];
    return {
      Milestone: `P${p}`,
      TopPct: `Top ${100 - p}%`,
      'All Employees ($/yr)': fmtAudInt(a.annualIncome),
      'All ($/wk)': fmtAud(a.weeklyIncome),
      'Full-Time ($/yr)': fmtAudInt(f.annualIncome),
      'Full-Time ($/wk)': fmtAud(f.weeklyIncome),
      Method: a.isTailExtrapolated
        ? 'Pareto Tail'
        : a.isMedianAnchored
          ? 'ABS Median Anchor'
          : 'ABS Linear',
    };
  })
);

console.log('\n========================================================================================');
console.log('2. Sample Salaries — All Australian Employees (Default Cohort)');
console.log('========================================================================================');

const SAMPLE_SALARIES = [50000, 80000, 110000, 150000, 190000];

console.table(
  SAMPLE_SALARIES.map((salary) => {
    const r = calculateIncomePercentile(salary, { cohort: 'all' });
    return {
      AnnualSalary: fmtAudInt(salary),
      Weekly: fmtAud(r.weeklyIncome),
      'Percentile (Beats)': `${r.percentile.toFixed(2)}%`,
      'Top %': `Top ${r.topPercent.toFixed(2)}%`,
      'ABS Bracket (Weekly)': r.bracket.weeklyLabel,
      'vs Official Median': `${r.vsMedian.difference >= 0 ? '+' : ''}${fmtAudInt(r.vsMedian.difference)} (${r.vsMedian.multiple.toFixed(2)}x)`,
      'vs Official Mean': `${r.vsMean.difference >= 0 ? '+' : ''}${fmtAudInt(r.vsMean.difference)} (${r.vsMean.multiple.toFixed(2)}x)`,
    };
  })
);

console.log('\n========================================================================================');
console.log('3. Sample Salaries — Full-Time Australian Employees (Comparison Cohort)');
console.log('========================================================================================');

console.table(
  SAMPLE_SALARIES.map((salary) => {
    const r = calculateIncomePercentile(salary, { cohort: 'fullTime' });
    return {
      AnnualSalary: fmtAudInt(salary),
      Weekly: fmtAud(r.weeklyIncome),
      'Percentile (Beats)': `${r.percentile.toFixed(2)}%`,
      'Top %': `Top ${r.topPercent.toFixed(2)}%`,
      'ABS Bracket (Weekly)': r.bracket.weeklyLabel,
      'vs FT Median': `${r.vsMedian.difference >= 0 ? '+' : ''}${fmtAudInt(r.vsMedian.difference)} (${r.vsMedian.multiple.toFixed(2)}x)`,
      'vs FT Mean': `${r.vsMean.difference >= 0 ? '+' : ''}${fmtAudInt(r.vsMean.difference)} (${r.vsMean.multiple.toFixed(2)}x)`,
    };
  })
);
