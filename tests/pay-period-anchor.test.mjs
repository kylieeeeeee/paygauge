// tests/pay-period-anchor.test.mjs
// Verifies zero-drift round-trip pay-period switching for both TW (annual <-> monthly)
// and AU (annual <-> hourly), plus anchor invalidation on manual edits or factor changes.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAuConversionKey,
  buildTwConversionKey,
  convertAuPayPeriodAmount,
  convertTwPayPeriodAmount,
  createPayPeriodAnchor,
} from '../src/lib/pay-period-anchor.js';
import { calculateAuSalary } from '../src/lib/au-tax.js';
import { calculateTwSalary } from '../src/lib/tw/tw-tax.js';

describe('Pay-period anchor: TW (annual <-> monthly)', () => {
  it('restores exact 2,770,000 (annual, 12m) after annual -> monthly -> annual with zero drift', () => {
    const anchor = createPayPeriodAnchor();
    const key = buildTwConversionKey({ guaranteedMonths: 12 });

    // User enters 2,770,000 in annual mode
    anchor.set('annual', 2770000, key);

    // Switch annual -> monthly (rounded display integer: 230,833)
    const monthly = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'monthly',
      currentAmount: 2770000,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 12 }),
    });
    assert.equal(monthly, 230833);

    // Switch monthly -> annual without editing: must restore exact 2,770,000 (not 2,769,996)
    const restoredAnnual = anchor.resolveSwitch({
      fromMode: 'monthly',
      toMode: 'annual',
      currentAmount: monthly,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 12 }),
    });
    assert.equal(restoredAnnual, 2770000);

    // Repeated round-trip toggling stays exact
    const monthly2 = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'monthly',
      currentAmount: restoredAnnual,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 12 }),
    });
    assert.equal(monthly2, 230833);
  });

  it('recomputes when user manually edits monthly input or changes guaranteedMonths', () => {
    const anchor = createPayPeriodAnchor();
    const key12 = buildTwConversionKey({ guaranteedMonths: 12 });

    anchor.set('annual', 2770000, key12);
    const monthly = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'monthly',
      currentAmount: 2770000,
      conversionKey: key12,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 12 }),
    });
    assert.equal(monthly, 230833);

    // User changes guaranteedMonths from 12 to 14 -> anchor invalidated
    anchor.clear();
    const key14 = buildTwConversionKey({ guaranteedMonths: 14 });
    const annual14 = anchor.resolveSwitch({
      fromMode: 'monthly',
      toMode: 'annual',
      currentAmount: monthly,
      conversionKey: key14,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 14 }),
    });
    assert.equal(annual14, Math.round(230833 * 14));

    // User manually edits annual input to 1,500,000
    anchor.set('annual', 1500000, key14);
    const m14 = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'monthly',
      currentAmount: 1500000,
      conversionKey: key14,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 14 }),
    });
    assert.equal(m14, Math.round(1500000 / 14));

    const backTo150 = anchor.resolveSwitch({
      fromMode: 'monthly',
      toMode: 'annual',
      currentAmount: m14,
      conversionKey: key14,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 14 }),
    });
    assert.equal(backTo150, 1500000);
  });
});

describe('Pay-period anchor: AU (annual <-> hourly)', () => {
  it('restores exact annual salary after annual -> hourly -> annual with zero drift', () => {
    const anchor = createPayPeriodAnchor();
    const factors = { hoursPerWeek: 38, casualLoading: false, includesSuper: false };
    const key = buildAuConversionKey(factors);

    // User enters $80,000 annual
    anchor.set('annual', 80000, key);

    const hourly = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'hourly',
      currentAmount: 80000,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertAuPayPeriodAmount({ fromMode, toMode, amount, ...factors }),
    });
    assert.equal(hourly, 40.49);

    // Without anchor, 40.49 * 38 * 52 = 80008.24; with anchor must restore exact 80000
    const restoredAnnual = anchor.resolveSwitch({
      fromMode: 'hourly',
      toMode: 'annual',
      currentAmount: hourly,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertAuPayPeriodAmount({ fromMode, toMode, amount, ...factors }),
    });
    assert.equal(restoredAnnual, 80000);
  });

  it('restores exact hourly rate after hourly -> annual -> hourly and invalidates when factors change', () => {
    const anchor = createPayPeriodAnchor();
    const factors = { hoursPerWeek: 38, casualLoading: true, includesSuper: false };
    const key = buildAuConversionKey(factors);

    anchor.set('hourly', 37.55, key);
    const annual = anchor.resolveSwitch({
      fromMode: 'hourly',
      toMode: 'annual',
      currentAmount: 37.55,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertAuPayPeriodAmount({ fromMode, toMode, amount, ...factors }),
    });
    assert.equal(annual, Math.round(37.55 * 1.25 * 38 * 52));

    const restoredHourly = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'hourly',
      currentAmount: annual,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertAuPayPeriodAmount({ fromMode, toMode, amount, ...factors }),
    });
    assert.equal(restoredHourly, 37.55);

    // Changing includesSuper or hoursPerWeek invalidates the anchor
    const newFactors = { hoursPerWeek: 40, casualLoading: true, includesSuper: true };
    const newKey = buildAuConversionKey(newFactors);
    anchor.clear();
    const newAnnual = anchor.resolveSwitch({
      fromMode: 'hourly',
      toMode: 'annual',
      currentAmount: restoredHourly,
      conversionKey: newKey,
      convert: ({ fromMode, toMode, amount }) =>
        convertAuPayPeriodAmount({ fromMode, toMode, amount, ...newFactors }),
    });
    assert.equal(newAnnual, Math.round(37.55 * 1.25 * 40 * 52));
  });

  it('locks AU calculation input to exact unrounded anchor $100,000 on annual -> hourly switch (zero net-pay jump)', () => {
    const anchor = createPayPeriodAnchor();
    const factors = { hoursPerWeek: 38, casualLoading: false, includesSuper: false };
    const key = buildAuConversionKey(factors);

    anchor.set('annual', 100000, key);
    const baseline = calculateAuSalary({
      financialYear: '2026-27',
      mode: 'annual',
      amount: 100000,
      ...factors,
    });
    assert.equal(Math.round(baseline.annual.netPay), 77480);

    // Switch annual -> hourly: display input rounds to $50.61
    const hourlyDisplay = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'hourly',
      currentAmount: 100000,
      conversionKey: key,
      convert: ({ fromMode, toMode, amount }) =>
        convertAuPayPeriodAmount({ fromMode, toMode, amount, ...factors }),
    });
    assert.equal(hourlyDisplay, 50.61);

    // Effective input sent to calculation engine stays exact annual $100,000 (not 50.61 * 1,976 = $100,005)
    const effective = anchor.getEffectiveInput({
      mode: 'hourly',
      currentAmount: hourlyDisplay,
      conversionKey: key,
    });
    assert.deepEqual(effective, { mode: 'annual', amount: 100000, isAnchored: true });

    const switchedRes = calculateAuSalary({
      financialYear: '2026-27',
      mode: effective.mode,
      amount: effective.amount,
      ...factors,
    });
    assert.equal(switchedRes.annual.gross, baseline.annual.gross);
    assert.equal(Math.round(switchedRes.annual.netPay), 77480);

    // Confirm unanchored hourly $50.61 would have drifted to $77,484
    const unanchoredRes = calculateAuSalary({
      financialYear: '2026-27',
      mode: 'hourly',
      amount: hourlyDisplay,
      ...factors,
    });
    assert.equal(Math.round(unanchoredRes.annual.netPay), 77484);

    // Manual edit to hourly input immediately releases anchor and recalculates from new value
    anchor.set('hourly', 52, key);
    const edited = anchor.getEffectiveInput({
      mode: 'hourly',
      currentAmount: 52,
      conversionKey: key,
    });
    assert.deepEqual(edited, { mode: 'hourly', amount: 52, isAnchored: false });
  });
});

describe('Pay-period anchor: TW effective calculation locking', () => {
  it('locks TW calculation input to exact unrounded anchor $2,770,000 on annual -> monthly switch (zero drift)', () => {
    const anchor = createPayPeriodAnchor();
    const key12 = buildTwConversionKey({ guaranteedMonths: 12 });

    anchor.set('annual', 2770000, key12);
    const baseline = calculateTwSalary({
      year: '2026',
      inputMode: 'annual',
      annualSalary: 2770000,
      guaranteedMonths: 12,
    });

    // Switch annual -> monthly: display input rounds to $230,833
    const monthlyDisplay = anchor.resolveSwitch({
      fromMode: 'annual',
      toMode: 'monthly',
      currentAmount: 2770000,
      conversionKey: key12,
      convert: ({ fromMode, toMode, amount }) =>
        convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths: 12 }),
    });
    assert.equal(monthlyDisplay, 230833);

    // Effective input stays exact annual $2,770,000
    const effective = anchor.getEffectiveInput({
      mode: 'monthly',
      currentAmount: monthlyDisplay,
      conversionKey: key12,
    });
    assert.deepEqual(effective, { mode: 'annual', amount: 2770000, isAnchored: true });

    const switchedRes = calculateTwSalary({
      year: '2026',
      inputMode: effective.mode,
      monthlySalary: effective.mode === 'monthly' ? effective.amount : undefined,
      annualSalary: effective.mode === 'annual' ? effective.amount : undefined,
      guaranteedMonths: 12,
    });
    assert.equal(switchedRes.annual.gross, 2770000);
    assert.equal(switchedRes.annual.netPay, baseline.annual.netPay);

    // Confirm unanchored monthly $230,833 would have drifted by -$4 gross
    const unanchoredRes = calculateTwSalary({
      year: '2026',
      inputMode: 'monthly',
      monthlySalary: monthlyDisplay,
      guaranteedMonths: 12,
    });
    assert.equal(unanchoredRes.annual.gross, 2769996);

    // Manual edit or changing guaranteedMonths immediately releases anchor
    anchor.set('monthly', 235000, key12);
    assert.deepEqual(
      anchor.getEffectiveInput({ mode: 'monthly', currentAmount: 235000, conversionKey: key12 }),
      { mode: 'monthly', amount: 235000, isAnchored: false }
    );

    anchor.clear();
    const key14 = buildTwConversionKey({ guaranteedMonths: 14 });
    assert.deepEqual(
      anchor.getEffectiveInput({ mode: 'monthly', currentAmount: 235000, conversionKey: key14 }),
      { mode: 'monthly', amount: 235000, isAnchored: false }
    );
  });
});
