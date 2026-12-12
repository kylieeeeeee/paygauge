// scripts/verify-tax.mjs
// Run with: node scripts/verify-tax.mjs
// Prints key 2026-27 and 2025-26 salary calculation scenarios for reconciliation
// against paycalculator.com.au and ATO published examples.

import { calculateAuSalary } from '../src/lib/au-tax.js';

const YEARS = ['2026-27', '2025-26'];

const SCENARIOS = [
  { label: 'Resident $20,000', input: { amount: 20000, residency: 'resident' } },
  { label: 'Resident $29,000 (Medicare phase-in)', input: { amount: 29000, residency: 'resident' } },
  { label: 'Resident $45,000', input: { amount: 45000, residency: 'resident' } },
  { label: 'Resident $80,000', input: { amount: 80000, residency: 'resident' } },
  { label: 'Resident $150,000', input: { amount: 150000, residency: 'resident' } },
  { label: 'Resident $300,000 (Super MCB cap)', input: { amount: 300000, residency: 'resident' } },
  { label: 'WHM $45,000', input: { amount: 45000, residency: 'whm' } },
  {
    label: 'Student $45,000 (Medicare exempt)',
    input: { amount: 45000, residency: 'resident', medicareExempt: true },
  },
  {
    label: 'Resident $80,000 (Includes Super)',
    input: { amount: 80000, residency: 'resident', includesSuper: true },
  },
  {
    label: 'Resident $350,000 (Includes Super + MCB cap)',
    input: { amount: 350000, residency: 'resident', includesSuper: true },
  },
];

function fmt(n) {
  return '$' + n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function summarizeFlags(flags) {
  const notes = [];
  if (flags.medicareReductionApplied) notes.push('MedRed');
  if (flags.medicareReductionProvisional) {
    notes.push(`MedFallback(${flags.medicareReductionSourceYear})`);
  }
  if (flags.whmProvisionalFrom) notes.push(`WHM(${flags.whmProvisionalFrom})`);
  if (flags.superCapped) notes.push(`SuperCap(${flags.superAnnualCap.toLocaleString('en-AU')})`);
  return notes.join(', ') || '-';
}

for (const fy of YEARS) {
  console.log(`\n==================== FY ${fy} ====================`);
  const rows = SCENARIOS.map(({ label, input }) => {
    const r = calculateAuSalary({ mode: 'annual', financialYear: fy, ...input });
    const a = r.annual;
    return {
      Scenario: label,
      Gross: fmt(a.gross),
      GrossTax: fmt(a.grossIncomeTax),
      LITO: fmt(a.lito),
      IncomeTax: fmt(a.incomeTax),
      Medicare: fmt(a.medicareLevy),
      TotalTax: fmt(a.totalTax),
      NetAnnual: fmt(a.netPay),
      NetFn: fmt(r.fortnightly.netPay),
      Super: fmt(a.superannuation),
      EffRate: `${r.effectiveTaxRate.toFixed(2)}%`,
      Flags: summarizeFlags(r.flags),
    };
  });
  console.table(rows);
}
