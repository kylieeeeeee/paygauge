// src/lib/tw-ui/tw-inflation-controller.js
// Client-side controller for the standalone /tw/inflation calculator.
// Handles Purchasing Power conversion, Real Wage Check, URL ?salary= / ?amount= hydration,
// animated custom Popover dropdowns, pure SVG chart rendering, and live 9-locale switching.

import { TW_CPI_METADATA, TW_CPI_MONTHLY } from '../tw/tw-cpi.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import { normalizeLocale } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import {
  buildTwPurchasingPowerChartGeometry,
  buildTwRealWageChartGeometry,
} from './tw-inflation-charts.js';
import {
  formatSignedPct,
  formatTwMonthOptionLabel,
  formatTwPeriodDisplay,
  formatTwRealWageGapNote,
  formatTwYearsSpan,
  formatTwdExact,
  formatTwdWhole,
  getTwInflationPageLabels,
} from './tw-inflation-i18n.js';

let gradSeq = 0;

const CHECK_ICON_SVG =
  `<svg class="pg-dd-check" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">` +
  `<path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />` +
  `</svg>`;

function getAvailableMonthsForYear(year) {
  const y = Number(year);
  const options = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    if (TW_CPI_MONTHLY[`${y}-${mm}`] !== undefined) {
      options.push(String(m));
    }
  }
  if (y >= TW_CPI_METADATA.firstFullYear && y <= TW_CPI_METADATA.latestFullYear) {
    options.push('annual');
  }
  return options;
}

function buildPeriodSpec(year, monthVal) {
  if (monthVal === 'annual') {
    return Number(year);
  }
  const mm = String(monthVal).padStart(2, '0');
  return `${year}-${mm}`;
}

function createAnimatedDropdown(wrapperEl, { onOpen, onChange }) {
  const input = wrapperEl?.querySelector('input[type="hidden"]');
  const trigger = wrapperEl?.querySelector('[data-pg-trigger]');
  const textEl = wrapperEl?.querySelector('[data-pg-text]');
  const menu = wrapperEl?.querySelector('[data-pg-menu]');

  if (!wrapperEl || !input || !trigger || !menu) {
    return {
      getValue: () => '',
      setValue() {},
      setOptions() {},
      close() {},
      isOpen: () => false,
    };
  }

  function getOptionButtons() {
    return [...menu.querySelectorAll('[data-pg-option]')];
  }

  function setOpen(nextOpen) {
    wrapperEl.classList.toggle('is-open', nextOpen);
    trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (nextOpen) {
      onOpen?.();
      const activeBtn = menu.querySelector('.pg-dd-option.active');
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function selectValue(nextVal, { emit = true } = {}) {
    const valStr = String(nextVal);
    const changed = input.value !== valStr;
    input.value = valStr;

    let matchedLabel = valStr;
    getOptionButtons().forEach((btn) => {
      const isMatch = btn.getAttribute('data-pg-option') === valStr;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      if (isMatch) {
        matchedLabel = btn.querySelector('span')?.textContent ?? valStr;
      }
    });
    if (textEl) textEl.textContent = matchedLabel;
    if (emit && changed) {
      onChange?.(valStr);
    }
  }

  function setOptions(items, preferredValue) {
    const current = preferredValue !== undefined ? String(preferredValue) : input.value;
    const availableValues = items.map((it) => String(it.value));
    const nextVal = availableValues.includes(current)
      ? current
      : availableValues.includes('11')
        ? '11'
        : availableValues[availableValues.length - 1] ?? '';

    menu.innerHTML = items
      .map((it) => {
        const valStr = String(it.value);
        const active = valStr === nextVal;
        return (
          `<li role="presentation">` +
          `<button type="button" role="option" class="pg-dd-option${active ? ' active' : ''}" ` +
          `data-pg-option="${valStr}" aria-selected="${active ? 'true' : 'false'}">` +
          `<span>${it.label}</span>${CHECK_ICON_SVG}</button></li>`
        );
      })
      .join('');

    selectValue(nextVal, { emit: false });
    return nextVal;
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !wrapperEl.classList.contains('is-open');
    setOpen(willOpen);
  });

  menu.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pg-option]');
    if (!btn) return;
    const val = btn.getAttribute('data-pg-option');
    setOpen(false);
    if (val !== null) {
      selectValue(val, { emit: true });
    }
    trigger.focus();
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const opts = getOptionButtons();
      const curIdx = opts.findIndex((o) => o.getAttribute('data-pg-option') === input.value);
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (curIdx + delta + opts.length) % opts.length;
      opts[nextIdx]?.focus();
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  });

  menu.addEventListener('keydown', (e) => {
    const opts = getOptionButtons();
    const focusedIdx = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      opts[(focusedIdx + 1) % opts.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(focusedIdx - 1 + opts.length) % opts.length]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      trigger.focus();
    }
  });

  return {
    getValue: () => input.value,
    setValue: (val) => selectValue(val, { emit: false }),
    setOptions,
    close: () => setOpen(false),
    isOpen: () => wrapperEl.classList.contains('is-open'),
    wrapperEl,
  };
}

function renderPurchasingPowerSvg(svgEl, chart, gradId) {
  if (!svgEl) return;

  const yGrid = chart.yTicks
    .map(
      (t) =>
        `<g>` +
        `<line class="inf-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
        `<text class="inf-axis-label" x="${chart.padL - 8}" y="${t.y + 3.5}" text-anchor="end">${t.label}</text>` +
        `</g>`
    )
    .join('');

  const xLabels = chart.xTicks
    .map(
      (t) =>
        `<text class="inf-axis-label" x="${t.x}" y="${chart.vbH - 7}" text-anchor="${t.anchor}">${t.label}</text>`
    )
    .join('');

  const startLabelY = Math.max(15, chart.first.y - 10);
  const endLabelY = Math.max(15, chart.last.y - 11);
  const showStartLabel = chart.points.length > 1;

  svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
  svgEl.innerHTML =
    `<defs>` +
    `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="var(--warn)" stop-opacity="0.22" />` +
    `<stop offset="100%" stop-color="var(--warn)" stop-opacity="0.01" />` +
    `</linearGradient>` +
    `</defs>` +
    yGrid +
    `<line class="inf-baseline" x1="${chart.padL}" y1="${chart.baselineY}" x2="${chart.vbW - chart.padR}" y2="${chart.baselineY}" />` +
    (chart.areaPath ? `<path class="inf-area" d="${chart.areaPath}" fill="url(#${gradId})" />` : '') +
    `<path class="inf-line" d="${chart.linePath}" />` +
    `<g data-hover-layer style="display:none;">` +
    `<line class="inf-hover-line" data-hover-line x1="0" y1="${chart.padT}" x2="0" y2="${chart.baseY}" />` +
    `<circle class="inf-hover-dot" data-hover-dot cx="0" cy="0" r="4" />` +
    `</g>` +
    (showStartLabel
      ? `<circle class="inf-start-dot" cx="${chart.first.x}" cy="${chart.first.y}" r="3.2" />` +
        `<text class="inf-point-label is-start" x="${chart.first.x + 4}" y="${startLabelY}" text-anchor="start">${chart.first.formatted}</text>`
      : '') +
    `<circle class="inf-dot-halo" cx="${chart.last.x}" cy="${chart.last.y}" r="6.5" />` +
    `<circle class="inf-dot" cx="${chart.last.x}" cy="${chart.last.y}" r="3.6" />` +
    `<text class="inf-point-label is-end" x="${chart.last.x}" y="${endLabelY}" text-anchor="end">${chart.last.formatted}</text>` +
    xLabels;
}

function renderRealWageSvg(svgEl, chart, gradId) {
  if (!svgEl) return;

  const isAhead = chart.result.status !== 'behind';
  const accentVar = isAhead ? 'var(--accent)' : 'var(--danger)';

  const yGrid = chart.yTicks
    .map(
      (t) =>
        `<g>` +
        `<line class="inf-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
        `<text class="inf-axis-label" x="${chart.padL - 8}" y="${t.y + 3.5}" text-anchor="end">${t.label}</text>` +
        `</g>`
    )
    .join('');

  const xLabels = chart.xTicks
    .map(
      (t) =>
        `<text class="inf-axis-label" x="${t.x}" y="${chart.vbH - 7}" text-anchor="${t.anchor}">${t.label}</text>`
    )
    .join('');

  let actualLabelY = chart.last.yActual - 10;
  let breakEvenLabelY = chart.last.yBreakEven + 15;
  if (chart.last.yActual > chart.last.yBreakEven) {
    breakEvenLabelY = Math.max(15, chart.last.yBreakEven - 10);
    actualLabelY = Math.min(chart.baseY - 4, chart.last.yActual + 15);
  } else {
    actualLabelY = Math.max(15, chart.last.yActual - 10);
    breakEvenLabelY = Math.min(chart.baseY - 4, chart.last.yBreakEven + 15);
  }
  if (Math.abs(actualLabelY - breakEvenLabelY) < 15) {
    if (actualLabelY <= breakEvenLabelY) {
      actualLabelY = Math.max(14, breakEvenLabelY - 16);
    } else {
      actualLabelY = Math.min(chart.baseY - 4, breakEvenLabelY + 16);
    }
  }

  svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
  svgEl.innerHTML =
    `<defs>` +
    `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="${accentVar}" stop-opacity="0.20" />` +
    `<stop offset="100%" stop-color="${accentVar}" stop-opacity="0.04" />` +
    `</linearGradient>` +
    `</defs>` +
    yGrid +
    (chart.diffAreaPath ? `<path d="${chart.diffAreaPath}" fill="url(#${gradId})" />` : '') +
    `<path class="rw-line-breakeven" d="${chart.breakEvenLinePath}" />` +
    `<path class="rw-line-actual" d="${chart.actualLinePath}" style="stroke:${accentVar};" />` +
    `<circle class="inf-start-dot" cx="${chart.first.x}" cy="${chart.first.yActual}" r="3.2" />` +
    `<circle class="rw-dot-breakeven" cx="${chart.last.x}" cy="${chart.last.yBreakEven}" r="3.4" />` +
    `<circle cx="${chart.last.x}" cy="${chart.last.yActual}" r="6.5" fill="${accentVar}" fill-opacity="0.22" />` +
    `<circle cx="${chart.last.x}" cy="${chart.last.yActual}" r="3.6" fill="${accentVar}" stroke="var(--surface)" stroke-width="1.6" />` +
    `<text class="inf-point-label" x="${chart.last.x - 2}" y="${breakEvenLabelY}" text-anchor="end" fill="var(--warn)">${formatTwdWhole(chart.result.breakEvenSalary)}</text>` +
    `<text class="inf-point-label" x="${chart.last.x - 2}" y="${actualLabelY}" text-anchor="end" fill="${accentVar}">${formatTwdWhole(chart.result.currentSalary)}</text>` +
    xLabels;
}

function initTwInflationTool(root) {
  if (root.dataset.twInfInitialized === 'true') return;
  root.dataset.twInfInitialized = 'true';

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let activeTab = 'power';
  let lastPowerChart = null;

  const ppGradId = `tw-inf-pp-grad-${++gradSeq}`;
  const rwGradId = `tw-inf-rw-grad-${++gradSeq}`;

  const tabBtns = [...root.querySelectorAll('[data-inf-tab]')];
  const tabPanels = [...root.querySelectorAll('[data-inf-panel]')];

  const ppAmount = root.querySelector('[data-pp="amount"]');
  const ppSwapBtn = root.querySelector('[data-pp="swap"]');
  const ppSvg = root.querySelector('[data-pp="svg"]');
  const ppHoverReadout = root.querySelector('[data-pp="hoverReadout"]');

  const rwPastSalary = root.querySelector('[data-rw="pastSalary"]');
  const rwCurrSalary = root.querySelector('[data-rw="currSalary"]');
  const rwSvg = root.querySelector('[data-rw="svg"]');

  attachCurrencyInputFormatting(ppAmount);
  attachCurrencyInputFormatting(rwPastSalary);
  attachCurrencyInputFormatting(rwCurrSalary);

  const allDropdowns = [];
  function closeOtherDropdowns(except) {
    allDropdowns.forEach((dd) => {
      if (dd !== except && dd.isOpen()) dd.close();
    });
  }

  function syncMonthDropdown(ddMonth, yearVal, preferredM) {
    const available = getAvailableMonthsForYear(yearVal);
    const items = available.map((val) => ({
      value: val,
      label: formatTwMonthOptionLabel(lang, val === 'annual' ? 'annual' : Number(val)),
    }));
    return ddMonth.setOptions(items, preferredM);
  }

  const ddFromYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="fromYear"]'), {
    onOpen: () => closeOtherDropdowns(ddFromYear),
    onChange: (y) => {
      syncMonthDropdown(ddFromMonth, y);
      updatePurchasingPower();
    },
  });
  const ddFromMonth = createAnimatedDropdown(
    root.querySelector('[data-pg-dropdown="fromMonth"]'),
    {
      onOpen: () => closeOtherDropdowns(ddFromMonth),
      onChange: () => updatePurchasingPower(),
    }
  );
  const ddToYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="toYear"]'), {
    onOpen: () => closeOtherDropdowns(ddToYear),
    onChange: (y) => {
      syncMonthDropdown(ddToMonth, y);
      updatePurchasingPower();
    },
  });
  const ddToMonth = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="toMonth"]'), {
    onOpen: () => closeOtherDropdowns(ddToMonth),
    onChange: () => updatePurchasingPower(),
  });

  const ddPastYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="pastYear"]'), {
    onOpen: () => closeOtherDropdowns(ddPastYear),
    onChange: (y) => {
      syncMonthDropdown(ddPastMonth, y);
      updateRealWage();
    },
  });
  const ddPastMonth = createAnimatedDropdown(
    root.querySelector('[data-pg-dropdown="pastMonth"]'),
    {
      onOpen: () => closeOtherDropdowns(ddPastMonth),
      onChange: () => updateRealWage(),
    }
  );
  const ddCurrYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="currYear"]'), {
    onOpen: () => closeOtherDropdowns(ddCurrYear),
    onChange: (y) => {
      syncMonthDropdown(ddCurrMonth, y);
      updateRealWage();
    },
  });
  const ddCurrMonth = createAnimatedDropdown(
    root.querySelector('[data-pg-dropdown="currMonth"]'),
    {
      onOpen: () => closeOtherDropdowns(ddCurrMonth),
      onChange: () => updateRealWage(),
    }
  );

  allDropdowns.push(
    ddFromYear,
    ddFromMonth,
    ddToYear,
    ddToMonth,
    ddPastYear,
    ddPastMonth,
    ddCurrYear,
    ddCurrMonth
  );

  document.addEventListener('click', (e) => {
    allDropdowns.forEach((dd) => {
      if (dd.isOpen() && dd.wrapperEl && !dd.wrapperEl.contains(e.target)) {
        dd.close();
      }
    });
  });

  const setOut = (key, val) => {
    const el = root.querySelector(`[data-inf-out="${key}"]`);
    if (el) el.textContent = val;
  };

  const tabList = root.querySelector('[data-inf-tablist]');

  function switchTab(nextTab, { syncUrl = true } = {}) {
    if (nextTab !== 'power' && nextTab !== 'wage') return;
    closeOtherDropdowns(null);
    activeTab = nextTab;
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-inflation-mode');
    }
    if (tabList) {
      tabList.setAttribute('data-active-index', activeTab === 'wage' ? '1' : '0');
    }
    tabBtns.forEach((btn) => {
      const isActive = btn.getAttribute('data-inf-tab') === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    tabPanels.forEach((panel) => {
      const isActive = panel.getAttribute('data-inf-panel') === activeTab;
      panel.hidden = !isActive;
    });
    if (syncUrl && typeof window !== 'undefined' && window.history?.replaceState) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('tab');
        if (activeTab === 'wage') {
          url.searchParams.set('mode', 'wage');
        } else {
          url.searchParams.delete('mode');
        }
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      } catch {}
    }
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawSalary = params.get('salary') ?? params.get('amount');
      const salaryParam = Number(rawSalary);
      if (Number.isFinite(salaryParam) && salaryParam > 0) {
        const cleanSalary = Math.round(salaryParam);
        if (ppAmount) setFormattedInputValue(ppAmount, cleanSalary);
        if (rwCurrSalary) setFormattedInputValue(rwCurrSalary, cleanSalary);
        if (rwPastSalary) {
          const pastParam = Number(params.get('pastSalary'));
          if (Number.isFinite(pastParam) && pastParam > 0) {
            setFormattedInputValue(rwPastSalary, Math.round(pastParam));
          } else {
            const suggestedPast =
              cleanSalary >= 10000
                ? Math.max(1000, Math.round((cleanSalary * 0.85) / 1000) * 1000)
                : Math.max(1, Math.round(cleanSalary * 0.85));
            setFormattedInputValue(rwPastSalary, suggestedPast);
          }
        }
      }
      const modeParam = params.get('mode') ?? params.get('tab');
      if (modeParam === 'wage' || modeParam === 'power') {
        switchTab(modeParam, { syncUrl: params.has('tab') });
      }
    } catch {
      // Ignore malformed URL params
    }
  }

  const touchQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(hover: none), (pointer: coarse)')
      : null;

  function getInspectHint(labelsObj = getTwInflationPageLabels(lang)) {
    return touchQuery?.matches ? labelsObj.ppChartTouchHint : labelsObj.ppChartHoverHint;
  }

  function updatePurchasingPower() {
    const labels = getTwInflationPageLabels(lang);
    const amount = Math.max(0, parseFormattedNumber(ppAmount?.value));
    const fromSpec = buildPeriodSpec(ddFromYear.getValue() || '2021', ddFromMonth.getValue() || '11');
    const toSpec = buildPeriodSpec(ddToYear.getValue() || '2026', ddToMonth.getValue() || '11');

    const compact = isCompactChartViewport();
    const chart = buildTwPurchasingPowerChartGeometry({
      amount,
      fromPeriod: fromSpec,
      toPeriod: toSpec,
      compact,
    });
    lastPowerChart = chart;
    const r = chart.result;

    setOut('ppEquivalent', formatTwdExact(r.equivalentAmount, { decimals: 0 }));
    setOut('ppCumulative', formatSignedPct(r.cumulativeInflationPct, 2));
    setOut('ppCagr', `${formatSignedPct(r.cagrPct, 2)} ${labels.ppPerYear}`);
    setOut('ppSpan', formatTwYearsSpan(lang, r.yearsElapsed));
    setOut('ppFromLabel', `${labels.ppCpiFrom} (${r.from.key})`);
    setOut('ppFromCpi', r.from.cpi.toFixed(2));
    setOut('ppToLabel', `${labels.ppCpiTo} (${r.to.key})`);
    setOut('ppToCpi', r.to.cpi.toFixed(2));
    setOut('ppRatio', `×${r.cpiRatio.toFixed(4)}`);

    const elCum = root.querySelector('[data-inf-out="ppCumulative"]');
    if (elCum) {
      elCum.classList.toggle('is-positive', r.cumulativeInflationPct < 0);
      elCum.classList.toggle('is-warn', r.cumulativeInflationPct > 0);
    }

    if (ppHoverReadout) {
      ppHoverReadout.textContent = getInspectHint(labels);
    }

    renderPurchasingPowerSvg(ppSvg, chart, ppGradId);
  }

  function updateRealWage() {
    const labels = getTwInflationPageLabels(lang);
    const pastSalary = Math.max(0, parseFormattedNumber(rwPastSalary?.value));
    const currentSalary = Math.max(0, parseFormattedNumber(rwCurrSalary?.value));
    const pastSpec = buildPeriodSpec(ddPastYear.getValue() || '2021', ddPastMonth.getValue() || '11');
    const currSpec = buildPeriodSpec(ddCurrYear.getValue() || '2026', ddCurrMonth.getValue() || '11');

    const compact = isCompactChartViewport();
    const chart = buildTwRealWageChartGeometry({
      pastSalary,
      currentSalary,
      pastPeriod: pastSpec,
      currentPeriod: currSpec,
      compact,
    });
    const r = chart.result;

    const heroEl = root.querySelector('[data-inf-out="rwRealPct"]');
    if (heroEl) {
      heroEl.textContent = formatSignedPct(r.realChangePct, 2);
      heroEl.classList.toggle('is-ahead', r.status === 'ahead');
      heroEl.classList.toggle('is-behind', r.status === 'behind');
    }

    setOut('rwBreakEven', formatTwdWhole(r.breakEvenSalary));
    setOut('rwBreakEvenNote', formatTwRealWageGapNote(lang, r));
    setOut('rwNominal', formatSignedPct(r.nominalChangePct, 2));
    setOut('rwInflation', formatSignedPct(r.cumulativeInflationPct, 2));
    setOut('rwPastDollars', formatTwdWhole(r.currentSalaryInPastDollars));
    setOut('rwPastDollarsSub', formatTwPeriodDisplay(lang, r.pastPeriod));

    const legendDot = root.querySelector('[data-rw="actualLegendDot"]');
    if (legendDot) {
      legendDot.style.background = r.status === 'behind' ? 'var(--danger)' : 'var(--accent)';
    }

    renderRealWageSvg(rwSvg, chart, rwGradId);
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getTwInflationPageLabels(lang);

    document.title = labels.pageTitle;
    const hHeading = document.querySelector('[data-tw-inf-page="heading"]');
    if (hHeading) hHeading.textContent = labels.heading;

    root.querySelectorAll('[data-inf-i18n]').forEach((el) => {
      const key = el.getAttribute('data-inf-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    if (ppSwapBtn) ppSwapBtn.setAttribute('title', labels.ppSwapTitle);

    syncMonthDropdown(ddFromMonth, ddFromYear.getValue());
    syncMonthDropdown(ddToMonth, ddToYear.getValue());
    syncMonthDropdown(ddPastMonth, ddPastYear.getValue());
    syncMonthDropdown(ddCurrMonth, ddCurrYear.getValue());

    updatePurchasingPower();
    updateRealWage();
  }

  function bindChartHover() {
    if (!ppSvg) return;

    function handlePointer(clientX) {
      if (!lastPowerChart || !lastPowerChart.points.length) return;
      const rect = ppSvg.getBoundingClientRect();
      if (!rect.width) return;
      const relX = ((clientX - rect.left) / rect.width) * lastPowerChart.vbW;

      let nearest = lastPowerChart.points[0];
      let minDist = Math.abs(relX - nearest.x);
      for (const pt of lastPowerChart.points) {
        const d = Math.abs(relX - pt.x);
        if (d < minDist) {
          minDist = d;
          nearest = pt;
        }
      }

      const layer = ppSvg.querySelector('[data-hover-layer]');
      const line = ppSvg.querySelector('[data-hover-line]');
      const dot = ppSvg.querySelector('[data-hover-dot]');
      if (layer && line && dot) {
        layer.style.display = '';
        line.setAttribute('x1', String(nearest.x));
        line.setAttribute('x2', String(nearest.x));
        dot.setAttribute('cx', String(nearest.x));
        dot.setAttribute('cy', String(nearest.y));
      }

      if (ppHoverReadout) {
        const valText = lastPowerChart.hasAmount
          ? formatTwdExact(nearest.value, { decimals: 0 })
          : nearest.cpi.toFixed(2);
        ppHoverReadout.textContent = `${nearest.key}: ${valText} (CPI ${nearest.cpi.toFixed(2)})`;
      }
    }

    function clearHover() {
      const layer = ppSvg.querySelector('[data-hover-layer]');
      if (layer) layer.style.display = 'none';
      if (ppHoverReadout) {
        ppHoverReadout.textContent = getInspectHint();
      }
    }

    ppSvg.addEventListener('mousemove', (e) => handlePointer(e.clientX));
    ppSvg.addEventListener('mouseleave', clearHover);
    ppSvg.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches?.[0]) handlePointer(e.touches[0].clientX);
      },
      { passive: true }
    );
    ppSvg.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches?.[0]) handlePointer(e.touches[0].clientX);
      },
      { passive: true }
    );
    ppSvg.addEventListener('touchend', clearHover);
    touchQuery?.addEventListener?.('change', clearHover);
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-inf-tab');
      if (next) switchTab(next);
    });
  });

  if (ppAmount) {
    ppAmount.addEventListener('input', updatePurchasingPower);
    ppAmount.addEventListener('change', updatePurchasingPower);
  }

  root.querySelectorAll('[data-pp-amount-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const val = chip.getAttribute('data-pp-amount-chip');
      if (val && ppAmount) {
        setFormattedInputValue(ppAmount, val);
        updatePurchasingPower();
      }
    });
  });

  if (ppSwapBtn) {
    ppSwapBtn.addEventListener('click', () => {
      ppSwapBtn.classList.toggle('is-flipped');
      const fy = ddFromYear.getValue();
      const fm = ddFromMonth.getValue();
      const ty = ddToYear.getValue();
      const tm = ddToMonth.getValue();

      ddFromYear.setValue(ty);
      syncMonthDropdown(ddFromMonth, ty, tm);

      ddToYear.setValue(fy);
      syncMonthDropdown(ddToMonth, fy, fm);

      updatePurchasingPower();
    });
  }

  root.querySelectorAll('[data-pp-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [fromY, fromM, toY, toM] = (btn.getAttribute('data-pp-preset') || '').split(':');
      if (!fromY) return;
      ddFromYear.setValue(fromY);
      syncMonthDropdown(ddFromMonth, fromY, fromM);

      ddToYear.setValue(toY);
      syncMonthDropdown(ddToMonth, toY, toM);

      updatePurchasingPower();
    });
  });

  [rwPastSalary, rwCurrSalary].filter(Boolean).forEach((el) => {
    el.addEventListener('input', updateRealWage);
    el.addEventListener('change', updateRealWage);
  });

  root.querySelectorAll('[data-rw-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const yearsAgo = Number(btn.getAttribute('data-rw-preset'));
      if (!Number.isInteger(yearsAgo)) return;
      ddCurrYear.setValue('2026');
      syncMonthDropdown(ddCurrMonth, '2026', '11');

      const pastY = String(2026 - yearsAgo);
      ddPastYear.setValue(pastY);
      syncMonthDropdown(ddPastMonth, pastY, '11');

      updateRealWage();
    });
  });

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) {
      applyLanguage(e.detail.lang);
    }
  });

  bindChartHover();
  applyUrlParams();
  updatePurchasingPower();
  updateRealWage();

  bindResponsiveChartRedraw([ppSvg?.parentElement || ppSvg, rwSvg?.parentElement || rwSvg], () => {
    updatePurchasingPower();
    updateRealWage();
  });
  if (
    root.getAttribute('data-inflation-hydrating') === '1' ||
    document.documentElement.getAttribute('data-inflation-hydrating') === '1'
  ) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.removeAttribute('data-inflation-hydrating');
        document.documentElement.removeAttribute('data-inflation-hydrating');
        document.documentElement.removeAttribute('data-inflation-mode');
      });
    });
  }
}

export function initTwInflationCalculators() {
  document.querySelectorAll('[data-tw-inflation-root]').forEach(initTwInflationTool);
}
