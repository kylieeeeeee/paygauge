// src/lib/tw/tw-tax-bracket-card.js
// Manages Layer 3 Marginal Tax Brackets SVG step chart on /tw,
// powered by the exact same shared animation helper as Australia's TaxBracketCard.

import { buildTwPreviewTaxStepChartGeometry } from './tw-insights.js';
import { createPreviewStepChartAnimator } from '../charts/tax-step-chart-animator.js';
import { isCompactChartViewport } from '../charts/responsive-chart-observer.js';
import { localizePath } from '../../i18n/index.js';

let idCounter = 0;

export function createTwTaxBracketCardController(root) {
  const card = root.querySelector('[data-tw-tax-card]');
  if (!card) {
    return { update() {} };
  }

  const elSvg = card.querySelector('[data-tc="svg"]');
  const elCta = card.querySelector('[data-tc="cta"]');
  const uid = ++idCounter;

  const animator = createPreviewStepChartAnimator({
    svgEl: elSvg,
    gradId: `tw-tax-step-grad-live-${uid}`,
    clipId: `tw-tax-step-clip-live-${uid}`,
    dataPrefix: 'tc',
  });

  return {
    update({
      lang,
      year,
      residency,
      annualGross,
      extraDeductions = 0,
      voluntaryPensionExclusion = 0,
    }) {
      // Subtract tax-exempt voluntary pension & extra deductions from plotted gross income
      // so changing voluntary pension (0-6%) or extra deductions smoothly glides the red marker
      // along the fixed annual bracket scaffold — matching AU's taxableIncome behavior 1:1.
      const effectivePlotIncome =
        residency === 'resident'
          ? Math.max(
              0,
              (Number(annualGross) || 0) -
                Math.max(0, Number(voluntaryPensionExclusion) || 0) -
                Math.max(0, Number(extraDeductions) || 0)
            )
          : Math.max(0, Number(annualGross) || 0);

      const compact = isCompactChartViewport();
      const chart = buildTwPreviewTaxStepChartGeometry(
        effectivePlotIncome,
        year,
        residency,
        0,
        { compact }
      );
      const scheduleKey = `${year}:${residency}:${compact ? 'm' : 'd'}`;

      animator.render(chart, scheduleKey);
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
