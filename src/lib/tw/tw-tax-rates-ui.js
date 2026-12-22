// src/lib/tw/tw-tax-rates-ui.js
// Interactive controller for the ROC (Taiwan) Tax Rates page (/tw/tax-rates).
// Supports 38-year historical Individual Income Tax (1990–2027 / ROC 79–116),
// 6 major Taiwan tax reform milestones with click-to-jump comparison,
// and AU-unified 60fps dual-curve SVG step + effective tax rate animations.

import { DEFAULT_TW_TAX_YEAR, formatTwd, getTwSocialInsuranceSummary } from './tw-tax.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import {
  TW_HISTORICAL_TAX_SCHEDULES,
  getTwTaxReformTimelineComparison,
} from './tw-historical-tax-data.js';
import {
  formatTwNonResHistoryYear,
  formatTwThresholdTwd,
  getTwNonResWithholdingHistoryRows,
} from './tw-nonres-withholding-history.js';
import {
  DEFAULT_TW_TAX_RATES_SALARY,
  buildTwTaxRatesStepChartGeometry,
  getTwTaxRatesSnapshot,
  normalizeTwResidency,
  normalizeTwTaxRatesYear,
} from './tw-insights.js';
import {
  formatSignedTwd,
  formatTwBracketRange,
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
  prefersReducedMotion,
} from '../charts/tax-step-chart-animator.js';

let svgSeq = 0;

const NONRES_CHANGE_KEY_MAP = {
  minWageRaise: 'nrHistChangeMinWageRaise',
  firstMinWage: 'nrHistChangeFirstMinWage',
  basicWageRaiseLaw: 'nrHistChangeBasicWageRaiseLaw',
  basicWageRaise: 'nrHistChangeBasicWageRaise',
  midYear2015: 'nrHistChangeMidYear2015',
  midYear2014: 'nrHistChangeMidYear2014',
  midYear2013: 'nrHistChangeMidYear2013',
  rateCut20to18: 'nrHistChangeRateCut20to18',
  tier6Added: 'nrHistChangeTier6Added',
  noThreshold: 'nrHistChangeNoThreshold',
};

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
  const elSvg = root.querySelector('[data-twtr="svg"]');
  const elChartSection = root.querySelector('[data-twtr="chart-section"]');
  const elRulesGrid = root.querySelector('[data-twtr="rules-grid"]');
  const elBracketsBody = root.querySelector('[data-twtr="brackets-tbody"]');
  const elRowIndicator = root.querySelector('[data-twtr="row-indicator"]');
  const elReformCard = root.querySelector('[data-twtr="reform-card"]');
  const elReformTbody = root.querySelector('[data-twtr="reform-tbody"]');
  const elNonResHistCard = root.querySelector('[data-twtr="nonres-history-card"]');
  const elNonResHistTbody = root.querySelector('[data-twtr="nonres-history-tbody"]');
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
        residency = 'nonResident';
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

  function render({ instant = false, syncUrl = false } = {}) {
    const tr = getTwTaxRatesLabels(currentLang);
    const salary = parseFormattedNumber(elSalary?.value);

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

    const isCompact = isCompactChartViewport();
    const chart = buildTwTaxRatesStepChartGeometry({
      salary,
      year,
      residency,
      compact: isCompact,
    });
    const snap = chart.snapshot;
    const app = snap.applicable;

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
    const chartHeading = app.nonResidentWithholding ? tr.chartTitleNonRes : tr.chartTitle;
    setText('chart-title', chartHeading);
    if (elSvg) elSvg.setAttribute('aria-label', chartHeading);
    setText(
      'chart-legend-marginal',
      app.nonResidentWithholding ? tr.colRateNonRes : tr.chartLegendMarginal
    );
    chartAnimator.render(chart, {
      instant,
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
          const nrRule = snap.nonResRule;
          if (nrRule && nrRule.isFlatOnly) {
            elBracketsBody.innerHTML = snap.bracketRows
              .map((r, idx) => {
                const formula = interpolateTw(tr.formulaNonRes, { ratePct: r.ratePct });
                return (
                  `<tr class="${r.isCurrent ? 'is-current' : ''}" data-bracket-idx="${idx}">` +
                  `<td class="t-range"><span>${escapeHtml(tr.allSalaryRangeLabel)}</span>` +
                  `<span class="tr-active-badge" aria-hidden="${r.isCurrent ? 'false' : 'true'}">${escapeHtml(tr.badgeCurrent)}</span></td>` +
                  `<td class="t-right t-rate">${r.ratePct}%</td>` +
                  `<td class="t-formula">${escapeHtml(formula)}</td>` +
                  `</tr>`
                );
              })
              .join('');
          } else {
            const th = snap.table
              ? snap.table.nonResidentWithholding.threshold
              : nrRule.thresholdExact;
            const hasHalf = Boolean(nrRule?.hasHalfTwd);
            const thEndText = formatTwThresholdTwd(th, { hasHalf });
            const thStartText = hasHalf
              ? formatTwThresholdTwd(th, { hasHalf: true })
              : formatTwd(th + 1);
            elBracketsBody.innerHTML = snap.bracketRows
              .map((r, idx) => {
                const range =
                  idx === 0
                    ? interpolateTw(tr.upToLabel, { end: thEndText })
                    : interpolateTw(tr.overLabel, { start: thStartText });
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
          }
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

    const siSummary = getTwSocialInsuranceSummary(snap.year);
    const hasSocialInsurance = Boolean(siSummary);

    // Year boundary notices (resident provisional NHI / carry-over / historical scope vs. non-resident 1.5x threshold & no-filing note)
    const provEl = out('provisional-note');
    if (provEl) {
      if (!app.nonResidentWithholding && snap.provisionalNoteActive) {
        provEl.textContent = tr.provisionalNote;
        provEl.style.display = '';
      } else if (hasSocialInsurance && (siSummary.nhi.carriedOverFromYear || siSummary.laborPension.carriedOverFromYear)) {
        const carryParts = [];
        if (siSummary.nhi.carriedOverFromYear) {
          carryParts.push(
            currentLang === 'zh-TW'
              ? `健保分級表沿用 ${siSummary.nhi.carriedOverFromYear} 年（民國 ${Number(siSummary.nhi.carriedOverFromYear) - 1911} 年）版本`
              : currentLang === 'zh-CN'
                ? `健保分级表沿用 ${siSummary.nhi.carriedOverFromYear} 年（民国 ${Number(siSummary.nhi.carriedOverFromYear) - 1911} 年）版本`
                : `NHI schedule carried over from ${siSummary.nhi.carriedOverFromYear}`
          );
        }
        if (siSummary.laborPension.carriedOverFromYear) {
          carryParts.push(
            currentLang === 'zh-TW'
              ? `勞退提繳分級表沿用 ${siSummary.laborPension.carriedOverFromYear} 年（民國 ${Number(siSummary.laborPension.carriedOverFromYear) - 1911} 年）版本`
              : currentLang === 'zh-CN'
                ? `劳退提缴分级表沿用 ${siSummary.laborPension.carriedOverFromYear} 年（民国 ${Number(siSummary.laborPension.carriedOverFromYear) - 1911} 年）版本`
                : `Labor Pension schedule carried over from ${siSummary.laborPension.carriedOverFromYear}`
          );
        }
        const sep = currentLang === 'zh-TW' || currentLang === 'zh-CN' ? '；' : '; ';
        const prefix = currentLang === 'zh-TW' ? '註：' : currentLang === 'zh-CN' ? '注：' : 'Note: ';
        const suffix = currentLang === 'zh-TW' || currentLang === 'zh-CN' ? '。' : '.';
        provEl.textContent = `${prefix}${carryParts.join(sep)}${suffix}`;
        provEl.style.display = '';
      } else {
        provEl.style.display = 'none';
      }
    }

    const histNoteEl = out('historical-note');
    if (histNoteEl) {
      if (!app.nonResidentWithholding && !hasSocialInsurance) {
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
      } else if (app.nonResidentWithholding && snap.isHistoricalOnly && snap.nonResRule) {
        const nrRule = snap.nonResRule;
        if (nrRule.isFlatOnly) {
          nonResNoteEl.textContent = interpolateTw(tr.nonResTableNotePre2009, {
            year: snap.year,
            rocYear: snap.rocYear,
          });
        } else {
          nonResNoteEl.textContent = interpolateTw(tr.nonResTableNoteHist, {
            year: snap.year,
            rocYear: snap.rocYear,
            minW: formatTwd(nrRule.minWage),
            th: formatTwThresholdTwd(nrRule.thresholdExact, { hasHalf: nrRule.hasHalfTwd }),
            lowRate: Math.round(nrRule.lowRate * 100),
            highRate: Math.round(nrRule.highRate * 100),
          });
        }
        nonResNoteEl.style.display = '';
      } else {
        nonResNoteEl.style.display = 'none';
      }
    }

    // Statutory Rule Cards (strictly gated by applicable.* with symmetric Grid layout)
    setText(
      'rules-title',
      !app.nonResidentWithholding
        ? tr.rulesTitle
        : snap.isHistoricalOnly
          ? tr.rulesTitleNonResHist
          : tr.rulesTitleNonRes
    );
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

    if (snap.isHistoricalOnly && app.nonResidentWithholding && snap.nonResRule) {
      const ruleCardsCopy = formatTwRuleCardsCopy(currentLang, snap);
      const nrCardCopy = ruleCardsCopy.find((c) => c.id === 'non-res');
      if (nrCardCopy) {
        setText('rule-nr-head', nrCardCopy.headline);
        setText('rule-nr-detail', nrCardCopy.detail);
      }
    } else if (hasSocialInsurance && snap.table && snap.nhiSchedule) {
      const table = snap.table;
      const thStr = formatTwd(table.nonResidentWithholding.threshold);
      const liInfo = siSummary.laborInsurance;
      const nhiInfo = siSummary.nhi;
      const lpInfo = siSummary.laborPension;
      const nhiRateStr = (nhiInfo.rate * 100).toFixed(2);
      const suppRateStr = (nhiInfo.supplementaryRate * 100).toFixed(2);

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
        `${fmtRateNum(liInfo.combinedRate)}% / ${fmtRateNum(liInfo.ordinaryRate)}%`
      );
      setText(
        'rule-li-detail',
        interpolateTw(tr.ruleLiDetail, {
          withEi: fmtRateNum(liInfo.combinedRate),
          noEi: fmtRateNum(liInfo.ordinaryRate),
          cap: formatTwd(liInfo.maxInsuredSalary),
          tiers: liInfo.tierCount,
        })
      );

      setText('rule-nhi-head', `${nhiRateStr}%`);
      setText(
        'rule-nhi-detail',
        interpolateTw(tr.ruleNhiDetail, {
          rate: nhiRateStr,
          floor: formatTwd(nhiInfo.minInsuredAmount),
          cap: formatTwd(nhiInfo.maxInsuredAmount),
        })
      );

      setText('rule-supp-head', `${suppRateStr}%`);
      setText(
        'rule-supp-detail',
        interpolateTw(tr.ruleSuppNhiDetail, { rate: suppRateStr })
      );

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
          : interpolateTw(tr.ruleLpDetail, { cap: formatTwd(lpInfo.maxInsuredWage) })
      );
    }

    if (elRulesGrid) {
      const cardVisibility = !hasSocialInsurance
        ? app.nonResidentWithholding
          ? {
              deductions: false,
              regime: false,
              'non-res': true,
              li: false,
              nhi: false,
              'supp-nhi': false,
              lp: false,
            }
          : {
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

    // 6 Major Taiwan Tax Reforms Timeline Table (resident-only progressive marginal rates)
    const showReformCard = !app.nonResidentWithholding;
    if (elReformCard) {
      elReformCard.hidden = !showReformCard;
      elReformCard.style.display = showReformCard ? '' : 'none';
    }
    if (elNonResHistCard) {
      elNonResHistCard.hidden = showReformCard;
      elNonResHistCard.style.display = showReformCard ? 'none' : '';
    }
    if (elNonResHistTbody && !showReformCard) {
      const nrRows = getTwNonResWithholdingHistoryRows(snap.year);
      elNonResHistTbody.innerHTML = nrRows
        .map((r) => {
          const labelKey = NONRES_CHANGE_KEY_MAP[r.changeKey] || r.changeKey;
          const changeLabel = tr[labelKey] || r.changeKey;
          const yearLabel = formatTwNonResHistoryYear(r, currentLang);
          const pillCls =
            r.isMilestone && r.milestoneVariant
              ? `regime-pill is-${escapeHtml(r.milestoneVariant)}`
              : 'regime-pill';
          const rowCls = r.isSelected ? 'is-selected' : '';
          const minWageText = r.minWage === null ? '—' : formatTwd(r.minWage);
          const thresholdText = formatTwThresholdTwd(r.thresholdExact, { hasHalf: r.hasHalfTwd });
          const rateBelowText = r.rateBelow === null ? '—' : `${Math.round(r.rateBelow * 100)}%`;
          const rateAboveText = `${Math.round(r.rateAbove * 100)}%`;
          return (
            `<tr class="${rowCls}" data-nonres-year="${escapeHtml(r.id)}">` +
            `<td class="t-fy"><span class="fy-label">${escapeHtml(yearLabel)}</span></td>` +
            `<td><span class="${pillCls}">${escapeHtml(changeLabel)}</span></td>` +
            `<td class="${r.minWage === null ? 't-right t-muted' : 't-right t-num'}">${escapeHtml(minWageText)}</td>` +
            `<td class="${r.thresholdExact === null ? 't-right t-muted' : 't-right t-num t-strong'}">${escapeHtml(thresholdText)}</td>` +
            `<td class="${r.rateBelow === null ? 't-right t-muted' : 't-right t-num'}">${escapeHtml(rateBelowText)}</td>` +
            `<td class="t-right t-num t-strong">${escapeHtml(rateAboveText)}</td>` +
            `</tr>`
          );
        })
        .join('');
    }
    if (elReformTbody && showReformCard) {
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
      if (next !== residency) {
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

  bindResponsiveChartRedraw(elSvg?.parentElement || elSvg, () => render({ instant: true }));
}

export function initTwTaxRatesExplorers() {
  document.querySelectorAll('[data-tw-tax-rates-root]').forEach(initSingleTwTaxRates);
}
