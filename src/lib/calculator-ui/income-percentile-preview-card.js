// src/lib/calculator-ui/income-percentile-preview-card.js
// Manages Layer 3 Card 4: National Income Percentile mini SVG distribution curve
// and dynamic deep-link (/au/income-percentile?salary=&basis=all).

import { buildIncomePreviewChartGeometry } from '../au/income-percentile-charts.js';
import { formatPercentilePreviewBadge } from '../au/income-percentile-i18n.js';
import { isCompactChartViewport } from '../charts/responsive-chart-observer.js';
import { localizePath } from '../../i18n/index.js';

let previewSeq = 0;

export function createIncomePercentilePreviewCardController(root) {
  const card = root.querySelector('[data-income-pct-card]');
  if (!card) {
    return { update() {} };
  }

  const elBadge = card.querySelector('[data-ipp="badge"]');
  const elSvg = card.querySelector('[data-ipp="svg"]');
  const elCta = card.querySelector('[data-ipp="cta"]');
  const gradId = `inc-preview-grad-live-${++previewSeq}`;
  const clipId = `inc-preview-clip-live-${previewSeq}`;

  function renderSvg(chart) {
    if (!elSvg) return;
    const clipW = chart.hasUserMarker ? chart.userX : 0;

    const markerHtml = chart.hasUserMarker
      ? `<g>` +
        `<line class="ipp-user-line" x1="${chart.userX.toFixed(2)}" y1="${chart.userY.toFixed(2)}" x2="${chart.userX.toFixed(2)}" y2="${chart.baseY.toFixed(2)}" />` +
        `<circle class="ipp-dot-halo" cx="${chart.userX.toFixed(2)}" cy="${chart.userY.toFixed(2)}" r="5.5" />` +
        `<circle class="ipp-dot" cx="${chart.userX.toFixed(2)}" cy="${chart.userY.toFixed(2)}" r="3" />` +
        `</g>`
      : '';

    const ticksHtml = chart.xTicks
      .map((t, idx) => {
        const anchor = idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle';
        return `<text class="ipp-axis-label" x="${t.x.toFixed(2)}" y="${chart.vbH - 5}" text-anchor="${anchor}">${t.label}</text>`;
      })
      .join('');

    elSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    elSvg.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />` +
      `<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />` +
      `</linearGradient>` +
      `<clipPath id="${clipId}">` +
      `<rect x="0" y="0" width="${clipW.toFixed(2)}" height="${chart.vbH}" />` +
      `</clipPath>` +
      `</defs>` +
      `<path class="ipp-area-bg" d="${chart.areaPath}" />` +
      `<path class="ipp-line-bg" d="${chart.linePath}" />` +
      `<g clip-path="url(#${clipId})">` +
      `<path class="ipp-area-active" d="${chart.areaPath}" fill="url(#${gradId})" />` +
      `<path class="ipp-line-active" d="${chart.linePath}" />` +
      `</g>` +
      `<line class="ipp-median-line" x1="${chart.medianX.toFixed(2)}" y1="${chart.padT}" x2="${chart.medianX.toFixed(2)}" y2="${chart.baseY.toFixed(2)}" />` +
      markerHtml +
      `<line class="ipp-base" x1="${chart.padL}" y1="${chart.baseY.toFixed(2)}" x2="${chart.vbW - chart.padR}" y2="${chart.baseY.toFixed(2)}" />` +
      ticksHtml;
  }

  return {
    update({ lang, annualSalary }) {
      const safeSalary = Math.max(0, Number(annualSalary) || 0);
      const compact = isCompactChartViewport();
      const chart = buildIncomePreviewChartGeometry(safeSalary, 'all', { compact });

      if (elBadge) elBadge.textContent = formatPercentilePreviewBadge(chart.result.percentile, lang);
      renderSvg(chart);

      if (elCta) {
        const rounded = Math.round(safeSalary);
        elCta.setAttribute(
          'href',
          localizePath('/au/income-percentile', lang, {
            ...(rounded > 0 ? { salary: rounded } : {}),
            basis: 'all',
          })
        );
      }
    },
  };
}
