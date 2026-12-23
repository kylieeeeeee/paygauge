// src/lib/hk-ui/hk-calculator-ui.js
// Client-side interactive controller for PayGauge Hong Kong (/hk).
// Strictly follows the Dumb Frontend Principle: all visibility/disabling/tax-method/radar
// decisions read `res.applicable.*`, `res.tax.*`, `res.mpf.*`, and `res.taxCliffRadar.insights`.

import {
  DEFAULT_HK_TAX_YEAR,
  HK_CALC_SUPPORTED_YEARS,
  calculateHkSalary,
  formatHkd,
  formatHkCompact,
  getHkTaxYearSchedule,
  normalizeHkEmploymentMode,
  normalizeHkTaxYear,
} from '../hk/hk-tax.js';
import { bindDropdownOutsideClose, createAnimatedDropdown } from '../animated-dropdown.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { localizePath } from '../../i18n/index.js';
import { bindResponsiveChartRedraw, isCompactChartViewport } from '../charts/responsive-chart-observer.js';
import {
  DEFAULT_HK_ANNUAL_SALARY,
  DEFAULT_HK_MONTHLY_SALARY,
  formatHkInflationBadge,
  formatHkPercentileBadge,
  formatHkTaxMethodLabel,
  formatHkTemplate,
  getHkActiveCliffAlert,
  getHkCalcLabels,
  getHkSalaryPageTitle,
} from './hk-i18n.js';
import {
  buildHkFiveYearInflationPreviewGeometry,
  buildHkIncomePreviewChartGeometry,
  buildHkTaxAllocationPreviewGeometry,
  buildHkTaxStepChartGeometry,
  getHkGrossSplit,
  getHkMpfBandBreakdown,
} from './hk-charts.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RECENT_KEY_PREFIX = 'paygauge_hk_recent_';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function loadRecent(mode) {
  try {
    const raw = localStorage.getItem(`${RECENT_KEY_PREFIX}${mode}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((n) => Number.isFinite(n) && n > 0).slice(0, 4) : [];
  } catch {
    return [];
  }
}

function saveRecent(mode, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  try {
    const prev = loadRecent(mode).filter((n) => n !== amount);
    const next = [amount, ...prev].slice(0, 4);
    localStorage.setItem(`${RECENT_KEY_PREFIX}${mode}`, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function initHkSalaryCalculators() {
  document.querySelectorAll('[data-hk-calc-root]').forEach((root) => {
    if (root.dataset.hkBound === 'true') return;
    root.dataset.hkBound = 'true';
    bindHkCalculator(root);
  });
}

function bindHkCalculator(root) {
  let lang = root.dataset.lang || 'en';
  let labels = getHkCalcLabels(lang);

  const q = (sel) => root.querySelector(sel);
  const qa = (sel) => Array.from(root.querySelectorAll(sel));

  // Core state
  let taxYear = root.dataset.year || DEFAULT_HK_TAX_YEAR;
  let employmentMode = root.dataset.employmentMode || 'hkEmployment';
  let inputMode = root.dataset.mode === 'monthly' ? 'monthly' : 'annual';
  let isMarried = false;
  let housingDeductionType = 'homeLoanInterest';
  let userTouchedMpfExempt = false;

  // Inputs
  const yearSelectEl = q('[data-el="taxYear"]');
  const empGroup = q('[data-el="employment-group"]');
  const modeSeg = q('[data-el="mode-seg"]');
  const amountInput = q('[data-el="amount"]');
  const amountLabel = q('[data-el="amount-label"]');
  const amountUnit = q('[data-el="amount-unit"]');
  const recentRow = q('[data-el="recent-row"]');
  const daysWrap = q('[data-el="days-in-hk-wrap"]');
  const daysInput = q('[data-el="daysInHk"]');
  const sixtyDayNote = q('[data-el="sixty-day-note"]');
  const doublePayInput = q('[data-el="doublePayMonths"]');
  const bonusInput = q('[data-el="bonus"]');
  const mpfExemptWrap = q('[data-el="mpf-exempt-wrap"]');
  const mpfExemptInput = q('[data-el="mpfExempt"]');

  // Advanced inputs
  const advDetails = q('[data-el="adv-details"]');
  const advToggle = q('[data-el="adv-toggle"]');
  const advPanel = q('[data-el="adv-panel"]');
  const advBadge = q('[data-el="adv-active-badge"]');
  const controlsCard = q('[data-el="controls-card"]');
  const mobileAdvToggle = q('[data-el="mobile-adv-toggle"]');
  const mobileAdvBadge = q('[data-el="mobile-adv-badge"]');
  const maritalGroup = q('[data-el="marital-group"]');
  const singleParentWrap = q('[data-el="single-parent-wrap"]');
  const singleParentInput = q('[data-el="singleParent"]');
  const childrenInput = q('[data-el="childrenCount"]');
  const newbornWrap = q('[data-el="newborn-wrap"]');
  const newbornInput = q('[data-el="newbornChildrenCount"]');
  const newbornHint = q('[data-el="newborn-hint"]');
  const p60Input = q('[data-el="parents60PlusCount"]');
  const p60ResInput = q('[data-el="parents60PlusResidingCount"]');
  const p55Input = q('[data-el="parents55to59Count"]');
  const p55ResInput = q('[data-el="parents55to59ResidingCount"]');
  const vhisInput = q('[data-el="vhis"]');
  const tvcInput = q('[data-el="tvc"]');
  const qdapInput = q('[data-el="qdap"]');
  const housingGroup = q('[data-el="housing-type-group"]');
  const housingInput = q('[data-el="housingAmount"]');
  const rentUnavailNote = q('[data-el="rent-unavail-note"]');
  const elderlyInput = q('[data-el="elderlyResidentialCare"]');
  const selfEduInput = q('[data-el="selfEducation"]');
  const charityInput = q('[data-el="charitableDonations"]');

  // Attach comma formatting to all currency text inputs
  [amountInput, bonusInput, vhisInput, tvcInput, qdapInput, housingInput, elderlyInput, selfEduInput, charityInput]
    .forEach((el) => attachCurrencyInputFormatting(el));

  const ddTaxYear = createAnimatedDropdown(q('[data-pg-dropdown="taxYear"]'), {
    onChange: (val) => {
      taxYear = val || DEFAULT_HK_TAX_YEAR;
      recalc();
    },
  });
  bindDropdownOutsideClose([ddTaxYear]);

  // Hydrate URL query parameters
  try {
    const params = new URLSearchParams(window.location.search);
    const qYear = params.get('year');
    if (qYear) {
      try {
        const normY = normalizeHkTaxYear(qYear);
        if (HK_CALC_SUPPORTED_YEARS.includes(normY)) {
          taxYear = normY;
          ddTaxYear.setValue(taxYear);
        }
      } catch { /* ignore invalid year */ }
    }
    const qEmp = params.get('emp') || params.get('employmentMode') || params.get('residency');
    if (qEmp) {
      employmentMode = normalizeHkEmploymentMode(qEmp);
      if (employmentMode === 'nonHkEmployment' && mpfExemptInput && !params.has('mpfExempt')) {
        mpfExemptInput.checked = true;
      }
    }
    const qPeriod = params.get('period') || params.get('mode');
    if (qPeriod === 'monthly' || qPeriod === 'annual') {
      inputMode = qPeriod;
    }
    const qSalary = params.get('salary') || params.get('amount');
    if (qSalary && amountInput) {
      const parsed = parseFormattedNumber(qSalary);
      if (parsed > 0) setFormattedInputValue(amountInput, parsed);
    }
    const qDays = params.get('days') || params.get('daysInHk');
    if (qDays !== null && daysInput) {
      const d = Math.max(0, Math.min(365, Math.floor(Number(qDays))));
      if (Number.isFinite(d)) daysInput.value = String(d);
    }
    const qDp = params.get('doublePay') || params.get('doublePayMonths');
    if (qDp && doublePayInput) {
      const dp = Math.max(0, Math.min(12, Number(qDp)));
      if (Number.isFinite(dp)) doublePayInput.value = String(dp);
    }
    const qBonus = params.get('bonus');
    if (qBonus && bonusInput) {
      const b = parseFormattedNumber(qBonus);
      if (b > 0) setFormattedInputValue(bonusInput, b);
    }
    const qMpfEx = params.get('mpfExempt');
    if (qMpfEx !== null && mpfExemptInput) {
      mpfExemptInput.checked = qMpfEx === '1' || qMpfEx === 'true';
      userTouchedMpfExempt = true;
    }
  } catch {
    // Ignore URL errors
  }

  function syncTabVisuals() {
    if (empGroup) {
      empGroup.dataset.activeIndex = employmentMode === 'nonHkEmployment' ? '1' : '0';
      qa('[data-emp]').forEach((btn) => {
        const active = btn.dataset.emp === employmentMode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }
    if (modeSeg) {
      modeSeg.dataset.activeIndex = inputMode === 'annual' ? '1' : '0';
      qa('[data-mode]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === inputMode);
      });
    }
    if (amountLabel) {
      amountLabel.textContent = inputMode === 'monthly' ? labels.amountMonthly : labels.amountAnnual;
    }
    if (amountUnit) {
      amountUnit.textContent = inputMode === 'monthly' ? labels.unitMonth : labels.unitYear;
    }
    if (maritalGroup) {
      maritalGroup.dataset.activeIndex = isMarried ? '1' : '0';
      qa('[data-marital]').forEach((btn) => {
        btn.classList.toggle('active', (btn.dataset.marital === 'married') === isMarried);
      });
    }
    if (housingGroup) {
      housingGroup.dataset.activeIndex = housingDeductionType === 'domesticRent' ? '1' : '0';
      qa('[data-housing-type]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.housingType === housingDeductionType);
      });
    }
  }

  function renderRecentChips() {
    if (!recentRow) return;
    const list = loadRecent(inputMode);
    if (!list.length) {
      recentRow.style.display = 'none';
      recentRow.innerHTML = '';
      return;
    }
    recentRow.style.display = '';
    recentRow.innerHTML = '';
    list.forEach((val) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-chip';
      btn.textContent = formatHkCompact(val);
      btn.addEventListener('click', () => {
        setFormattedInputValue(amountInput, val);
        recalc();
      });
      recentRow.appendChild(btn);
    });
  }

  function setOut(name, text) {
    qa(`[data-hk-out="${name}"]`).forEach((el) => {
      el.textContent = text;
    });
  }

  function setRowVisible(name, show) {
    qa(`[data-hk-row="${name}"]`).forEach((el) => {
      el.style.display = show ? '' : 'none';
    });
  }

  function getCurrentDeductionCaps(year = taxYear) {
    const schedule = getHkTaxYearSchedule(year);
    const caps = schedule.deductions;
    const childrenVal = Math.max(0, Math.min(9, Math.floor(Number(childrenInput?.value) || 0)));
    const newbornVal = Math.max(0, Math.min(childrenVal, Math.floor(Number(newbornInput?.value) || 0)));
    const hasNewbornBonus = newbornVal > 0;
    const housingCap =
      housingDeductionType === 'domesticRent'
        ? caps.domesticRentBasic + (hasNewbornBonus ? caps.domesticRentAdditional : 0)
        : caps.homeLoanInterestBasic + (hasNewbornBonus ? caps.homeLoanInterestAdditional : 0);

    return {
      vhis: Math.max(0, caps.vhisPerInsured || 0),
      qdapTvcCombined: Math.max(0, caps.qdapTvcCombined || 0),
      housing: Math.max(0, housingCap || 0),
      elderly: Math.max(0, caps.elderlyResidentialCare || 0),
      selfEdu: Math.max(0, caps.selfEducation || 0),
    };
  }

  function clampCurrencyInput(el, max) {
    if (!el || !Number.isFinite(max) || max < 0) return;
    if (el.value === '') return;
    const val = parseFormattedNumber(el.value);
    if (val > max) {
      setFormattedInputValue(el, max === 0 ? '' : max);
    }
  }

  function clampDeductionInputs(changedEl = null) {
    const caps = getCurrentDeductionCaps();

    clampCurrencyInput(vhisInput, caps.vhis);
    clampCurrencyInput(housingInput, caps.housing);
    clampCurrencyInput(elderlyInput, caps.elderly);
    clampCurrencyInput(selfEduInput, caps.selfEdu);

    // QDAP + TVC share a combined annual ceiling
    if (tvcInput || qdapInput) {
      const combinedCap = caps.qdapTvcCombined;
      const tvcVal = parseFormattedNumber(tvcInput?.value);
      const qdapVal = parseFormattedNumber(qdapInput?.value);

      if (combinedCap <= 0) {
        if (tvcInput && tvcVal > 0) setFormattedInputValue(tvcInput, '');
        if (qdapInput && qdapVal > 0) setFormattedInputValue(qdapInput, '');
      } else if (changedEl === qdapInput) {
        clampCurrencyInput(qdapInput, Math.max(0, combinedCap - tvcVal));
      } else if (changedEl === tvcInput) {
        clampCurrencyInput(tvcInput, Math.max(0, combinedCap - qdapVal));
      } else if (tvcVal + qdapVal > combinedCap) {
        const clampedTvc = Math.min(tvcVal, combinedCap);
        const clampedQdap = Math.min(qdapVal, Math.max(0, combinedCap - clampedTvc));
        if (tvcInput && tvcVal > clampedTvc) setFormattedInputValue(tvcInput, clampedTvc);
        if (qdapInput && qdapVal > clampedQdap) setFormattedInputValue(qdapInput, clampedQdap);
      }
    }
  }

  function readInputState() {
    const amountVal = parseFormattedNumber(amountInput?.value);
    const daysVal = Math.max(0, Math.min(365, Math.floor(Number(daysInput?.value ?? 365) || 0)));
    const doublePayVal = Math.max(0, Math.min(12, Number(doublePayInput?.value) || 0));
    const bonusVal = parseFormattedNumber(bonusInput?.value);
    const childrenVal = Math.max(0, Math.min(9, Math.floor(Number(childrenInput?.value) || 0)));
    const newbornVal = Math.max(0, Math.min(childrenVal, Math.floor(Number(newbornInput?.value) || 0)));
    const p60Val = Math.max(0, Math.min(8, Math.floor(Number(p60Input?.value) || 0)));
    const p60ResVal = Math.max(0, Math.min(p60Val, Math.floor(Number(p60ResInput?.value) || 0)));
    const p55Val = Math.max(0, Math.min(8, Math.floor(Number(p55Input?.value) || 0)));
    const p55ResVal = Math.max(0, Math.min(p55Val, Math.floor(Number(p55ResInput?.value) || 0)));
    const housingVal = parseFormattedNumber(housingInput?.value);

    return {
      taxYear,
      inputMode,
      annualSalary: inputMode === 'annual' ? amountVal : undefined,
      monthlySalary: inputMode === 'monthly' ? amountVal : undefined,
      employmentMode,
      daysInHk: daysVal,
      doublePayMonths: doublePayVal,
      bonus: bonusVal,
      mpfExempt: Boolean(mpfExemptInput?.checked),
      isMarried,
      singleParent: Boolean(singleParentInput?.checked),
      childrenCount: childrenVal,
      newbornChildrenCount: newbornVal,
      parents60PlusCount: p60Val,
      parents60PlusResidingCount: p60ResVal,
      parents55to59Count: p55Val,
      parents55to59ResidingCount: p55ResVal,
      vhis: parseFormattedNumber(vhisInput?.value),
      tvc: parseFormattedNumber(tvcInput?.value),
      qdap: parseFormattedNumber(qdapInput?.value),
      housingDeductionType,
      homeLoanInterest: housingDeductionType === 'homeLoanInterest' ? housingVal : 0,
      domesticRent: housingDeductionType === 'domesticRent' ? housingVal : 0,
      elderlyResidentialCare: parseFormattedNumber(elderlyInput?.value),
      selfEducation: parseFormattedNumber(selfEduInput?.value),
      charitableDonations: parseFormattedNumber(charityInput?.value),
    };
  }

  function updateRadar(res) {
    const card = q('[data-el="hk-radar-card"]');
    if (!card) return;
    const alert = getHkActiveCliffAlert(res, lang);
    if (!alert) {
      card.style.display = 'none';
      return;
    }
    card.style.display = '';
    const tile = card.querySelector('[data-hk-radar="tile"]');
    const titleEl = card.querySelector('[data-hk-radar="title"]');
    const badgeEl = card.querySelector('[data-hk-radar="badge"]');
    const bodyEl = card.querySelector('[data-hk-radar="body"]');
    if (tile) tile.setAttribute('data-severity', alert.severity);
    if (titleEl) titleEl.textContent = alert.title;
    if (badgeEl) badgeEl.textContent = alert.badge;
    if (bodyEl) bodyEl.textContent = alert.body;
  }

  function updateVisualDashboard(res) {
    const split = getHkGrossSplit(res);
    const R = 72;
    const C = 2 * Math.PI * R;
    const visibleCount = split.segments.filter((s) => s.amount > 0).length;
    const gap = visibleCount > 1 ? 2.5 : 0;
    let offset = 0;

    const totalEl = q('[data-hk-dash="total-gross"]');
    if (totalEl) totalEl.textContent = formatHkd(split.gross);

    for (const seg of split.segments) {
      const len = (seg.pct / 100) * C;
      const dash = seg.amount > 0 ? Math.max(1, len - gap) : 0;
      const circle = q(`[data-hk-dash="donut-${seg.key}"]`);
      if (circle) {
        circle.setAttribute('stroke-dasharray', `${dash.toFixed(2)} ${C.toFixed(2)}`);
        circle.setAttribute('stroke-dashoffset', (-offset).toFixed(2));
      }
      offset += len;

      const leg = q(`[data-hk-dash-legend="${seg.key}"]`);
      if (leg) leg.style.display = split.hasFill && seg.amount > 0 ? '' : 'none';
      const valEl = q(`[data-hk-dash="val-${seg.key}"]`);
      if (valEl) valEl.textContent = formatHkd(seg.amount);
      const pctEl = q(`[data-hk-dash="pct-${seg.key}"]`);
      if (pctEl) pctEl.textContent = `${seg.pct.toFixed(1)}%`;
    }

    // MPF Band
    const mpfBand = getHkMpfBandBreakdown(res);
    const fillPct = Math.min(100, Math.max(0, mpfBand.eePctOfCap + mpfBand.erPctOfCap));
    const statEl = q('[data-hk-dash="mpf-band-total"]');
    if (statEl) {
      statEl.textContent = `${formatHkd(mpfBand.totalMandatory)} / ${formatHkd(mpfBand.annualCombinedCap)} (${mpfBand.usedPct.toFixed(1)}%)`;
    }
    const barFill = q('[data-hk-dash="mpf-bar-fill"]');
    if (barFill) {
      barFill.style.width = `${fillPct.toFixed(2)}%`;
      barFill.style.display = fillPct > 0 ? '' : 'none';
    }
    const barEe = q('[data-hk-dash="mpf-bar-ee"]');
    if (barEe) {
      barEe.style.flexGrow = mpfBand.eePctOfCap > 0 ? mpfBand.eePctOfCap.toFixed(4) : '0';
      barEe.style.display = mpfBand.eePctOfCap > 0 ? '' : 'none';
    }
    const barEr = q('[data-hk-dash="mpf-bar-er"]');
    if (barEr) {
      barEr.style.flexGrow = mpfBand.erPctOfCap > 0 ? mpfBand.erPctOfCap.toFixed(4) : '0';
      barEr.style.display = mpfBand.erPctOfCap > 0 ? '' : 'none';
    }
    const eeVal = q('[data-hk-dash="mpf-ee-val"]');
    if (eeVal) eeVal.textContent = formatHkd(mpfBand.employeeAnnual);
    const erVal = q('[data-hk-dash="mpf-er-val"]');
    if (erVal) erVal.textContent = formatHkd(mpfBand.employerAnnual);
    const remVal = q('[data-hk-dash="mpf-rem-val"]');
    if (remVal) remVal.textContent = formatHkd(mpfBand.remainingCombinedCap);

    const noteEl = q('[data-hk-dash="mpf-note"]');
    if (noteEl) {
      const noteText = mpfBand.preMpf
        ? labels.mpfPreMpfNote
        : mpfBand.exempt
          ? labels.mpfExemptNote
          : mpfBand.isBelowMin
            ? formatHkTemplate(labels.mpfBelowMinNote, { min: formatHkd(mpfBand.minMonthly) })
            : '';
      noteEl.textContent = noteText;
      noteEl.style.display = noteText ? '' : 'none';
    }
  }

  let lastBentoRes = null;
  bindResponsiveChartRedraw(
    [
      q('[data-hk-tc="svg"]')?.parentElement,
      q('[data-hk-ic="svg"]')?.parentElement,
      q('[data-hk-tap="svg"]')?.parentElement,
      q('[data-hk-ipp="svg"]')?.parentElement,
    ],
    () => {
      if (lastBentoRes) updateBentoCards(lastBentoRes);
    }
  );

  function updateBentoCards(res) {
    lastBentoRes = res;
    const compact = isCompactChartViewport();
    const roundedSalary = Math.round(Math.max(0, res.annual.gross || 0));

    // 1. Tax Bracket Card
    const tcSvg = q('[data-hk-tc="svg"]');
    const tcCta = q('[data-hk-tc="cta"]');
    if (tcSvg) {
      const ch = buildHkTaxStepChartGeometry(res, { compact });
      const gradId = `hk-tax-step-grad-${lang}`;
      const clipId = `hk-tax-step-clip-${lang}`;
      tcSvg.setAttribute('viewBox', `0 0 ${ch.vbW} ${ch.vbH}`);
      tcSvg.innerHTML = '';

      const defs = svgEl('defs');
      const lg = svgEl('linearGradient', { id: gradId, x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.appendChild(svgEl('stop', { offset: '0%', 'stop-color': 'var(--danger)', 'stop-opacity': '0.22' }));
      lg.appendChild(svgEl('stop', { offset: '100%', 'stop-color': 'var(--danger)', 'stop-opacity': '0.01' }));
      defs.appendChild(lg);
      const cp = svgEl('clipPath', { id: clipId });
      cp.appendChild(svgEl('rect', { x: 0, y: 0, width: ch.initialClipWidth, height: ch.vbH }));
      defs.appendChild(cp);
      tcSvg.appendChild(defs);

      ch.yTicks.forEach((t) => {
        tcSvg.appendChild(svgEl('line', { class: 'tc-grid', x1: ch.padL, y1: t.y, x2: ch.vbW - ch.padR, y2: t.y }));
        const txt = svgEl('text', { class: 'tc-axis-label', x: ch.padL - 7, y: t.y + 3.5, 'text-anchor': 'end' });
        txt.textContent = t.label;
        tcSvg.appendChild(txt);
      });

      tcSvg.appendChild(svgEl('path', { class: 'tc-area-bg', d: ch.fullAreaPath }));
      tcSvg.appendChild(svgEl('path', { class: 'tc-line-bg', d: ch.fullLinePath }));

      const activeG = svgEl('g', { 'clip-path': `url(#${clipId})` });
      activeG.appendChild(svgEl('path', { class: 'tc-area-active', d: ch.fullAreaPath, fill: `url(#${gradId})` }));
      activeG.appendChild(svgEl('path', { class: 'tc-line-active', d: ch.fullLinePath }));
      tcSvg.appendChild(activeG);

      ch.stepSegments.forEach((seg) => {
        if (seg.width >= 26) {
          const txt = svgEl('text', {
            class: seg.isCurrent ? 'tc-step-label is-current' : 'tc-step-label',
            x: seg.midX,
            y: Math.max(12, seg.y - 6),
            'text-anchor': 'middle',
          });
          txt.textContent = seg.rateLabel;
          tcSvg.appendChild(txt);
        }
      });

      if (ch.hasUserMarker) {
        const mg = svgEl('g', { class: 'tc-marker' });
        mg.appendChild(svgEl('line', { class: 'tc-drop-line', x1: ch.userX, y1: ch.userY, x2: ch.userX, y2: ch.baseY }));
        mg.appendChild(svgEl('circle', { class: 'tc-dot-halo', cx: ch.userX, cy: ch.userY, r: 6 }));
        mg.appendChild(svgEl('circle', { class: 'tc-dot', cx: ch.userX, cy: ch.userY, r: 3.2 }));
        tcSvg.appendChild(mg);
      }

      ch.xTicks.forEach((t) => {
        const txt = svgEl('text', { class: 'tc-axis-label', x: t.x, y: ch.vbH - 6, 'text-anchor': 'middle' });
        txt.textContent = t.label;
        tcSvg.appendChild(txt);
      });
    }
    if (tcCta) {
      tcCta.href = localizePath('/hk/tax-rates', lang, {
        ...(roundedSalary > 0 ? { salary: roundedSalary } : {}),
        year: res.taxYear,
        mode: res.employmentMode,
      });
    }

    // 2. Inflation Preview Card
    const icSvg = q('[data-hk-ic="svg"]');
    const icBadge = q('[data-hk-ic="badge"]');
    const icCta = q('[data-hk-ic="cta"]');
    if (icSvg) {
      const ch = buildHkFiveYearInflationPreviewGeometry(res.annual.gross, { compact });
      if (icBadge) icBadge.textContent = formatHkInflationBadge(ch.cumulativeInflationPercent, lang);
      const gradId = `hk-inf-preview-grad-${lang}`;
      icSvg.setAttribute('viewBox', `0 0 ${ch.vbW} ${ch.vbH}`);
      icSvg.innerHTML = '';

      const defs = svgEl('defs');
      const lg = svgEl('linearGradient', { id: gradId, x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.appendChild(svgEl('stop', { offset: '0%', 'stop-color': 'var(--warn)', 'stop-opacity': '0.24' }));
      lg.appendChild(svgEl('stop', { offset: '100%', 'stop-color': 'var(--warn)', 'stop-opacity': '0.01' }));
      defs.appendChild(lg);
      icSvg.appendChild(defs);

      ch.yTicks.forEach((t) => {
        icSvg.appendChild(svgEl('line', { class: 'ic-grid', x1: ch.padL, y1: t.y, x2: ch.vbW - ch.padR, y2: t.y }));
        const txt = svgEl('text', { class: 'ic-axis-label', x: ch.padL - 7, y: t.y + 3.5, 'text-anchor': 'end' });
        txt.textContent = t.label;
        icSvg.appendChild(txt);
      });

      icSvg.appendChild(svgEl('line', { class: 'ic-baseline', x1: ch.padL, y1: ch.baselineY, x2: ch.vbW - ch.padR, y2: ch.baselineY }));
      icSvg.appendChild(svgEl('path', { class: 'ic-area', d: ch.areaPath, fill: `url(#${gradId})` }));
      icSvg.appendChild(svgEl('path', { class: 'ic-line', d: ch.linePath }));

      ch.points.slice(1, -1).forEach((p) => {
        icSvg.appendChild(svgEl('circle', { class: 'ic-mid-dot', cx: p.x, cy: p.y, r: 2.2 }));
      });

      icSvg.appendChild(svgEl('circle', { class: 'ic-start-dot', cx: ch.first.x, cy: ch.first.y, r: 2.8 }));
      const sTxt = svgEl('text', { class: 'ic-point-label is-start', x: ch.first.x, y: Math.max(13, ch.first.y - 12), 'text-anchor': 'start' });
      sTxt.textContent = ch.first.formatted;
      icSvg.appendChild(sTxt);

      icSvg.appendChild(svgEl('circle', { class: 'ic-dot-halo', cx: ch.last.x, cy: ch.last.y, r: 6 }));
      icSvg.appendChild(svgEl('circle', { class: 'ic-dot', cx: ch.last.x, cy: ch.last.y, r: 3.2 }));
      const eTxt = svgEl('text', { class: 'ic-point-label is-end', x: ch.last.x, y: Math.max(14, ch.last.y - 10), 'text-anchor': 'end' });
      eTxt.textContent = ch.last.formatted;
      icSvg.appendChild(eTxt);

      ch.points.forEach((p, idx) => {
        const txt = svgEl('text', {
          class: 'ic-axis-label',
          x: p.x,
          y: ch.vbH - 6,
          'text-anchor': idx === 0 ? 'start' : idx === ch.points.length - 1 ? 'end' : 'middle',
        });
        txt.textContent = p.yearLabel;
        icSvg.appendChild(txt);
      });
    }
    if (icCta) {
      icCta.href = localizePath('/hk/inflation', lang, roundedSalary > 0 ? { salary: roundedSalary } : null);
    }

    // 3. Tax Allocation Preview Card
    const tapSvg = q('[data-hk-tap="svg"]');
    const tapMobile = q('[data-hk-tap="mobile-bars"]');
    const tapBadge = q('[data-hk-tap="badge"]');
    const tapCta = q('[data-hk-tap="cta"]');
    if (tapSvg) {
      const ch = buildHkTaxAllocationPreviewGeometry(res.annual.salariesTax, lang);
      if (tapBadge) tapBadge.textContent = ch.totalBadge;
      tapSvg.setAttribute('viewBox', `0 0 ${ch.vbW} ${ch.vbH}`);
      tapSvg.innerHTML = '';
      ch.rows.forEach((row) => {
        const g = svgEl('g');
        const lbl = svgEl('text', { class: 'tap-label', x: 0, y: row.yCenter + 3.5, 'text-anchor': 'start' });
        lbl.textContent = row.label;
        g.appendChild(lbl);
        g.appendChild(svgEl('rect', { class: 'tap-track', x: row.barX, y: row.barY, width: row.barMaxW, height: row.barH, rx: row.barH / 2, ry: row.barH / 2 }));
        const fillRect = svgEl('rect', { class: 'tap-fill', x: row.barX, y: row.barY, width: row.barW, height: row.barH, rx: row.barH / 2, ry: row.barH / 2 });
        fillRect.style.fill = row.color;
        g.appendChild(fillRect);
        const val = svgEl('text', { class: 'tap-val', x: row.valueX, y: row.yCenter + 3.5, 'text-anchor': 'end' });
        val.textContent = row.annualLabel;
        g.appendChild(val);
        tapSvg.appendChild(g);
      });

      if (tapMobile) {
        tapMobile.innerHTML = '';
        ch.rows.forEach((row) => {
          const pct = row.barMaxW > 0 ? Math.min(100, Math.max(0, (row.barW / row.barMaxW) * 100)) : 0;
          const item = document.createElement('div');
          item.className = 'tap-mbar-item';
          const head = document.createElement('div');
          head.className = 'tap-mbar-head';
          const name = document.createElement('span');
          name.className = 'tap-mbar-name';
          name.textContent = row.label;
          const val = document.createElement('strong');
          val.className = 'tap-mbar-val';
          val.textContent = row.annualLabel;
          head.appendChild(name);
          head.appendChild(val);
          const track = document.createElement('div');
          track.className = 'tap-mbar-track';
          const fill = document.createElement('div');
          fill.className = 'tap-mbar-fill';
          fill.style.width = `${pct.toFixed(2)}%`;
          fill.style.background = row.color;
          track.appendChild(fill);
          item.appendChild(head);
          item.appendChild(track);
          tapMobile.appendChild(item);
        });
      }
    }
    if (tapCta) {
      tapCta.href = localizePath('/hk/tax-allocation', lang, {
        ...(roundedSalary > 0 ? { salary: roundedSalary } : {}),
        year: res.taxYear,
        mode: res.employmentMode,
      });
    }

    // 4. Income Percentile Preview Card
    const ippSvg = q('[data-hk-ipp="svg"]');
    const ippBadge = q('[data-hk-ipp="badge"]');
    const ippCta = q('[data-hk-ipp="cta"]');
    if (ippSvg) {
      const ch = buildHkIncomePreviewChartGeometry(res.annual.gross, { compact });
      if (ippBadge) ippBadge.textContent = formatHkPercentileBadge(ch.result.percentile, lang);
      const gradId = `hk-inc-preview-grad-${lang}`;
      const clipId = `hk-inc-preview-clip-${lang}`;
      ippSvg.setAttribute('viewBox', `0 0 ${ch.vbW} ${ch.vbH}`);
      ippSvg.innerHTML = '';

      const defs = svgEl('defs');
      const lg = svgEl('linearGradient', { id: gradId, x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.appendChild(svgEl('stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.28' }));
      lg.appendChild(svgEl('stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.02' }));
      defs.appendChild(lg);
      const cp = svgEl('clipPath', { id: clipId });
      cp.appendChild(svgEl('rect', { 'data-hk-ipp': 'clip-rect', x: 0, y: 0, width: ch.hasUserMarker ? ch.userX : 0, height: ch.vbH }));
      defs.appendChild(cp);
      ippSvg.appendChild(defs);

      ippSvg.appendChild(svgEl('path', { class: 'ipp-area-bg', d: ch.areaPath }));
      ippSvg.appendChild(svgEl('path', { class: 'ipp-line-bg', d: ch.linePath }));

      const activeG = svgEl('g', { 'clip-path': `url(#${clipId})` });
      activeG.appendChild(svgEl('path', { class: 'ipp-area-active', d: ch.areaPath, fill: `url(#${gradId})` }));
      activeG.appendChild(svgEl('path', { class: 'ipp-line-active', d: ch.linePath }));
      ippSvg.appendChild(activeG);

      ippSvg.appendChild(svgEl('line', { class: 'ipp-median-line', x1: ch.medianX, y1: ch.padT, x2: ch.medianX, y2: ch.baseY }));

      if (ch.hasUserMarker) {
        const marker = svgEl('g', { 'data-hk-ipp': 'marker' });
        marker.appendChild(svgEl('line', { class: 'ipp-user-line', x1: ch.userX, y1: ch.userY, x2: ch.userX, y2: ch.baseY }));
        marker.appendChild(svgEl('circle', { class: 'ipp-dot-halo', cx: ch.userX, cy: ch.userY, r: 5.5 }));
        marker.appendChild(svgEl('circle', { class: 'ipp-dot', cx: ch.userX, cy: ch.userY, r: 3 }));
        ippSvg.appendChild(marker);
      }

      ippSvg.appendChild(svgEl('line', { class: 'ipp-base', x1: ch.padL, y1: ch.baseY, x2: ch.vbW - ch.padR, y2: ch.baseY }));
      ch.xTicks.forEach((t, idx) => {
        const txt = svgEl('text', {
          class: 'ipp-axis-label',
          x: t.x,
          y: ch.vbH - 5,
          'text-anchor': idx === 0 ? 'start' : idx === ch.xTicks.length - 1 ? 'end' : 'middle',
        });
        txt.textContent = t.label;
        ippSvg.appendChild(txt);
      });
    }
    if (ippCta) {
      ippCta.href = localizePath('/hk/income-percentile', lang, {
        ...(roundedSalary > 0 ? { salary: roundedSalary } : {}),
        basis: 'exclFdh',
      });
    }
  }

  function syncCapabilityUI(res, input) {
    const app = res.applicable;
    const schedule = getHkTaxYearSchedule(res.taxYear);
    const caps = schedule.deductions;

    if (daysWrap) daysWrap.style.display = app.daysInHkApportionment ? '' : 'none';
    if (sixtyDayNote) sixtyDayNote.style.display = app.isSixtyDayExempt ? '' : 'none';
    if (mpfExemptWrap) mpfExemptWrap.style.display = app.mpfExemptToggle ? '' : 'none';

    const allowSec = q('[data-hk-section="allowances"]');
    if (allowSec) allowSec.style.display = app.allowances ? '' : 'none';
    const dedSec = q('[data-hk-section="deductions"]');
    if (dedSec) dedSec.style.display = app.deductions ? '' : 'none';

    // Single parent & newborn visibility
    if (singleParentWrap) {
      singleParentWrap.style.display = !isMarried && input.childrenCount >= 1 ? '' : 'none';
    }
    const showNewborn = input.childrenCount >= 1 && schedule.allowances.childNewbornAdditional > 0;
    if (newbornWrap) newbornWrap.style.display = showNewborn ? '' : 'none';
    if (newbornHint) {
      newbornHint.style.display = showNewborn ? '' : 'none';
      newbornHint.textContent = res.taxYear >= '2026/27' ? labels.advNewbornHint2yr : labels.advNewbornHint1yr;
    }

    // Deduction schedule visibility & dynamic caps
    const setWrap = (elName, visible) => {
      const el = q(`[data-el="${elName}"]`);
      if (el) el.style.display = visible ? '' : 'none';
    };
    setWrap('vhis-wrap', caps.vhisPerInsured > 0);
    setWrap('tvc-wrap', caps.qdapTvcCombined > 0);
    setWrap('qdap-wrap', caps.qdapTvcCombined > 0);
    setWrap('housing-wrap', caps.homeLoanInterestBasic > 0);
    setWrap('elderly-wrap', caps.elderlyResidentialCare > 0);
    setWrap('selfedu-wrap', caps.selfEducation > 0);

    const rentBtn = q('[data-housing-type="domesticRent"]');
    if (rentBtn) {
      const rentAllowed = caps.domesticRentBasic > 0;
      rentBtn.disabled = !rentAllowed;
      if (!rentAllowed && housingDeductionType === 'domesticRent') {
        housingDeductionType = 'homeLoanInterest';
        syncTabVisuals();
      }
      if (rentUnavailNote) rentUnavailNote.style.display = rentAllowed ? 'none' : '';
    }

    const setCapText = (key, amount) => {
      const el = q(`[data-hk-cap="${key}"]`);
      if (el && amount > 0) el.textContent = formatHkTemplate(labels.advCapLabel, { cap: formatHkd(amount) });
    };
    setCapText('vhis', caps.vhisPerInsured);
    setCapText('qdapTvc', caps.qdapTvcCombined);
    const qdapSharedEl = q('[data-hk-cap="qdapShared"]');
    if (qdapSharedEl && caps.qdapTvcCombined > 0) {
      qdapSharedEl.textContent = formatHkTemplate(labels.advSharedCapLabel, { cap: formatHkd(caps.qdapTvcCombined) });
    }
    const charityCapEl = q('[data-hk-cap="charity"]');
    if (charityCapEl) {
      const ratePct = Math.round((caps.charitableDonationRate || 0.35) * 100);
      charityCapEl.textContent = formatHkTemplate(labels.advCapLabel, { cap: `${ratePct}%` });
    }
    const hasNewbornBonus = input.newbornChildrenCount > 0;
    const hCap =
      housingDeductionType === 'domesticRent'
        ? caps.domesticRentBasic + (hasNewbornBonus ? caps.domesticRentAdditional : 0)
        : caps.homeLoanInterestBasic + (hasNewbornBonus ? caps.homeLoanInterestAdditional : 0);
    setCapText('housing', hCap);
    setCapText('elderly', caps.elderlyResidentialCare);
    setCapText('selfEdu', caps.selfEducation);

    // Expat notes visibility
    const expatCard = q('[data-el="hk-expat-notes"]');
    if (expatCard) {
      const defaultShow = expatCard.dataset.defaultShow === 'true';
      expatCard.style.display = defaultShow || employmentMode === 'nonHkEmployment' ? '' : 'none';
    }

    // Active advanced settings counter badge
    let activeAdvCount = 0;
    if (isMarried) activeAdvCount++;
    if (input.singleParent && !isMarried && input.childrenCount > 0) activeAdvCount++;
    if (input.childrenCount > 0) activeAdvCount++;
    if (input.parents60PlusCount > 0 || input.parents55to59Count > 0) activeAdvCount++;
    if (input.vhis > 0) activeAdvCount++;
    if (input.tvc > 0) activeAdvCount++;
    if (input.qdap > 0) activeAdvCount++;
    if (input.homeLoanInterest > 0 || input.domesticRent > 0) activeAdvCount++;
    if (input.elderlyResidentialCare > 0) activeAdvCount++;
    if (input.selfEducation > 0) activeAdvCount++;
    if (input.charitableDonations > 0) activeAdvCount++;
    if (advBadge) {
      advBadge.textContent = String(activeAdvCount);
      advBadge.style.display = activeAdvCount > 0 ? '' : 'none';
    }
    if (mobileAdvBadge) {
      const mCount = activeAdvCount + (input.mpfExempt ? 1 : 0);
      mobileAdvBadge.textContent = String(mCount);
      mobileAdvBadge.style.display = mCount > 0 ? '' : 'none';
    }
  }

  function recalc(changedEl = null) {
    clampDeductionInputs(changedEl);
    const input = readInputState();
    const res = calculateHkSalary(input);
    const a = res.annual;
    const m = res.monthly;
    const wk = (v) => v / 52;
    const dy = (v) => v / 365;

    syncCapabilityUI(res, input);

    // Sticky bar & Hero
    setOut('sticky-net-yr', formatHkd(a.netPay));
    setOut('sticky-net-mo', `(${formatHkd(m.netPayAverage)} ${labels.stickyPerMonth})`);
    setOut('hero-net', formatHkd(a.netPay));
    setOut('hero-mo', formatHkd(m.netPayAverage));
    setOut('marg-rate', `${res.marginalTaxRatePercent}%`);
    setOut('eff-rate', `${res.effectiveTaxRate}%`);

    // 100% Split Bar
    const split = getHkGrossSplit(res);
    const barFill = q('[data-hk-out="bar-fill"]');
    if (barFill) {
      barFill.style.width = split.hasFill ? '100%' : '0%';
      barFill.style.display = split.hasFill ? '' : 'none';
    }
    for (const seg of split.segments) {
      const segEl = q(`[data-hk-out="bar-${seg.key}"]`);
      if (segEl) {
        segEl.style.flexGrow = seg.amount > 0 ? seg.pct.toFixed(4) : '0';
        segEl.style.display = seg.amount > 0 ? '' : 'none';
      }
      const legEl = q(`[data-hk-legend="${seg.key}"]`);
      if (legEl) legEl.style.display = seg.amount > 0 ? '' : 'none';
      setOut(`pct-${seg.key}`, `${seg.pct.toFixed(1)}%`);
    }

    // Breakdown Table
    setOut('gross-y', formatHkd(a.gross));
    setOut('gross-m', formatHkd(a.gross / 12));
    setOut('gross-w', formatHkd(wk(a.gross)));
    setOut('gross-d', formatHkd(dy(a.gross)));

    const showRed = Boolean(res.applicable.oneOffTaxReduction && a.oneOffTaxReduction > 0);
    setRowVisible('tax-before-red', showRed);
    setRowVisible('one-off-red', showRed);
    if (showRed) {
      setOut('tax-raw-y', `-${formatHkd(a.taxBeforeReduction)}`);
      setOut('tax-raw-m', `-${formatHkd(a.taxBeforeReduction / 12)}`);
      setOut('tax-raw-w', `-${formatHkd(wk(a.taxBeforeReduction))}`);
      setOut('tax-raw-d', `-${formatHkd(dy(a.taxBeforeReduction))}`);
      setOut('red-y', `+${formatHkd(a.oneOffTaxReduction)}`);
      setOut('red-m', `+${formatHkd(a.oneOffTaxReduction / 12)}`);
      setOut('red-w', `+${formatHkd(wk(a.oneOffTaxReduction))}`);
      setOut('red-d', `+${formatHkd(dy(a.oneOffTaxReduction))}`);
    }

    setOut('tax-y', `-${formatHkd(a.salariesTax)}`);
    setOut('tax-m', `-${formatHkd(m.salariesTaxAverage)}`);
    setOut('tax-w', `-${formatHkd(wk(a.salariesTax))}`);
    setOut('tax-d', `-${formatHkd(dy(a.salariesTax))}`);

    setRowVisible('mpf-ee', Boolean(res.applicable.mpfEmployee));
    setOut('mpf-ee-y', `-${formatHkd(a.mpfEmployee)}`);
    setOut('mpf-ee-m', `-${formatHkd(a.mpfEmployee / 12)}`);
    setOut('mpf-ee-w', `-${formatHkd(wk(a.mpfEmployee))}`);
    setOut('mpf-ee-d', `-${formatHkd(dy(a.mpfEmployee))}`);

    setRowVisible('tvc', a.tvc > 0);
    setOut('tvc-y', `-${formatHkd(a.tvc)}`);
    setOut('tvc-m', `-${formatHkd(m.tvcAverage)}`);
    setOut('tvc-w', `-${formatHkd(wk(a.tvc))}`);
    setOut('tvc-d', `-${formatHkd(dy(a.tvc))}`);

    setOut('net-y', formatHkd(a.netPay));
    setOut('net-m', formatHkd(m.netPayAverage));
    setOut('net-w', formatHkd(wk(a.netPay)));
    setOut('net-d', formatHkd(dy(a.netPay)));

    setRowVisible('mpf-er', Boolean(res.applicable.mpfEmployer));
    setOut('mpf-er-y', formatHkd(a.mpfEmployer));
    setOut('mpf-er-m', formatHkd(a.mpfEmployer / 12));
    setOut('mpf-er-w', formatHkd(wk(a.mpfEmployer)));
    setOut('mpf-er-d', formatHkd(dy(a.mpfEmployer)));

    updateRadar(res);
    updateVisualDashboard(res);
    updateBentoCards(res);
  }

  // Event Listeners
  qa('[data-emp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.emp;
      if (!nextMode || nextMode === employmentMode) return;
      employmentMode = nextMode;
      // Per capability_matrix.md: default mpfExempt = true when switching to nonHkEmployment (unless manually toggled)
      if (!userTouchedMpfExempt && mpfExemptInput) {
        mpfExemptInput.checked = employmentMode === 'nonHkEmployment';
      }
      syncTabVisuals();
      recalc();
    });
  });

  qa('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode;
      if (!nextMode || nextMode === inputMode) return;
      const curVal = parseFormattedNumber(amountInput?.value);
      inputMode = nextMode;
      if (amountInput) {
        if (curVal > 0) {
          const converted = inputMode === 'monthly' ? Math.round(curVal / 12) : Math.round(curVal * 12);
          setFormattedInputValue(amountInput, converted);
        } else {
          setFormattedInputValue(amountInput, inputMode === 'monthly' ? DEFAULT_HK_MONTHLY_SALARY : DEFAULT_HK_ANNUAL_SALARY);
        }
      }
      syncTabVisuals();
      renderRecentChips();
      recalc();
    });
  });

  qa('[data-marital]').forEach((btn) => {
    btn.addEventListener('click', () => {
      isMarried = btn.dataset.marital === 'married';
      syncTabVisuals();
      recalc();
    });
  });

  qa('[data-housing-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      housingDeductionType = btn.dataset.housingType || 'homeLoanInterest';
      syncTabVisuals();
      recalc();
    });
  });

  if (mpfExemptInput) {
    mpfExemptInput.addEventListener('change', () => {
      userTouchedMpfExempt = true;
      recalc();
    });
  }

  if (amountInput) {
    amountInput.addEventListener('input', () => recalc());
    amountInput.addEventListener('blur', () => {
      const v = parseFormattedNumber(amountInput.value);
      if (v > 0) {
        saveRecent(inputMode, v);
        renderRecentChips();
      }
    });
  }

  [
    daysInput, doublePayInput, bonusInput, singleParentInput,
    childrenInput, newbornInput, p60Input, p60ResInput, p55Input, p55ResInput,
    vhisInput, tvcInput, qdapInput, housingInput, elderlyInput, selfEduInput, charityInput,
  ].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', () => recalc(el));
    el.addEventListener('change', () => recalc(el));
  });

  // Desktop Advanced Drawer toggle
  if (advToggle && advDetails && advPanel) {
    advToggle.addEventListener('click', () => {
      const nextOpen = !advDetails.classList.contains('is-open');
      advDetails.classList.toggle('is-open', nextOpen);
      advToggle.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      advPanel.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
      const bento = root.querySelector('.calc-bento');
      if (bento) bento.classList.toggle('is-adv-open', nextOpen);
    });
  }

  // Mobile unified Advanced Settings toggle
  if (mobileAdvToggle && controlsCard && advDetails && advPanel) {
    mobileAdvToggle.addEventListener('click', () => {
      const nextOpen = !controlsCard.classList.contains('is-mobile-adv-open');
      controlsCard.classList.toggle('is-mobile-adv-open', nextOpen);
      advDetails.classList.toggle('is-open', nextOpen);
      mobileAdvToggle.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      advPanel.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
    });
  }

  // Mobile-only Sticky Live Result Bar (< 768px): 1:1 AU controller.js logic
  // Shows ONLY when scrolled past page h1 (or actively editing an input) AND hero card is below viewport
  const stickyBar = q('[data-el="mobile-sticky-bar"]');
  const stickyJump = q('[data-el="sticky-jump"]');
  const heroCard = q('.hero-card');
  if (stickyBar && heroCard) {
    stickyJump?.addEventListener('click', () => {
      heroCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const stickyMq = window.matchMedia('(max-width: 767px)');
    const elHeading = document.querySelector('main h1');
    let heroObserver = null;
    let isEditingInput = false;
    let rafId = 0;

    const evaluateSticky = () => {
      if (!stickyMq.matches) {
        stickyBar.classList.remove('is-visible');
        return;
      }
      const topbarH =
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 50;
      const pastHeading = elHeading
        ? elHeading.getBoundingClientRect().bottom <= topbarH + 4
        : window.scrollY > 48;
      const heroRect = heroCard.getBoundingClientRect();
      const viewportH = window.innerHeight || document.documentElement.clientHeight;
      const heroBelow = heroRect.top >= viewportH - 24;
      stickyBar.classList.toggle('is-visible', (pastHeading || isEditingInput) && heroBelow);
    };

    const scheduleEvaluate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        evaluateSticky();
      });
    };

    const onFocusIn = (e) => {
      if (e.target && e.target.matches && e.target.matches('input, select, textarea')) {
        isEditingInput = true;
        evaluateSticky();
      }
    };

    const onFocusOut = () => {
      window.requestAnimationFrame(() => {
        const active = document.activeElement;
        isEditingInput = Boolean(
          controlsCard &&
            active &&
            controlsCard.contains(active) &&
            active.matches &&
            active.matches('input, select, textarea')
        );
        evaluateSticky();
      });
    };

    const setupStickyObserver = () => {
      if (heroObserver) {
        heroObserver.disconnect();
        heroObserver = null;
      }
      if (!stickyMq.matches) {
        stickyBar.classList.remove('is-visible');
        return;
      }
      heroObserver = new IntersectionObserver(() => evaluateSticky(), { threshold: [0, 0.05] });
      heroObserver.observe(heroCard);
      evaluateSticky();
    };

    setupStickyObserver();
    window.addEventListener('scroll', scheduleEvaluate, { passive: true });
    window.addEventListener('resize', scheduleEvaluate, { passive: true });
    controlsCard?.addEventListener('focusin', onFocusIn);
    controlsCard?.addEventListener('focusout', onFocusOut);
    stickyMq.addEventListener('change', setupStickyObserver);
  }

  function splitTabLabel(text) {
    const m = String(text || '').match(/^(.*?)\s*([（(][^）)]+[）)])\s*$/);
    if (!m) return { main: text, sub: '' };
    return { main: m[1], sub: m[2] };
  }

  function applyLanguage(nextLang) {
    if (!nextLang || nextLang === lang) return;
    lang = nextLang;
    labels = getHkCalcLabels(lang);
    root.dataset.lang = lang;

    document.title = getHkSalaryPageTitle(lang);
    const pageHeading = document.querySelector('[data-hk-page-heading]');
    if (pageHeading) pageHeading.textContent = labels.heading;

    qa('[data-hk-i18n]').forEach((el) => {
      const key = el.getAttribute('data-hk-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    if (empGroup) {
      empGroup.setAttribute('aria-label', labels.employmentMode);
      empGroup.querySelectorAll('[data-emp]').forEach((btn) => {
        const mode = btn.getAttribute('data-emp');
        const rawText = mode === 'nonHkEmployment' ? labels.optNonHkEmployment : labels.optHkEmployment;
        const parts = splitTabLabel(rawText);
        const mainEl = btn.querySelector('.res-main');
        const subEl = btn.querySelector('.res-sub');
        if (mainEl) mainEl.textContent = parts.main;
        if (parts.sub) {
          if (subEl) {
            subEl.textContent = ` ${parts.sub}`;
          } else {
            const span = document.createElement('span');
            span.className = 'res-sub';
            span.textContent = ` ${parts.sub}`;
            btn.appendChild(span);
          }
        } else if (subEl) {
          subEl.remove();
        }
      });
    }

    if (amountLabel) {
      amountLabel.textContent = inputMode === 'monthly' ? labels.amountMonthly : labels.amountAnnual;
    }
    if (amountUnit) {
      amountUnit.textContent = inputMode === 'monthly' ? labels.unitMonth : labels.unitYear;
    }
    if (sixtyDayNote) {
      sixtyDayNote.textContent = labels.sixtyDayExemptNote;
    }

    const yearWrap = yearSelectEl?.closest('[data-pg-select]');
    const yearTrigger = yearWrap?.querySelector('[data-pg-select-trigger]');
    if (yearTrigger) yearTrigger.setAttribute('aria-label', labels.taxYear);

    const chartLabels = [
      ['[data-hk-tc="svg"]', labels.taxCardTitle],
      ['[data-hk-ic="svg"]', labels.inflationCardTitle],
      ['[data-hk-tap="svg"]', labels.taxAllocCardTitle],
      ['[data-hk-tap="mobile-bars"]', labels.taxAllocCardTitle],
      ['[data-hk-ipp="svg"]', labels.incomePctCardTitle],
    ];
    for (const [sel, lbl] of chartLabels) {
      const el = q(sel);
      if (el && lbl) el.setAttribute('aria-label', lbl);
    }

    renderRecentChips();
    recalc();
  }

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) {
      applyLanguage(e.detail.lang);
    }
  });

  // Initial sync
  syncTabVisuals();
  renderRecentChips();
  recalc();
  if (document.documentElement.lang && document.documentElement.lang !== lang) {
    applyLanguage(document.documentElement.lang);
  }
}
