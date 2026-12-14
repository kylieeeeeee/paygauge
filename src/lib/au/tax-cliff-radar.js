// src/lib/au/tax-cliff-radar.js
// Pure backend Tax Cliff Radar & optimization analysis engine for Australia.
// Built strictly on top of the verified `src/lib/au-tax.js` engine and ATO tables.
// Returns machine-readable insights (`type`, `status`, `severity`, structured metrics)
// ready for multi-locale dictionary rendering and frontend presentation.

import {
  DEFAULT_FINANCIAL_YEAR,
  SUPER_CONTRIBUTIONS_TAX_RATE,
  calculateAuSalary,
  getTaxTable,
} from '../au-tax.js';

export const DEFAULT_MLS_PROXIMITY_WINDOW = 5000;
export const DEFAULT_BRACKET_PROXIMITY_WINDOW = 10000;

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n) {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function normalizeInput(taxInput = {}) {
  return {
    financialYear: taxInput.financialYear || DEFAULT_FINANCIAL_YEAR,
    mode: taxInput.mode || 'annual',
    amount: Math.max(0, Number(taxInput.amount) || 0),
    hoursPerWeek: taxInput.hoursPerWeek,
    casualLoading: Boolean(taxInput.casualLoading),
    includesSuper: Boolean(taxInput.includesSuper),
    residency: taxInput.residency || 'resident',
    medicareExempt: Boolean(taxInput.medicareExempt || taxInput.medicareExemption),
    sapto: Boolean(taxInput.sapto),
    hasHelpDebt: Boolean(taxInput.hasHelpDebt),
    hasPrivateHospitalCover:
      taxInput.hasPrivateHospitalCover === undefined
        ? true
        : Boolean(taxInput.hasPrivateHospitalCover),
    isFamily: Boolean(taxInput.isFamily),
    dependentsCount: Math.max(0, Math.floor(Number(taxInput.dependentsCount) || 0)),
    salarySacrifice: Math.max(0, Number(taxInput.salarySacrifice) || 0),
    maximiseConcessionalSuper: Boolean(taxInput.maximiseConcessionalSuper),
    noSuperGuarantee: Boolean(taxInput.noSuperGuarantee),
    customSuperRate: taxInput.customSuperRate,
    deductions: Math.max(0, Number(taxInput.deductions) || 0),
  };
}

/**
 * Evaluate incremental tax savings from adding `additionalSacrifice` on top of
 * the user's current calculation state (preserving all other flags/inputs).
 */
function evaluateAdditionalSacrifice(baseInput, currentRes, additionalSacrifice) {
  const safeAdd = round2(Math.max(0, additionalSacrifice));
  const currentSacrifice = currentRes.annual.salarySacrifice;
  const totalSacrifice = round2(currentSacrifice + safeAdd);

  if (safeAdd <= 0) {
    return {
      additionalSacrifice: 0,
      totalSalarySacrifice: currentSacrifice,
      totalConcessionalSuper: currentRes.annual.totalSuperannuation,
      incomeTaxSaved: 0,
      medicareLevySaved: 0,
      mlsSaved: 0,
      totalTaxSaved: 0,
      superContributionsTaxRate: SUPER_CONTRIBUTIONS_TAX_RATE,
      superContributionsTax: 0,
      netIncomeTaxSaved: 0,
      netTaxSaved: 0,
      takeHomeReduction: 0,
      netSuperAdded: 0,
      projectedTaxableIncome: currentRes.annual.taxableIncome,
      projectedNetPay: currentRes.annual.netPay,
      exceedsConcessionalCap: currentRes.flags.concessionalCapExceeded,
    };
  }

  const simulated = calculateAuSalary({
    ...baseInput,
    mode: 'annual',
    amount: currentRes.annual.gross,
    includesSuper: false,
    maximiseConcessionalSuper: false,
    salarySacrifice: totalSacrifice,
  });

  const actualAdd = round2(Math.max(0, simulated.annual.salarySacrifice - currentSacrifice));
  const incomeTaxSaved = round2(Math.max(0, currentRes.annual.incomeTax - simulated.annual.incomeTax));
  const medicareLevySaved = round2(
    Math.max(0, currentRes.annual.medicareLevy - simulated.annual.medicareLevy)
  );
  const mlsSaved = round2(
    Math.max(0, currentRes.annual.medicareLevySurcharge - simulated.annual.medicareLevySurcharge)
  );
  const totalTaxSaved = round2(incomeTaxSaved + medicareLevySaved + mlsSaved);
  const superContributionsTax = round2(actualAdd * SUPER_CONTRIBUTIONS_TAX_RATE);
  const netIncomeTaxSaved = round2(incomeTaxSaved - superContributionsTax);
  const netTaxSaved = round2(totalTaxSaved - superContributionsTax);
  const takeHomeReduction = round2(Math.max(0, currentRes.annual.netPay - simulated.annual.netPay));
  const netSuperAdded = round2(actualAdd - superContributionsTax);

  return {
    additionalSacrifice: actualAdd,
    totalSalarySacrifice: simulated.annual.salarySacrifice,
    totalConcessionalSuper: simulated.annual.totalSuperannuation,
    incomeTaxSaved,
    medicareLevySaved,
    mlsSaved,
    totalTaxSaved,
    superContributionsTaxRate: SUPER_CONTRIBUTIONS_TAX_RATE,
    superContributionsTax,
    netIncomeTaxSaved,
    netTaxSaved,
    takeHomeReduction,
    netSuperAdded,
    projectedTaxableIncome: simulated.annual.taxableIncome,
    projectedNetPay: simulated.annual.netPay,
    exceedsConcessionalCap: simulated.flags.concessionalCapExceeded,
  };
}

/**
 * Find the exact gross income above a cliff threshold where annual take-home pay
 * recovers to match the take-home pay right at `thresholdGross`.
 */
function findBreakEvenGrossAfterCliff(baseInput, thresholdGross, targetNetPay) {
  const testAt = (gross) =>
    calculateAuSalary({
      ...baseInput,
      mode: 'annual',
      amount: gross,
      includesSuper: false,
    }).annual.netPay;

  let low = Math.floor(thresholdGross) + 1;
  let high = low + 15000;
  while (testAt(high) < targetNetPay && high < low + 200000) {
    high += 15000;
  }

  // Binary search to nearest whole dollar
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (testAt(mid) >= targetNetPay) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }
  return low;
}

/**
 * 1. Medicare Levy Surcharge (MLS) Tax Cliff Radar
 *
 * Detects whether an uninsured Australian resident is approaching an MLS threshold
 * (default within $5,000), sitting in the post-cliff negative take-home dead zone,
 * or actively paying MLS. Computes exact extra MLS triggered at the cliff, break-even
 * gross recovery income, deduction needed to drop below the threshold, and salary
 * sacrifice tax-buffering metrics (respecting ATO QC 49961 where reportable super
 * contributions are added back to MLS income, while reducing taxable income).
 */
export function analyzeMlsCliff(taxInput, taxResult, options = {}) {
  const normalized = normalizeInput(taxInput);
  const res = taxResult || calculateAuSalary(normalized);
  const table = getTaxTable(res.financialYear);
  const mlsSchedule = table.medicareLevySurcharge;
  const proximityWindow = Math.max(
    0,
    Number(options.mlsProximityWindow ?? DEFAULT_MLS_PROXIMITY_WINDOW)
  );

  const isResident = normalized.residency === 'resident';
  const isMedicareExempt = Boolean(res.flags?.medicareExemption || normalized.medicareExempt);
  const hasPrivateCover = normalized.hasPrivateHospitalCover;

  if (!mlsSchedule || !isResident || isMedicareExempt) {
    return {
      id: 'mls-cliff',
      type: 'mls_cliff',
      status: 'exempt',
      severity: 'none',
      applicable: false,
      metrics: {
        reason: !isResident ? 'non_resident_or_whm' : 'medicare_exempt',
        mlsIncome: res.annual.mlsIncome,
        currentTier: 'exempt',
        currentRate: 0,
        currentMlsAmount: 0,
      },
    };
  }

  const dependents = normalized.dependentsCount;
  const isFamilyThreshold = normalized.isFamily || dependents > 0;
  const childAdjustment = isFamilyThreshold
    ? Math.max(0, dependents - 1) * (mlsSchedule.dependentChildIncrement ?? 1500)
    : 0;
  const rawThresholds = isFamilyThreshold ? mlsSchedule.family : mlsSchedule.single;

  const tiers = [
    {
      name: 'tier1',
      threshold: rawThresholds.baseMax + childAdjustment,
      prevRate: mlsSchedule.rates.base,
      rate: mlsSchedule.rates.tier1,
    },
    {
      name: 'tier2',
      threshold: rawThresholds.tier1Max + childAdjustment,
      prevRate: mlsSchedule.rates.tier1,
      rate: mlsSchedule.rates.tier2,
    },
    {
      name: 'tier3',
      threshold: rawThresholds.tier2Max + childAdjustment,
      prevRate: mlsSchedule.rates.tier2,
      rate: mlsSchedule.rates.tier3,
    },
  ];

  const mlsIncome = res.annual.mlsIncome;
  const taxableIncome = res.annual.taxableIncome;

  if (hasPrivateCover) {
    return {
      id: 'mls-cliff',
      type: 'mls_cliff',
      status: 'covered',
      severity: 'none',
      applicable: false,
      metrics: {
        reason: 'private_hospital_cover',
        isFamilyThreshold,
        baseThreshold: tiers[0].threshold,
        mlsIncome,
        currentTier: 'exempt',
        currentRate: 0,
        currentMlsAmount: 0,
      },
    };
  }

  // Locate next upcoming cliff and most recently crossed cliff
  const nextCliff = tiers.find((t) => mlsIncome <= t.threshold) || null;
  let crossedCliff = null;
  for (const t of tiers) {
    if (mlsIncome > t.threshold) crossedCliff = t;
  }

  const distanceToNextCliff = nextCliff ? round2(nextCliff.threshold - mlsIncome) : null;
  const isApproachingNextCliff =
    nextCliff !== null && distanceToNextCliff >= 0 && distanceToNextCliff <= proximityWindow;

  // Extra MLS triggered immediately at $nextCliff.threshold + $1 (holding deductions/sacrifice ratio)
  let triggeredExtraMlsAtNextCliff = 0;
  let totalMlsAtNextCliff = 0;
  if (nextCliff) {
    const taxableAtCliff = Math.max(0, nextCliff.threshold + 1 - res.annual.salarySacrifice);
    totalMlsAtNextCliff = round2(taxableAtCliff * nextCliff.rate);
    const prevMlsAtCliff = round2(Math.max(0, nextCliff.threshold - res.annual.salarySacrifice) * nextCliff.prevRate);
    triggeredExtraMlsAtNextCliff = round2(Math.max(0, totalMlsAtNextCliff - prevMlsAtCliff));
  }

  // Check negative take-home dead zone if user has crossed a cliff
  let amountAboveCrossedCliff = 0;
  let triggeredExtraMlsAtCrossedCliff = 0;
  let netPayAtCrossedThreshold = null;
  let takeHomeDropVsThreshold = 0;
  let breakEvenGrossAfterCliff = null;
  let inNegativeTakeHomeZone = false;

  if (crossedCliff) {
    amountAboveCrossedCliff = round2(mlsIncome - crossedCliff.threshold);
    // Gross salary corresponding to mlsIncome === crossedCliff.threshold (keeping same deductions)
    const grossAtThreshold = round2(crossedCliff.threshold + res.annual.deductions);
    const resAtThreshold = calculateAuSalary({
      ...normalized,
      mode: 'annual',
      amount: grossAtThreshold,
      includesSuper: false,
    });
    const resJustOverThreshold = calculateAuSalary({
      ...normalized,
      mode: 'annual',
      amount: grossAtThreshold + 1,
      includesSuper: false,
    });
    netPayAtCrossedThreshold = resAtThreshold.annual.netPay;
    triggeredExtraMlsAtCrossedCliff = round2(
      Math.max(
        0,
        resJustOverThreshold.annual.medicareLevySurcharge -
          resAtThreshold.annual.medicareLevySurcharge
      )
    );
    takeHomeDropVsThreshold = round2(Math.max(0, netPayAtCrossedThreshold - res.annual.netPay));
    inNegativeTakeHomeZone = res.annual.netPay < netPayAtCrossedThreshold;
    breakEvenGrossAfterCliff = findBreakEvenGrossAfterCliff(
      normalized,
      grossAtThreshold,
      netPayAtCrossedThreshold
    );
  }

  // Buffering via Salary Sacrifice (ATO QC 49961: reportable super contributions are added
  // back to MLS income so they do NOT bypass the threshold test, but they reduce taxable
  // income — lowering MLS dollar liability and generating net tax savings that offset MLS).
  const remainingCap = res.flags?.remainingConcessionalCap ?? 0;
  const maxFeasibleSacrifice = round2(
    Math.min(remainingCap, Math.max(0, res.annual.gross - res.annual.salarySacrifice))
  );
  const bufferScenario = evaluateAdditionalSacrifice(normalized, res, maxFeasibleSacrifice);
  const targetMlsCost = res.annual.medicareLevySurcharge > 0
    ? res.annual.medicareLevySurcharge
    : triggeredExtraMlsAtNextCliff;

  let status = 'below_threshold';
  let severity = 'info';

  if (inNegativeTakeHomeZone) {
    status = 'in_cliff_zone';
    severity = 'critical';
  } else if (isApproachingNextCliff) {
    status = crossedCliff ? 'approaching_next_tier' : 'approaching_cliff';
    severity = 'warning';
  } else if (crossedCliff) {
    status = 'active_surcharge';
    severity = 'warning';
  }

  return {
    id: 'mls-cliff',
    type: 'mls_cliff',
    status,
    severity,
    applicable: true,
    metrics: {
      isFamilyThreshold,
      dependentsCount: dependents,
      baseThreshold: tiers[0].threshold,
      mlsIncome,
      taxableIncome,
      currentTier: res.flags.mlsTier,
      currentRate: res.flags.mlsRate,
      currentMlsAmount: res.annual.medicareLevySurcharge,
      proximityWindow,
      nextCliffThreshold: nextCliff ? nextCliff.threshold : null,
      nextCliffTier: nextCliff ? nextCliff.name : null,
      nextCliffRate: nextCliff ? nextCliff.rate : null,
      distanceToNextCliff,
      isApproachingNextCliff,
      triggeredExtraMlsAtNextCliff,
      totalMlsAtNextCliff,
      crossedCliffThreshold: crossedCliff ? crossedCliff.threshold : null,
      crossedCliffTier: crossedCliff ? crossedCliff.name : null,
      amountAboveCrossedCliff,
      triggeredExtraMlsAtCrossedCliff,
      inNegativeTakeHomeZone,
      netPayAtCrossedThreshold,
      takeHomeDropVsThreshold,
      breakEvenGrossAfterCliff,
      privateCoverBreakEvenAnnualCost: targetMlsCost,
      // Mitigation clarity (ATO QC 49961)
      canSalarySacrificeAvoidThreshold: false,
      deductionsNeededToAvoidCurrentTier: amountAboveCrossedCliff,
      salarySacrificeBuffer: {
        maxAdditionalSacrifice: bufferScenario.additionalSacrifice,
        mlsDollarReduction: bufferScenario.mlsSaved,
        incomeTaxSaved: bufferScenario.incomeTaxSaved,
        totalTaxSaved: bufferScenario.totalTaxSaved,
        superContributionsTax: bufferScenario.superContributionsTax,
        netTaxSavedAfterSuperTax: bufferScenario.netTaxSaved,
        offsetsFullMlsCost:
          targetMlsCost > 0 && bufferScenario.netTaxSaved >= targetMlsCost,
      },
    },
  };
}

/**
 * 2. Marginal Income Tax Bracket Jump Detector
 *
 * Computes exact distance to the next marginal tax rate threshold, the rate jump,
 * combined marginal rate (including 2% Medicare Levy where applicable), and how far
 * the user sits inside the current bracket.
 */
export function analyzeMarginalBracketJump(taxInput, taxResult, options = {}) {
  const normalized = normalizeInput(taxInput);
  const res = taxResult || calculateAuSalary(normalized);
  const table = getTaxTable(res.financialYear);
  const brackets = table.brackets[normalized.residency] || table.brackets.resident;
  const taxableIncome = res.annual.taxableIncome;
  const proximityWindow = Math.max(
    0,
    Number(options.bracketProximityWindow ?? DEFAULT_BRACKET_PROXIMITY_WINDOW)
  );

  let currentIndex = 0;
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    if (taxableIncome > b.threshold && (b.limit === null || taxableIncome <= b.limit)) {
      currentIndex = i;
      break;
    }
    if (b.limit === null && taxableIncome > b.threshold) {
      currentIndex = i;
      break;
    }
  }
  if (taxableIncome <= 0) currentIndex = 0;

  const current = brackets[currentIndex];
  const next = brackets[currentIndex + 1] ?? null;
  const isTopBracket = next === null;
  const distanceToNextBracket = next ? round2(Math.max(0, current.limit - taxableIncome)) : null;
  const marginalRateJump = next ? round4(next.rate - current.rate) : 0;

  const appliesMedicare =
    normalized.residency === 'resident' &&
    !Boolean(res.flags?.medicareExemption || normalized.medicareExempt);
  const medicareMarginalAddon = appliesMedicare ? (table.medicareLevy?.rate ?? 0.02) : 0;

  const amountIntoCurrentBracket = round2(Math.max(0, taxableIncome - current.threshold));
  const remainingCap = res.flags?.remainingConcessionalCap ?? 0;
  const canDropToLowerBracketViaSuper =
    currentIndex > 0 &&
    amountIntoCurrentBracket > 0 &&
    amountIntoCurrentBracket <= remainingCap;

  const isApproachingJump =
    !isTopBracket && distanceToNextBracket !== null && distanceToNextBracket <= proximityWindow;

  let status = 'within_bracket';
  let severity = 'info';
  if (isTopBracket) {
    status = 'top_bracket';
    severity = 'info';
  } else if (isApproachingJump) {
    status = 'approaching_jump';
    severity = 'warning';
  }

  return {
    id: 'marginal-bracket-jump',
    type: 'marginal_bracket_jump',
    status,
    severity,
    applicable: true,
    metrics: {
      residency: normalized.residency,
      taxableIncome,
      currentBracketIndex: currentIndex,
      currentBracketThreshold: current.threshold,
      currentBracketLimit: current.limit,
      currentMarginalRate: current.rate,
      currentEffectiveMarginalRate: round4(current.rate + medicareMarginalAddon),
      isTopBracket,
      nextBracketThreshold: next ? next.threshold : null,
      nextMarginalRate: next ? next.rate : null,
      nextEffectiveMarginalRate: next ? round4(next.rate + medicareMarginalAddon) : null,
      marginalRateJump,
      distanceToNextBracket,
      proximityWindow,
      isApproachingJump,
      amountIntoCurrentBracket,
      canDropToLowerBracketViaSuper,
    },
  };
}

/**
 * 3. Superannuation Concessional Cap Sweet-Spot Analyzer
 *
 * Computes the remaining concessional super cap for the active financial year,
 * evaluates maximising salary sacrifice up to the cap, and finds the exact optimal
 * sacrifice amount that maximises net tax savings after the 15% super contributions tax.
 */
export function analyzeSuperSweetSpot(taxInput, taxResult, options = {}) {
  const normalized = normalizeInput(taxInput);
  const res = taxResult || calculateAuSalary(normalized);
  const table = getTaxTable(res.financialYear);
  const brackets = table.brackets[normalized.residency] || table.brackets.resident;

  const concessionalCap = res.flags?.concessionalCap ?? table.superGuarantee?.concessionalCap ?? null;
  const employerSuper = res.annual.superannuation;
  const currentSalarySacrifice = res.annual.salarySacrifice;
  const totalConcessionalSuper = res.annual.totalSuperannuation;
  const remainingConcessionalCap =
    concessionalCap !== null ? Math.max(0, round2(concessionalCap - totalConcessionalSuper)) : 0;
  const capExceeded = Boolean(res.flags?.concessionalCapExceeded);
  const capExcess = res.flags?.concessionalCapExcess ?? 0;

  const maxAdditionalSacrifice = round2(
    Math.min(remainingConcessionalCap, Math.max(0, res.annual.gross - currentSalarySacrifice))
  );

  // Scenario A: Maximise concessional cap
  const maxCapScenario = evaluateAdditionalSacrifice(normalized, res, maxAdditionalSacrifice);

  // Scenario B: Exact global optimum for netTaxSaved across all piecewise-linear tax kink points
  const candidateSet = new Set([0, maxAdditionalSacrifice]);
  const taxable = res.annual.taxableIncome;
  for (const b of brackets) {
    if (b.threshold < taxable) {
      const s = round2(Math.min(maxAdditionalSacrifice, Math.max(0, taxable - b.threshold)));
      candidateSet.add(s);
    }
  }
  if (normalized.residency === 'resident' && table.lito) {
    for (const tier of table.lito.tiers) {
      if (tier.limit < taxable) {
        candidateSet.add(round2(Math.min(maxAdditionalSacrifice, Math.max(0, taxable - tier.limit))));
      }
    }
  }
  const medReduction = table.medicareLevy?.reduction?.single;
  if (normalized.residency === 'resident' && medReduction) {
    for (const k of [medReduction.lowerThreshold, medReduction.upperThreshold]) {
      if (k < taxable) {
        candidateSet.add(round2(Math.min(maxAdditionalSacrifice, Math.max(0, taxable - k))));
      }
    }
  }

  let optimalScenario = evaluateAdditionalSacrifice(normalized, res, 0);
  for (const candidate of [...candidateSet].sort((a, b) => a - b)) {
    const ev = evaluateAdditionalSacrifice(normalized, res, candidate);
    if (ev.netTaxSaved > optimalScenario.netTaxSaved + 0.005) {
      optimalScenario = ev;
    }
  }

  // Optional custom target scenario if caller specifies `options.targetSacrificeAmount`
  let customScenario = null;
  if (
    options.targetSacrificeAmount !== undefined &&
    options.targetSacrificeAmount !== null &&
    Number.isFinite(Number(options.targetSacrificeAmount)) &&
    Number(options.targetSacrificeAmount) > 0
  ) {
    customScenario = evaluateAdditionalSacrifice(
      normalized,
      res,
      Number(options.targetSacrificeAmount)
    );
  }

  let status = 'no_opportunity';
  let severity = 'info';
  if (capExceeded) {
    status = 'cap_exceeded';
    severity = 'warning';
  } else if (remainingConcessionalCap <= 0) {
    status = 'cap_reached';
    severity = 'info';
  } else if (optimalScenario.netTaxSaved > 0) {
    status = 'opportunity';
    severity = 'opportunity';
  }

  return {
    id: 'super-sweet-spot',
    type: 'super_sweet_spot',
    status,
    severity,
    applicable: concessionalCap !== null,
    metrics: {
      concessionalCap,
      employerSuper,
      currentSalarySacrifice,
      totalConcessionalSuper,
      remainingConcessionalCap,
      maxAdditionalSacrifice,
      capExceeded,
      capExcess,
      superContributionsTaxRate: SUPER_CONTRIBUTIONS_TAX_RATE,
      currentSacrificeSavings: res.salarySacrificeSavings,
      maxCapScenario,
      optimalSweetSpotScenario: optimalScenario,
      ...(customScenario ? { customScenario } : {}),
    },
  };
}

/**
 * Run all Tax Cliff Radar detectors for a given tax input (and optional pre-computed taxResult).
 *
 * @param {object} taxInput - Input accepted by `calculateAuSalary`
 * @param {object} [taxResult] - Optional pre-computed output from `calculateAuSalary`
 * @param {object} [options] - Optional thresholds (`mlsProximityWindow`, `bracketProximityWindow`, `targetSacrificeAmount`)
 */
export function analyzeTaxInsights(taxInput, taxResult = null, options = {}) {
  const normalized = normalizeInput(taxInput);
  const res = taxResult || calculateAuSalary(normalized);

  const mlsCliff = analyzeMlsCliff(normalized, res, options);
  const marginalBracketJump = analyzeMarginalBracketJump(normalized, res, options);
  const superSweetSpot = analyzeSuperSweetSpot(normalized, res, options);

  return {
    financialYear: res.financialYear,
    residency: normalized.residency,
    grossAnnual: res.annual.gross,
    taxableIncome: res.annual.taxableIncome,
    mlsIncome: res.annual.mlsIncome,
    netAnnual: res.annual.netPay,
    insights: [mlsCliff, marginalBracketJump, superSweetSpot],
    mlsCliff,
    marginalBracketJump,
    superSweetSpot,
  };
}
