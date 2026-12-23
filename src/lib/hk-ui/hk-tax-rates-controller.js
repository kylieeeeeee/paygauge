// src/lib/hk-ui/hk-tax-rates-controller.js
// Interactive client controller for /hk/tax-rates.
// Zero number-jumping animation on pill toggle, live comma formatting, URL sync.

import { bindDropdownOutsideClose, createAnimatedDropdown } from '../animated-dropdown.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { DEFAULT_HK_TAX_YEAR, HK_HISTORICAL_TAX_YEARS } from '../hk/hk-tax-rates.js';
import {
  buildHkHistoricalComparisonRows,
  buildHkTaxRatesStepChartGeometry,
  buildHkTaxRuleCards,
  getHkTaxRatesQuickPresets,
} from './hk-tax-rates-charts.js';
import {
  DEFAULT_HK_TAX_RATES_SALARY,
  buildHkStandardRateRows,
  formatHkBracketFormula,
  formatHkBracketRange,
  formatHkRatePct,
  formatHkdWhole,
  getHkTaxRatesLabels,
} from './hk-tax-rates-i18n.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function positionRowIndicator(tableInner, indicatorEl, activeRow, immediate = false) {
  if (!tableInner || !indicatorEl) return;
  if (!activeRow) {
    indicatorEl.classList.remove('is-visible');
    return;
  }
  if (immediate) indicatorEl.classList.add('no-anim');
  const innerRect = tableInner.getBoundingClientRect();
  const rowRect = activeRow.getBoundingClientRect();
  const top = rowRect.top - innerRect.top;
  indicatorEl.style.transform = `translateY(${top.toFixed(1)}px)`;
  indicatorEl.style.height = `${rowRect.height.toFixed(1)}px`;
  indicatorEl.classList.add('is-visible');
  if (immediate) {
    void indicatorEl.offsetHeight;
    indicatorEl.classList.remove('no-anim');
  }
}

export function initHkTaxRatesExplorers() {
  document.querySelectorAll('[data-hk-tax-rates-root]').forEach((root) => {
    if (root.dataset.hkTrInit === '1') return;
    root.dataset.hkTrInit = '1';

    const lang = root.getAttribute('data-lang') || 'en';
    const labels = getHkTaxRatesLabels(lang);

    const q = (sel) => root.querySelector(sel);
    const qa = (sel) => Array.from(root.querySelectorAll(sel));

    const modeTabs = q('[data-tr-mode-tabs]');
    const modeBtns = qa('[data-tr-mode]');
    const salaryInput = q('[data-tr="salary"]');
    const salaryLabelEl = q('[data-tr-out="salaryLabel"]');
    const quickChips = qa('[data-hk-tr-chip]');

    const heroKicker = q('[data-tr-out="heroKicker"]');
    const heroMarginal = q('[data-tr-out="heroMarginal"]');
    const statEffective = q('[data-tr-out="statEffective"]');
    const statSalariesTax = q('[data-tr-out="statSalariesTax"]');
    const statTakeHomeLabel = q('[data-tr-out="statTakeHomeLabel"]');
    const statTakeHome = q('[data-tr-out="statTakeHome"]');

    const svgEl = q('[data-tr="svg"]');
    const bracketsTbody = q('[data-tr="brackets-tbody"]');
    const tableInner = q('[data-tr="brackets-table-inner"]') || q('.tr-table-inner');
    const rowIndicator = q('[data-tr="row-indicator"]');
    const standardTbody = q('[data-tr="standard-tbody"]');
    const stdTableInner = q('[data-tr="std-table-inner"]');
    const stdRowIndicator = q('[data-tr="std-row-indicator"]');
    const preAllowNote = q('[data-tr="pre-allow-note"]');
    const rulesGrid = q('[data-tr="rules-grid"]');
    const mpfHistoryCard = q('[data-tr="mpf-history-card"]');
    const reformTbody = q('[data-tr="reform-tbody"]');

    const state = {
      salary: DEFAULT_HK_TAX_RATES_SALARY,
      taxYear: root.getAttribute('data-tax-year') || DEFAULT_HK_TAX_YEAR,
      employmentMode: root.getAttribute('data-employment-mode') || 'hkEmployment',
    };

    if (salaryInput) {
      attachCurrencyInputFormatting(salaryInput);
      salaryInput.addEventListener('input', () => {
        state.salary = Math.min(100000000, Math.max(0, parseFormattedNumber(salaryInput.value)));
        render(false);
        syncUrl();
      });
    }

    const ddTaxYear = createAnimatedDropdown(q('[data-pg-dropdown="taxYear"]'), {
      onChange: (val) => {
        state.taxYear = val || DEFAULT_HK_TAX_YEAR;
        render(true);
        syncUrl();
      },
    });
    bindDropdownOutsideClose([ddTaxYear]);

    // Parse URL query params (salary, year, mode)
    try {
      const params = new URLSearchParams(window.location.search);
      const qSalary = Number(params.get('salary'));
      if (Number.isFinite(qSalary) && qSalary >= 0 && params.get('salary') !== null) {
        state.salary = Math.round(qSalary);
        setFormattedInputValue(salaryInput, state.salary);
      }
      const qYear = params.get('year');
      if (qYear && HK_HISTORICAL_TAX_YEARS.includes(qYear)) {
        state.taxYear = qYear;
        ddTaxYear.setValue(qYear);
      }
      const qMode = params.get('mode');
      if (qMode === 'nonHkEmployment' || qMode === 'hkEmployment') {
        state.employmentMode = qMode;
      }
    } catch {}

    function syncUrl() {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('salary', String(Math.round(state.salary)));
        url.searchParams.set('year', state.taxYear);
        url.searchParams.set('mode', state.employmentMode);
        window.history.replaceState({}, '', url.toString());
      } catch {}
    }

    function updateModeTabs() {
      const idx = state.employmentMode === 'nonHkEmployment' ? '1' : '0';
      if (modeTabs) modeTabs.setAttribute('data-active-index', idx);
      modeBtns.forEach((btn) => {
        const active = btn.getAttribute('data-tr-mode') === state.employmentMode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    function renderSvg(chart) {
      if (!svgEl) return;
      const snap = chart.snapshot;
      const gradId = `hk-tr-grad-${lang}`;
      const clipId = `hk-tr-clip-${lang}`;
      svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);

      const yGridHtml = chart.yTicks
        .map(
          (t) =>
            `<g><line class="tr-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
            `<text class="tr-axis-label" x="${chart.padL - 8}" y="${t.y + 3.5}" text-anchor="end">${escapeHtml(t.label)}</text></g>`
        )
        .join('');

      const stepLabelsHtml = chart.stepSegments
        .filter((s) => s.width >= 30)
        .map(
          (seg) =>
            `<text class="${seg.isCurrent ? 'tr-step-label is-current' : 'tr-step-label'}" x="${seg.midX}" y="${Math.max(14, seg.y - 7)}" text-anchor="middle">${escapeHtml(seg.rateLabel)}</text>`
        )
        .join('');

      const markerHtml = chart.hasUserMarker
        ? `<g class="tr-marker">` +
          (chart.showDropLine
            ? `<line class="tr-drop-line" x1="${chart.userX}" y1="${chart.padT - 2}" x2="${chart.userX}" y2="${chart.baseY}" />`
            : '') +
          `<circle class="tr-dot-eff-halo" cx="${chart.userEffectiveX}" cy="${chart.userEffectiveY}" r="5.5" />` +
          `<circle class="tr-dot-eff" cx="${chart.userEffectiveX}" cy="${chart.userEffectiveY}" r="3.2" />` +
          `<circle class="tr-dot-halo" cx="${chart.userX}" cy="${chart.userMarginalY}" r="6.5" />` +
          `<circle class="tr-dot" cx="${chart.userX}" cy="${chart.userMarginalY}" r="3.6" />` +
          `<text class="tr-marker-tag" x="${chart.userLabelX}" y="14" text-anchor="${chart.userLabelAnchor}">${escapeHtml(
            `${chart.userSalaryCompact} (${snap.marginalPct}% / ${snap.effectiveTaxRate.toFixed(1)}%)`
          )}</text></g>`
        : '';

      const xTicksHtml = chart.xTicks
        .map(
          (t) =>
            `<text class="tr-axis-label" x="${t.x}" y="${chart.vbH - 8}" text-anchor="${t.anchor}">${escapeHtml(t.label)}</text>`
        )
        .join('');

      svgEl.innerHTML =
        `<defs>` +
        `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0%" stop-color="var(--danger)" stop-opacity="0.22" />` +
        `<stop offset="100%" stop-color="var(--danger)" stop-opacity="0.01" />` +
        `</linearGradient>` +
        `<clipPath id="${clipId}"><rect x="0" y="0" width="${chart.clipWidth}" height="${chart.vbH}" /></clipPath>` +
        `</defs>` +
        yGridHtml +
        `<path class="tr-area-bg" d="${chart.fullAreaPath}" />` +
        `<path class="tr-line-bg" d="${chart.fullLinePath}" />` +
        `<g clip-path="url(#${clipId})">` +
        `<path class="tr-area-active" d="${chart.fullAreaPath}" fill="url(#${gradId})" />` +
        `<path class="tr-line-active" d="${chart.fullLinePath}" />` +
        `</g>` +
        `<path class="tr-line-effective" d="${chart.effectiveLinePath}" />` +
        stepLabelsHtml +
        markerHtml +
        xTicksHtml;
    }

    function render(immediateIndicator = false) {
      updateModeTabs();
      const chart = buildHkTaxRatesStepChartGeometry({
        salary: state.salary,
        taxYear: state.taxYear,
        employmentMode: state.employmentMode,
        compact: isCompactChartViewport(),
      });
      const snap = chart.snapshot;
      const isPreAllow = !snap.schedule.hasAllowances;

      // Honest pre-1989/90 labels & dynamic quick preset chips
      if (salaryLabelEl) {
        salaryLabelEl.textContent = isPreAllow ? labels.salaryLabelPreAllow : labels.salaryLabel;
      }
      if (statTakeHomeLabel) {
        statTakeHomeLabel.textContent = isPreAllow ? labels.statTakeHomePreAllow : labels.statTakeHome;
      }
      const presets = getHkTaxRatesQuickPresets(state.taxYear);
      quickChips.forEach((chip, i) => {
        const p = presets[i];
        if (!p) return;
        chip.setAttribute('data-hk-tr-chip', String(p.value));
        chip.textContent = p.label;
      });

      // Instant, zero-jump KPI updates
      if (heroKicker) {
        heroKicker.textContent = snap.usedStandardRate ? labels.heroKickerStandard : labels.heroKicker;
      }
      if (heroMarginal) heroMarginal.textContent = `${snap.marginalPct}%`;
      if (statEffective) statEffective.textContent = `${snap.effectiveTaxRate.toFixed(2)}%`;
      if (statSalariesTax) statSalariesTax.textContent = formatHkdWhole(snap.annualTax);
      if (statTakeHome) statTakeHome.textContent = formatHkdWhole(snap.annualTakeHome);

      renderSvg(chart);

      // Update brackets table
      if (bracketsTbody) {
        const rowsHtml = snap.bracketRows
          .map(
            (row) =>
              `<tr class="${row.isCurrent ? 'is-current' : ''}" data-bracket-idx="${row.index}">` +
              `<td class="t-range"><span>${escapeHtml(formatHkBracketRange(row.min, row.max, lang))}</span>` +
              `<span class="tr-active-badge" aria-hidden="${row.isCurrent ? 'false' : 'true'}">${escapeHtml(labels.badgeCurrent)}</span></td>` +
              `<td class="t-right t-rate">${escapeHtml(row.ratePct)}%</td>` +
              `<td class="t-formula">${escapeHtml(formatHkBracketFormula(lang, row))}</td>` +
              `</tr>`
          )
          .join('');
        bracketsTbody.innerHTML = rowsHtml;
        const activeRow = bracketsTbody.querySelector('tr.is-current');
        positionRowIndicator(tableInner, rowIndicator, activeRow, immediateIndicator);
      }

      // Update separate Standard Rate table
      if (standardTbody) {
        const stdRows = buildHkStandardRateRows(lang, snap);
        standardTbody.innerHTML = stdRows
          .map(
            (row) =>
              `<tr class="${row.isCurrent ? 'is-current' : ''}" data-std-idx="${row.index}">` +
              `<td class="t-range"><span>${escapeHtml(row.range)}</span>` +
              `<span class="tr-active-badge" aria-hidden="${row.isCurrent ? 'false' : 'true'}">${escapeHtml(labels.badgeCurrent)}</span></td>` +
              `<td class="t-right t-rate">${escapeHtml(row.ratePct)}%</td>` +
              `<td class="t-formula">${escapeHtml(row.formula)}</td>` +
              `</tr>`
          )
          .join('');
        const activeStdRow = standardTbody.querySelector('tr.is-current');
        positionRowIndicator(stdTableInner, stdRowIndicator, activeStdRow, immediateIndicator);
      }

      if (preAllowNote) {
        preAllowNote.style.display = snap.schedule.hasAllowances ? 'none' : '';
      }

      // Update rules grid
      if (rulesGrid) {
        const { cards, isTwoCol } = buildHkTaxRuleCards(lang, snap);
        rulesGrid.classList.toggle('is-two-col', isTwoCol);
        rulesGrid.innerHTML = cards
          .map(
            (c) =>
              `<article class="rule-card" data-rule-card="${escapeHtml(c.id)}">` +
              `<div class="rule-top">` +
              `<h3 class="rule-title">${escapeHtml(c.title)}</h3>` +
              `<div class="rule-headline is-${escapeHtml(c.accent)}">${escapeHtml(c.headline)}</div>` +
              `</div>` +
              `<p class="rule-detail">${escapeHtml(c.detail)}</p>` +
              `</article>`
          )
          .join('');
      }

      // Show/hide MPFA historical table (hidden for <= 1999/00) & highlight active phase row
      if (mpfHistoryCard) {
        const mpfApplicable = Boolean(snap.schedule.mpf.applicable);
        const activeMpfPhase = mpfApplicable ? snap.schedule.mpf.phase : 0;
        mpfHistoryCard.hidden = !mpfApplicable;
        mpfHistoryCard.querySelectorAll('tr[data-mpf-phase]').forEach((tr) => {
          const rowPhase = Number(tr.getAttribute('data-mpf-phase'));
          tr.classList.toggle('is-latest', mpfApplicable && rowPhase === activeMpfPhase);
        });
      }

      // Update static historical milestones table
      if (reformTbody) {
        const rows = buildHkHistoricalComparisonRows({
          salary: state.salary,
          selectedYear: state.taxYear,
          employmentMode: state.employmentMode,
        });
        reformTbody.innerHTML = rows
          .map((r) => {
            const redText =
              r.reductionCap > 0
                ? `${formatHkRatePct(r.reductionRate)}% (${formatHkdWhole(r.reductionCap)})`
                : labels.noReduction;
            return (
              `<tr class="${r.isSelected ? 'is-selected' : ''}">` +
              `<td class="t-fy"><span class="fy-label">${escapeHtml(r.taxYear)}</span></td>` +
              `<td><span class="regime-pill ${escapeHtml(r.badgeClass)}">${escapeHtml(labels[r.milestoneKey] || '')}</span></td>` +
              `<td class="t-right t-num">${escapeHtml(r.topProgLabel)}</td>` +
              `<td class="t-right t-num">${escapeHtml(r.stdRateLabel)}</td>` +
              `<td class="t-right t-num">${r.basicAllowance !== null ? escapeHtml(formatHkdWhole(r.basicAllowance)) : escapeHtml(labels.notAvailable)}</td>` +
              `<td class="t-right t-num t-strong">${escapeHtml(formatHkdWhole(r.annualTax))}</td>` +
              `<td class="t-right t-num t-muted">${escapeHtml(redText)}</td>` +
              `</tr>`
            );
          })
          .join('');
      }
    }

    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-tr-mode');
        if (!next || next === state.employmentMode) return;
        state.employmentMode = next;
        render(true);
        syncUrl();
      });
    });

    quickChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = Number(chip.getAttribute('data-hk-tr-chip'));
        if (!Number.isFinite(val)) return;
        state.salary = val;
        setFormattedInputValue(salaryInput, val);
        render(false);
        syncUrl();
      });
    });

    render(true);
    bindResponsiveChartRedraw(svgEl?.parentElement || svgEl, () => render(true));
  });
}
