// src/lib/tw/tw-visual-dashboard.js
// Cloned 1:1 from src/lib/calculator-ui/visual-dashboard.js for Taiwan (/tw):
// Manages Layer 2 Adjust Salary Slider (60fps recoil/scale animation),
// Total Package Split Donut SVG, and Labor Pension Cap Band.

import { formatTwd } from './tw-tax.js';
import {
  TW_CALC_SLIDER_DEFAULT_MAX,
  formatCompactTwd,
  getTwSliderMaxForSalary,
  getTwTotalPackageBreakdown,
} from './tw-insights.js';
import { updateDonutCenterScale } from '../calculator-ui/donut-scale.js';

const DONUT_R = 72;
const DONUT_C = 2 * Math.PI * DONUT_R;
const SLIDER_STEP = 10000;

export function createTwVisualDashboardController(root, { onSliderInput, onSliderCommit }) {
  const section = root.querySelector('[data-dashboard]');
  if (!section) {
    return { update() {} };
  }

  const q = (key) => section.querySelector(`[data-dash="${key}"]`);

  const elSlider = q('slider');
  const elSliderVal = q('slider-value');
  const elSliderTicks = q('slider-ticks');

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

  let currentSliderMax = Number(elSlider?.max) || TW_CALC_SLIDER_DEFAULT_MAX;
  let currentVisualVal = Number(elSlider?.value) || 0;
  let currentVisualMax = currentSliderMax;
  let sliderAnimFrame = null;

  function syncSliderTicks(maxVal) {
    if (!elSliderTicks) return;
    const spans = elSliderTicks.querySelectorAll('span');
    if (spans.length === 4) {
      spans[0].textContent = '$0';
      spans[1].textContent = formatCompactTwd(Math.round(maxVal / 3 / 10000) * 10000);
      spans[2].textContent = formatCompactTwd(Math.round((maxVal * 2) / 3 / 10000) * 10000);
      spans[3].textContent = formatCompactTwd(Math.round(maxVal / 10000) * 10000);
    }
  }

  function cancelSliderAnim() {
    if (sliderAnimFrame !== null) {
      cancelAnimationFrame(sliderAnimFrame);
      sliderAnimFrame = null;
    }
    if (elSlider) {
      elSlider.max = String(currentSliderMax);
      elSlider.step = String(SLIDER_STEP);
      currentVisualMax = currentSliderMax;
    }
  }

  function applySliderVisual(val, maxVal) {
    if (!elSlider) return;
    const safeMax = Math.max(SLIDER_STEP, maxVal);
    const clamped = Math.min(safeMax, Math.max(0, val));
    elSlider.max = String(safeMax);
    elSlider.value = String(clamped);
    const pct = Math.min(100, (clamped / safeMax) * 100);
    elSlider.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
    currentVisualVal = clamped;
    currentVisualMax = safeMax;
  }

  function animateSliderTo(targetVal, targetMax, durationMs = 320) {
    if (!elSlider) return;
    if (sliderAnimFrame !== null) {
      cancelAnimationFrame(sliderAnimFrame);
      sliderAnimFrame = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const fromVal = currentVisualVal;
    const fromMax = currentVisualMax;

    if (
      prefersReduced ||
      (Math.abs(targetVal - fromVal) < 1 && Math.abs(targetMax - fromMax) < 1)
    ) {
      elSlider.step = String(SLIDER_STEP);
      applySliderVisual(targetVal, targetMax);
      syncSliderTicks(targetMax);
      return;
    }

    elSlider.step = 'any';
    const startTime = performance.now();

    function tick(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      const v = fromVal + (targetVal - fromVal) * eased;
      const m = fromMax + (targetMax - fromMax) * eased;

      applySliderVisual(v, m);
      syncSliderTicks(Math.round(m / 10000) * 10000);

      if (t < 1) {
        sliderAnimFrame = requestAnimationFrame(tick);
      } else {
        sliderAnimFrame = null;
        elSlider.step = String(SLIDER_STEP);
        applySliderVisual(targetVal, targetMax);
        syncSliderTicks(targetMax);
      }
    }

    sliderAnimFrame = requestAnimationFrame(tick);
  }

  if (elSlider) {
    elSlider.addEventListener('pointerdown', cancelSliderAnim);
    elSlider.addEventListener('input', () => {
      cancelSliderAnim();
      const val = Number(elSlider.value) || 0;
      const pct = currentSliderMax > 0 ? Math.min(100, (val / currentSliderMax) * 100) : 0;
      elSlider.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
      currentVisualVal = val;
      currentVisualMax = currentSliderMax;
      if (elSliderVal) elSliderVal.textContent = formatTwd(val);
      onSliderInput?.(val);
    });

    elSlider.addEventListener('change', () => {
      const val = Number(elSlider.value) || 0;
      onSliderCommit?.(val);
    });
  }

  function update({ res, sliderValue, isSliderDragging = false }) {
    const pkg = getTwTotalPackageBreakdown(res);

    // 1. Sync Slider (exact AU smooth recoil/scale animation when range expands or contracts)
    const safeVal = Math.max(0, Math.round(sliderValue));
    const neededMax = getTwSliderMaxForSalary(safeVal, TW_CALC_SLIDER_DEFAULT_MAX);
    if (!isSliderDragging) {
      const maxChanged = neededMax !== currentSliderMax;
      currentSliderMax = neededMax;
      const clampedTarget = Math.min(currentSliderMax, safeVal);
      if (elSlider) {
        if (maxChanged || Math.abs(clampedTarget - currentVisualVal) > 25000) {
          animateSliderTo(clampedTarget, currentSliderMax, maxChanged ? 320 : 240);
        } else {
          cancelSliderAnim();
          applySliderVisual(clampedTarget, currentSliderMax);
          syncSliderTicks(currentSliderMax);
        }
      }
    }
    if (elSliderVal) {
      elSliderVal.textContent = formatTwd(safeVal);
    }

    // 2. Sync Donut Chart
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
