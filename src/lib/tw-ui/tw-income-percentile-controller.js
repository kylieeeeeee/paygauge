// src/lib/tw-ui/tw-income-percentile-controller.js
// Client-side controller for /tw/income-percentile.
// Handles URL ?salary=&basis= hydration, All vs Domestic Full-Time cohort switching,
// inverse percentile chips (P25–P99), interactive salary slider, live SVG curve updates,
// P10–P99 milestones table, and live 9-locale switching.

import {
  TW_MILESTONE_PERCENTILES,
  getTwIncomeForPercentile,
} from '../tw/tw-income-percentile.js';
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
import { buildTwIncomeDistributionChartGeometry } from './tw-income-percentile-charts.js';
import {
  formatSignedTwdWhole,
  formatTwMilestoneTopBandLabel,
  formatTwTopBandLabel,
  formatTwdWhole,
  getTwIncomePercentileLabels,
} from './tw-income-percentile-i18n.js';

let svgSeq = 0;

function renderDistributionSvg(svgEl, chart, gradId, clipId) {
  if (!svgEl) return;
  const res = chart.result;
  const gridLines = chart.gridYs
    .map(
      (g) =>
        `<line class="ip-grid" x1="${chart.padL}" y1="${g.y}" x2="${chart.vbW - chart.padR}" y2="${g.y}" />`
    )
    .join('');

  const xTicks = chart.xTicks
    .map((t, idx) => {
      const anchor = idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle';
      return `<text class="ip-axis-label" x="${t.x}" y="${chart.vbH - 8}" text-anchor="${anchor}">${t.label}</text>`;
    })
    .join('');

  const userMarker = chart.hasUserMarker
    ? `<g class="ip-user-marker" data-ip="user-marker">` +
      `<line class="ip-user-line" x1="${chart.userX}" y1="${chart.userY}" x2="${chart.userX}" y2="${chart.baseY}" />` +
      `<circle class="ip-user-halo" cx="${chart.userX}" cy="${chart.userY}" r="7" />` +
      `<circle class="ip-user-dot" cx="${chart.userX}" cy="${chart.userY}" r="3.6" />` +
      `</g>`
    : '';

  svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
  svgEl.innerHTML =
    `<defs>` +
    `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />` +
    `<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />` +
    `</linearGradient>` +
    `<clipPath id="${clipId}">` +
    `<rect data-ip="clip-rect" x="0" y="0" width="${chart.hasUserMarker ? chart.userX : 0}" height="${chart.vbH}" />` +
    `</clipPath>` +
    `</defs>` +
    gridLines +
    `<path class="ip-area-bg" d="${chart.areaPath}" />` +
    `<path class="ip-line-bg" d="${chart.linePath}" />` +
    `<g clip-path="url(#${clipId})">` +
    `<path class="ip-area-active" d="${chart.areaPath}" fill="url(#${gradId})" />` +
    `<path class="ip-line-active" d="${chart.linePath}" />` +
    `</g>` +
    `<line class="ip-ref-line is-median" x1="${chart.medianX}" y1="${chart.padT}" x2="${chart.medianX}" y2="${chart.baseY}" />` +
    `<text class="ip-ref-label is-median" x="${chart.medianX}" y="${chart.padT - 8}" text-anchor="middle">P50 ${formatTwdWhole(res.vsMedian.officialAnnual)}</text>` +
    `<line class="ip-ref-line is-mean" x1="${chart.meanX}" y1="${chart.padT + 14}" x2="${chart.meanX}" y2="${chart.baseY}" />` +
    userMarker +
    `<line class="ip-axis-base" x1="${chart.padL}" y1="${chart.baseY}" x2="${chart.vbW - chart.padR}" y2="${chart.baseY}" />` +
    xTicks;
}

function initTwIncomePercentileTool(root) {
  if (root.dataset.twIpInitialized === 'true') return;
  root.dataset.twIpInitialized = 'true';

  const idNum = ++svgSeq;
  const gradId = `tw-inc-dist-grad-${idNum}`;
  const clipId = `tw-inc-dist-clip-${idNum}`;

  let lang = normalizeLocale(root.getAttribute('data-lang'));
  let basis = root.getAttribute('data-basis') === 'domesticFullTime' ? 'domesticFullTime' : 'all';

  const basisTabsWrap = root.querySelector('[data-ip-basis-tabs]');
  const basisBtns = [...root.querySelectorAll('[data-ip-basis]')];
  const salaryInput = root.querySelector('[data-ip="salary"]');
  const quickBtns = [...root.querySelectorAll('[data-ip-quick]')];
  const chartSvg = root.querySelector('[data-ip="chart-svg"]');
  const sliderEl = root.querySelector('[data-ip="slider"]');
  const sliderValEl = root.querySelector('[data-ip-out="sliderVal"]');
  const sliderTicksEl = root.querySelector('[data-ip="slider-ticks"]');
  const tbodyEl = root.querySelector('[data-ip="milestones-tbody"]');

  attachCurrencyInputFormatting(salaryInput);

  const setOut = (key, val) => {
    const el = root.querySelector(`[data-ip-out="${key}"]`);
    if (el) el.textContent = val;
  };

  function setBasis(nextBasis) {
    basis = nextBasis === 'domesticFullTime' ? 'domesticFullTime' : 'all';
    root.setAttribute('data-basis', basis);
    if (basisTabsWrap) {
      basisTabsWrap.setAttribute('data-active-index', basis === 'domesticFullTime' ? '1' : '0');
    }
    basisBtns.forEach((btn) => {
      const active = btn.getAttribute('data-ip-basis') === basis;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function syncSlider(annualSalary) {
    if (!sliderEl) return;
    const sliderMax = Math.max(3000000, Math.ceil((annualSalary * 1.1) / 500000) * 500000);
    const val = Math.min(sliderMax, Math.max(0, Math.round(annualSalary)));
    const pct = sliderMax > 0 ? Math.min(100, (val / sliderMax) * 100) : 0;
    sliderEl.max = String(sliderMax);
    sliderEl.value = String(val);
    sliderEl.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
    if (sliderValEl) sliderValEl.textContent = formatTwdWhole(val);
    if (sliderTicksEl) {
      const fmtTick = (v) => {
        if (v <= 0) return '$0';
        if (v >= 1_000_000) {
          const rounded = Math.round((v / 1_000_000) * 10) / 10;
          return `$${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}M`;
        }
        return `$${Math.round(v / 1000)}k`;
      };
      sliderTicksEl.innerHTML =
        `<span>$0</span>` +
        `<span>${fmtTick(sliderMax / 3)}</span>` +
        `<span>${fmtTick((sliderMax * 2) / 3)}</span>` +
        `<span>${fmtTick(sliderMax)}</span>`;
    }
  }

  function renderMilestonesTable(res, labels) {
    if (!tbodyEl) return;
    tbodyEl.innerHTML = TW_MILESTONE_PERCENTILES.map((p) => {
      const m = res.milestones[`p${p}`];
      const diff = res.annualSalary - m.annualIncome;
      const reached = res.annualSalary > 0 && diff >= 0;
      const isMedian = p === 50;
      const topBand = formatTwMilestoneTopBandLabel(100 - p, lang);
      const badgeHtml = isMedian ? `<span class="m-note is-anchor">${labels.anchorNoteTag}</span>` : '';
      return (
        `<tr class="${isMedian ? 'is-median-row' : ''}" data-ip-row-p="${p}">` +
        `<td class="t-milestone"><span class="t-num t-strong">P${p}</span>${badgeHtml}</td>` +
        `<td class="t-num t-muted">${topBand}</td>` +
        `<td class="t-right t-num t-strong">${formatTwdWhole(m.annualIncome)}</td>` +
        `<td class="t-right t-num t-muted">${formatTwdWhole(m.monthlyEquivalent)}</td>` +
        `<td class="t-right t-num ${reached ? 'is-pos' : 'is-neg'}">${formatSignedTwdWhole(diff)}</td>` +
        `<td class="t-right t-status ${reached ? 'is-pos' : 't-muted'}">${reached ? labels.statusReached : labels.statusTarget}</td>` +
        `</tr>`
      );
    }).join('');
  }

  function updateAll({ fromSlider = false } = {}) {
    const labels = getTwIncomePercentileLabels(lang);
    const annualSalary = Math.max(0, parseFormattedNumber(salaryInput?.value));

    const compact = isCompactChartViewport();
    const chart = buildTwIncomeDistributionChartGeometry(annualSalary, basis, { compact });
    const res = chart.result;

    setOut(
      'heroKicker',
      basis === 'domesticFullTime' ? labels.heroKickerFullTime : labels.heroKickerAll
    );
    setOut('heroPercentile', `${res.percentile.toFixed(2)}%`);
    setOut('statTopBand', formatTwTopBandLabel(res.percentile, lang));

    const medEl = root.querySelector('[data-ip-out="statVsMedian"]');
    if (medEl) {
      medEl.textContent = formatSignedTwdWhole(res.vsMedian.difference);
      medEl.classList.toggle('is-accent', res.vsMedian.difference >= 0);
      medEl.classList.toggle('is-danger', res.vsMedian.difference < 0);
    }

    const meanEl = root.querySelector('[data-ip-out="statVsMean"]');
    if (meanEl) {
      meanEl.textContent = formatSignedTwdWhole(res.vsMean.difference);
      meanEl.classList.toggle('is-accent', res.vsMean.difference >= 0);
      meanEl.classList.toggle('is-danger', res.vsMean.difference < 0);
    }

    renderDistributionSvg(chartSvg, chart, gradId, clipId);
    renderMilestonesTable(res, labels);

    if (!fromSlider) {
      syncSlider(res.annualSalary);
    }
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const basisParam = params.get('basis');
      if (basisParam === 'domesticFullTime' || basisParam === 'fullTime' || basisParam === 'domestic_full_time') {
        setBasis('domesticFullTime');
      } else if (basisParam === 'all') {
        setBasis('all');
      }
      const salaryParam = Number(params.get('salary'));
      if (Number.isFinite(salaryParam) && salaryParam >= 0 && params.has('salary')) {
        setFormattedInputValue(salaryInput, Math.round(salaryParam));
      }
    } catch {
      // Ignore malformed params
    }
  }

  function applyLanguage(nextLang) {
    lang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', lang);
    const labels = getTwIncomePercentileLabels(lang);

    document.title = labels.pageTitle;
    const hHeading = document.querySelector('[data-tw-ip-page="heading"]');
    if (hHeading) hHeading.textContent = labels.heading;

    root.querySelectorAll('[data-ip-i18n]').forEach((el) => {
      const key = el.getAttribute('data-ip-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    updateAll();
  }

  basisBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-ip-basis');
      if (next) {
        setBasis(next);
        updateAll();
      }
    });
  });

  quickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-ip-quick'));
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

  root.querySelectorAll('[data-ip-pct-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetP = Number(btn.getAttribute('data-ip-pct-chip'));
      if (!Number.isFinite(targetP)) return;
      const annual = getTwIncomeForPercentile(targetP, basis);
      if (salaryInput) setFormattedInputValue(salaryInput, annual);
      updateAll();
    });
  });

  if (sliderEl) {
    sliderEl.addEventListener('input', () => {
      const annualVal = Number(sliderEl.value) || 0;
      const sliderMax = Number(sliderEl.max) || 3000000;
      const pct = sliderMax > 0 ? Math.min(100, (annualVal / sliderMax) * 100) : 0;
      sliderEl.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
      if (sliderValEl) sliderValEl.textContent = formatTwdWhole(annualVal);
      if (salaryInput) setFormattedInputValue(salaryInput, Math.round(annualVal));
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

export function initTwIncomePercentileExplorers() {
  document.querySelectorAll('[data-tw-income-pct-root]').forEach(initTwIncomePercentileTool);
}
