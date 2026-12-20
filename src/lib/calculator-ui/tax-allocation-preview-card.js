// src/lib/calculator-ui/tax-allocation-preview-card.js
// Manages Layer 3 Card 3: Federal Budget Tax Allocation mini SVG bar breakdown
// and dynamic deep-link (/au/tax-allocation?salary=&year=&residency=).

import { calculateTaxAllocation } from '../au/tax-allocation.js';
import { buildTaxAllocationPreviewGeometry } from '../au/tax-allocation-charts.js';
import { formatAudWhole } from '../au/tax-allocation-i18n.js';
import { localizePath } from '../../i18n/index.js';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function createTaxAllocationPreviewCardController(root) {
  const card = root.querySelector('[data-tax-alloc-card]');
  if (!card) {
    return { update() {} };
  }

  const elBadge = card.querySelector('[data-tap="badge"]');
  const elSvg = card.querySelector('[data-tap="svg"]');
  const elMobileBars = card.querySelector('[data-tap="mobile-bars"]');
  const elCta = card.querySelector('[data-tap="cta"]');

  function renderSvg(chart) {
    if (elSvg) {
      elSvg.setAttribute('viewBox', `0 0 ${chart.vbW} ${chart.vbH}`);
      elSvg.innerHTML = chart.rows
        .map(
          (row) =>
            `<g>` +
            `<text class="tap-label" x="0" y="${row.yCenter + 3.5}" text-anchor="start">${escapeHtml(row.label)}</text>` +
            `<rect class="tap-track" x="${row.barX}" y="${row.barY}" width="${row.barMaxW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" />` +
            `<rect class="tap-fill" x="${row.barX}" y="${row.barY}" width="${row.barW}" height="${row.barH}" rx="${row.barH / 2}" ry="${row.barH / 2}" style="fill:${row.color}" />` +
            `<text class="tap-val" x="${row.valueX}" y="${row.yCenter + 3.5}" text-anchor="end">${escapeHtml(row.annualLabel)}</text>` +
            `</g>`
        )
        .join('');
    }
    if (elMobileBars) {
      elMobileBars.innerHTML = chart.rows
        .map((row) => {
          const pct =
            row.barMaxW > 0 ? Math.min(100, Math.max(0, (row.barW / row.barMaxW) * 100)) : 0;
          return (
            `<div class="tap-mbar-item">` +
            `<div class="tap-mbar-head">` +
            `<span class="tap-mbar-name">${escapeHtml(row.label)}</span>` +
            `<strong class="tap-mbar-val">${escapeHtml(row.annualLabel)}</strong>` +
            `</div>` +
            `<div class="tap-mbar-track">` +
            `<div class="tap-mbar-fill" style="width:${pct.toFixed(2)}%;background:${row.color};"></div>` +
            `</div>` +
            `</div>`
          );
        })
        .join('');
    }
  }

  return {
    update({ lang, financialYear, residency, incomeTax, annualSalary }) {
      const safeTax = Math.max(0, Number(incomeTax) || 0);
      const allocation = calculateTaxAllocation(safeTax);
      const chart = buildTaxAllocationPreviewGeometry(allocation, lang);

      if (elBadge) elBadge.textContent = formatAudWhole(allocation.totals.annual);
      renderSvg(chart);

      if (elCta) {
        const roundedSalary = Math.round(Math.max(0, Number(annualSalary) || 0));
        elCta.setAttribute(
          'href',
          localizePath('/au/tax-allocation', lang, {
            ...(roundedSalary > 0 ? { salary: roundedSalary } : {}),
            year: financialYear,
            residency,
          })
        );
      }
    },
  };
}
