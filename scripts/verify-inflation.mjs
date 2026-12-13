// scripts/verify-inflation.mjs
// Run with: node scripts/verify-inflation.mjs
// Prints cross-era reconciliation tables for verifying against the RBA Inflation Calculator
// (https://www.rba.gov.au/calculator/) across both Quarter and Calendar Year modes.

import {
  AU_CPI_METADATA,
  calculatePurchasingPower,
  compareNominalVsRealSalary,
  getSalaryPurchasingPowerTrend,
} from '../src/lib/au/inflation.js';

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

function fmtPct(n) {
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

console.log('====================================================================');
console.log('ABS CPI Data Source Summary');
console.log('====================================================================');
console.log(`Source      : ${AU_CPI_METADATA.source} — ${AU_CPI_METADATA.publication}`);
console.log(`Series      : ${AU_CPI_METADATA.seriesId} (${AU_CPI_METADATA.seriesName})`);
console.log(`Base Period : ${AU_CPI_METADATA.indexReferencePeriod}`);
console.log(
  `Quarters    : ${AU_CPI_METADATA.firstQuarter} (${AU_CPI_METADATA.firstQuarterLabel}) -> ${AU_CPI_METADATA.latestQuarter} (${AU_CPI_METADATA.latestQuarterLabel}), ${AU_CPI_METADATA.quarterCount} obs`
);
console.log(
  `Full Years  : ${AU_CPI_METADATA.firstFullYear} -> ${AU_CPI_METADATA.latestFullYear} (${AU_CPI_METADATA.fullYearCount} years)`
);

console.log('\n====================================================================');
console.log('1. Cross-Era Purchasing Power Reconciliation (Quarterly -> Latest 2026-Q3)');
console.log('   Compare with RBA Inflation Calculator -> "Quarter" mode');
console.log('====================================================================');

const QUARTER_CASES = [
  { label: '2000 -> Latest (26 yrs)', amount: 100, fromPeriod: '2000-Q3', toPeriod: '2026-Q3' },
  { label: '2000 -> Latest ($100k)', amount: 100000, fromPeriod: '2000-Q3', toPeriod: '2026-Q3' },
  { label: '2015 -> Latest (11 yrs)', amount: 100, fromPeriod: '2015-Q3', toPeriod: '2026-Q3' },
  { label: '2015 -> Latest ($100k)', amount: 100000, fromPeriod: '2015-Q3', toPeriod: '2026-Q3' },
  { label: 'Past 5 Years (2021-Q3 -> 2026-Q3)', amount: 100, fromPeriod: '2021-Q3', toPeriod: '2026-Q3' },
  { label: 'Past 5 Years ($100k)', amount: 100000, fromPeriod: '2021-Q3', toPeriod: '2026-Q3' },
];

console.table(
  QUARTER_CASES.map(({ label, amount, fromPeriod, toPeriod }) => {
    const r = calculatePurchasingPower({ amount, fromPeriod, toPeriod });
    return {
      Scenario: label,
      Period: `${r.from.key} -> ${r.to.key}`,
      BaseCPI: r.from.cpi.toFixed(2),
      TargetCPI: r.to.cpi.toFixed(2),
      Years: r.yearsElapsed,
      Original: fmtAud(r.amount),
      Equivalent: fmtAud(r.equivalentAmount),
      Cumulative: fmtPct(r.cumulativeInflationPct),
      CAGR: fmtPct(r.cagrPct),
    };
  })
);

console.log('\n====================================================================');
console.log('2. Cross-Era Purchasing Power Reconciliation (Calendar Year -> Latest Full Year 2025)');
console.log('   Compare with RBA Inflation Calculator -> "Calendar Year" mode');
console.log('====================================================================');

const ANNUAL_CASES = [
  { label: '2000 -> 2025 (25 yrs)', amount: 100, fromPeriod: 2000, toPeriod: 2025 },
  { label: '2015 -> 2025 (10 yrs)', amount: 100, fromPeriod: 2015, toPeriod: 2025 },
  { label: 'Past 5 Full Years (2020 -> 2025)', amount: 100, fromPeriod: 2020, toPeriod: 2025 },
];

console.table(
  ANNUAL_CASES.map(({ label, amount, fromPeriod, toPeriod }) => {
    const r = calculatePurchasingPower({ amount, fromPeriod, toPeriod });
    return {
      Scenario: label,
      Period: `${r.from.key} -> ${r.to.key}`,
      BaseCPI: r.from.cpi.toFixed(4),
      TargetCPI: r.to.cpi.toFixed(4),
      Years: r.yearsElapsed,
      Original: fmtAud(r.amount),
      Equivalent: fmtAud(r.equivalentAmount),
      Cumulative: fmtPct(r.cumulativeInflationPct),
      CAGR: fmtPct(r.cagrPct),
    };
  })
);

console.log('\n====================================================================');
console.log('3. Past 5-Year Salary Purchasing Power Trend (Current Salary: $100,000)');
console.log('====================================================================');

const trend = getSalaryPurchasingPowerTrend({ currentSalary: 100000, years: 5 });
console.table(
  trend.series.map((p) => ({
    Period: `${p.period} (${p.label})`,
    CPI: p.cpi.toFixed(2),
    YoY: p.yoyInflationPct === null ? '-' : fmtPct(p.yoyInflationPct),
    CumFromStart: fmtPct(p.cumulativeInflationFromStartPct),
    EquivInPeriod$: fmtAud(p.equivalentSalary),
    RealPowerFixed$: fmtAud(p.realPurchasingPower),
    NeededToday$: fmtAud(p.requiredTodayToMatch),
  }))
);

console.log('\n====================================================================');
console.log('4. Nominal vs. Real Salary Check Samples (2021-Q3 -> 2026-Q3)');
console.log('====================================================================');

const SALARY_CHECKS = [
  { label: '$100k -> $115k (+15% nominal)', pastSalary: 100000, currentSalary: 115000, pastPeriod: '2021-Q3' },
  { label: '$100k -> $124,612.24 (break-even)', pastSalary: 100000, currentSalary: 124612.24, pastPeriod: '2021-Q3' },
  { label: '$100k -> $140k (+40% nominal)', pastSalary: 100000, currentSalary: 140000, pastPeriod: '2021-Q3' },
];

console.table(
  SALARY_CHECKS.map(({ label, pastSalary, currentSalary, pastPeriod }) => {
    const r = compareNominalVsRealSalary({ pastSalary, currentSalary, pastPeriod });
    return {
      Scenario: label,
      Inflation: fmtPct(r.cumulativeInflationPct),
      NominalChg: fmtPct(r.nominalChangePct),
      RealChg: fmtPct(r.realChangePct),
      BreakEven: fmtAud(r.breakEvenSalary),
      RealGap: fmtAud(r.realGapAmount),
      Status: r.status,
    };
  })
);
