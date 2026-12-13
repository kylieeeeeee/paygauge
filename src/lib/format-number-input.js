// src/lib/format-number-input.js
// Lightweight live thousands-separator formatting for AUD currency & salary inputs,
// preserving caret position, decimal entry (e.g. hourly rates), and backspace across commas.

/**
 * Parse a formatted currency/number string (e.g. "120,000.50", "$85,000") into a finite number >= 0.
 */
export function parseFormattedNumber(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  }
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw).replace(/[^0-9.]/g, '');
  if (!cleaned || cleaned === '.') return 0;
  const parts = cleaned.split('.');
  const normalized = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : parts[0];
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

/**
 * Format a numeric value or live user-typed string with standard comma thousands separators
 * (e.g. 100000 -> "100,000", "26.5" -> "26.5", "1250000." -> "1,250,000.").
 */
export function formatNumberWithCommas(raw) {
  if (raw === null || raw === undefined || raw === '') return '';

  const str = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : '') : String(raw);
  const cleaned = str.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';

  const firstDot = cleaned.indexOf('.');
  let intPart = firstDot === -1 ? cleaned : cleaned.slice(0, firstDot);
  const fracPart = firstDot === -1 ? null : cleaned.slice(firstDot + 1).replace(/\./g, '');

  // Strip redundant leading zeros while keeping a single "0" (e.g. "0.5" or "0")
  if (intPart.length > 1) {
    intPart = intPart.replace(/^0+/, '') || '0';
  }
  if (intPart === '' && fracPart !== null) {
    intPart = '0';
  }

  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fracPart === null ? groupedInt : `${groupedInt}.${fracPart}`;
}

/**
 * Programmatically set an input's displayed value with comma grouping.
 */
export function setFormattedInputValue(inputEl, value) {
  if (!inputEl) return;
  if (value === '' || value === null || value === undefined) {
    inputEl.value = '';
    return;
  }
  inputEl.value = formatNumberWithCommas(value);
}

/**
 * Format an input's value in-place while preserving caret position relative to digits/decimal.
 */
export function formatInputKeepingCaret(inputEl) {
  if (!inputEl) return;
  const raw = inputEl.value;
  const selStart = inputEl.selectionStart;

  let significantBeforeCaret = 0;
  if (typeof selStart === 'number') {
    for (let i = 0; i < selStart; i++) {
      if (/[0-9.]/.test(raw[i])) significantBeforeCaret++;
    }
  }

  const formatted = formatNumberWithCommas(raw);
  if (formatted === raw) return;

  inputEl.value = formatted;

  if (typeof selStart === 'number' && document.activeElement === inputEl) {
    let nextPos = formatted.length;
    if (significantBeforeCaret === 0) {
      nextPos = 0;
    } else {
      let seen = 0;
      for (let i = 0; i < formatted.length; i++) {
        if (/[0-9.]/.test(formatted[i])) {
          seen++;
          if (seen === significantBeforeCaret) {
            nextPos = i + 1;
            break;
          }
        }
      }
    }
    try {
      inputEl.setSelectionRange(nextPos, nextPos);
    } catch {
      // Ignore selection errors on unsupported input states
    }
  }
}

/**
 * Attach live comma formatting + smooth Backspace-across-comma behavior to a text input.
 * Safe to call once per element.
 */
export function attachCurrencyInputFormatting(inputEl) {
  if (!inputEl || inputEl.dataset.commaBound === 'true') return;
  inputEl.dataset.commaBound = 'true';

  // Ensure initial value is formatted
  if (inputEl.value) {
    inputEl.value = formatNumberWithCommas(inputEl.value);
  }

  // Smooth Backspace when cursor sits immediately after a comma (e.g. "12,|000")
  inputEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Backspace') return;
    const start = inputEl.selectionStart;
    const end = inputEl.selectionEnd;
    if (start === null || end === null || start !== end || start < 2) return;
    if (inputEl.value[start - 1] === ',') {
      e.preventDefault();
      // Remove the digit just before the comma, then reformat and fire input event
      const beforeDigit = inputEl.value.slice(0, start - 2);
      const afterComma = inputEl.value.slice(start);
      inputEl.value = beforeDigit + afterComma;
      try {
        inputEl.setSelectionRange(start - 2, start - 2);
      } catch {
        // Ignore
      }
      formatInputKeepingCaret(inputEl);
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  // Format in capture/early phase before controller listeners read inputEl.value
  inputEl.addEventListener('input', () => {
    formatInputKeepingCaret(inputEl);
  });

  // Clean trailing decimal point on blur (e.g. "80,000." -> "80,000")
  inputEl.addEventListener('blur', () => {
    if (inputEl.value.endsWith('.')) {
      inputEl.value = inputEl.value.slice(0, -1);
    }
  });
}
