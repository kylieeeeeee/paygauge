// src/lib/calculator-ui/controller.js
// Main orchestrator for SalaryCalculator: manages inputs, recent history,
// Advanced Settings drawer, Breakdown table, Visual Dashboard,
// and Layer 3 Income Tax Bento card.

import {
  CALCULATOR_FINANCIAL_YEARS,
  calculateAuSalary,
  formatAud,
  DEFAULT_FINANCIAL_YEAR,
  getAuCapabilities,
  getTaxTable,
} from '../au-tax.js';
import { formatRatePct, getSalarySacrificeSavings } from '../au-insights.js';
import { localizePath, normalizeLocale, useTranslations } from '../../i18n/index.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { commitRecentSalary, renderRecentSalaryChips } from '../recent-salaries.js';
import {
  formatConcessionalWarning,
  formatSacrificeHint,
  getCalculatorLabels,
  getPageCopy,
} from '../i18n.js';
import { createVisualDashboardController } from './visual-dashboard.js';
import { createTaxBracketCardController } from './tax-bracket-card.js';
import { createInflationPreviewCardController } from './inflation-preview-card.js';
import { createTaxAllocationPreviewCardController } from './tax-allocation-preview-card.js';
import { createIncomePercentilePreviewCardController } from './income-percentile-preview-card.js';
import { createTaxCliffRadarController } from './tax-cliff-radar-card.js';
import { bindResponsiveChartRedraw } from '../charts/responsive-chart-observer.js';
import {
  buildAuConversionKey,
  convertAuPayPeriodAmount,
  createPayPeriodAnchor,
} from '../pay-period-anchor.js';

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
  const elIncSuperWrap = root.querySelector('[data-el="inc-super-wrap"]');
  const elIncSuper = root.querySelector('[data-el="includesSuper"]');
  const elIncSuperLabel = root.querySelector('[data-el="inc-super-label"]');
  const elMedWrap = root.querySelector('[data-el="medicare-wrap"]');
  const elMedExempt = root.querySelector('[data-el="medicareExempt"]');

  // Advanced Settings elements
  const elControlsCard = root.querySelector('[data-el="controls-card"]');
  const elMobileAdvToggle = root.querySelector('[data-el="mobile-adv-toggle"]');
  const elMobileAdvBadge = root.querySelector('[data-el="mobile-adv-badge"]');
  const elStickyBar = root.querySelector('[data-el="mobile-sticky-bar"]');
  const elStickyJump = root.querySelector('[data-el="sticky-jump"]');
  const elHeroCard = root.querySelector('.hero-card');
  const elAdvDetails = root.querySelector('[data-el="adv-details"]');
  const elAdvToggle = root.querySelector('[data-el="adv-toggle"]');
  const elAdvPanel = root.querySelector('[data-el="adv-panel"]');
  const elAdvActiveBadge = root.querySelector('[data-el="adv-active-badge"]');
  const elAdvSwitches = root.querySelector('[data-el="adv-switches"]');
  const elHelpWrap = root.querySelector('[data-el="help-wrap"]');
  const elHasHelp = root.querySelector('[data-el="hasHelpDebt"]');
  const elPrivateCoverWrap = root.querySelector('[data-el="private-cover-wrap"]');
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
  const taxCard = createTaxBracketCardController(root);
  const inflationCard = createInflationPreviewCardController(root);
  const taxAllocCard = createTaxAllocationPreviewCardController(root);
  const incomePctCard = createIncomePercentilePreviewCardController(root);
  const radarCard = createTaxCliffRadarController(root);

  const dashboard = createVisualDashboardController(root);
  const payPeriodAnchor = createPayPeriodAnchor();

  function getAuAnchorFactors() {
    return {
      hoursPerWeek: Math.max(1, Number(elHours?.value) || 38),
      casualLoading: Boolean(elCasual?.checked),
      includesSuper: Boolean(elIncSuper?.checked),
    };
  }

  function syncAnchorFromInput() {
    if (!elAmount) return;
    payPeriodAnchor.set(
      mode,
      parseFormattedNumber(elAmount.value),
      buildAuConversionKey(getAuAnchorFactors())
    );
  }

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
    const prevMode = mode;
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
        mode === 'hourly'
          ? useTranslations(currentLang).t('calculator.advUnitHour')
          : useTranslations(currentLang).t('calculator.advUnitYear');
    }
    if (!preserveAmount && elAmount) {
      const factors = getAuAnchorFactors();
      const nextAmount = payPeriodAnchor.resolveSwitch({
        fromMode: prevMode,
        toMode: mode,
        currentAmount: parseFormattedNumber(elAmount.value),
        conversionKey: buildAuConversionKey(factors),
        convert: ({ fromMode, toMode, amount }) =>
          convertAuPayPeriodAmount({
            fromMode,
            toMode,
            amount,
            hoursPerWeek: factors.hoursPerWeek,
            casualLoading: factors.casualLoading,
          }),
      });
      setFormattedInputValue(elAmount, nextAmount);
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
      elAmountUnit.textContent = mode === 'hourly' ? labels.advUnitHour : labels.advUnitYear;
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

    root.querySelectorAll('[data-i18n-res]').forEach((el) => {
      const key = el.getAttribute('data-i18n-res');
      const txt = key ? labels[key] : '';
      if (!txt) return;
      const m = String(txt).match(/^(.*?)\s*([（(][^）)]+[）)]|\b417\/462\b)\s*$/);
      if (m) {
        el.innerHTML = `<span class="res-main">${m[1]}</span><span class="res-sub"> ${m[2]}</span>`;
      } else {
        el.innerHTML = `<span class="res-main">${txt}</span>`;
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
    renderRecentSalaryChips(elRecentRow, mode, (val) => {
      clearTimeout(recordTimer);
      hasUserEdited = false;
      if (elAmount) {
        setFormattedInputValue(elAmount, val);
        syncAnchorFromInput();
      }
      update();
    });
  }

  function commitRecent(targetMode, rawVal) {
    if (commitRecentSalary(targetMode, rawVal) && targetMode === mode) {
      renderRecent();
    }
  }

  function flushPendingRecord(targetMode = mode) {
    clearTimeout(recordTimer);
    if (!hasUserEdited) return;
    hasUserEdited = false;
    if (elAmount) commitRecent(targetMode, elAmount.value);
  }

  function update() {
    const table = getTaxTable(financialYear);
    const hasPrivateCover = elPrivateCover ? elPrivateCover.checked : true;
    const noSuperGuarantee = Boolean(elNoSuper?.checked);
    const maximiseConcessionalSuper = Boolean(elMaxConcessional?.checked);

    const applicable = getAuCapabilities({
      residency,
      fy: financialYear,
      medicareExemption: Boolean(elMedExempt?.checked),
      noSuperGuarantee,
      inputMode: mode,
    });

    // All UI controls governed strictly by `applicable` capability flags
    if (elHourlyFields) elHourlyFields.style.display = applicable.casualLoading ? '' : 'none';
    if (elCasualWrap) elCasualWrap.style.display = applicable.casualLoading ? '' : 'none';
    if (elMedWrap) elMedWrap.style.display = applicable.medicareExemptionToggle ? '' : 'none';
    if (elHelpWrap) elHelpWrap.style.display = applicable.hecsHelp ? '' : 'none';
    if (elPrivateCoverWrap) elPrivateCoverWrap.style.display = applicable.mls ? '' : 'none';
    if (elAdvSwitches) {
      elAdvSwitches.style.display = applicable.hecsHelp || applicable.mls ? '' : 'none';
    }

    // MLS sub-panel & exempt note visibility
    if (elMlsPanel && elMlsExemptNote) {
      if (applicable.mls && !hasPrivateCover) {
        elMlsPanel.style.display = '';
        elMlsExemptNote.style.display = 'none';
      } else {
        elMlsPanel.style.display = 'none';
        elMlsExemptNote.style.display = 'none';
      }
    }

    // Standard $1,000 deduction shortcut: governed strictly by applicable.standardDeduction1000
    if (elStdDeductionBtn) {
      elStdDeductionBtn.style.display = applicable.standardDeduction1000 ? '' : 'none';
    }

    // Lock Incl. Super toggle and Custom Super Rate input when ABN / No SG is active
    const disableSgControls = !applicable.superSG;
    if (elIncSuperWrap) {
      elIncSuperWrap.classList.toggle('is-disabled', disableSgControls);
    }
    if (elIncSuper) {
      elIncSuper.disabled = disableSgControls;
    }
    if (elCustomSuperWrap) {
      elCustomSuperWrap.classList.toggle('is-disabled', disableSgControls);
    }
    if (elCustomSuper) {
      elCustomSuper.disabled = disableSgControls;
    }

    // Parse optional custom super rate (%)
    let customSuperRate;
    if (applicable.superSG && elCustomSuper && elCustomSuper.value.trim() !== '') {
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
    let advActiveCount = 0;
    if (res.applicable.hecsHelp && calcInput.hasHelpDebt) advActiveCount++;
    if (res.applicable.mls && !calcInput.hasPrivateHospitalCover) advActiveCount++;
    if (res.annual.salarySacrifice > 0 || maximiseConcessionalSuper) advActiveCount++;
    if (res.flags.noSuperGuarantee || res.flags.customSuperRateApplied) advActiveCount++;
    if (res.annual.deductions > 0) advActiveCount++;

    if (elAdvActiveBadge) {
      if (advActiveCount > 0) {
        elAdvActiveBadge.textContent = String(advActiveCount);
        elAdvActiveBadge.style.display = '';
      } else {
        elAdvActiveBadge.style.display = 'none';
      }
    }

    if (elMobileAdvBadge) {
      let mobileCount = advActiveCount;
      if (calcInput.includesSuper) mobileCount++;
      if (res.applicable.medicareExemptionToggle && calcInput.medicareExempt) mobileCount++;
      if (mode === 'hourly' && calcInput.casual) mobileCount++;
      if (mobileCount > 0) {
        elMobileAdvBadge.textContent = String(mobileCount);
        elMobileAdvBadge.style.display = '';
      } else {
        elMobileAdvBadge.style.display = 'none';
      }
    }

    syncYearLabels(financialYear, res.flags.superRateUsed);

    // Salary sacrifice live tax savings hint (income tax saved + net saved after 15% super tax)
    if (elSacrificeHint) {
      const savings = res.salarySacrificeSavings || getSalarySacrificeSavings(calcInput, res);
      if (savings && savings.salarySacrifice > 0) {
        const { t } = useTranslations(currentLang);
        elSacrificeHint.textContent =
          savings.netTaxSaved !== undefined
            ? t('calculator.sacrificeNetHint', {
                incomeTaxSaved: formatAud(savings.incomeTaxSaved),
                netTaxSaved: formatAud(savings.netTaxSaved),
              })
            : formatSacrificeHint(currentLang, savings.incomeTaxSaved);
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
    setOut('sticky-net-yr', formatAud(res.annual.netPay));
    const stickyPerMonth = useTranslations(currentLang).t('calculator.stickyPerMonth');
    setOut('sticky-net-mo', `(${formatAud(res.monthly.netPay)} ${stickyPerMonth})`);
    setOut('hero-fn', formatAud(res.fortnightly.netPay));
    setOut('hero-wk', formatAud(res.weekly.netPay));
    setOut('eff-rate', res.effectiveTaxRate + '%');

    const gross = res.annual.gross;
    const barSegs = [
      { key: 'net', amount: Math.max(0, res.annual.netPay || 0) },
      { key: 'tax', amount: Math.max(0, res.annual.incomeTax || 0) },
      {
        key: 'med',
        amount: Math.max(
          0,
          (res.annual.medicareLevy || 0) + (res.annual.medicareLevySurcharge || 0)
        ),
      },
      { key: 'sac', amount: Math.max(0, res.annual.salarySacrifice || 0) },
      { key: 'help', amount: Math.max(0, res.annual.helpRepayment || 0) },
    ];
    const barTotal = barSegs.reduce((sum, s) => sum + s.amount, 0);
    const hasBarFill = gross > 0 && barTotal > 0;
    const barFillEl = root.querySelector('[data-out="bar-fill"]');
    if (barFillEl) {
      barFillEl.style.display = hasBarFill ? '' : 'none';
      barFillEl.style.width = hasBarFill ? '100%' : '0%';
    }

    for (const seg of barSegs) {
      const barEl = root.querySelector(`[data-out="bar-${seg.key}"]`);
      const legEl = root.querySelector(`[data-legend="${seg.key}"]`);
      const show = hasBarFill && seg.amount > 0;
      const pct = barTotal > 0 ? (seg.amount / barTotal) * 100 : 0;
      if (barEl) {
        barEl.style.display = show ? '' : 'none';
        barEl.style.flexGrow = show ? pct.toFixed(4) : '0';
      }
      if (legEl) {
        legEl.style.display = show ? '' : 'none';
      }
      setOut(`pct-${seg.key}`, show ? pct.toFixed(1) + '%' : '0.0%');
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

    // Tax Cliff Radar: MLS cliff, next marginal bracket & Super concessional sweet spot
    radarCard.update({
      lang: currentLang,
      calcInput,
      res,
    });

    // Layer 2: Visual Dashboard (Donut + Superannuation Cap Band)
    dashboard.update({
      lang: currentLang,
      financialYear,
      residency,
      res,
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
      syncAnchorFromInput();
      update();
      clearTimeout(recordTimer);
      const currentMode = mode;
      recordTimer = setTimeout(() => {
        flushPendingRecord(currentMode);
      }, 1200);
    });

    elAmount.addEventListener('change', () => {
      syncAnchorFromInput();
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
    const setAdvOpen = (nextOpen) => {
      elAdvDetails.classList.toggle('is-open', nextOpen);
      elControlsCard?.classList.toggle('is-mobile-adv-open', nextOpen);
      elBento?.classList.toggle('is-adv-open', nextOpen);
      elAdvToggle.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      elMobileAdvToggle?.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      if (elAdvPanel) {
        elAdvPanel.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
      }
    };
    elAdvToggle.addEventListener('click', () => {
      setAdvOpen(!elAdvDetails.classList.contains('is-open'));
    });
    elMobileAdvToggle?.addEventListener('click', () => {
      setAdvOpen(!elAdvDetails.classList.contains('is-open'));
    });
  }

  // Mobile-only Sticky Live Result Bar (< 768px): show ONLY when scrolled past page h1
  // (or actively editing a control input) AND the main hero result card is still below the viewport
  if (elStickyBar && elHeroCard) {
    elStickyJump?.addEventListener('click', () => {
      elHeroCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const stickyMq = window.matchMedia('(max-width: 767px)');
    const elHeading = document.querySelector('main h1');
    let heroObserver = null;
    let isEditingInput = false;
    let rafId = 0;

    const evaluateSticky = () => {
      if (!stickyMq.matches) {
        elStickyBar.classList.remove('is-visible');
        return;
      }
      const topbarH =
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 50;
      const pastHeading = elHeading
        ? elHeading.getBoundingClientRect().bottom <= topbarH + 4
        : window.scrollY > 48;
      const heroRect = elHeroCard.getBoundingClientRect();
      const viewportH = window.innerHeight || document.documentElement.clientHeight;
      const heroBelow = heroRect.top >= viewportH - 24;
      const shouldShow = (pastHeading || isEditingInput) && heroBelow;
      elStickyBar.classList.toggle('is-visible', shouldShow);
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
          elControlsCard &&
            active &&
            elControlsCard.contains(active) &&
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
        elStickyBar.classList.remove('is-visible');
        return;
      }
      heroObserver = new IntersectionObserver(
        () => {
          evaluateSticky();
        },
        { threshold: [0, 0.05] }
      );
      heroObserver.observe(elHeroCard);
      evaluateSticky();
    };

    setupStickyObserver();
    window.addEventListener('scroll', scheduleEvaluate, { passive: true });
    window.addEventListener('resize', scheduleEvaluate, { passive: true });
    elControlsCard?.addEventListener('focusin', onFocusIn);
    elControlsCard?.addEventListener('focusout', onFocusOut);
    stickyMq.addEventListener('change', setupStickyObserver);
    document.addEventListener(
      'astro:before-swap',
      () => {
        if (heroObserver) {
          heroObserver.disconnect();
          heroObserver = null;
        }
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        window.removeEventListener('scroll', scheduleEvaluate);
        window.removeEventListener('resize', scheduleEvaluate);
        elControlsCard?.removeEventListener('focusin', onFocusIn);
        elControlsCard?.removeEventListener('focusout', onFocusOut);
        stickyMq.removeEventListener('change', setupStickyObserver);
      },
      { once: true }
    );
  }

  if (elStdDeductionBtn && elDeductions) {
    elStdDeductionBtn.addEventListener('click', () => {
      const currentVal = parseFormattedNumber(elDeductions.value);
      setFormattedInputValue(elDeductions, Math.max(1000, currentVal));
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

  [elHours, elCasual, elIncSuper].filter(Boolean).forEach((el) => {
    el.addEventListener('input', () => {
      payPeriodAnchor.clear();
      update();
    });
    el.addEventListener('change', () => {
      payPeriodAnchor.clear();
      update();
    });
  });

  [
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
  syncAnchorFromInput();
  renderRecent();
  update();

  bindResponsiveChartRedraw(
    [
      root.querySelector('[data-tax-card]'),
      root.querySelector('[data-inflation-card]'),
      root.querySelector('[data-tax-alloc-card]'),
      root.querySelector('[data-income-pct-card]'),
    ],
    () => update()
  );
}

export function initSalaryCalculators() {
  document.querySelectorAll('[data-calc-root]').forEach(initSingleCalculator);
}
