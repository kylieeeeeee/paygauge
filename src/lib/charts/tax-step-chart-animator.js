// src/lib/charts/tax-step-chart-animator.js
// Shared pure SVG rendering & 60fps requestAnimationFrame animation helpers for
// PayGauge's Marginal Tax Rate Step Chart and Effective Tax Rate Curve.
// Used identically by both Australia (/ & /au/tax-rates) and Taiwan (/tw & /tw/tax-rates).

export function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
  );
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Build a smooth rounded-corner SVG path string from an array of [x, y] points.
 */
export function buildRoundedStepPath(rawPts, radius = 4) {
  const pts = [];
  for (const p of rawPts) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > 0.01 || Math.abs(prev[1] - p[1]) > 0.01) {
      pts.push(p);
    }
  }
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;

  const cmds = [`M ${pts[0][0]} ${pts[0][1]}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const len1 = Math.hypot(dx1, dy1);
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len2 = Math.hypot(dx2, dy2);
    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 0.25) {
      cmds.push(`L ${curr[0]} ${curr[1]}`);
      continue;
    }
    const sx = round2(curr[0] - (dx1 / len1) * r);
    const sy = round2(curr[1] - (dy1 / len1) * r);
    const ex = round2(curr[0] + (dx2 / len2) * r);
    const ey = round2(curr[1] + (dy2 / len2) * r);
    cmds.push(`L ${sx} ${sy} Q ${curr[0]} ${curr[1]} ${ex} ${ey}`);
  }
  const last = pts[pts.length - 1];
  cmds.push(`L ${last[0]} ${last[1]}`);
  return cmds.join(' ');
}

/**
 * Resolve X-axis tick labels with guaranteed right-edge collision protection.
 * Always preserves the first tick (origin) and the rightmost max-domain tick;
 * any intermediate tick closer than `minRightGap` to the rightmost tick (or closer
 * than `minMidGap` to the previous kept tick) is automatically omitted.
 */
export function resolveNonOverlappingXTicks(
  rawTicks,
  { minMidGap = 62, minRightGap = 72, preserveRightmost = true } = {}
) {
  if (!Array.isArray(rawTicks) || rawTicks.length <= 1) {
    return Array.isArray(rawTicks) ? [...rawTicks] : [];
  }

  const kept = [rawTicks[0]];
  const lastIndex = rawTicks.length - 1;
  const midEnd = preserveRightmost ? lastIndex : rawTicks.length;

  for (let i = 1; i < midEnd; i++) {
    const tick = rawTicks[i];
    const prev = kept[kept.length - 1];
    if (tick.x - prev.x >= minMidGap) {
      kept.push(tick);
    }
  }

  if (preserveRightmost) {
    const rightmost = rawTicks[lastIndex];
    while (kept.length > 1 && rightmost.x - kept[kept.length - 1].x < minRightGap) {
      kept.pop();
    }
    if (rightmost.x - kept[kept.length - 1].x >= minRightGap || kept.length === 1) {
      kept.push(rightmost);
    }
  }

  return kept;
}

/**
 * Shared animator for Layer 3 Calculator preview step chart
 * (`TaxBracketCard` on AU `/` and `TwTaxBracketCard` on TW `/tw`).
 */
export function createPreviewStepChartAnimator({
  svgEl,
  gradId,
  clipId,
  dataPrefix = 'tc',
}) {
  let lastScheduleKey = '';
  let lastWasTopBracket = false;
  let currentVisualX = null;
  let animFrame = null;
  let animTargetX = null;

  function buildStaticScaffold(chart) {
    if (!svgEl) return;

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
        return `<text class="${cls}" data-${dataPrefix}-step="${seg.index}" x="${seg.midX}" y="${yPos}" text-anchor="middle">${seg.rateLabel}</text>`;
      })
      .join('');

    const xLabels = chart.xTicks
      .map(
        (t) =>
          `<text class="tc-axis-label" x="${t.x}" y="${chart.vbH - 6}" text-anchor="${t.anchor || 'middle'}">${t.label}</text>`
      )
      .join('');

    svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    svgEl.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--danger)" stop-opacity="0.22" />` +
      `<stop offset="100%" stop-color="var(--danger)" stop-opacity="0.01" />` +
      `</linearGradient>` +
      `<clipPath id="${clipId}">` +
      `<rect data-${dataPrefix}="clip-rect" x="0" y="0" width="0" height="${chart.vbH}" />` +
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
      `<g class="tc-marker" data-${dataPrefix}="marker" style="display:none;">` +
      `<line class="tc-drop-line" data-${dataPrefix}="drop-line" x1="0" y1="0" x2="0" y2="${chart.baseY}" />` +
      `<circle class="tc-dot-halo" data-${dataPrefix}="dot-halo" cx="0" cy="0" r="6" />` +
      `<circle class="tc-dot" data-${dataPrefix}="dot" cx="0" cy="0" r="3.2" />` +
      `</g>` +
      xLabels;
  }

  function applyVisualPosition(chart, xPos, { finished = false } = {}) {
    if (!svgEl) return;
    const clipRect = svgEl.querySelector(`[data-${dataPrefix}="clip-rect"]`);
    const marker = svgEl.querySelector(`[data-${dataPrefix}="marker"]`);
    const dropLine = svgEl.querySelector(`[data-${dataPrefix}="drop-line"]`);
    const dotHalo = svgEl.querySelector(`[data-${dataPrefix}="dot-halo"]`);
    const dot = svgEl.querySelector(`[data-${dataPrefix}="dot"]`);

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
    if (prefersReducedMotion()) {
      animTargetX = null;
      currentVisualX = toX;
      applyVisualPosition(chart, toX, { finished: true });
      return;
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

  function render(chart, scheduleKey) {
    if (!svgEl) return;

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
        svgEl.classList.remove('is-schedule-swap');
        void svgEl.getBoundingClientRect();
        svgEl.classList.add('is-schedule-swap');
      }
    }

    svgEl.querySelectorAll(`[data-${dataPrefix}-step]`).forEach((node) => {
      const idx = Number(node.getAttribute(`data-${dataPrefix}-step`));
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

  return { render };
}

/**
 * Shared animator for standalone Tax Rates dual-curve SVG chart
 * (Marginal Tax Rate stepped curve + smooth Effective Tax Rate curve)
 * on both AU `/au/tax-rates` and TW `/tw/tax-rates`.
 */
export function createDualCurveStepChartAnimator({
  svgEl,
  gradId,
  clipId,
  dataPrefix = 'tr',
  getScheduleMeta,
  buildGeometryForDomain,
  formatMarkerTag,
}) {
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
    if (!svgEl) return;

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
        return `<text class="${cls}" data-${dataPrefix}-step="${seg.index}" x="${seg.midX}" y="${yPos}" text-anchor="middle">${seg.rateLabel}</text>`;
      })
      .join('');

    const xLabels = chart.xTicks
      .map(
        (t) =>
          `<text class="tr-axis-label" x="${t.x}" y="${chart.vbH - 8}" text-anchor="${t.anchor}">${t.label}</text>`
      )
      .join('');

    svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    svgEl.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--danger)" stop-opacity="0.22" />` +
      `<stop offset="100%" stop-color="var(--danger)" stop-opacity="0.01" />` +
      `</linearGradient>` +
      `<clipPath id="${clipId}">` +
      `<rect data-${dataPrefix}="clip-rect" x="0" y="0" width="0" height="${chart.vbH}" />` +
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
      `<g class="tr-marker" data-${dataPrefix}="marker" style="display:none;">` +
      `<line class="tr-drop-line" data-${dataPrefix}="drop-line" x1="0" y1="${chart.padT - 2}" x2="0" y2="${chart.baseY}" />` +
      `<circle class="tr-dot-eff-halo" data-${dataPrefix}="dot-eff-halo" cx="0" cy="0" r="5.5" />` +
      `<circle class="tr-dot-eff" data-${dataPrefix}="dot-eff" cx="0" cy="0" r="3.2" />` +
      `<circle class="tr-dot-halo" data-${dataPrefix}="dot-halo" cx="0" cy="0" r="6.5" />` +
      `<circle class="tr-dot" data-${dataPrefix}="dot" cx="0" cy="0" r="3.6" />` +
      `<text class="tr-marker-tag" data-${dataPrefix}="marker-tag" x="0" y="14" text-anchor="middle"></text>` +
      `</g>` +
      xLabels;
  }

  function applyChartMarker(chart, xPos, effXPos, effYPos, { finished = false } = {}) {
    if (!svgEl) return;
    const meta = getScheduleMeta(chart);
    const clipRect = svgEl.querySelector(`[data-${dataPrefix}="clip-rect"]`);
    const marker = svgEl.querySelector(`[data-${dataPrefix}="marker"]`);
    const dropLine = svgEl.querySelector(`[data-${dataPrefix}="drop-line"]`);
    const dotEffHalo = svgEl.querySelector(`[data-${dataPrefix}="dot-eff-halo"]`);
    const dotEff = svgEl.querySelector(`[data-${dataPrefix}="dot-eff"]`);
    const dotHalo = svgEl.querySelector(`[data-${dataPrefix}="dot-halo"]`);
    const dot = svgEl.querySelector(`[data-${dataPrefix}="dot"]`);
    const tag = svgEl.querySelector(`[data-${dataPrefix}="marker-tag"]`);

    if (!chart.hasUserMarker) {
      if (clipRect) clipRect.setAttribute('width', '0');
      if (marker) marker.style.display = 'none';
      return;
    }

    const clipW = finished && meta.isTopBracket ? chart.vbW : Math.max(0, xPos);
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
      tag.setAttribute('x', String(chart.userLabelX));
      tag.setAttribute('text-anchor', chart.userLabelAnchor);
      tag.textContent = formatMarkerTag(chart);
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
    context,
    durationMs = 320
  ) {
    cancelDomainAnim();
    if (animFrame !== null) {
      cancelAnimationFrame(animFrame);
      animFrame = null;
      animTargetX = null;
    }

    if (prefersReducedMotion() || Math.abs(toXMax - fromXMax) < 1) {
      const finalChart = buildGeometryForDomain({
        salary: toSalary,
        xMaxOverride: toXMax,
        context,
      });
      const finalMeta = getScheduleMeta(finalChart);
      buildChartScaffold(finalChart);
      currentVisualXMax = finalChart.xMax;
      currentVisualSalary = toSalary;
      currentVisualX = finalChart.hasUserMarker ? finalChart.userX : 0;
      currentVisualEffX = finalChart.hasUserMarker ? finalChart.userEffectiveX : 0;
      currentVisualEffY = finalChart.hasUserMarker ? finalChart.userEffectiveY : finalChart.baseY;
      lastScheduleKey = `${finalMeta.fyResKey}:${finalChart.xMax}:${finalChart.vbW}x${finalChart.vbH}`;
      latestChart = finalChart;
      latestEffX = currentVisualEffX;
      latestEffY = currentVisualEffY;
      applyChartMarker(finalChart, currentVisualX, currentVisualEffX, currentVisualEffY, {
        finished: true,
      });
      return;
    }

    const startTime = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = easeOutCubic(t);
      const interpXMax = fromXMax + (toXMax - fromXMax) * eased;
      const interpSalary = fromSalary + (toSalary - fromSalary) * eased;
      const frameChart = buildGeometryForDomain({
        salary: t >= 1 ? toSalary : interpSalary,
        xMaxOverride: t >= 1 ? toXMax : interpXMax,
        context,
      });
      const frameMeta = getScheduleMeta(frameChart);

      buildChartScaffold(frameChart);
      currentVisualXMax = frameChart.xMax;
      currentVisualSalary = frameMeta.salary;
      currentVisualX = frameChart.hasUserMarker ? frameChart.userX : 0;
      currentVisualEffX = frameChart.hasUserMarker ? frameChart.userEffectiveX : 0;
      currentVisualEffY = frameChart.hasUserMarker ? frameChart.userEffectiveY : frameChart.baseY;
      lastScheduleKey = `${frameMeta.fyResKey}:${frameChart.xMax}:${frameChart.vbW}x${frameChart.vbH}`;
      latestChart = frameChart;
      latestEffX = currentVisualEffX;
      latestEffY = currentVisualEffY;
      applyChartMarker(frameChart, currentVisualX, currentVisualEffX, currentVisualEffY, {
        finished: t >= 1,
      });

      if (t < 1) {
        domainAnimFrame = requestAnimationFrame(tick);
      } else {
        domainAnimFrame = null;
      }
    }
    domainAnimFrame = requestAnimationFrame(tick);
  }

  function render(chart, { instant = false, context = {} } = {}) {
    if (!svgEl) return;
    const meta = getScheduleMeta(chart);
    const fyResKey = meta.fyResKey;
    const scheduleKey = `${fyResKey}:${chart.xMax}:${chart.vbW}x${chart.vbH}`;
    const hadPrevious = lastScheduleKey !== '';
    const fyResChanged = fyResKey !== lastFyResKey;
    const domainChanged =
      hadPrevious &&
      !fyResChanged &&
      currentVisualXMax !== null &&
      Math.abs(chart.xMax - currentVisualXMax) > 1;

    if (domainChanged && !instant && buildGeometryForDomain) {
      lastWasTopBracket = chart.hasUserMarker && meta.isTopBracket;
      animateDomainTransition(
        currentVisualXMax,
        chart.xMax,
        currentVisualSalary ?? meta.salary,
        meta.salary,
        context,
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
        svgEl.classList.remove('is-schedule-swap');
        void svgEl.getBoundingClientRect();
        svgEl.classList.add('is-schedule-swap');
      }
    }

    svgEl.querySelectorAll(`[data-${dataPrefix}-step]`).forEach((node) => {
      const idx = Number(node.getAttribute(`data-${dataPrefix}-step`));
      node.classList.toggle(
        'is-current',
        chart.hasUserMarker && idx === meta.currentBracketIndex
      );
    });

    const isTop = chart.hasUserMarker && meta.isTopBracket;
    const targetX = chart.hasUserMarker ? chart.userX : 0;
    const targetEffX = chart.hasUserMarker ? chart.userEffectiveX : 0;
    const targetEffY = chart.hasUserMarker ? chart.userEffectiveY : chart.baseY;
    currentVisualSalary = meta.salary;
    latestChart = chart;
    latestEffX = targetEffX;
    latestEffY = targetEffY;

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
      applyChartMarker(chart, currentVisualX ?? targetX, targetEffX, targetEffY, {
        finished: false,
      });
      return;
    }

    const crossedTop = isTop !== lastWasTopBracket;
    lastWasTopBracket = isTop;

    const effJumped = prevEffX !== null && Math.abs(targetEffX - prevEffX) > 6;
    const xJumped = prevX !== null && Math.abs(targetX - prevX) > 16;
    const shouldAnimate =
      !prefersReducedMotion() &&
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

  return {
    render,
    cancelDomainAnim,
    getCurrentVisualXMax: () => currentVisualXMax,
  };
}
