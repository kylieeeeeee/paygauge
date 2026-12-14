// tests/au-tax-cliff-radar.test.mjs
// Unit tests for au-tax.js enhancements & src/lib/au/tax-cliff-radar.js
// Run with: node --test tests/au-tax-cliff-radar.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calculateAuSalary, SUPER_CONTRIBUTIONS_TAX_RATE } from '../src/lib/au-tax.js';
import {
  analyzeMlsCliff,
  analyzeMarginalBracketJump,
  analyzeSuperSweetSpot,
  analyzeTaxInsights,
} from '../src/lib/au/tax-cliff-radar.js';

describe('au-tax.js advanced options & salary sacrifice net savings', () => {
  it('supports medicareExemption alias identically to medicareExempt', () => {
    const withOldKey = calculateAuSalary({
      amount: 150000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
      medicareExempt: true,
    });
    const withNewKey = calculateAuSalary({
      amount: 150000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
      medicareExemption: true,
    });

    assert.deepEqual(withNewKey, withOldKey);
    assert.equal(withNewKey.annual.medicareLevy, 0);
    assert.equal(withNewKey.annual.medicareLevySurcharge, 0);
    assert.equal(withNewKey.flags.medicareExemption, true);
  });

  it('computes salarySacrificeSavings (income tax saved, 15% super tax, net savings)', () => {
    // FY 2026-27, $120,000 resident (30% bracket + 2% Medicare), $10,000 salary sacrifice
    const res = calculateAuSalary({
      amount: 120000,
      financialYear: '2026-27',
      residency: 'resident',
      salarySacrifice: 10000,
    });

    assert.equal(SUPER_CONTRIBUTIONS_TAX_RATE, 0.15);
    assert.equal(res.salarySacrificeSavings.salarySacrifice, 10000);
    assert.equal(res.salarySacrificeSavings.incomeTaxSaved, 3000);
    assert.equal(res.salarySacrificeSavings.medicareLevySaved, 200);
    assert.equal(res.salarySacrificeSavings.mlsSaved, 0);
    assert.equal(res.salarySacrificeSavings.totalTaxSaved, 3200);
    assert.equal(res.salarySacrificeSavings.superContributionsTax, 1500);
    assert.equal(res.salarySacrificeSavings.netIncomeTaxSaved, 1500);
    assert.equal(res.salarySacrificeSavings.netTaxSaved, 1700);
    assert.equal(res.flags.availableConcessionalSacrificeCap, 18100);
    assert.equal(res.flags.remainingConcessionalCap, 8100);
  });

  it('returns zeroed salarySacrificeSavings when salarySacrifice is 0', () => {
    const res = calculateAuSalary({ amount: 95000, financialYear: '2026-27' });
    assert.equal(res.salarySacrificeSavings.salarySacrifice, 0);
    assert.equal(res.salarySacrificeSavings.incomeTaxSaved, 0);
    assert.equal(res.salarySacrificeSavings.superContributionsTax, 0);
    assert.equal(res.salarySacrificeSavings.netTaxSaved, 0);
  });
});

describe('Tax Cliff Radar — MLS Cliff Detector (analyzeMlsCliff)', () => {
  it('flags uninsured single resident at $102,000 (FY 2026-27) as approaching $105,000 MLS cliff', () => {
    const input = {
      amount: 102000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
    };
    const mls = analyzeMlsCliff(input);

    assert.equal(mls.type, 'mls_cliff');
    assert.equal(mls.status, 'approaching_cliff');
    assert.equal(mls.severity, 'warning');
    assert.equal(mls.applicable, true);
    assert.equal(mls.metrics.baseThreshold, 105000);
    assert.equal(mls.metrics.nextCliffThreshold, 105000);
    assert.equal(mls.metrics.distanceToNextCliff, 3000);
    assert.equal(mls.metrics.isApproachingNextCliff, true);
    assert.equal(mls.metrics.currentMlsAmount, 0);
    assert.equal(mls.metrics.triggeredExtraMlsAtNextCliff, 1050.01);
    assert.equal(mls.metrics.canSalarySacrificeAvoidThreshold, false);
    assert.equal(mls.metrics.salarySacrificeBuffer.offsetsFullMlsCost, true);
  });

  it('reports below_threshold info for uninsured single resident at $95,000 (FY 2026-27)', () => {
    const input = {
      amount: 95000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
    };
    const mls = analyzeMlsCliff(input);

    assert.equal(mls.status, 'below_threshold');
    assert.equal(mls.severity, 'info');
    assert.equal(mls.metrics.baseThreshold, 105000);
    assert.equal(mls.metrics.distanceToNextCliff, 10000);
    assert.equal(mls.metrics.isApproachingNextCliff, false);
    assert.equal(mls.metrics.triggeredExtraMlsAtNextCliff, 1050.01);
  });

  it('detects critical negative take-home dead zone immediately above $105,000 MLS cliff', () => {
    const input = {
      amount: 105500,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
    };
    const res = calculateAuSalary(input);
    const mls = analyzeMlsCliff(input, res);

    assert.equal(mls.status, 'in_cliff_zone');
    assert.equal(mls.severity, 'critical');
    assert.equal(mls.metrics.inNegativeTakeHomeZone, true);
    assert.equal(mls.metrics.crossedCliffThreshold, 105000);
    assert.equal(mls.metrics.amountAboveCrossedCliff, 500);
    assert.equal(mls.metrics.currentMlsAmount, 1055);
    assert.ok(mls.metrics.takeHomeDropVsThreshold > 700);
    assert.ok(
      mls.metrics.breakEvenGrossAfterCliff > 106500 && mls.metrics.breakEvenGrossAfterCliff < 106600
    );
    assert.equal(mls.metrics.deductionsNeededToAvoidCurrentTier, 500);

    // Confirm breakEvenGrossAfterCliff actually recovers take-home pay
    const atBreakEven = calculateAuSalary({
      ...input,
      amount: mls.metrics.breakEvenGrossAfterCliff,
    });
    assert.ok(atBreakEven.annual.netPay >= mls.metrics.netPayAtCrossedThreshold);
  });

  it('applies family threshold + $1,500 per extra dependent child', () => {
    const input = {
      amount: 211000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
      isFamily: true,
      dependentsCount: 3, // base $210,000 + 2 * $1,500 = $213,000
    };
    const mls = analyzeMlsCliff(input);

    assert.equal(mls.metrics.isFamilyThreshold, true);
    assert.equal(mls.metrics.baseThreshold, 213000);
    assert.equal(mls.metrics.distanceToNextCliff, 2000);
    assert.equal(mls.status, 'approaching_cliff');
    assert.equal(mls.severity, 'warning');
  });

  it('returns exempt/covered for insured, WHM, non-resident, and medicare-exempt taxpayers', () => {
    const insured = analyzeMlsCliff({
      amount: 120000,
      financialYear: '2026-27',
      hasPrivateHospitalCover: true,
    });
    assert.equal(insured.status, 'covered');
    assert.equal(insured.severity, 'none');

    const medExempt = analyzeMlsCliff({
      amount: 150000,
      financialYear: '2026-27',
      hasPrivateHospitalCover: false,
      medicareExemption: true,
    });
    assert.equal(medExempt.status, 'exempt');
    assert.equal(medExempt.severity, 'none');

    const whm = analyzeMlsCliff({
      amount: 150000,
      financialYear: '2026-27',
      residency: 'whm',
      hasPrivateHospitalCover: false,
    });
    assert.equal(whm.status, 'exempt');
    assert.equal(whm.severity, 'none');
  });
});

describe('Tax Cliff Radar — Marginal Bracket Jump Detector (analyzeMarginalBracketJump)', () => {
  it('detects $188,000 resident approaching the $190,000 45% top marginal bracket', () => {
    const input = { amount: 188000, financialYear: '2026-27', residency: 'resident' };
    const jump = analyzeMarginalBracketJump(input);

    assert.equal(jump.type, 'marginal_bracket_jump');
    assert.equal(jump.status, 'approaching_jump');
    assert.equal(jump.severity, 'warning');
    assert.equal(jump.metrics.currentMarginalRate, 0.37);
    assert.equal(jump.metrics.currentEffectiveMarginalRate, 0.39);
    assert.equal(jump.metrics.nextBracketThreshold, 190000);
    assert.equal(jump.metrics.nextMarginalRate, 0.45);
    assert.equal(jump.metrics.nextEffectiveMarginalRate, 0.47);
    assert.equal(jump.metrics.marginalRateJump, 0.08);
    assert.equal(jump.metrics.distanceToNextBracket, 2000);
    assert.equal(jump.metrics.isTopBracket, false);
  });

  it('recognizes top bracket cleanly with null next threshold', () => {
    const jump = analyzeMarginalBracketJump({
      amount: 220000,
      financialYear: '2026-27',
      residency: 'resident',
    });

    assert.equal(jump.status, 'top_bracket');
    assert.equal(jump.severity, 'info');
    assert.equal(jump.metrics.isTopBracket, true);
    assert.equal(jump.metrics.currentMarginalRate, 0.45);
    assert.equal(jump.metrics.nextBracketThreshold, null);
    assert.equal(jump.metrics.distanceToNextBracket, null);
  });
});

describe('Tax Cliff Radar — Super Concessional Sweet Spot (analyzeSuperSweetSpot)', () => {
  it('calculates exact remaining cap and net tax savings at $188,000 (FY 2026-27)', () => {
    const input = {
      amount: 188000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: true,
    };
    const sup = analyzeSuperSweetSpot(input);

    // Employer SG: $188,000 * 12% = $22,560; Cap $32,500 -> Remaining $9,940
    // All $9,940 is in 37% + 2% Medicare bracket (39% - 15% super tax = 24% net)
    assert.equal(sup.type, 'super_sweet_spot');
    assert.equal(sup.status, 'opportunity');
    assert.equal(sup.severity, 'opportunity');
    assert.equal(sup.metrics.concessionalCap, 32500);
    assert.equal(sup.metrics.employerSuper, 22560);
    assert.equal(sup.metrics.remainingConcessionalCap, 9940);
    assert.equal(sup.metrics.maxCapScenario.additionalSacrifice, 9940);
    assert.equal(sup.metrics.maxCapScenario.incomeTaxSaved, 3677.8);
    assert.equal(sup.metrics.maxCapScenario.medicareLevySaved, 198.8);
    assert.equal(sup.metrics.maxCapScenario.superContributionsTax, 1491);
    assert.equal(sup.metrics.maxCapScenario.netIncomeTaxSaved, 2186.8);
    assert.equal(sup.metrics.maxCapScenario.netTaxSaved, 2385.6);
    assert.equal(sup.metrics.optimalSweetSpotScenario.additionalSacrifice, 9940);
  });

  it('avoids sacrificing into the 0% tax-free threshold for lower incomes', () => {
    // $40,000 resident (FY 2026-27): SG = $4,800, remaining cap = $27,700.
    // Sacrificing full $27,700 drops taxable income to $12,300 (below $18,200 0% threshold!)
    const sup = analyzeSuperSweetSpot({
      amount: 40000,
      financialYear: '2026-27',
      residency: 'resident',
    });

    assert.ok(
      sup.metrics.optimalSweetSpotScenario.netTaxSaved > sup.metrics.maxCapScenario.netTaxSaved
    );
    assert.ok(sup.metrics.optimalSweetSpotScenario.projectedTaxableIncome >= 18200);
  });

  it('supports ABN (noSuperGuarantee) full cap and optional targetSacrificeAmount', () => {
    const sup = analyzeSuperSweetSpot(
      {
        amount: 120000,
        financialYear: '2026-27',
        residency: 'resident',
        noSuperGuarantee: true,
      },
      null,
      { targetSacrificeAmount: 10000 }
    );

    assert.equal(sup.metrics.employerSuper, 0);
    assert.equal(sup.metrics.remainingConcessionalCap, 32500);
    assert.equal(sup.metrics.customScenario.additionalSacrifice, 10000);
    assert.equal(sup.metrics.customScenario.incomeTaxSaved, 3000);
    assert.equal(sup.metrics.customScenario.netTaxSaved, 1700);
  });

  it('flags cap_exceeded when existing contributions surpass concessional cap', () => {
    const sup = analyzeSuperSweetSpot({
      amount: 180000,
      financialYear: '2026-27',
      salarySacrifice: 15000,
    });

    assert.equal(sup.status, 'cap_exceeded');
    assert.equal(sup.severity, 'warning');
    assert.equal(sup.metrics.capExceeded, true);
    assert.equal(sup.metrics.capExcess, 4100);
    assert.equal(sup.metrics.remainingConcessionalCap, 0);
  });
});

describe('Unified analyzeTaxInsights orchestrator', () => {
  it('returns machine-readable insights array and top-level summary fields', () => {
    const input = {
      amount: 102000,
      financialYear: '2026-27',
      residency: 'resident',
      hasPrivateHospitalCover: false,
    };
    const result = calculateAuSalary(input);
    const analysis = analyzeTaxInsights(input, result);

    assert.equal(analysis.financialYear, '2026-27');
    assert.equal(analysis.grossAnnual, 102000);
    assert.equal(analysis.insights.length, 3);
    assert.deepEqual(
      analysis.insights.map((i) => i.type),
      ['mls_cliff', 'marginal_bracket_jump', 'super_sweet_spot']
    );
    for (const item of analysis.insights) {
      assert.ok(typeof item.id === 'string' && item.id.length > 0);
      assert.ok(typeof item.type === 'string' && item.type.length > 0);
      assert.ok(typeof item.status === 'string' && item.status.length > 0);
      assert.ok(['critical', 'warning', 'opportunity', 'info', 'none'].includes(item.severity));
      assert.ok(item.metrics && typeof item.metrics === 'object');
    }
  });
});
