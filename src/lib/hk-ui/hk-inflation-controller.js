// src/lib/hk-ui/hk-inflation-controller.js
// Client controller for /hk/inflation (Tab A Purchasing Power & Tab B Nominal vs. Real Salary).
// Preserves zero-flash ?mode=wage hydration lock, swap animation, hover readout, and zero-NaN guards.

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
import {
  buildHkPurchasingPowerChartGeometry,
  buildHkRealWageChartGeometry,
  formatHkPeriodKey,
  getHkCpiMonthsForYear,
} from './hk-inflation-charts.js';
import {
  DEFAULT_HK_CURR_SALARY,
  DEFAULT_HK_FROM_MONTH,
  DEFAULT_HK_FROM_YEAR,
  DEFAULT_HK_INFLATION_AMOUNT,
  DEFAULT_HK_PAST_SALARY,
  DEFAULT_HK_TO_MONTH,
  DEFAULT_HK_TO_YEAR,
  formatHkMonthOptionLabel,
  formatHkRealWageGapNote,
  formatHkSignedPct,
  formatHkWhole,
  formatHkYearsSpan,
  getHkInflationLabels,
} from './hk-inflation-i18n.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildMonthOptionItems(values, lang) {
  return values.map((v) => ({
    value: String(v),
    label: formatHkMonthOptionLabel(lang, v),
  }));
}

export function initHkInflationCalculators() {
  document.querySelectorAll('[data-hk-inflation-root]').forEach((root) => {
    if (root.dataset.hkInfInit === '1') return;
    root.dataset.hkInfInit = '1';

    const lang = root.getAttribute('data-lang') || 'en';
    const labels = getHkInflationLabels(lang);
    const q = (sel) => root.querySelector(sel);
    const qa = (sel) => Array.from(root.querySelectorAll(sel));

    const tablist = q('[data-inf-tablist]');
    const tabBtns = qa('[data-inf-tab]');
    const panelPower = q('[data-inf-panel="power"]');
    const panelWage = q('[data-inf-panel="wage"]');

    // Tab A controls
    const ppAmountInput = q('[data-pp="amount"]');
    const ppSwapBtn = q('[data-pp="swap"]');
    const ppSvg = q('[data-pp="svg"]');
    const ppHoverReadout = q('[data-pp="hoverReadout"]');

    // Tab B controls
    const rwPastSalaryInput = q('[data-rw="pastSalary"]');
    const rwCurrSalaryInput = q('[data-rw="currSalary"]');
    const rwSvg = q('[data-rw="svg"]');
    const rwActualLegendDot = q('[data-rw="actualLegendDot"]');

    const state = {
      activeTab: 'power',
      series: 'composite',
      ppAmount: DEFAULT_HK_INFLATION_AMOUNT,
      ppFromYear: DEFAULT_HK_FROM_YEAR,
      ppFromMonth: DEFAULT_HK_FROM_MONTH,
      ppToYear: DEFAULT_HK_TO_YEAR,
      ppToMonth: DEFAULT_HK_TO_MONTH,
      rwPastSalary: DEFAULT_HK_PAST_SALARY,
      rwCurrSalary: DEFAULT_HK_CURR_SALARY,
      rwPastYear: DEFAULT_HK_FROM_YEAR,
      rwPastMonth: DEFAULT_HK_FROM_MONTH,
      rwCurrYear: DEFAULT_HK_TO_YEAR,
      rwCurrMonth: DEFAULT_HK_TO_MONTH,
    };

    if (ppAmountInput) {
      attachCurrencyInputFormatting(ppAmountInput);
      ppAmountInput.addEventListener('input', () => {
        state.ppAmount = Math.min(1_000_000_000, Math.max(0, parseFormattedNumber(ppAmountInput.value)));
        renderPower();
      });
    }

    if (rwPastSalaryInput) {
      attachCurrencyInputFormatting(rwPastSalaryInput);
      rwPastSalaryInput.addEventListener('input', () => {
        state.rwPastSalary = Math.min(1_000_000_000, Math.max(0, parseFormattedNumber(rwPastSalaryInput.value)));
        renderWage();
      });
    }

    if (rwCurrSalaryInput) {
      attachCurrencyInputFormatting(rwCurrSalaryInput);
      rwCurrSalaryInput.addEventListener('input', () => {
        state.rwCurrSalary = Math.min(1_000_000_000, Math.max(0, parseFormattedNumber(rwCurrSalaryInput.value)));
        renderWage();
      });
    }

    // Parse URL params (mode, salary)
    try {
      const params = new URLSearchParams(window.location.search);
      const qMode = params.get('mode');
      if (qMode === 'wage') state.activeTab = 'wage';
      const qSalary = Number(params.get('salary'));
      if (Number.isFinite(qSalary) && qSalary > 0) {
        const rounded = Math.round(qSalary);
        state.ppAmount = rounded;
        state.rwCurrSalary = rounded;
        state.rwPastSalary = Math.round(rounded * 0.85);
        setFormattedInputValue(ppAmountInput, state.ppAmount);
        setFormattedInputValue(rwCurrSalaryInput, state.rwCurrSalary);
        setFormattedInputValue(rwPastSalaryInput, state.rwPastSalary);
      }
    } catch {}

    function setActiveTab(tab, syncQuery = true) {
      state.activeTab = tab === 'wage' ? 'wage' : 'power';
      const isWage = state.activeTab === 'wage';
      if (tablist) tablist.setAttribute('data-active-index', isWage ? '1' : '0');
      tabBtns.forEach((btn) => {
        const active = btn.getAttribute('data-inf-tab') === state.activeTab;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (panelPower) panelPower.hidden = isWage;
      if (panelWage) panelWage.hidden = !isWage;
      document.documentElement.setAttribute('data-inflation-mode', state.activeTab);

      if (syncQuery) {
        try {
          const url = new URL(window.location.href);
          if (isWage) url.searchParams.set('mode', 'wage');
          else url.searchParams.delete('mode');
          window.history.replaceState({}, '', url.toString());
        } catch {}
      }
    }

    let latestPowerChart = null;

    function renderPower() {
      const fromKey = formatHkPeriodKey(state.ppFromYear, state.ppFromMonth);
      const toKey = formatHkPeriodKey(state.ppToYear, state.ppToMonth);
      const chart = buildHkPurchasingPowerChartGeometry({
        amount: state.ppAmount,
        startPeriod: fromKey,
        endPeriod: toKey,
        series: state.series,
        compact: isCompactChartViewport(),
      });
      latestPowerChart = chart;
      const res = chart.result;

      const setOut = (k, val) => {
        const el = q(`[data-inf-out="${k}"]`);
        if (el) el.textContent = val;
      };

      setOut('ppEquivalent', formatHkWhole(res.adjustedAmount));
      setOut('ppCumulative', formatHkSignedPct(res.cumulativeInflationPercent, 2));
      setOut('ppCagr', `${formatHkSignedPct(res.annualizedInflationPercent, 2)} ${labels.ppPerYear}`);
      setOut('ppSpan', formatHkYearsSpan(lang, res.spanYears));
      setOut('ppFromLabel', `${labels.ppCpiFrom} (${res.start.key})`);
      setOut('ppFromCpi', res.start.cpi.toFixed(1));
      setOut('ppToLabel', `${labels.ppCpiTo} (${res.end.key})`);
      setOut('ppToCpi', res.end.cpi.toFixed(1));
      setOut('ppRatio', `×${res.multiplier.toFixed(4)}`);

      if (ppHoverReadout) ppHoverReadout.textContent = labels.ppChartHoverHint;

      if (ppSvg) {
        const gradId = `hk-inf-pp-${lang}`;
        ppSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
        const gridHtml = chart.yTicks
          .map(
            (t) =>
              `<g><line class="inf-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
              `<text class="inf-axis-label" x="${chart.padL - 8}" y="${t.y + 3.5}" text-anchor="end">${escapeHtml(t.label)}</text></g>`
          )
          .join('');
        const xTicksHtml = chart.xTicks
          .map(
            (t) =>
              `<text class="inf-axis-label" x="${t.x}" y="${chart.vbH - 7}" text-anchor="${t.anchor}">${escapeHtml(t.label)}</text>`
          )
          .join('');

        ppSvg.innerHTML =
          `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="var(--warn)" stop-opacity="0.22" />` +
          `<stop offset="100%" stop-color="var(--warn)" stop-opacity="0.01" />` +
          `</linearGradient></defs>` +
          gridHtml +
          `<line class="inf-baseline" x1="${chart.padL}" y1="${chart.baselineY}" x2="${chart.vbW - chart.padR}" y2="${chart.baselineY}" />` +
          (chart.areaPath ? `<path class="inf-area" d="${chart.areaPath}" fill="url(#${gradId})" />` : '') +
          `<path class="inf-line" d="${chart.linePath}" />` +
          `<circle class="inf-start-dot" cx="${chart.first.x}" cy="${chart.first.y}" r="3.2" />` +
          `<text class="inf-point-label is-start" x="${chart.first.x + 4}" y="${Math.max(15, chart.first.y - 10)}" text-anchor="start">${escapeHtml(chart.first.formatted)}</text>` +
          `<circle class="inf-dot-halo" cx="${chart.last.x}" cy="${chart.last.y}" r="6.5" />` +
          `<circle class="inf-dot" cx="${chart.last.x}" cy="${chart.last.y}" r="3.6" />` +
          `<text class="inf-point-label is-end" x="${chart.last.x}" y="${Math.max(15, chart.last.y - 11)}" text-anchor="end">${escapeHtml(chart.last.formatted)}</text>` +
          `<g data-pp-hover-group style="display:none;"><line class="inf-hover-line" data-pp-hline y1="${chart.padT}" y2="${chart.baseY}" /><circle class="inf-hover-dot" data-pp-hdot r="4" /></g>` +
          xTicksHtml;
      }
    }

    function renderWage() {
      const startKey = formatHkPeriodKey(state.rwPastYear, state.rwPastMonth);
      const endKey = formatHkPeriodKey(state.rwCurrYear, state.rwCurrMonth);
      const chart = buildHkRealWageChartGeometry({
        startSalary: state.rwPastSalary,
        endSalary: state.rwCurrSalary,
        startPeriod: startKey,
        endPeriod: endKey,
        series: state.series,
        compact: isCompactChartViewport(),
      });
      const res = chart.result;
      const accent = res.status === 'behind' ? 'var(--danger)' : 'var(--accent)';

      const rwRealPctEl = q('[data-inf-out="rwRealPct"]');
      if (rwRealPctEl) {
        rwRealPctEl.textContent = formatHkSignedPct(res.realChangePercent, 2);
        rwRealPctEl.classList.toggle('is-ahead', res.status === 'ahead');
        rwRealPctEl.classList.toggle('is-behind', res.status === 'behind');
      }
      const setOut = (k, val) => {
        const el = q(`[data-inf-out="${k}"]`);
        if (el) el.textContent = val;
      };
      setOut('rwNominal', formatHkSignedPct(res.nominalChangePercent, 2));
      setOut('rwInflation', formatHkSignedPct(res.cumulativeInflationPercent, 2));
      setOut('rwPastDollars', formatHkWhole(res.realEndSalaryInStartDollars));
      setOut('rwBreakEven', formatHkWhole(res.requiredEndSalaryToKeepUp));
      setOut('rwBreakEvenNote', formatHkRealWageGapNote(lang, res));
      if (rwActualLegendDot) rwActualLegendDot.style.background = accent;

      if (rwSvg) {
        const gradId = `hk-inf-rw-${lang}`;
        rwSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
        const gridHtml = chart.yTicks
          .map(
            (t) =>
              `<g><line class="inf-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
              `<text class="inf-axis-label" x="${chart.padL - 8}" y="${t.y + 3.5}" text-anchor="end">${escapeHtml(t.label)}</text></g>`
          )
          .join('');
        const xTicksHtml = chart.xTicks
          .map(
            (t) =>
              `<text class="inf-axis-label" x="${t.x}" y="${chart.vbH - 7}" text-anchor="${t.anchor}">${escapeHtml(t.label)}</text>`
          )
          .join('');

        rwSvg.innerHTML =
          `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="${accent}" stop-opacity="0.20" />` +
          `<stop offset="100%" stop-color="${accent}" stop-opacity="0.04" />` +
          `</linearGradient></defs>` +
          gridHtml +
          (chart.diffAreaPath ? `<path d="${chart.diffAreaPath}" fill="url(#${gradId})" />` : '') +
          `<path class="rw-line-breakeven" d="${chart.breakEvenLinePath}" />` +
          `<path class="rw-line-actual" d="${chart.actualLinePath}" style="stroke:${accent};" />` +
          `<circle class="inf-start-dot" cx="${chart.first.x}" cy="${chart.first.yActual}" r="3.2" />` +
          `<circle class="rw-dot-breakeven" cx="${chart.last.x}" cy="${chart.last.yBreakEven}" r="3.4" />` +
          `<circle cx="${chart.last.x}" cy="${chart.last.yActual}" r="6.5" fill="${accent}" fill-opacity="0.22" />` +
          `<circle cx="${chart.last.x}" cy="${chart.last.yActual}" r="3.6" fill="${accent}" stroke="var(--surface)" stroke-width="1.6" />` +
          xTicksHtml;
      }
    }

    // Hover interaction for Tab A SVG
    if (ppSvg) {
      ppSvg.addEventListener('pointermove', (e) => {
        if (!latestPowerChart || !latestPowerChart.points.length) return;
        const rect = ppSvg.getBoundingClientRect();
        if (rect.width <= 0) return;
        const svgX = ((e.clientX - rect.left) / rect.width) * latestPowerChart.vbW;
        let nearest = latestPowerChart.points[0];
        let bestDist = Infinity;
        for (const pt of latestPowerChart.points) {
          const d = Math.abs(pt.x - svgX);
          if (d < bestDist) {
            bestDist = d;
            nearest = pt;
          }
        }
        if (ppHoverReadout) {
          ppHoverReadout.textContent = `${nearest.label}: ${formatHkWhole(nearest.value)} (CPI ${nearest.cpi.toFixed(1)})`;
        }
        const g = ppSvg.querySelector('[data-pp-hover-group]');
        const hl = ppSvg.querySelector('[data-pp-hline]');
        const hd = ppSvg.querySelector('[data-pp-hdot]');
        if (g && hl && hd) {
          g.style.display = '';
          hl.setAttribute('x1', nearest.x);
          hl.setAttribute('x2', nearest.x);
          hd.setAttribute('cx', nearest.x);
          hd.setAttribute('cy', nearest.y);
        }
      });
      ppSvg.addEventListener('pointerleave', () => {
        if (ppHoverReadout) ppHoverReadout.textContent = labels.ppChartHoverHint;
        const g = ppSvg.querySelector('[data-pp-hover-group]');
        if (g) g.style.display = 'none';
      });
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setActiveTab(btn.getAttribute('data-inf-tab'));
      });
    });

    const allDropdowns = [];
    const closeOtherDropdowns = (except) => {
      allDropdowns.forEach((dd) => {
        if (dd !== except && dd.isOpen()) dd.close();
      });
    };

    function onSeriesChange(nextSeries) {
      state.series = nextSeries || 'composite';
      ddPpSeries.setValue(state.series);
      ddRwSeries.setValue(state.series);
      renderPower();
      renderWage();
    }

    const ddPpSeries = createAnimatedDropdown(panelPower?.querySelector('[data-pg-dropdown="series"]'), {
      onOpen: () => closeOtherDropdowns(ddPpSeries),
      onChange: (val) => onSeriesChange(val),
    });
    const ddRwSeries = createAnimatedDropdown(panelWage?.querySelector('[data-pg-dropdown="series"]'), {
      onOpen: () => closeOtherDropdowns(ddRwSeries),
      onChange: (val) => onSeriesChange(val),
    });

    const ddPpFromMonth = createAnimatedDropdown(panelPower?.querySelector('[data-pg-dropdown="fromMonth"]'), {
      onOpen: () => closeOtherDropdowns(ddPpFromMonth),
      onChange: (val) => {
        state.ppFromMonth = val;
        renderPower();
      },
    });
    const ddPpFromYear = createAnimatedDropdown(panelPower?.querySelector('[data-pg-dropdown="fromYear"]'), {
      onOpen: () => closeOtherDropdowns(ddPpFromYear),
      onChange: (val) => {
        state.ppFromYear = Number(val);
        const validMonths = getHkCpiMonthsForYear(state.ppFromYear, state.series);
        state.ppFromMonth = ddPpFromMonth.setOptions(buildMonthOptionItems(validMonths, lang), state.ppFromMonth);
        renderPower();
      },
    });

    const ddPpToMonth = createAnimatedDropdown(panelPower?.querySelector('[data-pg-dropdown="toMonth"]'), {
      onOpen: () => closeOtherDropdowns(ddPpToMonth),
      onChange: (val) => {
        state.ppToMonth = val;
        renderPower();
      },
    });
    const ddPpToYear = createAnimatedDropdown(panelPower?.querySelector('[data-pg-dropdown="toYear"]'), {
      onOpen: () => closeOtherDropdowns(ddPpToYear),
      onChange: (val) => {
        state.ppToYear = Number(val);
        const validMonths = getHkCpiMonthsForYear(state.ppToYear, state.series);
        state.ppToMonth = ddPpToMonth.setOptions(buildMonthOptionItems(validMonths, lang), state.ppToMonth);
        renderPower();
      },
    });

    const ddRwPastMonth = createAnimatedDropdown(panelWage?.querySelector('[data-pg-dropdown="pastMonth"]'), {
      onOpen: () => closeOtherDropdowns(ddRwPastMonth),
      onChange: (val) => {
        state.rwPastMonth = val;
        renderWage();
      },
    });
    const ddRwPastYear = createAnimatedDropdown(panelWage?.querySelector('[data-pg-dropdown="pastYear"]'), {
      onOpen: () => closeOtherDropdowns(ddRwPastYear),
      onChange: (val) => {
        state.rwPastYear = Number(val);
        const validMonths = getHkCpiMonthsForYear(state.rwPastYear, state.series);
        state.rwPastMonth = ddRwPastMonth.setOptions(buildMonthOptionItems(validMonths, lang), state.rwPastMonth);
        renderWage();
      },
    });

    const ddRwCurrMonth = createAnimatedDropdown(panelWage?.querySelector('[data-pg-dropdown="currMonth"]'), {
      onOpen: () => closeOtherDropdowns(ddRwCurrMonth),
      onChange: (val) => {
        state.rwCurrMonth = val;
        renderWage();
      },
    });
    const ddRwCurrYear = createAnimatedDropdown(panelWage?.querySelector('[data-pg-dropdown="currYear"]'), {
      onOpen: () => closeOtherDropdowns(ddRwCurrYear),
      onChange: (val) => {
        state.rwCurrYear = Number(val);
        const validMonths = getHkCpiMonthsForYear(state.rwCurrYear, state.series);
        state.rwCurrMonth = ddRwCurrMonth.setOptions(buildMonthOptionItems(validMonths, lang), state.rwCurrMonth);
        renderWage();
      },
    });

    allDropdowns.push(
      ddPpSeries,
      ddRwSeries,
      ddPpFromYear,
      ddPpFromMonth,
      ddPpToYear,
      ddPpToMonth,
      ddRwPastYear,
      ddRwPastMonth,
      ddRwCurrYear,
      ddRwCurrMonth
    );
    bindDropdownOutsideClose(allDropdowns);

    // Swap button
    if (ppSwapBtn) {
      ppSwapBtn.addEventListener('click', () => {
        ppSwapBtn.classList.toggle('is-flipped');
        const tmpY = state.ppFromYear;
        const tmpM = state.ppFromMonth;
        state.ppFromYear = state.ppToYear;
        state.ppFromMonth = state.ppToMonth;
        state.ppToYear = tmpY;
        state.ppToMonth = tmpM;
        ddPpFromYear.setValue(state.ppFromYear);
        state.ppFromMonth = ddPpFromMonth.setOptions(
          buildMonthOptionItems(getHkCpiMonthsForYear(state.ppFromYear, state.series), lang),
          state.ppFromMonth
        );
        ddPpToYear.setValue(state.ppToYear);
        state.ppToMonth = ddPpToMonth.setOptions(
          buildMonthOptionItems(getHkCpiMonthsForYear(state.ppToYear, state.series), lang),
          state.ppToMonth
        );
        renderPower();
      });
    }

    // Tab A chips
    qa('[data-pp-amount-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-pp-amount-chip'));
        if (!Number.isFinite(val)) return;
        state.ppAmount = val;
        setFormattedInputValue(ppAmountInput, val);
        renderPower();
      });
    });

    qa('[data-pp-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [fy, fm, ty, tm] = String(btn.getAttribute('data-pp-preset') || '').split(':');
        if (!fy || !ty) return;
        state.ppFromYear = Number(fy);
        state.ppFromMonth = fm || 'annual';
        state.ppToYear = Number(ty);
        state.ppToMonth = tm || 'annual';
        ddPpFromYear.setValue(state.ppFromYear);
        state.ppFromMonth = ddPpFromMonth.setOptions(
          buildMonthOptionItems(getHkCpiMonthsForYear(state.ppFromYear, state.series), lang),
          state.ppFromMonth
        );
        ddPpToYear.setValue(state.ppToYear);
        state.ppToMonth = ddPpToMonth.setOptions(
          buildMonthOptionItems(getHkCpiMonthsForYear(state.ppToYear, state.series), lang),
          state.ppToMonth
        );
        renderPower();
      });
    });

    // Tab B presets (3y, 5y, 10y back from latest month 2026-11)
    qa('[data-rw-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const yrs = Number(btn.getAttribute('data-rw-preset'));
        if (!Number.isFinite(yrs)) return;
        state.rwCurrYear = DEFAULT_HK_TO_YEAR;
        state.rwCurrMonth = DEFAULT_HK_TO_MONTH;
        state.rwPastYear = DEFAULT_HK_TO_YEAR - yrs;
        state.rwPastMonth = DEFAULT_HK_TO_MONTH;
        ddRwPastYear.setValue(state.rwPastYear);
        state.rwPastMonth = ddRwPastMonth.setOptions(
          buildMonthOptionItems(getHkCpiMonthsForYear(state.rwPastYear, state.series), lang),
          state.rwPastMonth
        );
        ddRwCurrYear.setValue(state.rwCurrYear);
        state.rwCurrMonth = ddRwCurrMonth.setOptions(
          buildMonthOptionItems(getHkCpiMonthsForYear(state.rwCurrYear, state.series), lang),
          state.rwCurrMonth
        );
        renderWage();
      });
    });

    setActiveTab(state.activeTab, false);
    renderPower();
    renderWage();
    bindResponsiveChartRedraw([ppSvg?.parentElement || ppSvg, rwSvg?.parentElement || rwSvg], () => {
      renderPower();
      renderWage();
    });

    // Release hydration lock on next frame so subsequent user tab switches animate smoothly
    requestAnimationFrame(() => {
      document.documentElement.removeAttribute('data-inflation-hydrating');
      root.removeAttribute('data-inflation-hydrating');
    });
  });
}
