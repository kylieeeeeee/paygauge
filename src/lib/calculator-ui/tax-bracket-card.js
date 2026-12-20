// src/lib/calculator-ui/tax-bracket-card.js
// Manages Layer 3 Card 1: Income Tax Marginal Rate Stepped/Area SVG Chart & summary,
// with smooth clip-path sweep animations powered by the shared chart animator.

import { buildTaxStepChartGeometry } from '../au-insights.js';
import { createPreviewStepChartAnimator } from '../charts/tax-step-chart-animator.js';
import { isCompactChartViewport } from '../charts/responsive-chart-observer.js';
import { localizePath } from '../../i18n/index.js';

let idCounter = 0;

export function createTaxBracketCardController(root) {
  const card = root.querySelector('[data-tax-card]');
  if (!card) {
    return { update() {} };
  }

  const elSvg = card.querySelector('[data-tc="svg"]');
  const elCta = card.querySelector('[data-tc="cta"]');
  const uid = ++idCounter;

  const animator = createPreviewStepChartAnimator({
    svgEl: elSvg,
    gradId: `tax-step-grad-live-${uid}`,
    clipId: `tax-step-clip-live-${uid}`,
    dataPrefix: 'tc',
  });

  return {
    update({ lang, financialYear, residency, taxableIncome, annualSalary }) {
      const compact = isCompactChartViewport();
      const chart = buildTaxStepChartGeometry(taxableIncome, financialYear, residency, { compact });
      const scheduleKey = `${financialYear}:${residency}:${compact ? 'm' : 'd'}`;

      animator.render(chart, scheduleKey);
      if (elCta) {
        const salaryForUrl = Math.round(
          Math.max(0, Number(annualSalary !== undefined ? annualSalary : taxableIncome) || 0)
        );
        elCta.setAttribute(
          'href',
          localizePath('/au/tax-rates', lang, {
            ...(salaryForUrl > 0 ? { salary: salaryForUrl } : {}),
            year: financialYear,
            residency,
          })
        );
      }
    },
  };
}
