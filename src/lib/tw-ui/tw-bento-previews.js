// src/lib/tw-ui/tw-bento-previews.js
// Live client-side updaters for the 3 new /tw homepage Bento preview cards:
// Inflation, Tax Allocation, and Income Percentile.

import { calculateTwTaxAllocation } from '../tw/tw-tax-allocation.js';
import { buildTwFiveYearPreviewChartGeometry } from './tw-inflation-charts.js';
import { formatTwInflationPreviewCopy } from './tw-inflation-i18n.js';
import { buildTwTaxAllocationPreviewGeometry } from './tw-tax-allocation-charts.js';
import { formatTwdWhole } from './tw-tax-allocation-i18n.js';
import { buildTwIncomePreviewChartGeometry } from './tw-income-percentile-charts.js';
import { formatTwPercentilePreviewBadge } from './tw-income-percentile-i18n.js';
import { isCompactChartViewport } from '../charts/responsive-chart-observer.js';
import { localizePath } from '../../i18n/index.js';

let previewSeq = 0;

export function updateTwInflationPreviewCard(root, { annualSalary, lang }) {
  const card = root.querySelector('[data-tw-inflation-card]');
  if (!card) return;

  const compact = isCompactChartViewport();
  const chart = buildTwFiveYearPreviewChartGeometry(annualSalary, { compact });
  const copy = formatTwInflationPreviewCopy(lang, chart.trend);

  const badgeEl = card.querySelector('[data-tw-ic="badge"]');
  if (badgeEl) badgeEl.textContent = copy.badge;

  const svgEl = card.querySelector('[data-tw-ic="svg"]');
  if (svgEl) {
    const gradId = `tw-inf-prev-live-${++previewSeq}`;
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

    svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    svgEl.innerHTML =
      `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--warn)" stop-opacity="0.24" />` +
      `<stop offset="100%" stop-color="var(--warn)" stop-opacity="0.01" />` +
      `</linearGradient></defs>` +
      yGrid +
      `<line class="ic-baseline" x1="${chart.padL}" y1="${chart.baselineY}" x2="${chart.vbW - chart.padR}" y2="${chart.baselineY}" />` +
      `<path class="ic-area" d="${chart.areaPath}" fill="url(#${gradId})" />` +
      `<path class="ic-line" d="${chart.linePath}" />` +
      midDots +
      `<circle class="ic-start-dot" cx="${chart.first.x}" cy="${chart.first.y}" r="2.8" />` +
      `<text class="ic-point-label is-start" x="${chart.first.x}" y="${Math.max(13, chart.first.y - 12)}" text-anchor="start">${chart.first.formatted}</text>` +
      `<circle class="ic-dot-halo" cx="${chart.last.x}" cy="${chart.last.y}" r="6" />` +
      `<circle class="ic-dot" cx="${chart.last.x}" cy="${chart.last.y}" r="3.2" />` +
      `<text class="ic-point-label is-end" x="${chart.last.x}" y="${Math.max(14, chart.last.y - 10)}" text-anchor="end">${chart.last.formatted}</text>` +
      xLabels;
  }

  const ctaEl = card.querySelector('[data-tw-ic="cta"]');
  if (ctaEl) {
    const rounded = Math.round(Math.max(0, annualSalary || 0));
    ctaEl.setAttribute(
      'href',
      localizePath('/tw/inflation', lang, rounded > 0 ? { salary: rounded } : null)
    );
  }
}

export function updateTwTaxAllocationPreviewCard(root, { annualSalary, incomeTax, year, residency, lang }) {
  const card = root.querySelector('[data-tw-tax-alloc-card]');
  if (!card) return;

  const allocation = calculateTwTaxAllocation({
    annualTax: Math.max(0, incomeTax || 0),
    year,
  });
  const chart = buildTwTaxAllocationPreviewGeometry(allocation, lang);

  const badgeEl = card.querySelector('[data-tw-tap="badge"]');
  if (badgeEl) badgeEl.textContent = formatTwdWhole(allocation.totals.annualRounded);

  const svgEl = card.querySelector('[data-tw-tap="svg"]');
  if (svgEl) {
    svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    svgEl.innerHTML = chart.rows
      .map(
        (row) =>
          `<g>` +
          `<text class="tap-label" x="0" y="${row.yCenter + 3.5}" text-anchor="start">${row.label}</text>` +
          `<rect class="tap-track" x="${row.barX}" y="${row.barY}" width="${row.barMaxW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" />` +
          `<rect class="tap-fill" x="${row.barX}" y="${row.barY}" width="${row.barW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" style="fill:${row.color}" />` +
          `<text class="tap-val" x="${row.valueX}" y="${row.yCenter + 3.5}" text-anchor="end">${row.annualLabel}</text>` +
          `</g>`
      )
      .join('');
  }

  const mobileBarsEl = card.querySelector('[data-tw-tap="mobile-bars"]');
  if (mobileBarsEl) {
    mobileBarsEl.innerHTML = chart.rows
      .map((row) => {
        const pct =
          row.barMaxW > 0 ? Math.min(100, Math.max(0, (row.barW / row.barMaxW) * 100)) : 0;
        return (
          `<div class="tap-mbar-item">` +
          `<div class="tap-mbar-head">` +
          `<span class="tap-mbar-name">${row.label}</span>` +
          `<strong class="tap-mbar-val">${row.annualLabel}</strong>` +
          `</div>` +
          `<div class="tap-mbar-track">` +
          `<div class="tap-mbar-fill" style="width:${pct.toFixed(2)}%;background:${row.color};"></div>` +
          `</div>` +
          `</div>`
        );
      })
      .join('');
  }

  const ctaEl = card.querySelector('[data-tw-tap="cta"]');
  if (ctaEl) {
    const rounded = Math.round(Math.max(0, annualSalary || 0));
    ctaEl.setAttribute(
      'href',
      localizePath('/tw/tax-allocation', lang, {
        ...(rounded > 0 ? { salary: rounded } : {}),
        year,
        residency,
      })
    );
  }
}

export function updateTwIncomePercentilePreviewCard(root, { annualSalary, lang }) {
  const card = root.querySelector('[data-tw-income-pct-card]');
  if (!card) return;

  const compact = isCompactChartViewport();
  const chart = buildTwIncomePreviewChartGeometry(annualSalary, 'all', { compact });
  const res = chart.result;

  const badgeEl = card.querySelector('[data-tw-ipp="badge"]');
  if (badgeEl) badgeEl.textContent = formatTwPercentilePreviewBadge(res.percentile, lang);

  const svgEl = card.querySelector('[data-tw-ipp="svg"]');
  if (svgEl) {
    const seq = ++previewSeq;
    const gradId = `tw-inc-prev-live-g-${seq}`;
    const clipId = `tw-inc-prev-live-c-${seq}`;
    const xTicks = chart.xTicks
      .map((t, idx) => {
        const anchor = idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle';
        return `<text class="ipp-axis-label" x="${t.x}" y="${chart.vbH - 5}" text-anchor="${anchor}">${t.label}</text>`;
      })
      .join('');
    const userMarker = chart.hasUserMarker
      ? `<g>` +
        `<line class="ipp-user-line" x1="${chart.userX}" y1="${chart.userY}" x2="${chart.userX}" y2="${chart.baseY}" />` +
        `<circle class="ipp-dot-halo" cx="${chart.userX}" cy="${chart.userY}" r="5.5" />` +
        `<circle class="ipp-dot" cx="${chart.userX}" cy="${chart.userY}" r="3" />` +
        `</g>`
      : '';

    svgEl.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
    svgEl.innerHTML =
      `<defs>` +
      `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />` +
      `<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />` +
      `</linearGradient>` +
      `<clipPath id="${clipId}"><rect x="0" y="0" width="${chart.hasUserMarker ? chart.userX : 0}" height="${chart.vbH}" /></clipPath>` +
      `</defs>` +
      `<path class="ipp-area-bg" d="${chart.areaPath}" />` +
      `<path class="ipp-line-bg" d="${chart.linePath}" />` +
      `<g clip-path="url(#${clipId})">` +
      `<path class="ipp-area-active" d="${chart.areaPath}" fill="url(#${gradId})" />` +
      `<path class="ipp-line-active" d="${chart.linePath}" />` +
      `</g>` +
      `<line class="ipp-median-line" x1="${chart.medianX}" y1="${chart.padT}" x2="${chart.medianX}" y2="${chart.baseY}" />` +
      userMarker +
      `<line class="ipp-base" x1="${chart.padL}" y1="${chart.baseY}" x2="${chart.vbW - chart.padR}" y2="${chart.baseY}" />` +
      xTicks;
  }

  const ctaEl = card.querySelector('[data-tw-ipp="cta"]');
  if (ctaEl) {
    const rounded = Math.round(Math.max(0, annualSalary || 0));
    ctaEl.setAttribute(
      'href',
      localizePath('/tw/income-percentile', lang, {
        ...(rounded > 0 ? { salary: rounded } : {}),
        basis: 'all',
      })
    );
  }
}
