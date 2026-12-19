// src/lib/tw/tw-recent-salaries.js
// Shared localStorage recent-salary quick chips across Taiwan tools
// (/tw Pay Overview and /tw/tax-rates), cloned 1:1 from src/lib/recent-salaries.js.

import { parseFormattedNumber } from '../format-number-input.js';
import { formatTwd } from './tw-tax.js';

export const TW_RECENT_STORAGE_KEY = 'tw-pay-recent-salaries';
export const MAX_RECENT = 4;

export function loadTwRecentHistory() {
  try {
    const raw = localStorage.getItem(TW_RECENT_STORAGE_KEY);
    if (!raw) return { monthly: [], annual: [] };
    const parsed = JSON.parse(raw);
    return {
      monthly: Array.isArray(parsed?.monthly)
        ? parsed.monthly
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, MAX_RECENT)
        : [],
      annual: Array.isArray(parsed?.annual)
        ? parsed.annual
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, MAX_RECENT)
        : [],
    };
  } catch {
    return { monthly: [], annual: [] };
  }
}

export function saveTwRecentHistory(history) {
  try {
    localStorage.setItem(TW_RECENT_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage errors (e.g. private browsing)
  }
}

export function formatTwChipAmount(val) {
  return formatTwd(val);
}

export function commitTwRecentSalary(targetMode, rawVal) {
  const num = parseFormattedNumber(rawVal);
  if (!Number.isFinite(num) || num <= 0) return false;

  const modeKey = targetMode === 'annual' ? 'annual' : 'monthly';
  const history = loadTwRecentHistory();
  const prev = history[modeKey] || [];
  history[modeKey] = [num, ...prev.filter((n) => n !== num)].slice(0, MAX_RECENT);
  saveTwRecentHistory(history);
  return true;
}

export function renderTwRecentSalaryChips(container, mode, onSelect) {
  if (!container) return;
  const modeKey = mode === 'annual' ? 'annual' : 'monthly';
  const history = loadTwRecentHistory();
  const list = history[modeKey] || [];
  container.innerHTML = '';

  if (list.length === 0) {
    container.style.display = 'none';
    return;
  }

  list.forEach((val) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-chip';
    const formatted = formatTwChipAmount(val);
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
export function bindTwAnnualRecentSalaries(elSalary, elRecentRow, { onSelect }) {
  let hasUserEdited = false;
  let recordTimer = null;

  function render() {
    renderTwRecentSalaryChips(elRecentRow, 'annual', (val) => {
      clearTimeout(recordTimer);
      hasUserEdited = false;
      onSelect?.(val);
    });
  }

  function commit(rawVal) {
    if (commitTwRecentSalary('annual', rawVal)) {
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
