// src/lib/tw/tw-tax-rates-ui.js
// Interactive controller for the ROC (Taiwan) Tax Rates page (/tw/tax-rates).
// Supports 38-year historical Individual Income Tax (1990–2027 / ROC 79–116),
// 6 major Taiwan tax reform milestones with click-to-jump comparison,
// and AU-unified 60fps dual-curve SVG step + effective tax rate animations.

import { DEFAULT_TW_TAX_YEAR, formatTwd } from './tw-tax.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import {
  TW_HISTORICAL_TAX_SCHEDULES,
  getTwTaxReformTimelineComparison,
} from './tw-historical-tax-data.js';
import {
  DEFAULT_TW_TAX_RATES_SALARY,
  buildTwTaxRatesStepChartGeometry,
  getTwSliderMaxForSalary,
  getTwTaxRatesSnapshot,
  isTwFullSocialInsuranceYear,
  normalizeTwResidency,
  normalizeTwTaxRatesYear,
} from './tw-insights.js';
import {
  formatSignedTwd,
  formatTwBracketRange,
  formatTwCompactTwd,
  formatTwRuleCardsCopy,
  formatTwYearOption,
  getTwTaxRatesLabels,
  interpolateTw,
} from './tw-i18n.js';
import { normalizeLocale, useTranslations } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import {
  createDualCurveStepChartAnimator,
  easeOutCubic,
  prefersReducedMotion,
} from '../charts/tax-step-chart-animator.js';

let svgSeq = 0;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtRateNum(decimal) {
  const pct = Math.round(decimal * 10000) / 100;
  return String(pct);
}

function formatMilestoneYear(m, lang) {
  const code = normalizeLocale(lang);
  if (code === 'zh-TW') return `${m.year} (民國 ${m.rocYear})`;
  if (code === 'zh-CN') return `${m.year} (民国 ${m.rocYear})`;
  return `${m.year} (ROC ${m.rocYear})`;
}

/**
 * Compatibility wrapper returning unified TW dual-curve SVG geometry across 1990–2027.
 */
export function buildTwStepChartGeometry({
  salary = DEFAULT_TW_TAX_RATES_SALARY,
  year = DEFAULT_TW_TAX_YEAR,
  residency = 'resident',
  xMaxOverride = null,
} = {}) {
  return buildTwTaxRatesStepChartGeometry({ salary, year, residency, xMaxOverride });
}

function initSingleTwTaxRates(root) {
  if (root.dataset.twTrInit === 'true') return;
  root.dataset.twTrInit = 'true';

  let currentLang = normalizeLocale(root.getAttribute('data-lang'));
  let year = normalizeTwTaxRatesYear(root.getAttribute('data-year') || DEFAULT_TW_TAX_YEAR);
  let residency = normalizeTwResidency(root.getAttribute('data-residency') || 'resident');
  if (!isTwFullSocialInsuranceYear(year)) residency = 'resident';

  const uid = ++svgSeq;
  const gradId = `tw-tr-step-grad-live-${uid}`;
  const clipId = `tw-tr-step-clip-live-${uid}`;

  const elResTabs = root.querySelector('[data-twtr="res-tabs"]');
  const elYearInput = root.querySelector('[data-twtr="year"]');
  const elYearDropdown = root.querySelector('[data-pg-dropdown="year"]');
  const elYearTrigger = elYearDropdown?.querySelector('[data-pg-trigger]');
  const elYearTriggerText = elYearDropdown?.querySelector('[data-pg-text]');
  const elYearMenu = elYearDropdown?.querySelector('[data-pg-menu]');
  const elSalary = root.querySelector('[data-twtr="salary"]');
  const elQuickRow = root.querySelector('[data-twtr="quick-row"]');
  const elSlider = root.querySelector('[data-twtr="slider"]');
  const elSliderVal = root.querySelector('[data-twtr="slider-value"]');
  const elSliderTicks = root.querySelector('[data-twtr="slider-ticks"]');
  const elSvg = root.querySelector('[data-twtr="svg"]');
  const elChartSection = root.querySelector('[data-twtr="chart-section"]');
  const elRulesGrid = root.querySelector('[data-twtr="rules-grid"]');
  const elBracketsBody = root.querySelector('[data-twtr="brackets-tbody"]');
  const elRowIndicator = root.querySelector('[data-twtr="row-indicator"]');
  const elReformCard = root.querySelector('[data-twtr="reform-card"]');
  const elReformTbody = root.querySelector('[data-twtr="reform-tbody"]');
  const out = (name) => root.querySelector(`[data-twtr-out="${name}"]`);

  attachCurrencyInputFormatting(elSalary);

  // Shared AU & TW 60fps dual-curve SVG animator
  const chartAnimator = createDualCurveStepChartAnimator({
    svgEl: elSvg,
    gradId,
    clipId,
    dataPrefix: 'tr',
    getScheduleMeta: (chart) => ({
      fyResKey: `${chart.snapshot.year}:${chart.snapshot.residency}`,
      xMax: chart.xMax,
      salary: chart.snapshot.salary,
      isTopBracket: chart.snapshot.bracketInfo.isTopBracket,
      currentBracketIndex: chart.snapshot.bracketInfo.currentIndex,
    }),
    buildGeometryForDomain: ({ salary: targetSalary, xMaxOverride, context }) =>
      buildTwTaxRatesStepChartGeometry({
        salary: targetSalary,
        year: context.year,
        residency: context.residency,
        xMaxOverride,
        compact: isCompactChartViewport(),
      }),
    formatMarkerTag: (chart) => {
      const snap = chart.snapshot;
      return `${chart.userSalaryCompact} (${snap.marginalPct}% / ${snap.effectiveIncomeTaxRate.toFixed(1)}%)`;
    },
  });

  // Smooth 60fps slider animation state (matching AU TaxRatesExplorer 1:1)
  let currentSliderMax = Number(elSlider?.max) || 6500000;
  let currentSliderVisualVal = Number(elSlider?.value) || 0;
  let currentSliderVisualMax = currentSliderMax;
  let sliderAnimFrame = null;

  function syncSliderTicks(maxVal) {
    if (!elSliderTicks) return;
    const spans = elSliderTicks.querySelectorAll('span');
    if (spans.length === 4) {
      spans[0].textContent = '$0';
      spans[1].textContent = formatTwCompactTwd(Math.round(maxVal / 3));
      spans[2].textContent = formatTwCompactTwd(Math.round((maxVal * 2) / 3));
      spans[3].textContent = formatTwCompactTwd(Math.round(maxVal));
    }
  }

  function cancelSliderAnim() {
    if (sliderAnimFrame !== null) {
      cancelAnimationFrame(sliderAnimFrame);
      sliderAnimFrame = null;
    }
    if (elSlider) {
      elSlider.max = String(currentSliderMax);
      elSlider.step = residency === 'nonResident' ? '10000' : '20000';
      currentSliderVisualMax = currentSliderMax;
    }
  }

  function applySliderVisual(val, maxVal) {
    if (!elSlider) return;
    const safeMax = Math.max(10000, maxVal);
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

    const fromVal = currentSliderVisualVal;
    const fromMax = currentSliderVisualMax;
    const stepStr = residency === 'nonResident' ? '10000' : '20000';

    if (
      prefersReducedMotion() ||
      (Math.abs(targetVal - fromVal) < 1 && Math.abs(targetMax - fromMax) < 1)
    ) {
      elSlider.step = stepStr;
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
      syncSliderTicks(Math.round(m / 10000) * 10000);

      if (t < 1) {
        sliderAnimFrame = requestAnimationFrame(tick);
      } else {
        sliderAnimFrame = null;
        elSlider.step = stepStr;
        applySliderVisual(targetVal, targetMax);
        syncSliderTicks(targetMax);
      }
    }
    sliderAnimFrame = requestAnimationFrame(tick);
  }

  function syncSliderUi(salary, defaultDomain, { isDragging = false } = {}) {
    const safeVal = Math.max(0, Math.round(salary || 0));
    if (elSliderVal) elSliderVal.textContent = formatTwd(safeVal);
    if (!elSlider || isDragging) return;

    const neededMax = getTwSliderMaxForSalary(safeVal, defaultDomain);
    const maxChanged = neededMax !== currentSliderMax;
    currentSliderMax = neededMax;
    const clampedTarget = Math.min(currentSliderMax, safeVal);

    if (maxChanged || Math.abs(clampedTarget - currentSliderVisualVal) > 40000) {
      animateSliderTo(clampedTarget, currentSliderMax, maxChanged ? 320 : 240);
    } else {
      cancelSliderAnim();
      applySliderVisual(clampedTarget, currentSliderMax);
      syncSliderTicks(currentSliderMax);
    }
  }

  // Brackets table sliding row indicator state
  let lastBracketsTableKey = '';
  let hasPositionedIndicator = false;

  function syncRowIndicator({ instant = false } = {}) {
    if (!elRowIndicator || !elBracketsBody) return;
    const activeRow = elBracketsBody.querySelector('tr.is-current');
    if (!activeRow) {
      elRowIndicator.classList.remove('is-visible');
      return;
    }

    const disableAnim = instant || !hasPositionedIndicator;
    if (disableAnim) elRowIndicator.classList.add('no-anim');

    elRowIndicator.style.transform = `translateY(${activeRow.offsetTop}px)`;
    elRowIndicator.style.height = `${activeRow.offsetHeight}px`;
    elRowIndicator.classList.add('is-visible');

    if (disableAnim) {
      void elRowIndicator.offsetHeight;
      elRowIndicator.classList.remove('no-anim');
    }
    hasPositionedIndicator = true;
  }

  function syncUrlQuery(salary) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('year', year);
      url.searchParams.set('residency', residency);
      if (salary > 0) url.searchParams.set('salary', String(Math.round(salary)));
      else url.searchParams.delete('salary');
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history API restrictions
    }
  }

  function hydrateFromQuery() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qYear = params.get('year');
      if (qYear) {
        year = normalizeTwTaxRatesYear(qYear);
      }
      const qRes = params.get('residency');
      if (qRes === 'nonResident' || qRes === 'non_resident') {
        residency = isTwFullSocialInsuranceYear(year) ? 'nonResident' : 'resident';
      } else if (qRes === 'resident') {
        residency = 'resident';
      }
      const qSalary = params.get('salary');
      if (qSalary !== null && qSalary.trim() !== '') {
        const parsed = Number(qSalary);
        if (Number.isFinite(parsed) && parsed >= 0 && elSalary) {
          setFormattedInputValue(elSalary, Math.round(parsed));
        }
      }
    } catch {
      // Ignore malformed URL query parameters
    }
  }

  function closeYearDropdown() {
    if (!elYearDropdown) return;
    elYearDropdown.classList.remove('is-open');
    elYearTrigger?.setAttribute('aria-expanded', 'false');
  }

  function syncYearDropdownUi() {
    if (!elYearDropdown) return;
    if (elYearInput) elYearInput.value = year;
    root.setAttribute('data-year', year);
    if (elYearTriggerText) {
      elYearTriggerText.textContent = formatTwYearOption(currentLang, year);
    }
    elYearDropdown.querySelectorAll('[data-pg-option]').forEach((opt) => {
      const optVal = opt.getAttribute('data-pg-option');
      const isSelected = optVal === year;
      opt.classList.toggle('active', isSelected);
      opt.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      const span = opt.querySelector('span');
      if (span && optVal) {
        span.textContent = formatTwYearOption(currentLang, optVal);
      }
    });
  }

  function applyStaticI18n() {
    const tr = getTwTaxRatesLabels(currentLang);
    root.setAttribute('data-lang', currentLang);
    root.querySelectorAll('[data-twtr-i18n]').forEach((el) => {
      const key = el.getAttribute('data-twtr-i18n');
      if (key && tr[key] !== undefined) el.textContent = tr[key];
    });
    root.querySelectorAll('[data-twtr-i18n-res]').forEach((el) => {
      const key = el.getAttribute('data-twtr-i18n-res');
      if (!key || tr[key] === undefined) return;
      const text = String(tr[key]);
      const m = text.match(/^(.*?)\s*([（(][^）)]+[）)])\s*$/);
      if (m) {
        el.innerHTML = `<span class="res-main">${m[1]}</span><span class="res-sub"> ${m[2]}</span>`;
      } else {
        el.innerHTML = `<span class="res-main">${text}</span>`;
      }
    });
    const headingEl = document.querySelector('[data-twtr-page-heading]');
    if (headingEl) headingEl.textContent = tr.heading;
    document.title = tr.pageTitle;
    syncYearDropdownUi();
  }

  function render({ isSliderDragging = false, syncUrl = false } = {}) {
    const tr = getTwTaxRatesLabels(currentLang);
    const salary = parseFormattedNumber(elSalary?.value);

    // Ensure nonResident only applies on 2026-2027 (official withholding + social insurance years)
    if (!isTwFullSocialInsuranceYear(year) && residency !== 'resident') {
      residency = 'resident';
    }
    root.setAttribute('data-residency', residency);
    root.setAttribute('data-year', year);

    // Sync residency tabs
    if (elResTabs) {
      elResTabs.setAttribute('data-active-index', residency === 'nonResident' ? '1' : '0');
      elResTabs.querySelectorAll('[data-twtr-res]').forEach((btn) => {
        const active = btn.getAttribute('data-twtr-res') === residency;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    const currentVisualXMax = chartAnimator.getCurrentVisualXMax();
    const dragXMaxOverride =
      isSliderDragging && currentVisualXMax !== null && salary <= currentVisualXMax
        ? currentVisualXMax
        : null;

    const isCompact = isCompactChartViewport();
    const chart = buildTwTaxRatesStepChartGeometry({
      salary,
      year,
      residency,
      xMaxOverride: dragXMaxOverride,
      compact: isCompact,
    });
    const snap = chart.snapshot;
    const app = snap.applicable;

    syncSliderUi(salary, chart.defaultDomain, { isDragging: isSliderDragging });

    const setText = (k, v) => {
      const el = out(k);
      if (el) el.textContent = v;
    };

    // Hero KPI Card
    setText('hero-kicker', app.nonResidentWithholding ? tr.heroKickerNonRes : tr.heroKicker);
    setText('heroMarginal', `${snap.marginalPct}%`);
    setText('statEffective', `${snap.effectiveIncomeTaxRate.toFixed(2)}%`);
    setText('statIncomeTax', formatTwd(snap.calc.annual.incomeTax));
    setText('statTakeHome', formatTwd(snap.calc.annual.netPay));
    setText('statTakeHomeLabel', snap.isHistoricalOnly ? tr.statAfterTaxOnly : tr.statTakeHome);

    // Dual-Curve Step + Effective Rate SVG Chart (enabled for both Resident 5%–40% and Non-Resident 6%→18% cliff)
    if (elChartSection) {
      elChartSection.style.display = '';
    }
    setText(
      'chart-legend-marginal',
      app.nonResidentWithholding ? tr.colRateNonRes : tr.chartLegendMarginal
    );
    chartAnimator.render(chart, {
      instant: isSliderDragging,
      context: { year: snap.year, residency: snap.residency },
    });

    // Brackets / Withholding Table (reuse rows when year/residency/lang unchanged for smooth sliding highlight)
    setText('table-title', app.nonResidentWithholding ? tr.tableTitleNonRes : tr.tableTitle);
    setText('col-range', app.nonResidentWithholding ? tr.colRangeNonRes : tr.colRange);
    setText('col-rate', app.nonResidentWithholding ? tr.colRateNonRes : tr.colRate);
    setText('col-formula', app.nonResidentWithholding ? tr.colFormulaNonRes : tr.colFormula);

    if (elBracketsBody) {
      const tableKey = `${snap.year}:${snap.residency}:${currentLang}`;
      const existingRows = elBracketsBody.querySelectorAll('tr');
      const needsRebuild =
        tableKey !== lastBracketsTableKey || existingRows.length !== snap.bracketRows.length;

      if (needsRebuild) {
        lastBracketsTableKey = tableKey;
        if (app.nonResidentWithholding) {
          const th = snap.table.nonResidentWithholding.threshold;
          elBracketsBody.innerHTML = snap.bracketRows
            .map((r, idx) => {
              const range =
                idx === 0
                  ? interpolateTw(tr.upToLabel, { end: formatTwd(th) })
                  : interpolateTw(tr.overLabel, { start: formatTwd(th + 1) });
              const formula = interpolateTw(tr.formulaNonRes, { ratePct: r.ratePct });
              return (
                `<tr class="${r.isCurrent ? 'is-current' : ''}" data-bracket-idx="${idx}">` +
                `<td class="t-range"><span>${escapeHtml(range)}</span>` +
                `<span class="tr-active-badge" aria-hidden="${r.isCurrent ? 'false' : 'true'}">${escapeHtml(tr.badgeCurrent)}</span></td>` +
                `<td class="t-right t-rate">${r.ratePct}%</td>` +
                `<td class="t-formula">${escapeHtml(formula)}</td>` +
                `</tr>`
              );
            })
            .join('');
        } else {
          elBracketsBody.innerHTML = snap.bracketRows
            .map((r, idx) => {
              const rangeText = formatTwBracketRange(currentLang, r.min, r.max);
              const diffText = formatTwd(r.progressiveDifference);
              const formula =
                r.progressiveDifference > 0
                  ? `× ${r.ratePct}% − ${diffText}`
                  : `× ${r.ratePct}%`;
              return (
                `<tr class="${r.isCurrent ? 'is-current' : ''}" data-bracket-idx="${idx}">` +
                `<td class="t-range"><span>${escapeHtml(rangeText)}</span>` +
                `<span class="tr-active-badge" aria-hidden="${r.isCurrent ? 'false' : 'true'}">${escapeHtml(tr.badgeCurrent)}</span></td>` +
                `<td class="t-right t-rate">${r.ratePct}%</td>` +
                `<td class="t-formula">${escapeHtml(formula)}</td>` +
                `</tr>`
              );
            })
            .join('');
        }
      } else {
        snap.bracketRows.forEach((r, idx) => {
          const trEl = existingRows[idx];
          if (!trEl) return;
          trEl.classList.toggle('is-current', r.isCurrent);
          const badge = trEl.querySelector('.tr-active-badge');
          if (badge) badge.setAttribute('aria-hidden', r.isCurrent ? 'false' : 'true');
        });
      }
      requestAnimationFrame(() => syncRowIndicator({ instant: needsRebuild }));
    }

    // Year boundary notices (resident provisional NHI / historical scope vs. non-resident 1.5x threshold & no-filing note)
    const provEl = out('provisional-note');
    if (provEl) {
      if (!app.nonResidentWithholding && snap.provisionalNoteActive) {
        provEl.textContent = tr.provisionalNote;
        provEl.style.display = '';
      } else {
        provEl.style.display = 'none';
      }
    }

    const histNoteEl = out('historical-note');
    if (histNoteEl) {
      if (!app.nonResidentWithholding && snap.isHistoricalOnly) {
        histNoteEl.textContent = interpolateTw(tr.historicalScopeNote, {
          year: snap.year,
          rocYear: snap.rocYear,
        });
        histNoteEl.style.display = '';
      } else {
        histNoteEl.style.display = 'none';
      }
    }

    const nonResNoteEl = out('non-res-note');
    if (nonResNoteEl) {
      if (app.nonResidentWithholding && snap.table) {
        nonResNoteEl.textContent = interpolateTw(tr.nonResTableNote, {
          year: snap.year,
          rocYear: snap.rocYear,
          minW: formatTwd(snap.table.minimumWage),
          th: formatTwd(snap.table.nonResidentWithholding.threshold),
        });
        nonResNoteEl.style.display = '';
      } else {
        nonResNoteEl.style.display = 'none';
      }
    }

    // Statutory Rule Cards (strictly gated by applicable.* with symmetric Grid layout)
    setText('rules-title', app.nonResidentWithholding ? tr.rulesTitleNonRes : tr.rulesTitle);
    const taxSched = snap.taxSchedule;
    const zeroFloor =
      taxSched.exemption.general +
      taxSched.standardDeduction.single +
      taxSched.specialDeductions.salary;

    setText('rule-zero-head', formatTwd(zeroFloor));
    setText(
      'rule-zero-detail',
      interpolateTw(tr.ruleZeroTaxDetail, {
        ex: formatTwd(taxSched.exemption.general),
        senior: formatTwd(taxSched.exemption.senior70Plus),
        stdS: formatTwd(taxSched.standardDeduction.single),
        stdM: formatTwd(taxSched.standardDeduction.married),
        sal: formatTwd(taxSched.specialDeductions.salary),
      })
    );

    const topB = taxSched.brackets[taxSched.brackets.length - 1];
    const botB = taxSched.brackets[0];
    setText('rule-regime-head', `${fmtRateNum(botB.rate)}%–${fmtRateNum(topB.rate)}%`);
    setText(
      'rule-regime-detail',
      interpolateTw(tr.ruleRegimeDetail, {
        count: taxSched.brackets.length,
        minRate: fmtRateNum(botB.rate),
        maxRate: fmtRateNum(topB.rate),
        topMin: formatTwd(topB.min),
      })
    );

    if (!snap.isHistoricalOnly && snap.table && snap.nhiSchedule) {
      const table = snap.table;
      const liSched = table.laborInsurance;
      const nhiSched = snap.nhiSchedule;
      const lpSched = table.laborPension;
      const thStr = formatTwd(table.nonResidentWithholding.threshold);
      const liLast = liSched.tiers[liSched.tiers.length - 1];
      const nhiFirst = nhiSched.tiers[0];
      const nhiLast = nhiSched.tiers[nhiSched.tiers.length - 1];

      setText('rule-nr-head', thStr);
      setText(
        'rule-nr-detail',
        interpolateTw(tr.ruleNonResDetail, {
          minW: formatTwd(table.minimumWage),
          th: thStr,
        })
      );

      setText(
        'rule-li-head',
        `${fmtRateNum(liSched.combinedRate)}% / ${fmtRateNum(liSched.ordinaryRate)}%`
      );
      setText(
        'rule-li-detail',
        interpolateTw(tr.ruleLiDetail, {
          withEi: fmtRateNum(liSched.combinedRate),
          noEi: fmtRateNum(liSched.ordinaryRate),
          cap: formatTwd(liLast.insuredSalary),
          tiers: liSched.tiers.length,
        })
      );

      setText('rule-nhi-head', '5.17%');
      setText(
        'rule-nhi-detail',
        interpolateTw(tr.ruleNhiDetail, {
          floor: formatTwd(nhiFirst.insuredAmount),
          cap: formatTwd(nhiLast.insuredAmount),
        })
      );

      setText('rule-supp-head', '2.11%');
      setText('rule-supp-detail', tr.ruleSuppNhiDetail);

      const ruleCardsCopy = formatTwRuleCardsCopy(currentLang, snap);
      const lpCardCopy = ruleCardsCopy.find((c) => c.id === 'lp');
      const lpHeadEl = out('rule-lp-head');
      if (lpHeadEl) {
        lpHeadEl.textContent = lpCardCopy ? lpCardCopy.headline : '6% + 6%';
        lpHeadEl.classList.toggle('is-muted', lpCardCopy?.accent === 'muted');
        lpHeadEl.classList.toggle('is-super', lpCardCopy?.accent !== 'muted');
      }
      setText(
        'rule-lp-detail',
        lpCardCopy
          ? lpCardCopy.detail
          : interpolateTw(tr.ruleLpDetail, { cap: formatTwd(lpSched.maxMonthlyInsuredWage) })
      );
    }

    if (elRulesGrid) {
      const cardVisibility = snap.isHistoricalOnly
        ? {
            deductions: true,
            regime: true,
            'non-res': false,
            li: false,
            nhi: false,
            'supp-nhi': false,
            lp: false,
          }
        : {
            deductions: app.exemptionsAndDeductions,
            regime: false,
            'non-res': app.nonResidentWithholding,
            li: app.laborInsurance,
            nhi: app.nhiStandard,
            'supp-nhi': app.nhiSupplementary,
            lp: Boolean(app.laborPension),
          };

      const visibleCards = [];
      elRulesGrid.querySelectorAll('[data-rule-card]').forEach((card) => {
        const key = card.getAttribute('data-rule-card');
        const show = key ? Boolean(cardVisibility[key]) : true;
        card.hidden = !show;
        card.classList.remove('is-span-half');
        if (show) visibleCards.push(card);
      });
      elRulesGrid.setAttribute('data-visible-count', String(visibleCards.length));
      elRulesGrid.classList.toggle(
        'is-two-col',
        app.taxRatesCardLayout === '2col' ||
          app.taxRatesCardLayout === 'historical-2col' ||
          visibleCards.length === 2 ||
          visibleCards.length === 4
      );
      if (visibleCards.length === 5) {
        visibleCards[3].classList.add('is-span-half');
        visibleCards[4].classList.add('is-span-half');
      }
    }

    // 6 Major Taiwan Tax Reforms Timeline Table (always shown to match AU TaxReformComparison)
    if (elReformCard) {
      elReformCard.style.display = '';
    }
    if (elReformTbody) {
      const timeline = getTwTaxReformTimelineComparison({
        annualSalary: salary,
        selectedYear: snap.year,
      });
      elReformTbody.innerHTML = timeline.rows
        .map((r) => {
          const title = tr[`${r.key}Title`] || r.key;
          const yearLabel = formatMilestoneYear(r, currentLang);
          // Lower tax vs 1990 = positive savings (green +NT$X), higher tax = negative (red -NT$X)
          const deltaCls = r.isBaseline
            ? 't-muted'
            : r.taxSavingsVs1990 > 0
              ? 'is-positive'
              : r.taxSavingsVs1990 < 0
                ? 'is-negative'
                : 't-muted';
          const deltaText = r.isBaseline ? tr.baselineTag : formatSignedTwd(r.taxSavingsVs1990);

          return (
            `<tr class="${r.isSelected ? 'is-selected' : ''}" data-reform-year="${r.year}">` +
            `<td class="t-fy"><span class="fy-label">${escapeHtml(yearLabel)}</span></td>` +
            `<td><span class="regime-pill is-${escapeHtml(r.stageVariant)}">${escapeHtml(title)}</span></td>` +
            `<td class="t-right t-num">${r.marginalTaxRatePct}%</td>` +
            `<td class="t-right t-num">${r.effectiveTaxRatePct.toFixed(2)}%</td>` +
            `<td class="t-right t-num">${formatTwd(r.singleTaxFreeThreshold)}</td>` +
            `<td class="t-right t-num t-strong">${formatTwd(r.incomeTax)}</td>` +
            `<td class="t-right t-num ${deltaCls}">${escapeHtml(deltaText)}</td>` +
            `</tr>`
          );
        })
        .join('');
    }

    if (syncUrl) syncUrlQuery(salary);
  }

  function selectYear(nextYear, { scrollIntoView = false } = {}) {
    const normalized = normalizeTwTaxRatesYear(nextYear);
    if (!TW_HISTORICAL_TAX_SCHEDULES[normalized]) return;
    year = normalized;
    if (!isTwFullSocialInsuranceYear(year)) {
      residency = 'resident';
    }
    syncYearDropdownUi();
    closeYearDropdown();
    render({ syncUrl: true });
    if (scrollIntoView) {
      root.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  // Event listeners
  elResTabs?.querySelectorAll('[data-twtr-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-twtr-res');
      if (next !== 'resident' && next !== 'nonResident') return;
      if (next === 'nonResident' && !isTwFullSocialInsuranceYear(year)) {
        year = DEFAULT_TW_TAX_YEAR;
        syncYearDropdownUi();
      }
      if (next !== residency || !isTwFullSocialInsuranceYear(year)) {
        residency = next;
        render({ syncUrl: true });
      }
    });
  });

  elYearTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !elYearDropdown.classList.contains('is-open');
    elYearDropdown.classList.toggle('is-open', willOpen);
    elYearTrigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen && elYearMenu) {
      elYearMenu.querySelector('.pg-dd-option.active')?.scrollIntoView({ block: 'nearest' });
    }
  });

  elYearDropdown?.querySelectorAll('[data-pg-option]').forEach((opt) => {
    opt.addEventListener('click', () => {
      const nextYear = opt.getAttribute('data-pg-option');
      if (nextYear) selectYear(nextYear);
    });
  });

  document.addEventListener('click', (e) => {
    if (elYearDropdown?.classList.contains('is-open') && !elYearDropdown.contains(e.target)) {
      closeYearDropdown();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeYearDropdown();
  });

  elQuickRow?.querySelectorAll('[data-quick-amt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const amt = Number(btn.getAttribute('data-quick-amt'));
      setFormattedInputValue(elSalary, amt);
      render({ syncUrl: true });
    });
  });

  elSalary?.addEventListener('input', () => render());
  elSalary?.addEventListener('change', () => render({ syncUrl: true }));

  if (elSlider) {
    elSlider.addEventListener('pointerdown', () => {
      cancelSliderAnim();
      chartAnimator.cancelDomainAnim();
    });
    elSlider.addEventListener('input', () => {
      cancelSliderAnim();
      const val = Math.max(0, Number(elSlider.value) || 0);
      const pct = currentSliderMax > 0 ? Math.min(100, (val / currentSliderMax) * 100) : 0;
      elSlider.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
      currentSliderVisualVal = val;
      currentSliderVisualMax = currentSliderMax;
      if (elSliderVal) elSliderVal.textContent = formatTwd(val);
      if (elSalary) setFormattedInputValue(elSalary, val);
      render({ isSliderDragging: true });
    });
    elSlider.addEventListener('change', () => {
      const val = Math.max(0, Number(elSlider.value) || 0);
      setFormattedInputValue(elSalary, val);
      render({ isSliderDragging: false, syncUrl: true });
    });
  }

  window.addEventListener('resize', () => syncRowIndicator({ instant: true }));

  window.addEventListener('paygauge:langchange', (e) => {
    const nextLang = normalizeLocale(e.detail?.lang);
    if (nextLang === currentLang) return;
    currentLang = nextLang;
    applyStaticI18n();
    render();
  });

  hydrateFromQuery();
  syncYearDropdownUi();
  render();

  bindResponsiveChartRedraw(elSvg?.parentElement || elSvg, () => render({ isSliderDragging: true }));
}

export function initTwTaxRatesExplorers() {
  document.querySelectorAll('[data-tw-tax-rates-root]').forEach(initSingleTwTaxRates);
}
