// src/lib/calculator-ui/visual-dashboard.js
// Manages Layer 2: Total Package Donut SVG,
// Tax Band segmented bar, and Superannuation Concessional Cap bar.

import { formatAud } from '../au-tax.js';
import {
  formatRatePct,
  getMarginalBracketInfo,
  getTotalPackageBreakdown,
} from '../au-insights.js';
import { getAuGrossSplit } from './salary-split.js';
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

  const elTotalPackage = q('total-package');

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

    // 1. Sync Donut Chart (100% nominal gross salary, synced with top split bar)
    const split = getAuGrossSplit(res);
    const visibleCount = split.segments.filter((s) => s.amount > 0).length;
    const gap = visibleCount > 1 ? 2.5 : 0;
    let runningOffset = 0;

    for (const seg of split.segments) {
      const len = (seg.pct / 100) * DONUT_C;
      const dash = seg.amount > 0 ? Math.max(1, len - gap) : 0;
      const show = split.hasFill && seg.amount > 0;

      const elSeg = q(`donut-${seg.key}`);
      if (elSeg) {
        elSeg.setAttribute('stroke-dasharray', `${dash.toFixed(2)} ${DONUT_C.toFixed(2)}`);
        elSeg.setAttribute('stroke-dashoffset', (-runningOffset).toFixed(2));
      }

      const elLeg = section.querySelector(`[data-dash-legend="${seg.key}"]`);
      if (elLeg) elLeg.style.display = show ? '' : 'none';

      const elVal = q(`val-${seg.key}`);
      if (elVal) elVal.textContent = formatAud(seg.amount);

      const elPct = q(`pct-${seg.key}`);
      if (elPct) elPct.textContent = `${show ? seg.pct.toFixed(1) : '0.0'}%`;

      runningOffset += len;
    }

    if (elTotalPackage) {
      elTotalPackage.textContent = formatAud(split.gross);
      updateDonutCenterScale(elTotalPackage);
    }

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
