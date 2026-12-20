// src/lib/inflation-ui/controller.js
// Client-side controller for the standalone /au/inflation calculator.
// Handles Purchasing Power conversion, Real Wage Check, URL ?salary= hydration,
// animated custom Popover dropdowns, pure SVG chart rendering, and live EN/zh-TW switching.

import { AU_CPI_METADATA, AU_CPI_QUARTERLY } from '../au/cpi-data.js';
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
  buildPurchasingPowerChartGeometry,
  buildRealWageChartGeometry,
} from '../au/inflation-charts.js';
import {
  formatAudExact,
  formatAudWhole,
  formatPeriodDisplay,
  formatQuarterOptionLabel,
  formatRealWageGapNote,
  formatSignedPct,
  formatYearsSpan,
  getInflationPageLabels,
} from '../au/inflation-i18n.js';

let gradSeq = 0;

const CHECK_ICON_SVG =
  `<svg class="pg-dd-check" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">` +
  `<path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />` +
  `</svg>`;

function getAvailableQuartersForYear(year) {
  const y = Number(year);
  const options = [];
  for (let q = 1; q <= 4; q++) {
    if (AU_CPI_QUARTERLY[`${y}-Q${q}`] !== undefined) {
      options.push(String(q));
    }
  }
  if (y >= AU_CPI_METADATA.firstFullYear && y <= AU_CPI_METADATA.latestFullYear) {
    options.push('annual');
  }
  return options;
}

function buildPeriodSpec(year, quarterVal) {
  if (quarterVal === 'annual') {
    return Number(year);
  }
  return `${year}-Q${quarterVal}`;
}

/**
 * Bind an AnimatedSelect popover dropdown and expose a clean get/set/setOptions API.
 */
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
      : availableValues.includes('3')
        ? '3'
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
    `<text class="inf-point-label" x="${chart.last.x - 2}" y="${breakEvenLabelY}" text-anchor="end" fill="var(--warn)">${formatAudWhole(chart.result.breakEvenSalary)}</text>` +
    `<text class="inf-point-label" x="${chart.last.x - 2}" y="${actualLabelY}" text-anchor="end" fill="${accentVar}">${formatAudWhole(chart.result.currentSalary)}</text>` +
    xLabels;
}

function initInflationTool(root) {
  if (root.dataset.infInitialized === 'true') return;
  root.dataset.infInitialized = 'true';

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let activeTab = 'power';
  let lastPowerChart = null;

  const ppGradId = `inf-pp-grad-${++gradSeq}`;
  const rwGradId = `inf-rw-grad-${++gradSeq}`;

  // Tab elements
  const tabBtns = [...root.querySelectorAll('[data-inf-tab]')];
  const tabPanels = [...root.querySelectorAll('[data-inf-panel]')];

  // Inputs & charts
  const ppAmount = root.querySelector('[data-pp="amount"]');
  const ppSwapBtn = root.querySelector('[data-pp="swap"]');
  const ppSvg = root.querySelector('[data-pp="svg"]');
  const ppHoverReadout = root.querySelector('[data-pp="hoverReadout"]');

  const rwPastSalary = root.querySelector('[data-rw="pastSalary"]');
  const rwCurrSalary = root.querySelector('[data-rw="currSalary"]');
  const rwSvg = root.querySelector('[data-rw="svg"]');

  // Attach live thousands-separator formatting to all AUD inputs
  attachCurrencyInputFormatting(ppAmount);
  attachCurrencyInputFormatting(rwPastSalary);
  attachCurrencyInputFormatting(rwCurrSalary);

  // Registry of all animated dropdowns so opening one closes all others cleanly
  const allDropdowns = [];
  function closeOtherDropdowns(except) {
    allDropdowns.forEach((dd) => {
      if (dd !== except && dd.isOpen()) dd.close();
    });
  }

  function syncQuarterDropdown(ddQuarter, yearVal, preferredQ) {
    const available = getAvailableQuartersForYear(yearVal);
    const items = available.map((val) => ({
      value: val,
      label: formatQuarterOptionLabel(lang, val === 'annual' ? 'annual' : Number(val)),
    }));
    return ddQuarter.setOptions(items, preferredQ);
  }

  const ddFromYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="fromYear"]'), {
    onOpen: () => closeOtherDropdowns(ddFromYear),
    onChange: (y) => {
      syncQuarterDropdown(ddFromQuarter, y);
      updatePurchasingPower();
    },
  });
  const ddFromQuarter = createAnimatedDropdown(
    root.querySelector('[data-pg-dropdown="fromQuarter"]'),
    {
      onOpen: () => closeOtherDropdowns(ddFromQuarter),
      onChange: () => updatePurchasingPower(),
    }
  );
  const ddToYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="toYear"]'), {
    onOpen: () => closeOtherDropdowns(ddToYear),
    onChange: (y) => {
      syncQuarterDropdown(ddToQuarter, y);
      updatePurchasingPower();
    },
  });
  const ddToQuarter = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="toQuarter"]'), {
    onOpen: () => closeOtherDropdowns(ddToQuarter),
    onChange: () => updatePurchasingPower(),
  });

  const ddPastYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="pastYear"]'), {
    onOpen: () => closeOtherDropdowns(ddPastYear),
    onChange: (y) => {
      syncQuarterDropdown(ddPastQuarter, y);
      updateRealWage();
    },
  });
  const ddPastQuarter = createAnimatedDropdown(
    root.querySelector('[data-pg-dropdown="pastQuarter"]'),
    {
      onOpen: () => closeOtherDropdowns(ddPastQuarter),
      onChange: () => updateRealWage(),
    }
  );
  const ddCurrYear = createAnimatedDropdown(root.querySelector('[data-pg-dropdown="currYear"]'), {
    onOpen: () => closeOtherDropdowns(ddCurrYear),
    onChange: (y) => {
      syncQuarterDropdown(ddCurrQuarter, y);
      updateRealWage();
    },
  });
  const ddCurrQuarter = createAnimatedDropdown(
    root.querySelector('[data-pg-dropdown="currQuarter"]'),
    {
      onOpen: () => closeOtherDropdowns(ddCurrQuarter),
      onChange: () => updateRealWage(),
    }
  );

  allDropdowns.push(
    ddFromYear,
    ddFromQuarter,
    ddToYear,
    ddToQuarter,
    ddPastYear,
    ddPastQuarter,
    ddCurrYear,
    ddCurrQuarter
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
      const salaryParam = Number(params.get('salary'));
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

  function getInspectHint(labelsObj = getInflationPageLabels(lang)) {
    return touchQuery?.matches ? labelsObj.ppChartTouchHint : labelsObj.ppChartHoverHint;
  }

  function updatePurchasingPower() {
    const labels = getInflationPageLabels(lang);
    const amount = parseFormattedNumber(ppAmount?.value);
    const fromSpec = buildPeriodSpec(ddFromYear.getValue() || '2021', ddFromQuarter.getValue() || '3');
    const toSpec = buildPeriodSpec(ddToYear.getValue() || '2026', ddToQuarter.getValue() || '3');

    const compact = isCompactChartViewport();
    const chart = buildPurchasingPowerChartGeometry({
      amount,
      fromPeriod: fromSpec,
      toPeriod: toSpec,
      compact,
    });
    lastPowerChart = chart;
    const r = chart.result;

    const decimals = amount >= 1000 ? 0 : 2;
    setOut('ppEquivalent', formatAudExact(r.equivalentAmount, { decimals }));
    setOut('ppCumulative', formatSignedPct(r.cumulativeInflationPct, 2));
    setOut('ppCagr', `${formatSignedPct(r.cagrPct, 2)} ${labels.ppPerYear}`);
    setOut('ppSpan', formatYearsSpan(lang, r.yearsElapsed));
    setOut('ppFromLabel', `${labels.ppCpiFrom} (${r.from.key})`);
    setOut('ppFromCpi', r.from.cpi.toFixed(r.from.type === 'quarter' ? 2 : 4));
    setOut('ppToLabel', `${labels.ppCpiTo} (${r.to.key})`);
    setOut('ppToCpi', r.to.cpi.toFixed(r.to.type === 'quarter' ? 2 : 4));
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
    const labels = getInflationPageLabels(lang);
    const pastSalary = Math.max(1, parseFormattedNumber(rwPastSalary?.value));
    const currentSalary = parseFormattedNumber(rwCurrSalary?.value);
    const pastSpec = buildPeriodSpec(ddPastYear.getValue() || '2021', ddPastQuarter.getValue() || '3');
    const currSpec = buildPeriodSpec(ddCurrYear.getValue() || '2026', ddCurrQuarter.getValue() || '3');

    const compact = isCompactChartViewport();
    const chart = buildRealWageChartGeometry({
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

    setOut('rwBreakEven', formatAudWhole(r.breakEvenSalary));
    setOut('rwBreakEvenNote', formatRealWageGapNote(lang, r));
    setOut('rwNominal', formatSignedPct(r.nominalChangePct, 2));
    setOut(
      'rwNominalSub',
      `${r.nominalChangeAmount >= 0 ? '+' : ''}${formatAudWhole(r.nominalChangeAmount)}`
    );
    setOut('rwInflation', formatSignedPct(r.cumulativeInflationPct, 2));
    setOut('rwInflationSub', `${formatSignedPct(r.inflationCagrPct, 2)} ${labels.ppPerYear}`);
    setOut('rwPastDollars', formatAudWhole(r.currentSalaryInPastDollars));
    setOut('rwPastDollarsSub', formatPeriodDisplay(lang, r.pastPeriod));

    const legendDot = root.querySelector('[data-rw="actualLegendDot"]');
    if (legendDot) {
      legendDot.style.background = r.status === 'behind' ? 'var(--danger)' : 'var(--accent)';
    }

    renderRealWageSvg(rwSvg, chart, rwGradId);
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getInflationPageLabels(lang);

    document.title = labels.pageTitle;
    const hHeading = document.querySelector('[data-inf-page="heading"]');
    if (hHeading) hHeading.textContent = labels.heading;

    root.querySelectorAll('[data-inf-i18n]').forEach((el) => {
      const key = el.getAttribute('data-inf-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    if (ppSwapBtn) ppSwapBtn.setAttribute('title', labels.ppSwapTitle);

    syncQuarterDropdown(ddFromQuarter, ddFromYear.getValue());
    syncQuarterDropdown(ddToQuarter, ddToYear.getValue());
    syncQuarterDropdown(ddPastQuarter, ddPastYear.getValue());
    syncQuarterDropdown(ddCurrQuarter, ddCurrYear.getValue());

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
          ? formatAudExact(nearest.value, { decimals: lastPowerChart.result.amount >= 1000 ? 0 : 2 })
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

  // Event bindings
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
      const fq = ddFromQuarter.getValue();
      const ty = ddToYear.getValue();
      const tq = ddToQuarter.getValue();

      ddFromYear.setValue(ty);
      syncQuarterDropdown(ddFromQuarter, ty, tq);

      ddToYear.setValue(fy);
      syncQuarterDropdown(ddToQuarter, fy, fq);

      updatePurchasingPower();
    });
  }

  root.querySelectorAll('[data-pp-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [fromY, fromQ, toY, toQ] = (btn.getAttribute('data-pp-preset') || '').split(':');
      if (!fromY) return;
      ddFromYear.setValue(fromY);
      syncQuarterDropdown(ddFromQuarter, fromY, fromQ);

      ddToYear.setValue(toY);
      syncQuarterDropdown(ddToQuarter, toY, toQ);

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
      syncQuarterDropdown(ddCurrQuarter, '2026', '3');

      const pastY = String(2026 - yearsAgo);
      ddPastYear.setValue(pastY);
      syncQuarterDropdown(ddPastQuarter, pastY, '3');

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

export function initInflationCalculators() {
  document.querySelectorAll('[data-inflation-root]').forEach(initInflationTool);
}
