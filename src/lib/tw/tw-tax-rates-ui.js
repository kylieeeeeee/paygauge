// src/lib/tw/tw-tax-rates-ui.js
// Interactive controller for the ROC (Taiwan) Tax Rates page (/tw/tax-rates).
// Aligned 1:1 with AU TaxRatesExplorer: residency capsule tabs, tax year dropdown,
// annual salary input + quick chips, Hero Marginal Rate KPI card + flash animation,
// dual-curve pure SVG step chart (marginal + effective) with live user markers & clip-path,
// integrated salary slider, sliding red table row highlight indicator, and 6-card statutory rules grid.

import {
  DEFAULT_TW_TAX_YEAR,
  SUPPORTED_TW_TAX_YEARS,
  TW_TAX_TABLES,
  calculateTwSalary,
  formatTwd,
  normalizeTwTaxYear,
  resolveIncomeTaxSchedule,
  resolveNhiSchedule,
} from './tw-tax.js';
import {
  formatTwBracketRange,
  formatTwCompactTwd,
  formatTwYearOption,
  getTwCalcLabels,
  getTwTaxRatesLabels,
  interpolateTw,
} from './tw-i18n.js';
import { normalizeLocale, useTranslations } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';

const PRESET_SALARIES = [500000, 900000, 1500000, 3000000];
const VB_W = 820;
const VB_H = 260;
const PAD_L = 44;
const PAD_R = 18;
const PAD_T = 26;
const PAD_B = 28;
const PLOT_W = VB_W - PAD_L - PAD_R;
const PLOT_H = VB_H - PAD_T - PAD_B;
const BASE_Y = PAD_T + PLOT_H;

function fmtRateNum(decimal) {
  const pct = Math.round(decimal * 10000) / 100;
  return Number.isInteger(pct) ? String(pct) : String(pct);
}

/**
 * Compute full SVG geometry for the ROC (Taiwan) dual-curve step chart.
 */
export function buildTwStepChartGeometry({ salary, year, residency }) {
  const table = TW_TAX_TABLES[year] || TW_TAX_TABLES[DEFAULT_TW_TAX_YEAR];
  const taxInfo = resolveIncomeTaxSchedule(table);
  const taxSched = taxInfo.schedule;
  const gross = Math.max(0, Number(salary) || 0);

  const res = calculateTwSalary({
    year: table.year,
    inputMode: 'annual',
    annualSalary: gross,
    guaranteedMonths: 12,
    residency,
    includeEmploymentInsurance: residency === 'resident',
    laborPensionEligible: residency === 'resident',
  });

  const isNonRes = residency === 'nonResident';
  const maxRate = isNonRes ? 0.25 : 0.45;
  const baseMaxIncome = isNonRes ? 1500000 : 6000000;
  const maxIncome = Math.max(
    baseMaxIncome,
    Math.ceil((gross * 1.15) / 500000) * 500000
  );

  const xOf = (inc) => PAD_L + (Math.min(maxIncome, Math.max(0, inc)) / maxIncome) * PLOT_W;
  const yOf = (rate) => PAD_T + PLOT_H - (Math.min(maxRate, Math.max(0, rate)) / maxRate) * PLOT_H;

  // Build stepped segments on Annual Gross Salary axis
  const segments = [];
  if (isNonRes) {
    const annualThreshold = table.nonResidentWithholding.threshold * 12;
    segments.push({
      index: 0,
      start: 0,
      end: annualThreshold,
      rate: table.nonResidentWithholding.lowRate,
      isCurrent: gross > 0 && gross <= annualThreshold,
    });
    segments.push({
      index: 1,
      start: annualThreshold,
      end: maxIncome,
      rate: table.nonResidentWithholding.highRate,
      isCurrent: gross > annualThreshold,
    });
  } else {
    const floor =
      taxSched.exemption.general +
      taxSched.standardDeduction.single +
      taxSched.specialDeductions.salary;
    segments.push({
      index: -1,
      start: 0,
      end: floor,
      rate: 0,
      isCurrent: gross > 0 && res.tax.netTaxableIncome === 0,
    });
    taxSched.brackets.forEach((b, idx) => {
      const s = floor + (b.min === 0 ? 0 : b.min - 1);
      const e = b.max === null ? maxIncome : Math.min(maxIncome, floor + b.max);
      if (s < maxIncome) {
        segments.push({
          index: idx,
          start: s,
          end: e,
          rate: b.rate,
          isCurrent:
            res.tax.netTaxableIncome > 0 &&
            res.tax.bracketLevel === b.level,
        });
      }
    });
  }

  // Step line & area paths
  const lineParts = [];
  const stepSegments = [];
  for (const seg of segments) {
    const x0 = xOf(seg.start);
    const x1 = xOf(seg.end);
    const y = yOf(seg.rate);
    if (lineParts.length === 0) {
      lineParts.push(`M ${x0.toFixed(1)} ${y.toFixed(1)}`);
    } else {
      lineParts.push(`L ${x0.toFixed(1)} ${y.toFixed(1)}`);
    }
    lineParts.push(`L ${x1.toFixed(1)} ${y.toFixed(1)}`);
    stepSegments.push({
      index: seg.index,
      midX: (x0 + x1) / 2,
      width: x1 - x0,
      y,
      rateLabel: `${fmtRateNum(seg.rate)}%`,
      isCurrent: seg.isCurrent,
    });
  }
  const fullLinePath = lineParts.join(' ');
  const fullAreaPath = `${fullLinePath} L ${xOf(maxIncome).toFixed(1)} ${BASE_Y.toFixed(1)} L ${xOf(0).toFixed(1)} ${BASE_Y.toFixed(1)} Z`;

  // Smooth effective tax rate curve (exact step path for flat non-resident withholding)
  let effectiveLinePath;
  if (isNonRes) {
    const annualThreshold = table.nonResidentWithholding.threshold * 12;
    const yLow = yOf(table.nonResidentWithholding.lowRate).toFixed(1);
    const yHigh = yOf(table.nonResidentWithholding.highRate).toFixed(1);
    const xStart = xOf(0).toFixed(1);
    const xTh = xOf(annualThreshold).toFixed(1);
    const xEnd = xOf(maxIncome).toFixed(1);
    effectiveLinePath = `M ${xStart} ${yLow} L ${xTh} ${yLow} L ${xTh} ${yHigh} L ${xEnd} ${yHigh}`;
  } else {
    const effPoints = [];
    const sampleCount = 72;
    for (let i = 0; i <= sampleCount; i++) {
      const inc = (maxIncome * i) / sampleCount;
      const sampleRes = calculateTwSalary({
        year: table.year,
        inputMode: 'annual',
        annualSalary: inc,
        guaranteedMonths: 12,
        residency,
        includeEmploymentInsurance: true,
        laborPensionEligible: true,
      });
      const effRate = sampleRes.effectiveTaxRate / 100;
      effPoints.push(
        `${i === 0 ? 'M' : 'L'} ${xOf(inc).toFixed(1)} ${yOf(effRate).toFixed(1)}`
      );
    }
    effectiveLinePath = effPoints.join(' ');
  }

  const yRates = isNonRes ? [0, 0.06, 0.12, 0.18, 0.24] : [0, 0.1, 0.2, 0.3, 0.4];
  const yTicks = yRates.map((r) => ({
    y: yOf(r),
    label: `${Math.round(r * 100)}%`,
  }));

  const xTickVals = isNonRes
    ? [0, table.nonResidentWithholding.threshold * 12, Math.round(maxIncome * 0.65), maxIncome]
    : [0, 1000000, 2000000, 3000000, 4500000, maxIncome];

  const xTicks = xTickVals.map((val, i) => ({
    x: xOf(val),
    label: formatTwCompactTwd(val),
    anchor: i === 0 ? 'start' : i === xTickVals.length - 1 ? 'end' : 'middle',
  }));

  const userX = xOf(gross);
  const userMarginalY = yOf(res.marginalTaxRate);
  const userEffectiveY = yOf(res.effectiveTaxRate / 100);
  const clipWidth = gross > 0 ? Math.max(0, userX) : 0;

  let userLabelAnchor = 'middle';
  let userLabelX = userX;
  if (userX < PAD_L + 85) {
    userLabelAnchor = 'start';
    userLabelX = Math.max(PAD_L + 4, userX + 4);
  } else if (userX > VB_W - PAD_R - 85) {
    userLabelAnchor = 'end';
    userLabelX = Math.min(VB_W - PAD_R - 4, userX - 4);
  }

  return {
    vbW: VB_W,
    vbH: VB_H,
    padL: PAD_L,
    padR: PAD_R,
    padT: PAD_T,
    baseY: BASE_Y,
    maxIncome,
    res,
    fullLinePath,
    fullAreaPath,
    effectiveLinePath,
    stepSegments,
    yTicks,
    xTicks,
    hasUserMarker: gross > 0,
    userX,
    userMarginalY,
    userEffectiveY,
    clipWidth,
    userLabelX,
    userLabelAnchor,
    userSalaryCompact: formatTwCompactTwd(gross),
  };
}

function initSingleTwTaxRates(root) {
  if (root.dataset.twTrInit === 'true') return;
  root.dataset.twTrInit = 'true';

  let currentLang = normalizeLocale(root.getAttribute('data-lang'));
  let year = normalizeTwTaxYear(root.getAttribute('data-year') || DEFAULT_TW_TAX_YEAR);
  let residency =
    root.getAttribute('data-residency') === 'nonResident' ? 'nonResident' : 'resident';
  let lastScheduleKey = `${year}:${residency}`;

  const elResTabs = root.querySelector('[data-twtr="res-tabs"]');
  const elYearInput = root.querySelector('[data-twtr="year"]');
  const elYearDropdown = root.querySelector('[data-pg-dropdown="year"]');
  const elYearTrigger = elYearDropdown?.querySelector('[data-pg-trigger]');
  const elYearTriggerText = elYearDropdown?.querySelector('[data-pg-text]');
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
  const out = (name) => root.querySelector(`[data-twtr-out="${name}"]`);

  attachCurrencyInputFormatting(elSalary);

  function hydrateFromQuery() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qYear = params.get('year');
      if (qYear) {
        const norm = normalizeTwTaxYear(qYear);
        if (TW_TAX_TABLES[norm]) year = norm;
      }
      const qRes = params.get('residency');
      if (qRes === 'nonResident' || qRes === 'non_resident') residency = 'nonResident';
      else if (qRes === 'resident') residency = 'resident';
      const qSalary = params.get('salary');
      if (qSalary && Number.isFinite(Number(qSalary)) && Number(qSalary) >= 0) {
        setFormattedInputValue(elSalary, Number(qSalary));
      }
    } catch {
      // Ignore
    }
  }

  function triggerHeroFlash() {
    const hero = out('heroMarginal');
    if (!hero) return;
    hero.classList.remove('is-fy-flash');
    void hero.offsetWidth;
    hero.classList.add('is-fy-flash');
  }

  function triggerChartSwap() {
    if (!elSvg) return;
    elSvg.classList.remove('is-schedule-swap');
    void elSvg.offsetWidth;
    elSvg.classList.add('is-schedule-swap');
  }

  function closeYearDropdown() {
    if (!elYearDropdown) return;
    elYearDropdown.classList.remove('is-open');
    elYearTrigger?.setAttribute('aria-expanded', 'false');
  }

  function syncYearDropdownUi() {
    if (!elYearDropdown) return;
    if (elYearInput) elYearInput.value = year;
    const table = TW_TAX_TABLES[year];
    if (elYearTriggerText && table) {
      elYearTriggerText.textContent = formatTwYearOption(currentLang, table.year, table.rocYear);
    }
    elYearDropdown.querySelectorAll('[data-pg-option]').forEach((opt) => {
      const optVal = opt.getAttribute('data-pg-option');
      const optTable = optVal ? TW_TAX_TABLES[optVal] : null;
      const isSelected = optVal === year;
      opt.classList.toggle('active', isSelected);
      opt.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      const span = opt.querySelector('span');
      if (span && optTable) {
        span.textContent = formatTwYearOption(currentLang, optTable.year, optTable.rocYear);
      }
    });
  }

  function positionRowIndicator(animate = true) {
    if (!elRowIndicator || !elBracketsBody) return;
    const activeRow = elBracketsBody.querySelector('tr.is-current');
    if (!activeRow) {
      elRowIndicator.classList.remove('is-visible');
      return;
    }
    if (!animate) elRowIndicator.classList.add('no-anim');
    elRowIndicator.style.transform = `translateY(${activeRow.offsetTop}px)`;
    elRowIndicator.style.height = `${activeRow.offsetHeight}px`;
    elRowIndicator.classList.add('is-visible');
    if (!animate) {
      void elRowIndicator.offsetHeight;
      elRowIndicator.classList.remove('no-anim');
    }
  }

  function syncSliderUi(salary, maxIncome, isDragging = false) {
    if (!elSlider) return;
    const sliderMax = Math.max(
      residency === 'nonResident' ? 1500000 : 6000000,
      Math.ceil((salary * 1.15) / 500000) * 500000
    );
    if (!isDragging) {
      elSlider.max = String(sliderMax);
      elSlider.step = residency === 'nonResident' ? '10000' : '20000';
      elSlider.value = String(Math.min(sliderMax, Math.max(0, Math.round(salary))));
    }
    const curMax = Number(elSlider.max) || sliderMax;
    const curVal = Math.min(curMax, Math.max(0, Number(elSlider.value) || 0));
    const pct = curMax > 0 ? Math.min(100, (curVal / curMax) * 100) : 0;
    elSlider.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
    if (elSliderVal) elSliderVal.textContent = formatTwd(salary);
    if (elSliderTicks && !isDragging) {
      elSliderTicks.innerHTML = [0, curMax / 3, (curMax * 2) / 3, curMax]
        .map((v) => `<span>${formatTwCompactTwd(v)}</span>`)
        .join('');
    }
  }

  function renderSvg(chart) {
    if (!elSvg) return;
    const gradId = `twtr-grad-${currentLang}`;
    const clipId = `twtr-clip-${currentLang}`;
    const snap = chart.res;

    const yGridHtml = chart.yTicks
      .map(
        (t) =>
          `<g><line class="tr-grid" x1="${chart.padL}" y1="${t.y.toFixed(1)}" x2="${chart.vbW - chart.padR}" y2="${t.y.toFixed(1)}" /><text class="tr-axis-label" x="${chart.padL - 8}" y="${(t.y + 3.5).toFixed(1)}" text-anchor="end">${t.label}</text></g>`
      )
      .join('');

    const stepLabelsHtml = chart.stepSegments
      .filter((s) => s.width >= 34)
      .map(
        (s) =>
          `<text class="${s.isCurrent ? 'tr-step-label is-current' : 'tr-step-label'}" x="${s.midX.toFixed(1)}" y="${Math.max(14, s.y - 7).toFixed(1)}" text-anchor="middle">${s.rateLabel}</text>`
      )
      .join('');

    const markerHtml = chart.hasUserMarker
      ? `<g class="tr-marker">
          <line class="tr-drop-line" x1="${chart.userX.toFixed(1)}" y1="${chart.padT - 2}" x2="${chart.userX.toFixed(1)}" y2="${chart.baseY}" />
          <circle class="tr-dot-eff-halo" cx="${chart.userX.toFixed(1)}" cy="${chart.userEffectiveY.toFixed(1)}" r="5.5" />
          <circle class="tr-dot-eff" cx="${chart.userX.toFixed(1)}" cy="${chart.userEffectiveY.toFixed(1)}" r="3.2" />
          <circle class="tr-dot-halo" cx="${chart.userX.toFixed(1)}" cy="${chart.userMarginalY.toFixed(1)}" r="6.5" />
          <circle class="tr-dot" cx="${chart.userX.toFixed(1)}" cy="${chart.userMarginalY.toFixed(1)}" r="3.6" />
          <text class="tr-marker-tag" x="${chart.userLabelX.toFixed(1)}" y="14" text-anchor="${chart.userLabelAnchor}">${chart.userSalaryCompact} (${snap.tax.marginalTaxRatePercent}% / ${snap.effectiveTaxRate.toFixed(1)}%)</text>
        </g>`
      : '';

    const xTicksHtml = chart.xTicks
      .map(
        (t) =>
          `<text class="tr-axis-label" x="${t.x.toFixed(1)}" y="${chart.vbH - 8}" text-anchor="${t.anchor}">${t.label}</text>`
      )
      .join('');

    elSvg.innerHTML = `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--danger)" stop-opacity="0.22" />
          <stop offset="100%" stop-color="var(--danger)" stop-opacity="0.01" />
        </linearGradient>
        <clipPath id="${clipId}">
          <rect x="0" y="0" width="${chart.clipWidth.toFixed(1)}" height="${chart.vbH}" />
        </clipPath>
      </defs>
      ${yGridHtml}
      <path class="tr-area-bg" d="${chart.fullAreaPath}" />
      <path class="tr-line-bg" d="${chart.fullLinePath}" />
      <g clip-path="url(#${clipId})">
        <path class="tr-area-active" d="${chart.fullAreaPath}" fill="url(#${gradId})" />
        <path class="tr-line-active" d="${chart.fullLinePath}" />
      </g>
      <path class="tr-line-effective" d="${chart.effectiveLinePath}" />
      ${stepLabelsHtml}
      ${markerHtml}
      ${xTicksHtml}
    `;
  }

  function applyStaticI18n() {
    const tr = getTwTaxRatesLabels(currentLang);
    root.setAttribute('data-lang', currentLang);
    root.querySelectorAll('[data-twtr-i18n]').forEach((el) => {
      const key = el.getAttribute('data-twtr-i18n');
      if (key && tr[key] !== undefined) el.textContent = tr[key];
    });
    const headingEl = document.querySelector('[data-twtr-page-heading]');
    if (headingEl) headingEl.textContent = tr.heading;
    const meta = useTranslations(currentLang);
    document.title = meta.t('meta.twTaxRatesTitle');
    syncYearDropdownUi();
  }

  function render({ isSliderDragging = false, flashHero = false, animateIndicator = true } = {}) {
    const tr = getTwTaxRatesLabels(currentLang);
    const calcLabels = getTwCalcLabels(currentLang);
    const table = TW_TAX_TABLES[year];
    const taxInfo = resolveIncomeTaxSchedule(table);
    const nhiInfo = resolveNhiSchedule(table);
    const taxSched = taxInfo.schedule;
    const nhiSched = nhiInfo.schedule;
    const liSched = table.laborInsurance;
    const lpSched = table.laborPension;

    // Sync residency tabs
    if (elResTabs) {
      elResTabs.setAttribute('data-active-index', residency === 'nonResident' ? '1' : '0');
      elResTabs.querySelectorAll('[data-twtr-res]').forEach((btn) => {
        const active = btn.getAttribute('data-twtr-res') === residency;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    const salary = parseFormattedNumber(elSalary?.value);
    const chart = buildTwStepChartGeometry({ salary, year, residency });
    const snap = chart.res;
    const app = snap.applicable;

    syncSliderUi(salary, chart.maxIncome, isSliderDragging);

    const setText = (k, v) => {
      const el = out(k);
      if (el) el.textContent = v;
    };

    // Hero KPI Card
    setText('heroMarginal', `${snap.tax.marginalTaxRatePercent}%`);
    if (flashHero) triggerHeroFlash();
    setText('statEffective', `${snap.effectiveTaxRate.toFixed(2)}%`);
    setText('statIncomeTax', formatTwd(snap.annual.incomeTax));
    setText('statTakeHome', formatTwd(snap.annual.netPay));

    // Chart SVG (strictly gated by applicable.progressiveTaxBrackets)
    if (elChartSection) {
      elChartSection.style.display = app.progressiveTaxBrackets ? '' : 'none';
    }
    const scheduleKey = `${year}:${residency}`;
    if (app.progressiveTaxBrackets) {
      renderSvg(chart);
      if (scheduleKey !== lastScheduleKey) {
        triggerChartSwap();
        lastScheduleKey = scheduleKey;
      }
    } else {
      lastScheduleKey = scheduleKey;
    }

    // Brackets / Withholding Table (strictly gated by applicable.nonResidentWithholding)
    setText('table-title', app.nonResidentWithholding ? tr.tableTitleNonRes : tr.tableTitle);
    setText('col-range', app.nonResidentWithholding ? tr.colRangeNonRes : tr.colRange);

    if (elBracketsBody) {
      if (app.nonResidentWithholding) {
        const th = table.nonResidentWithholding.threshold;
        const monthlyPay = salary / 12;
        const rows = [
          {
            range: interpolateTw(tr.upToLabel, { end: formatTwd(th) }),
            rate: '6%',
            formula: '× 6%',
            isCurrent: salary > 0 && monthlyPay <= th,
          },
          {
            range: interpolateTw(tr.overLabel, { start: formatTwd(th + 1) }),
            rate: '18%',
            formula: '× 18%',
            isCurrent: salary > 0 && monthlyPay > th,
          },
        ];
        elBracketsBody.innerHTML = rows
          .map(
            (r) => `<tr class="${r.isCurrent ? 'is-current' : ''}">
              <td class="t-range"><span>${r.range}</span><span class="tr-active-badge" aria-hidden="${r.isCurrent ? 'false' : 'true'}">${tr.badgeCurrent}</span></td>
              <td class="t-right t-rate">${r.rate}</td>
              <td class="t-formula">${r.formula}</td>
            </tr>`
          )
          .join('');
      } else {
        elBracketsBody.innerHTML = taxSched.brackets
          .map((b) => {
            const pct = `${fmtRateNum(b.rate)}%`;
            const rangeText = formatTwBracketRange(currentLang, b.min, b.max);
            const diffText = formatTwd(b.progressiveDifference);
            const formula = b.progressiveDifference > 0 ? `× ${pct} − ${diffText}` : `× ${pct}`;
            const isCurrent =
              snap.tax.netTaxableIncome > 0
                ? snap.tax.bracketLevel === b.level
                : salary > 0 && b.level === 1;
            return `<tr class="${isCurrent ? 'is-current' : ''}">
              <td class="t-range"><span>${rangeText}</span><span class="tr-active-badge" aria-hidden="${isCurrent ? 'false' : 'true'}">${tr.badgeCurrent}</span></td>
              <td class="t-right t-rate">${pct}</td>
              <td class="t-formula">${formula}</td>
            </tr>`;
          })
          .join('');
      }
      requestAnimationFrame(() => positionRowIndicator(animateIndicator));
    }

    // Provisional notice
    const provEl = out('provisional-note');
    if (provEl) {
      if (taxInfo.isProvisionalFallback || nhiInfo.isProvisionalFallback) {
        provEl.textContent = interpolateTw(calcLabels.provisionalNote, {
          year: table.year,
          rocYear: table.rocYear,
        });
        provEl.style.display = '';
      } else {
        provEl.style.display = 'none';
      }
    }

    // 6 Statutory Rule Cards
    const zeroFloor =
      taxSched.exemption.general +
      taxSched.standardDeduction.single +
      taxSched.specialDeductions.salary;
    const thStr = formatTwd(table.nonResidentWithholding.threshold);
    const liFirst = liSched.tiers[0];
    const liLast = liSched.tiers[liSched.tiers.length - 1];
    const nhiFirst = nhiSched.tiers[0];
    const nhiLast = nhiSched.tiers[nhiSched.tiers.length - 1];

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

    setText('rule-lp-head', '6% + 6%');
    setText(
      'rule-lp-detail',
      interpolateTw(tr.ruleLpDetail, { cap: formatTwd(lpSched.maxMonthlyInsuredWage) })
    );

    // Strictly gate rule cards via `applicable.*` and maintain symmetrical CSS Grid columns
    if (elRulesGrid) {
      const cardVisibility = {
        deductions: app.exemptionsAndDeductions,
        'non-res': app.nonResidentWithholding,
        li: app.laborInsurance,
        nhi: app.nhiStandard,
        'supp-nhi': app.nhiSupplementary,
        lp: true,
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
      if (visibleCards.length === 5) {
        visibleCards[3].classList.add('is-span-half');
        visibleCards[4].classList.add('is-span-half');
      }
    }
  }

  // Event listeners
  elResTabs?.querySelectorAll('[data-twtr-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-twtr-res');
      if ((next === 'resident' || next === 'nonResident') && next !== residency) {
        residency = next;
        render({ flashHero: true, animateIndicator: false });
      }
    });
  });

  elYearTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !elYearDropdown.classList.contains('is-open');
    elYearDropdown.classList.toggle('is-open', willOpen);
    elYearTrigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  elYearDropdown?.querySelectorAll('[data-pg-option]').forEach((opt) => {
    opt.addEventListener('click', () => {
      const nextYear = opt.getAttribute('data-pg-option');
      if (nextYear && SUPPORTED_TW_TAX_YEARS.includes(nextYear)) {
        year = nextYear;
        syncYearDropdownUi();
        closeYearDropdown();
        render({ flashHero: true });
      }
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
      render();
    });
  });

  elSalary?.addEventListener('input', () => render());

  elSlider?.addEventListener('input', () => {
    const val = Number(elSlider.value) || 0;
    setFormattedInputValue(elSalary, val);
    render({ isSliderDragging: true });
  });

  elSlider?.addEventListener('change', () => {
    const val = Number(elSlider.value) || 0;
    setFormattedInputValue(elSalary, val);
    render({ isSliderDragging: false });
  });

  window.addEventListener('resize', () => positionRowIndicator(false));

  window.addEventListener('paygauge:langchange', (e) => {
    const nextLang = normalizeLocale(e.detail?.lang);
    if (nextLang === currentLang) return;
    currentLang = nextLang;
    applyStaticI18n();
    render({ animateIndicator: false });
  });

  hydrateFromQuery();
  syncYearDropdownUi();
  render({ animateIndicator: false });
}

export function initTwTaxRatesExplorers() {
  document.querySelectorAll('[data-tw-tax-rates-root]').forEach(initSingleTwTaxRates);
}
