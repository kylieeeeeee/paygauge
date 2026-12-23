// src/lib/hk-ui/hk-tax-rates-charts.js
// Pure snapshot, SVG dual-curve step chart geometry, statutory rules cards,
// and historical milestone table builders for /hk/tax-rates.
// Runs identically during Astro SSR and live client updates.

import {
  DEFAULT_HK_TAX_YEAR,
  FIRST_HK_CALC_YEAR,
  HK_HISTORICAL_TAX_YEARS,
  HK_MPF_PHASES,
  getHkTaxYearSchedule,
  normalizeHkTaxYear,
  parseHkTaxYearStart,
} from '../hk/hk-tax-rates.js';
import {
  calculateHkSalary,
  findStandardRateSwitchPoint,
  normalizeHkEmploymentMode,
} from '../hk/hk-tax.js';
import {
  DEFAULT_HK_TAX_RATES_SALARY,
  formatHkCompactCurrency,
  formatHkRatePct,
  formatHkdWhole,
  getHkTaxRatesLabels,
} from './hk-tax-rates-i18n.js';
import { getHkCalcLabels } from './hk-i18n.js';

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function buildRoundedStepPath(pts, radius = 4) {
  if (pts.length < 2) return '';
  const cmds = [`M ${pts[0][0]} ${pts[0][1]}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const len1 = Math.hypot(dx1, dy1);
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len2 = Math.hypot(dx2, dy2);
    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 0.25) {
      cmds.push(`L ${curr[0]} ${curr[1]}`);
      continue;
    }
    const sx = round2(curr[0] - (dx1 / len1) * r);
    const sy = round2(curr[1] - (dy1 / len1) * r);
    const ex = round2(curr[0] + (dx2 / len2) * r);
    const ey = round2(curr[1] + (dy2 / len2) * r);
    cmds.push(`L ${sx} ${sy} Q ${curr[0]} ${curr[1]} ${ex} ${ey}`);
  }
  const last = pts[pts.length - 1];
  cmds.push(`L ${last[0]} ${last[1]}`);
  return cmds.join(' ');
}

function ceilToNiceHistoricalAxis(val) {
  if (val <= 200000) return Math.ceil(val / 20000) * 20000;
  if (val <= 500000) return Math.ceil(val / 40000) * 40000;
  if (val <= 2000000) return Math.ceil(val / 100000) * 100000;
  return Math.ceil(val / 400000) * 400000;
}

/**
 * Return 4 quick-preset salary chips for the given HK tax year.
 * - 1989/90–2026/27: fixed modern presets ($240k / $360k / $600k / $1.2M).
 * - 1947/48–1988/89: dynamically scaled to the year's Schedule 2 top bracket and crossover.
 */
export function getHkTaxRatesQuickPresets(taxYear = DEFAULT_HK_TAX_YEAR) {
  const cleanYear = normalizeHkTaxYear(taxYear);
  const schedule = getHkTaxYearSchedule(cleanYear);
  if (schedule.hasAllowances) {
    return [
      { value: 240000, label: '$240k' },
      { value: 360000, label: '$360k' },
      { value: 600000, label: '$600k' },
      { value: 1200000, label: '$1.2M' },
    ];
  }
  const topBracket = schedule.progressiveBrackets[schedule.progressiveBrackets.length - 1];
  const topMin = topBracket ? topBracket.min : 45000;
  const crossover = findStandardRateSwitchPoint(0, schedule) ?? topMin;
  const roundTo5k = (v) => Math.max(5000, Math.round(v / 5000) * 5000);
  const raw = [
    roundTo5k(topMin * 0.25),
    roundTo5k(topMin * 0.55),
    roundTo5k(topMin * 0.9),
    Math.max(roundTo5k(crossover * 1.25), roundTo5k(topMin * 1.3)),
  ];
  for (let i = 1; i < raw.length; i++) {
    if (raw[i] <= raw[i - 1]) raw[i] = raw[i - 1] + 5000;
  }
  return raw.map((value) => ({
    value,
    label: formatHkCompactCurrency(value),
  }));
}

export function getHkTaxRatesYearOptions() {
  return [...HK_HISTORICAL_TAX_YEARS].reverse().map((y) => ({
    value: y,
    label: y,
  }));
}

/**
 * Compute full snapshot for a given HK tax year, salary, and employment mode.
 */
export function getHkTaxRatesSnapshot({
  salary = DEFAULT_HK_TAX_RATES_SALARY,
  taxYear = DEFAULT_HK_TAX_YEAR,
  employmentMode = 'hkEmployment',
} = {}) {
  const cleanYear = normalizeHkTaxYear(taxYear);
  const startYear = parseHkTaxYearStart(cleanYear);
  const cleanMode = normalizeHkEmploymentMode(employmentMode);
  const cleanSalary = Math.max(0, Number(salary) || 0);
  const schedule = getHkTaxYearSchedule(cleanYear);

  let calc = null;
  let marginalRate = 0;
  let effectiveTaxRate = 0;
  let annualTax = 0;
  let annualTakeHome = cleanSalary;
  let usedStandardRate = false;
  let activeBracketIndex = -1;
  let netChargeableIncome = 0;
  let netIncome = cleanSalary;
  let switchPointNetIncome = null;

  if (startYear >= FIRST_HK_CALC_YEAR) {
    calc = calculateHkSalary({
      annualSalary: cleanSalary,
      inputMode: 'annual',
      taxYear: cleanYear,
      employmentMode: cleanMode,
      mpfExempt: cleanMode === 'nonHkEmployment',
    });
    marginalRate = calc.tax.marginalTaxRate;
    effectiveTaxRate = calc.tax.effectiveTaxRate;
    annualTax = calc.annual.salariesTax;
    annualTakeHome = calc.annual.netPay;
    usedStandardRate = calc.tax.usedStandardRate;
    activeBracketIndex = calc.tax.progressiveBracketIndex;
    netChargeableIncome = calc.tax.netChargeableIncome;
    netIncome = calc.tax.netIncome;
    switchPointNetIncome = findStandardRateSwitchPoint(calc.allowances.total, schedule);
  } else {
    // Pre-1989/90 historical Schedule 1 & 2 display (no Schedule 4 codified allowances)
    let rem = cleanSalary;
    let progTax = 0;
    let progIdx = -1;
    let progRate = 0;
    for (let i = 0; i < schedule.progressiveBrackets.length; i++) {
      const b = schedule.progressiveBrackets[i];
      if (rem <= 0) break;
      const chunk = b.width === null ? rem : Math.min(rem, b.width);
      progTax += chunk * b.rate;
      progIdx = i;
      progRate = b.rate;
      rem -= chunk;
    }
    const stdTax = Math.floor(cleanSalary * schedule.standardRate.rate);
    const useStd = cleanSalary > 0 && stdTax < Math.floor(progTax);
    annualTax = cleanSalary > 0 ? (useStd ? stdTax : Math.floor(progTax)) : 0;
    annualTakeHome = Math.max(0, cleanSalary - annualTax);
    usedStandardRate = useStd;
    marginalRate = cleanSalary > 0 ? (useStd ? schedule.standardRate.rate : progRate) : 0;
    effectiveTaxRate = cleanSalary > 0 ? (annualTax / cleanSalary) * 100 : 0;
    activeBracketIndex = useStd ? -1 : progIdx;
    netChargeableIncome = cleanSalary;
    netIncome = cleanSalary;
    switchPointNetIncome = findStandardRateSwitchPoint(0, schedule);
  }

  let runningBase = 0;
  const bracketRows = schedule.progressiveBrackets.map((b, idx) => {
    const baseTax = runningBase;
    if (b.width !== null) {
      runningBase += Math.round(b.width * b.rate);
    }
    return {
      index: idx,
      min: b.min,
      max: b.max,
      width: b.width,
      rate: b.rate,
      ratePct: formatHkRatePct(b.rate),
      baseTax,
      isCurrent: !usedStandardRate && cleanSalary > 0 && idx === activeBracketIndex,
    };
  });

  return {
    salary: cleanSalary,
    taxYear: cleanYear,
    startYear,
    employmentMode: cleanMode,
    schedule,
    calc,
    applicable: calc ? calc.applicable : null,
    marginalRate,
    marginalPct: formatHkRatePct(marginalRate),
    effectiveTaxRate,
    annualTax,
    annualTakeHome,
    usedStandardRate,
    activeBracketIndex,
    netChargeableIncome,
    netIncome,
    switchPointNetIncome,
    bracketRows,
  };
}

/**
 * Build deterministic SVG dual-curve step chart geometry for /hk/tax-rates.
 * Shows:
 * - Stepped Marginal Tax Rate (0% under allowance -> 2%..17% progressive -> 15% standard -> 16% above $5M)
 * - Smooth Effective Salaries Tax Rate curve
 * - User position vertical drop-line + dual dots
 */
export function buildHkTaxRatesStepChartGeometry({
  salary = DEFAULT_HK_TAX_RATES_SALARY,
  taxYear = DEFAULT_HK_TAX_YEAR,
  employmentMode = 'hkEmployment',
  compact = false,
} = {}) {
  const snapshot = getHkTaxRatesSnapshot({ salary, taxYear, employmentMode });
  const { schedule, salary: income, startYear } = snapshot;

  const vbW = compact ? 340 : 640;
  const vbH = compact ? 196 : 228;
  const padL = compact ? 36 : 42;
  const padR = compact ? 12 : 18;
  const padT = compact ? 24 : 26;
  const padB = compact ? 28 : 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  // Domain:
  // - 1989/90–2026/27: default $600k (shows full 0% -> 2% -> 6% -> 10% -> 14% -> 17% progression clearly),
  //   expands smoothly if user enters higher salary (e.g. $2M, $5M, $6M to show 15%/16% switch).
  // - 1947/48–1988/89 (pre-Schedule 4): dynamically scaled to top bracket & standard-rate crossover,
  //   expanding smoothly if user enters an amount exceeding 90% of the base range.
  let xMax;
  if (schedule.hasAllowances) {
    const defaultDomain = 600000;
    xMax = defaultDomain;
    if (income >= 5000000) {
      xMax = Math.min(12000000, Math.ceil((income * 1.18) / 500000) * 500000);
    } else if (income >= 1800000) {
      xMax = Math.max(5500000, Math.ceil((income * 1.15) / 500000) * 500000);
    } else if (income >= defaultDomain * 0.9) {
      xMax = Math.ceil((income * 1.2) / 100000) * 100000;
    }
  } else {
    const topBracket = schedule.progressiveBrackets[schedule.progressiveBrackets.length - 1];
    const topBracketThreshold = topBracket ? topBracket.min : 45000;
    const crossover = snapshot.switchPointNetIncome ?? topBracketThreshold;
    const baseMax = ceilToNiceHistoricalAxis(Math.max(crossover * 1.8, topBracketThreshold * 1.8));
    xMax = income > baseMax * 0.9 ? ceilToNiceHistoricalAxis(income * 1.2) : baseMax;
  }

  const maxBracketRate = Math.max(
    ...schedule.progressiveBrackets.map((b) => b.rate),
    schedule.standardRate.tier2Rate ?? schedule.standardRate.rate ?? 0.15
  );
  const yMax = maxBracketRate > 0.22 ? 0.35 : 0.22;

  const xOf = (val) => round2(padL + (Math.min(Math.max(val, 0), xMax) / xMax) * plotW);
  const yOf = (rate) => round2(padT + plotH - (Math.min(Math.max(rate, 0), yMax) / yMax) * plotH);
  const baseY = yOf(0);

  // Build gross-income marginal rate segments
  const basicAllow = schedule.allowances ? schedule.allowances.basic : 0;
  const mpfDedAt = (gross) => {
    if (!schedule.mpf.applicable || employmentMode === 'nonHkEmployment') return 0;
    const m = gross / 12;
    if (m < schedule.mpf.minMonthly) return 0;
    return Math.min(m, schedule.mpf.maxMonthly) * schedule.mpf.rate * schedule.mpf.activeMonthsInYear;
  };
  // Approximate gross offset for bracket boundaries (allowance + typical MPF cap at higher incomes)
  const stdSwitchGross = snapshot.switchPointNetIncome !== null
    ? snapshot.switchPointNetIncome + (schedule.mpf.applicable && employmentMode === 'hkEmployment' ? schedule.mpf.maxAnnualContribution : 0)
    : null;
  const tier2Gross = schedule.standardRate.type === 'twoTiered'
    ? schedule.standardRate.tier1Limit + (schedule.mpf.applicable && employmentMode === 'hkEmployment' ? schedule.mpf.maxAnnualContribution : 0)
    : null;

  const rawSegments = [];
  let cursor = 0;

  if (basicAllow > 0) {
    const zeroEnd = Math.min(xMax, basicAllow + mpfDedAt(basicAllow));
    rawSegments.push({ start: 0, end: zeroEnd, rate: 0, isCurrent: income > 0 && income <= zeroEnd });
    cursor = zeroEnd;
  }

  for (let i = 0; i < schedule.progressiveBrackets.length; i++) {
    const b = schedule.progressiveBrackets[i];
    if (cursor >= xMax) break;
    let segEnd = b.width === null ? xMax : cursor + b.width;
    if (stdSwitchGross !== null && segEnd > stdSwitchGross) {
      segEnd = stdSwitchGross;
    }
    segEnd = Math.min(xMax, segEnd);
    if (segEnd > cursor) {
      rawSegments.push({
        start: cursor,
        end: segEnd,
        rate: b.rate,
        isCurrent: !snapshot.usedStandardRate && income > cursor && (income <= segEnd || (b.width === null && stdSwitchGross === null)),
      });
      cursor = segEnd;
    }
    if (stdSwitchGross !== null && cursor >= stdSwitchGross) break;
  }

  if (stdSwitchGross !== null && cursor < xMax) {
    const stdRate1 = schedule.standardRate.type === 'twoTiered'
      ? schedule.standardRate.tier1Rate
      : schedule.standardRate.rate;
    const tier1End = tier2Gross !== null ? Math.min(xMax, tier2Gross) : xMax;
    if (tier1End > cursor) {
      rawSegments.push({
        start: cursor,
        end: tier1End,
        rate: stdRate1,
        isCurrent: snapshot.usedStandardRate && income > cursor && (tier2Gross === null || income <= tier1End),
      });
      cursor = tier1End;
    }
    if (tier2Gross !== null && cursor < xMax) {
      rawSegments.push({
        start: cursor,
        end: xMax,
        rate: schedule.standardRate.tier2Rate,
        isCurrent: snapshot.usedStandardRate && income > cursor,
      });
    }
  }

  const fullLinePts = [];
  const stepSegments = rawSegments.map((seg, idx) => {
    const x1 = xOf(seg.start);
    const x2 = xOf(seg.end);
    const y = yOf(seg.rate);
    fullLinePts.push([x1, y], [x2, y]);
    return {
      index: idx,
      start: seg.start,
      end: seg.end,
      rate: seg.rate,
      rateLabel: `${formatHkRatePct(seg.rate)}%`,
      x1,
      x2,
      midX: round2((x1 + x2) / 2),
      width: round2(x2 - x1),
      y,
      isCurrent: seg.isCurrent,
    };
  });

  const fullLinePath = buildRoundedStepPath(fullLinePts, 4);
  const fullAreaPath = fullLinePts.length
    ? `${fullLinePath} L ${xOf(xMax)} ${baseY} L ${xOf(0)} ${baseY} Z`
    : '';

  // Sample smooth Effective Tax Rate curve
  const sampleCount = 56;
  const keyIncomes = new Set([0, xMax]);
  for (let i = 1; i < sampleCount; i++) {
    keyIncomes.add(Math.round((xMax * i) / sampleCount));
  }
  for (const seg of rawSegments) {
    if (seg.start > 0 && seg.start < xMax) keyIncomes.add(Math.round(seg.start));
    if (seg.end > 0 && seg.end < xMax) keyIncomes.add(Math.round(seg.end));
  }
  if (income > 0 && income <= xMax) keyIncomes.add(Math.round(income));

  const sortedSamples = [...keyIncomes].sort((a, b) => a - b);
  const effPts = sortedSamples.map((amt) => {
    let effRate = 0;
    if (amt > 0) {
      if (startYear >= FIRST_HK_CALC_YEAR) {
        const sampleRes = calculateHkSalary({
          annualSalary: amt,
          inputMode: 'annual',
          taxYear: snapshot.taxYear,
          employmentMode: snapshot.employmentMode,
          mpfExempt: snapshot.employmentMode === 'nonHkEmployment',
        });
        effRate = sampleRes.annual.salariesTax / amt;
      } else {
        const snap = getHkTaxRatesSnapshot({
          salary: amt,
          taxYear: snapshot.taxYear,
          employmentMode: snapshot.employmentMode,
        });
        effRate = snap.effectiveTaxRate / 100;
      }
    }
    return `${xOf(amt)} ${yOf(effRate)}`;
  });

  const effectiveLinePath = effPts.length
    ? `M ${effPts[0]} ${effPts.slice(1).map((p) => `L ${p}`).join(' ')}`
    : '';

  // Y ticks
  const yTickVals = yMax > 0.25 ? [0, 0.10, 0.20, 0.30] : [0, 0.05, 0.10, 0.15, 0.20];
  const yTicks = yTickVals.map((r) => ({
    rate: r,
    y: yOf(r),
    label: `${Math.round(r * 100)}%`,
  }));

  // X ticks (5 evenly spaced)
  const tickCount = compact ? 4 : 5;
  const xTicks = Array.from({ length: tickCount }, (_, i) => {
    const val = Math.round((xMax * i) / (tickCount - 1));
    return {
      value: val,
      x: xOf(val),
      label: formatHkCompactCurrency(val),
      anchor: i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle',
    };
  });

  const hasUserMarker = income > 0;
  const userX = xOf(income);
  const userMarginalY = yOf(snapshot.marginalRate);
  const userEffectiveX = userX;
  const userEffectiveY = yOf(snapshot.effectiveTaxRate / 100);
  const clipWidth = hasUserMarker ? userX : 0;

  let userLabelAnchor = 'middle';
  let userLabelX = userX;
  if (userX < padL + 74) {
    userLabelAnchor = 'start';
    userLabelX = Math.max(padL + 2, userX);
  } else if (userX > vbW - padR - 74) {
    userLabelAnchor = 'end';
    userLabelX = Math.min(vbW - padR - 2, userX);
  }

  return {
    snapshot,
    vbW,
    vbH,
    padL,
    padR,
    padT,
    padB,
    baseY,
    xMax,
    yMax,
    fullLinePath,
    fullAreaPath,
    effectiveLinePath,
    stepSegments,
    yTicks,
    xTicks,
    hasUserMarker,
    showDropLine: hasUserMarker && userX > padL + 2,
    userX,
    userMarginalY,
    userEffectiveX,
    userEffectiveY,
    clipWidth,
    userLabelX,
    userLabelAnchor,
    userSalaryCompact: formatHkCompactCurrency(income),
  };
}

/**
 * Build statutory allowances, deductions, tax reduction, and MPF rule cards driven by `applicable.*`.
 * Automatically hides inapplicable cards and determines symmetric grid columns (2-col vs 3-col).
 */
export function buildHkTaxRuleCards(lang, snapshot) {
  const l = getHkTaxRatesLabels(lang);
  const { schedule, applicable, taxYear, employmentMode } = snapshot;
  const cards = [];

  if (schedule.hasAllowances && schedule.allowances) {
    const a = schedule.allowances;
    cards.push({
      id: 'basic-allowances',
      title: l.ruleBasicTitle,
      headline: formatHkdWhole(a.basic),
      accent: 'accent',
      detail: l.ruleBasicDetail
        .replace('{basic}', formatHkdWhole(a.basic))
        .replace('{married}', formatHkdWhole(a.married))
        .replace('{singleParent}', formatHkdWhole(a.singleParent)),
    });

    const perChild = a.childPerChild ?? (Array.isArray(a.childSchedule) ? a.childSchedule[0] : 0);
    cards.push({
      id: 'child-allowance',
      title: l.ruleChildTitle,
      headline: formatHkdWhole(perChild),
      accent: 'default',
      detail: a.childNewbornAdditional > 0
        ? l.ruleChildDetail
            .replace('{perChild}', formatHkdWhole(perChild))
            .replace('{cap}', formatHkdWhole(a.childCap))
            .replace('{newborn}', formatHkdWhole(a.childNewbornAdditional))
            .replace('{years}', String(a.childNewbornYears || 1))
        : l.ruleChildDetailNoNewborn.replace('{cap}', formatHkdWhole(a.childCap)),
    });

    cards.push({
      id: 'parent-allowance',
      title: l.ruleParentTitle,
      headline: formatHkdWhole(a.parent60),
      accent: 'default',
      detail: l.ruleParentDetail
        .replace('{p60}', formatHkdWhole(a.parent60))
        .replace('{p60Add}', formatHkdWhole(a.parent60Additional))
        .replace('{p55}', formatHkdWhole(a.parent55))
        .replace('{p55Add}', formatHkdWhole(a.parent55Additional)),
    });
  }

  const d = schedule.deductions;
  const maxDedCap = Math.max(
    d.selfEducation,
    d.homeLoanInterestBasic + d.homeLoanInterestAdditional,
    d.domesticRentBasic + d.domesticRentAdditional,
    d.elderlyResidentialCare,
    d.qdapTvcCombined
  );
  if (maxDedCap > 0) {
    cards.push({
      id: 'concessionary-deductions',
      title: l.ruleDeductionsTitle,
      headline: l.ruleDeductionsHeadline.replace('{maxCap}', formatHkdWhole(maxDedCap)),
      accent: 'default',
      detail: l.ruleDeductionsDetail
        .replace('{selfEd}', d.selfEducation > 0 ? formatHkdWhole(d.selfEducation) : '—')
        .replace(
          '{hli}',
          d.homeLoanInterestBasic > 0
            ? formatHkdWhole(d.homeLoanInterestBasic + d.homeLoanInterestAdditional)
            : '—'
        )
        .replace(
          '{rent}',
          d.domesticRentBasic > 0
            ? formatHkdWhole(d.domesticRentBasic + d.domesticRentAdditional)
            : '—'
        )
        .replace('{qdap}', d.qdapTvcCombined > 0 ? formatHkdWhole(d.qdapTvcCombined) : '—')
        .replace('{vhis}', d.vhisPerInsured > 0 ? formatHkdWhole(d.vhisPerInsured) : '—'),
    });
  }

  // Schedule 43 One-off Tax Reduction (always show for calc years so 2026/27 explicitly states None ($0))
  if (schedule.hasAllowances) {
    const red = schedule.taxReduction;
    if (red && red.applicable && red.cap > 0) {
      cards.push({
        id: 'tax-reduction',
        title: l.ruleReductionTitle,
        headline: formatHkdWhole(red.cap),
        accent: 'accent',
        detail: l.ruleReductionDetailActive
          .replace('{year}', taxYear)
          .replace('{rate}', formatHkRatePct(red.rate))
          .replace('{cap}', formatHkdWhole(red.cap)),
      });
    } else {
      cards.push({
        id: 'tax-reduction',
        title: l.ruleReductionTitle,
        headline: l.ruleReductionHeadlineNone,
        accent: 'muted',
        detail: l.ruleReductionDetailNone.replace('{year}', taxYear),
      });
    }
  }

  // MPFA or Non-HK Employment rule card
  if (employmentMode === 'nonHkEmployment') {
    cards.push({
      id: 'non-hk-rules',
      title: l.ruleNonHkTitle,
      headline: l.ruleNonHkHeadline,
      accent: 'super',
      detail: l.ruleNonHkDetail,
    });
  } else if (schedule.mpf.applicable && (!applicable || applicable.mpfEmployee)) {
    const perMonthSuffix = getHkCalcLabels(lang).stickyPerMonth || '/mo';
    cards.push({
      id: 'mpf-limits',
      title: l.ruleMpfTitle,
      headline: `${formatHkdWhole(schedule.mpf.maxMonthlyContribution)} ${perMonthSuffix}`,
      accent: 'super',
      detail: l.ruleMpfDetail
        .replace('{min}', formatHkdWhole(schedule.mpf.minMonthly))
        .replace('{max}', formatHkdWhole(schedule.mpf.maxMonthly))
        .replace('{sepMin}', formatHkdWhole(schedule.mpf.sep.minYearly))
        .replace('{sepMax}', formatHkdWhole(schedule.mpf.sep.maxYearly)),
    });
  }

  const isTwoCol = cards.length === 2 || cards.length === 4;
  return { cards, isTwoCol };
}

const HISTORICAL_MILESTONE_YEARS = Object.freeze([
  { year: '2026/27', key: 'milestone2026', badge: 'is-fy2627Cut' },
  { year: '2025/26', key: 'milestone2025', badge: '' },
  { year: '2024/25', key: 'milestone2024', badge: 'is-stage3' },
  { year: '2023/24', key: 'milestone2023', badge: '' },
  { year: '2022/23', key: 'milestone2022', badge: '' },
  { year: '2019/20', key: 'milestone2019', badge: '' },
  { year: '2018/19', key: 'milestone2018', badge: 'is-stage3' },
  { year: '2017/18', key: 'milestone2017', badge: '' },
  { year: '2008/09', key: 'milestone2008', badge: '' },
  { year: '2004/05', key: 'milestone2004', badge: '' },
  { year: '2000/01', key: 'milestone2000', badge: '' },
  { year: '1998/99', key: 'milestone1998', badge: '' },
  { year: '1989/90', key: 'milestone1989', badge: '' },
  { year: '1978/79', key: 'milestone1978', badge: '' },
  { year: '1966/67', key: 'milestone1966', badge: '' },
  { year: '1947/48', key: 'milestone1947', badge: '' },
]);

/**
 * Build static, descending historical tax reform comparison table rows (1947/48–2026/27).
 * Always visible in both employment modes (matches AU/TW).
 */
export function buildHkHistoricalComparisonRows({
  salary = DEFAULT_HK_TAX_RATES_SALARY,
  selectedYear = DEFAULT_HK_TAX_YEAR,
  employmentMode = 'hkEmployment',
} = {}) {
  const cleanYear = normalizeHkTaxYear(selectedYear);
  const selectedStart = parseHkTaxYearStart(cleanYear);
  const activeMilestoneYear =
    HISTORICAL_MILESTONE_YEARS.find((item) => parseHkTaxYearStart(item.year) <= selectedStart)?.year ??
    HISTORICAL_MILESTONE_YEARS[HISTORICAL_MILESTONE_YEARS.length - 1].year;
  return HISTORICAL_MILESTONE_YEARS.map((item) => {
    const snap = getHkTaxRatesSnapshot({
      salary,
      taxYear: item.year,
      employmentMode,
    });
    const topProg = snap.schedule.progressiveBrackets[snap.schedule.progressiveBrackets.length - 1];
    const std = snap.schedule.standardRate;
    const stdLabel =
      std.type === 'twoTiered'
        ? `${formatHkRatePct(std.tier1Rate)}% / ${formatHkRatePct(std.tier2Rate)}%`
        : `${formatHkRatePct(std.rate)}%`;
    const red = snap.schedule.taxReduction;
    return {
      taxYear: item.year,
      milestoneKey: item.key,
      badgeClass: item.badge,
      isSelected: item.year === activeMilestoneYear,
      topProgLabel: `${formatHkRatePct(topProg.rate)}%`,
      stdRateLabel: stdLabel,
      basicAllowance: snap.schedule.allowances ? snap.schedule.allowances.basic : null,
      annualTax: snap.annualTax,
      reductionCap: red && red.applicable ? red.cap : 0,
      reductionRate: red && red.applicable ? red.rate : 0,
    };
  });
}

export function getHkMpfHistoricalPhases(lang = 'en') {
  const presentLabel = getHkTaxRatesLabels(lang).mpfPresent || 'Present';
  return [...HK_MPF_PHASES].reverse().map((p) => ({
    ...p,
    label: p.effectiveTo === null ? `${p.effectiveFrom} – ${presentLabel}` : p.label,
  }));
}
