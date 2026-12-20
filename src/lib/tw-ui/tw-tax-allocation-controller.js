// src/lib/tw-ui/tw-tax-allocation-controller.js
// Client-side controller for the standalone /tw/tax-allocation explorer.
// Handles URL ?salary=&year=&residency=&mode= hydration, annual/monthly toggle,
// 27-year DGBAS budget dropdown (2001–2027), budgetStage badge, zero-tax guard,
// pure SVG bar chart updates, interactive salary slider, and live 9-locale switching.

import { normalizeLocale } from '../../i18n/index.js';
import { bindResponsiveChartRedraw } from '../charts/responsive-chart-observer.js';
import { formatTwYearLabel } from '../tw/tw-i18n.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_YEARS,
  computeTwTaxAllocationSnapshot,
  formatTwd2,
  formatTwdWhole,
  getTwBudgetCategoryDisplayName,
  getTwBudgetStageLabel,
  getTwTaxAllocationLabels,
} from './tw-tax-allocation-i18n.js';
import {
  TW_TAX_ALLOCATION_BAR_TONES,
  buildTwTaxAllocationBarChartGeometry,
} from './tw-tax-allocation-charts.js';

const DESCENDING_YEARS = [...TW_BUDGET_YEARS].reverse();

const CHECK_ICON_SVG =
  `<svg class="pg-dd-check" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">` +
  `<path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />` +
  `</svg>`;

function createYearDropdown(wrapperEl, { onChange }) {
  const input = wrapperEl?.querySelector('input[type="hidden"]');
  const trigger = wrapperEl?.querySelector('[data-pg-trigger]');
  const textEl = wrapperEl?.querySelector('[data-pg-text]');
  const menu = wrapperEl?.querySelector('[data-pg-menu]');

  if (!wrapperEl || !input || !trigger || !menu) {
    return { getValue: () => LATEST_TW_BUDGET_YEAR, setValue() {}, setOptions() {}, close() {}, isOpen: () => false };
  }

  const getOptionButtons = () => [...menu.querySelectorAll('[data-pg-option]')];

  function setOpen(nextOpen) {
    wrapperEl.classList.toggle('is-open', nextOpen);
    trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (nextOpen) {
      menu.querySelector('.pg-dd-option.active')?.scrollIntoView({ block: 'nearest' });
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
      if (isMatch) matchedLabel = btn.querySelector('span')?.textContent ?? valStr;
    });
    if (textEl) textEl.textContent = matchedLabel;
    if (emit && changed) onChange?.(valStr);
  }

  function setOptions(items, preferredValue) {
    const current = preferredValue !== undefined ? String(preferredValue) : input.value;
    menu.innerHTML = items
      .map((it) => {
        const valStr = String(it.value);
        const active = valStr === current;
        return (
          `<li role="presentation">` +
          `<button type="button" role="option" class="pg-dd-option${active ? ' active' : ''}" ` +
          `data-pg-option="${valStr}" aria-selected="${active ? 'true' : 'false'}">` +
          `<span>${it.label}</span>${CHECK_ICON_SVG}</button></li>`
        );
      })
      .join('');
    selectValue(current, { emit: false });
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!wrapperEl.classList.contains('is-open'));
  });

  menu.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pg-option]');
    if (!btn) return;
    const val = btn.getAttribute('data-pg-option');
    setOpen(false);
    if (val !== null) selectValue(val, { emit: true });
    trigger.focus();
  });

  document.addEventListener('click', (e) => {
    if (wrapperEl.classList.contains('is-open') && !wrapperEl.contains(e.target)) {
      setOpen(false);
    }
  });

  return {
    getValue: () => input.value,
    setValue: (v) => selectValue(v, { emit: false }),
    setOptions,
    close: () => setOpen(false),
    isOpen: () => wrapperEl.classList.contains('is-open'),
  };
}

function renderBarChartSvg(svgEl, mobileBarsEl, chart) {
  if (svgEl) {
    svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    svgEl.innerHTML = chart.rows
      .map(
        (row) =>
          `<g class="ta-bar-row">` +
          `<text class="ta-bar-label" x="${row.labelX}" y="${row.yCenter + 3.5}" text-anchor="start">${row.label}</text>` +
          `<rect class="ta-bar-track" x="${row.barX}" y="${row.barY}" width="${row.barMaxW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" />` +
          `<rect class="ta-bar-fill" x="${row.barX}" y="${row.barY}" width="${row.barW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" style="fill:${row.color}" />` +
          `<text class="ta-bar-val" x="${row.valueX}" y="${row.yCenter + 3.5}" text-anchor="end">${row.annualLabel} (${row.pctLabel})</text>` +
          `</g>`
      )
      .join('');
  }
  if (mobileBarsEl) {
    mobileBarsEl.innerHTML = chart.rows
      .map((row) => {
        const fillPct =
          row.barMaxW > 0 ? Math.min(100, Math.max(1.5, (row.barW / row.barMaxW) * 100)) : 0;
        return (
          `<div class="ta-mbar-item">` +
          `<div class="ta-mbar-head">` +
          `<span class="ta-mbar-name">${row.label}</span>` +
          `<span class="ta-mbar-val">${row.annualLabel} (${row.pctLabel})</span>` +
          `</div>` +
          `<div class="ta-mbar-track">` +
          `<div class="ta-mbar-fill" style="width:${fillPct.toFixed(2)}%;background:${row.color};"></div>` +
          `</div>` +
          `</div>`
        );
      })
      .join('');
  }
}

function initTwTaxAllocationTool(root) {
  if (root.dataset.twTaInitialized === 'true') return;
  root.dataset.twTaInitialized = 'true';

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let year = root.getAttribute('data-year') || LATEST_TW_BUDGET_YEAR;
  let residency = root.getAttribute('data-residency') === 'nonResident' ? 'nonResident' : 'resident';

  const resTabsWrap = root.querySelector('[data-ta-res-tabs]');
  const resBtns = [...root.querySelectorAll('[data-ta-res]')];
  const salaryInput = root.querySelector('[data-ta="salary"]');
  const quickBtns = [...root.querySelectorAll('[data-ta-quick]')];
  const chartSvg = root.querySelector('[data-ta="chart-svg"]');
  const mobileBarsEl = root.querySelector('[data-ta="mobile-bars"]');
  const tableStackEl = root.querySelector('[data-ta="table-stack"]');
  const sliderEl = root.querySelector('[data-ta="slider"]');
  const sliderValEl = root.querySelector('[data-ta="slider-value"]');
  const sliderTicksEl = root.querySelector('[data-ta="slider-ticks"]');
  const zeroTaxBanner = root.querySelector('[data-ta="zero-tax-banner"]');
  const stageBadgeEl = root.querySelector('[data-ta="stage-badge"]');
  const tbodyEl = root.querySelector('[data-ta="tbody"]');
  const tfootEl = root.querySelector('[data-ta="tfoot"]');

  attachCurrencyInputFormatting(salaryInput);

  const ddYear = createYearDropdown(root.querySelector('[data-pg-dropdown="budgetYear"]'), {
    onChange: (nextYear) => {
      year = nextYear;
      root.setAttribute('data-year', year);
      updateAll();
    },
  });

  const setOut = (key, val) => {
    const el = root.querySelector(`[data-ta-out="${key}"]`);
    if (el) el.textContent = val;
  };

  function setResidency(nextRes) {
    residency = nextRes === 'nonResident' ? 'nonResident' : 'resident';
    root.setAttribute('data-residency', residency);
    if (resTabsWrap) {
      resTabsWrap.setAttribute('data-active-index', residency === 'nonResident' ? '1' : '0');
    }
    resBtns.forEach((btn) => {
      const active = btn.getAttribute('data-ta-res') === residency;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function syncSlider(annualGross) {
    if (!sliderEl) return;
    const sliderMax = Math.max(3000000, Math.ceil((annualGross * 1.1) / 500000) * 500000);
    const val = Math.min(sliderMax, Math.max(0, Math.round(annualGross)));
    const pct = sliderMax > 0 ? Math.min(100, (val / sliderMax) * 100) : 0;
    sliderEl.max = String(sliderMax);
    sliderEl.value = String(val);
    sliderEl.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
    if (sliderValEl) sliderValEl.textContent = formatTwdWhole(val);
    if (sliderTicksEl) {
      const t1 = Math.round(sliderMax / 3 / 10000);
      const t2 = Math.round((sliderMax * 2) / 3 / 10000);
      const t3 = Math.round(sliderMax / 10000);
      sliderTicksEl.innerHTML =
        `<span>$0</span>` +
        `<span>$${(t1 / 100).toFixed(1)}M</span>` +
        `<span>$${(t2 / 100).toFixed(1)}M</span>` +
        `<span>$${(t3 / 100).toFixed(1)}M</span>`;
    }
  }

  function renderTable(allocation, labels) {
    tableStackEl?.classList.toggle(
      'is-wide-nums',
      formatTwdWhole(allocation.totals.annualRounded).length >= 7
    );
    if (tbodyEl) {
      tbodyEl.innerHTML = allocation.categories
        .map((cat, idx) => {
          const dotColor = TW_TAX_ALLOCATION_BAR_TONES[idx % TW_TAX_ALLOCATION_BAR_TONES.length];
          return (
            `<tr>` +
            `<td class="t-rank t-num">${idx + 1}</td>` +
            `<td class="t-cat"><span class="t-cat-wrap"><i class="t-cat-dot" style="background:${dotColor};"></i><span>${getTwBudgetCategoryDisplayName(cat, lang)}</span></span></td>` +
            `<td class="t-right t-num t-pct">${cat.displayPercentage.toFixed(2)}%</td>` +
            `<td class="t-right t-num t-strong" data-col-label="${labels.colAnnual}">${formatTwdWhole(cat.annualRounded)}</td>` +
            `<td class="t-right t-num" data-col-label="${labels.colMonthly}">${formatTwd2(cat.monthly)}</td>` +
            `<td class="t-right t-num" data-col-label="${labels.colWeekly}">${formatTwd2(cat.weekly)}</td>` +
            `<td class="t-right t-num t-muted" data-col-label="${labels.colDaily}">${formatTwd2(cat.daily)}</td>` +
            `</tr>`
          );
        })
        .join('');
    }
    if (tfootEl) {
      tfootEl.innerHTML =
        `<tr class="t-total-row">` +
        `<td class="t-rank">—</td>` +
        `<td class="t-cat">${labels.rowTotal}</td>` +
        `<td class="t-right t-num t-pct">100.00%</td>` +
        `<td class="t-right t-num" data-col-label="${labels.colAnnual}">${formatTwdWhole(allocation.totals.annualRounded)}</td>` +
        `<td class="t-right t-num" data-col-label="${labels.colMonthly}">${formatTwd2(allocation.totals.monthly)}</td>` +
        `<td class="t-right t-num" data-col-label="${labels.colWeekly}">${formatTwd2(allocation.totals.weekly)}</td>` +
        `<td class="t-right t-num" data-col-label="${labels.colDaily}">${formatTwd2(allocation.totals.daily)}</td>` +
        `</tr>`;
    }
  }

  function updateAll({ fromSlider = false } = {}) {
    const labels = getTwTaxAllocationLabels(lang);
    const inputAmount = Math.max(0, parseFormattedNumber(salaryInput?.value));

    const snap = computeTwTaxAllocationSnapshot({
      salary: inputAmount,
      mode: 'annual',
      year,
      residency,
    });
    const alloc = snap.allocation;

    setOut(
      'heroKicker',
      residency === 'nonResident' ? labels.heroKickerNonRes : labels.heroKicker
    );
    setOut('heroTotalTax', formatTwdWhole(alloc.totals.annualRounded));
    setOut('statMonthly', formatTwd2(alloc.totals.monthly));
    setOut('statDaily', formatTwd2(alloc.totals.daily));
    setOut('statEffectiveRate', `${snap.effectiveTaxRatePct.toFixed(1)}%`);

    if (stageBadgeEl) {
      const stageLabel = getTwBudgetStageLabel(alloc.budgetStage, lang);
      stageBadgeEl.textContent = `${formatTwYearLabel(alloc.year, lang)} · ${stageLabel}`;
      stageBadgeEl.classList.toggle('is-proposal', alloc.budgetStage === 'proposal');
    }

    if (zeroTaxBanner) {
      zeroTaxBanner.hidden = !alloc.isZeroTax;
    }

    const chart = buildTwTaxAllocationBarChartGeometry(alloc, lang);
    renderBarChartSvg(chartSvg, mobileBarsEl, chart);
    renderTable(alloc, labels);

    if (!fromSlider) {
      syncSlider(snap.annualGross);
    }
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const resParam = params.get('residency');
      if (resParam === 'nonResident' || resParam === 'resident') {
        setResidency(resParam);
      }
      const yearParam = params.get('year');
      if (yearParam && TW_BUDGET_YEARS.includes(String(yearParam))) {
        year = String(yearParam);
        ddYear.setValue(year);
      }
      const salaryParam = Number(params.get('salary'));
      if (Number.isFinite(salaryParam) && salaryParam >= 0 && params.has('salary')) {
        setFormattedInputValue(salaryInput, Math.round(salaryParam));
      }
    } catch {
      // Ignore malformed query params
    }
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getTwTaxAllocationLabels(lang);

    document.title = labels.pageTitle;
    const hHeading = document.querySelector('[data-tw-ta-page="heading"]');
    if (hHeading) hHeading.textContent = labels.heading;

    root.querySelectorAll('[data-ta-i18n]').forEach((el) => {
      const key = el.getAttribute('data-ta-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    root.querySelectorAll('[data-ta-i18n-res]').forEach((el) => {
      const key = el.getAttribute('data-ta-i18n-res');
      if (!key || labels[key] === undefined) return;
      const text = String(labels[key]);
      const m = text.match(/^(.*?)\s*([（(][^）)]+[）)])\s*$/);
      if (m) {
        el.innerHTML = `<span class="res-main">${m[1]}</span><span class="res-sub"> ${m[2]}</span>`;
      } else {
        el.innerHTML = `<span class="res-main">${text}</span>`;
      }
    });

    ddYear.setOptions(
      DESCENDING_YEARS.map((yr) => ({ value: yr, label: formatTwYearLabel(yr, lang) })),
      year
    );

    updateAll();
  }

  resBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-ta-res');
      if (next) {
        setResidency(next);
        updateAll();
      }
    });
  });

  quickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-ta-quick'));
      if (Number.isFinite(val) && salaryInput) {
        setFormattedInputValue(salaryInput, val);
        updateAll();
      }
    });
  });

  if (salaryInput) {
    salaryInput.addEventListener('input', () => updateAll());
    salaryInput.addEventListener('change', () => updateAll());
  }

  if (sliderEl) {
    sliderEl.addEventListener('input', () => {
      const annualVal = Number(sliderEl.value) || 0;
      const sliderMax = Number(sliderEl.max) || 3000000;
      const pct = sliderMax > 0 ? Math.min(100, (annualVal / sliderMax) * 100) : 0;
      sliderEl.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
      if (sliderValEl) sliderValEl.textContent = formatTwdWhole(annualVal);

      if (salaryInput) {
        setFormattedInputValue(salaryInput, Math.round(annualVal));
      }
      updateAll({ fromSlider: true });
    });
  }

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) applyLanguage(e.detail.lang);
  });

  applyUrlParams();
  updateAll();

  bindResponsiveChartRedraw(chartSvg?.parentElement || chartSvg, () => updateAll());
}

export function initTwTaxAllocationExplorers() {
  document.querySelectorAll('[data-tw-tax-alloc-root]').forEach(initTwTaxAllocationTool);
}
