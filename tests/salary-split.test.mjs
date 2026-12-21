// tests/salary-split.test.mjs
// Verifies AU & TW gross-salary split helper keeps the donut chart and top split bar
// strictly on a 100% nominal gross denominator (matching Breakdown table row 1,
// excluding employer-paid Super / 6% Labor Pension).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calculateAuSalary } from '../src/lib/au-tax.js';
import { calculateTwSalary } from '../src/lib/tw/tw-tax.js';
import { getAuGrossSplit, getTwGrossSplit } from '../src/lib/calculator-ui/salary-split.js';

describe('TW gross salary split (donut & bar parity)', () => {
  it('uses exact $720,000 gross denominator for $60,000/mo x 12 without voluntary pension (2027 default)', () => {
    const res = calculateTwSalary({
      year: '2027',
      inputMode: 'monthly',
      monthlySalary: 60000,
      guaranteedMonths: 12,
      voluntaryPensionRate: 0,
    });
    const split = getTwGrossSplit(res);
    const byKey = Object.fromEntries(split.segments.map((s) => [s.key, s]));

    assert.equal(split.gross, 720000);
    assert.equal(byKey.net.amount, 681592);
    assert.equal(byKey.tax.amount, 12800);
    assert.equal(byKey.ins.amount, 25608);
    assert.equal(byKey.pen.amount, 0);

    assert.equal(byKey.net.pct.toFixed(1), '94.7');
    assert.equal(byKey.tax.pct.toFixed(1), '1.8');
    assert.equal(byKey.ins.pct.toFixed(1), '3.6');

    const total = split.segments.reduce((sum, s) => sum + s.amount, 0);
    assert.equal(total, 720000);
  });

  it('splits voluntary labor pension (6%) as a separate segment while keeping sum = $720,000', () => {
    const res = calculateTwSalary({
      year: '2026',
      inputMode: 'monthly',
      monthlySalary: 60000,
      guaranteedMonths: 12,
      voluntaryPensionRate: 0.06,
    });
    const split = getTwGrossSplit(res);
    const byKey = Object.fromEntries(split.segments.map((s) => [s.key, s]));

    assert.equal(split.gross, 720000);
    assert.ok(byKey.pen.amount > 0);
    assert.equal(
      split.segments.reduce((sum, s) => sum + s.amount, 0),
      720000
    );
  });
});

describe('AU gross salary split (donut & bar parity)', () => {
  it('uses exact $100,000 gross denominator when excl. Super', () => {
    const res = calculateAuSalary({
      financialYear: '2026-27',
      mode: 'annual',
      amount: 100000,
      includesSuper: false,
    });
    const split = getAuGrossSplit(res);

    assert.equal(split.gross, 100000);
    assert.equal(
      Math.round(split.segments.reduce((sum, s) => sum + s.amount, 0)),
      100000
    );
  });

  it('uses unpacked base gross ($71,429) when $80,000 incl. Super (no employer super inflation)', () => {
    const res = calculateAuSalary({
      financialYear: '2026-27',
      mode: 'annual',
      amount: 80000,
      includesSuper: true,
    });
    const split = getAuGrossSplit(res);

    assert.equal(Math.round(split.gross), 71429);
    assert.equal(split.gross, res.annual.gross);
    assert.equal(
      Math.round(split.segments.reduce((sum, s) => sum + s.amount, 0)),
      Math.round(split.gross)
    );
  });

  it('shows salary sacrifice and HECS-HELP segments when > 0 and sums to gross', () => {
    const res = calculateAuSalary({
      financialYear: '2026-27',
      mode: 'annual',
      amount: 100000,
      includesSuper: false,
      salarySacrifice: 5000,
      hasHelpDebt: true,
    });
    const split = getAuGrossSplit(res);
    const byKey = Object.fromEntries(split.segments.map((s) => [s.key, s]));

    assert.ok(byKey.sac.amount > 0);
    assert.ok(byKey.help.amount > 0);
    assert.equal(
      Math.round(split.segments.reduce((sum, s) => sum + s.amount, 0)),
      Math.round(split.gross)
    );
  });
});
