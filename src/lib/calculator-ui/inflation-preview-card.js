// src/lib/calculator-ui/inflation-preview-card.js
// Manages Layer 3 Card 2: 5-Year Inflation Impact SVG chart, summary copy,
// and dynamic deep-link (/au/inflation?salary=...) synced to user salary.

import { buildFiveYearPreviewChartGeometry } from '../au/inflation-charts.js';
import { formatInflationPreviewCopy } from '../au/inflation-i18n.js';
import { isCompactChartViewport } from '../charts/responsive-chart-observer.js';
import { localizePath } from '../../i18n/index.js';

let gradCounter = 0;

export function createInflationPreviewCardController(root) {
  const card = root.querySelector('[data-inflation-card]');
  if (!card) {
    return { update() {} };
  }

  const elBadge = card.querySelector('[data-ic="badge"]');
  const elSvg = card.querySelector('[data-ic="svg"]');
  const elCta = card.querySelector('[data-ic="cta"]');
  const gradId = `inf-preview-grad-live-${++gradCounter}`;

  function renderSvg(chart) {
    if (!elSvg) return;

    const yGrid = chart.yTicks
      .map(
        (t) =>
          `<g>` +
          `<line class="ic-grid" x1="${chart.padL}" y1="${t.y}" x2="${chart.vbW - chart.padR}" y2="${t.y}" />` +
          `<text class="ic-axis-label" x="${chart.padL - 7}" y="${t.y + 3.5}" text-anchor="end">${t.label}</text>` +
          `</g>`
      )
      .join('');

    const midDots = chart.points
      .slice(1, -1)
      .map((p) => `<circle class="ic-mid-dot" cx="${p.x}" cy="${p.y}" r="2.2" />`)
      .join('');

    const xLabels = chart.points
      .map((p, idx) => {
        const anchor = idx === 0 ? 'start' : idx === chart.points.length - 1 ? 'end' : 'middle';
        return `<text class="ic-axis-label" x="${p.x}" y="${chart.vbH - 6}" text-anchor="${anchor}">${p.yearLabel}</text>`;
      })
      .join('');

    const startLabelY = Math.max(13, chart.first.y - 12);
    const endLabelY = Math.max(13, chart.last.y - 10);

    elSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    elSvg.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--warn)" stop-opacity="0.24" />` +
      `<stop offset="100%" stop-color="var(--warn)" stop-opacity="0.01" />` +
      `</linearGradient>` +
      `</defs>` +
      yGrid +
      `<line class="ic-baseline" x1="${chart.padL}" y1="${chart.baselineY}" x2="${chart.vbW - chart.padR}" y2="${chart.baselineY}" />` +
      `<path class="ic-area" d="${chart.areaPath}" fill="url(#${gradId})" />` +
      `<path class="ic-line" d="${chart.linePath}" />` +
      midDots +
      `<circle class="ic-start-dot" cx="${chart.first.x}" cy="${chart.first.y}" r="2.8" />` +
      `<text class="ic-point-label is-start" x="${chart.first.x}" y="${startLabelY}" text-anchor="start">${chart.first.formatted}</text>` +
      `<circle class="ic-dot-halo" cx="${chart.last.x}" cy="${chart.last.y}" r="6" />` +
      `<circle class="ic-dot" cx="${chart.last.x}" cy="${chart.last.y}" r="3.2" />` +
      `<text class="ic-point-label is-end" x="${chart.last.x}" y="${endLabelY}" text-anchor="end">${chart.last.formatted}</text>` +
      xLabels;
  }

  return {
    update({ lang, annualSalary }) {
      const compact = isCompactChartViewport();
      const chart = buildFiveYearPreviewChartGeometry(annualSalary, { compact });
      const copy = formatInflationPreviewCopy(lang, chart.trend);

      if (elBadge) elBadge.textContent = copy.badge;
      renderSvg(chart);
      if (elCta) {
        const rounded = Math.round(Math.max(0, Number(annualSalary) || 0));
        elCta.setAttribute(
          'href',
          localizePath('/au/inflation', lang, rounded > 0 ? { salary: rounded } : null)
        );
      }
    },
  };
}
