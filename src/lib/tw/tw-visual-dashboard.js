// src/lib/tw/tw-visual-dashboard.js
// Cloned 1:1 from src/lib/calculator-ui/visual-dashboard.js for Taiwan (/tw):
// Manages Layer 2 Total Package Split Donut SVG and Labor Pension Cap Band.

import { formatTwd } from './tw-tax.js';
import { getTwTotalPackageBreakdown } from './tw-insights.js';
import { getTwGrossSplit } from '../calculator-ui/salary-split.js';
import { updateDonutCenterScale } from '../calculator-ui/donut-scale.js';

const DONUT_R = 72;
const DONUT_C = 2 * Math.PI * DONUT_R;

export function createTwVisualDashboardController(root) {
  const section = root.querySelector('[data-dashboard]');
  if (!section) {
    return { update() {} };
  }

  const q = (key) => section.querySelector(`[data-dash="${key}"]`);

  const elTotalPackage = q('total-package');

  const elSuperTotal = q('super-band-total');
  const elSuperTrack = q('super-bar-track');
  const elSuperFill = q('super-bar-fill');
  const elSuperSg = q('super-bar-sg');
  const elSuperSac = q('super-bar-sac');
  const elSuperMiniGrid = q('super-mini-grid');
  const elSuperSgDot = q('super-sg-dot');
  const elSuperEmpVal = q('super-emp-val');
  const elSuperSacBox = q('super-sac-box');
  const elSuperSacVal = q('super-sac-val');
  const elSuperRemVal = q('super-rem-val');

  function update({ res }) {
    const pkg = getTwTotalPackageBreakdown(res);

    // 1. Sync Donut Chart (100% nominal gross salary, synced with top split bar)
    const split = getTwGrossSplit(res);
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
      if (elVal) elVal.textContent = formatTwd(seg.amount);

      const elPct = q(`pct-${seg.key}`);
      if (elPct) elPct.textContent = `${show ? seg.pct.toFixed(1) : '0.0'}%`;

      runningOffset += len;
    }

    if (elTotalPackage) {
      elTotalPackage.textContent = formatTwd(split.gross);
      updateDonutCenterScale(elTotalPackage);
    }

    // 3. Sync Labor Pension Cap Band
    if (elSuperTotal) {
      elSuperTotal.textContent = `${formatTwd(pkg.totalPension)} / ${formatTwd(pkg.combinedCap)} (${pkg.usedPct.toFixed(1)}%)`;
    }
    const hasVol = pkg.voluntaryPension > 0;
    const hasBoth = pkg.employerPctOfCap > 0 && pkg.voluntaryPctOfCap > 0;
    const pensionFillPct = Math.min(100, Math.max(0, pkg.employerPctOfCap + pkg.voluntaryPctOfCap));
    if (elSuperTrack) {
      elSuperTrack.classList.toggle('has-both', hasBoth);
    }
    if (elSuperFill) {
      elSuperFill.style.display = pensionFillPct > 0 ? '' : 'none';
      elSuperFill.style.width = `${pensionFillPct.toFixed(2)}%`;
    }
    if (elSuperMiniGrid) {
      elSuperMiniGrid.classList.toggle('is-three-col', hasVol);
    }
    if (elSuperSgDot) {
      elSuperSgDot.style.display = hasVol ? '' : 'none';
    }
    if (elSuperSacBox) {
      elSuperSacBox.style.display = hasVol ? '' : 'none';
    }
    if (elSuperSg) {
      elSuperSg.style.display = pkg.employerPctOfCap > 0 ? '' : 'none';
      elSuperSg.style.flexGrow = pkg.employerPctOfCap > 0 ? pkg.employerPctOfCap.toFixed(4) : '0';
    }
    if (elSuperSac) {
      elSuperSac.style.display = pkg.voluntaryPctOfCap > 0 ? '' : 'none';
      elSuperSac.style.flexGrow = pkg.voluntaryPctOfCap > 0 ? pkg.voluntaryPctOfCap.toFixed(4) : '0';
    }
    if (elSuperEmpVal) elSuperEmpVal.textContent = formatTwd(pkg.employerPension);
    if (elSuperSacVal) elSuperSacVal.textContent = formatTwd(pkg.voluntaryPension);
    if (elSuperRemVal) elSuperRemVal.textContent = formatTwd(pkg.remainingVoluntaryCap);
  }

  return { update };
}
