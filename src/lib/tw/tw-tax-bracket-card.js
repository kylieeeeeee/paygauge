// src/lib/tw/tw-tax-bracket-card.js
// Cloned 1:1 from src/lib/calculator-ui/tax-bracket-card.js for Taiwan (/tw):
// Manages Layer 3 Marginal Tax Brackets SVG step chart with smooth 60fps clip-path sweep.

import { buildTwPreviewTaxStepChartGeometry } from './tw-insights.js';
import { localizePath } from '../../i18n/index.js';

let idCounter = 0;

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

export function createTwTaxBracketCardController(root) {
  const card = root.querySelector('[data-tw-tax-card]');
  if (!card) {
    return { update() {} };
  }

  const elSvg = card.querySelector('[data-tc="svg"]');
  const elCta = card.querySelector('[data-tc="cta"]');
  const uid = ++idCounter;
  const gradId = `tw-tax-step-grad-live-${uid}`;
  const clipId = `tw-tax-step-clip-live-${uid}`;

  let lastScheduleKey = '';
  let lastWasTopBracket = false;
  let currentVisualX = null;
  let animFrame = null;
  let animTargetX = null;

  function buildStaticScaffold(chart) {
    if (!elSvg) return;

    const yGrid = chart.yTicks
      .map(
        (t) =>
          `<g>` +
          `<line class="tc-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
          `<text class="tc-axis-label" x="${chart.padL - 7}" y="${t.y + 3.5}" text-anchor="end">${t.label}</text>` +
          `</g>`
      )
      .join('');

    const stepLabels = chart.stepSegments
      .filter((seg) => seg.width >= 30)
      .map((seg) => {
        const cls = seg.isCurrent ? 'tc-step-label is-current' : 'tc-step-label';
        const yPos = Math.max(12, seg.y - 6);
        return `<text class="${cls}" data-tc-step="${seg.index}" x="${seg.midX}" y="${yPos}" text-anchor="middle">${seg.rateLabel}</text>`;
      })
      .join('');

    const xLabels = chart.xTicks
      .map(
        (t) =>
          `<text class="tc-axis-label" x="${t.x}" y="${chart.vbH - 6}" text-anchor="${t.anchor || 'middle'}">${t.label}</text>`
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
      `<rect data-tc="clip-rect" x="0" y="0" width="0" height="${chart.vbH}" />` +
      `</clipPath>` +
      `</defs>` +
      yGrid +
      `<path class="tc-area-bg" d="${chart.fullAreaPath}" />` +
      `<path class="tc-line-bg" d="${chart.fullLinePath}" />` +
      `<g clip-path="url(#${clipId})">` +
      `<path class="tc-area-active" d="${chart.fullAreaPath}" fill="url(#${gradId})" />` +
      `<path class="tc-line-active" d="${chart.fullLinePath}" />` +
      `</g>` +
      stepLabels +
      `<g class="tc-marker" data-tc="marker" style="display:none;">` +
      `<line class="tc-drop-line" data-tc="drop-line" x1="0" y1="0" x2="0" y2="${chart.baseY}" />` +
      `<circle class="tc-dot-halo" data-tc="dot-halo" cx="0" cy="0" r="6" />` +
      `<circle class="tc-dot" data-tc="dot" cx="0" cy="0" r="3.2" />` +
      `</g>` +
      xLabels;
  }

  function applyVisualPosition(chart, xPos, { finished = false } = {}) {
    if (!elSvg) return;
    const clipRect = elSvg.querySelector('[data-tc="clip-rect"]');
    const marker = elSvg.querySelector('[data-tc="marker"]');
    const dropLine = elSvg.querySelector('[data-tc="drop-line"]');
    const dotHalo = elSvg.querySelector('[data-tc="dot-halo"]');
    const dot = elSvg.querySelector('[data-tc="dot"]');

    if (!chart.hasUserMarker) {
      if (clipRect) clipRect.setAttribute('width', '0');
      if (marker) marker.style.display = 'none';
      return;
    }

    const clipWidth = finished && chart.info.isTopBracket ? chart.vbW : Math.max(0, xPos);
    if (clipRect) clipRect.setAttribute('width', clipWidth.toFixed(2));

    if (marker) marker.style.display = '';
    if (dropLine) {
      dropLine.style.display = chart.showDropLine ? '' : 'none';
      dropLine.setAttribute('x1', xPos.toFixed(2));
      dropLine.setAttribute('x2', xPos.toFixed(2));
      dropLine.setAttribute('y1', String(chart.userY));
      dropLine.setAttribute('y2', String(chart.baseY));
    }
    if (dotHalo) {
      dotHalo.setAttribute('cx', xPos.toFixed(2));
      dotHalo.setAttribute('cy', String(chart.userY));
    }
    if (dot) {
      dot.setAttribute('cx', xPos.toFixed(2));
      dot.setAttribute('cy', String(chart.userY));
    }
  }

  function animateToPosition(chart, fromX, toX, durationMs = 240) {
    if (animFrame !== null) {
      cancelAnimationFrame(animFrame);
      animFrame = null;
    }
    animTargetX = toX;

    const startTime = performance.now();
    function tick(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = easeOutCubic(t);
      const x = fromX + (toX - fromX) * eased;
      currentVisualX = x;
      applyVisualPosition(chart, x, { finished: t >= 1 });

      if (t < 1) {
        animFrame = requestAnimationFrame(tick);
      } else {
        animFrame = null;
        animTargetX = null;
        currentVisualX = toX;
      }
    }
    animFrame = requestAnimationFrame(tick);
  }

  function renderSvg(chart, scheduleKey) {
    if (!elSvg) return;

    const hadPreviousSchedule = lastScheduleKey !== '';
    const prevVisualBeforeSwap = currentVisualX;
    const scheduleChanged = scheduleKey !== lastScheduleKey;
    if (scheduleChanged) {
      if (animFrame !== null) {
        cancelAnimationFrame(animFrame);
        animFrame = null;
        animTargetX = null;
      }
      buildStaticScaffold(chart);
      lastScheduleKey = scheduleKey;
      currentVisualX = null;

      if (hadPreviousSchedule) {
        elSvg.classList.remove('is-schedule-swap');
        void elSvg.getBoundingClientRect();
        elSvg.classList.add('is-schedule-swap');
      }
    }

    elSvg.querySelectorAll('[data-tc-step]').forEach((node) => {
      const idx = Number(node.getAttribute('data-tc-step'));
      node.classList.toggle('is-current', chart.hasUserMarker && idx === chart.info.currentIndex);
    });

    const isTop = chart.hasUserMarker && chart.info.isTopBracket;
    const targetX = chart.hasUserMarker ? chart.userX : 0;

    if (scheduleChanged && hadPreviousSchedule && chart.hasUserMarker) {
      lastWasTopBracket = isTop;
      const startX =
        prevVisualBeforeSwap !== null
          ? Math.min(prevVisualBeforeSwap, targetX) * 0.72 + chart.padL * 0.28
          : chart.padL;
      currentVisualX = startX;
      applyVisualPosition(chart, startX, { finished: false });
      animateToPosition(chart, startX, targetX, 260);
      return;
    }

    if (
      !scheduleChanged &&
      animFrame !== null &&
      animTargetX !== null &&
      Math.abs(animTargetX - targetX) < 0.5
    ) {
      lastWasTopBracket = isTop;
      return;
    }

    const crossedTop = isTop !== lastWasTopBracket;
    const shouldAnimate =
      !scheduleChanged &&
      currentVisualX !== null &&
      Math.abs(targetX - currentVisualX) > 1 &&
      (crossedTop || Math.abs(targetX - currentVisualX) > 22);

    lastWasTopBracket = isTop;

    if (shouldAnimate) {
      animateToPosition(chart, currentVisualX, targetX, crossedTop ? 240 : 200);
    } else {
      if (animFrame !== null) {
        cancelAnimationFrame(animFrame);
        animFrame = null;
        animTargetX = null;
      }
      currentVisualX = targetX;
      applyVisualPosition(chart, targetX, { finished: true });
    }
  }

  return {
    update({ lang, year, residency, annualGross, extraDeductions = 0 }) {
      const chart = buildTwPreviewTaxStepChartGeometry(
        annualGross,
        year,
        residency,
        extraDeductions
      );
      const scheduleKey = `${year}:${residency}:${Math.round(extraDeductions || 0)}`;

      renderSvg(chart, scheduleKey);
      if (elCta) {
        const salaryForUrl = Math.round(Math.max(0, Number(annualGross) || 0));
        elCta.setAttribute(
          'href',
          localizePath('/tw/tax-rates', lang, {
            ...(salaryForUrl > 0 ? { salary: salaryForUrl } : {}),
            year,
            residency,
          })
        );
      }
    },
  };
}
