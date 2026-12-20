// src/lib/tw/tw-calculator-ui.js
// Cloned 1:1 from src/lib/calculator-ui/controller.js for Taiwan (/tw):
// Manages inputs, recent salary history chips, Advanced Settings spring drawer,
// Breakdown panel, Layer 2 Visual Dashboard, and Layer 3 Bento cards.

import {
  DEFAULT_TW_TAX_YEAR,
  SUPPORTED_TW_TAX_YEARS,
  TW_RESIDENCY_CAPABILITIES,
  calculateTwSalary,
  formatTwd,
  getTwTaxTable,
  normalizeTwTaxYear,
  resolveNhiSchedule,
} from './tw-tax.js';
import {
  DEFAULT_TW_MONTHLY_SALARY,
  formatTwRatePct,
  normalizeTwResidency,
} from './tw-insights.js';
import { formatTwYearLabel, getTwCalcLabels } from './tw-i18n.js';
import { localizePath, normalizeLocale, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';
import {
  attachCurrencyInputFormatting,
  parseFormattedNumber,
  setFormattedInputValue,
} from '../format-number-input.js';
import { commitTwRecentSalary, renderTwRecentSalaryChips } from './tw-recent-salaries.js';
import { createTwVisualDashboardController } from './tw-visual-dashboard.js';
import { createTwTaxBracketCardController } from './tw-tax-bracket-card.js';
import {
  updateTwIncomePercentilePreviewCard,
  updateTwInflationPreviewCard,
  updateTwTaxAllocationPreviewCard,
} from '../tw-ui/tw-bento-previews.js';
import { bindResponsiveChartRedraw } from '../charts/responsive-chart-observer.js';

function initSingleTwCalculator(root) {
  if (root.dataset.twCalcInitialized === 'true') return;
  root.dataset.twCalcInitialized = 'true';

  let currentLang = normalizeLocale(root.getAttribute('data-lang'));
  let year = normalizeTwTaxYear(root.getAttribute('data-year') || DEFAULT_TW_TAX_YEAR);
  let mode = root.getAttribute('data-mode') === 'annual' ? 'annual' : 'monthly';
  let residency = normalizeTwResidency(root.getAttribute('data-residency') || 'resident');
  let voluntaryRate = 0;
  let nhiDependents = 0;
  let userTouchedIncludeEi = false;
  let userTouchedLpEligible = false;
  let hasUserEdited = false;
  let recordTimer = null;

  const elYearInput = root.querySelector('[data-el="taxYear"]');
  const elYearDropdown = root.querySelector('[data-pg-dropdown="taxYear"]');
  const elYearTrigger = elYearDropdown?.querySelector('[data-pg-trigger]');
  const elYearTriggerText = elYearDropdown?.querySelector('[data-pg-text]');
  const elYearMenu = elYearDropdown?.querySelector('[data-pg-menu]');

  const elResGroup = root.querySelector('[data-el="residency-group"]');
  const elModeSeg = root.querySelector('[data-el="mode-seg"]');
  const elAmount = root.querySelector('[data-el="amount"]');
  const elAmountLabel = root.querySelector('[data-el="amount-label"]');
  const elAmountUnit = root.querySelector('[data-el="amount-unit"]');
  const elRecentRow = root.querySelector('[data-el="recent-row"]');
  const elGuaranteedMonths = root.querySelector('[data-el="guaranteedMonths"]');
  const elExtraBonus = root.querySelector('[data-el="extraBonus"]');

  // Advanced Settings Drawer
  const elAdvDetails = root.querySelector('[data-el="adv-details"]');
  const elAdvToggle = root.querySelector('[data-el="adv-toggle"]');
  const elAdvPanel = root.querySelector('[data-el="adv-panel"]');
  const elAdvActiveBadge = root.querySelector('[data-el="adv-active-badge"]');
  const elVolWrap = root.querySelector('[data-el="vol-pension-wrap"]');
  const elVolHint = root.querySelector('[data-el="vol-tax-hint"]');
  const elDepGroup = root.querySelector('[data-el="dep-group"]');
  const elIncludeEi = root.querySelector('[data-el="includeEi"]');
  const elLpEligible = root.querySelector('[data-el="lpEligible"]');
  const elExtraDeductionsWrap = root.querySelector('[data-el="extra-deductions-wrap"]');
  const elExtraDeductions = root.querySelector('[data-el="extraDeductions"]');

  // Output dynamic elements
  const elStickyBar = root.querySelector('[data-el="mobile-sticky-bar"]');
  const elStickyJump = root.querySelector('[data-el="sticky-jump"]');
  const elHeroCard = root.querySelector('.hero-card');
  const elHeroNet = root.querySelector('[data-tw-out="hero-net"]');
  const elBarFill = root.querySelector('[data-tw-out="bar-fill"]');
  const elBarNet = root.querySelector('[data-tw-out="bar-net"]');
  const elBarTax = root.querySelector('[data-tw-out="bar-tax"]');
  const elBarIns = root.querySelector('[data-tw-out="bar-ins"]');
  const elBarPen = root.querySelector('[data-tw-out="bar-pen"]');
  const elLegendPen = root.querySelector('[data-tw-legend="pen"]');
  const elRowVol = root.querySelector('[data-tw-row="vol"]');
  const elRowSuppNhi = root.querySelector('[data-tw-row="supp-nhi"]');
  const elTiersCta = root.querySelector('[data-tw-out="tiers-cta"]');
  const elTaxCard = root.querySelector('[data-tw-tax-card]');
  const elInsightsGrid = root.querySelector('[data-tw-insights-grid]');

  attachCurrencyInputFormatting(elAmount);
  attachCurrencyInputFormatting(elExtraBonus);
  attachCurrencyInputFormatting(elExtraDeductions);

  const taxCard = createTwTaxBracketCardController(root);

  const dashboard = createTwVisualDashboardController(root, {
    onSliderInput(annualVal) {
      if (mode !== 'annual') {
        switchMode('annual', { preserveAmount: true, silent: true });
      }
      if (elAmount) {
        setFormattedInputValue(elAmount, annualVal);
      }
      update({ isSliderDragging: true });
    },
    onSliderCommit(annualVal) {
      if (annualVal > 0) {
        commitRecent('annual', annualVal);
      }
      update({ isSliderDragging: false });
    },
  });

  const setOut = (key, val) => {
    const node = root.querySelector(`[data-tw-out="${key}"]`);
    if (node) node.textContent = val;
  };

  function flashHeroFigure() {
    if (!elHeroNet) return;
    elHeroNet.classList.remove('is-fy-flash');
    void elHeroNet.offsetWidth;
    elHeroNet.classList.add('is-fy-flash');
  }

  function renderRecent() {
    renderTwRecentSalaryChips(elRecentRow, mode, (val) => {
      clearTimeout(recordTimer);
      hasUserEdited = false;
      if (elAmount) setFormattedInputValue(elAmount, val);
      update();
    });
  }

  function commitRecent(targetMode, rawVal) {
    if (commitTwRecentSalary(targetMode, rawVal) && targetMode === mode) {
      renderRecent();
    }
  }

  function flushPendingRecord(targetMode = mode) {
    clearTimeout(recordTimer);
    if (!hasUserEdited) return;
    hasUserEdited = false;
    if (elAmount) commitRecent(targetMode, elAmount.value);
  }

  function syncYearDropdownLabels() {
    if (!elYearMenu) return;
    elYearMenu.querySelectorAll('[data-pg-option]').forEach((btn) => {
      const val = btn.getAttribute('data-pg-option');
      if (!val) return;
      const label = formatTwYearLabel(val, currentLang);
      const span = btn.querySelector('span');
      if (span) span.textContent = label;
      const isMatch = val === year;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      if (isMatch && elYearTriggerText) elYearTriggerText.textContent = label;
    });
    if (elYearInput) elYearInput.value = year;
  }

  function setYearDropdownOpen(open) {
    if (!elYearDropdown || !elYearTrigger) return;
    elYearDropdown.classList.toggle('is-open', open);
    elYearTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function syncResidencyUi() {
    root.setAttribute('data-residency', residency);
    if (elResGroup) {
      elResGroup.setAttribute('data-active-index', residency === 'nonResident' ? '1' : '0');
      elResGroup.querySelectorAll('[data-res]').forEach((btn) => {
        const active = btn.getAttribute('data-res') === residency;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }
  }

  function switchMode(nextMode, { preserveAmount = false, silent = false } = {}) {
    if (nextMode === mode) return;
    if (!silent) flushPendingRecord(mode);
    mode = nextMode;
    root.setAttribute('data-mode', mode);
    if (elModeSeg) {
      elModeSeg.setAttribute('data-active-index', mode === 'annual' ? '1' : '0');
      elModeSeg.querySelectorAll('[data-mode]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-mode') === mode);
      });
    }

    const labels = getTwCalcLabels(currentLang);
    if (elAmountLabel) {
      elAmountLabel.textContent = mode === 'annual' ? labels.amountAnnual : labels.amountMonthly;
    }
    if (elAmountUnit) {
      elAmountUnit.textContent = mode === 'annual' ? labels.unitYear : labels.unitMonth;
    }

    if (!preserveAmount && elAmount) {
      const gm = Math.max(1, Number(elGuaranteedMonths?.value) || 12);
      const currentNum = parseFormattedNumber(elAmount.value);
      if (mode === 'annual' && currentNum > 0 && currentNum < 300000) {
        setFormattedInputValue(elAmount, Math.round(currentNum * gm));
      } else if (mode === 'monthly' && currentNum >= 300000) {
        setFormattedInputValue(elAmount, Math.round(currentNum / gm));
      }
    }

    renderRecent();
    if (!silent) update();
  }

  function syncVoluntaryUi() {
    root.querySelectorAll('[data-vol-rate]').forEach((btn) => {
      const val = Number(btn.getAttribute('data-vol-rate'));
      btn.classList.toggle('active', val === voluntaryRate);
    });
    setOut('vol-rate-label', `${voluntaryRate}%`);
  }

  function syncDependentsUi() {
    if (!elDepGroup) return;
    elDepGroup.setAttribute('data-active-index', String(nhiDependents));
    elDepGroup.querySelectorAll('[data-dep]').forEach((btn) => {
      const val = Number(btn.getAttribute('data-dep'));
      btn.classList.toggle('active', val === nhiDependents);
    });
  }

  function applyLanguage(nextLang) {
    currentLang = normalizeLocale(nextLang);
    root.setAttribute('data-lang', currentLang);
    const labels = getTwCalcLabels(currentLang);

    document.title = formatToolPageTitle('tw', labels.heading, currentLang);
    const headingEl = document.querySelector('[data-tw-page-heading]');
    if (headingEl) headingEl.textContent = labels.heading;

    root.querySelectorAll('[data-tw-i18n]').forEach((el) => {
      const key = el.getAttribute('data-tw-i18n');
      if (key && labels[key] !== undefined) {
        el.textContent = labels[key];
      }
    });

    root.querySelectorAll('[data-tw-i18n-res]').forEach((el) => {
      const key = el.getAttribute('data-tw-i18n-res');
      const txt = key ? labels[key] : '';
      if (!txt) return;
      const m = String(txt).match(/^(.*?)\s*([（(][^）)]+[）)])\s*$/);
      if (m) {
        el.innerHTML = `<span class="res-main">${m[1]}</span><span class="res-sub"> ${m[2]}</span>`;
      } else {
        el.innerHTML = `<span class="res-main">${txt}</span>`;
      }
    });

    if (elAmountLabel) {
      elAmountLabel.textContent = mode === 'annual' ? labels.amountAnnual : labels.amountMonthly;
    }
    if (elAmountUnit) {
      elAmountUnit.textContent = mode === 'annual' ? labels.unitYear : labels.unitMonth;
    }

    syncYearDropdownLabels();
    update();
  }

  function update({ isSliderDragging = false } = {}) {
    const labels = getTwCalcLabels(currentLang);
    const rawAmount = parseFormattedNumber(elAmount?.value);
    const guaranteedMonths = Math.max(1, Number(elGuaranteedMonths?.value) || 12);
    const extraBonus = parseFormattedNumber(elExtraBonus?.value);
    const includeEmploymentInsurance = elIncludeEi ? elIncludeEi.checked : true;
    const laborPensionEligible = elLpEligible ? elLpEligible.checked : true;
    const extraDeductions = parseFormattedNumber(elExtraDeductions?.value);

    const res = calculateTwSalary({
      year,
      inputMode: mode,
      monthlySalary: mode === 'monthly' ? rawAmount : undefined,
      annualSalary: mode === 'annual' ? rawAmount : undefined,
      guaranteedMonths,
      extraBonus,
      residency,
      includeEmploymentInsurance,
      laborPensionEligible,
      voluntaryPensionRate: voluntaryRate,
      nhiDependents,
      extraDeductions,
    });

    const app = res.applicable;

    // Strictly gate UI controls via `res.applicable` (Single Source of Truth)
    if (elVolWrap) {
      elVolWrap.classList.toggle('is-disabled', !app.laborPension);
      elVolWrap.style.display = app.laborPension ? '' : 'none';
    }
    if (elExtraDeductionsWrap) {
      elExtraDeductionsWrap.classList.toggle('is-disabled', !app.exemptionsAndDeductions);
      elExtraDeductionsWrap.style.display = app.exemptionsAndDeductions ? '' : 'none';
    }

    // Active non-default advanced settings badge count
    if (elAdvActiveBadge) {
      let activeCount = 0;
      if (app.laborPension && voluntaryRate > 0) activeCount++;
      if (nhiDependents > 0) activeCount++;
      if (app.includeEmploymentInsurance !== (res.residency !== 'nonResident')) activeCount++;
      if (app.laborPension !== TW_RESIDENCY_CAPABILITIES[res.residency].defaultLaborPensionEligible) {
        activeCount++;
      }
      if (app.exemptionsAndDeductions && extraDeductions > 0) activeCount++;
      if (activeCount > 0) {
        elAdvActiveBadge.textContent = String(activeCount);
        elAdvActiveBadge.style.display = '';
      } else {
        elAdvActiveBadge.style.display = 'none';
      }
    }

    // Live voluntary pension tax saving hint (only when applicable.voluntaryPensionTaxSaving)
    if (elVolHint) {
      if (app.voluntaryPensionTaxSaving && voluntaryRate > 0 && res.voluntaryPensionTaxSaving > 0) {
        elVolHint.textContent = labels.advVolTaxSaved.replace(
          '{amount}',
          formatTwd(res.voluntaryPensionTaxSaving)
        );
        elVolHint.style.display = '';
      } else {
        elVolHint.style.display = 'none';
      }
    }

    // Layer 1: Hero & Split bar
    setOut('hero-net', formatTwd(res.annual.netPay));
    setOut('sticky-net-yr', formatTwd(res.annual.netPay));
    const stickyPerMonth = useTranslations(currentLang).t('calculator.stickyPerMonth');
    setOut('sticky-net-mo', `(${formatTwd(res.monthly.netPay)} ${stickyPerMonth})`);
    setOut('hero-monthly', formatTwd(res.monthly.netPay));
    setOut('eff-rate', `${res.effectiveTaxRate}%`);
    setOut('marginal-rate', `${formatTwRatePct(res.marginalTaxRate)}%`);

    const gross = res.annual.gross;
    if (gross > 0) {
      const pNet = Math.max(0, (res.annual.netPay / gross) * 100);
      const pTax = Math.max(0, (res.annual.incomeTax / gross) * 100);
      const pIns = Math.max(0, ((res.annual.laborInsurance + res.annual.totalNhi) / gross) * 100);
      const pPen = Math.max(0, (res.annual.voluntaryPension / gross) * 100);
      const hasBarFill = pNet + pTax + pIns + pPen > 0;
      if (elBarFill) {
        elBarFill.style.display = hasBarFill ? '' : 'none';
        elBarFill.style.width = hasBarFill ? '100%' : '0%';
      }
      if (elBarNet) {
        elBarNet.style.display = pNet > 0 ? '' : 'none';
        elBarNet.style.flexGrow = pNet > 0 ? pNet.toFixed(4) : '0';
      }
      if (elBarTax) {
        elBarTax.style.display = pTax > 0 ? '' : 'none';
        elBarTax.style.flexGrow = pTax > 0 ? pTax.toFixed(4) : '0';
      }
      if (elBarIns) {
        elBarIns.style.display = pIns > 0 ? '' : 'none';
        elBarIns.style.flexGrow = pIns > 0 ? pIns.toFixed(4) : '0';
      }
      if (elBarPen) {
        elBarPen.style.display = pPen > 0 ? '' : 'none';
        elBarPen.style.flexGrow = pPen > 0 ? pPen.toFixed(4) : '0';
      }
      if (elLegendPen) elLegendPen.style.display = pPen > 0 ? '' : 'none';
      setOut('pct-net', `${pNet.toFixed(1)}%`);
      setOut('pct-tax', `${pTax.toFixed(1)}%`);
      setOut('pct-ins', `${pIns.toFixed(1)}%`);
      setOut('pct-pen', `${pPen.toFixed(1)}%`);
    } else {
      if (elBarFill) {
        elBarFill.style.display = 'none';
        elBarFill.style.width = '0%';
      }
      if (elBarNet) {
        elBarNet.style.display = 'none';
        elBarNet.style.flexGrow = '0';
      }
      if (elBarTax) {
        elBarTax.style.display = 'none';
        elBarTax.style.flexGrow = '0';
      }
      if (elBarIns) {
        elBarIns.style.display = 'none';
        elBarIns.style.flexGrow = '0';
      }
      if (elBarPen) {
        elBarPen.style.display = 'none';
        elBarPen.style.flexGrow = '0';
      }
      if (elLegendPen) elLegendPen.style.display = 'none';
      setOut('pct-net', '0%');
      setOut('pct-tax', '0%');
      setOut('pct-ins', '0%');
      setOut('pct-pen', '0%');
    }

    // Breakdown table rows
    if (elRowVol) elRowVol.style.display = res.annual.voluntaryPension > 0 ? '' : 'none';
    if (elRowSuppNhi) elRowSuppNhi.style.display = res.annual.supplementaryNhi > 0 ? '' : 'none';

    setOut('gross-y', formatTwd(res.annual.gross));
    setOut('gross-m', formatTwd(res.monthly.gross));
    setOut('vol-y', `-${formatTwd(res.annual.voluntaryPension)}`);
    setOut('vol-m', `-${formatTwd(res.monthly.voluntaryPension)}`);
    setOut('li-y', `-${formatTwd(res.annual.laborInsurance)}`);
    setOut('li-m', `-${formatTwd(res.monthly.laborInsurance)}`);
    setOut('nhi-y', `-${formatTwd(res.annual.nhi)}`);
    setOut('nhi-m', `-${formatTwd(res.monthly.nhi)}`);
    setOut('supp-y', `-${formatTwd(res.annual.supplementaryNhi)}`);
    setOut('tax-y', `-${formatTwd(res.annual.incomeTax)}`);
    setOut('tax-m', `-${formatTwd(res.monthly.incomeTax)}`);
    setOut('net-y', formatTwd(res.annual.netPay));
    setOut('net-m', formatTwd(res.monthly.netPay));
    setOut('emp-lp-y', formatTwd(res.annual.employerPension));
    setOut('emp-lp-m', formatTwd(res.monthly.employerPension));
    setOut('emp-ins-y', formatTwd(res.annual.employerLaborInsurance + res.annual.employerNhi));
    setOut('emp-ins-m', formatTwd(res.monthly.employerLaborInsurance + res.monthly.employerNhi));
    setOut('emp-tot-y', formatTwd(res.annual.employerTotalCost));
    setOut('emp-tot-m', formatTwd(res.monthly.employerTotalCost));

    // Layer 2: Visual Dashboard (Slider + Donut + Labor Pension Cap Band)
    dashboard.update({
      res,
      sliderValue: res.annual.gross,
      isSliderDragging,
    });

    // Layer 3 Card 1: Marginal Tax Brackets Step Chart (gated by applicable.progressiveTaxBrackets)
    if (elTaxCard) {
      elTaxCard.style.display = app.progressiveTaxBrackets ? '' : 'none';
    }
    if (elInsightsGrid) {
      elInsightsGrid.classList.toggle('is-single-col', !app.progressiveTaxBrackets);
    }
    if (app.progressiveTaxBrackets) {
      taxCard.update({
        lang: currentLang,
        year,
        residency: res.residency,
        annualGross: res.annual.gross,
        extraDeductions: app.exemptionsAndDeductions ? extraDeductions : 0,
        voluntaryPensionExclusion: app.voluntaryPensionTaxSaving
          ? res.tax.voluntaryPensionExclusion || 0
          : 0,
      });
    }

    // Layer 3 Card 2: Insured Wage Tiers Card
    const table = getTwTaxTable(year);
    const nhiSched = resolveNhiSchedule(table).schedule;
    const liMax =
      table.laborInsurance.maxInsuredSalary ??
      table.laborInsurance.tiers[table.laborInsurance.tiers.length - 1]?.insuredSalary ??
      0;
    const nhiMax =
      nhiSched.maxInsuredAmount ??
      nhiSched.tiers[nhiSched.tiers.length - 1]?.insuredAmount ??
      0;
    const lpMax =
      table.laborPension.maxMonthlyInsuredWage ??
      table.laborPension.maxInsuredWage ??
      table.laborPension.tiers[table.laborPension.tiers.length - 1]?.insuredWage ??
      0;

    const liAmt = res.tiers.laborInsurance.insuredSalary || 0;
    const nhiAmt = res.tiers.nhi.insuredAmount || 0;
    const lpAmt = res.tiers.laborPension.insuredWage || 0;

    setOut('tier-li-val', formatTwd(liAmt));
    setOut('tier-li-cap', `/ ${formatTwd(liMax)}`);
    setOut('tier-nhi-val', formatTwd(nhiAmt));
    setOut('tier-nhi-cap', `/ ${formatTwd(nhiMax)}`);
    setOut('tier-lp-val', formatTwd(lpAmt));
    setOut('tier-lp-cap', `/ ${formatTwd(lpMax)}`);

    const liBar = root.querySelector('[data-tw-out="tier-li-bar"]');
    const nhiBar = root.querySelector('[data-tw-out="tier-nhi-bar"]');
    const lpBar = root.querySelector('[data-tw-out="tier-lp-bar"]');
    if (liBar) liBar.style.width = `${(liMax > 0 ? Math.min(100, (liAmt / liMax) * 100) : 0).toFixed(1)}%`;
    if (nhiBar) nhiBar.style.width = `${(nhiMax > 0 ? Math.min(100, (nhiAmt / nhiMax) * 100) : 0).toFixed(1)}%`;
    if (lpBar) lpBar.style.width = `${(lpMax > 0 ? Math.min(100, (lpAmt / lpMax) * 100) : 0).toFixed(1)}%`;

    const roundedGross = Math.round(Math.max(0, res.annual.gross || 0));
    const taxRatesParams = {
      ...(roundedGross > 0 ? { salary: roundedGross } : {}),
      year,
      residency,
    };
    const taxRatesHref = localizePath('/tw/tax-rates', currentLang, taxRatesParams);
    if (elTiersCta) {
      elTiersCta.setAttribute('href', `${taxRatesHref}#tw-rules-heading`);
    }

    // Update the 3 Taiwan Bento preview cards (Inflation, Tax Allocation, Income Percentile)
    updateTwInflationPreviewCard(root, {
      annualSalary: res.annual.gross,
      lang: currentLang,
    });
    updateTwTaxAllocationPreviewCard(root, {
      annualSalary: res.annual.gross,
      incomeTax: res.annual.incomeTax,
      year,
      residency,
      lang: currentLang,
    });
    updateTwIncomePercentilePreviewCard(root, {
      annualSalary: res.annual.gross,
      lang: currentLang,
    });

    // Keep sidebar tool links synced with current salary / year / residency
    const navTaxRates = document.querySelector('[data-nav-tool="tax-rates"]');
    if (navTaxRates) {
      navTaxRates.setAttribute('href', taxRatesHref);
    }
    const navInflation = document.querySelector('[data-nav-tool="inflation"]');
    if (navInflation) {
      navInflation.setAttribute(
        'href',
        localizePath('/tw/inflation', currentLang, roundedGross > 0 ? { salary: roundedGross } : null)
      );
    }
    const navTaxAlloc = document.querySelector('[data-nav-tool="tax-allocation"]');
    if (navTaxAlloc) {
      navTaxAlloc.setAttribute(
        'href',
        localizePath('/tw/tax-allocation', currentLang, taxRatesParams)
      );
    }
    const navIncomePct = document.querySelector('[data-nav-tool="income-percentile"]');
    if (navIncomePct) {
      navIncomePct.setAttribute(
        'href',
        localizePath('/tw/income-percentile', currentLang, {
          ...(roundedGross > 0 ? { salary: roundedGross } : {}),
          basis: 'all',
        })
      );
    }

    // Sync BaseLayout footer text
    const { t } = useTranslations(currentLang);
    document.querySelectorAll('[data-fy-footer]').forEach((el) => {
      el.textContent = t('footers.twSalary');
    });
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const yrParam = params.get('year');
      if (yrParam && SUPPORTED_TW_TAX_YEARS.includes(normalizeTwTaxYear(yrParam))) {
        year = normalizeTwTaxYear(yrParam);
        root.setAttribute('data-year', year);
        syncYearDropdownLabels();
      }

      const resParam = params.get('residency');
      if (resParam) {
        residency = normalizeTwResidency(resParam);
        if (elIncludeEi && !userTouchedIncludeEi) {
          elIncludeEi.checked = residency !== 'nonResident';
        }
        if (elLpEligible && !userTouchedLpEligible) {
          elLpEligible.checked = TW_RESIDENCY_CAPABILITIES[residency].defaultLaborPensionEligible;
        }
        syncResidencyUi();
      }

      const modeParam = params.get('mode');
      const salaryParam = params.get('salary');
      if (modeParam === 'annual' || modeParam === 'monthly') {
        switchMode(modeParam, { preserveAmount: true, silent: true });
      }
      if (salaryParam !== null && salaryParam.trim() !== '') {
        const parsed = Number(salaryParam);
        if (Number.isFinite(parsed) && parsed >= 0 && elAmount) {
          // If coming from /tw/tax-rates (annual salary >= 250k and no explicit mode), switch to annual
          if (!modeParam && parsed >= 250000 && mode !== 'annual') {
            switchMode('annual', { preserveAmount: true, silent: true });
          }
          setFormattedInputValue(elAmount, Math.round(parsed));
        }
      }
    } catch {
      // Ignore malformed query params
    }
  }

  // Event bindings
  if (elYearTrigger && elYearMenu) {
    elYearTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setYearDropdownOpen(!elYearDropdown.classList.contains('is-open'));
    });
    elYearMenu.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pg-option]');
      if (!btn) return;
      const nextYr = btn.getAttribute('data-pg-option');
      setYearDropdownOpen(false);
      if (nextYr && nextYr !== year) {
        year = normalizeTwTaxYear(nextYr);
        root.setAttribute('data-year', year);
        syncYearDropdownLabels();
        flashHeroFigure();
        update();
      }
      elYearTrigger.focus();
    });
    document.addEventListener('click', (e) => {
      if (elYearDropdown?.classList.contains('is-open') && !elYearDropdown.contains(e.target)) {
        setYearDropdownOpen(false);
      }
    });
  }

  elResGroup?.querySelectorAll('[data-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextRes = btn.getAttribute('data-res');
      if (!nextRes || nextRes === residency) return;
      residency = normalizeTwResidency(nextRes);
      if (elIncludeEi && !userTouchedIncludeEi) {
        elIncludeEi.checked = residency !== 'nonResident';
      }
      if (elLpEligible && !userTouchedLpEligible) {
        elLpEligible.checked = TW_RESIDENCY_CAPABILITIES[residency].defaultLaborPensionEligible;
      }
      syncResidencyUi();
      update();
    });
  });

  elModeSeg?.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.getAttribute('data-mode');
      if (nextMode) switchMode(nextMode);
    });
  });

  if (elAmount) {
    elAmount.addEventListener('input', () => {
      hasUserEdited = true;
      clearTimeout(recordTimer);
      recordTimer = setTimeout(() => flushPendingRecord(mode), 1200);
      update();
    });
    elAmount.addEventListener('change', () => {
      flushPendingRecord(mode);
      update();
    });
    elAmount.addEventListener('blur', () => flushPendingRecord(mode));
    elAmount.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') flushPendingRecord(mode);
    });
  }

  elGuaranteedMonths?.addEventListener('input', () => update());
  elExtraBonus?.addEventListener('input', () => update());
  elExtraDeductions?.addEventListener('input', () => update());
  elIncludeEi?.addEventListener('change', () => {
    userTouchedIncludeEi = true;
    update();
  });
  elLpEligible?.addEventListener('change', () => {
    userTouchedLpEligible = true;
    update();
  });

  root.querySelectorAll('[data-vol-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-vol-rate'));
      if (!Number.isFinite(val) || val === voluntaryRate) return;
      voluntaryRate = val;
      syncVoluntaryUi();
      update();
    });
  });

  elDepGroup?.querySelectorAll('[data-dep]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-dep'));
      if (!Number.isFinite(val) || val === nhiDependents) return;
      nhiDependents = val;
      syncDependentsUi();
      update();
    });
  });

  // Advanced Settings smooth drawer toggle
  if (elAdvToggle && elAdvDetails && elAdvPanel) {
    elAdvToggle.addEventListener('click', () => {
      const nextOpen = !elAdvDetails.classList.contains('is-open');
      elAdvDetails.classList.toggle('is-open', nextOpen);
      elAdvToggle.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      elAdvPanel.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
      const bento = root.querySelector('.calc-bento');
      bento?.classList.toggle('is-adv-open', nextOpen);
    });
  }

  window.addEventListener('paygauge:langchange', (e) => {
    if (e?.detail?.lang) {
      applyLanguage(e.detail.lang);
    }
  });

  if (elStickyBar && elHeroCard) {
    elStickyJump?.addEventListener('click', () => {
      elHeroCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const stickyMq = window.matchMedia('(max-width: 767px)');
    const elHeading = document.querySelector('main h1');
    const elControlsCard = root.querySelector('[data-el="controls-card"]');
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

  applyUrlParams();
  if (elAmount && elAmount.value.trim() === '') {
    setFormattedInputValue(elAmount, DEFAULT_TW_MONTHLY_SALARY);
  }
  renderRecent();
  update();

  bindResponsiveChartRedraw(
    [
      root.querySelector('[data-tw-tax-card]'),
      root.querySelector('[data-tw-inflation-card]'),
      root.querySelector('[data-tw-tax-alloc-card]'),
      root.querySelector('[data-tw-income-pct-card]'),
    ],
    () => update()
  );
}

export function initTwSalaryCalculators() {
  document.querySelectorAll('[data-tw-calc-root]').forEach(initSingleTwCalculator);
}
