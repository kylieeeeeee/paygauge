// src/lib/hk-ui/hk-income-percentile-controller.js
// Client controller for /hk/income-percentile.
// Handles cohort switcher (exclFdh / all), live formatted input, quick chips, P25-P99 jump chips,
// SVG distribution curve, and 6-column milestones table with sliding current-tier indicator.

import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import {
  HK_INCOME_COHORT,
  getHkIncomeForPercentile,
  normalizeHkIncomeCohort,
} from '../hk/hk-income-percentile.js';
import { buildHkIncomeDistributionChartGeometry } from './hk-income-percentile-charts.js';
import {
  DEFAULT_HK_INCOME_PCT_SALARY,
  formatHkDisplayPercentile2,
  formatHkTopBand,
  formatHkdWhole,
  formatSignedHkdWhole,
  getHkIncomePercentileLabels,
} from './hk-income-percentile-i18n.js';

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

export function initHkIncomePercentileExplorers() {
  document.querySelectorAll('[data-hk-income-pct-root]').forEach((root) => {
    if (root.dataset.hkIpInit === '1') return;
    root.dataset.hkIpInit = '1';

    const lang = root.getAttribute('data-lang') || 'en';
    const labels = getHkIncomePercentileLabels(lang);
    const q = (sel) => root.querySelector(sel);
    const qa = (sel) => Array.from(root.querySelectorAll(sel));

    const basisTabs = q('[data-ip-basis-tabs]');
    const basisBtns = qa('[data-ip-basis]');
    const salaryInput = q('[data-ip="salary"]');
    const salaryChips = qa('[data-hk-ip-chip]');
    const pctChips = qa('[data-ip-pct-chip]');

    const heroKicker = q('[data-ip-out="heroKicker"]');
    const heroPercentile = q('[data-ip-out="heroPercentile"]');
    const statTopBand = q('[data-ip-out="statTopBand"]');
    const statVsMedian = q('[data-ip-out="statVsMedian"]');
    const statVsAehs = q('[data-ip-out="statVsAehs"]');
    const chartSvg = q('[data-ip="chart-svg"]');
    const milestonesBody = q('[data-ip="milestones-body"]');
    const tableInner = q('.ip-table-inner');
    const rowIndicator = q('[data-ip="row-indicator"]');

    const state = {
      salary: DEFAULT_HK_INCOME_PCT_SALARY,
      cohort: normalizeHkIncomeCohort(root.getAttribute('data-basis') || HK_INCOME_COHORT.EXCL_FDH),
    };

    if (salaryInput) {
      attachCurrencyInputFormatting(salaryInput);
      salaryInput.addEventListener('input', () => {
        state.salary = Math.min(100000000, Math.max(0, parseFormattedNumber(salaryInput.value)));
        render(false);
        syncUrl();
      });
    }

    // Parse URL params (salary, basis, cohort)
    try {
      const params = new URLSearchParams(window.location.search);
      const qSalary = Number(params.get('salary'));
      if (Number.isFinite(qSalary) && qSalary >= 0 && params.get('salary') !== null) {
        state.salary = Math.round(qSalary);
        setFormattedInputValue(salaryInput, state.salary);
      }
      const qBasis = params.get('basis') || params.get('cohort');
      if (qBasis) {
        state.cohort = normalizeHkIncomeCohort(qBasis);
      }
    } catch {}

    function syncUrl() {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('salary', String(Math.round(state.salary)));
        url.searchParams.set('basis', state.cohort);
        url.searchParams.delete('cohort');
        window.history.replaceState({}, '', url.toString());
      } catch {}
    }

    function updateBasisTabs() {
      const isAll = state.cohort === HK_INCOME_COHORT.ALL;
      if (basisTabs) basisTabs.setAttribute('data-active-index', isAll ? '1' : '0');
      basisBtns.forEach((btn) => {
        const active = btn.getAttribute('data-ip-basis') === state.cohort;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    function render(immediateIndicator = false) {
      updateBasisTabs();
      const chart = buildHkIncomeDistributionChartGeometry(state.salary, state.cohort, {
        compact: isCompactChartViewport(),
      });
      const res = chart.result;
      const diffMedian = Math.round(res.annualEquivalent - chart.medianAnnual);
      const diffAehs = Math.round(res.annualEquivalent - chart.aehsMedianAnnual);

      if (heroKicker) {
        heroKicker.textContent =
          state.cohort === HK_INCOME_COHORT.ALL ? labels.heroKickerAll : labels.heroKickerExclFdh;
      }
      if (heroPercentile) heroPercentile.textContent = formatHkDisplayPercentile2(res);
      if (statTopBand) statTopBand.textContent = formatHkTopBand(res.topPercent, lang);
      if (statVsMedian) {
        statVsMedian.textContent = formatSignedHkdWhole(diffMedian);
        statVsMedian.classList.toggle('is-accent', diffMedian >= 0);
        statVsMedian.classList.toggle('is-danger', diffMedian < 0);
      }
      if (statVsAehs) {
        statVsAehs.textContent = formatSignedHkdWhole(diffAehs);
        statVsAehs.classList.toggle('is-accent', diffAehs >= 0);
        statVsAehs.classList.toggle('is-danger', diffAehs < 0);
      }

      // Render SVG distribution curve
      if (chartSvg) {
        const gradId = `hk-ip-grad-${lang}`;
        const clipId = `hk-ip-clip-${lang}`;
        chartSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);

        const gridHtml = chart.gridYs
          .map(
            (g) =>
              `<line class="ip-grid" x1="${chart.padL}" y1="${g.y}" x2="${chart.vbW - chart.padR}" y2="${g.y}" />`
          )
          .join('');
        const xTicksHtml = chart.xTicks
          .map((t, idx) => {
            const anchor =
              idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle';
            return `<text class="ip-axis-label" x="${t.x}" y="${chart.vbH - 8}" text-anchor="${anchor}">${escapeHtml(t.label)}</text>`;
          })
          .join('');
        const userMarkerHtml = chart.hasUserMarker
          ? `<g class="ip-user-marker">` +
            `<line class="ip-user-line" x1="${chart.userX}" y1="${chart.userY}" x2="${chart.userX}" y2="${chart.baseY}" />` +
            `<circle class="ip-user-halo" cx="${chart.userX}" cy="${chart.userY}" r="7" />` +
            `<circle class="ip-user-dot" cx="${chart.userX}" cy="${chart.userY}" r="3.6" />` +
            `</g>`
          : '';

        chartSvg.innerHTML =
          `<defs>` +
          `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />` +
          `<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />` +
          `</linearGradient>` +
          `<clipPath id="${clipId}"><rect x="0" y="0" width="${chart.hasUserMarker ? chart.userX : 0}" height="${chart.vbH}" /></clipPath>` +
          `</defs>` +
          gridHtml +
          `<path class="ip-area-bg" d="${chart.areaPath}" />` +
          `<path class="ip-line-bg" d="${chart.linePath}" />` +
          `<g clip-path="url(#${clipId})">` +
          `<path class="ip-area-active" d="${chart.areaPath}" fill="url(#${gradId})" />` +
          `<path class="ip-line-active" d="${chart.linePath}" />` +
          `</g>` +
          `<line class="ip-ref-line is-median" x1="${chart.medianX}" y1="${chart.padT}" x2="${chart.medianX}" y2="${chart.baseY}" />` +
          `<text class="ip-ref-label is-median" x="${chart.medianX}" y="${chart.padT - 8}" text-anchor="middle">${escapeHtml(
            `P50 ${formatHkdWhole(chart.medianAnnual)}`
          )}</text>` +
          `<line class="ip-ref-line is-mean" x1="${chart.aehsX}" y1="${chart.padT + 14}" x2="${chart.aehsX}" y2="${chart.baseY}" />` +
          userMarkerHtml +
          `<line class="ip-axis-base" x1="${chart.padL}" y1="${chart.baseY}" x2="${chart.vbW - chart.padR}" y2="${chart.baseY}" />` +
          xTicksHtml;
      }

      // Render 6-column Milestones Table (P10-P99)
      if (milestonesBody) {
        const reachedList = res.milestones.filter(
          (m) => res.annualEquivalent >= m.annualEquivalent
        );
        const highestReached =
          reachedList.length > 0 ? reachedList[reachedList.length - 1].percentile : null;

        milestonesBody.innerHTML = res.milestones
          .map((m) => {
            const diff = Math.round(res.annualEquivalent - m.annualEquivalent);
            const reached = diff >= 0;
            const isCurrentTier = m.percentile === highestReached;
            const isMedian = m.percentile === 50;
            const rowClasses = [
              isCurrentTier ? 'is-current-tier' : '',
              isMedian ? 'is-median-row' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              `<tr class="${rowClasses}">` +
              `<td class="t-milestone"><span class="t-num t-strong">P${m.percentile}</span>` +
              (isMedian ? `<span class="m-note is-anchor">${escapeHtml(labels.anchorNoteTag)}</span>` : '') +
              `</td>` +
              `<td class="t-num t-muted">${escapeHtml(formatHkTopBand(100 - m.percentile, lang))}</td>` +
              `<td class="t-right t-num t-strong">${escapeHtml(formatHkdWhole(m.annualEquivalent))}</td>` +
              `<td class="t-right t-num t-muted">${escapeHtml(formatHkdWhole(m.monthly))}</td>` +
              `<td class="t-right t-num ${reached ? 'is-pos' : 'is-neg'}">${escapeHtml(formatSignedHkdWhole(diff))}</td>` +
              `<td class="t-right t-status ${reached ? 'is-pos' : 't-muted'}">${escapeHtml(
                reached ? labels.statusReached : labels.statusTarget
              )}</td>` +
              `</tr>`
            );
          })
          .join('');

        const activeRow = milestonesBody.querySelector('tr.is-current-tier');
        positionRowIndicator(tableInner, rowIndicator, activeRow, immediateIndicator);
      }
    }

    basisBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = normalizeHkIncomeCohort(btn.getAttribute('data-ip-basis'));
        if (next === state.cohort) return;
        state.cohort = next;
        render(true);
        syncUrl();
      });
    });

    salaryChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = Number(chip.getAttribute('data-hk-ip-chip'));
        if (!Number.isFinite(val)) return;
        state.salary = val;
        setFormattedInputValue(salaryInput, val);
        render(false);
        syncUrl();
      });
    });

    pctChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const p = Number(chip.getAttribute('data-ip-pct-chip'));
        if (!Number.isFinite(p)) return;
        const monthly = getHkIncomeForPercentile(p, { cohort: state.cohort });
        const annual = Math.round(monthly * 12);
        state.salary = annual;
        setFormattedInputValue(salaryInput, annual);
        render(false);
        syncUrl();
      });
    });

    render(true);
    bindResponsiveChartRedraw(chartSvg?.parentElement || chartSvg, () => render(true));
  });
}
