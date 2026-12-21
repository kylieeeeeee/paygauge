// src/lib/tw/tw-visual-dashboard.js
// Cloned 1:1 from src/lib/calculator-ui/visual-dashboard.js for Taiwan (/tw):
// Manages Layer 2 Total Package Split Donut SVG and Labor Pension Cap Band.

import { formatTwd } from './tw-tax.js';
import { getTwTotalPackageBreakdown } from './tw-insights.js';
import { updateDonutCenterScale } from '../calculator-ui/donut-scale.js';

const DONUT_R = 72;
const DONUT_C = 2 * Math.PI * DONUT_R;

export function createTwVisualDashboardController(root) {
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

    // 1. Sync Donut Chart
    const nonZeroCount = [pkg.netPay, pkg.totalTaxAndInsurance, pkg.totalPension].filter(
      (v) => v > 0
    ).length;
    const gap = nonZeroCount > 1 ? 2.5 : 0;
    const lenNet = (pkg.netPct / 100) * DONUT_C;
    const lenTax = (pkg.taxPct / 100) * DONUT_C;
    const lenPen = (pkg.pensionPct / 100) * DONUT_C;

    const dashNet = pkg.netPay > 0 ? Math.max(1, lenNet - gap) : 0;
    const dashTax = pkg.totalTaxAndInsurance > 0 ? Math.max(1, lenTax - gap) : 0;
    const dashPen = pkg.totalPension > 0 ? Math.max(1, lenPen - gap) : 0;

    if (elDonutNet) {
      elDonutNet.setAttribute('stroke-dasharray', `${dashNet.toFixed(2)} ${DONUT_C.toFixed(2)}`);
      elDonutNet.setAttribute('stroke-dashoffset', '0');
    }
    if (elDonutTax) {
      elDonutTax.setAttribute('stroke-dasharray', `${dashTax.toFixed(2)} ${DONUT_C.toFixed(2)}`);
      elDonutTax.setAttribute('stroke-dashoffset', (-lenNet).toFixed(2));
    }
    if (elDonutSuper) {
      elDonutSuper.setAttribute('stroke-dasharray', `${dashPen.toFixed(2)} ${DONUT_C.toFixed(2)}`);
      elDonutSuper.setAttribute('stroke-dashoffset', (-(lenNet + lenTax)).toFixed(2));
    }

    if (elTotalPackage) {
      elTotalPackage.textContent = formatTwd(pkg.totalPackage);
      updateDonutCenterScale(elTotalPackage);
    }
    if (elValNet) elValNet.textContent = formatTwd(pkg.netPay);
    if (elPctNet) elPctNet.textContent = `${pkg.netPct.toFixed(1)}%`;
    if (elValTax) elValTax.textContent = formatTwd(pkg.totalTaxAndInsurance);
    if (elPctTax) elPctTax.textContent = `${pkg.taxPct.toFixed(1)}%`;
    if (elValSuper) elValSuper.textContent = formatTwd(pkg.totalPension);
    if (elPctSuper) elPctSuper.textContent = `${pkg.pensionPct.toFixed(1)}%`;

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
