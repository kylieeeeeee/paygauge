// src/lib/tax-allocation-ui/controller.js
// Client-side controller for /au/tax-allocation and /zh-tw/au/tax-allocation.
// Hydrates ?salary=&year=&residency=&medicare= URL params, computes tax via
// src/lib/au-tax.js, allocates across 14 Federal Budget functions via
// src/lib/au/tax-allocation.js, and supports live in-place EN/zh-TW switching.

import {
  CALCULATOR_FINANCIAL_YEARS,
  DEFAULT_FINANCIAL_YEAR,
  calculateAuSalary,
} from '../au-tax.js';
import { calculateTaxAllocation } from '../au/tax-allocation.js';
import { bindResponsiveChartRedraw } from '../charts/responsive-chart-observer.js';
import { localizePath, normalizeLocale } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { bindAnnualRecentSalaries } from '../recent-salaries.js';
import { formatFyDisplay } from '../au/tax-rates-i18n.js';
import {
  DEFAULT_TAX_ALLOCATION_SALARY,
  formatAud2,
  formatAudWhole,
  getCategoryDisplayName,
  getCategoryShortName,
  getTaxAllocationLabels,
} from '../au/tax-allocation-i18n.js';
import { buildTaxAllocationBarChartGeometry } from '../au/tax-allocation-charts.js';

const VALID_RESIDENCIES = new Set(['resident', 'whm', 'non_resident']);

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeFy(val) {
  return CALCULATOR_FINANCIAL_YEARS.includes(val) ? val : DEFAULT_FINANCIAL_YEAR;
}

function normalizeResidency(val) {
  return VALID_RESIDENCIES.has(val) ? val : 'resident';
}

function createFyDropdown(wrapperEl, { onChange }) {
  const input = wrapperEl?.querySelector('input[type="hidden"]');
  const trigger = wrapperEl?.querySelector('[data-pg-trigger]');
  const textEl = wrapperEl?.querySelector('[data-pg-text]');
  const menu = wrapperEl?.querySelector('[data-pg-menu]');

  if (!wrapperEl || !input || !trigger || !menu) {
    return { setValue() {}, close() {} };
  }

  function getOptionButtons() {
    return [...menu.querySelectorAll('[data-pg-option]')];
  }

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
    let matchedLabel = formatFyDisplay(valStr);
    getOptionButtons().forEach((btn) => {
      const isMatch = btn.getAttribute('data-pg-option') === valStr;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      if (isMatch) matchedLabel = btn.querySelector('span')?.textContent ?? matchedLabel;
    });
    if (textEl) textEl.textContent = matchedLabel;
    if (emit && changed) onChange?.(valStr);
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
    if (val) selectValue(val, { emit: true });
    trigger.focus();
  });

  document.addEventListener('click', (e) => {
    if (wrapperEl.classList.contains('is-open') && !wrapperEl.contains(e.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrapperEl.classList.contains('is-open')) {
      setOpen(false);
      trigger.focus();
    }
  });

  return {
    setValue(val) {
      selectValue(val, { emit: false });
    },
    close() {
      setOpen(false);
    },
  };
}

function initSingleExplorer(root) {
  if (root.dataset.taInitialized === 'true') return;
  root.dataset.taInitialized = 'true';

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let financialYear = normalizeFy(root.getAttribute('data-financial-year'));
  let residency = normalizeResidency(root.getAttribute('data-residency'));
  let includeMedicareLevy = false;

  const resTabs = root.querySelector('[data-ta-res-tabs]');
  const resBtns = [...root.querySelectorAll('[data-ta-res]')];
  const elSalary = root.querySelector('[data-ta="salary"]');
  const elSlider = root.querySelector('[data-ta="slider"]');
  const elSliderVal = root.querySelector('[data-ta="slider-value"]');
  const elSliderTicks = root.querySelector('[data-ta="slider-ticks"]');
  const elMedicareWrap = root.querySelector('[data-ta="medicare-wrap"]');
  const elMedicareToggle = root.querySelector('[data-ta="includeMedicare"]');
  const elHeroKicker = root.querySelector('[data-ta-out="heroKicker"]');
  const elHeroTotal = root.querySelector('[data-ta-out="heroTotalTax"]');
  const elStatMonthly = root.querySelector('[data-ta-out="statMonthly"]');
  const elStatDaily = root.querySelector('[data-ta-out="statDaily"]');
  const elStatEffectiveRate = root.querySelector('[data-ta-out="statEffectiveRate"]');
  const elChartSvg = root.querySelector('[data-ta="chart-svg"]');
  const elMobileBars = root.querySelector('[data-ta="mobile-bars"]');
  const elTableStack = root.querySelector('[data-ta="table-stack"]');
  const elTableCard = root.querySelector('[data-ta="table-card"]');
  const elTableBodyTop = root.querySelector('[data-ta="table-body-top"]');
  const elTableBodySummary = root.querySelector('[data-ta="table-body-summary"]');
  const elTableBodyExtra = root.querySelector('[data-ta="table-body-extra"]');
  const elExtraCollapse = root.querySelector('[data-ta="extra-collapse"]');
  const elTotAnnual = root.querySelector('[data-ta-out="totAnnual"]');
  const elTotMonthly = root.querySelector('[data-ta-out="totMonthly"]');
  const elTotWeekly = root.querySelector('[data-ta-out="totWeekly"]');
  const elTotDaily = root.querySelector('[data-ta-out="totDaily"]');
  const elBackCta = root.querySelector('[data-ta="back-cta"]');
  const elToggleExpand = root.querySelector('[data-ta="toggle-expand"]');
  const elToggleExpandText = root.querySelector('[data-ta="toggle-expand-text"]');

  let isTableExpanded = false;
  let currentSliderMax = elSlider ? Number(elSlider.max) || 300000 : 300000;
  let currentSliderVisualVal = elSlider ? Number(elSlider.value) || DEFAULT_TAX_ALLOCATION_SALARY : DEFAULT_TAX_ALLOCATION_SALARY;
  let currentSliderVisualMax = currentSliderMax;
  let sliderAnimFrame = null;

  if (elSalary) {
    attachCurrencyInputFormatting(elSalary);
  }

  const fyWrapper = root.querySelector('[data-pg-dropdown="financialYear"]');
  const fyDropdown = createFyDropdown(fyWrapper, {
    onChange(nextFy) {
      financialYear = normalizeFy(nextFy);
      root.setAttribute('data-financial-year', financialYear);
      update();
    },
  });

  function syncResidencyUi() {
    const idx = residency === 'whm' ? '1' : residency === 'non_resident' ? '2' : '0';
    resTabs?.setAttribute('data-active-index', idx);
    resBtns.forEach((btn) => {
      const active = btn.getAttribute('data-ta-res') === residency;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    root.setAttribute('data-residency', residency);
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const pSalary = params.get('salary');
      if (pSalary !== null && pSalary.trim() !== '') {
        const parsed = parseFormattedNumber(pSalary);
        if (Number.isFinite(parsed) && parsed >= 0 && elSalary) {
          setFormattedInputValue(elSalary, Math.round(parsed));
        }
      }
      const pYear = params.get('year');
      if (pYear) {
        financialYear = normalizeFy(pYear);
        fyDropdown.setValue(financialYear);
        root.setAttribute('data-financial-year', financialYear);
      }
      const pRes = params.get('residency');
      if (pRes) {
        residency = normalizeResidency(pRes);
        syncResidencyUi();
      }
      const pMed = params.get('medicare');
      if (pMed === '1' || pMed === 'true') {
        includeMedicareLevy = true;
      } else if (pMed === '0' || pMed === 'false') {
        includeMedicareLevy = false;
      }
    } catch {
      // Ignore malformed query string
    }
  }

  function renderChart(allocation) {
    const chart = buildTaxAllocationBarChartGeometry(allocation, lang);
    if (elChartSvg) {
      elChartSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
      elChartSvg.innerHTML = chart.rows
        .map(
          (row) =>
            `<g class="ta-bar-row">` +
            `<text class="ta-bar-label" x="${row.labelX}" y="${row.yCenter + 3.5}" text-anchor="start">${escapeHtml(row.label)}</text>` +
            `<rect class="ta-bar-track" x="${row.barX}" y="${row.barY}" width="${row.barMaxW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" />` +
            `<rect class="ta-bar-fill" x="${row.barX}" y="${row.barY}" width="${row.barW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" style="fill:${row.color}" />` +
            `<text class="ta-bar-val" x="${row.valueX}" y="${row.yCenter + 3.5}" text-anchor="end">${escapeHtml(row.annualLabel)} (${escapeHtml(row.pctLabel)})</text>` +
            `</g>`
        )
        .join('');
    }
    if (elMobileBars) {
      elMobileBars.innerHTML = chart.rows
        .map((row) => {
          const fillPct =
            row.barMaxW > 0 ? Math.min(100, Math.max(1.5, (row.barW / row.barMaxW) * 100)) : 0;
          return (
            `<div class="ta-mbar-item">` +
            `<div class="ta-mbar-head">` +
            `<span class="ta-mbar-name">${escapeHtml(row.label)}</span>` +
            `<span class="ta-mbar-val">${escapeHtml(row.annualLabel)} (${escapeHtml(row.pctLabel)})</span>` +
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

  const DOT_COLORS = [
    'var(--accent)',
    'var(--chart-super)',
    'var(--warn)',
    'var(--chart-super-sac)',
    'var(--danger)',
    '#14b8a6',
    '#ec4899',
  ];

  function syncExpandUi(labels) {
    elTableCard?.classList.toggle('is-expanded', isTableExpanded);
    elExtraCollapse?.setAttribute('aria-hidden', isTableExpanded ? 'false' : 'true');
    if (elToggleExpand) {
      elToggleExpand.setAttribute('aria-expanded', isTableExpanded ? 'true' : 'false');
    }
    if (elToggleExpandText && labels) {
      elToggleExpandText.textContent = isTableExpanded
        ? labels.collapseTableBtn
        : labels.expandTableBtn;
    }
  }

  function renderCategoryRow(cat, rankIndex, labels) {
    const dotColor = rankIndex < DOT_COLORS.length ? DOT_COLORS[rankIndex] : 'var(--text-3)';
    return (
      `<tr>` +
      `<td class="t-rank t-num">${rankIndex + 1}</td>` +
      `<td class="t-cat"><span class="t-cat-wrap"><i class="t-cat-dot" style="background:${dotColor};"></i><span>${escapeHtml(getCategoryDisplayName(cat, lang))}</span></span></td>` +
      `<td class="t-right t-num t-pct">${cat.displayPercentage.toFixed(2)}%</td>` +
      `<td class="t-right t-num t-strong" data-col-label="${escapeHtml(labels.colAnnual)}">${formatAud2(cat.annual)}</td>` +
      `<td class="t-right t-num" data-col-label="${escapeHtml(labels.colMonthly)}">${formatAud2(cat.monthly)}</td>` +
      `<td class="t-right t-num" data-col-label="${escapeHtml(labels.colWeekly)}">${formatAud2(cat.weekly)}</td>` +
      `<td class="t-right t-num t-muted" data-col-label="${escapeHtml(labels.colDaily)}">${formatAud2(cat.daily)}</td>` +
      `</tr>`
    );
  }

  function renderTable(allocation, labels) {
    const topCats = allocation.categories.slice(0, 6);
    const restCats = allocation.categories.slice(6);

    elTableStack?.classList.toggle(
      'is-wide-nums',
      formatAud2(allocation.totals.annual).length >= 9
    );

    if (elTableBodyTop) {
      elTableBodyTop.innerHTML = topCats
        .map((cat, idx) => renderCategoryRow(cat, idx, labels))
        .join('');
    }

    if (elTableBodySummary && restCats.length > 0) {
      const restPct = restCats.reduce((s, c) => s + c.displayPercentage, 0);
      const restAnnual = restCats.reduce((s, c) => s + c.annual, 0);
      const restMonthly = restCats.reduce((s, c) => s + c.monthly, 0);
      const restWeekly = restCats.reduce((s, c) => s + c.weekly, 0);
      const restDaily = restCats.reduce((s, c) => s + c.daily, 0);
      elTableBodySummary.innerHTML =
        `<tr class="t-summary-row" data-ta-expand-row="true">` +
        `<td class="t-rank t-num">7–14</td>` +
        `<td class="t-cat t-muted"><span class="t-cat-wrap"><i class="t-cat-dot" style="background:var(--text-3);"></i><span>${escapeHtml(labels.remainingSummaryLabel)}</span></span></td>` +
        `<td class="t-right t-num t-muted">${restPct.toFixed(2)}%</td>` +
        `<td class="t-right t-num t-muted" data-col-label="${escapeHtml(labels.colAnnual)}">${formatAud2(restAnnual)}</td>` +
        `<td class="t-right t-num t-muted" data-col-label="${escapeHtml(labels.colMonthly)}">${formatAud2(restMonthly)}</td>` +
        `<td class="t-right t-num t-muted" data-col-label="${escapeHtml(labels.colWeekly)}">${formatAud2(restWeekly)}</td>` +
        `<td class="t-right t-num t-muted" data-col-label="${escapeHtml(labels.colDaily)}">${formatAud2(restDaily)}</td>` +
        `</tr>`;
    }

    if (elTableBodyExtra) {
      elTableBodyExtra.innerHTML = restCats
        .map((cat, idx) => renderCategoryRow(cat, idx + 6, labels))
        .join('');
    }

    if (elTotAnnual) elTotAnnual.setAttribute('data-col-label', labels.colAnnual);
    if (elTotMonthly) elTotMonthly.setAttribute('data-col-label', labels.colMonthly);
    if (elTotWeekly) elTotWeekly.setAttribute('data-col-label', labels.colWeekly);
    if (elTotDaily) elTotDaily.setAttribute('data-col-label', labels.colDaily);

    syncExpandUi(labels);
  }

  function syncSliderTicks(maxVal) {
    if (!elSliderTicks) return;
    const safeMax = Math.max(300000, maxVal);
    elSliderTicks.innerHTML =
      `<span>$0</span>` +
      `<span>$${Math.round(safeMax / 3 / 1000)}k</span>` +
      `<span>$${Math.round((safeMax * 2) / 3 / 1000)}k</span>` +
      `<span>$${Math.round(safeMax / 1000)}k</span>`;
  }

  function cancelSliderAnim() {
    if (sliderAnimFrame !== null) {
      cancelAnimationFrame(sliderAnimFrame);
      sliderAnimFrame = null;
    }
    if (elSlider) {
      elSlider.max = String(currentSliderMax);
      elSlider.step = '1000';
      currentSliderVisualMax = currentSliderMax;
    }
  }

  function applySliderVisual(val, maxVal) {
    if (!elSlider) return;
    const safeMax = Math.max(1000, maxVal);
    const clamped = Math.min(safeMax, Math.max(0, val));
    elSlider.max = String(safeMax);
    elSlider.value = String(clamped);
    const pct = Math.min(100, (clamped / safeMax) * 100);
    elSlider.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
    currentSliderVisualVal = clamped;
    currentSliderVisualMax = safeMax;
  }

  function animateSliderTo(targetVal, targetMax, durationMs = 320) {
    if (!elSlider) return;
    if (sliderAnimFrame !== null) {
      cancelAnimationFrame(sliderAnimFrame);
      sliderAnimFrame = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const fromVal = currentSliderVisualVal;
    const fromMax = currentSliderVisualMax;

    if (
      prefersReduced ||
      (Math.abs(targetVal - fromVal) < 1 && Math.abs(targetMax - fromMax) < 1)
    ) {
      elSlider.step = '1000';
      applySliderVisual(targetVal, targetMax);
      syncSliderTicks(targetMax);
      return;
    }

    elSlider.step = 'any';
    const startTime = performance.now();

    function tick(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = easeOutCubic(t);
      const v = fromVal + (targetVal - fromVal) * eased;
      const m = fromMax + (targetMax - fromMax) * eased;

      applySliderVisual(v, m);
      syncSliderTicks(Math.round(m / 1000) * 1000);

      if (t < 1) {
        sliderAnimFrame = requestAnimationFrame(tick);
      } else {
        sliderAnimFrame = null;
        elSlider.step = '1000';
        applySliderVisual(targetVal, targetMax);
        syncSliderTicks(targetMax);
      }
    }

    sliderAnimFrame = requestAnimationFrame(tick);
  }

  function syncSlider(salary, { fromSlider = false, instant = false } = {}) {
    const safeVal = Math.max(0, Math.round(salary || 0));
    if (elSliderVal) elSliderVal.textContent = formatAudWhole(safeVal);
    if (!elSlider || fromSlider) return;

    const neededMax = Math.max(300000, Math.ceil((safeVal * 1.1) / 50000) * 50000);
    const maxChanged = neededMax !== currentSliderMax;
    currentSliderMax = neededMax;
    const clampedTarget = Math.min(currentSliderMax, safeVal);

    if (!instant && (maxChanged || Math.abs(clampedTarget - currentSliderVisualVal) > 5000)) {
      animateSliderTo(clampedTarget, currentSliderMax, maxChanged ? 320 : 240);
    } else {
      cancelSliderAnim();
      applySliderVisual(clampedTarget, currentSliderMax);
      syncSliderTicks(currentSliderMax);
    }
  }

  function update({ fromSlider = false, instant = false } = {}) {
    const labels = getTaxAllocationLabels(lang);
    const rawSalary = elSalary ? parseFormattedNumber(elSalary.value) : DEFAULT_TAX_ALLOCATION_SALARY;
    const salary = Number.isFinite(rawSalary) ? Math.max(0, rawSalary) : 0;

    const salaryRes = calculateAuSalary({
      mode: 'annual',
      amount: salary,
      financialYear,
      residency,
    });
    const canApplyMedicare = Boolean(salaryRes.applicable?.medicareLevy);
    if (elMedicareToggle) {
      elMedicareToggle.disabled = !canApplyMedicare;
      elMedicareToggle.checked = canApplyMedicare && includeMedicareLevy;
    }
    elMedicareWrap?.classList.toggle('is-disabled', !canApplyMedicare);

    const effectiveIncludeMedicare = canApplyMedicare && includeMedicareLevy;
    const allocation = calculateTaxAllocation(salaryRes, {
      includeMedicareLevy: effectiveIncludeMedicare,
    });

    const topCat = allocation.categories[0];
    const effectivePct =
      salaryRes.annual.gross > 0
        ? ((allocation.totals.annual / salaryRes.annual.gross) * 100).toFixed(1)
        : '0.0';

    if (elHeroKicker) {
      elHeroKicker.textContent = effectiveIncludeMedicare
        ? labels.heroKickerWithMedicare
        : labels.heroKickerIncomeOnly;
    }
    if (elHeroTotal) elHeroTotal.textContent = formatAudWhole(allocation.totals.annual);
    if (elStatMonthly) elStatMonthly.textContent = formatAud2(allocation.totals.monthly);
    if (elStatDaily) elStatDaily.textContent = formatAud2(allocation.totals.daily);
    if (elStatEffectiveRate) elStatEffectiveRate.textContent = `${effectivePct}%`;

    syncSlider(salary, { fromSlider, instant });
    renderChart(allocation);
    renderTable(allocation, labels);

    if (elTotAnnual) elTotAnnual.textContent = formatAud2(allocation.totals.annual);
    if (elTotMonthly) elTotMonthly.textContent = formatAud2(allocation.totals.monthly);
    if (elTotWeekly) elTotWeekly.textContent = formatAud2(allocation.totals.weekly);
    if (elTotDaily) elTotDaily.textContent = formatAud2(allocation.totals.daily);

    if (elBackCta) {
      elBackCta.setAttribute(
        'href',
        localizePath('/au', lang, {
          ...(salary > 0 ? { salary: Math.round(salary) } : {}),
          year: financialYear,
          residency,
        })
      );
    }
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getTaxAllocationLabels(lang);

    document.title = labels.pageTitle;
    const headingEl = document.querySelector('[data-ta-page="heading"]');
    if (headingEl) headingEl.textContent = labels.heading;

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
      const m = text.match(/^(.*?)\s*([（(][^）)]+[）)]|\b417\/462\b)\s*$/);
      if (m) {
        el.innerHTML = `<span class="res-main">${m[1]}</span><span class="res-sub"> ${m[2]}</span>`;
      } else {
        el.innerHTML = `<span class="res-main">${text}</span>`;
      }
    });

    update();
  }

  resBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-ta-res');
      if (!next || next === residency) return;
      residency = normalizeResidency(next);
      syncResidencyUi();
      update();
    });
  });

  const elRecentRow = root.querySelector('[data-el="recent-row"]');
  const recentSalaries = bindAnnualRecentSalaries(elSalary, elRecentRow, {
    onSelect(val) {
      if (elSalary) setFormattedInputValue(elSalary, val);
      update();
    },
  });

  if (elSalary) {
    elSalary.addEventListener('input', () => update());
    elSalary.addEventListener('change', () => update());
  }

  if (elSlider) {
    elSlider.addEventListener('pointerdown', cancelSliderAnim);
    elSlider.addEventListener('input', () => {
      cancelSliderAnim();
      const val = Math.max(0, Number(elSlider.value) || 0);
      applySliderVisual(val, currentSliderMax);
      if (elSalary) setFormattedInputValue(elSalary, val);
      update({ fromSlider: true });
    });
    elSlider.addEventListener('change', () => {
      recentSalaries.commit(elSlider.value);
      update();
    });
  }

  if (elToggleExpand) {
    elToggleExpand.addEventListener('click', () => {
      isTableExpanded = !isTableExpanded;
      syncExpandUi(getTaxAllocationLabels(lang));
    });
  }

  if (elTableBodySummary) {
    elTableBodySummary.addEventListener('click', (e) => {
      if (e.target.closest('[data-ta-expand-row]')) {
        isTableExpanded = true;
        syncExpandUi(getTaxAllocationLabels(lang));
      }
    });
  }

  if (elMedicareToggle) {
    elMedicareToggle.addEventListener('change', () => {
      includeMedicareLevy = Boolean(elMedicareToggle.checked);
      update();
    });
  }

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) applyLanguage(e.detail.lang);
  });

  applyUrlParams();
  if (elSalary && elSalary.value.trim() === '') {
    setFormattedInputValue(elSalary, DEFAULT_TAX_ALLOCATION_SALARY);
  }
  update({ instant: true });

  bindResponsiveChartRedraw(elChartSvg?.parentElement || elChartSvg, () => update({ instant: true }));
}

export function initTaxAllocationExplorers() {
  document.querySelectorAll('[data-tax-alloc-root]').forEach(initSingleExplorer);
}
