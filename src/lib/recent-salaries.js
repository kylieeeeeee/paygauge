// src/lib/recent-salaries.js
// Shared localStorage recent-salary quick chips across all annual/hourly salary tools
// (Pay Overview, Tax Rates, Tax Allocation, Income Percentile).

import { parseFormattedNumber } from './format-number-input.js';

export const RECENT_STORAGE_KEY = 'au-pay-recent-salaries';
export const MAX_RECENT = 4;

export function loadRecentHistory() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return { annual: [], hourly: [] };
    const parsed = JSON.parse(raw);
    return {
      annual: Array.isArray(parsed?.annual)
        ? parsed.annual
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, MAX_RECENT)
        : [],
      hourly: Array.isArray(parsed?.hourly)
        ? parsed.hourly
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, MAX_RECENT)
        : [],
    };
  } catch {
    return { annual: [], hourly: [] };
  }
}

export function saveRecentHistory(history) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage errors (e.g. private browsing)
  }
}

export function formatChipAmount(val, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  return sym + val.toLocaleString('en-AU', { maximumFractionDigits: 2 });
}

export function commitRecentSalary(targetMode, rawVal) {
  const num = parseFormattedNumber(rawVal);
  if (!Number.isFinite(num) || num <= 0) return false;

  const history = loadRecentHistory();
  const prev = history[targetMode] || [];
  history[targetMode] = [num, ...prev.filter((n) => n !== num)].slice(0, MAX_RECENT);
  saveRecentHistory(history);
  return true;
}

export function renderRecentSalaryChips(container, mode, onSelect) {
  if (!container) return;
  const history = loadRecentHistory();
  const list = history[mode] || [];
  container.innerHTML = '';

  if (list.length === 0) {
    container.style.display = 'none';
    return;
  }

  list.forEach((val) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-chip';
    const formatted = formatChipAmount(val);
    btn.textContent = formatted;
    btn.title = formatted;
    btn.addEventListener('click', () => onSelect?.(val));
    container.appendChild(btn);
  });

  container.style.display = '';
}

/**
 * Attach shared annual recent-salary tracking & chip rendering to a salary input + chip container.
 */
export function bindAnnualRecentSalaries(elSalary, elRecentRow, { onSelect }) {
  let hasUserEdited = false;
  let recordTimer = null;

  function render() {
    renderRecentSalaryChips(elRecentRow, 'annual', (val) => {
      clearTimeout(recordTimer);
      hasUserEdited = false;
      onSelect?.(val);
    });
  }

  function commit(rawVal) {
    if (commitRecentSalary('annual', rawVal)) {
      render();
    }
  }

  function flush() {
    clearTimeout(recordTimer);
    if (!hasUserEdited) return;
    hasUserEdited = false;
    if (elSalary) commit(elSalary.value);
  }

  if (elSalary) {
    elSalary.addEventListener('input', () => {
      hasUserEdited = true;
      clearTimeout(recordTimer);
      recordTimer = setTimeout(flush, 1200);
    });
    elSalary.addEventListener('change', flush);
    elSalary.addEventListener('blur', flush);
    elSalary.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') flush();
    });
  }

  render();
  return { commit, flush, render };
}
