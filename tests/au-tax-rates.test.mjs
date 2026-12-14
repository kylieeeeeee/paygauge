// tests/au-tax-rates.test.mjs
// Run with: node --test tests/au-tax-rates.test.mjs

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CALCULATOR_FINANCIAL_YEARS,
  calculateAuSalary,
  getTaxTable,
} from '../src/lib/au-tax.js';
import {
  VALID_RESIDENCIES,
  buildTaxRatesStepChartGeometry,
  getHistoricalTaxComparison,
  getTaxRatesSnapshot,
  getTaxRulesSummary,
} from '../src/lib/au/tax-rates-data.js';
import {
  formatBracketFormula,
  formatBracketRange,
  formatRuleCardsCopy,
  getTaxRatesLabels,
} from '../src/lib/au/tax-rates-i18n.js';

describe('Tax rates snapshot & bracket breakdown accuracy', () => {
  it('sums per-bracket tax identically to au-tax.js grossIncomeTax across all years and residencies', () => {
    const sampleSalaries = [0, 18200, 37500, 45000, 80000, 110000, 150000, 220000];

    for (const fy of CALCULATOR_FINANCIAL_YEARS) {
      for (const residency of VALID_RESIDENCIES) {
        for (const salary of sampleSalaries) {
          const snap = getTaxRatesSnapshot({ salary, financialYear: fy, residency });
          const direct = calculateAuSalary({ amount: salary, financialYear: fy, residency });

          const bracketSum =
            Math.round(
              (snap.bracketRows.reduce((acc, r) => acc + r.taxInBracket, 0) + Number.EPSILON) * 100
            ) / 100;

          assert.equal(
            bracketSum,
            direct.annual.grossIncomeTax,
            `Bracket sum mismatch for FY ${fy} ${residency} $${salary}`
          );
          assert.equal(snap.calc.annual.incomeTax, direct.annual.incomeTax);
          assert.equal(snap.calc.annual.netPay, direct.annual.netPay);
        }
      }
    }
  });

  it('highlights exactly one active bracket when salary > 0 and none when salary === 0', () => {
    const zeroSnap = getTaxRatesSnapshot({ salary: 0, financialYear: '2026-27', residency: 'resident' });
    assert.equal(zeroSnap.bracketRows.filter((r) => r.isCurrent).length, 0);

    const activeSnap = getTaxRatesSnapshot({
      salary: 110000,
      financialYear: '2026-27',
      residency: 'resident',
    });
    const activeRows = activeSnap.bracketRows.filter((r) => r.isCurrent);
    assert.equal(activeRows.length, 1);
    assert.equal(activeRows[0].rate, 0.3);
    assert.equal(activeSnap.marginalPct, '30');
  });
});

describe('Tax rates SVG chart geometry', () => {
  it('generates valid SVG paths and keeps effective rate <= marginal rate for positive salaries', () => {
    for (const residency of VALID_RESIDENCIES) {
      const chart = buildTaxRatesStepChartGeometry({
        salary: 110000,
        financialYear: '2026-27',
        residency,
      });

      assert.ok(chart.fullLinePath.startsWith('M '));
      assert.ok(chart.fullAreaPath.endsWith('Z'));
      assert.ok(chart.effectiveLinePath.startsWith('M '));
      assert.equal(chart.hasUserMarker, true);
      // Higher Y in SVG coordinates means lower rate
      assert.ok(
        chart.userEffectiveY >= chart.userMarginalY - 0.01,
        `Effective rate (${chart.snapshot.effectiveIncomeTaxRate}%) should not exceed marginal rate (${chart.snapshot.marginalPct}%)`
      );
      assert.ok(chart.xTicks.length >= 2);
      assert.equal(chart.yTicks.length, 4);
    }
  });

  it('fills 100% edge-to-edge with no grey tail once entering the 45% top bracket', () => {
    const chart = buildTaxRatesStepChartGeometry({
      salary: 195000,
      financialYear: '2026-27',
      residency: 'resident',
    });
    assert.equal(chart.fillToEnd, true);
    assert.equal(chart.clipWidth, chart.vbW);
    assert.equal(chart.showDropLine, false);
    assert.equal(chart.userX, chart.vbW - chart.padR);
  });
  it('starts the effective-rate curve at brackets[0].rate (15% WHM, 30% non-resident) with no bogus 0% ramp', () => {
    const whm = buildTaxRatesStepChartGeometry({
      salary: 17000,
      financialYear: '2026-27',
      residency: 'whm',
    });
    assert.ok(whm.effectiveLinePath.startsWith(`M ${whm.padL} ${whm.userMarginalY}`));

    const nonRes = buildTaxRatesStepChartGeometry({
      salary: 17000,
      financialYear: '2026-27',
      residency: 'non_resident',
    });
    assert.ok(nonRes.effectiveLinePath.startsWith(`M ${nonRes.padL} ${nonRes.userMarginalY}`));
  });
});

describe('Statutory rules summary directly from ATO tables', () => {
  it('matches au-tax-tables values for 2026-27 and 2023-24 without hardcoding', () => {
    const r27 = getTaxRulesSummary('2026-27', 'resident', 110000);
    const t27 = getTaxTable('2026-27');
    assert.equal(r27.superannuation.rate, t27.superGuarantee.rate);
    assert.equal(r27.superannuation.concessionalCap, t27.superGuarantee.concessionalCap);
    assert.equal(r27.mls.singleBaseMax, t27.medicareLevySurcharge.single.baseMax);
    assert.equal(r27.help.system, 'marginal');
    assert.equal(r27.help.nilMax, 69528);
    assert.equal(r27.medicare.reduction?.isProvisional, true);
    assert.equal(r27.standardDeduction.isActiveForSelection, true);
    // At $110,000 resident in 2026-27: 30% marginal + 2% Medicare = $320 saved on $1,000 deduction
    assert.equal(r27.standardDeduction.estimatedTaxSaved, 320);

    const r24 = getTaxRulesSummary('2023-24', 'resident', 110000);
    assert.equal(r24.help.system, 'total_income');
    assert.equal(r24.help.nilMax, 51549);
    assert.equal(r24.standardDeduction.isActiveForSelection, false);
    assert.equal(r24.standardDeduction.estimatedTaxSaved, 0);
  });

  it('produces 6 formatted rule cards in both EN and zh-TW', () => {
    const rules = getTaxRulesSummary('2026-27', 'resident', 110000);
    for (const lang of ['en', 'zh-TW']) {
      const cards = formatRuleCardsCopy(lang, rules);
      assert.equal(cards.length, 6);
      for (const c of cards) {
        assert.ok(c.title.length > 0);
        assert.ok(c.headline.length > 0);
        assert.ok(c.detail.length > 0);
      }
    }
  });
});

describe('Historical Stage 3 & 2026-27 tax reform comparison', () => {
  it('computes exact Stage 3 and 2026-27 tax cut net savings for a $110,000 resident', () => {
    const cmp = getHistoricalTaxComparison({
      salary: 110000,
      residency: 'resident',
      selectedYear: '2026-27',
    });

    assert.equal(cmp.rows.length, CALCULATOR_FINANCIAL_YEARS.length);
    // 2023-24 resident $110k income tax: 5092 + (110000-45000)*0.325 = 26217
    // 2024-25 resident $110k income tax: 4288 + (110000-45000)*0.30  = 23788 -> saved $2,429
    // 2026-27 resident $110k income tax: 4020 + (110000-45000)*0.30  = 23520 -> extra $268
    assert.equal(cmp.highlights.stage3NetDiff, 2429);
    assert.equal(cmp.highlights.cut2627NetDiff, 268);
    assert.equal(cmp.highlights.totalSince2324NetDiff, 2697);

    const baselineRow = cmp.rows.find((r) => r.financialYear === '2023-24');
    assert.equal(baselineRow.netDiffVs2324, 0);
    assert.equal(baselineRow.isBaseline, true);
  });
});

describe('Bilingual i18n formatting', () => {
  it('formats bracket ranges, formulas, and labels cleanly in EN and zh-TW', () => {
    for (const lang of ['en', 'zh-TW']) {
      const labels = getTaxRatesLabels(lang);
      assert.ok(labels.heading.length > 0);
      assert.ok(labels.ctaBackButton.length > 0);
      assert.ok(formatBracketRange(lang, 0, 18200).includes('$18,200'));
      assert.ok(formatBracketRange(lang, 190000, null).includes('$190,001'));
      assert.ok(
        formatBracketFormula(lang, { threshold: 45000, rate: 0.3, ratePct: '30', base: 4020 }).includes(
          '$4,020'
        )
      );
    }
  });
});
