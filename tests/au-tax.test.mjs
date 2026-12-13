// tests/au-tax.test.mjs
// Run with: node --test tests/au-tax.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  AU_TAX_TABLES,
  CALCULATOR_FINANCIAL_YEARS,
  HELP_REPAYMENT_SCHEDULES,
  MLS_SCHEDULES,
  CONCESSIONAL_CONTRIBUTIONS_CAPS,
  calculateAuSalary,
  calculateHelpRepayment,
  calculateMedicareLevySurcharge,
  getTaxTable,
} from '../src/lib/au-tax.js';

describe('ATO data tables integrity (2020-21 to 2026-27)', () => {
  it('provides HECS-HELP, MLS, and concessional super cap for all calculator years', () => {
    const expectedYears = [
      '2026-27',
      '2025-26',
      '2024-25',
      '2023-24',
      '2022-23',
      '2021-22',
      '2020-21',
    ];
    assert.deepEqual(CALCULATOR_FINANCIAL_YEARS, expectedYears);

    for (const fy of expectedYears) {
      const table = getTaxTable(fy);
      assert.ok(table.helpRepayment, `Missing helpRepayment for ${fy}`);
      assert.ok(table.medicareLevySurcharge, `Missing medicareLevySurcharge for ${fy}`);
      assert.equal(
        typeof table.superGuarantee.concessionalCap,
        'number',
        `Missing concessionalCap for ${fy}`
      );
      assert.equal(table.helpRepayment, HELP_REPAYMENT_SCHEDULES[fy]);
      assert.equal(table.medicareLevySurcharge, MLS_SCHEDULES[fy]);
      assert.equal(table.superGuarantee.concessionalCap, CONCESSIONAL_CONTRIBUTIONS_CAPS[fy]);
    }
  });

  it('has contiguous HECS-HELP tiers without gaps or overlaps', () => {
    for (const [fy, schedule] of Object.entries(HELP_REPAYMENT_SCHEDULES)) {
      const tiers = schedule.tiers;
      assert.equal(tiers[0].min, 0, `${fy} should start at 0`);
      assert.equal(tiers[tiers.length - 1].max, null, `${fy} top tier should be open-ended`);
      for (let i = 1; i < tiers.length; i++) {
        assert.equal(
          tiers[i].min,
          tiers[i - 1].max + 1,
          `${fy} tier ${i} min (${tiers[i].min}) should be prev max + 1 (${tiers[i - 1].max + 1})`
        );
      }
    }
  });

  it('uses marginal HECS system from 2025-26 onwards and total_income for 2020-21 to 2024-25', () => {
    assert.equal(AU_TAX_TABLES['2026-27'].helpRepayment.system, 'marginal');
    assert.equal(AU_TAX_TABLES['2025-26'].helpRepayment.system, 'marginal');
    for (const fy of ['2024-25', '2023-24', '2022-23', '2021-22', '2020-21']) {
      assert.equal(AU_TAX_TABLES[fy].helpRepayment.system, 'total_income');
    }
  });
});

describe('Default parameters backward compatibility', () => {
  it('produces identical baseline results when advanced options are omitted', () => {
    const base = calculateAuSalary({
      amount: 120000,
      financialYear: '2026-27',
      residency: 'resident',
    });

    assert.equal(base.annual.gross, 120000);
    assert.equal(base.annual.taxableIncome, 120000);
    assert.equal(base.annual.salarySacrifice, 0);
    assert.equal(base.annual.deductions, 0);
    assert.equal(base.annual.helpRepayment, 0);
    assert.equal(base.annual.medicareLevySurcharge, 0);
    // 2026-27 resident $120,000: 4020 + (120000 - 45000)*0.30 = 26520; Medicare = 2400
    assert.equal(base.annual.incomeTax, 26520);
    assert.equal(base.annual.medicareLevy, 2400);
    assert.equal(base.annual.totalTax, 28920);
    assert.equal(base.annual.netPay, 91080);
    assert.equal(base.annual.superannuation, 14400);
    assert.equal(base.annual.totalSuperannuation, 14400);
    assert.equal(base.flags.helpApplied, false);
    assert.equal(base.flags.mlsApplied, false);
    assert.equal(base.flags.customSuperRateApplied, false);
    assert.equal(base.flags.concessionalCapExceeded, false);
  });
});

describe('HECS-HELP compulsory repayment (ATO QC 16176)', () => {
  it('matches ATO 2026-27 official published examples (Christina, Barry, Priya)', () => {
    const schedule = HELP_REPAYMENT_SCHEDULES['2026-27'];

    // Example 1: Christina — Repayment income $86,380 -> ($86,380 - $69,528) * 15% = $2,527.80
    const christina = calculateHelpRepayment(86380, schedule);
    assert.equal(christina.amount, 2527.8);
    assert.equal(christina.rate, 0.15);

    // Example 2: Barry — Repayment income $137,064 -> $9,028 + ($137,064 - $129,717) * 17% = $10,276.99
    const barry = calculateHelpRepayment(137064, schedule);
    assert.equal(barry.amount, 10276.99);
    assert.equal(barry.rate, 0.17);

    // Example 3: Priya — Repayment income $254,780 -> 10% of total = $25,478
    const priya = calculateHelpRepayment(254780, schedule);
    assert.equal(priya.amount, 25478);
    assert.equal(priya.rate, 0.10);
  });

  it('handles 2026-27 and 2025-26 marginal tier boundaries accurately', () => {
    const s27 = HELP_REPAYMENT_SCHEDULES['2026-27'];
    assert.equal(calculateHelpRepayment(69528, s27).amount, 0);
    assert.equal(calculateHelpRepayment(69529, s27).amount, 0.15);
    assert.equal(calculateHelpRepayment(186051, s27).amount, 18605.1);

    const s26 = HELP_REPAYMENT_SCHEDULES['2025-26'];
    assert.equal(calculateHelpRepayment(67000, s26).amount, 0);
    assert.equal(calculateHelpRepayment(80000, s26).amount, 1950); // (80000 - 67000) * 0.15
    assert.equal(calculateHelpRepayment(125000, s26).amount, 8700);
    assert.equal(calculateHelpRepayment(140000, s26).amount, 11250); // 8700 + (140000 - 125000) * 0.17
    assert.equal(calculateHelpRepayment(179286, s26).amount, 17928.6);
  });

  it('handles 2024-25 and earlier total-income (cliff) system accurately', () => {
    // 2024-25
    const s25 = HELP_REPAYMENT_SCHEDULES['2024-25'];
    assert.equal(calculateHelpRepayment(54434, s25).amount, 0);
    assert.equal(calculateHelpRepayment(54435, s25).amount, 544.35); // 1.0% of total
    assert.equal(calculateHelpRepayment(99736, s25).amount, 5485.48); // 5.5% of total (Example 4 band)
    assert.equal(calculateHelpRepayment(159664, s25).amount, 15966.4); // 10.0%

    // 2023-24
    const s24 = HELP_REPAYMENT_SCHEDULES['2023-24'];
    assert.equal(calculateHelpRepayment(51549, s24).amount, 0);
    assert.equal(calculateHelpRepayment(51550, s24).amount, 515.5);

    // 2022-23
    const s23 = HELP_REPAYMENT_SCHEDULES['2022-23'];
    assert.equal(calculateHelpRepayment(48360, s23).amount, 0);
    assert.equal(calculateHelpRepayment(48361, s23).amount, 483.61);

    // 2021-22
    const s22 = HELP_REPAYMENT_SCHEDULES['2021-22'];
    assert.equal(calculateHelpRepayment(47013, s22).amount, 0);
    assert.equal(calculateHelpRepayment(47014, s22).amount, 470.14);

    // 2020-21
    const s21 = HELP_REPAYMENT_SCHEDULES['2020-21'];
    assert.equal(calculateHelpRepayment(46619, s21).amount, 0);
    assert.equal(calculateHelpRepayment(46620, s21).amount, 466.2);
    assert.equal(calculateHelpRepayment(136740, s21).amount, 13674);
  });

  it('integrates HECS-HELP into calculateAuSalary for an Australian resident', () => {
    // FY 2026-27, $100,000 resident with HECS-HELP
    const r = calculateAuSalary({
      amount: 100000,
      financialYear: '2026-27',
      residency: 'resident',
      hasHelpDebt: true,
    });

    // Income tax: 4020 + (100000 - 45000)*0.30 = 20520
    // Medicare levy: 2000
    // HECS-HELP: (100000 - 69528) * 0.15 = 30472 * 0.15 = 4570.80
    assert.equal(r.annual.incomeTax, 20520);
    assert.equal(r.annual.medicareLevy, 2000);
    assert.equal(r.annual.helpRepayment, 4570.8);
    assert.equal(r.annual.totalTax, 27090.8);
    assert.equal(r.annual.netPay, 72909.2);
    assert.equal(r.flags.helpApplied, true);
    assert.equal(r.flags.helpSystem, 'marginal');
  });
});

describe('Medicare Levy Surcharge (MLS) (ATO QC 49961)', () => {
  it('charges correct single tiers when hasPrivateHospitalCover is false (2026-27)', () => {
    const mls27 = MLS_SCHEDULES['2026-27'];
    assert.equal(
      calculateMedicareLevySurcharge(105000, 105000, mls27, { hasPrivateHospitalCover: false }).amount,
      0
    );
    assert.equal(
      calculateMedicareLevySurcharge(105001, 105001, mls27, { hasPrivateHospitalCover: false }).amount,
      1050.01 // Tier 1: 1%
    );
    assert.equal(
      calculateMedicareLevySurcharge(123001, 123001, mls27, { hasPrivateHospitalCover: false }).amount,
      1537.51 // Tier 2: 1.25%
    );
    assert.equal(
      calculateMedicareLevySurcharge(164001, 164001, mls27, { hasPrivateHospitalCover: false }).amount,
      2460.02 // Tier 3: 1.5%
    );
  });

  it('applies family threshold and $1,500 per dependent child after the first', () => {
    const mls27 = MLS_SCHEDULES['2026-27'];

    // Family with 0 or 1 child: baseMax = $210,000
    assert.equal(
      calculateMedicareLevySurcharge(210000, 210000, mls27, {
        hasPrivateHospitalCover: false,
        isFamily: true,
        dependentsCount: 1,
      }).amount,
      0
    );

    // Family with 3 children: +$3,000 -> baseMax = $213,000
    const atThreshold = calculateMedicareLevySurcharge(213000, 213000, mls27, {
      hasPrivateHospitalCover: false,
      isFamily: true,
      dependentsCount: 3,
    });
    assert.equal(atThreshold.amount, 0);
    assert.equal(atThreshold.thresholdUsed, 213000);

    const overThreshold = calculateMedicareLevySurcharge(213001, 213001, mls27, {
      hasPrivateHospitalCover: false,
      isFamily: true,
      dependentsCount: 3,
    });
    assert.equal(overThreshold.rate, 0.01);
    assert.equal(overThreshold.amount, 2130.01);

    // Single parent with 1 dependent child uses family threshold ($210,000)
    const singleParent = calculateMedicareLevySurcharge(150000, 150000, mls27, {
      hasPrivateHospitalCover: false,
      isFamily: false,
      dependentsCount: 1,
    });
    assert.equal(singleParent.isFamilyThreshold, true);
    assert.equal(singleParent.amount, 0);
  });

  it('exempts non-residents, WHMs, and medicare-exempt residents from MLS', () => {
    for (const extra of [
      { residency: 'non_resident' },
      { residency: 'whm' },
      { residency: 'resident', medicareExempt: true },
    ]) {
      const r = calculateAuSalary({
        amount: 200000,
        financialYear: '2026-27',
        hasPrivateHospitalCover: false,
        ...extra,
      });
      assert.equal(r.annual.medicareLevySurcharge, 0);
      assert.equal(r.flags.mlsApplied, false);
    }
  });

  it('calculates high-income resident without private hospital cover (FY 2026-27 $150,000)', () => {
    const r = calculateAuSalary({
      amount: 150000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
    });
    // Income tax: 31020 + (150000 - 135000)*0.37 = 36570
    // Medicare levy: 3000
    // MLS (Tier 2: $123,001 - $164,000 -> 1.25%): 150000 * 0.0125 = 1875
    assert.equal(r.annual.incomeTax, 36570);
    assert.equal(r.annual.medicareLevy, 3000);
    assert.equal(r.annual.medicareLevySurcharge, 1875);
    assert.equal(r.annual.totalTax, 41445);
    assert.equal(r.annual.netPay, 108555);
    assert.equal(r.flags.mlsApplied, true);
    assert.equal(r.flags.mlsTier, 'tier2');
    assert.equal(r.flags.mlsRate, 0.0125);
  });
});

describe('Salary Sacrifice, Deductions, Custom Super Rate & Concessional Cap', () => {
  it('adds salary sacrifice back for HECS Repayment Income and MLS threshold test, while reducing taxable income', () => {
    // FY 2026-27: Gross $110,000, Salary Sacrifice $10,000, HECS debt, NO private hospital cover
    const r = calculateAuSalary({
      amount: 110000,
      financialYear: '2026-27',
      residency: 'resident',
      salarySacrifice: 10000,
      hasHelpDebt: true,
      hasPrivateHospitalCover: false,
    });

    // Taxable income = $100,000 (below single MLS threshold of $105,000)
    // Repayment income = $110,000 (salary sacrifice added back)
    // MLS income = $110,000 (salary sacrifice added back -> exceeds $105,000 -> Tier 1: 1%)
    assert.equal(r.annual.taxableIncome, 100000);
    assert.equal(r.annual.repaymentIncome, 110000);
    assert.equal(r.annual.mlsIncome, 110000);

    // Income tax on $100,000: 4020 + 55000 * 0.30 = 20520
    assert.equal(r.annual.incomeTax, 20520);
    // Medicare levy on $100,000: 2000
    assert.equal(r.annual.medicareLevy, 2000);
    // MLS: Tier 1 (1%) triggered by $110,000 MLS income, levied on $100,000 taxable income = $1,000
    assert.equal(r.flags.mlsTier, 'tier1');
    assert.equal(r.annual.medicareLevySurcharge, 1000);
    // HECS-HELP on $110,000: (110000 - 69528) * 0.15 = 6070.80
    assert.equal(r.annual.helpRepayment, 6070.8);

    // Total tax = 20520 + 2000 + 1000 + 6070.80 = 29590.80
    assert.equal(r.annual.totalTax, 29590.8);
    // Net pay = Gross ($110,000) - Salary Sacrifice ($10,000) - Total Tax ($29,590.80) = $70,409.20
    assert.equal(r.annual.netPay, 70409.2);

    // Employer SG is on gross ($110,000 * 12% = $13,200), total super = $23,200 (<= $32,500 cap)
    assert.equal(r.annual.superannuation, 13200);
    assert.equal(r.annual.totalSuperannuation, 23200);
    assert.equal(r.flags.concessionalCap, 32500);
    assert.equal(r.flags.concessionalCapExceeded, false);
  });

  it('reduces taxable income, HECS repayment income, and MLS income via work deductions', () => {
    // FY 2026-27: Gross $110,000, Deductions $6,000, HECS debt, NO private hospital cover
    const r = calculateAuSalary({
      amount: 110000,
      financialYear: '2026-27',
      residency: 'resident',
      deductions: 6000,
      hasHelpDebt: true,
      hasPrivateHospitalCover: false,
    });

    // Taxable, Repayment, and MLS income all drop to $104,000 (below $105,000 MLS threshold!)
    assert.equal(r.annual.taxableIncome, 104000);
    assert.equal(r.annual.repaymentIncome, 104000);
    assert.equal(r.annual.mlsIncome, 104000);
    assert.equal(r.annual.medicareLevySurcharge, 0);
    // HECS on $104,000: (104000 - 69528) * 0.15 = 5170.80
    assert.equal(r.annual.helpRepayment, 5170.8);
    // Income tax on $104,000: 4020 + (104000 - 45000)*0.30 = 21720
    // Medicare levy on $104,000: 2080
    // Total tax: 21720 + 2080 + 5170.80 = 28970.80
    // Net pay = Gross ($110,000) - Total Tax ($28,970.80) = $81,029.20
    assert.equal(r.annual.totalTax, 28970.8);
    assert.equal(r.annual.netPay, 81029.2);
  });

  it('flags when employer SG + salary sacrifice exceeds concessional contributions cap', () => {
    // FY 2026-27 cap = $32,500; Gross $180,000 -> SG $21,600; + $15,000 sacrifice = $36,600
    const r = calculateAuSalary({
      amount: 180000,
      financialYear: '2026-27',
      salarySacrifice: 15000,
    });
    assert.equal(r.annual.superannuation, 21600);
    assert.equal(r.annual.totalSuperannuation, 36600);
    assert.equal(r.flags.concessionalCap, 32500);
    assert.equal(r.flags.concessionalCapExceeded, true);
    assert.equal(r.flags.concessionalCapExcess, 4100);
  });

  it('overrides statutory super rate when customSuperRate is provided', () => {
    const plusSuper = calculateAuSalary({
      amount: 100000,
      financialYear: '2026-27',
      customSuperRate: 0.15,
    });
    assert.equal(plusSuper.annual.superannuation, 15000);
    assert.equal(plusSuper.flags.superRateUsed, 0.15);
    assert.equal(plusSuper.flags.customSuperRateApplied, true);

    const inclSuper = calculateAuSalary({
      amount: 115000,
      financialYear: '2026-27',
      includesSuper: true,
      customSuperRate: 0.15,
    });
    assert.equal(inclSuper.annual.gross, 100000);
    assert.equal(inclSuper.annual.superannuation, 15000);

    const zeroSuper = calculateAuSalary({
      amount: 100000,
      financialYear: '2026-27',
      customSuperRate: 0,
    });
    assert.equal(zeroSuper.annual.superannuation, 0);
    assert.equal(zeroSuper.flags.customSuperRateApplied, true);
  });
});

describe('Advanced toggle switches: Medicare Exemption, No SG (ABN), Maximise Concessional Super', () => {
  it('sets both 2% Medicare Levy and MLS to $0 when medicareExempt is enabled for a resident', () => {
    // High-income temporary visa tax resident (e.g. 482/485/student) without private hospital cover
    const exempt = calculateAuSalary({
      amount: 150000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
      medicareExempt: true,
    });

    // Income tax unchanged: 31020 + (150000 - 135000) * 0.37 = 36570
    assert.equal(exempt.annual.incomeTax, 36570);
    assert.equal(exempt.annual.medicareLevy, 0);
    assert.equal(exempt.annual.medicareLevySurcharge, 0);
    assert.equal(exempt.annual.totalTax, 36570);
    assert.equal(exempt.annual.netPay, 113430);
    assert.equal(exempt.flags.mlsApplied, false);
  });

  it('zeros employer SG in No Superannuation Guarantee (ABN / self-employed) mode', () => {
    const abn = calculateAuSalary({
      amount: 120000,
      financialYear: '2026-27',
      residency: 'resident',
      noSuperGuarantee: true,
    });

    assert.equal(abn.annual.gross, 120000);
    assert.equal(abn.annual.superannuation, 0);
    assert.equal(abn.annual.totalSuperannuation, 0);
    assert.equal(abn.annual.incomeTax, 26520);
    assert.equal(abn.annual.medicareLevy, 2400);
    assert.equal(abn.annual.netPay, 91080);
    assert.equal(abn.flags.noSuperGuarantee, true);
    assert.equal(abn.flags.superRateUsed, 0);
    assert.equal(abn.flags.customSuperRateApplied, false);

    // Takes precedence over includesSuper & customSuperRate
    const abnIncl = calculateAuSalary({
      amount: 120000,
      financialYear: '2026-27',
      includesSuper: true,
      customSuperRate: 0.15,
      noSuperGuarantee: true,
    });
    assert.equal(abnIncl.annual.gross, 120000);
    assert.equal(abnIncl.annual.superannuation, 0);
    assert.equal(abnIncl.flags.noSuperGuarantee, true);
  });

  it('auto-fills remaining concessional cap when maximiseConcessionalSuper is enabled', () => {
    // FY 2026-27: Cap $32,500; Gross $120,000 -> Employer SG $14,400 -> Max sacrifice $18,100
    const max27 = calculateAuSalary({
      amount: 120000,
      financialYear: '2026-27',
      residency: 'resident',
      maximiseConcessionalSuper: true,
    });
    assert.equal(max27.annual.superannuation, 14400);
    assert.equal(max27.annual.salarySacrifice, 18100);
    assert.equal(max27.annual.totalSuperannuation, 32500);
    assert.equal(max27.flags.maximiseConcessionalSuper, true);
    assert.equal(max27.flags.concessionalCapExceeded, false);
    assert.equal(max27.flags.concessionalCapExcess, 0);

    // FY 2025-26: Cap $30,000; Gross $100,000 -> Employer SG $12,000 -> Max sacrifice $18,000
    const max26 = calculateAuSalary({
      amount: 100000,
      financialYear: '2025-26',
      residency: 'resident',
      maximiseConcessionalSuper: true,
    });
    assert.equal(max26.annual.salarySacrifice, 18000);
    assert.equal(max26.annual.totalSuperannuation, 30000);

    // Combined with ABN / No SG mode: full $32,500 cap available
    const maxAbn = calculateAuSalary({
      amount: 120000,
      financialYear: '2026-27',
      residency: 'resident',
      noSuperGuarantee: true,
      maximiseConcessionalSuper: true,
    });
    assert.equal(maxAbn.annual.superannuation, 0);
    assert.equal(maxAbn.annual.salarySacrifice, 32500);
    assert.equal(maxAbn.annual.totalSuperannuation, 32500);

    // Edge case 1: Employer SG already exceeds cap -> sacrifice clamps to $0
    const alreadyOver = calculateAuSalary({
      amount: 300000,
      financialYear: '2026-27',
      customSuperRate: 0.15,
      maximiseConcessionalSuper: true,
    });
    assert.equal(alreadyOver.annual.salarySacrifice, 0);

    // Edge case 2: Gross lower than remaining cap -> sacrifice clamps to gross
    const lowGrossAbn = calculateAuSalary({
      amount: 20000,
      financialYear: '2026-27',
      noSuperGuarantee: true,
      maximiseConcessionalSuper: true,
    });
    assert.equal(lowGrossAbn.annual.salarySacrifice, 20000);
    assert.equal(lowGrossAbn.annual.taxableIncome, 0);
  });
});
