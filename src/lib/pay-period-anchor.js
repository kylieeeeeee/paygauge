// src/lib/pay-period-anchor.js
// Lightweight UI state helper that preserves the user's exact original salary input
// when toggling between pay periods (TW: annual <-> monthly, AU: annual <-> hourly),
// preventing integer/decimal rounding drift on round-trip mode switches.

/**
 * Build a stable conversion-factor key for Taiwan (guaranteed months).
 * @param {{ guaranteedMonths?: number | string }} params
 * @returns {string}
 */
export function buildTwConversionKey({ guaranteedMonths = 12 } = {}) {
  const gm = Math.max(1, Number(guaranteedMonths) || 12);
  return `tw:${gm}`;
}

/**
 * Convert an amount between Taiwan 'annual' and 'monthly' pay periods.
 * @param {{ fromMode: 'annual' | 'monthly', toMode: 'annual' | 'monthly', amount: number, guaranteedMonths?: number | string }} params
 * @returns {number}
 */
export function convertTwPayPeriodAmount({ fromMode, toMode, amount, guaranteedMonths = 12 }) {
  const safeAmount = Number.isFinite(Number(amount)) ? Math.max(0, Number(amount)) : 0;
  if (fromMode === toMode || safeAmount <= 0) return safeAmount;
  const gm = Math.max(1, Number(guaranteedMonths) || 12);
  if (fromMode === 'annual' && toMode === 'monthly') {
    return Math.round(safeAmount / gm);
  }
  if (fromMode === 'monthly' && toMode === 'annual') {
    return Math.round(safeAmount * gm);
  }
  return safeAmount;
}

/**
 * Build a stable conversion-factor key for Australia (hours/week, casual loading, incl. super).
 * @param {{ hoursPerWeek?: number | string, casualLoading?: boolean, includesSuper?: boolean }} params
 * @returns {string}
 */
export function buildAuConversionKey({
  hoursPerWeek = 38,
  casualLoading = false,
  includesSuper = false,
} = {}) {
  const hrs = Math.max(1, Number(hoursPerWeek) || 38);
  return `au:${hrs}:${casualLoading ? 1 : 0}:${includesSuper ? 1 : 0}`;
}

/**
 * Convert an amount between Australia 'annual' and 'hourly' pay periods.
 * @param {{ fromMode: 'annual' | 'hourly', toMode: 'annual' | 'hourly', amount: number, hoursPerWeek?: number | string, casualLoading?: boolean }} params
 * @returns {number}
 */
export function convertAuPayPeriodAmount({
  fromMode,
  toMode,
  amount,
  hoursPerWeek = 38,
  casualLoading = false,
}) {
  const safeAmount = Number.isFinite(Number(amount)) ? Math.max(0, Number(amount)) : 0;
  if (fromMode === toMode || safeAmount <= 0) return safeAmount;
  const hrs = Math.max(1, Number(hoursPerWeek) || 38);
  const casualFactor = casualLoading ? 1.25 : 1;
  if (fromMode === 'annual' && toMode === 'hourly') {
    return Math.round((safeAmount / (hrs * 52 * casualFactor)) * 100) / 100;
  }
  if (fromMode === 'hourly' && toMode === 'annual') {
    return Math.round(safeAmount * casualFactor * hrs * 52);
  }
  return safeAmount;
}

/**
 * Create a pay-period input anchor tracker.
 * Stores `{ mode, amount, conversionKey }` for the user's original input so
 * switching modes back and forth without editing restores the exact original value.
 */
export function createPayPeriodAnchor() {
  let anchor = null;

  return {
    /**
     * Record or update the user's original input anchor.
     * @param {string} mode
     * @param {number} amount
     * @param {string} conversionKey
     */
    set(mode, amount, conversionKey) {
      const safeAmount = Number(amount);
      if (!Number.isFinite(safeAmount) || safeAmount < 0) {
        anchor = null;
        return;
      }
      anchor = { mode, amount: safeAmount, conversionKey: String(conversionKey) };
    },

    /**
     * Invalidate the stored anchor (e.g. when a conversion factor changes).
     */
    clear() {
      anchor = null;
    },

    /**
     * Inspect current anchor snapshot (for debugging/tests).
     */
    get() {
      return anchor ? { ...anchor } : null;
    },

    /**
     * Resolve the target amount when switching from `fromMode` to `toMode`.
     * Restores the exact original anchor amount when returning to `anchor.mode`
     * under the same `conversionKey`.
     *
     * @param {{
     *   fromMode: string,
     *   toMode: string,
     *   currentAmount: number,
     *   conversionKey: string,
     *   convert: (args: { fromMode: string, toMode: string, amount: number }) => number,
     * }} params
     * @returns {number}
     */
    resolveSwitch({ fromMode, toMode, currentAmount, conversionKey, convert }) {
      const safeCurrent = Number.isFinite(Number(currentAmount))
        ? Math.max(0, Number(currentAmount))
        : 0;
      const key = String(conversionKey);

      if (fromMode === toMode) return safeCurrent;

      if (anchor && anchor.mode === toMode && anchor.conversionKey === key) {
        return anchor.amount;
      }

      if (!anchor || anchor.conversionKey !== key) {
        anchor = { mode: fromMode, amount: safeCurrent, conversionKey: key };
      }

      return convert({ fromMode, toMode, amount: safeCurrent });
    },

    /**
     * Resolve the effective calculation input `{ mode, amount, isAnchored }`.
     * When the stored anchor shares the active `conversionKey`, calculations
     * keep using the exact unrounded original anchor amount so switching pay
     * periods causes zero jump in downstream figures. Once the user edits the
     * input, picks a quick/recent chip, or changes any conversion factor
     * (which calls `set()` or `clear()`), calculations switch to the new value.
     *
     * @param {{
     *   mode: string,
     *   currentAmount: number,
     *   conversionKey: string,
     * }} params
     * @returns {{ mode: string, amount: number, isAnchored: boolean }}
     */
    getEffectiveInput({ mode, currentAmount, conversionKey }) {
      const safeCurrent = Number.isFinite(Number(currentAmount))
        ? Math.max(0, Number(currentAmount))
        : 0;
      const key = String(conversionKey);

      if (anchor && anchor.conversionKey === key) {
        return {
          mode: anchor.mode,
          amount: anchor.amount,
          isAnchored: anchor.mode !== mode,
        };
      }

      return {
        mode,
        amount: safeCurrent,
        isAnchored: false,
      };
    },
  };
}
