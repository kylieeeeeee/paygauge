// src/lib/calculator-ui/tax-cliff-radar-card.js
// Client-side controller for MLS Cliff alert banner (`TaxCliffRadarCard.astro`).
// Shown only when an uninsured Australian resident is approaching an MLS threshold,
// actively paying MLS, or sitting in the post-cliff negative take-home dead zone.

import { formatAud } from '../au-tax.js';
import { formatRatePct } from '../au-insights.js';
import { analyzeMlsCliff } from '../au/tax-cliff-radar.js';
import { useTranslations } from '../../i18n/index.js';

function getBadgeText(t, severity) {
  if (severity === 'critical') return t('calculator.radarBadgeCritical');
  if (severity === 'warning') return t('calculator.radarBadgeWarning');
  return t('calculator.radarBadgeInfo');
}

export function createTaxCliffRadarController(root) {
  const mlsCard = root.querySelector('[data-el="radar-card"]');
  if (!mlsCard) {
    return { update() {} };
  }

  const mlsTile = mlsCard.querySelector('[data-radar-tile="mls"]');
  const mlsBadge = mlsCard.querySelector('[data-radar-badge="mls"]');
  const mlsBody = mlsCard.querySelector('[data-radar-body="mls"]');
  const mlsSub = mlsCard.querySelector('[data-radar-sub="mls"]');

  function update({ lang, calcInput, res }) {
    if (!res || !res.annual || res.annual.gross <= 0) {
      mlsCard.style.display = 'none';
      return;
    }

    const mlsCliff = analyzeMlsCliff(calcInput, res);
    const showMlsAlert =
      mlsTile && mlsCliff.applicable && mlsCliff.status !== 'below_threshold';

    if (!showMlsAlert) {
      mlsCard.style.display = 'none';
      return;
    }

    const { t } = useTranslations(lang);
    const m = mlsCliff.metrics;
    mlsCard.style.display = '';
    mlsTile.setAttribute('data-severity', mlsCliff.severity);
    if (mlsBadge) mlsBadge.textContent = getBadgeText(t, mlsCliff.severity);

    let bodyText = '';
    if (mlsCliff.status === 'in_cliff_zone') {
      bodyText = t('calculator.radarMlsInCliff', {
        amountAbove: formatAud(m.amountAboveCrossedCliff),
        threshold: formatAud(m.crossedCliffThreshold),
        extraMls: formatAud(m.triggeredExtraMlsAtCrossedCliff),
        rate: formatRatePct(m.currentRate),
        drop: formatAud(m.takeHomeDropVsThreshold),
        breakEven: formatAud(m.breakEvenGrossAfterCliff),
      });
    } else if (
      mlsCliff.status === 'approaching_cliff' ||
      mlsCliff.status === 'approaching_next_tier'
    ) {
      bodyText = t('calculator.radarMlsApproaching', {
        distance: formatAud(m.distanceToNextCliff),
        threshold: formatAud(m.nextCliffThreshold),
        rate: formatRatePct(m.nextCliffRate),
        extraMls: formatAud(m.triggeredExtraMlsAtNextCliff),
      });
    } else {
      bodyText = t('calculator.radarMlsActive', {
        currentMls: formatAud(m.currentMlsAmount),
        rate: formatRatePct(m.currentRate),
      });
    }

    if (mlsBody) mlsBody.textContent = bodyText;

    const buf = m.salarySacrificeBuffer;
    const showBuffer =
      mlsSub &&
      buf &&
      buf.maxAdditionalSacrifice > 0 &&
      buf.netTaxSavedAfterSuperTax > 0;
    if (mlsSub) {
      if (showBuffer) {
        mlsSub.textContent = t('calculator.radarMlsBuffer', {
          sacrifice: formatAud(buf.maxAdditionalSacrifice),
          netSaved: formatAud(buf.netTaxSavedAfterSuperTax),
        });
        mlsSub.style.display = '';
      } else {
        mlsSub.style.display = 'none';
      }
    }
  }

  return { update };
}
