// src/lib/hk-ui/hk-tax-allocation-controller.js
// Client controller for /hk/tax-allocation.
// Live updates KPI card, SVG bars, mobile stacked bars, and 10-row policy area table.

import { bindDropdownOutsideClose, createAnimatedDropdown } from '../animated-dropdown.js';
import { bindResponsiveChartRedraw } from '../charts/responsive-chart-observer.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { calculateHkSalary } from '../hk/hk-tax.js';
import {
  DEFAULT_HK_BUDGET_SCOPE,
  DEFAULT_HK_BUDGET_YEAR,
  HK_BUDGET_SCOPES,
  HK_BUDGET_YEARS,
  calculateHkTaxAllocation,
  resolveHkBudgetBasis,
} from '../hk/hk-tax-allocation.js';
import {
  HK_ALLOC_BAR_TONES,
  buildHkTaxAllocationBarChartGeometry,
} from './hk-tax-allocation-charts.js';
import {
  DEFAULT_HK_TAX_ALLOC_SALARY,
  formatHkd2,
  formatHkdWhole,
  getHkPolicyAreaName,
  getHkTaxAllocationLabels,
} from './hk-tax-allocation-i18n.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initHkTaxAllocationExplorers() {
  document.querySelectorAll('[data-hk-tax-alloc-root]').forEach((root) => {
    if (root.dataset.hkTaInit === '1') return;
    root.dataset.hkTaInit = '1';

    const lang = root.getAttribute('data-lang') || 'en';
    const labels = getHkTaxAllocationLabels(lang);
    const q = (sel) => root.querySelector(sel);
    const qa = (sel) => Array.from(root.querySelectorAll(sel));

    const modeTabs = q('[data-ta-mode-tabs]');
    const modeBtns = qa('[data-ta-mode]');
    const salaryInput = q('[data-ta="salary"]');
    const quickChips = qa('[data-hk-ta-chip]');

    const heroTotalTax = q('[data-ta-out="heroTotalTax"]');
    const statMonthly = q('[data-ta-out="statMonthly"]');
    const statDaily = q('[data-ta-out="statDaily"]');
    const statEffectiveRate = q('[data-ta-out="statEffectiveRate"]');
    const zeroNotice = q('[data-ta="zero-notice"]');
    const chartSvg = q('[data-ta="chart-svg"]');
    const mobileBars = q('[data-ta="mobile-bars"]');
    const tableBody = q('[data-ta="table-body"]');
    const tableStack = q('[data-ta="table-stack"]');

    const totAnnual = q('[data-ta-out="totAnnual"]');
    const totMonthly = q('[data-ta-out="totMonthly"]');
    const totWeekly = q('[data-ta-out="totWeekly"]');
    const totDaily = q('[data-ta-out="totDaily"]');

    const state = {
      salary: DEFAULT_HK_TAX_ALLOC_SALARY,
      year: root.getAttribute('data-budget-year') || DEFAULT_HK_BUDGET_YEAR,
      scope: root.getAttribute('data-budget-scope') || DEFAULT_HK_BUDGET_SCOPE,
      mode: root.getAttribute('data-employment-mode') || 'hkEmployment',
    };

    if (salaryInput) {
      attachCurrencyInputFormatting(salaryInput);
      salaryInput.addEventListener('input', () => {
        state.salary = Math.min(100000000, Math.max(0, parseFormattedNumber(salaryInput.value)));
        render();
        syncUrl();
      });
    }

    const ddBudgetYear = createAnimatedDropdown(q('[data-pg-dropdown="budgetYear"]'), {
      onOpen: () => ddBudgetScope.close(),
      onChange: (val) => {
        state.year = val || DEFAULT_HK_BUDGET_YEAR;
        render();
        syncUrl();
      },
    });
    const ddBudgetScope = createAnimatedDropdown(q('[data-pg-dropdown="budgetScope"]'), {
      onOpen: () => ddBudgetYear.close(),
      onChange: (val) => {
        state.scope = val || DEFAULT_HK_BUDGET_SCOPE;
        render();
        syncUrl();
      },
    });
    bindDropdownOutsideClose([ddBudgetYear, ddBudgetScope]);

    // Parse URL query params (salary, year, mode, scope)
    try {
      const params = new URLSearchParams(window.location.search);
      const qSalary = Number(params.get('salary'));
      if (Number.isFinite(qSalary) && qSalary >= 0 && params.get('salary') !== null) {
        state.salary = Math.round(qSalary);
        setFormattedInputValue(salaryInput, state.salary);
      }
      const rawYear = params.get('year');
      if (rawYear) {
        const normYear = rawYear.replace('/', '-');
        if (HK_BUDGET_YEARS.includes(normYear)) {
          state.year = normYear;
          ddBudgetYear.setValue(normYear);
        }
      }
      const qScope = params.get('scope');
      if (qScope && HK_BUDGET_SCOPES[qScope]) {
        state.scope = qScope;
        ddBudgetScope.setValue(qScope);
      }
      const qMode = params.get('mode');
      if (qMode === 'nonHkEmployment' || qMode === 'hkEmployment') {
        state.mode = qMode;
      }
    } catch {}

    function updateModeTabs() {
      const idx = state.mode === 'nonHkEmployment' ? '1' : '0';
      if (modeTabs) modeTabs.setAttribute('data-active-index', idx);
      modeBtns.forEach((btn) => {
        const active = btn.getAttribute('data-ta-mode') === state.mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    function syncUrl() {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('salary', String(Math.round(state.salary)));
        url.searchParams.set('year', state.year);
        if (state.scope !== DEFAULT_HK_BUDGET_SCOPE) url.searchParams.set('scope', state.scope);
        else url.searchParams.delete('scope');
        if (state.mode !== 'hkEmployment') url.searchParams.set('mode', state.mode);
        else url.searchParams.delete('mode');
        window.history.replaceState({}, '', url.toString());
      } catch {}
    }

    // Disable bases with no data for the selected year; auto-fall back to totalPublic.
    function syncAvailableBases() {
      const resolved = resolveHkBudgetBasis(state.year, state.scope);
      if (resolved.basis !== state.scope) {
        state.scope = resolved.basis;
        ddBudgetScope.setValue(state.scope);
      }
      const menu = ddBudgetScope.wrapperEl?.querySelector('[data-pg-menu]');
      menu?.querySelectorAll('[data-pg-option]').forEach((btn) => {
        const ok = resolved.availableBases.includes(btn.getAttribute('data-pg-option'));
        btn.disabled = !ok;
        btn.setAttribute('aria-disabled', ok ? 'false' : 'true');
      });
    }

    function render() {
      syncAvailableBases();
      updateModeTabs();
      const taxYear = state.year.replace('-', '/');
      const salaryRes = calculateHkSalary({
        annualSalary: state.salary,
        inputMode: 'annual',
        taxYear,
        employmentMode: state.mode,
        mpfExempt: state.mode === 'nonHkEmployment',
      });
      const alloc = calculateHkTaxAllocation(salaryRes, {
        year: state.year,
        scope: state.scope,
      });
      const chart = buildHkTaxAllocationBarChartGeometry(alloc, lang);

      const effPct =
        salaryRes.annual.gross > 0
          ? ((alloc.annualTax / salaryRes.annual.gross) * 100).toFixed(1)
          : '0.0';

      if (heroTotalTax) heroTotalTax.textContent = formatHkdWhole(alloc.annualTax);
      if (statMonthly) statMonthly.textContent = formatHkd2(alloc.monthlyTax);
      if (statDaily) statDaily.textContent = formatHkd2(alloc.dailyTax);
      if (statEffectiveRate) statEffectiveRate.textContent = `${effPct}%`;
      if (zeroNotice) zeroNotice.style.display = alloc.isZeroTax ? '' : 'none';

      // SVG Bars
      if (chartSvg) {
        chartSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
        chartSvg.innerHTML = chart.rows
          .map(
            (row) =>
              `<g class="ta-bar-row">` +
              `<text class="ta-bar-label" x="${row.labelX}" y="${row.yCenter + 3.5}" text-anchor="start">${escapeHtml(row.label)}</text>` +
              `<rect class="ta-bar-track" x="${row.barX}" y="${row.barY}" width="${row.barMaxW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" />` +
              `<rect class="ta-bar-fill" x="${row.barX}" y="${row.barY}" width="${row.barW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" style="fill:${row.color}" />` +
              `<text class="ta-bar-val" x="${row.valueX}" y="${row.yCenter + 3.5}" text-anchor="end">${escapeHtml(`${row.annualLabel} (${row.pctLabel})`)}</text>` +
              `</g>`
          )
          .join('');
      }

      // Mobile Stacked Bars
      if (mobileBars) {
        mobileBars.innerHTML = chart.rows
          .map((row) => {
            const fillPct =
              row.barMaxW > 0 ? Math.min(100, Math.max(1.5, (row.barW / row.barMaxW) * 100)) : 0;
            return (
              `<div class="ta-mbar-item">` +
              `<div class="ta-mbar-head">` +
              `<span class="ta-mbar-name">${escapeHtml(row.label)}</span>` +
              `<span class="ta-mbar-val">${escapeHtml(`${row.annualLabel} (${row.pctLabel})`)}</span>` +
              `</div>` +
              `<div class="ta-mbar-track">` +
              `<div class="ta-mbar-fill" style="width:${fillPct.toFixed(2)}%;background:${row.color};"></div>` +
              `</div></div>`
            );
          })
          .join('');
      }

      // Table rows (all 10 Policy Area Groups)
      const weeklyTotal = alloc.isZeroTax ? 0 : alloc.annualTax / 52;
      if (tableStack) {
        tableStack.classList.toggle('is-wide-nums', formatHkd2(alloc.annualTax).length >= 9);
      }
      if (tableBody) {
        tableBody.innerHTML = alloc.rankedItems
          .map((item, idx) => {
            const dotColor = HK_ALLOC_BAR_TONES[idx % HK_ALLOC_BAR_TONES.length];
            const weekly = alloc.isZeroTax ? 0 : item.annualAmount / 52;
            return (
              `<tr>` +
              `<td class="t-rank t-num">${idx + 1}</td>` +
              `<td class="t-cat"><span class="t-cat-wrap"><i class="t-cat-dot" style="background:${dotColor};"></i><span>${escapeHtml(
                getHkPolicyAreaName(item.id, lang)
              )}</span></span></td>` +
              `<td class="t-right t-num t-pct">${item.sharePercent.toFixed(2)}%</td>` +
              `<td class="t-right t-num t-strong" data-col-label="${escapeHtml(labels.colAnnual)}">${escapeHtml(formatHkd2(item.annualAmount))}</td>` +
              `<td class="t-right t-num" data-col-label="${escapeHtml(labels.colMonthly)}">${escapeHtml(formatHkd2(item.monthlyAmount))}</td>` +
              `<td class="t-right t-num" data-col-label="${escapeHtml(labels.colWeekly)}">${escapeHtml(formatHkd2(weekly))}</td>` +
              `<td class="t-right t-num t-muted" data-col-label="${escapeHtml(labels.colDaily)}">${escapeHtml(formatHkd2(item.dailyAmount))}</td>` +
              `</tr>`
            );
          })
          .join('');
      }

      if (totAnnual) totAnnual.textContent = formatHkd2(alloc.annualTax);
      if (totMonthly) totMonthly.textContent = formatHkd2(alloc.monthlyTax);
      if (totWeekly) totWeekly.textContent = formatHkd2(weeklyTotal);
      if (totDaily) totDaily.textContent = formatHkd2(alloc.dailyTax);
    }

    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-ta-mode');
        if (!next || next === state.mode) return;
        state.mode = next;
        render();
        syncUrl();
      });
    });

    quickChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = Number(chip.getAttribute('data-hk-ta-chip'));
        if (!Number.isFinite(val)) return;
        state.salary = val;
        setFormattedInputValue(salaryInput, val);
        render();
        syncUrl();
      });
    });

    render();
    bindResponsiveChartRedraw(chartSvg?.parentElement || chartSvg, () => render());
  });
}
