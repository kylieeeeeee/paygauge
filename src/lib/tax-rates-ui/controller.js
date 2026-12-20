// src/lib/tax-rates-ui/controller.js
// Client-side controller for the standalone /au/tax-rates explorer.
// Hydrates ?salary=&year=&residency= URL params, renders pure SVG step + effective
// rate chart with smooth clip animations, updates bracket tables, rule cards,
// historical Stage 3 reform comparisons, return CTA link, and live EN/zh-TW copy.

import { formatAud } from '../au-tax.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import { localizePath, normalizeLocale, useTranslations } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { bindAnnualRecentSalaries } from '../recent-salaries.js';
import {
  DEFAULT_TAX_RATES_SALARY,
  buildTaxRatesStepChartGeometry,
  getHistoricalTaxComparison,
  getTaxRulesSummary,
  normalizeFinancialYear,
  normalizeResidency,
} from '../au/tax-rates-data.js';
import {
  formatBracketFormula,
  formatBracketRange,
  formatFyDisplay,
  formatRuleCardsCopy,
  formatSignedAud,
  getRegimeLabel,
  getTaxRatesLabels,
} from '../au/tax-rates-i18n.js';

import {
  createDualCurveStepChartAnimator,
  easeOutCubic,
} from '../charts/tax-step-chart-animator.js';

let svgSeq = 0;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function deltaClass(val) {
  if (val > 0) return 'is-positive';
  if (val < 0) return 'is-negative';
  return '';
}

function createFyDropdown(wrapperEl, { onChange }) {
  const input = wrapperEl?.querySelector('input[type="hidden"]');
  const trigger = wrapperEl?.querySelector('[data-pg-trigger]');
  const textEl = wrapperEl?.querySelector('[data-pg-text]');
  const menu = wrapperEl?.querySelector('[data-pg-menu]');

  if (!wrapperEl || !input || !trigger || !menu) {
    return {
      getValue: () => '',
      setValue() {},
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
      const activeBtn = menu.querySelector('.pg-dd-option.active');
      activeBtn?.scrollIntoView({ block: 'nearest' });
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
      if (isMatch) {
        matchedLabel = btn.querySelector('span')?.textContent ?? matchedLabel;
      }
    });
    if (textEl) textEl.textContent = matchedLabel;
    if (emit && changed) {
      onChange?.(valStr);
    }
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

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const opts = getOptionButtons();
      const curIdx = opts.findIndex((o) => o.getAttribute('data-pg-option') === input.value);
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      opts[(curIdx + delta + opts.length) % opts.length]?.focus();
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

  document.addEventListener('click', (e) => {
    if (wrapperEl.classList.contains('is-open') && !wrapperEl.contains(e.target)) {
      setOpen(false);
    }
  });

  return {
    getValue: () => input.value,
    setValue: (val) => selectValue(val, { emit: false }),
    close: () => setOpen(false),
    isOpen: () => wrapperEl.classList.contains('is-open'),
  };
}

function initSingleExplorer(root) {
  if (root.dataset.trInitialized === 'true') return;
  root.dataset.trInitialized = 'true';

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let financialYear = normalizeFinancialYear(root.getAttribute('data-financial-year'));
  let residency = normalizeResidency(root.getAttribute('data-residency'));

  const uid = ++svgSeq;
  const gradId = `tr-step-grad-live-${uid}`;
  const clipId = `tr-step-clip-live-${uid}`;

  const elResTabs = root.querySelector('[data-tr-res-tabs]');
  const resBtns = [...root.querySelectorAll('[data-tr-res]')];
  const elSalary = root.querySelector('[data-tr="salary"]');
  const elRecentRow = root.querySelector('[data-el="recent-row"]');
  const elSlider = root.querySelector('[data-tr="slider"]');
  const elSliderVal = root.querySelector('[data-tr="slider-value"]');
  const elSliderTicks = root.querySelector('[data-tr="slider-ticks"]');
  const elSvg = root.querySelector('[data-tr="svg"]');
  const elBracketsTbody = root.querySelector('[data-tr="brackets-tbody"]');
  const elRowIndicator = root.querySelector('[data-tr="row-indicator"]');
  const elWhmNote = root.querySelector('[data-tr="whm-note"]');
  const elReformTbody = root.querySelector('[data-tr="reform-tbody"]');
  const elBackCta = root.querySelector('[data-tr="back-cta"]');

  attachCurrencyInputFormatting(elSalary);

  const fyDropdown = createFyDropdown(root.querySelector('[data-pg-dropdown="financialYear"]'), {
    onChange(nextFy) {
      financialYear = normalizeFinancialYear(nextFy);
      root.setAttribute('data-financial-year', financialYear);
      update();
    },
  });

  const setOut = (key, val) => {
    const el = root.querySelector(`[data-tr-out="${key}"]`);
    if (el) el.textContent = val;
  };

  // Brackets table sliding indicator state
  let lastBracketsTableKey = `${financialYear}:${residency}:${lang}`;
  let hasPositionedIndicator = false;

  function syncRowIndicator({ instant = false } = {}) {
    if (!elRowIndicator || !elBracketsTbody) return;
    const activeRow = elBracketsTbody.querySelector('tr.is-current');
    if (!activeRow) {
      elRowIndicator.classList.remove('is-visible');
      return;
    }

    const disableAnim = instant || !hasPositionedIndicator;
    if (disableAnim) {
      elRowIndicator.classList.add('no-anim');
    }

    elRowIndicator.style.transform = `translateY(${activeRow.offsetTop}px)`;
    elRowIndicator.style.height = `${activeRow.offsetHeight}px`;
    elRowIndicator.classList.add('is-visible');

    if (disableAnim) {
      void elRowIndicator.offsetHeight;
      elRowIndicator.classList.remove('no-anim');
    }
    hasPositionedIndicator = true;
  }

  // SVG chart animation controller (shared with Taiwan /tw/tax-rates)
  const chartAnimator = createDualCurveStepChartAnimator({
    svgEl: elSvg,
    gradId,
    clipId,
    dataPrefix: 'tr',
    getScheduleMeta: (chart) => ({
      fyResKey: `${chart.snapshot.financialYear}:${chart.snapshot.residency}`,
      xMax: chart.xMax,
      salary: chart.snapshot.salary,
      isTopBracket: chart.snapshot.bracketInfo.isTopBracket,
      currentBracketIndex: chart.snapshot.bracketInfo.currentIndex,
    }),
    buildGeometryForDomain: ({ salary: targetSalary, xMaxOverride, context }) =>
      buildTaxRatesStepChartGeometry({
        salary: targetSalary,
        financialYear: context.financialYear,
        residency: context.residency,
        xMaxOverride,
        compact: isCompactChartViewport(),
      }),
    formatMarkerTag: (chart) => {
      const snap = chart.snapshot;
      return `${chart.userSalaryCompact} (${snap.marginalPct}% / ${snap.effectiveIncomeTaxRate.toFixed(1)}%)`;
    },
  });

  function cancelDomainAnim() {
    chartAnimator.cancelDomainAnim();
  }

  function renderChart(chart, { instant = false } = {}) {
    chartAnimator.render(chart, {
      instant,
      context: {
        financialYear: chart.snapshot.financialYear,
        residency: chart.snapshot.residency,
      },
    });
  }

  function syncResidencyUi() {
    root.setAttribute('data-residency', residency);
    const activeIdx = residency === 'whm' ? '1' : residency === 'non_resident' ? '2' : '0';
    if (elResTabs) elResTabs.setAttribute('data-active-index', activeIdx);
    resBtns.forEach((btn) => {
      const active = btn.getAttribute('data-tr-res') === residency;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const yearParam = params.get('year');
      if (yearParam) {
        financialYear = normalizeFinancialYear(yearParam);
        fyDropdown.setValue(financialYear);
        root.setAttribute('data-financial-year', financialYear);
      }

      const resParam = params.get('residency');
      if (resParam) {
        residency = normalizeResidency(resParam);
        syncResidencyUi();
      }

      const salaryRaw = params.get('salary');
      if (salaryRaw !== null && salaryRaw.trim() !== '') {
        const parsed = Number(salaryRaw);
        if (Number.isFinite(parsed) && parsed >= 0 && elSalary) {
          setFormattedInputValue(elSalary, Math.round(parsed));
        }
      }
    } catch {
      // Ignore malformed URL query parameters
    }
  }

  // Slider animation state (exact match to VisualDashboard 60fps tween & recoil)
  let currentSliderMax = Number(elSlider?.max) || 300000;
  let currentSliderVisualVal = Number(elSlider?.value) || 0;
  let currentSliderVisualMax = currentSliderMax;
  let sliderAnimFrame = null;

  function syncSliderTicks(maxVal) {
    if (!elSliderTicks) return;
    const spans = elSliderTicks.querySelectorAll('span');
    if (spans.length === 4) {
      spans[0].textContent = '$0';
      spans[1].textContent = `$${Math.round(maxVal / 3 / 1000)}k`;
      spans[2].textContent = `$${Math.round((maxVal * 2) / 3 / 1000)}k`;
      spans[3].textContent = `$${Math.round(maxVal / 1000)}k`;
    }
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

  function syncSliderUi(salary, { isDragging = false } = {}) {
    const safeVal = Math.max(0, Math.round(salary || 0));
    if (elSliderVal) elSliderVal.textContent = formatAud(safeVal);
    if (!elSlider || isDragging) return;

    const neededMax = Math.max(300000, Math.ceil((safeVal * 1.1) / 50000) * 50000);
    const maxChanged = neededMax !== currentSliderMax;
    currentSliderMax = neededMax;
    const clampedTarget = Math.min(currentSliderMax, safeVal);

    if (maxChanged || Math.abs(clampedTarget - currentSliderVisualVal) > 5000) {
      animateSliderTo(clampedTarget, currentSliderMax, maxChanged ? 320 : 240);
    } else {
      cancelSliderAnim();
      applySliderVisual(clampedTarget, currentSliderMax);
      syncSliderTicks(currentSliderMax);
    }
  }

  function update({ isSliderDragging = false } = {}) {
    const labels = getTaxRatesLabels(lang);
    const salary = parseFormattedNumber(elSalary?.value);
    syncSliderUi(salary, { isDragging: isSliderDragging });
    // Keep chart X-axis locked during active slider drag so releasing recoils smoothly in sync with the slider
    const currentVisualXMax = chartAnimator.getCurrentVisualXMax();
    const dragXMaxOverride =
      isSliderDragging && currentVisualXMax !== null && salary <= currentVisualXMax
        ? currentVisualXMax
        : null;
    const isCompact = isCompactChartViewport();
    const chart = buildTaxRatesStepChartGeometry({
      salary,
      financialYear,
      residency,
      xMaxOverride: dragXMaxOverride,
      compact: isCompact,
    });
    const snap = chart.snapshot;
    const rules = getTaxRulesSummary(financialYear, residency, salary);
    const comparison = getHistoricalTaxComparison({
      salary,
      residency,
      selectedYear: financialYear,
    });

    const fyDisp = formatFyDisplay(snap.financialYear);

    // Hero KPIs
    setOut('heroMarginal', `${snap.marginalPct}%`);
    setOut('statEffective', `${snap.effectiveIncomeTaxRate.toFixed(2)}%`);
    setOut(
      'statEffectiveSub',
      snap.hasMedicareLevy
        ? `${labels.inclMedicarePrefix} ${snap.effectiveTotalTaxRate.toFixed(2)}%`
        : labels.medicareExemptShort
    );
    setOut('statIncomeTax', formatAud(snap.calc.annual.incomeTax));
    setOut(
      'statIncomeTaxSub',
      snap.calc.annual.lito > 0
        ? `${labels.litoAppliedPrefix} -${formatAud(snap.calc.annual.lito)}`
        : `${formatAud(snap.calc.monthly.incomeTax)} / ${lang === 'zh-TW' ? '月' : 'mo'}`
    );
    setOut('statTakeHome', formatAud(snap.calc.annual.netPay));
    setOut(
      'statTakeHomeSub',
      snap.hasMedicareLevy ? labels.medicareIncludedShort : labels.medicareExemptShort
    );

    // Pure SVG Chart
    renderChart(chart, { instant: isSliderDragging });

    // Income Tax Brackets Table (reuse rows for smooth sliding highlight animation)
    if (elBracketsTbody) {
      const tableKey = `${snap.financialYear}:${snap.residency}:${lang}`;
      const existingRows = elBracketsTbody.querySelectorAll('tr');
      const needsRebuild =
        tableKey !== lastBracketsTableKey || existingRows.length !== snap.bracketRows.length;

      if (needsRebuild) {
        lastBracketsTableKey = tableKey;
        elBracketsTbody.innerHTML = snap.bracketRows
          .map((row) => {
            const cls = row.isCurrent ? 'is-current' : '';
            return (
              `<tr class="${cls}" data-bracket-idx="${row.index}">` +
              `<td class="t-range"><span>${escapeHtml(formatBracketRange(lang, row.threshold, row.limit))}</span>` +
              `<span class="tr-active-badge" aria-hidden="${row.isCurrent ? 'false' : 'true'}">${escapeHtml(labels.badgeCurrent)}</span></td>` +
              `<td class="t-right t-rate">${row.ratePct}%</td>` +
              `<td class="t-formula">${escapeHtml(formatBracketFormula(lang, row))}</td>` +
              `</tr>`
            );
          })
          .join('');
      } else {
        snap.bracketRows.forEach((row, i) => {
          const tr = existingRows[i];
          if (!tr) return;
          tr.classList.toggle('is-current', row.isCurrent);
          const badge = tr.querySelector('.tr-active-badge');
          if (badge) badge.setAttribute('aria-hidden', row.isCurrent ? 'false' : 'true');
        });
      }
      syncRowIndicator({ instant: needsRebuild });
    }

    if (elWhmNote) elWhmNote.style.display = snap.whmProvisionalFrom ? '' : 'none';

    // Rule Cards (6/5 cards in 3-col grid for residents; 2 symmetric cards in 2-col grid for WHM / non-residents)
    const rulesGridEl = root.querySelector('[data-tr="rules-grid"]');
    const ruleCards = formatRuleCardsCopy(lang, rules);
    if (rulesGridEl) {
      rulesGridEl.classList.toggle('is-two-col', rules.applicable?.taxRatesCardLayout === '2col');
      rulesGridEl.innerHTML = ruleCards
        .map(
          (c) =>
            `<article class="rule-card" data-rule-card="${escapeHtml(c.id)}">` +
            `<div class="rule-top">` +
            `<h3 class="rule-title" data-rule-field="title">${escapeHtml(c.title)}</h3>` +
            `<div class="rule-headline is-${escapeHtml(c.accent)}" data-rule-field="headline">${escapeHtml(c.headline)}</div>` +
            `</div>` +
            `<p class="rule-detail" data-rule-field="detail">${escapeHtml(c.detail)}</p>` +
            `</article>`
        )
        .join('');
    }

    // Historical Tax Reform Comparison
    if (elReformTbody) {
      elReformTbody.innerHTML = comparison.rows
        .map((r) => {
          const diffCls = r.isBaseline ? 't-muted' : deltaClass(r.netDiffVs2324);
          const diffText = r.isBaseline ? labels.baselineTag : formatSignedAud(r.netDiffVs2324);
          return (
            `<tr class="${r.isSelected ? 'is-selected' : ''}" data-reform-fy="${r.financialYear}">` +
            `<td class="t-fy"><span class="fy-label">${formatFyDisplay(r.financialYear)}</span></td>` +
            `<td><span class="regime-pill is-${r.regimeKey}">${escapeHtml(getRegimeLabel(lang, r.regimeKey))}</span></td>` +
            `<td class="t-right t-num">${r.marginalPct}%</td>` +
            `<td class="t-right t-num">${formatAud(r.incomeTax)}</td>` +
            `<td class="t-right t-num">${formatAud(r.medicareLevy)}</td>` +
            `<td class="t-right t-num t-strong">${formatAud(r.netPay)}</td>` +
            `<td class="t-right t-num ${diffCls}">${escapeHtml(diffText)}</td>` +
            `<td class="t-right t-num t-super">${formatAud(r.superannuation)} (${r.superRatePct}%)</td>` +
            `</tr>`
          );
        })
        .join('');
    }

    // Bottom Full Salary Calculator CTA
    if (elBackCta) {
      elBackCta.setAttribute(
        'href',
        localizePath('/au', lang, {
          ...(salary > 0 ? { salary: Math.round(salary) } : {}),
          year: snap.financialYear,
          residency: snap.residency,
        })
      );
    }

    // Sync BaseLayout ATO footer (official data source & applicable financial years)
    const { t } = useTranslations(lang);
    document.querySelectorAll('[data-fy-footer]').forEach((el) => {
      el.textContent = t('footers.taxRates', { fyDisplay: fyDisp });
    });
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getTaxRatesLabels(lang);

    document.title = labels.pageTitle;
    const headingEl = document.querySelector('[data-tr-page="heading"]');
    if (headingEl) headingEl.textContent = labels.heading;

    root.querySelectorAll('[data-tr-i18n]').forEach((el) => {
      const key = el.getAttribute('data-tr-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    root.querySelectorAll('[data-tr-i18n-res]').forEach((el) => {
      const key = el.getAttribute('data-tr-i18n-res');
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

  // Event bindings
  resBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-tr-res');
      if (!next || next === residency) return;
      residency = normalizeResidency(next);
      syncResidencyUi();
      update();
    });
  });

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
    elSlider.addEventListener('pointerdown', () => {
      cancelSliderAnim();
      cancelDomainAnim();
    });
    elSlider.addEventListener('input', () => {
      cancelSliderAnim();
      const val = Math.max(0, Number(elSlider.value) || 0);
      const pct = currentSliderMax > 0 ? Math.min(100, (val / currentSliderMax) * 100) : 0;
      elSlider.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
      currentSliderVisualVal = val;
      currentSliderVisualMax = currentSliderMax;
      if (elSliderVal) elSliderVal.textContent = formatAud(val);
      if (elSalary) setFormattedInputValue(elSalary, val);
      update({ isSliderDragging: true });
    });
    elSlider.addEventListener('change', () => {
      recentSalaries.commit(elSlider.value);
      update({ isSliderDragging: false });
    });
  }

  window.addEventListener('resize', () => syncRowIndicator({ instant: true }));

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) {
      applyLanguage(e.detail.lang);
    }
  });

  applyUrlParams();
  if (elSalary && elSalary.value.trim() === '') {
    setFormattedInputValue(elSalary, DEFAULT_TAX_RATES_SALARY);
  }
  update();

  bindResponsiveChartRedraw(elSvg?.parentElement || elSvg, () => update({ isSliderDragging: true }));
}

export function initTaxRatesExplorers() {
  document.querySelectorAll('[data-tax-rates-root]').forEach(initSingleExplorer);
}
