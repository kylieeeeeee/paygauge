// src/lib/calculator-ui/salary-split.js
// Pure UI view-model helpers unifying the top split bar and bottom donut chart
// across AU (/au, /salary/*) and TW (/tw) on a strict 100% nominal gross basis
// (matching Breakdown table row 1, excluding employer-paid Super / 6% Labor Pension).

/**
 * Compute AU gross-salary split segments (100% nominal gross denominator).
 * Order & semantic colors match BreakdownPanel.astro:
 * - net  (green):  Take-home pay
 * - tax  (red):    Income tax
 * - med  (orange): Medicare levy + MLS
 * - sac  (blue):   Salary sacrifice (only when > 0)
 * - help (purple): HECS-HELP repayment (only when > 0)
 *
 * @param {{ annual?: Record<string, number> }} res
 */
export function getAuGrossSplit(res) {
  const a = res?.annual || {};
  const gross = Math.max(0, Number(a.gross) || 0);
  const net = Math.max(0, Number(a.netPay) || 0);
  const tax = Math.max(0, Number(a.incomeTax) || 0);
  const med = Math.max(0, (Number(a.medicareLevy) || 0) + (Number(a.medicareLevySurcharge) || 0));
  const sac = Math.max(0, Number(a.salarySacrifice) || 0);
  const help = Math.max(0, Number(a.helpRepayment) || 0);

  const pctOf = (amount) => (gross > 0 ? (amount / gross) * 100 : 0);

  const segments = [
    { key: 'net', amount: net, pct: pctOf(net), alwaysShow: true },
    { key: 'tax', amount: tax, pct: pctOf(tax), alwaysShow: true },
    { key: 'med', amount: med, pct: pctOf(med), alwaysShow: true },
    { key: 'sac', amount: sac, pct: pctOf(sac), alwaysShow: false },
    { key: 'help', amount: help, pct: pctOf(help), alwaysShow: false },
  ];

  const hasFill = gross > 0 && segments.some((s) => s.amount > 0);
  return { gross, segments, hasFill };
}

/**
 * Compute TW gross-salary split segments (100% nominal gross denominator).
 * Order & semantic colors match TwBreakdownPanel.astro:
 * - net (green):  Take-home pay
 * - tax (red):    Income tax
 * - ins (orange): Labor & Health Insurance (incl. 2nd-gen NHI supplementary premium)
 * - pen (blue):   Voluntary labor pension contribution (only when > 0)
 *
 * @param {{ annual?: Record<string, number> }} res
 */
export function getTwGrossSplit(res) {
  const a = res?.annual || {};
  const gross = Math.max(0, Number(a.gross) || 0);
  const net = Math.max(0, Number(a.netPay) || 0);
  const tax = Math.max(0, Number(a.incomeTax) || 0);
  const ins = Math.max(0, (Number(a.laborInsurance) || 0) + (Number(a.totalNhi) || 0));
  const pen = Math.max(0, Number(a.voluntaryPension) || 0);

  const pctOf = (amount) => (gross > 0 ? (amount / gross) * 100 : 0);

  const segments = [
    { key: 'net', amount: net, pct: pctOf(net), alwaysShow: true },
    { key: 'tax', amount: tax, pct: pctOf(tax), alwaysShow: true },
    { key: 'ins', amount: ins, pct: pctOf(ins), alwaysShow: true },
    { key: 'pen', amount: pen, pct: pctOf(pen), alwaysShow: false },
  ];

  const hasFill = gross > 0 && segments.some((s) => s.amount > 0);
  return { gross, segments, hasFill };
}
