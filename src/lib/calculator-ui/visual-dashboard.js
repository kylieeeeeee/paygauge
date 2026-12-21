// src/lib/calculator-ui/visual-dashboard.js
// Manages Layer 2: Total Package Donut SVG,
// Tax Band segmented bar, and Superannuation Concessional Cap bar.

import { formatAud } from '../au-tax.js';
import {
  formatRatePct,
  getMarginalBracketInfo,
  getTotalPackageBreakdown,
} from '../au-insights.js';
import { formatSuperBandCopy, formatTaxBandCopy } from '../i18n.js';
import { useTranslations } from '../../i18n/index.js';
import { updateDonutCenterScale } from './donut-scale.js';

const DONUT_R = 72;
const DONUT_C = 2 * Math.PI * DONUT_R;

export function createVisualDashboardController(root) {
  const section = root.querySelector('[data-dashboard]');
  if (!section) {
    return { update() {} };
  }

  const q = (key) => section.querySelector(`[data-dash="${key}"]`);

  const elDonutNet = q('donut-net');
  const elDonutTax = q('donut-tax');
  const elDonutSuper = q('donut-super');
  const elTotalPackage = q('total-package');
  const elValNet = q('val-net');
  const elPctNet = q('pct-net');
  const elValTax = q('val-tax');
  const elPctTax = q('pct-tax');
  const elValSuper = q('val-super');
  const elPctSuper = q('pct-super');

  const elTaxSegments = q('tax-band-segments');
  const elTaxRange = q('tax-band-range');
  const elTaxNext = q('tax-band-next');

  const elSuperBadge = q('super-band-badge');
  const elSuperTotal = q('super-band-total');
  const elSuperTrack = q('super-bar-track');
  const elSuperFill = q('super-bar-fill');
  const elSuperSg = q('super-bar-sg');
  const elSuperSac = q('super-bar-sac');
  const elSuperRight = q('super-band-right');
  const elSuperMiniGrid = q('super-mini-grid');
  const elSuperSgDot = q('super-sg-dot');
  const elSuperEmpLabel = q('super-emp-label');
  const elSuperEmpVal = q('super-emp-val');
  const elSuperSacBox = q('super-sac-box');
  const elSuperSacLabel = q('super-sac-label');
  const elSuperSacVal = q('super-sac-val');
  const elSuperRemLabel = q('super-rem-label');
  const elSuperRemVal = q('super-rem-val');

  let lastBracketSignature = '';

  function update({ lang, financialYear, residency, res }) {
    const pkg = getTotalPackageBreakdown(res);
    const bracketInfo = getMarginalBracketInfo(
      res.annual.taxableIncome,
      financialYear,
      residency
    );

    // 1. Sync Donut Chart
    const nonZeroCount = [pkg.netPay, pkg.totalTax, pkg.totalSuper].filter((v) => v > 0).length;
    const gap = nonZeroCount > 1 ? 2.5 : 0;
    const lenNet = (pkg.netPct / 100) * DONUT_C;
    const lenTax = (pkg.taxPct / 100) * DONUT_C;
    const lenSuper = (pkg.superPct / 100) * DONUT_C;

    const dashNet = pkg.netPay > 0 ? Math.max(1, lenNet - gap) : 0;
    const dashTax = pkg.totalTax > 0 ? Math.max(1, lenTax - gap) : 0;
    const dashSuper = pkg.totalSuper > 0 ? Math.max(1, lenSuper - gap) : 0;

    if (elDonutNet) {
      elDonutNet.setAttribute('stroke-dasharray', `${dashNet.toFixed(2)} ${DONUT_C.toFixed(2)}`);
      elDonutNet.setAttribute('stroke-dashoffset', '0');
    }
    if (elDonutTax) {
      elDonutTax.setAttribute('stroke-dasharray', `${dashTax.toFixed(2)} ${DONUT_C.toFixed(2)}`);
      elDonutTax.setAttribute('stroke-dashoffset', (-lenNet).toFixed(2));
    }
    if (elDonutSuper) {
      elDonutSuper.setAttribute(
        'stroke-dasharray',
        `${dashSuper.toFixed(2)} ${DONUT_C.toFixed(2)}`
      );
      elDonutSuper.setAttribute('stroke-dashoffset', (-(lenNet + lenTax)).toFixed(2));
    }

    if (elTotalPackage) {
      elTotalPackage.textContent = formatAud(pkg.totalPackage);
      updateDonutCenterScale(elTotalPackage);
    }
    if (elValNet) elValNet.textContent = formatAud(pkg.netPay);
    if (elPctNet) elPctNet.textContent = `${pkg.netPct.toFixed(1)}%`;
    if (elValTax) elValTax.textContent = formatAud(pkg.totalTax);
    if (elPctTax) elPctTax.textContent = `${pkg.taxPct.toFixed(1)}%`;
    if (elValSuper) elValSuper.textContent = formatAud(pkg.totalSuper);
    if (elPctSuper) elPctSuper.textContent = `${pkg.superPct.toFixed(1)}%`;

    // 3. Sync Tax Band
    const taxCopy = formatTaxBandCopy(lang, bracketInfo);
    if (elTaxRange) elTaxRange.textContent = taxCopy.rangeText;
    if (elTaxNext) elTaxNext.textContent = taxCopy.nextText;

    if (elTaxSegments) {
      const signature = bracketInfo.brackets.map((b) => formatRatePct(b.rate)).join(',');
      const existingSegs = elTaxSegments.querySelectorAll('.tb-seg');
      const canReuse =
        existingSegs.length === bracketInfo.brackets.length &&
        (lastBracketSignature === '' || lastBracketSignature === signature);
      lastBracketSignature = signature;

      if (!canReuse) {
        elTaxSegments.innerHTML = bracketInfo.brackets
          .map(
            (b) =>
              `<div class="tb-seg"><div class="tb-track"><div class="tb-fill" style="width:0%;"></div></div><span class="tb-rate">${formatRatePct(b.rate)}%</span></div>`
          )
          .join('');
      }

      const segNodes = elTaxSegments.querySelectorAll('.tb-seg');
      bracketInfo.brackets.forEach((b, idx) => {
        const seg = segNodes[idx];
        if (!seg) return;
        const isPassed = idx < bracketInfo.currentIndex && bracketInfo.taxableIncome > 0;
        const isCurrent = idx === bracketInfo.currentIndex && bracketInfo.taxableIncome > 0;
        const fillWidth = isPassed
          ? 100
          : isCurrent
            ? Math.max(10, bracketInfo.progressInBracket)
            : 0;
        seg.classList.toggle('is-current', isCurrent);
        seg.classList.toggle('is-passed', isPassed);
        const fillEl = seg.querySelector('.tb-fill');
        if (fillEl) {
          fillEl.style.width = `${fillWidth.toFixed(1)}%`;
        }
        const rateEl = seg.querySelector('.tb-rate');
        if (rateEl) {
          rateEl.textContent = `${formatRatePct(b.rate)}%`;
        }
      });
    }

    // 4. Sync Superannuation Band
    const superCopy = formatSuperBandCopy(lang, pkg);
    if (elSuperBadge) elSuperBadge.textContent = superCopy.badge;
    if (elSuperTotal) {
      elSuperTotal.textContent = `${formatAud(pkg.totalSuper)} / ${formatAud(pkg.concessionalCap)} (${pkg.usedPct.toFixed(1)}%)`;
      elSuperTotal.classList.toggle('is-warn', pkg.capExceeded);
    }
    const hasSacrifice = pkg.salarySacrifice > 0;
    const hasBothSuper = pkg.employerPctOfCap > 0 && pkg.sacrificePctOfCap > 0;
    const superFillPct = Math.min(100, Math.max(0, pkg.employerPctOfCap + pkg.sacrificePctOfCap));
    if (elSuperTrack) {
      elSuperTrack.classList.toggle('is-exceeded', pkg.capExceeded);
      elSuperTrack.classList.toggle('has-both', hasBothSuper);
    }
    if (elSuperFill) {
      elSuperFill.style.display = superFillPct > 0 ? '' : 'none';
      elSuperFill.style.width = `${superFillPct.toFixed(2)}%`;
    }
    if (elSuperSg) {
      elSuperSg.style.display = pkg.employerPctOfCap > 0 ? '' : 'none';
      elSuperSg.style.flexGrow = pkg.employerPctOfCap > 0 ? pkg.employerPctOfCap.toFixed(4) : '0';
    }
    if (elSuperSac) {
      elSuperSac.style.display = pkg.sacrificePctOfCap > 0 ? '' : 'none';
      elSuperSac.style.flexGrow = pkg.sacrificePctOfCap > 0 ? pkg.sacrificePctOfCap.toFixed(4) : '0';
    }
    if (elSuperRight) {
      elSuperRight.textContent = superCopy.rightText;
      elSuperRight.classList.toggle('is-warn', pkg.capExceeded);
    }
    const { dict } = useTranslations(lang);
    if (elSuperMiniGrid) {
      elSuperMiniGrid.classList.toggle('is-three-col', hasSacrifice);
    }
    if (elSuperSgDot) {
      elSuperSgDot.style.display = hasSacrifice ? '' : 'none';
    }
    if (elSuperEmpLabel) {
      elSuperEmpLabel.textContent = dict.calculator.superEmpLabel;
    }
    if (elSuperEmpVal) {
      elSuperEmpVal.textContent = formatAud(pkg.employerSuper);
    }
    if (elSuperSacBox) {
      elSuperSacBox.style.display = hasSacrifice ? '' : 'none';
    }
    if (elSuperSacLabel) {
      elSuperSacLabel.textContent = dict.calculator.rowSacrifice;
    }
    if (elSuperSacVal) {
      elSuperSacVal.textContent = formatAud(pkg.salarySacrifice);
    }
    if (elSuperRemLabel) {
      elSuperRemLabel.textContent = pkg.capExceeded
        ? dict.calculator.donutCapExcessLabel
        : dict.calculator.donutCapRemLabel;
    }
    if (elSuperRemVal) {
      elSuperRemVal.textContent = formatAud(pkg.capExceeded ? pkg.excessCap : pkg.remainingCap);
      elSuperRemVal.classList.toggle('is-warn', pkg.capExceeded);
    }
  }

  return { update };
}
