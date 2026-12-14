// src/lib/tax-rates-ui/controller.js
// Client-side controller for the standalone /au/tax-rates explorer.
// Hydrates ?salary=&year=&residency= URL params, renders pure SVG step + effective
// rate chart with smooth clip animations, updates bracket tables, rule cards,
// historical Stage 3 reform comparisons, return CTA link, and live EN/zh-TW copy.

import { formatAud } from '../au-tax.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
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

let svgSeq = 0;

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

  let lang = root.getAttribute('data-lang') === 'zh-TW' ? 'zh-TW' : 'en';
  let financialYear = normalizeFinancialYear(root.getAttribute('data-financial-year'));
  let residency = normalizeResidency(root.getAttribute('data-residency'));

  const uid = ++svgSeq;
  const gradId = `tr-step-grad-live-${uid}`;
  const clipId = `tr-step-clip-live-${uid}`;

  const elResTabs = root.querySelector('[data-tr-res-tabs]');
  const resBtns = [...root.querySelectorAll('[data-tr-res]')];
  const elSalary = root.querySelector('[data-tr="salary"]');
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

  // SVG chart animation state
  let lastScheduleKey = '';
  let lastFyResKey = '';
  let lastWasTopBracket = false;
  let currentVisualX = null;
  let currentVisualEffX = null;
  let currentVisualEffY = null;
  let currentVisualXMax = null;
  let currentVisualSalary = null;
  let animFrame = null;
  let animTargetX = null;
  let domainAnimFrame = null;
  let latestChart = null;
  let latestEffX = null;
  let latestEffY = null;

  function buildChartScaffold(chart) {
    if (!elSvg) return;

    const yGrid = chart.yTicks
      .map(
        (t) =>
          `<g>` +
          `<line class="tr-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
          `<text class="tr-axis-label" x="${chart.padL - 8}" y="${t.y + 3.5}" text-anchor="end">${t.label}</text>` +
          `</g>`
      )
      .join('');

    const stepLabels = chart.stepSegments
      .filter((seg) => seg.width >= 34)
      .map((seg) => {
        const cls = seg.isCurrent ? 'tr-step-label is-current' : 'tr-step-label';
        const yPos = Math.max(14, seg.y - 7);
        return `<text class="${cls}" data-tr-step="${seg.index}" x="${seg.midX}" y="${yPos}" text-anchor="middle">${seg.rateLabel}</text>`;
      })
      .join('');

    const xLabels = chart.xTicks
      .map(
        (t) =>
          `<text class="tr-axis-label" x="${t.x}" y="${chart.vbH - 8}" text-anchor="${t.anchor}">${t.label}</text>`
      )
      .join('');

    elSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    elSvg.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--danger)" stop-opacity="0.22" />` +
      `<stop offset="100%" stop-color="var(--danger)" stop-opacity="0.01" />` +
      `</linearGradient>` +
      `<clipPath id="${clipId}">` +
      `<rect data-tr="clip-rect" x="0" y="0" width="0" height="${chart.vbH}" />` +
      `</clipPath>` +
      `</defs>` +
      yGrid +
      `<path class="tr-area-bg" d="${chart.fullAreaPath}" />` +
      `<path class="tr-line-bg" d="${chart.fullLinePath}" />` +
      `<g clip-path="url(#${clipId})">` +
      `<path class="tr-area-active" d="${chart.fullAreaPath}" fill="url(#${gradId})" />` +
      `<path class="tr-line-active" d="${chart.fullLinePath}" />` +
      `</g>` +
      `<path class="tr-line-effective" d="${chart.effectiveLinePath}" />` +
      stepLabels +
      `<g class="tr-marker" data-tr="marker" style="display:none;">` +
      `<line class="tr-drop-line" data-tr="drop-line" x1="0" y1="${chart.padT - 2}" x2="0" y2="${chart.baseY}" />` +
      `<circle class="tr-dot-eff-halo" data-tr="dot-eff-halo" cx="0" cy="0" r="5.5" />` +
      `<circle class="tr-dot-eff" data-tr="dot-eff" cx="0" cy="0" r="3.2" />` +
      `<circle class="tr-dot-halo" data-tr="dot-halo" cx="0" cy="0" r="6.5" />` +
      `<circle class="tr-dot" data-tr="dot" cx="0" cy="0" r="3.6" />` +
      `<text class="tr-marker-tag" data-tr="marker-tag" x="0" y="14" text-anchor="middle"></text>` +
      `</g>` +
      xLabels;
  }

  function applyChartMarker(chart, xPos, effXPos, effYPos, { finished = false } = {}) {
    if (!elSvg) return;
    const clipRect = elSvg.querySelector('[data-tr="clip-rect"]');
    const marker = elSvg.querySelector('[data-tr="marker"]');
    const dropLine = elSvg.querySelector('[data-tr="drop-line"]');
    const dotEffHalo = elSvg.querySelector('[data-tr="dot-eff-halo"]');
    const dotEff = elSvg.querySelector('[data-tr="dot-eff"]');
    const dotHalo = elSvg.querySelector('[data-tr="dot-halo"]');
    const dot = elSvg.querySelector('[data-tr="dot"]');
    const tag = elSvg.querySelector('[data-tr="marker-tag"]');

    if (!chart.hasUserMarker) {
      if (clipRect) clipRect.setAttribute('width', '0');
      if (marker) marker.style.display = 'none';
      return;
    }

    const clipW =
      finished && chart.snapshot.bracketInfo.isTopBracket ? chart.vbW : Math.max(0, xPos);
    if (clipRect) clipRect.setAttribute('width', clipW.toFixed(2));

    const safeEffY = Number.isFinite(effYPos) ? effYPos : chart.userEffectiveY;

    if (marker) marker.style.display = '';
    if (dropLine) {
      dropLine.style.display = chart.showDropLine ? '' : 'none';
      dropLine.setAttribute('x1', xPos.toFixed(2));
      dropLine.setAttribute('x2', xPos.toFixed(2));
    }
    if (dotEffHalo) {
      dotEffHalo.setAttribute('cx', effXPos.toFixed(2));
      dotEffHalo.setAttribute('cy', safeEffY.toFixed(2));
    }
    if (dotEff) {
      dotEff.setAttribute('cx', effXPos.toFixed(2));
      dotEff.setAttribute('cy', safeEffY.toFixed(2));
    }
    if (dotHalo) {
      dotHalo.setAttribute('cx', xPos.toFixed(2));
      dotHalo.setAttribute('cy', String(chart.userMarginalY));
    }
    if (dot) {
      dot.setAttribute('cx', xPos.toFixed(2));
      dot.setAttribute('cy', String(chart.userMarginalY));
    }
    if (tag) {
      const snap = chart.snapshot;
      tag.setAttribute('x', String(chart.userLabelX));
      tag.setAttribute('text-anchor', chart.userLabelAnchor);
      tag.textContent = `${chart.userSalaryCompact} (${snap.marginalPct}% / ${snap.effectiveIncomeTaxRate.toFixed(1)}%)`;
    }
  }

  function cancelDomainAnim() {
    if (domainAnimFrame !== null) {
      cancelAnimationFrame(domainAnimFrame);
      domainAnimFrame = null;
    }
  }

  function animateDomainTransition(
    fromXMax,
    toXMax,
    fromSalary,
    toSalary,
    targetFy,
    targetResidency,
    durationMs = 320
  ) {
    cancelDomainAnim();
    if (animFrame !== null) {
      cancelAnimationFrame(animFrame);
      animFrame = null;
      animTargetX = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (prefersReduced || Math.abs(toXMax - fromXMax) < 1) {
      const finalChart = buildTaxRatesStepChartGeometry({
        salary: toSalary,
        financialYear: targetFy,
        residency: targetResidency,
        xMaxOverride: toXMax,
      });
      buildChartScaffold(finalChart);
      currentVisualXMax = finalChart.xMax;
      currentVisualSalary = toSalary;
      currentVisualX = finalChart.hasUserMarker ? finalChart.userX : 0;
      currentVisualEffX = finalChart.hasUserMarker ? finalChart.userEffectiveX : 0;
      currentVisualEffY = finalChart.hasUserMarker ? finalChart.userEffectiveY : finalChart.baseY;
      lastScheduleKey = `${targetFy}:${targetResidency}:${finalChart.xMax}`;
      latestChart = finalChart;
      latestEffX = currentVisualEffX;
      latestEffY = currentVisualEffY;
      applyChartMarker(finalChart, currentVisualX, currentVisualEffX, currentVisualEffY, { finished: true });
      return;
    }

    const startTime = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = easeOutCubic(t);
      const interpXMax = fromXMax + (toXMax - fromXMax) * eased;
      const interpSalary = fromSalary + (toSalary - fromSalary) * eased;
      const frameChart = buildTaxRatesStepChartGeometry({
        salary: t >= 1 ? toSalary : interpSalary,
        financialYear: targetFy,
        residency: targetResidency,
        xMaxOverride: t >= 1 ? toXMax : interpXMax,
      });

      buildChartScaffold(frameChart);
      currentVisualXMax = frameChart.xMax;
      currentVisualSalary = frameChart.snapshot.salary;
      currentVisualX = frameChart.hasUserMarker ? frameChart.userX : 0;
      currentVisualEffX = frameChart.hasUserMarker ? frameChart.userEffectiveX : 0;
      currentVisualEffY = frameChart.hasUserMarker ? frameChart.userEffectiveY : frameChart.baseY;
      lastScheduleKey = `${targetFy}:${targetResidency}:${frameChart.xMax}`;
      latestChart = frameChart;
      latestEffX = currentVisualEffX;
      latestEffY = currentVisualEffY;
      applyChartMarker(frameChart, currentVisualX, currentVisualEffX, currentVisualEffY, { finished: t >= 1 });

      if (t < 1) {
        domainAnimFrame = requestAnimationFrame(tick);
      } else {
        domainAnimFrame = null;
      }
    }
    domainAnimFrame = requestAnimationFrame(tick);
  }

  function renderChart(chart, { instant = false } = {}) {
    if (!elSvg) return;
    const fyResKey = `${chart.snapshot.financialYear}:${chart.snapshot.residency}`;
    const scheduleKey = `${fyResKey}:${chart.xMax}`;
    const hadPrevious = lastScheduleKey !== '';
    const fyResChanged = fyResKey !== lastFyResKey;
    const domainChanged =
      hadPrevious &&
      !fyResChanged &&
      currentVisualXMax !== null &&
      Math.abs(chart.xMax - currentVisualXMax) > 1;

    // Smoothly morph the X-axis, green curve, and green dot when domain expands or retracts
    if (domainChanged && !instant) {
      lastWasTopBracket = chart.hasUserMarker && chart.snapshot.bracketInfo.isTopBracket;
      animateDomainTransition(
        currentVisualXMax,
        chart.xMax,
        currentVisualSalary ?? chart.snapshot.salary,
        chart.snapshot.salary,
        chart.snapshot.financialYear,
        chart.snapshot.residency,
        320
      );
      return;
    }

    cancelDomainAnim();
    const scheduleChanged = scheduleKey !== lastScheduleKey;
    const prevX = currentVisualX;
    const prevEffX = currentVisualEffX;
    const prevEffY = currentVisualEffY;

    if (scheduleChanged) {
      if (animFrame !== null) {
        cancelAnimationFrame(animFrame);
        animFrame = null;
        animTargetX = null;
      }
      buildChartScaffold(chart);
      lastScheduleKey = scheduleKey;
      lastFyResKey = fyResKey;
      currentVisualXMax = chart.xMax;
      currentVisualX = null;
      currentVisualEffX = null;
      currentVisualEffY = null;

      if (hadPrevious && fyResChanged && !instant) {
        elSvg.classList.remove('is-schedule-swap');
        void elSvg.getBoundingClientRect();
        elSvg.classList.add('is-schedule-swap');
      }
    }

    elSvg.querySelectorAll('[data-tr-step]').forEach((node) => {
      const idx = Number(node.getAttribute('data-tr-step'));
      node.classList.toggle(
        'is-current',
        chart.hasUserMarker && idx === chart.snapshot.bracketInfo.currentIndex
      );
    });

    const isTop = chart.hasUserMarker && chart.snapshot.bracketInfo.isTopBracket;
    const targetX = chart.hasUserMarker ? chart.userX : 0;
    const targetEffX = chart.hasUserMarker ? chart.userEffectiveX : 0;
    const targetEffY = chart.hasUserMarker ? chart.userEffectiveY : chart.baseY;
    currentVisualSalary = chart.snapshot.salary;
    latestChart = chart;
    latestEffX = targetEffX;
    latestEffY = targetEffY;

    // If an animation is already sweeping toward the same red-clip target while actively scrubbing,
    // keep the red sweep uninterrupted while immediately updating the salary readout and green dot.
    if (
      instant &&
      !scheduleChanged &&
      animFrame !== null &&
      animTargetX !== null &&
      Math.abs(animTargetX - targetX) < 0.5
    ) {
      lastWasTopBracket = isTop;
      currentVisualEffX = targetEffX;
      currentVisualEffY = targetEffY;
      applyChartMarker(chart, currentVisualX ?? targetX, targetEffX, targetEffY, { finished: false });
      return;
    }

    const crossedTop = isTop !== lastWasTopBracket;
    lastWasTopBracket = isTop;

    const effJumped = prevEffX !== null && Math.abs(targetEffX - prevEffX) > 6;
    const xJumped = prevX !== null && Math.abs(targetX - prevX) > 16;
    const shouldAnimate =
      chart.hasUserMarker &&
      hadPrevious &&
      (crossedTop || (!instant && (scheduleChanged || xJumped || effJumped)));

    if (shouldAnimate) {
      const startX =
        prevX !== null
          ? scheduleChanged
            ? Math.min(prevX, targetX) * 0.65 + chart.padL * 0.35
            : prevX
          : chart.padL;
      const startEffX = prevEffX !== null ? prevEffX : startX;
      const startEffY = prevEffY !== null ? prevEffY : targetEffY;
      const animateEff = !instant;
      const startTime = performance.now();
      const duration = scheduleChanged || crossedTop ? 240 : 220;

      if (animFrame !== null) cancelAnimationFrame(animFrame);
      animTargetX = targetX;
      function tick(now) {
        const activeChart = latestChart || chart;
        const t = Math.min(1, (now - startTime) / duration);
        const eased = easeOutCubic(t);
        const x = startX + (targetX - startX) * eased;
        const goalEffX = latestEffX ?? targetEffX;
        const goalEffY = latestEffY ?? targetEffY;
        const effX = animateEff ? startEffX + (goalEffX - startEffX) * eased : goalEffX;
        const effY = animateEff ? startEffY + (goalEffY - startEffY) * eased : goalEffY;
        currentVisualX = x;
        currentVisualEffX = effX;
        currentVisualEffY = effY;
        applyChartMarker(activeChart, x, effX, effY, { finished: t >= 1 });
        if (t < 1) {
          animFrame = requestAnimationFrame(tick);
        } else {
          animFrame = null;
          animTargetX = null;
          currentVisualX = targetX;
          currentVisualEffX = goalEffX;
          currentVisualEffY = goalEffY;
        }
      }
      animFrame = requestAnimationFrame(tick);
    } else {
      if (animFrame !== null) {
        cancelAnimationFrame(animFrame);
        animFrame = null;
        animTargetX = null;
      }
      currentVisualX = targetX;
      currentVisualEffX = targetEffX;
      currentVisualEffY = targetEffY;
      applyChartMarker(chart, targetX, targetEffX, targetEffY, { finished: true });
    }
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
    const dragXMaxOverride =
      isSliderDragging && currentVisualXMax !== null && salary <= currentVisualXMax
        ? currentVisualXMax
        : null;
    const chart = buildTaxRatesStepChartGeometry({
      salary,
      financialYear,
      residency,
      xMaxOverride: dragXMaxOverride,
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

    // 6 Rule Cards
    const ruleCards = formatRuleCardsCopy(lang, rules);
    ruleCards.forEach((c) => {
      const cardEl = root.querySelector(`[data-rule-card="${c.id}"]`);
      if (!cardEl) return;
      const titleEl = cardEl.querySelector('[data-rule-field="title"]');
      const headEl = cardEl.querySelector('[data-rule-field="headline"]');
      const detailEl = cardEl.querySelector('[data-rule-field="detail"]');
      if (titleEl) titleEl.textContent = c.title;
      if (headEl) {
        headEl.textContent = c.headline;
        headEl.className = `rule-headline is-${c.accent}`;
      }
      if (detailEl) detailEl.textContent = c.detail;
    });

    // Historical Tax Reform Comparison
    const elStage3 = root.querySelector('[data-tr-out="reformStage3"]');
    if (elStage3) {
      elStage3.textContent = `${formatSignedAud(comparison.highlights.stage3NetDiff)} ${labels.perYear}`;
      elStage3.className = deltaClass(comparison.highlights.stage3NetDiff);
    }
    const elCut2627 = root.querySelector('[data-tr-out="reformCut2627"]');
    if (elCut2627) {
      elCut2627.textContent = `${formatSignedAud(comparison.highlights.cut2627NetDiff)} ${labels.perYear}`;
      elCut2627.className = deltaClass(comparison.highlights.cut2627NetDiff);
    }

    if (elReformTbody) {
      elReformTbody.innerHTML = comparison.rows
        .map((r) => {
          const diffCls = r.isBaseline ? 't-muted' : deltaClass(r.netDiffVs2324);
          const diffText = r.isBaseline ? labels.baselineTag : formatSignedAud(r.netDiffVs2324);
          return (
            `<tr class="${r.isSelected ? 'is-selected' : ''}" data-reform-fy="${r.financialYear}">` +
            `<td class="t-fy"><button type="button" class="fy-row-btn" data-select-fy="${r.financialYear}">${formatFyDisplay(r.financialYear)}</button></td>` +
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
      const baseCalcHref = lang === 'zh-TW' ? '/zh-tw' : '/';
      const params = new URLSearchParams();
      if (salary > 0) params.set('salary', String(Math.round(salary)));
      params.set('year', snap.financialYear);
      params.set('residency', snap.residency);
      elBackCta.setAttribute('href', `${baseCalcHref}?${params.toString()}`);
    }

    // Sync BaseLayout ATO footer (official data source & applicable financial years)
    document.querySelectorAll('[data-fy-footer]').forEach((el) => {
      el.textContent =
        lang === 'zh-TW'
          ? `資料來源：澳洲稅務局（Australian Taxation Office, ATO）公開稅率與門檻（適用 2020–21 至 2026–27 財年，目前檢視 ${fyDisp}），僅供參考。`
          : `Source: Australian Taxation Office (ATO) published schedules (FY 2020–21 to FY 2026–27, viewing FY ${fyDisp}). Reference only.`;
    });
  }

  function applyLanguage(nextLang) {
    lang = nextLang === 'zh-TW' ? 'zh-TW' : 'en';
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
      update({ isSliderDragging: false });
    });
  }

  root.querySelectorAll('[data-tr-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const val = Number(chip.getAttribute('data-tr-chip'));
      if (Number.isFinite(val) && elSalary) {
        setFormattedInputValue(elSalary, val);
        update();
      }
    });
  });

  if (elReformTbody) {
    elReformTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-select-fy]');
      if (!btn) return;
      const nextFy = btn.getAttribute('data-select-fy');
      if (!nextFy || nextFy === financialYear) return;
      financialYear = normalizeFinancialYear(nextFy);
      fyDropdown.setValue(financialYear);
      root.setAttribute('data-financial-year', financialYear);
      update();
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
}

export function initTaxRatesExplorers() {
  document.querySelectorAll('[data-tax-rates-root]').forEach(initSingleExplorer);
}
