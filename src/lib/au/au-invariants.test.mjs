// src/lib/au/au-invariants.test.mjs
// Combinatorial matrix invariant tests for PayGauge Australia.
// Run with: node --test src/lib/au/au-invariants.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CALCULATOR_FINANCIAL_YEARS,
  calculateAuSalary,
  getAuCapabilities,
} from '../au-tax.js';
import { analyzeTaxInsights } from './tax-cliff-radar.js';
import { calculateTaxAllocation } from './tax-allocation.js';
import { getTaxRulesSummary } from './tax-rates-data.js';
import { formatRuleCardsCopy } from './tax-rates-i18n.js';

const RESIDENCIES = ['resident', 'whm', 'non_resident'];
const SALARIES = [0, 18200, 29000, 45000, 80000, 110000, 150000, 300000];

// Representative cross-toggle profiles covering MES, ABN, HECS, Private Cover,
// $1,000 Standard Deduction vs manual deductions, Maximise Super, Incl. Super, and Casual Loading.
const TOGGLE_PROFILES = [
  {
    name: 'baseline',
    medicareExempt: false,
    noSuperGuarantee: false,
    hasHelpDebt: false,
    hasPrivateHospitalCover: true,
    applyStandardDeduction: false,
    deductions: 0,
    maximiseConcessionalSuper: false,
    includesSuper: false,
  },
  {
    name: 'hecs-no-cover',
    medicareExempt: false,
    noSuperGuarantee: false,
    hasHelpDebt: true,
    hasPrivateHospitalCover: false,
    applyStandardDeduction: false,
    deductions: 0,
    maximiseConcessionalSuper: false,
    includesSuper: false,
  },
  {
    name: 'mes-no-cover-hecs',
    medicareExempt: true,
    noSuperGuarantee: false,
    hasHelpDebt: true,
    hasPrivateHospitalCover: false,
    applyStandardDeduction: false,
    deductions: 0,
    maximiseConcessionalSuper: false,
    includesSuper: false,
  },
  {
    name: 'abn-incl-super-maximise',
    medicareExempt: false,
    noSuperGuarantee: true,
    hasHelpDebt: false,
    hasPrivateHospitalCover: true,
    applyStandardDeduction: false,
    deductions: 0,
    maximiseConcessionalSuper: true,
    includesSuper: true,
  },
  {
    name: 'std-deduction-only',
    medicareExempt: false,
    noSuperGuarantee: false,
    hasHelpDebt: true,
    hasPrivateHospitalCover: false,
    applyStandardDeduction: true,
    deductions: 0,
    maximiseConcessionalSuper: false,
    includesSuper: false,
  },
  {
    name: 'std-deduction-vs-lower-manual',
    medicareExempt: false,
    noSuperGuarantee: false,
    hasHelpDebt: false,
    hasPrivateHospitalCover: true,
    applyStandardDeduction: true,
    deductions: 500,
    maximiseConcessionalSuper: false,
    includesSuper: false,
  },
  {
    name: 'std-deduction-vs-higher-manual',
    medicareExempt: false,
    noSuperGuarantee: false,
    hasHelpDebt: false,
    hasPrivateHospitalCover: true,
    applyStandardDeduction: true,
    deductions: 2500,
    maximiseConcessionalSuper: false,
    includesSuper: false,
  },
  {
    name: 'maximise-super-hecs-no-cover',
    medicareExempt: false,
    noSuperGuarantee: false,
    hasHelpDebt: true,
    hasPrivateHospitalCover: false,
    applyStandardDeduction: true,
    deductions: 0,
    maximiseConcessionalSuper: true,
    includesSuper: false,
  },
  {
    name: 'mes-abn-maximise-annual-casual-ignored',
    medicareExempt: true,
    noSuperGuarantee: true,
    hasHelpDebt: true,
    hasPrivateHospitalCover: false,
    applyStandardDeduction: true,
    deductions: 500,
    maximiseConcessionalSuper: true,
    includesSuper: true,
    casualLoading: true,
  },
];

function assertNoInvalidValues(value, path = 'root') {
  assert.notEqual(value, undefined, `Unexpected undefined at ${path}`);
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `Non-finite number (${value}) at ${path}`);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoInvalidValues(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    assertNoInvalidValues(v, `${path}.${k}`);
  }
}

describe('PayGauge AU — Combinatorial Matrix Invariants', () => {
  it('verifies conservation, capability gating, no NaN/undefined/negative tax, and tax-allocation parity across all 1,512 combinations', () => {
    let totalCases = 0;

    for (const residency of RESIDENCIES) {
      for (const fy of CALCULATOR_FINANCIAL_YEARS) {
        for (const amount of SALARIES) {
          for (const profile of TOGGLE_PROFILES) {
            totalCases++;
            const ctx = `${residency} | ${fy} | $${amount} | ${profile.name}`;
            const input = {
              mode: 'annual',
              amount,
              financialYear: fy,
              residency,
              medicareExempt: profile.medicareExempt,
              noSuperGuarantee: profile.noSuperGuarantee,
              hasHelpDebt: profile.hasHelpDebt,
              hasPrivateHospitalCover: profile.hasPrivateHospitalCover,
              applyStandardDeduction: profile.applyStandardDeduction,
              deductions: profile.deductions,
              maximiseConcessionalSuper: profile.maximiseConcessionalSuper,
              includesSuper: profile.includesSuper,
              casualLoading: Boolean(profile.casualLoading),
            };

            const res = calculateAuSalary(input);
            const app = res.applicable;

            // 1. Recursive integrity: no NaN, undefined, Infinity
            assertNoInvalidValues(res, ctx);

            // Non-negative tax & super components
            for (const field of [
              'gross',
              'salarySacrifice',
              'deductions',
              'taxableIncome',
              'grossIncomeTax',
              'lito',
              'incomeTax',
              'medicareLevy',
              'medicareLevySurcharge',
              'helpRepayment',
              'totalTax',
              'netPay',
              'superannuation',
              'totalSuperannuation',
            ]) {
              assert.ok(
                res.annual[field] >= 0,
                `Negative annual.${field} (${res.annual[field]}) in ${ctx}`
              );
            }

            // 2. Money conservation (<= $0.01 error)
            const taxSum =
              res.annual.incomeTax +
              res.annual.medicareLevy +
              res.annual.medicareLevySurcharge +
              res.annual.helpRepayment;
            assert.ok(
              Math.abs(taxSum - res.annual.totalTax) <= 0.01,
              `totalTax mismatch (${taxSum} vs ${res.annual.totalTax}) in ${ctx}`
            );
            const grossReconstructed =
              res.annual.netPay + res.annual.totalTax + res.annual.salarySacrifice;
            assert.ok(
              Math.abs(grossReconstructed - res.annual.gross) <= 0.01,
              `gross conservation mismatch (${grossReconstructed} vs ${res.annual.gross}) in ${ctx}`
            );

            // 3. Capability enforcement: whenever applicable[key] === false, amount === 0
            if (!app.lito) {
              assert.equal(res.annual.lito, 0, `LITO must be 0 in ${ctx}`);
            }
            if (!app.medicareLevy) {
              assert.equal(res.annual.medicareLevy, 0, `Medicare levy must be 0 in ${ctx}`);
            }
            if (!app.mls) {
              assert.equal(res.annual.medicareLevySurcharge, 0, `MLS must be 0 in ${ctx}`);
            }
            if (!app.hecsHelp) {
              assert.equal(res.annual.helpRepayment, 0, `HECS-HELP must be 0 in ${ctx}`);
            }
            if (!app.superSG) {
              assert.equal(res.annual.superannuation, 0, `Employer SG must be 0 in ${ctx}`);
              // ABN must ignore includesSuper reverse deduction
              assert.equal(res.annual.gross, amount, `ABN must ignore inclSuper in ${ctx}`);
            }
            if (!app.standardDeduction1000) {
              assert.equal(
                res.flags.applyStandardDeduction,
                false,
                `Standard deduction flag must be false in ${ctx}`
              );
              assert.equal(
                res.annual.deductions,
                profile.deductions,
                `Standard deduction must not apply in ${ctx}`
              );
            } else if (profile.applyStandardDeduction) {
              assert.equal(
                res.annual.deductions,
                Math.max(1000, profile.deductions),
                `Standard deduction must take Math.max(1000, manual) in ${ctx}`
              );
            }

            // Annual mode must ignore casualLoading
            if (!profile.includesSuper || !app.superSG) {
              assert.equal(res.annual.gross, amount, `Annual mode must ignore casualLoading in ${ctx}`);
            }

            // 4. Tax Cliff Radar respects applicable flags strictly
            const insights = analyzeTaxInsights(input, res);
            assertNoInvalidValues(insights, `radar:${ctx}`);
            if (!app.mls) {
              assert.equal(
                insights.mlsCliff.applicable,
                false,
                `MLS radar must be disabled when applicable.mls is false (${ctx})`
              );
              assert.equal(insights.mlsCliff.severity, 'none');
            }

            // 5. Tax Allocation parity: 14 categories sum matches incomeTax within <= 1
            const alloc = calculateTaxAllocation(res);
            assert.equal(alloc.categories.length, 14);
            const sumExact = alloc.categories.reduce((s, c) => s + c.annual, 0);
            const sumRounded = alloc.categories.reduce((s, c) => s + c.annualRounded, 0);
            assert.ok(
              Math.abs(sumExact - res.annual.incomeTax) <= 0.01,
              `Allocation exact sum (${sumExact}) vs incomeTax (${res.annual.incomeTax}) in ${ctx}`
            );
            assert.ok(
              Math.abs(sumRounded - res.annual.incomeTax) <= 1,
              `Allocation rounded sum (${sumRounded}) vs incomeTax (${res.annual.incomeTax}) in ${ctx}`
            );
          }
        }
      }
    }

    assert.equal(
      totalCases,
      RESIDENCIES.length * CALCULATOR_FINANCIAL_YEARS.length * SALARIES.length * TOGGLE_PROFILES.length
    );
  });

  it('enforces /au/tax-rates card layout and count per AU_RESIDENCY_CAPABILITIES across all years and residencies', () => {
    for (const residency of RESIDENCIES) {
      for (const fy of CALCULATOR_FINANCIAL_YEARS) {
        const rules = getTaxRulesSummary(fy, residency, 110000);
        const cards = formatRuleCardsCopy('zh-TW', rules);
        const app = getAuCapabilities({ residency, fy });

        if (residency === 'resident') {
          assert.equal(app.taxRatesCardLayout, '3col');
          assert.equal(cards.length, fy >= '2026-27' ? 6 : 5);
          assert.equal(
            cards.some((c) => c.id === 'std-deduction'),
            fy >= '2026-27'
          );
        } else {
          assert.equal(app.taxRatesCardLayout, '2col');
          assert.equal(cards.length, 2);
          assert.deepEqual(
            cards.map((c) => c.id),
            ['super', 'medicare-exempt']
          );
        }
      }
    }
  });
});
