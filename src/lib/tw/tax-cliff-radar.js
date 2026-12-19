// src/lib/tw/tax-cliff-radar.js
// Pure backend Tax Cliff Radar & optimization analysis engine for Taiwan (/tw).
// Strictly reads `applicable.taxCliffRadar` from `calculateTwSalary()` — disabled
// capabilities NEVER emit alerts.

import {
  calculateTwSalary,
  getTwTaxTable,
  resolveIncomeTaxSchedule,
  resolveNhiSchedule,
} from './tw-tax.js';

export const DEFAULT_TW_INCOME_BRACKET_WINDOW = 100000;
export const DEFAULT_TW_NON_RES_CLIFF_WINDOW = 5000;
export const DEFAULT_TW_TIER_JUMP_WINDOW = 2000;

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isCalcResult(obj) {
  return Boolean(obj && obj.applicable && obj.annual && obj.monthly && obj.tiers && obj.tax);
}

/**
 * Analyze Taiwan tax cliffs, 2nd-gen NHI bonus threshold, voluntary labor pension
 * tax-saving sweet spot, and social insurance tier jumps.
 *
 * Strictly gated by `res.applicable.taxCliffRadar`:
 * - `incomeTaxBracket`: Resident 5%->40% progressive tax bracket jump
 * - `nonResident15xMinWageCliff`: Non-resident 1.5x minimum wage (6%->18%) cliff
 * - `voluntaryPension`: Resident + laborPensionEligible voluntary 0-6% tax saving
 * - `nhiBonus4x`: 2nd-gen NHI 4x monthly insured amount supplementary premium
 * - `bracketJump`: Next Labor Insurance / NHI insured salary tier distance
 *
 * @param {object} inputOrResult - Either `calculateTwSalary` input or its return value
 * @param {object} [options]
 */
export function analyzeTwTaxInsights(inputOrResult = {}, options = {}) {
  const res = isCalcResult(inputOrResult) ? inputOrResult : calculateTwSalary(inputOrResult);
  const radar = res.applicable.taxCliffRadar;
  const table = getTwTaxTable(res.year);
  const insights = [];

  const bracketWindow = options.incomeBracketWindow ?? DEFAULT_TW_INCOME_BRACKET_WINDOW;
  const nonResWindow = options.nonResidentCliffWindow ?? DEFAULT_TW_NON_RES_CLIFF_WINDOW;
  const tierWindow = options.tierJumpWindow ?? DEFAULT_TW_TIER_JUMP_WINDOW;

  // 1. Resident Progressive Income Tax Bracket (5% -> 40%)
  if (radar.incomeTaxBracket && res.annual.gross > 0) {
    const { schedule } = resolveIncomeTaxSchedule(table);
    const netTaxable = res.tax.netTaxableIncome;
    const brackets = schedule.brackets;
    const currentIdx = brackets.findIndex(
      (b) => netTaxable >= b.min && (b.max === null || netTaxable <= b.max)
    );
    const current = currentIdx >= 0 ? brackets[currentIdx] : brackets[0];
    const next = currentIdx >= 0 && currentIdx + 1 < brackets.length ? brackets[currentIdx + 1] : null;

    if (next && current.max !== null) {
      const distanceToNext = Math.max(0, current.max + 1 - netTaxable);
      if (distanceToNext <= bracketWindow) {
        insights.push({
          type: 'income_tax_bracket',
          status: 'approaching',
          severity: 'info',
          currentRate: current.rate,
          nextRate: next.rate,
          threshold: current.max,
          netTaxableIncome: netTaxable,
          distanceToNext,
        });
      }
    }
  }

  // 2. Non-Resident 1.5x Minimum Wage Cliff (6% -> 18%)
  if (radar.nonResident15xMinWageCliff && res.annual.gross > 0) {
    const threshold = table.nonResidentWithholding.threshold;
    const monthlyGross = res.monthly.gross;
    const bonusMonthPayment = round2(monthlyGross + res.annual.totalBonus);
    const regularTriggered = monthlyGross > threshold;
    const bonusTriggered = !regularTriggered && res.annual.totalBonus > 0 && bonusMonthPayment > threshold;

    if (regularTriggered) {
      insights.push({
        type: 'non_resident_15x_min_wage_cliff',
        status: 'triggered',
        severity: 'warning',
        threshold,
        monthlyGross,
        excessMonthly: round2(monthlyGross - threshold),
        lowRate: table.nonResidentWithholding.lowRate,
        highRate: table.nonResidentWithholding.highRate,
      });
    } else if (bonusTriggered) {
      insights.push({
        type: 'non_resident_15x_min_wage_cliff',
        status: 'bonus_triggered',
        severity: 'warning',
        threshold,
        monthlyGross,
        bonusMonthPayment,
        excessBonusMonth: round2(bonusMonthPayment - threshold),
        lowRate: table.nonResidentWithholding.lowRate,
        highRate: table.nonResidentWithholding.highRate,
      });
    } else {
      const headroom = round2(threshold - monthlyGross);
      if (headroom >= 0 && headroom <= nonResWindow) {
        insights.push({
          type: 'non_resident_15x_min_wage_cliff',
          status: 'approaching',
          severity: 'info',
          threshold,
          monthlyGross,
          headroom,
          lowRate: table.nonResidentWithholding.lowRate,
          highRate: table.nonResidentWithholding.highRate,
        });
      }
    }
  }

  // 3. Voluntary Labor Pension 0-6% Tax Saving Sweet Spot (Resident + LP Eligible only)
  if (radar.voluntaryPension && res.annual.gross > 0 && res.tiers.laborPension.eligible) {
    const currentPct = res.tiers.laborPension.voluntaryRatePercent;
    const maxPct = Math.round((table.laborPension.voluntaryRateMax ?? 0.06) * 100);
    if (currentPct > 0 && res.voluntaryPensionTaxSaving > 0) {
      insights.push({
        type: 'voluntary_pension',
        status: 'active',
        severity: 'positive',
        voluntaryRatePercent: currentPct,
        annualContribution: res.annual.voluntaryPension,
        annualTaxSaving: res.voluntaryPensionTaxSaving,
      });
    } else if (currentPct < maxPct && res.tax.incomeTax > 0) {
      const simMax = calculateTwSalary({
        year: res.year,
        inputMode: 'monthly',
        monthlySalary: res.monthly.gross,
        guaranteedMonths: res.annual.guaranteedMonths,
        extraBonus: res.annual.extraBonus,
        residency: res.residency,
        filingStatus: res.tax.filingStatus || 'single',
        includeEmploymentInsurance: res.applicable.includeEmploymentInsurance,
        laborPensionEligible: true,
        voluntaryPensionRate: maxPct,
        nhiDependents: res.tiers.nhi.dependents,
        extraDeductions: res.tax.extraDeductions,
      });
      const potentialAdditionalSaving = Math.max(
        0,
        simMax.voluntaryPensionTaxSaving - res.voluntaryPensionTaxSaving
      );
      if (potentialAdditionalSaving > 0) {
        insights.push({
          type: 'voluntary_pension',
          status: 'opportunity',
          severity: 'positive',
          voluntaryRatePercent: currentPct,
          recommendedRatePercent: maxPct,
          potentialAnnualContribution: simMax.annual.voluntaryPension,
          potentialAnnualTaxSaving: potentialAdditionalSaving,
        });
      }
    }
  }

  // 4. 2nd-Gen NHI Supplementary Premium (Bonus > 4x Monthly NHI Insured Amount)
  if (radar.nhiBonus4x && res.tiers.nhi.insuredAmount > 0 && res.annual.totalBonus > 0) {
    const supp = res.supplementaryNhi;
    if (supp.amount > 0) {
      insights.push({
        type: 'nhi_bonus_4x',
        status: 'triggered',
        severity: 'warning',
        bonusTotal: supp.bonusTotal,
        threshold: supp.threshold,
        excessBonus: supp.excessBonus,
        supplementaryPremium: supp.amount,
        rate: supp.rate,
      });
    } else {
      const headroom = round2(Math.max(0, supp.threshold - supp.bonusTotal));
      if (headroom <= res.tiers.nhi.insuredAmount) {
        insights.push({
          type: 'nhi_bonus_4x',
          status: 'approaching',
          severity: 'info',
          bonusTotal: supp.bonusTotal,
          threshold: supp.threshold,
          headroom,
          supplementaryPremium: 0,
          rate: supp.rate,
        });
      }
    }
  }

  // 5. Social Insurance Tier Jump (Labor Insurance / NHI next bracket distance)
  if (radar.bracketJump && res.monthly.gross > 0) {
    const monthlyGross = res.monthly.gross;
    const liTier = res.tiers.laborInsurance;
    const nhiTier = res.tiers.nhi;
    const nhiSchedule = resolveNhiSchedule(table).schedule;

    let closest = null;

    if (liTier.max !== null) {
      const nextLi = table.laborInsurance.tiers.find((t) => t.grade === liTier.grade + 1);
      const dist = round2(liTier.max + 1 - monthlyGross);
      if (nextLi && dist >= 0 && dist <= tierWindow) {
        closest = {
          system: 'laborInsurance',
          currentInsured: liTier.insuredSalary,
          nextInsured: nextLi.insuredSalary,
          threshold: liTier.max,
          distanceToNext: dist,
        };
      }
    }

    if (nhiTier.max !== null) {
      const nextNhi = nhiSchedule.tiers.find((t) => t.grade === nhiTier.grade + 1);
      const dist = round2(nhiTier.max + 1 - monthlyGross);
      if (nextNhi && dist >= 0 && dist <= tierWindow && (!closest || dist < closest.distanceToNext)) {
        closest = {
          system: 'nhi',
          currentInsured: nhiTier.insuredAmount,
          nextInsured: nextNhi.insuredAmount,
          threshold: nhiTier.max,
          distanceToNext: dist,
        };
      }
    }

    if (closest) {
      insights.push({
        type: 'bracket_jump',
        status: 'approaching',
        severity: 'info',
        ...closest,
      });
    }
  }

  return {
    year: res.year,
    rocYear: res.rocYear,
    residency: res.residency,
    applicable: res.applicable,
    insights,
    calculation: res,
  };
}
