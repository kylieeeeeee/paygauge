// src/lib/income-percentile-ui/controller.js
// Client-side controller for /au/income-percentile and /zh-tw/au/income-percentile.
// Hydrates ?salary=&basis= URL params, invokes src/lib/au/income-percentile.js,
// renders the pure inline SVG distribution curve with smooth clip transitions,
// updates P10-P99 milestones, and supports live in-place EN/zh-TW switching.

import { MILESTONE_PERCENTILES, getIncomeForPercentile } from '../au/income-percentile.js';
import {
  bindResponsiveChartRedraw,
  isCompactChartViewport,
} from '../charts/responsive-chart-observer.js';
import { localizePath, normalizeLocale } from '../../i18n/index.js';
import { buildIncomeDistributionChartGeometry } from '../au/income-percentile-charts.js';
import {
  DEFAULT_INCOME_PERCENTILE_SALARY,
  formatAud2,
  formatAudWhole,
  formatCompactAnnualRange,
  formatCompactWeeklyLabel,
  formatSignedAudWhole,
  formatTopBandLabel,
  getIncomePercentileLabels,
} from '../au/income-percentile-i18n.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { bindAnnualRecentSalaries } from '../recent-salaries.js';

let svgSeq = 0;

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function interpolateDensityAt(curve, annualIncome) {
  if (!curve || curve.length === 0 || annualIncome <= 0) return 0;
  if (annualIncome <= curve[0].annualIncome) {
    return (annualIncome / curve[0].annualIncome) * curve[0].smoothedDensity;
  }
  for (let i = 1; i < curve.length; i++) {
    if (annualIncome <= curve[i].annualIncome) {
      const a = curve[i - 1];
      const b = curve[i];
      const t = (annualIncome - a.annualIncome) / (b.annualIncome - a.annualIncome);
      return a.smoothedDensity + t * (b.smoothedDensity - a.smoothedDensity);
    }
  }
  return curve[curve.length - 1].smoothedDensity;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeBasis(val) {
  if (!val) return 'all';
  const low = String(val).trim().toLowerCase();
  return low === 'fulltime' || low === 'full-time' || low === 'ft' ? 'fullTime' : 'all';
}

function initSingleExplorer(root) {
  if (root.dataset.ipInitialized === 'true') return;
  root.dataset.ipInitialized = 'true';

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let basis = normalizeBasis(root.getAttribute('data-basis'));
  const gradId = `inc-dist-grad-live-${++svgSeq}`;
  const clipId = `inc-dist-clip-live-${svgSeq}`;

  const basisTabs = root.querySelector('[data-ip-basis-tabs]');
  const basisBtns = [...root.querySelectorAll('[data-ip-basis]')];
  const elSalary = root.querySelector('[data-ip="salary"]');
  const elSlider = root.querySelector('[data-ip="slider"]');
  const elSliderVal = root.querySelector('[data-ip-out="sliderVal"]');
  const elSliderTicks = root.querySelector('[data-ip="slider-ticks"]');
  const elHeroKicker = root.querySelector('[data-ip-out="heroKicker"]');
  const elHeroPct = root.querySelector('[data-ip-out="heroPercentile"]');
  const elStatBracket = root.querySelector('[data-ip-out="statBracket"]');
  const elStatVsMedian = root.querySelector('[data-ip-out="statVsMedian"]');
  const elStatVsMean = root.querySelector('[data-ip-out="statVsMean"]');
  const elChartSvg = root.querySelector('[data-ip="chart-svg"]');
  const elMilestonesBody = root.querySelector('[data-ip="milestones-body"]');
  const elRowIndicator = root.querySelector('[data-ip="row-indicator"]');
  const elBackCta = root.querySelector('[data-ip="back-cta"]');

  let currentSliderMax = elSlider ? Number(elSlider.max) || 300000 : 300000;
  let currentSliderVisualVal = elSlider
    ? Number(elSlider.value) || DEFAULT_INCOME_PERCENTILE_SALARY
    : DEFAULT_INCOME_PERCENTILE_SALARY;
  let currentSliderVisualMax = currentSliderMax;
  let sliderAnimFrame = null;

  // SVG chart scaffold & marker animation state
  let lastChartBasisKey = '';
  let currentVisualSalary = null;
  let markerAnimFrame = null;

  // Milestones table sliding indicator state
  let lastMilestonesKey = '';
  let hasPositionedIndicator = false;

  function syncRowIndicator({ instant = false } = {}) {
    if (!elRowIndicator || !elMilestonesBody) return;
    const activeRow = elMilestonesBody.querySelector('tr.is-current-tier');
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

  if (elSalary) {
    attachCurrencyInputFormatting(elSalary);
  }

  function syncBasisUi() {
    basisTabs?.setAttribute('data-active-index', basis === 'fullTime' ? '1' : '0');
    basisBtns.forEach((btn) => {
      const active = btn.getAttribute('data-ip-basis') === basis;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    root.setAttribute('data-basis', basis);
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
      const pBasis = params.get('basis') ?? params.get('cohort');
      if (pBasis) {
        basis = normalizeBasis(pBasis);
        syncBasisUi();
      }
    } catch {
      // Ignore malformed query string
    }
  }

  function buildChartScaffold(chart) {
    if (!elChartSvg) return;
    const res = chart.result;
    const gridLines = chart.gridYs
      .map(
        (g) =>
          `<line class="ip-grid" x1="${chart.padL}" y1="${g.y.toFixed(2)}" x2="${chart.vbW - chart.padR}" y2="${g.y.toFixed(2)}" />`
      )
      .join('');

    const xTicks = chart.xTicks
      .map((t, idx) => {
        const anchor = idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle';
        return `<text class="ip-axis-label" x="${t.x.toFixed(2)}" y="${chart.vbH - 8}" text-anchor="${anchor}">${escapeHtml(t.label)}</text>`;
      })
      .join('');

    elChartSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    elChartSvg.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />` +
      `<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />` +
      `</linearGradient>` +
      `<clipPath id="${clipId}">` +
      `<rect data-ip="clip-rect" x="0" y="0" width="0" height="${chart.vbH}" />` +
      `</clipPath>` +
      `</defs>` +
      gridLines +
      `<path class="ip-area-bg" d="${chart.areaPath}" />` +
      `<path class="ip-line-bg" d="${chart.linePath}" />` +
      `<g clip-path="url(#${clipId})">` +
      `<path class="ip-area-active" d="${chart.areaPath}" fill="url(#${gradId})" />` +
      `<path class="ip-line-active" d="${chart.linePath}" />` +
      `</g>` +
      `<line class="ip-ref-line is-median" x1="${chart.medianX.toFixed(2)}" y1="${chart.padT}" x2="${chart.medianX.toFixed(2)}" y2="${chart.baseY.toFixed(2)}" />` +
      `<text class="ip-ref-label is-median" x="${chart.medianX.toFixed(2)}" y="${chart.padT - 8}" text-anchor="middle">P50 ${escapeHtml(formatAudWhole(res.vsMedian.officialAnnual))}</text>` +
      `<line class="ip-ref-line is-mean" x1="${chart.meanX.toFixed(2)}" y1="${chart.padT + 14}" x2="${chart.meanX.toFixed(2)}" y2="${chart.baseY.toFixed(2)}" />` +
      `<g class="ip-user-marker" data-ip="user-marker" style="display:none;">` +
      `<line class="ip-user-line" data-ip="user-line" x1="${chart.padL}" y1="${chart.baseY.toFixed(2)}" x2="${chart.padL}" y2="${chart.baseY.toFixed(2)}" />` +
      `<circle class="ip-user-halo" data-ip="user-halo" cx="${chart.padL}" cy="${chart.baseY.toFixed(2)}" r="7" />` +
      `<circle class="ip-user-dot" data-ip="user-dot" cx="${chart.padL}" cy="${chart.baseY.toFixed(2)}" r="3.6" />` +
      `</g>` +
      `<line class="ip-axis-base" x1="${chart.padL}" y1="${chart.baseY.toFixed(2)}" x2="${chart.vbW - chart.padR}" y2="${chart.baseY.toFixed(2)}" />` +
      xTicks;
  }

  function applyChartMarkerAtSalary(chart, salaryVal) {
    if (!elChartSvg) return;
    const clipRect = elChartSvg.querySelector('[data-ip="clip-rect"]');
    const markerGroup = elChartSvg.querySelector('[data-ip="user-marker"]');
    const userLine = elChartSvg.querySelector('[data-ip="user-line"]');
    const userHalo = elChartSvg.querySelector('[data-ip="user-halo"]');
    const userDot = elChartSvg.querySelector('[data-ip="user-dot"]');

    if (salaryVal <= 0) {
      if (clipRect) clipRect.setAttribute('width', '0');
      if (markerGroup) markerGroup.style.display = 'none';
      return;
    }

    const clamped = clamp(salaryVal, 0, chart.maxXVal);
    const x = chart.padL + (clamped / chart.maxXVal) * chart.plotW;
    const dens = interpolateDensityAt(chart.result.distributionCurve, clamped);
    const y = chart.baseY - clamp(dens, 0, 1) * chart.plotH;

    if (clipRect) clipRect.setAttribute('width', x.toFixed(2));
    if (markerGroup) markerGroup.style.display = '';
    if (userLine) {
      userLine.setAttribute('x1', x.toFixed(2));
      userLine.setAttribute('y1', y.toFixed(2));
      userLine.setAttribute('x2', x.toFixed(2));
      userLine.setAttribute('y2', chart.baseY.toFixed(2));
    }
    if (userHalo) {
      userHalo.setAttribute('cx', x.toFixed(2));
      userHalo.setAttribute('cy', y.toFixed(2));
    }
    if (userDot) {
      userDot.setAttribute('cx', x.toFixed(2));
      userDot.setAttribute('cy', y.toFixed(2));
    }
  }

  function cancelMarkerAnim() {
    if (markerAnimFrame !== null) {
      cancelAnimationFrame(markerAnimFrame);
      markerAnimFrame = null;
    }
  }

  function renderChart(chart, { instant = false } = {}) {
    if (!elChartSvg) return;
    const basisKey = `${basis}:${chart.maxXVal}:${chart.vbW}x${chart.vbH}`;
    const scaffoldChanged = basisKey !== lastChartBasisKey;

    if (scaffoldChanged) {
      cancelMarkerAnim();
      buildChartScaffold(chart);
      lastChartBasisKey = basisKey;
    }

    const targetSalary = clamp(chart.result.annualIncome, 0, chart.maxXVal);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (
      instant ||
      prefersReduced ||
      currentVisualSalary === null ||
      Math.abs(targetSalary - currentVisualSalary) < 100
    ) {
      cancelMarkerAnim();
      currentVisualSalary = targetSalary;
      applyChartMarkerAtSalary(chart, targetSalary);
      return;
    }

    cancelMarkerAnim();
    const fromSalary = currentVisualSalary;
    const startTime = performance.now();
    const duration = 240;

    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = easeOutCubic(t);
      const val = fromSalary + (targetSalary - fromSalary) * eased;
      currentVisualSalary = val;
      applyChartMarkerAtSalary(chart, val);

      if (t < 1) {
        markerAnimFrame = requestAnimationFrame(tick);
      } else {
        markerAnimFrame = null;
        currentVisualSalary = targetSalary;
        applyChartMarkerAtSalary(chart, targetSalary);
      }
    }

    markerAnimFrame = requestAnimationFrame(tick);
  }

  function renderMilestones(res, labels) {
    if (!elMilestonesBody) return;
    const reachedList = MILESTONE_PERCENTILES.filter(
      (p) => res.annualIncome >= res.milestones[`p${p}`].annualIncome
    );
    const highestReached = reachedList.length > 0 ? reachedList[reachedList.length - 1] : null;
    const tableKey = `${basis}:${lang}`;
    const existingRows = elMilestonesBody.querySelectorAll('tr');
    const needsRebuild =
      tableKey !== lastMilestonesKey || existingRows.length !== MILESTONE_PERCENTILES.length;

    if (needsRebuild) {
      lastMilestonesKey = tableKey;
      elMilestonesBody.innerHTML = MILESTONE_PERCENTILES.map((p) => {
        const m = res.milestones[`p${p}`];
        const diff = res.annualIncome - m.annualIncome;
        const reached = diff >= 0;
        const isCurrentTier = p === highestReached;
        const anchorNote = m.isMedianAnchored
          ? `<span class="m-note is-anchor">${escapeHtml(labels.anchorNoteTag)}</span>`
          : '';

        return (
          `<tr class="${isCurrentTier ? 'is-current-tier' : ''}" data-milestone-p="${p}">` +
          `<td class="t-milestone"><span class="t-num t-strong">P${p}</span>${anchorNote}</td>` +
          `<td class="t-num t-muted">${escapeHtml(formatTopBandLabel(100 - p, lang))}</td>` +
          `<td class="t-right t-num t-strong">${formatAudWhole(m.annualIncome)}</td>` +
          `<td class="t-right t-num t-muted">${formatAud2(m.weeklyIncome)}</td>` +
          `<td class="t-right t-num ${reached ? 'is-pos' : 'is-neg'}" data-ip-cell="gap">${formatSignedAudWhole(diff)}</td>` +
          `<td class="t-right t-status ${reached ? 'is-pos' : 't-muted'}" data-ip-cell="status">${escapeHtml(reached ? labels.statusReached : labels.statusTarget)}</td>` +
          `</tr>`
        );
      }).join('');
    } else {
      MILESTONE_PERCENTILES.forEach((p, idx) => {
        const tr = existingRows[idx];
        if (!tr) return;
        const m = res.milestones[`p${p}`];
        const diff = res.annualIncome - m.annualIncome;
        const reached = diff >= 0;
        const isCurrentTier = p === highestReached;
        tr.classList.toggle('is-current-tier', isCurrentTier);
        const gapCell = tr.querySelector('[data-ip-cell="gap"]');
        if (gapCell) {
          gapCell.textContent = formatSignedAudWhole(diff);
          gapCell.className = `t-right t-num ${reached ? 'is-pos' : 'is-neg'}`;
        }
        const statusCell = tr.querySelector('[data-ip-cell="status"]');
        if (statusCell) {
          statusCell.textContent = reached ? labels.statusReached : labels.statusTarget;
          statusCell.className = `t-right t-status ${reached ? 'is-pos' : 't-muted'}`;
        }
      });
    }

    syncRowIndicator({ instant: needsRebuild });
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
    const labels = getIncomePercentileLabels(lang);
    const rawSalary = elSalary
      ? parseFormattedNumber(elSalary.value)
      : DEFAULT_INCOME_PERCENTILE_SALARY;
    const salary = Number.isFinite(rawSalary) ? Math.max(0, rawSalary) : 0;

    const compact = isCompactChartViewport();
    const chart = buildIncomeDistributionChartGeometry(salary, basis, { compact });
    const res = chart.result;

    if (elHeroKicker) {
      elHeroKicker.textContent =
        basis === 'fullTime' ? labels.heroKickerFullTime : labels.heroKickerAll;
    }
    if (elHeroPct) {
      elHeroPct.textContent = `${res.percentile.toFixed(2)}%`;
    }

    if (elStatBracket) elStatBracket.textContent = formatCompactWeeklyLabel(res.bracket.weeklyLabel);

    if (elStatVsMedian) {
      elStatVsMedian.textContent = formatSignedAudWhole(res.vsMedian.difference);
      elStatVsMedian.className = res.vsMedian.difference >= 0 ? 'is-accent' : 'is-danger';
    }

    if (elStatVsMean) {
      elStatVsMean.textContent = formatSignedAudWhole(res.vsMean.difference);
      elStatVsMean.className = res.vsMean.difference >= 0 ? 'is-accent' : 'is-danger';
    }

    syncSlider(salary, { fromSlider, instant });
    renderChart(chart, { instant: fromSlider || instant });
    renderMilestones(res, labels);

    if (elBackCta) {
      elBackCta.setAttribute(
        'href',
        localizePath('/au', lang, salary > 0 ? { salary: Math.round(salary) } : null)
      );
    }
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getIncomePercentileLabels(lang);

    document.title = labels.pageTitle;
    const headingEl = document.querySelector('[data-ip-page="heading"]');
    if (headingEl) headingEl.textContent = labels.heading;

    root.querySelectorAll('[data-ip-i18n]').forEach((el) => {
      const key = el.getAttribute('data-ip-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    update();
  }

  basisBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-ip-basis');
      if (!next || next === basis) return;
      basis = normalizeBasis(next);
      syncBasisUi();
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

  root.querySelectorAll('[data-ip-pct-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const targetPct = Number(chip.getAttribute('data-ip-pct-chip'));
      if (Number.isFinite(targetPct) && elSalary) {
        const reqIncome = Math.round(getIncomeForPercentile(targetPct, { cohort: basis }));
        setFormattedInputValue(elSalary, reqIncome);
        update();
      }
    });
  });

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) applyLanguage(e.detail.lang);
  });

  window.addEventListener('resize', () => syncRowIndicator({ instant: true }));

  applyUrlParams();
  if (elSalary && elSalary.value.trim() === '') {
    setFormattedInputValue(elSalary, DEFAULT_INCOME_PERCENTILE_SALARY);
  }
  update({ instant: true });

  bindResponsiveChartRedraw(elChartSvg?.parentElement || elChartSvg, () => update({ instant: true }));
}

export function initIncomePercentileExplorers() {
  document.querySelectorAll('[data-income-pct-root]').forEach(initSingleExplorer);
}
