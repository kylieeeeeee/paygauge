// src/lib/au-tax.js
export const AU_TAX_CONFIG = {
  financialYear: '2026-27',
  sourceUrl: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents',
  // 以下為結構示範值，請於正式上線前對照 ato.gov.au 最新公告更新
  superRate: 0.12,
  medicareLevyRate: 0.02,
  brackets: {
    resident: [
      { threshold: 0, limit: 18200, rate: 0 },
      { threshold: 18200, limit: 45000, rate: 0.15 }, 
      { threshold: 45000, limit: 135000, rate: 0.30 },
      { threshold: 135000, limit: 190000, rate: 0.37 },
      { threshold: 190000, limit: null, rate: 0.45 },
    ],
    whm: [
      { threshold: 0, limit: 45000, rate: 0.15 },
      { threshold: 45000, limit: 135000, rate: 0.30 },
      { threshold: 135000, limit: 190000, rate: 0.37 },
      { threshold: 190000, limit: null, rate: 0.45 },
    ],
    non_resident: [
      { threshold: 0, limit: 135000, rate: 0.30 },
      { threshold: 135000, limit: 190000, rate: 0.37 },
      { threshold: 190000, limit: null, rate: 0.45 },
    ],
  },
};

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateBracketTax(taxableIncome, brackets) {
  const whole = Math.max(0, Math.floor(taxableIncome));
  let tax = 0;
  for (const b of brackets) {
    if (whole <= b.threshold) break;
    const upper = b.limit === null ? whole : Math.min(whole, b.limit);
    tax += Math.max(0, upper - b.threshold) * b.rate;
  }
  return round2(tax);
}

export function calculateAuSalary(input, config = AU_TAX_CONFIG) {
  const mode = input.mode || 'annual';
  const amount = Math.max(0, Number(input.amount) || 0);
  const hours = Math.max(0, Number(input.hoursPerWeek) || 38);
  const casual = input.casualLoading ? 0.25 : 0;
  const residency = input.residency || 'resident';

  const rawAnnual = mode === 'hourly' ? amount * (1 + casual) * hours * 52 : amount;
  const grossAnnual = input.includesSuper
    ? rawAnnual / (1 + config.superRate)
    : rawAnnual;
  const superAnnual = grossAnnual * config.superRate;

  const brackets = config.brackets[residency] || config.brackets.resident;
  const incomeTax = calculateBracketTax(grossAnnual, brackets);

  const appliesMedicare = residency === 'resident' && !input.medicareExempt;
  const medicareLevy = appliesMedicare
    ? round2(Math.floor(grossAnnual) * config.medicareLevyRate)
    : 0;

  const totalTax = round2(incomeTax + medicareLevy);
  const netAnnual = round2(grossAnnual - totalTax);

  const period = (d) => ({
    gross: round2(grossAnnual / d),
    incomeTax: round2(incomeTax / d),
    medicareLevy: round2(medicareLevy / d),
    totalTax: round2(totalTax / d),
    netPay: round2(netAnnual / d),
    superannuation: round2(superAnnual / d),
  });

  return {
    effectiveTaxRate: grossAnnual > 0 ? round2((totalTax / grossAnnual) * 100) : 0,
    annual: period(1),
    monthly: period(12),
    fortnightly: period(26),
    weekly: period(52),
  };
}

export function formatAud(n) {
  return '$' + Math.round(n).toLocaleString('en-AU');
}