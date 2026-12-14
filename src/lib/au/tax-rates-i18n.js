// src/lib/au/tax-rates-i18n.js
// Bilingual (EN / zh-TW) UI copy and plain-language formatters for the
// standalone Australian Tax Rates & Formulas page (/au/tax-rates).

import { formatAud } from '../au-tax.js';

export function formatFyDisplay(fy) {
  return String(fy || '').replace('-', '–');
}

export function formatSignedAud(n) {
  const rounded = Math.round(Number.isFinite(n) ? n : 0);
  if (rounded === 0) return '$0';
  return `${rounded > 0 ? '+' : '-'}${formatAud(Math.abs(rounded))}`;
}

export function formatBracketRange(lang, threshold, limit) {
  const isZh = lang === 'zh-TW';
  const start = threshold === 0 ? '$0' : formatAud(threshold + 1);
  if (limit === null) {
    return isZh ? `${start} 以上` : `${start} and over`;
  }
  return `${start} – ${formatAud(limit)}`;
}

export function formatBracketFormula(lang, { threshold, rate, ratePct, base }) {
  const isZh = lang === 'zh-TW';
  if (rate === 0) {
    return isZh ? '免稅（$0）' : 'Nil';
  }
  if (isZh) {
    if (base > 0) {
      return `${formatAud(base)} + 超過 ${formatAud(threshold)} 部分 × ${ratePct}%`;
    }
    if (threshold > 0) {
      return `超過 ${formatAud(threshold)} 部分 × ${ratePct}%`;
    }
    return `每 $1 課 ${ratePct}%`;
  }

  if (base > 0) {
    return `${formatAud(base)} + ${ratePct}¢ for each $1 over ${formatAud(threshold)}`;
  }
  if (threshold > 0) {
    return `${ratePct}¢ for each $1 over ${formatAud(threshold)}`;
  }
  return `${ratePct}¢ for each $1`;
}

export function getTaxRatesLabels(lang) {
  const isZh = lang === 'zh-TW';
  return isZh
    ? {
        pageTitle: '澳洲歷年稅率與計算公式（2020–21 至 2026–27） | PayGauge',
        heading: '歷年稅率',
        metaDescription:
          '完整收錄 ATO 2020–21 至 2026–27 澳洲個人所得稅級距、居民／打工度假／非居民邊際稅率階梯圖、Stage 3 稅改對照、Medicare Levy、MLS、LITO、Super 與 HECS-HELP 門檻。',

        // Controls
        fyLabel: '財務年度',
        residencyLabel: '稅務身分',
        optResident: '稅務居民',
        optWhm: '打工度假 417/462',
        optNonRes: '非居民',
        salaryLabel: '年薪快速試算落點',
        salaryHint: '輸入稅前年薪即時標示稅階與稅額',

        // Hero KPI
        heroKicker: '目前邊際稅率',
        statEffective: '有效所得稅率',
        statIncomeTax: '年度所得稅',
        statTakeHome: '預估年實領',
        perYear: '/ 年',
        inclMedicarePrefix: '含健保稅',
        litoAppliedPrefix: '已折抵 LITO',
        medicareExemptShort: '免徵健保稅',
        medicareIncludedShort: '含 2% 健保稅',

        // SVG Step Chart
        chartTitle: '邊際稅率階梯圖與有效稅率曲線',
        chartLegendMarginal: '邊際稅率',
        chartLegendEffective: '有效所得稅率',
        chartMarkerLabel: '目前年薪',
        chartMarginalShort: '邊際',
        chartEffectiveShort: '有效',
        sliderLabel: '微調年薪',
        sliderHint: '拖動滑桿即時預覽整頁數字變化',

        // Brackets Table
        tableTitle: '個人所得稅級距與累進速算公式',
        colRange: '應稅所得區間',
        colRate: '邊際稅率',
        colFormula: '累進速算公式',
        colTaxHere: '本級距稅額',
        badgeCurrent: '目前落點',
        rowTotalGrossTax: '級距加總所得稅',
        rowLitoOffset: '低收入稅收抵免（LITO）',
        rowNetIncomeTax: '應納所得稅淨額',
        whmProvisionalNote:
          '註：ATO 尚未獨立更新 2026–27 打工度假簽證（WHM）稅率表，目前依官方 2025–26 稅率暫列。',

        // Rules Grid
        rulesTitle: '附加稅、抵免與法定門檻總覽',
        ruleMedicareTitle: 'Medicare Levy 健保稅',
        ruleMlsTitle: 'MLS 醫保附加費',
        ruleLitoTitle: 'LITO 低收入抵免',
        ruleSuperTitle: 'Super 退休金與上限',
        ruleHelpTitle: 'HECS-HELP 學貸門檻',
        ruleStdDedTitle: '2026–27 標準扣除額',

        // Historical Reform Comparison
        reformTitle: '歷年稅改實領對照（2020–21 至 2026–27）',
        reformSubPrefix: '以同一稅前年薪比較各財年所得稅與實領變化',
        highlightStage3Label: 'Stage 2 → Stage 3（2023–24 → 2024–25）',
        highlight2627Label: 'Stage 3 → 2026–27 減稅（2025–26 → 2026–27）',
        colFy: '財年',
        colRegime: '稅制階段',
        colMarginal: '邊際稅率',
        colIncomeTax: '所得稅',
        colMedicare: '健保稅',
        colTakeHome: '稅後實領',
        colDiff2324: '較 2023–24 實領',
        colSuper: '雇主 Super',
        regimeFy2627Cut: '2026–27 減稅',
        regimeStage3: 'Stage 3',
        regimePreStage3: 'Stage 2',
        baselineTag: '基準年',

        // Footer Source & CTA
        sourceHeading: '官方資料來源與適用財年',
        sourceLead: '所有稅率、抵免與門檻均取自澳洲稅務局（Australian Taxation Office, ATO）公開文件，涵蓋 2020–21 至 2026–27 財務年度。',
        sourceActiveFyLabel: '目前檢視財年',
        ctaBackTitle: '想加入時薪、薪資犧牲、HECS-HELP 或 MLS 細算？',
        ctaBackButton: '回到薪資總覽',
      }
    : {
        pageTitle: 'Australia Tax Rates & Formulas (2020–21 to 2026–27) | PayGauge',
        heading: 'Tax Rates',
        metaDescription:
          'Official ATO Australian income tax brackets (2020–21 to 2026–27) for residents, working holiday makers, and non-residents, plus Stage 3 comparisons, Medicare Levy, MLS, LITO, Super caps, and HECS-HELP thresholds.',

        // Controls
        fyLabel: 'Financial year',
        residencyLabel: 'Tax status',
        optResident: 'Resident',
        optWhm: 'WHM 417/462',
        optNonRes: 'Non-resident',
        salaryLabel: 'Quick salary check',
        salaryHint: 'Enter annual gross to plot your exact bracket & rate',

        // Hero KPI
        heroKicker: 'Marginal Tax Rate',
        statEffective: 'Effective tax rate',
        statIncomeTax: 'Income tax',
        statTakeHome: 'Est. take-home',
        perYear: '/ yr',
        inclMedicarePrefix: 'Incl. Medicare',
        litoAppliedPrefix: 'After LITO',
        medicareExemptShort: 'No Medicare levy',
        medicareIncludedShort: 'Incl. 2% Medicare',

        // SVG Step Chart
        chartTitle: 'Marginal Tax Brackets vs. Effective Rate',
        chartLegendMarginal: 'Marginal rate',
        chartLegendEffective: 'Effective income tax',
        chartMarkerLabel: 'Your salary',
        chartMarginalShort: 'Marginal',
        chartEffectiveShort: 'Effective',
        sliderLabel: 'Adjust salary',
        sliderHint: 'Drag to preview annual changes live',

        // Brackets Table
        tableTitle: 'Income Tax Brackets & Formula Schedule',
        colRange: 'Taxable income',
        colRate: 'Marginal rate',
        colFormula: 'Tax formula',
        colTaxHere: 'Tax in bracket',
        badgeCurrent: 'Current',
        rowTotalGrossTax: 'Total bracket tax',
        rowLitoOffset: 'Low Income Tax Offset (LITO)',
        rowNetIncomeTax: 'Net income tax',
        whmProvisionalNote:
          'Note: ATO has not published a separate 2026–27 WHM schedule yet; official 2025–26 WHM rates are applied provisionally.',

        // Rules Grid
        rulesTitle: 'Levies, Offsets & Statutory Thresholds',
        ruleMedicareTitle: 'Medicare Levy',
        ruleMlsTitle: 'Medicare Levy Surcharge',
        ruleLitoTitle: 'Low Income Tax Offset',
        ruleSuperTitle: 'Superannuation & Caps',
        ruleHelpTitle: 'HECS-HELP Threshold',
        ruleStdDedTitle: '2026–27 Standard Deduction',

        // Historical Reform Comparison
        reformTitle: 'Historical Tax Reform Comparison (2020–21 to 2026–27)',
        reformSubPrefix: 'Same annual salary compared across recent ATO financial years',
        highlightStage3Label: 'Stage 2 → Stage 3 (2023–24 → 2024–25)',
        highlight2627Label: 'Stage 3 → 2026–27 Tax Cuts (2025–26 → 2026–27)',
        colFy: 'Tax year',
        colRegime: 'Regime',
        colMarginal: 'Marginal',
        colIncomeTax: 'Income tax',
        colMedicare: 'Medicare',
        colTakeHome: 'Take-home',
        colDiff2324: 'vs. 2023–24 net',
        colSuper: 'Super (SG)',
        regimeFy2627Cut: '2026–27 Tax Cuts',
        regimeStage3: 'Stage 3',
        regimePreStage3: 'Stage 2',
        baselineTag: 'Baseline',

        // Footer Source & CTA
        sourceHeading: 'Data Source & Applicable Financial Years',
        sourceLead:
          'All brackets, offsets, levies, and thresholds are sourced directly from Australian Taxation Office (ATO) schedules covering FY 2020–21 to FY 2026–27.',
        sourceActiveFyLabel: 'Viewing',
        ctaBackTitle: 'Need hourly rates, salary sacrifice, HECS-HELP, or MLS?',
        ctaBackButton: 'Back to Pay Overview',
      };
}

export function getResidencyDisplayName(lang, residency) {
  const l = getTaxRatesLabels(lang);
  if (residency === 'whm') return l.optWhm;
  if (residency === 'non_resident') return l.optNonRes;
  return l.optResident;
}

/**
 * Format the 6 Levies, Offsets & Thresholds cards dynamically from `getTaxRulesSummary()`.
 */
export function formatRuleCardsCopy(lang, rules) {
  const isZh = lang === 'zh-TW';
  const fyDisp = formatFyDisplay(rules.financialYear);
  const l = getTaxRatesLabels(lang);

  // 1. Medicare Levy
  const m = rules.medicare;
  const medicareHeadline = m.appliesToResidency ? `${m.ratePct}%` : isZh ? '免徵 (0%)' : 'Exempt (0%)';
  let medicareDetail;
  if (!m.appliesToResidency) {
    medicareDetail = isZh
      ? '非居民與打工度假簽證（417/462）免徵 2% 健保稅，僅適用澳洲稅務居民。'
      : 'Foreign residents and working holiday makers are exempt from the 2% Medicare levy (Australian residents only).';
  } else if (m.reduction) {
    const low = formatAud(m.reduction.singleLower);
    const high = formatAud(m.reduction.singleUpper);
    const note = m.reduction.isProvisional
      ? isZh
        ? `（低收入門檻暫援用 ATO ${formatFyDisplay(m.reduction.sourceYear)} 標準）`
        : ` (thresholds provisional from FY ${formatFyDisplay(m.reduction.sourceYear)})`
      : isZh
        ? `（長者 SAPTO 起點 ${formatAud(m.reduction.saptoLower)}）`
        : ` (SAPTO lower: ${formatAud(m.reduction.saptoLower)})`;
    medicareDetail = isZh
      ? `單身應稅所得 ${low} 以下免繳；${low}–${high} 按超出部分 ${m.reduction.phaseInRatePct}% 遞增減免，高於 ${high} 全額課 2%${note}。`
      : `Singles under ${low} pay $0; ${low}–${high} phases in at ${m.reduction.phaseInRatePct}% over ${low}; full 2% above ${high}${note}.`;
  } else {
    medicareDetail = isZh
      ? `澳洲稅務居民基本稅率為應稅所得 ${m.ratePct}%（適用 ${fyDisp} 財年），低收入納稅人依年度 ATO 公告適用減免。`
      : `Standard ${m.ratePct}% of taxable income for Australian residents in FY ${fyDisp}, with annual ATO low-income reductions.`;
  }

  // 2. MLS
  const mls = rules.mls;
  const mlsHeadline = `${formatAud(mls.singleBaseMax)}+`;
  const mlsDetail = isZh
    ? `無私人住院保險時課徵 ${mls.ratesPct.tier1}% / ${mls.ratesPct.tier2}% / ${mls.ratesPct.tier3}%：單身超過 ${formatAud(mls.singleBaseMax)}（高階 ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}）、家庭超過 ${formatAud(mls.familyBaseMax)}（第二名子女起每增 1 人 +${formatAud(mls.childIncrement)}）。`
    : `Without private hospital cover, ${mls.ratesPct.tier1}% / ${mls.ratesPct.tier2}% / ${mls.ratesPct.tier3}% applies above ${formatAud(mls.singleBaseMax)} (single; tiers ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}) or ${formatAud(mls.familyBaseMax)} (family, +${formatAud(mls.childIncrement)} per child after the first).`;

  // 3. LITO
  const lito = rules.lito;
  const litoHeadline = lito.appliesToResidency
    ? isZh
      ? `最高 ${formatAud(lito.maxOffset)}`
      : `Up to ${formatAud(lito.maxOffset)}`
    : isZh
      ? '不適用'
      : 'N/A';
  let litoDetail;
  if (!lito.appliesToResidency) {
    litoDetail = isZh
      ? 'LITO 僅限澳洲稅務居民享有，非居民與打工度假簽證不適用。'
      : 'LITO is available only to Australian tax residents (not WHM or non-residents).';
  } else {
    const activeExtra =
      lito.currentOffset > 0
        ? isZh
          ? `目前年薪可折抵 ${formatAud(lito.currentOffset)}。`
          : ` Applies ${formatAud(lito.currentOffset)} at entered salary.`
        : '';
    litoDetail = isZh
      ? `應稅所得 ${formatAud(lito.fullThreshold)} 以下享全額 ${formatAud(lito.maxOffset)}，${formatAud(lito.fullThreshold + 1)}–${formatAud(lito.midThreshold)} 每元遞減 5¢，至 ${formatAud(lito.maxIncome)} 歸零；僅可折抵所得稅、不可退現。${activeExtra}`
      : `Full ${formatAud(lito.maxOffset)} up to ${formatAud(lito.fullThreshold)}; tapers 5¢/$1 to ${formatAud(lito.midThreshold)}, then 1.5¢/$1 to $0 at ${formatAud(lito.maxIncome)}. Non-refundable (income tax only).${activeExtra}`;
  }

  // 4. Superannuation
  const sup = rules.superannuation;
  const superHeadline = `${sup.ratePct}% SG`;
  const capText = formatAud(sup.concessionalCap);
  let mcbNote = '';
  if (sup.mcbPeriod === 'annual') {
    mcbNote = isZh
      ? `，最高提撥基數上限（MCB）${formatAud(sup.mcbAmount)} / 年`
      : `, with a ${formatAud(sup.mcbAmount)}/yr max contribution base (MCB)`;
  } else if (sup.mcbPeriod === 'quarterly') {
    mcbNote = isZh
      ? `，最高提撥基數（MCB）${formatAud(sup.mcbAmount)} / 季（年等值 ${formatAud(sup.mcbAnnualEquivalent)}）`
      : `, with a ${formatAud(sup.mcbAmount)}/qtr MCB (${formatAud(sup.mcbAnnualEquivalent)}/yr)`;
  }
  const superDetail = isZh
    ? `${fyDisp} 雇主法定最低提撥 ${sup.ratePct}%；年度稅前優惠提撥上限（Concessional Cap）為 ${capText}${mcbNote}。`
    : `Statutory employer Super Guarantee is ${sup.ratePct}% in FY ${fyDisp}; annual concessional cap is ${capText}${mcbNote}.`;

  // 5. HECS-HELP
  const help = rules.help;
  const helpHeadline = `${formatAud(help.minRepaymentStart)}+`;
  const helpDetail =
    help.system === 'marginal'
      ? isZh
        ? `還款所得超過 ${formatAud(help.nilMax)} 起徵（2025–26 起採邊際制消除跨階懸崖：起徵段超出部分 ${help.firstPaidRatePct}%，達 ${formatAud(help.topMin)} 以上按總額 ${help.topRatePct}%）。`
        : `Starts above ${formatAud(help.nilMax)} under the marginal system (2025–26+, removing bracket cliffs): ${help.firstPaidRatePct}% over threshold, switching to ${help.topRatePct}% of total at ${formatAud(help.topMin)}+.`
      : isZh
        ? `還款所得達 ${formatAud(help.minRepaymentStart)} 起徵（${fyDisp} 採全額計徵制，依區間按總還款所得課徵 ${help.firstPaidRatePct}%–${help.topRatePct}%）。`
        : `Starts at ${formatAud(help.minRepaymentStart)} under the FY ${fyDisp} total-income schedule (${help.firstPaidRatePct}%–${help.topRatePct}% levied on total repayment income across ${help.tiersCount - 1} paid bands).`;

  // 6. 2026-27 Standard Work Deduction ($1,000)
  const sd = rules.standardDeduction;
  const stdHeadline = formatAud(sd.amount);
  const stdExtra = sd.isActiveForSelection
    ? sd.estimatedTaxSaved > 0
      ? isZh
        ? `目前年薪套用可省稅約 ${formatAud(sd.estimatedTaxSaved)} / 年。`
        : ` Saves approx. ${formatAud(sd.estimatedTaxSaved)}/yr at this salary.`
      : ''
    : isZh
      ? '僅適用於 2026–27 財年澳洲稅務居民。'
      : ' Applies to FY 2026–27 Australian tax residents only.';
  const stdDetail = isZh
    ? `2026–27 財年起，澳洲稅務居民可直接申報 $1,000 工作費用標準扣除額（免附收據）；實際支出較高者仍可憑證列舉。${stdExtra}`
    : `From FY 2026–27, Australian tax residents may claim an instant $1,000 work-related standard deduction without receipts (or substantiate higher actual expenses).${stdExtra}`;

  return [
    {
      id: 'medicare',
      title: l.ruleMedicareTitle,
      headline: medicareHeadline,
      detail: medicareDetail,
      accent: m.appliesToResidency ? 'default' : 'muted',
    },
    {
      id: 'mls',
      title: l.ruleMlsTitle,
      headline: mlsHeadline,
      detail: mlsDetail,
      accent: 'default',
    },
    {
      id: 'lito',
      title: l.ruleLitoTitle,
      headline: litoHeadline,
      detail: litoDetail,
      accent: lito.appliesToResidency && lito.currentOffset > 0 ? 'accent' : 'default',
    },
    {
      id: 'super',
      title: l.ruleSuperTitle,
      headline: superHeadline,
      detail: superDetail,
      accent: 'super',
    },
    {
      id: 'help',
      title: l.ruleHelpTitle,
      headline: helpHeadline,
      detail: helpDetail,
      accent: 'default',
    },
    {
      id: 'std-deduction',
      title: l.ruleStdDedTitle,
      headline: stdHeadline,
      detail: stdDetail,
      accent: sd.isActiveForSelection ? 'accent' : 'muted',
    },
  ];
}

export function getRegimeLabel(lang, regimeKey) {
  const l = getTaxRatesLabels(lang);
  if (regimeKey === 'fy2627Cut') return l.regimeFy2627Cut;
  if (regimeKey === 'stage3') return l.regimeStage3;
  return l.regimePreStage3;
}
