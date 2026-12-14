// src/lib/calculator-ui/controller.js
// Main orchestrator for SalaryCalculator: manages inputs, recent history,
// Advanced Settings drawer, Breakdown table, Sticky Bar, Visual Dashboard,
// and Layer 3 Income Tax Bento card.

import {
  CALCULATOR_FINANCIAL_YEARS,
  calculateAuSalary,
  formatAud,
  DEFAULT_FINANCIAL_YEAR,
  getTaxTable,
} from '../au-tax.js';
import { formatRatePct, getSalarySacrificeSavings } from '../au-insights.js';
import { localizePath, normalizeLocale, useTranslations } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import {
  formatConcessionalWarning,
  formatSacrificeHint,
  getCalculatorLabels,
  getPageCopy,
} from '../i18n.js';
import { createStickyBarController } from './sticky-bar.js';
import { createVisualDashboardController } from './visual-dashboard.js';
import { createTaxBracketCardController } from './tax-bracket-card.js';
import { createInflationPreviewCardController } from './inflation-preview-card.js';
import { createTaxAllocationPreviewCardController } from './tax-allocation-preview-card.js';
import { createIncomePercentilePreviewCardController } from './income-percentile-preview-card.js';

const RECENT_STORAGE_KEY = 'au-pay-recent-salaries';
const MAX_RECENT = 4;

function loadRecentHistory() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return { annual: [], hourly: [] };
    const parsed = JSON.parse(raw);
    return {
      annual: Array.isArray(parsed?.annual)
        ? parsed.annual
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, MAX_RECENT)
        : [],
      hourly: Array.isArray(parsed?.hourly)
        ? parsed.hourly
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, MAX_RECENT)
        : [],
    };
  } catch {
    return { annual: [], hourly: [] };
  }
}

function saveRecentHistory(history) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage errors (e.g. private browsing)
  }
}

function formatChipAmount(val) {
  return '$' + val.toLocaleString('en-AU', { maximumFractionDigits: 2 });
}

function initSingleCalculator(root) {
  if (root.dataset.calcInitialized === 'true') return;
  root.dataset.calcInitialized = 'true';

  let currentLang = normalizeLocale(root.getAttribute('data-lang'));
  let mode = root.querySelector('.seg-btn.active')?.getAttribute('data-mode') || 'annual';
  let residency = root.getAttribute('data-residency') || 'resident';
  let financialYear = root.getAttribute('data-financial-year') || DEFAULT_FINANCIAL_YEAR;
  let isFamily = false;
  let customSuperEdited = false;
  let hasUserEdited = false;
  let recordTimer = null;

  const elControlsCard = root.querySelector('[data-el="controls-card"]');
  const elFinancialYear = root.querySelector('[data-el="financialYear"]');
  const elFyDropdown = root.querySelector('[data-pg-dropdown="financialYear"]');
  const elFyTrigger = elFyDropdown?.querySelector('[data-pg-trigger]');
  const elFyTriggerText = elFyDropdown?.querySelector('[data-pg-text]');
  const elFyMenu = elFyDropdown?.querySelector('[data-pg-menu]');
  const elHeroNet = root.querySelector('[data-out="hero-net"]');
  const elAmount = root.querySelector('[data-el="amount"]');
  const elAmountLabel = root.querySelector('[data-el="amount-label"]');
  const elAmountUnit = root.querySelector('[data-el="amount-unit"]');
  const elRecentRow = root.querySelector('[data-el="recent-row"]');
  const elHourlyFields = root.querySelector('[data-el="hourly-fields"]');
  const elCasualWrap = root.querySelector('[data-el="casual-wrap"]');
  const elHours = root.querySelector('[data-el="hours"]');
  const elCasual = root.querySelector('[data-el="casual"]');
  const elIncSuper = root.querySelector('[data-el="includesSuper"]');
  const elIncSuperLabel = root.querySelector('[data-el="inc-super-label"]');
  const elMedWrap = root.querySelector('[data-el="medicare-wrap"]');
  const elMedExempt = root.querySelector('[data-el="medicareExempt"]');

  // Advanced Settings elements
  const elAdvDetails = root.querySelector('[data-el="adv-details"]');
  const elAdvToggle = root.querySelector('[data-el="adv-toggle"]');
  const elAdvPanel = root.querySelector('[data-el="adv-panel"]');
  const elAdvActiveBadge = root.querySelector('[data-el="adv-active-badge"]');
  const elHasHelp = root.querySelector('[data-el="hasHelpDebt"]');
  const elPrivateCover = root.querySelector('[data-el="hasPrivateHospitalCover"]');
  const elMlsPanel = root.querySelector('[data-el="mls-panel"]');
  const elMlsExemptNote = root.querySelector('[data-el="mls-exempt-note"]');
  const elDependents = root.querySelector('[data-el="dependentsCount"]');
  const elSalarySacrifice = root.querySelector('[data-el="salarySacrifice"]');
  const elMaxConcessional = root.querySelector('[data-el="maximiseConcessionalSuper"]');
  const elSacrificeHint = root.querySelector('[data-el="sacrifice-tax-hint"]');
  const elConcessionalWarn = root.querySelector('[data-el="concessional-warn"]');
  const elNoSuper = root.querySelector('[data-el="noSuperGuarantee"]');
  const elCustomSuperWrap = root.querySelector('[data-el="custom-super-wrap"]');
  const elCustomSuper = root.querySelector('[data-el="customSuperRate"]');
  const elDeductions = root.querySelector('[data-el="deductions"]');
  const elStdDeductionBtn = root.querySelector('[data-el="std-deduction-btn"]');

  // Dynamic breakdown rows
  const rowSac = root.querySelector('[data-row="sac"]');
  const rowMls = root.querySelector('[data-row="mls"]');
  const rowHelp = root.querySelector('[data-row="help"]');

  if (elFinancialYear && elFinancialYear.value) {
    financialYear = elFinancialYear.value;
  }

  // Attach live thousands-separator formatting before other input listeners
  attachCurrencyInputFormatting(elAmount);
  attachCurrencyInputFormatting(elSalarySacrifice);
  attachCurrencyInputFormatting(elDeductions);

  // Child sub-controllers
  const stickyBar = createStickyBarController(root, {
    controlsEl: elControlsCard,
    amountInputEl: elAmount,
  });

  const taxCard = createTaxBracketCardController(root);
  const inflationCard = createInflationPreviewCardController(root);
  const taxAllocCard = createTaxAllocationPreviewCardController(root);
  const incomePctCard = createIncomePercentilePreviewCardController(root);

  const dashboard = createVisualDashboardController(root, {
    onSliderInput(val) {
      if (mode !== 'annual') {
        switchMode('annual', { preserveAmount: true, silent: true });
      }
      if (elAmount) {
        setFormattedInputValue(elAmount, val);
      }
      update({ isSliderDragging: true });
    },
    onSliderCommit(val) {
      if (val > 0) {
        commitRecent('annual', val);
      }
      update({ isSliderDragging: false });
    },
  });

  function getSalaryRouteAmount() {
    const m = window.location.pathname.match(/\/salary\/(\d+)-after-tax-australia/);
    return m ? Number(m[1]) : null;
  }

  const setOut = (key, val) => {
    const node = root.querySelector(`[data-out="${key}"]`);
    if (node) node.textContent = val;
  };

  function switchMode(nextMode, { preserveAmount = false, silent = false } = {}) {
    if (nextMode === mode) return;
    if (!silent) flushPendingRecord(mode);
    mode = nextMode;
    const modeSeg = root.querySelector('[data-el="mode-seg"]');
    if (modeSeg) {
      modeSeg.setAttribute('data-active-index', mode === 'hourly' ? '1' : '0');
    }
    root.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    if (elAmountLabel) {
      elAmountLabel.textContent =
        mode === 'hourly'
          ? root.getAttribute('data-label-hourly')
          : root.getAttribute('data-label-annual');
    }
    if (elAmountUnit) {
      elAmountUnit.textContent =
        mode === 'hourly' ? 'AUD' : useTranslations(currentLang).t('calculator.advUnitYear');
    }
    if (!preserveAmount && elAmount) {
      const currentNum = parseFormattedNumber(elAmount.value);
      if (mode === 'hourly' && currentNum > 500) setFormattedInputValue(elAmount, 26);
      if (mode === 'annual' && currentNum < 500) setFormattedInputValue(elAmount, 80000);
    }
    renderRecent();
    if (!silent) update();
  }

  function applyLanguage(nextLang) {
    currentLang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', currentLang);

    const table = getTaxTable(financialYear);
    const labels = getCalculatorLabels(currentLang, formatRatePct(table.superRate));

    root.setAttribute('data-label-annual', labels.amountAnnual);
    root.setAttribute('data-label-hourly', labels.amountHourly);
    if (elAmountLabel) {
      elAmountLabel.textContent = mode === 'hourly' ? labels.amountHourly : labels.amountAnnual;
    }
    if (elAmountUnit) {
      elAmountUnit.textContent = mode === 'hourly' ? 'AUD' : labels.advUnitYear;
    }
    if (elFinancialYear) {
      elFinancialYear.setAttribute('aria-label', labels.taxYear);
    }

    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    update();
  }

  function syncYearLabels(fy, activeSuperRate) {
    const table = getTaxTable(fy);
    const fyDisplay = fy.replace('-', '–');
    const statutorySuperPct = formatRatePct(table.superRate);
    const effectiveSuperPct = formatRatePct(
      activeSuperRate !== undefined ? activeSuperRate : table.superRate
    );
    const firstBracketPct = formatRatePct(table.brackets.resident[1]?.rate ?? 0.15);
    const pageCopy = getPageCopy(
      currentLang,
      fyDisplay,
      firstBracketPct,
      statutorySuperPct,
      getSalaryRouteAmount()
    );

    const { t } = useTranslations(currentLang);
    if (elIncSuperLabel) {
      elIncSuperLabel.textContent = t('calculator.incSuper', { superPct: effectiveSuperPct });
    }
    setOut('row-super-label', t('calculator.rowSuper', { superPct: effectiveSuperPct }));

    document.querySelectorAll('[data-fy-eyebrow]').forEach((el) => {
      el.textContent = pageCopy.eyebrow;
    });
    document.querySelectorAll('[data-fy-heading]').forEach((el) => {
      el.textContent = pageCopy.heading;
    });
    document.querySelectorAll('[data-fy-sub]').forEach((el) => {
      el.textContent = pageCopy.sub;
    });
    document.querySelectorAll('[data-fy-footer]').forEach((el) => {
      el.textContent = pageCopy.footer;
    });

    document.title = pageCopy.title;
  }

  function renderRecent() {
    if (!elRecentRow) return;
    const history = loadRecentHistory();
    const list = history[mode] || [];
    elRecentRow.innerHTML = '';

    if (list.length === 0) {
      elRecentRow.style.display = 'none';
      return;
    }

    list.forEach((val) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-chip';
      const formatted = formatChipAmount(val);
      btn.textContent = formatted;
      btn.title = formatted;
      btn.addEventListener('click', () => {
        clearTimeout(recordTimer);
        hasUserEdited = false;
        if (elAmount) setFormattedInputValue(elAmount, val);
        update();
      });
      elRecentRow.appendChild(btn);
    });

    elRecentRow.style.display = '';
  }

  function commitRecent(targetMode, rawVal) {
    const num = parseFormattedNumber(rawVal);
    if (!Number.isFinite(num) || num <= 0) return;

    const history = loadRecentHistory();
    const prev = history[targetMode] || [];
    history[targetMode] = [num, ...prev.filter((n) => n !== num)].slice(0, MAX_RECENT);
    saveRecentHistory(history);

    if (targetMode === mode) {
      renderRecent();
    }
  }

  function flushPendingRecord(targetMode = mode) {
    clearTimeout(recordTimer);
    if (!hasUserEdited) return;
    hasUserEdited = false;
    if (elAmount) commitRecent(targetMode, elAmount.value);
  }

  function update({ isSliderDragging = false } = {}) {
    const isHourly = mode === 'hourly';
    if (elHourlyFields) elHourlyFields.style.display = isHourly ? '' : 'none';
    if (elCasualWrap) elCasualWrap.style.display = isHourly ? '' : 'none';
    if (elMedWrap) elMedWrap.style.display = residency === 'resident' ? '' : 'none';

    const table = getTaxTable(financialYear);
    const hasPrivateCover = elPrivateCover ? elPrivateCover.checked : true;
    const isResident = residency === 'resident';
    const isMedExempt = isResident && Boolean(elMedExempt?.checked);

    // MLS sub-panel & exempt note visibility
    if (elMlsPanel && elMlsExemptNote) {
      if (!hasPrivateCover && isResident && !isMedExempt) {
        elMlsPanel.style.display = '';
        elMlsExemptNote.style.display = 'none';
      } else if (!hasPrivateCover && (!isResident || isMedExempt)) {
        const labels = getCalculatorLabels(currentLang);
        elMlsPanel.style.display = 'none';
        elMlsExemptNote.textContent = !isResident
          ? labels.advMlsExemptVisa
          : labels.advMlsExemptMed;
        elMlsExemptNote.style.display = '';
      } else {
        elMlsPanel.style.display = 'none';
        elMlsExemptNote.style.display = 'none';
      }
    }

    // Standard $1,000 deduction shortcut: 2026-27 residents only
    if (elStdDeductionBtn) {
      elStdDeductionBtn.style.display =
        financialYear === '2026-27' && isResident ? '' : 'none';
    }

    const noSuperGuarantee = Boolean(elNoSuper?.checked);
    const maximiseConcessionalSuper = Boolean(elMaxConcessional?.checked);

    // Disable custom super rate input while No Super Guarantee (ABN) is active
    if (elCustomSuperWrap) {
      elCustomSuperWrap.classList.toggle('is-disabled', noSuperGuarantee);
    }
    if (elCustomSuper) {
      elCustomSuper.disabled = noSuperGuarantee;
    }

    // Parse optional custom super rate (%)
    let customSuperRate;
    if (!noSuperGuarantee && elCustomSuper && elCustomSuper.value.trim() !== '') {
      const parsedPct = Number(elCustomSuper.value);
      if (Number.isFinite(parsedPct) && parsedPct >= 0) {
        const parsedDecimal = parsedPct / 100;
        if (Math.abs(parsedDecimal - table.superRate) > 1e-6) {
          customSuperRate = parsedDecimal;
        }
      }
    }

    const calcInput = {
      financialYear,
      mode,
      amount: parseFormattedNumber(elAmount?.value),
      hoursPerWeek: elHours?.value ?? 38,
      casualLoading: Boolean(elCasual?.checked),
      includesSuper: Boolean(elIncSuper?.checked),
      residency,
      medicareExempt: Boolean(elMedExempt?.checked),
      hasHelpDebt: Boolean(elHasHelp?.checked),
      hasPrivateHospitalCover: hasPrivateCover,
      isFamily,
      dependentsCount: elDependents ? elDependents.value : 0,
      salarySacrifice: parseFormattedNumber(elSalarySacrifice?.value),
      maximiseConcessionalSuper,
      noSuperGuarantee,
      customSuperRate,
      deductions: parseFormattedNumber(elDeductions?.value),
    };

    const res = calculateAuSalary(calcInput);

    // Keep Salary Sacrifice input synced when Maximise Concessional Super is checked
    if (maximiseConcessionalSuper && elSalarySacrifice) {
      const syncedVal = res.annual.salarySacrifice;
      if (parseFormattedNumber(elSalarySacrifice.value) !== syncedVal) {
        setFormattedInputValue(elSalarySacrifice, syncedVal);
      }
    }

    // Count active non-default advanced settings for subtle badge on collapsed summary
    if (elAdvActiveBadge) {
      let activeCount = 0;
      if (calcInput.hasHelpDebt) activeCount++;
      if (!calcInput.hasPrivateHospitalCover) activeCount++;
      if (res.annual.salarySacrifice > 0 || maximiseConcessionalSuper) activeCount++;
      if (res.flags.noSuperGuarantee || res.flags.customSuperRateApplied) activeCount++;
      if (res.annual.deductions > 0) activeCount++;
      if (activeCount > 0) {
        elAdvActiveBadge.textContent = String(activeCount);
        elAdvActiveBadge.style.display = '';
      } else {
        elAdvActiveBadge.style.display = 'none';
      }
    }

    syncYearLabels(financialYear, res.flags.superRateUsed);

    // Salary sacrifice gentle tax savings hint
    if (elSacrificeHint) {
      const savings = getSalarySacrificeSavings(calcInput, res);
      if (savings.salarySacrifice > 0 && savings.incomeTaxSaved > 0) {
        elSacrificeHint.textContent = formatSacrificeHint(currentLang, savings.incomeTaxSaved);
        elSacrificeHint.style.display = '';
      } else {
        elSacrificeHint.style.display = 'none';
      }
    }

    // Concessional super cap gentle reminder
    if (elConcessionalWarn) {
      if (res.flags.concessionalCapExceeded && res.flags.concessionalCap) {
        elConcessionalWarn.textContent = formatConcessionalWarning(
          currentLang,
          financialYear,
          res.flags.concessionalCap,
          res.flags.concessionalCapExcess
        );
        elConcessionalWarn.style.display = '';
      } else {
        elConcessionalWarn.style.display = 'none';
      }
    }

    // Layer 1: Hero & Split bar
    setOut('hero-net', formatAud(res.annual.netPay));
    setOut('hero-fn', formatAud(res.fortnightly.netPay));
    setOut('hero-wk', formatAud(res.weekly.netPay));
    setOut('eff-rate', res.effectiveTaxRate + '%');

    const gross = res.annual.gross;
    const barNet = root.querySelector('[data-out="bar-net"]');
    const barTax = root.querySelector('[data-out="bar-tax"]');
    const barMed = root.querySelector('[data-out="bar-med"]');

    if (gross > 0) {
      const pNet = (res.annual.netPay / gross) * 100;
      const pTax = ((res.annual.incomeTax + res.annual.helpRepayment) / gross) * 100;
      const pMed =
        ((res.annual.medicareLevy + res.annual.medicareLevySurcharge) / gross) * 100;
      if (barNet) barNet.style.width = `${pNet}%`;
      if (barTax) barTax.style.width = `${pTax}%`;
      if (barMed) barMed.style.width = `${pMed}%`;
      setOut('pct-net', pNet.toFixed(1) + '%');
      setOut('pct-tax', pTax.toFixed(1) + '%');
      setOut('pct-med', pMed.toFixed(1) + '%');
    } else {
      if (barNet) barNet.style.width = '0%';
      if (barTax) barTax.style.width = '0%';
      if (barMed) barMed.style.width = '0%';
      setOut('pct-net', '0%');
      setOut('pct-tax', '0%');
      setOut('pct-med', '0%');
    }

    // Dynamic breakdown rows: only show when annual amount > 0
    if (rowSac) rowSac.style.display = res.annual.salarySacrifice > 0 ? '' : 'none';
    if (rowMls) rowMls.style.display = res.annual.medicareLevySurcharge > 0 ? '' : 'none';
    if (rowHelp) rowHelp.style.display = res.annual.helpRepayment > 0 ? '' : 'none';

    const map = [
      ['y', res.annual],
      ['m', res.monthly],
      ['f', res.fortnightly],
      ['w', res.weekly],
    ];
    for (const [k, p] of map) {
      setOut(`gross-${k}`, formatAud(p.gross));
      setOut(`sac-${k}`, '-' + formatAud(p.salarySacrifice));
      setOut(`tax-${k}`, '-' + formatAud(p.incomeTax));
      setOut(`med-${k}`, '-' + formatAud(p.medicareLevy));
      setOut(`mls-${k}`, '-' + formatAud(p.medicareLevySurcharge));
      setOut(`help-${k}`, '-' + formatAud(p.helpRepayment));
      setOut(`net-${k}`, formatAud(p.netPay));
      setOut(`sup-${k}`, formatAud(p.superannuation));
    }

    // Sticky Bar
    stickyBar.update({
      lang: currentLang,
      financialYear,
      annualGross: res.annual.gross,
      annualNet: res.annual.netPay,
    });

    // Layer 2: Visual Dashboard (slider mirrors annual input directly when in annual mode)
    const sliderValue =
      mode === 'annual' ? parseFormattedNumber(elAmount?.value) : res.annual.gross;
    dashboard.update({
      lang: currentLang,
      financialYear,
      residency,
      res,
      sliderValue,
      isSliderDragging,
    });

    // Layer 3: Income Tax, Inflation, Tax Allocation & Income Percentile Bento Cards
    taxCard.update({
      lang: currentLang,
      financialYear,
      residency,
      taxableIncome: res.annual.taxableIncome,
      annualSalary: res.annual.gross,
    });
    inflationCard.update({
      lang: currentLang,
      annualSalary: res.annual.gross,
    });
    taxAllocCard.update({
      lang: currentLang,
      financialYear,
      residency,
      incomeTax: res.annual.incomeTax,
      annualSalary: res.annual.gross,
    });
    incomePctCard.update({
      lang: currentLang,
      annualSalary: res.annual.gross,
    });

    // Keep sidebar tool links in sync with the active homepage salary & tax settings
    const roundedGross = Math.round(Math.max(0, res.annual.gross || 0));
    const syncNavLink = (toolId, paramsObj) => {
      const link = document.querySelector(`[data-nav-tool="${toolId}"]`);
      if (!link) return;
      const basePath = link.getAttribute('data-base-path');
      if (!basePath) return;
      link.setAttribute('href', localizePath(basePath, currentLang, paramsObj));
    };
    syncNavLink('inflation', roundedGross > 0 ? { salary: roundedGross } : {});
    syncNavLink('tax-rates', {
      ...(roundedGross > 0 ? { salary: roundedGross } : {}),
      year: financialYear,
      residency,
    });
    syncNavLink('tax-allocation', {
      ...(roundedGross > 0 ? { salary: roundedGross } : {}),
      year: financialYear,
      residency,
    });
    syncNavLink('income-percentile', {
      ...(roundedGross > 0 ? { salary: roundedGross } : {}),
      basis: 'all',
    });
  }

  // Event bindings
  root.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.getAttribute('data-mode');
      if (nextMode) switchMode(nextMode);
    });
  });

  function syncResidencyUi() {
    const resGroup = root.querySelector('[data-el="residency-group"]');
    const idx = residency === 'whm' ? '1' : residency === 'non_resident' ? '2' : '0';
    resGroup?.setAttribute('data-active-index', idx);
    root.setAttribute('data-residency', residency);
    root.querySelectorAll('[data-el="residency-group"] [data-res]').forEach((b) => {
      const active = b.getAttribute('data-res') === residency;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  root.querySelectorAll('[data-el="residency-group"] [data-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-res') || 'resident';
      if (next === residency) return;
      residency = next;
      syncResidencyUi();
      update();
    });
  });

  const mlsFamilyGroup = root.querySelector('[data-el="mls-family-group"]');
  root.querySelectorAll('[data-el="mls-family-group"] [data-mls-family]').forEach((btn) => {
    btn.addEventListener('click', () => {
      isFamily = btn.getAttribute('data-mls-family') === 'true';
      mlsFamilyGroup?.setAttribute('data-active-index', isFamily ? '1' : '0');
      root
        .querySelectorAll('[data-el="mls-family-group"] [data-mls-family]')
        .forEach((b) => b.classList.toggle('active', b === btn));
      update();
    });
  });

  if (elAmount) {
    elAmount.addEventListener('input', () => {
      hasUserEdited = true;
      update();
      clearTimeout(recordTimer);
      const currentMode = mode;
      recordTimer = setTimeout(() => {
        flushPendingRecord(currentMode);
      }, 1200);
    });

    elAmount.addEventListener('change', () => {
      update();
      flushPendingRecord(mode);
    });

    elAmount.addEventListener('blur', () => {
      flushPendingRecord(mode);
    });

    elAmount.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        flushPendingRecord(mode);
      }
    });
  }

  function setFyMenuOpen(nextOpen) {
    if (!elFyDropdown || !elFyTrigger) return;
    elFyDropdown.classList.toggle('is-open', nextOpen);
    elFyTrigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  }

  function selectFinancialYear(nextFy) {
    if (!nextFy) return;
    const changed = nextFy !== financialYear;
    financialYear = nextFy;
    if (elFinancialYear) elFinancialYear.value = financialYear;
    if (elFyTriggerText) elFyTriggerText.textContent = financialYear.replace('-', '–');
    root.setAttribute('data-financial-year', financialYear);

    elFyMenu?.querySelectorAll('[data-pg-option]').forEach((opt) => {
      const active = opt.getAttribute('data-pg-option') === financialYear;
      opt.classList.toggle('active', active);
      opt.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    setFyMenuOpen(false);
    if (!changed) return;

    if (elCustomSuper && !customSuperEdited) {
      elCustomSuper.value = formatRatePct(getTaxTable(financialYear).superRate);
    }
    update();

    if (elHeroNet) {
      elHeroNet.classList.remove('is-fy-flash');
      void elHeroNet.offsetWidth;
      elHeroNet.classList.add('is-fy-flash');
    }
  }

  if (elFyDropdown && elFyTrigger && elFyMenu) {
    const fyOptions = [...elFyMenu.querySelectorAll('[data-pg-option]')];

    elFyTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !elFyDropdown.classList.contains('is-open');
      setFyMenuOpen(willOpen);
    });

    fyOptions.forEach((opt) => {
      opt.addEventListener('click', () => {
        const nextFy = opt.getAttribute('data-pg-option');
        selectFinancialYear(nextFy);
        elFyTrigger.focus();
      });
    });

    elFyTrigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFyMenuOpen(true);
        const curIdx = fyOptions.findIndex((o) => o.getAttribute('data-pg-option') === financialYear);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (curIdx + delta + fyOptions.length) % fyOptions.length;
        fyOptions[nextIdx]?.focus();
      } else if (e.key === 'Escape') {
        setFyMenuOpen(false);
      }
    });

    elFyMenu.addEventListener('keydown', (e) => {
      const focusedIdx = fyOptions.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        fyOptions[(focusedIdx + 1) % fyOptions.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        fyOptions[(focusedIdx - 1 + fyOptions.length) % fyOptions.length]?.focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setFyMenuOpen(false);
        elFyTrigger.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (elFyDropdown.classList.contains('is-open') && !elFyDropdown.contains(e.target)) {
        setFyMenuOpen(false);
      }
    });
  } else if (elFinancialYear) {
    elFinancialYear.addEventListener('change', () => {
      selectFinancialYear(elFinancialYear.value);
    });
  }

  if (elCustomSuper) {
    elCustomSuper.addEventListener('input', () => {
      const statutoryPct = formatRatePct(getTaxTable(financialYear).superRate);
      customSuperEdited =
        elCustomSuper.value.trim() !== '' && elCustomSuper.value.trim() !== statutoryPct;
      update();
    });
    elCustomSuper.addEventListener('change', () => update());
  }

  if (elAdvToggle && elAdvDetails) {
    const elBento = root.querySelector('.calc-bento');
    elAdvToggle.addEventListener('click', () => {
      const nextOpen = !elAdvDetails.classList.contains('is-open');
      elAdvDetails.classList.toggle('is-open', nextOpen);
      elBento?.classList.toggle('is-adv-open', nextOpen);
      elAdvToggle.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      if (elAdvPanel) {
        elAdvPanel.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
      }
    });
  }

  if (elStdDeductionBtn && elDeductions) {
    elStdDeductionBtn.addEventListener('click', () => {
      setFormattedInputValue(elDeductions, 1000);
      update();
    });
  }

  if (elSalarySacrifice) {
    elSalarySacrifice.addEventListener('input', () => {
      if (elMaxConcessional?.checked) {
        elMaxConcessional.checked = false;
      }
      update();
    });
    elSalarySacrifice.addEventListener('change', () => update());
  }

  if (elMaxConcessional) {
    elMaxConcessional.addEventListener('change', () => {
      if (!elMaxConcessional.checked && elSalarySacrifice) {
        elSalarySacrifice.value = '';
      }
      update();
    });
  }

  [
    elHours,
    elCasual,
    elIncSuper,
    elMedExempt,
    elHasHelp,
    elPrivateCover,
    elDependents,
    elNoSuper,
    elDeductions,
  ]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('input', () => update());
      el.addEventListener('change', () => update());
    });

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) {
      applyLanguage(e.detail.lang);
    }
  });

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const yearParam = params.get('year');
      if (yearParam && CALCULATOR_FINANCIAL_YEARS.includes(yearParam)) {
        financialYear = yearParam;
        if (elFinancialYear) elFinancialYear.value = financialYear;
        if (elFyTriggerText) elFyTriggerText.textContent = financialYear.replace('-', '–');
        root.setAttribute('data-financial-year', financialYear);
        elFyMenu?.querySelectorAll('[data-pg-option]').forEach((opt) => {
          const active = opt.getAttribute('data-pg-option') === financialYear;
          opt.classList.toggle('active', active);
          opt.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        if (elCustomSuper && !customSuperEdited) {
          elCustomSuper.value = formatRatePct(getTaxTable(financialYear).superRate);
        }
      }

      const resParam = params.get('residency');
      if (resParam === 'resident' || resParam === 'whm' || resParam === 'non_resident') {
        residency = resParam;
        syncResidencyUi();
      }

      const salaryParam = Number(params.get('salary'));
      if (Number.isFinite(salaryParam) && salaryParam > 0 && elAmount) {
        if (mode !== 'annual') {
          switchMode('annual', { preserveAmount: true, silent: true });
        }
        setFormattedInputValue(elAmount, Math.round(salaryParam));
      }
    } catch {
      // Ignore malformed URL params
    }
  }

  applyUrlParams();
  renderRecent();
  update();
}

export function initSalaryCalculators() {
  document.querySelectorAll('[data-calc-root]').forEach(initSingleCalculator);
}
