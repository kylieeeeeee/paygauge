// src/lib/au/capabilities.js
// Single Source of Truth for PayGauge Australia residency & cross-toggle capabilities.
// Spec: docs/au/capability_matrix.md

import { DEFAULT_FINANCIAL_YEAR } from '../au-tax-tables.js';

export const STANDARD_WORK_DEDUCTION_AMOUNT = 1000;
export const STANDARD_WORK_DEDUCTION_START_FY = '2026-27';

/**
 * Normalize residency identifier to canonical internal key ('resident' | 'whm' | 'non_resident').
 * Accepts 'nonResident' alias for spec compatibility.
 */
export function normalizeAuResidency(residency) {
  if (residency === 'whm') return 'whm';
  if (residency === 'non_resident' || residency === 'nonResident') return 'non_resident';
  return 'resident';
}

/**
 * Baseline static residency capability matrix (before FY / toggle overrides).
 * Mirrors docs/au/capability_matrix.md Section 1.
 */
export const AU_RESIDENCY_CAPABILITIES = Object.freeze({
  resident: Object.freeze({
    taxFreeThreshold: true,
    lito: true,
    medicareLevy: true,
    medicareExemptionToggle: true,
    mls: true,
    hecsHelp: true,
    standardDeduction1000: true,
    manualDeductions: true,
    superSG: true,
    salarySacrifice: true,
    taxRatesCardLayout: '3col',
  }),
  whm: Object.freeze({
    taxFreeThreshold: false,
    lito: false,
    medicareLevy: false,
    medicareExemptionToggle: false,
    mls: false,
    hecsHelp: false,
    standardDeduction1000: false,
    manualDeductions: true,
    superSG: true,
    salarySacrifice: true,
    taxRatesCardLayout: '2col',
  }),
  non_resident: Object.freeze({
    taxFreeThreshold: false,
    lito: false,
    medicareLevy: false,
    medicareExemptionToggle: false,
    mls: false,
    hecsHelp: false,
    standardDeduction1000: false,
    manualDeductions: true,
    superSG: true,
    salarySacrifice: true,
    taxRatesCardLayout: '2col',
  }),
});

/**
 * Compute resolved `applicable` capability flags for a given residency, financial year,
 * and active toggle state.
 *
 * All calculation engines, UI components, /au/tax-rates cards, and Tax Cliff Radar
 * must read from this returned `applicable` object rather than branching on residency strings.
 */
export function getAuCapabilities({
  residency = 'resident',
  fy,
  financialYear,
  medicareExemption = false,
  medicareExempt = false,
  noSuperGuarantee = false,
  inputMode,
  mode,
} = {}) {
  const resKey = normalizeAuResidency(residency);
  const base = AU_RESIDENCY_CAPABILITIES[resKey];
  const activeFy = String(fy || financialYear || DEFAULT_FINANCIAL_YEAR);
  const effectiveMode = inputMode || mode || 'annual';

  const isMesActive = base.medicareExemptionToggle && Boolean(medicareExemption || medicareExempt);
  const isNoSgActive = Boolean(noSuperGuarantee);

  return Object.freeze({
    taxFreeThreshold: base.taxFreeThreshold,
    lito: base.lito,
    medicareLevy: base.medicareLevy && !isMesActive,
    medicareExemptionToggle: base.medicareExemptionToggle,
    mls: base.mls && !isMesActive,
    hecsHelp: base.hecsHelp,
    standardDeduction1000:
      base.standardDeduction1000 && activeFy >= STANDARD_WORK_DEDUCTION_START_FY,
    manualDeductions: base.manualDeductions,
    superSG: base.superSG && !isNoSgActive,
    salarySacrifice: base.salarySacrifice,
    casualLoading: effectiveMode === 'hourly',
    taxRatesCardLayout: base.taxRatesCardLayout,
  });
}
