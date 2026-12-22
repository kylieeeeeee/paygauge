// src/lib/tw/tw-tax.test.mjs
// Run with: node --test src/lib/tw/tw-tax.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_TW_TAX_YEAR,
  INCOME_TAX_SCHEDULES,
  LABOR_INSURANCE_SCHEDULES,
  LABOR_PENSION_SCHEDULES,
  LATEST_COMPLETE_TW_TAX_YEAR,
  NHI_SCHEDULES,
  SUPPORTED_TW_TAX_YEARS,
  TW_TAX_TABLES,
  calculateLaborInsurance,
  calculateLaborPension,
  calculateNhi,
  calculateNonResidentIncomeTax,
  calculateResidentBracketTax,
  calculateSupplementaryNhi,
  calculateTwSalary,
  formatTwd,
  getTwSocialInsuranceSummary,
  getTwTaxTable,
} from './tw-tax.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const TW_DOCS_DIR = path.join(REPO_ROOT, 'docs', 'tw', 'salary');

function readCsvRows(filename) {
  const raw = fs.readFileSync(path.join(TW_DOCS_DIR, filename), 'utf8').replace(/^\uFEFF/, '');
  return raw
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(',').map((s) => s.trim()));
}

function parseSalaryRange(rangeText) {
  if (rangeText.endsWith('以下')) {
    return { min: 0, max: Number(rangeText.replace('以下', '')) };
  }
  if (rangeText.endsWith('以上')) {
    return { min: Number(rangeText.replace('以上', '')), max: null };
  }
  const [lo, hi] = rangeText.split('-').map(Number);
  return { min: lo, max: hi };
}

describe('Taiwan tax & social insurance tables metadata & year lookup', () => {
  it('supports 2013–2027 (102–116年, 15 years) via both Western and ROC year keys', () => {
    assert.equal(DEFAULT_TW_TAX_YEAR, '2027');
    assert.equal(LATEST_COMPLETE_TW_TAX_YEAR, '2026');
    assert.deepEqual(SUPPORTED_TW_TAX_YEARS, [
      '2027', '2026', '2025', '2024', '2023',
      '2022', '2021', '2020', '2019', '2018',
      '2017', '2016', '2015', '2014', '2013',
    ]);

    assert.equal(getTwTaxTable('2027'), TW_TAX_TABLES['2027']);
    assert.equal(getTwTaxTable(2027), TW_TAX_TABLES['2027']);
    assert.equal(getTwTaxTable('116'), TW_TAX_TABLES['2027']);
    assert.equal(getTwTaxTable(116), TW_TAX_TABLES['2027']);

    assert.equal(getTwTaxTable('2026'), TW_TAX_TABLES['2026']);
    assert.equal(getTwTaxTable(2026), TW_TAX_TABLES['2026']);
    assert.equal(getTwTaxTable('115'), TW_TAX_TABLES['2026']);
    assert.equal(getTwTaxTable(115), TW_TAX_TABLES['2026']);

    assert.equal(getTwTaxTable('2013'), TW_TAX_TABLES['2013']);
    assert.equal(getTwTaxTable(102), TW_TAX_TABLES['2013']);
    assert.equal(getTwTaxTable('2016'), TW_TAX_TABLES['2016']);
    assert.equal(getTwTaxTable(105), TW_TAX_TABLES['2016']);
    assert.equal(getTwTaxTable('2025'), TW_TAX_TABLES['2025']);
    assert.equal(getTwTaxTable(114), TW_TAX_TABLES['2025']);

    assert.throws(() => getTwTaxTable('2012'), /Unsupported Taiwan tax year/);
    assert.throws(() => getTwTaxTable('1990'), /Unsupported Taiwan tax year/);
  });

  it('marks 2027 NHI as provisional 2026 fallback and 2027 Income Tax as official finalized', () => {
    const r2027 = calculateTwSalary({ year: '2027', monthlySalary: 50000 });
    assert.equal(r2027.metadata.provisionalFlags.nhiProvisionalFallback, true);
    assert.equal(r2027.metadata.provisionalFlags.nhiSourceYear, '2026');
    assert.equal(r2027.metadata.provisionalFlags.incomeTaxProvisionalFallback, false);
    assert.equal(r2027.metadata.provisionalFlags.incomeTaxSourceYear, '2027');

    const r2026 = calculateTwSalary({ year: '2026', monthlySalary: 50000 });
    assert.equal(r2026.metadata.provisionalFlags.nhiProvisionalFallback, false);
    assert.equal(r2026.metadata.provisionalFlags.nhiSourceYear, '2026');
    assert.equal(r2026.metadata.provisionalFlags.incomeTaxProvisionalFallback, false);
    assert.equal(r2026.metadata.provisionalFlags.incomeTaxSourceYear, '2026');
  });
});

describe('Official NHI CSV 58-tier reconciliation (115年1月)', () => {
  it('matches every single grade and 0–3 dependents fee in docs/tw/salary CSVs with 0-TWD error', () => {
    const gradeRows = readCsvRows('115年1月全民健康保險投保金額分級表.csv');
    const feeRows = readCsvRows('115年1月有一定雇主受僱者健保費負擔金額表.csv');

    assert.equal(gradeRows.length, 58);
    assert.equal(feeRows.length, 58);

    const schedule = NHI_SCHEDULES['2026'];
    const table2026 = getTwTaxTable('2026');
    assert.equal(schedule.tiers.length, 58);

    for (let i = 0; i < 58; i++) {
      const [, gradeStr, insuredStr, rangeText] = gradeRows[i];
      const [feeGradeStr, feeInsuredStr, dep0, dep1, dep2, dep3, employer, gov] = feeRows[i];

      const grade = Number(gradeStr);
      const insuredAmount = Number(insuredStr);
      const { min, max } = parseSalaryRange(rangeText);

      assert.equal(Number(feeGradeStr), grade);
      assert.equal(Number(feeInsuredStr), insuredAmount);

      const tier = schedule.tiers[i];
      assert.equal(tier.grade, grade, `NHI grade mismatch at index ${i}`);
      assert.equal(tier.min, min, `NHI min mismatch at grade ${grade}`);
      assert.equal(tier.max, max, `NHI max mismatch at grade ${grade}`);
      assert.equal(tier.insuredAmount, insuredAmount, `NHI insuredAmount mismatch at grade ${grade}`);
      assert.deepEqual(
        tier.employeeByDependents,
        [Number(dep0), Number(dep1), Number(dep2), Number(dep3)],
        `NHI employee fees mismatch at grade ${grade}`
      );
      assert.equal(tier.employer, Number(employer), `NHI employer fee mismatch at grade ${grade}`);
      assert.equal(tier.government, Number(gov), `NHI government subsidy mismatch at grade ${grade}`);

      // Verify calculateNhi at lower bound (or 1 for grade 1) and upper bound for 0..3 dependents
      const sampleSalaries = max === null ? [min, min + 50000] : [Math.max(1, min), max];
      for (const salary of sampleSalaries) {
        for (let dep = 0; dep <= 3; dep++) {
          const res = calculateNhi(salary, table2026, { nhiDependents: dep });
          assert.equal(res.grade, grade);
          assert.equal(res.insuredAmount, insuredAmount);
          assert.equal(res.employeeMonthly, Number([dep0, dep1, dep2, dep3][dep]));
          assert.equal(res.employerMonthly, Number(employer));
        }
      }
    }
  });

  it('caps NHI dependents above 3 at 3 per 全民健康保險法 §18', () => {
    const table2026 = getTwTaxTable('2026');
    const dep3 = calculateNhi(50000, table2026, { nhiDependents: 3 });
    const dep4 = calculateNhi(50000, table2026, { nhiDependents: 4 });
    const dep7 = calculateNhi(50000, table2026, { nhiDependents: 7 });

    assert.equal(dep3.employeeMonthly, 3140);
    assert.equal(dep4.employeeMonthly, 3140);
    assert.equal(dep4.dependents, 3);
    assert.equal(dep4.rawDependents, 4);
    assert.equal(dep7.employeeMonthly, 3140);
    assert.equal(dep7.dependents, 3);
  });
});

describe('Official Labor Insurance 30-day table reconciliation (115年 & 116年)', () => {
  it('matches every 115年 (2026) grade for both with-EI (12.5%) and without-EI (11.5%) official PDFs', () => {
    // Official 30-day figures transcribed from:
    // - 勞工保險普通事故及就業保險合計之保險費分擔金額表(自115年1月1日起適用).pdf
    // - 勞工保險普通事故保險費分擔金額表(自115年1月1日起適用).pdf
    const expected2026 = [
      // [grade, sampleMin, sampleMax, insuredSalary, withEI_emp, withEI_er, noEI_emp, noEI_er]
      [1, 20000, 29500, 29500, 738, 2582, 679, 2375],
      [2, 29501, 30300, 30300, 758, 2651, 697, 2439],
      [3, 30301, 31800, 31800, 795, 2783, 731, 2560],
      [4, 31801, 33300, 33300, 833, 2914, 766, 2681],
      [5, 33301, 34800, 34800, 870, 3045, 800, 2801],
      [6, 34801, 36300, 36300, 908, 3176, 835, 2922],
      [7, 36301, 38200, 38200, 955, 3342, 879, 3075],
      [8, 38201, 40100, 40100, 1002, 3509, 922, 3228], // Note: 1002 not 1003!
      [9, 40101, 42000, 42000, 1050, 3675, 966, 3381],
      [10, 42001, 43900, 43900, 1098, 3841, 1010, 3534],
      [11, 43901, 200000, 45800, 1145, 4008, 1053, 3687],
    ];

    const sched = LABOR_INSURANCE_SCHEDULES['2026'];
    assert.equal(sched.tiers.length, expected2026.length);

    for (const [grade, lo, hi, insured, wEmp, wEr, nEmp, nEr] of expected2026) {
      for (const sal of [lo, hi]) {
        const withEi = calculateLaborInsurance(sal, sched, { includeEmploymentInsurance: true });
        assert.equal(withEi.grade, grade);
        assert.equal(withEi.insuredSalary, insured);
        assert.equal(withEi.employeeMonthly, wEmp, `2026 withEI employee mismatch at salary ${sal}`);
        assert.equal(withEi.employerMonthly, wEr, `2026 withEI employer mismatch at salary ${sal}`);

        const noEi = calculateLaborInsurance(sal, sched, { includeEmploymentInsurance: false });
        assert.equal(noEi.grade, grade);
        assert.equal(noEi.insuredSalary, insured);
        assert.equal(noEi.employeeMonthly, nEmp, `2026 noEI employee mismatch at salary ${sal}`);
        assert.equal(noEi.employerMonthly, nEr, `2026 noEI employer mismatch at salary ${sal}`);
      }
    }
  });

  it('matches every 116年 (2027) grade for both with-EI (13.0%) and without-EI (12.0%) official PDFs', () => {
    const expected2027 = [
      [1, 20000, 30900, 30900, 804, 2812, 742, 2596], // Note: 804 not 803!
      [2, 30901, 31800, 31800, 827, 2894, 763, 2671],
      [3, 31801, 33300, 33300, 866, 3030, 799, 2797],
      [4, 33301, 34800, 34800, 905, 3167, 835, 2923],
      [5, 34801, 36300, 36300, 944, 3303, 871, 3049],
      [6, 36301, 38200, 38200, 993, 3476, 917, 3209],
      [7, 38201, 40100, 40100, 1042, 3649, 962, 3368], // Note: 1042 not 1043!
      [8, 40101, 42000, 42000, 1092, 3822, 1008, 3528],
      [9, 42001, 43900, 43900, 1142, 3995, 1054, 3688],
      [10, 43901, 200000, 45800, 1191, 4168, 1099, 3847],
    ];

    const sched = LABOR_INSURANCE_SCHEDULES['2027'];
    assert.equal(sched.tiers.length, expected2027.length);

    for (const [grade, lo, hi, insured, wEmp, wEr, nEmp, nEr] of expected2027) {
      for (const sal of [lo, hi]) {
        const withEi = calculateLaborInsurance(sal, sched, { includeEmploymentInsurance: true });
        assert.equal(withEi.grade, grade);
        assert.equal(withEi.insuredSalary, insured);
        assert.equal(withEi.employeeMonthly, wEmp, `2027 withEI employee mismatch at salary ${sal}`);
        assert.equal(withEi.employerMonthly, wEr, `2027 withEI employer mismatch at salary ${sal}`);

        const noEi = calculateLaborInsurance(sal, sched, { includeEmploymentInsurance: false });
        assert.equal(noEi.grade, grade);
        assert.equal(noEi.insuredSalary, insured);
        assert.equal(noEi.employeeMonthly, nEmp, `2027 noEI employee mismatch at salary ${sal}`);
        assert.equal(noEi.employerMonthly, nEr, `2027 noEI employer mismatch at salary ${sal}`);
      }
    }
  });
});

describe('Labor Pension 62-tier schedule & voluntary contribution rules', () => {
  it('has 62 contiguous tiers without gaps or overlaps for both 2026 and 2027', () => {
    for (const year of ['2026', '2027']) {
      const tiers = LABOR_PENSION_SCHEDULES[year].tiers;
      assert.equal(tiers.length, 62);
      assert.equal(tiers[0].min, 0);
      assert.equal(tiers[0].insuredWage, 1500);
      assert.equal(tiers[61].max, null);
      assert.equal(tiers[61].insuredWage, 150000);

      for (let i = 1; i < tiers.length; i++) {
        assert.equal(tiers[i].grade, i + 1);
        assert.equal(
          tiers[i].min,
          tiers[i - 1].max + 1,
          `${year} LP grade ${i + 1} min should be prev max + 1`
        );
      }
    }

    // Verify 2026 vs 2027 Grade 26 update (30,300 -> 30,900)
    assert.equal(calculateLaborPension(30500, LABOR_PENSION_SCHEDULES['2026']).insuredWage, 31800);
    assert.equal(calculateLaborPension(30500, LABOR_PENSION_SCHEDULES['2027']).insuredWage, 30900);
  });

  it('caps voluntary pension at 6% and insured wage at NT$150,000, and zeros when ineligible', () => {
    const sched = LABOR_PENSION_SCHEDULES['2026'];

    // High salary above 150,000 cap with voluntary rate > 6% clamped to 6%
    const high = calculateLaborPension(250000, sched, { voluntaryPensionRate: 10 });
    assert.equal(high.grade, 62);
    assert.equal(high.insuredWage, 150000);
    assert.equal(high.voluntaryRatePercent, 6);
    assert.equal(high.employerMonthly, 9000);
    assert.equal(high.voluntaryMonthly, 9000);

    // Ineligible foreign worker
    const ineligible = calculateLaborPension(50000, sched, {
      laborPensionEligible: false,
      voluntaryPensionRate: 6,
    });
    assert.equal(ineligible.eligible, false);
    assert.equal(ineligible.employerMonthly, 0);
    assert.equal(ineligible.voluntaryMonthly, 0);
  });
});

describe('115年度 Individual Income Tax, voluntary pension tax saving & 2nd-gen NHI', () => {
  it('matches official 115年度 MOF quick formula at every bracket boundary', () => {
    const brackets = INCOME_TAX_SCHEDULES['2026'].brackets;
    assert.equal(calculateResidentBracketTax(0, brackets).amount, 0);
    assert.equal(calculateResidentBracketTax(610000, brackets).amount, 30500);
    assert.equal(calculateResidentBracketTax(610000, brackets).marginalRate, 0.05);
    assert.equal(calculateResidentBracketTax(610001, brackets).marginalRate, 0.12);
    assert.equal(calculateResidentBracketTax(1380000, brackets).amount, 122900);
    assert.equal(calculateResidentBracketTax(1380001, brackets).marginalRate, 0.2);
    assert.equal(calculateResidentBracketTax(2770000, brackets).amount, 400900);
    assert.equal(calculateResidentBracketTax(2770001, brackets).marginalRate, 0.3);
    assert.equal(calculateResidentBracketTax(5190000, brackets).amount, 1126900);
    assert.equal(calculateResidentBracketTax(5190001, brackets).marginalRate, 0.4);
  });

  it('computes exact voluntaryPensionTaxSaving including bracket-crossing', () => {
    // 2026 single resident: 464,000 deductions/exemptions.
    // Monthly 90,000 * 12 = 1,080,000 -> baseline net taxable = 616,000 (crosses 610,000 12% threshold!)
    // Baseline tax: 616,000 * 12% - 42,700 = 31,220
    // With 6% voluntary pension (LP tier 92,100 -> 5,526/mo -> 66,312/yr):
    // New net taxable = 1,080,000 - 66,312 - 464,000 = 549,688 (in 5% bracket!)
    // New tax: floor(549,688 * 5%) = 27,484
    // Exact tax saving = 31,220 - 27,484 = 3,736 (6,000 at 12% + 60,312 at 5%)
    const res = calculateTwSalary({
      year: '2026',
      monthlySalary: 90000,
      guaranteedMonths: 12,
      voluntaryPensionRate: 6,
    });
    assert.equal(res.annual.voluntaryPension, 66312);
    assert.equal(res.tax.incomeTax, 27484);
    assert.equal(res.voluntaryPensionTaxSaving, 3736);
  });

  it('enforces 2nd-gen NHI 4x threshold and NT$10,000,000 single-payment cap', () => {
    const rules = NHI_SCHEDULES['2026'].supplementary;

    // Insured 120,900 -> 4x = 483,600
    assert.equal(calculateSupplementaryNhi(483600, 120900, rules).amount, 0);
    assert.equal(calculateSupplementaryNhi(483700, 120900, rules).amount, 2); // round(100 * 0.0211)
    assert.equal(calculateSupplementaryNhi(600000, 120900, rules).amount, 2456); // round(116400 * 0.0211)

    // Cap test: bonus exceeding 4x by > 10,000,000
    const capped = calculateSupplementaryNhi(15000000, 150000, rules);
    assert.equal(capped.capApplied, true);
    assert.equal(capped.chargeableAmount, 10000000);
    assert.equal(capped.amount, 211000);
  });
});

describe('Non-resident (< 183 days) 6% / 18% withholding rules', () => {
  it('switches from 6% to 18% cliff at 1.5x minimum wage for both 2026 (44,250) and 2027 (46,350)', () => {
    const r26Low = calculateNonResidentIncomeTax(44250, 0, 0, TW_TAX_TABLES['2026'].nonResidentWithholding);
    assert.equal(r26Low.regularMonthRate, 0.06);
    assert.equal(r26Low.regularMonthTax, 2655);

    const r26High = calculateNonResidentIncomeTax(44251, 0, 0, TW_TAX_TABLES['2026'].nonResidentWithholding);
    assert.equal(r26High.regularMonthRate, 0.18);
    assert.equal(r26High.regularMonthTax, 7965);

    const r27Low = calculateNonResidentIncomeTax(46350, 0, 0, TW_TAX_TABLES['2027'].nonResidentWithholding);
    assert.equal(r27Low.regularMonthRate, 0.06);
    assert.equal(r27Low.regularMonthTax, 2781);

    const r27High = calculateNonResidentIncomeTax(46351, 0, 0, TW_TAX_TABLES['2027'].nonResidentWithholding);
    assert.equal(r27High.regularMonthRate, 0.18);
    assert.equal(r27High.regularMonthTax, 8343);
  });

  it('applies 18% on bonus month when monthly salary + bonus crosses 1.5x threshold', () => {
    const r = calculateNonResidentIncomeTax(35000, 35000, 0, TW_TAX_TABLES['2026'].nonResidentWithholding);
    // 11 months at 6% (2,100 * 11 = 23,100) + 1 bonus month (70,000 * 18% = 12,600) = 35,700
    assert.equal(r.regularMonthRate, 0.06);
    assert.equal(r.bonusMonthRate, 0.18);
    assert.equal(r.annualIncomeTax, 35700);
  });
});

describe('Input modes, edge cases & 5 benchmark scenarios', () => {
  it('round-trips annual and monthly input modes identically', () => {
    const byMonthly = calculateTwSalary({
      year: '2026',
      inputMode: 'monthly',
      monthlySalary: 65000,
      guaranteedMonths: 14,
      voluntaryPensionRate: 6,
    });
    const byAnnual = calculateTwSalary({
      year: '2026',
      inputMode: 'annual',
      annualSalary: 910000,
      guaranteedMonths: 14,
      voluntaryPensionRate: 6,
    });
    assert.deepEqual(byAnnual.annual, byMonthly.annual);
    assert.deepEqual(byAnnual.monthly, byMonthly.monthly);
    assert.equal(byAnnual.voluntaryPensionTaxSaving, byMonthly.voluntaryPensionTaxSaving);
  });

  it('handles zero salary and formatTwd cleanly', () => {
    const zero = calculateTwSalary({ monthlySalary: 0 });
    assert.equal(zero.annual.gross, 0);
    assert.equal(zero.annual.netPay, 0);
    assert.equal(zero.annual.incomeTax, 0);
    assert.equal(zero.monthly.laborInsurance, 0);
    assert.equal(zero.monthly.nhi, 0);

    assert.equal(formatTwd(65000), '$65,000');
    assert.equal(formatTwd(-1200), '-$1,200');
    assert.equal(formatTwd(65000, { showCode: true }), 'NT$65,000');
    assert.equal(formatTwd(40000, { prefix: 'TWD ' }), 'TWD 40,000');
  });

  it('verifies all 5 benchmark scenarios for 2026 (115年 complete official year)', () => {
    // Scenario A: 本國單身、月薪 $40,000、12 個月、無自提
    const a = calculateTwSalary({
      year: '2026',
      monthlySalary: 40000,
      guaranteedMonths: 12,
      voluntaryPensionRate: 0,
    });
    assert.equal(a.tiers.laborInsurance.insuredSalary, 40100);
    assert.equal(a.monthly.laborInsurance, 1002); // Official 115 table (not 1003)
    assert.equal(a.monthly.nhi, 622); // Official 115 NHI grade 8
    assert.equal(a.monthly.employerPension, 2406); // 40,100 * 6%
    // Annual gross 480,000 - 464,000 = 16,000 -> 5% = 800
    assert.equal(a.tax.netTaxableIncome, 16000);
    assert.equal(a.annual.incomeTax, 800);
    assert.equal(a.annual.supplementaryNhi, 0);

    // Scenario B: 本國單身、月薪 $65,000、14 個月、自提 6%
    const b = calculateTwSalary({
      year: '2026',
      monthlySalary: 65000,
      guaranteedMonths: 14,
      voluntaryPensionRate: 6,
    });
    assert.equal(b.tiers.laborInsurance.insuredSalary, 45800);
    assert.equal(b.monthly.laborInsurance, 1145);
    assert.equal(b.tiers.nhi.insuredAmount, 66800);
    assert.equal(b.monthly.nhi, 1036);
    assert.equal(b.tiers.laborPension.insuredWage, 66800);
    assert.equal(b.monthly.voluntaryPension, 4008); // 66,800 * 6%
    assert.equal(b.annual.voluntaryPension, 48096);
    // Bonus = 130,000 <= 4 * 66,800 (267,200) -> 0 supplementary NHI
    assert.equal(b.annual.supplementaryNhi, 0);
    // Taxable gross = 910,000 - 48,096 = 861,904; net = 861,904 - 464,000 = 397,904 -> 5% = 19,895
    assert.equal(b.tax.netTaxableIncome, 397904);
    assert.equal(b.annual.incomeTax, 19895);
    // Baseline without vol pension: net = 910,000 - 464,000 = 446,000 -> 5% = 22,300; saving = 2,405
    assert.equal(b.voluntaryPensionTaxSaving, 2405);

    // Scenario C: 本國單身、月薪 $120,000、12 個月 ＋ 年終/獎金 $600,000
    const c = calculateTwSalary({
      year: '2026',
      monthlySalary: 120000,
      guaranteedMonths: 12,
      extraBonus: 600000,
    });
    assert.equal(c.tiers.nhi.insuredAmount, 120900);
    assert.equal(c.supplementaryNhi.threshold, 483600);
    assert.equal(c.supplementaryNhi.excessBonus, 116400);
    assert.equal(c.annual.supplementaryNhi, 2456);
    // Gross 2,040,000 - 464,000 = 1,576,000 (20% bracket: 1,576,000 * 20% - 153,100 = 162,100)
    assert.equal(c.tax.netTaxableIncome, 1576000);
    assert.equal(c.tax.marginalTaxRate, 0.2);
    assert.equal(c.annual.incomeTax, 162100);

    // Scenario D: 外籍移工未滿 183 天、月薪 $35,000、不參加就保與勞退
    const d = calculateTwSalary({
      year: '2026',
      monthlySalary: 35000,
      guaranteedMonths: 12,
      residency: 'nonResident',
      includeEmploymentInsurance: false,
      laborPensionEligible: false,
    });
    assert.equal(d.tiers.laborInsurance.insuredSalary, 36300);
    assert.equal(d.monthly.laborInsurance, 835); // Official 115 ordinary-only grade 6
    assert.equal(d.monthly.employerLaborInsurance, 2922);
    assert.equal(d.monthly.nhi, 563);
    assert.equal(d.monthly.employerPension, 0);
    assert.equal(d.monthly.incomeTax, 2100); // 35,000 * 6%
    assert.equal(d.annual.incomeTax, 25200);

    // Scenario E: 外籍白領未滿 183 天 vs. 滿 183 天、月薪 $90,000、12 個月
    const eNonRes = calculateTwSalary({
      year: '2026',
      monthlySalary: 90000,
      guaranteedMonths: 12,
      residency: 'nonResident',
      includeEmploymentInsurance: false,
      laborPensionEligible: false,
    });
    const eRes = calculateTwSalary({
      year: '2026',
      monthlySalary: 90000,
      guaranteedMonths: 12,
      residency: 'resident',
      includeEmploymentInsurance: false,
      laborPensionEligible: false,
    });
    assert.equal(eNonRes.monthly.incomeTax, 16200); // 90,000 * 18%
    assert.equal(eNonRes.annual.incomeTax, 194400);
    // Resident: 1,080,000 - 464,000 = 616,000 -> 616,000 * 12% - 42,700 = 31,220
    assert.equal(eRes.annual.incomeTax, 31220);
    assert.equal(eNonRes.annual.incomeTax - eRes.annual.incomeTax, 163180);
  });
});

describe('2013–2025 Historical Social Insurance & 15-Year Engine (ROC 102–116)', () => {
  it('verifies tier continuity, strict monotonicity, and zero duplicates for all 15 years', () => {
    assert.equal(SUPPORTED_TW_TAX_YEARS.length, 15);

    const checkContiguous = (tiers, valueKey, label) => {
      assert.ok(tiers.length > 0, `${label} must be non-empty`);
      for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        assert.equal(t.grade, i + 1, `${label} grade sequence mismatch at index ${i}`);
        if (i === 0) {
          assert.equal(t.min, 0, `${label} first tier min must be 0`);
        } else {
          const prev = tiers[i - 1];
          assert.equal(t.min, prev.max + 1, `${label} gap/overlap at grade ${t.grade}`);
          assert.ok(
            t[valueKey] > prev[valueKey],
            `${label} ${valueKey} not strictly ascending at grade ${t.grade}`
          );
        }
        if (i === tiers.length - 1) {
          assert.equal(t.max, null, `${label} top tier max must be null`);
        } else {
          assert.ok(t.max >= t.min, `${label} invalid max < min at grade ${t.grade}`);
        }
      }
    };

    for (const yr of SUPPORTED_TW_TAX_YEARS) {
      const table = getTwTaxTable(yr);
      checkContiguous(table.laborInsurance.tiers, 'insuredSalary', `LI ${yr}`);
      checkContiguous(table.laborPension.tiers, 'insuredWage', `LP ${yr}`);
      const nhi = yr === '2027' ? NHI_SCHEDULES['2026'] : table.nhi;
      assert.ok(nhi, `NHI schedule missing for ${yr}`);
      checkContiguous(nhi.tiers, 'insuredAmount', `NHI ${yr}`);
      assert.equal(table.laborPension.maxInsuredWage, 150000, `LP cap must be 150,000 in ${yr}`);
    }
  });

  it('matches key historical milestones (2013, 2016, 2021, 2025) and 2015–2017 45% tax regime', () => {
    const s2013 = getTwSocialInsuranceSummary('2013');
    assert.equal(s2013.minimumWage, 19047);
    assert.equal(s2013.laborInsurance.effectiveDate, '2013-07-01');
    assert.equal(s2013.laborInsurance.combinedRate, 0.09);
    assert.equal(s2013.laborInsurance.ordinaryRate, 0.08);
    assert.equal(s2013.laborInsurance.maxInsuredSalary, 43900);
    assert.equal(s2013.laborInsurance.tierCount, 20);
    assert.equal(s2013.nhi.rate, 0.0491);
    assert.equal(s2013.nhi.supplementaryRate, 0.02);
    assert.equal(s2013.nhi.avgDependents, 0.7);
    assert.equal(s2013.nhi.maxInsuredAmount, 182000);
    assert.equal(s2013.nhi.tierCount, 53);

    const s2016 = getTwSocialInsuranceSummary('2016');
    assert.equal(s2016.laborInsurance.effectiveDate, '2016-05-01');
    assert.equal(s2016.laborInsurance.combinedRate, 0.1);
    assert.equal(s2016.laborInsurance.maxInsuredSalary, 45800);
    assert.equal(s2016.laborInsurance.tierCount, 20);
    assert.equal(s2016.nhi.rate, 0.0469);
    assert.equal(s2016.nhi.supplementaryRate, 0.0191);
    assert.equal(s2016.nhi.avgDependents, 0.61);
    assert.equal(s2016.nhi.effectiveDate, '2015-07-01');
    assert.equal(s2016.nhi.carriedOverFromYear, '2015');
    assert.equal(s2016.laborPension.effectiveDate, '2015-07-01');
    assert.equal(s2016.laborPension.carriedOverFromYear, '2015');

    const rich2016 = calculateTwSalary({ year: '2016', monthlySalary: 1000000, guaranteedMonths: 12 });
    assert.equal(rich2016.marginalTaxRate, 0.45);
    assert.equal(rich2016.tax.bracketLevel, 6);

    const rich2015 = calculateTwSalary({ year: '2015', monthlySalary: 1000000, guaranteedMonths: 12 });
    assert.equal(rich2015.marginalTaxRate, 0.45);
    const rich2017 = calculateTwSalary({ year: '2017', monthlySalary: 1000000, guaranteedMonths: 12 });
    assert.equal(rich2017.marginalTaxRate, 0.45);

    const s2021 = getTwSocialInsuranceSummary('2021');
    assert.equal(s2021.laborInsurance.combinedRate, 0.115);
    assert.equal(s2021.nhi.rate, 0.0517);
    assert.equal(s2021.nhi.supplementaryRate, 0.0211);
    assert.equal(s2021.nhi.avgDependents, 0.58);

    const s2023 = getTwSocialInsuranceSummary('2023');
    assert.equal(s2023.laborPension.carriedOverFromYear, '2022');
    assert.equal(s2023.laborPension.effectiveDate, '2022-01-01');

    const s2025 = getTwSocialInsuranceSummary('2025');
    assert.equal(s2025.minimumWage, 28590);
    assert.equal(s2025.laborInsurance.combinedRate, 0.125);
    assert.equal(s2025.nhi.rate, 0.0517);
    assert.equal(s2025.nhi.maxInsuredAmount, 313000);
    assert.equal(s2025.nhi.tierCount, 59);
    assert.equal(s2025.nhi.avgDependents, 0.56);

    // Pre-2013 pure income tax years return null
    assert.equal(getTwSocialInsuranceSummary('2012'), null);
    assert.equal(getTwSocialInsuranceSummary('1990'), null);
  });

  it('satisfies conservation, non-negativity, and zero invalid values across 15 years matrix', () => {
    const salaries = [20000, 60000, 150000, 1000000];
    const residencies = ['resident', 'nonResident'];
    const volRates = [0, 6];
    const deps = [0, 3];
    let count = 0;

    for (const year of SUPPORTED_TW_TAX_YEARS) {
      for (const monthlySalary of salaries) {
        for (const residency of residencies) {
          for (const voluntaryPensionRate of volRates) {
            for (const nhiDependents of deps) {
              count++;
              const res = calculateTwSalary({
                year,
                monthlySalary,
                guaranteedMonths: 14,
                residency,
                laborPensionEligible: residency === 'resident',
                voluntaryPensionRate,
                nhiDependents,
              });
              const tag = `${year}|m=${monthlySalary}|${residency}|vol=${voluntaryPensionRate}|dep=${nhiDependents}`;
              assert.ok(Number.isFinite(res.annual.netPay), `netPay finite: ${tag}`);
              assert.ok(res.annual.incomeTax >= 0, `incomeTax >= 0: ${tag}`);
              assert.ok(res.annual.laborInsurance >= 0, `LI >= 0: ${tag}`);
              assert.ok(res.annual.nhi >= 0, `NHI >= 0: ${tag}`);
              assert.ok(res.annual.supplementaryNhi >= 0, `suppNHI >= 0: ${tag}`);
              assert.ok(res.annual.voluntaryPension >= 0, `volP >= 0: ${tag}`);
              assert.ok(res.annual.voluntaryPension <= 108000, `volP <= 108000: ${tag}`);

              const expectedNet =
                res.annual.gross -
                res.annual.laborInsurance -
                res.annual.nhi -
                res.annual.supplementaryNhi -
                res.annual.voluntaryPension -
                res.annual.incomeTax;
              assert.ok(
                Math.abs(expectedNet - res.annual.netPay) <= 1,
                `conservation failed (${tag}): ${expectedNet} vs ${res.annual.netPay}`
              );
            }
          }
        }
      }
    }

    assert.equal(count, 15 * 4 * 2 * 2 * 2);
  });
});
