// src/lib/i18n.js
// Shared bilingual (EN / zh-TW) UI copy for PayGauge so SSR and client-side
// language switching stay in sync without reloading the page.

import { formatAud } from './au-tax.js';
import { formatRatePct } from './au-insights.js';

export function getCalculatorLabels(lang, superPct = '12') {
  const isZh = lang === 'zh-TW';
  return isZh
    ? {
        taxYear: '財年',
        annualBtn: '年薪',
        hourlyBtn: '時薪',
        amountAnnual: '稅前年薪',
        amountHourly: '稅前時薪',
        hours: '每週工時',
        hoursHint: '學生簽 24h / 全職 38h',
        casual: '加上 25% Casual 加給',
        incSuper: `金額已含 ${superPct}% Super`,
        residency: '稅務身分',
        optResident: '稅務居民',
        optWhm: '打工度假 417/462',
        optNonRes: '非居民',
        medicareExempt: '免徵健保稅',
        medicareExemptHint: '免 2% 健保稅與 MLS（留學生/485/482）',
        takeHome: '預估年實領',
        perFn: '每兩週',
        perWk: '每週',
        effective: '實際稅率',
        barNet: '實領',
        barTax: '所得稅',
        barMed: '健保稅',
        colItem: '項目',
        colYear: '年',
        colMonth: '月',
        colFortnight: '雙週',
        colWeek: '週',
        rowGross: '稅前薪資',
        rowSacrifice: '稅前薪資犧牲',
        rowTax: '所得稅',
        rowMedicare: '健保稅',
        rowMls: 'MLS 醫保附加費',
        rowHelp: 'HECS-HELP 學貸還款',
        rowNet: '稅後實領',
        rowSuper: `退休金 Super (${superPct}%)`,
        advTitle: '進階設定',
        advHelp: 'HECS-HELP 學貸',
        advPrivateCover: '私人住院保險',
        advMlsType: 'MLS 家庭狀態',
        advSingle: '單身',
        advFamily: '家庭',
        advDependents: '受扶養子女數',
        advMlsExemptVisa: '非居民與打工度假簽證免徵 MLS',
        advMlsExemptMed: '免繳健保稅身分同時免徵 MLS',
        advSacrifice: '稅前薪資犧牲（撥入 Super）',
        advMaxConcessional: '一鍵填滿年度優惠提撥上限',
        advUnitYear: 'AUD / 年',
        advNoSuper: '無雇主強制 Super',
        advNoSuperHint: '自僱 ABN 模式（雇主提撥 $0）',
        advCustomSuper: '自訂 Super 比例',
        advDeductions: '年度可扣抵支出',
        advStdDeduction: '套用 $1,000 標準扣除額',
        // Sticky bar
        stickyEdit: '編輯',
        stickyPerYear: '/ 年',
        stickyTakeHome: '實領',
        // Layer 2: Visual Dashboard
        dashEyebrow: '視覺總覽',
        sliderLabel: '微調年薪',
        sliderHint: '拖動滑桿即時預覽整頁數字變化',
        donutTitle: '總薪資分配',
        donutCenterLabel: '總薪資',
        donutNet: '稅後實領 Pay',
        donutTax: '稅與附加費 Tax',
        donutSuper: '總退休金 Super',
        donutCapRemLabel: '剩餘優惠提撥額度',
        donutCapExcessLabel: '超出優惠提撥上限',
        taxBandTitle: '邊際稅率級距',
        superBandTitle: 'Super 優惠提撥上限',
        // Layer 3: Bento Insights
        insightsEyebrow: '深度稅務洞察',
        taxCardKicker: '所得稅',
        taxCardTitle: '邊際稅率階梯圖',
        taxCardLink: '查看歷年稅率',
        taxCardSoon: '即將推出',
        inflationCardTitle: '通膨影響（近 5 年）',
        inflationCardCta: '查看通膨試算',
        taxAllocCardTitle: '政府稅金去向',
        taxAllocCardCta: '查看 14 項支出',
        incomePctCardTitle: '全國收入百分位',
        incomePctCardCta: '查看收入分布',
        upcomingKicker: '更多分析即將加入',
        upcomingTitle: '第二階段預覽卡片',
        upcomingInflation: '通膨購買力變化',
        upcomingGovSpend: '你的稅金去哪了',
        upcomingPercentile: '澳洲薪資百分位',
      }
    : {
        taxYear: 'Tax year',
        annualBtn: 'Annual',
        hourlyBtn: 'Hourly',
        amountAnnual: 'Gross salary',
        amountHourly: 'Hourly rate',
        hours: 'Hours / week',
        hoursHint: '24h student / 38h full-time',
        casual: '+25% casual loading',
        incSuper: `Includes ${superPct}% super`,
        residency: 'Tax status',
        optResident: 'Resident',
        optWhm: 'WHM 417/462',
        optNonRes: 'Non-resident',
        medicareExempt: 'Medicare exemption',
        medicareExemptHint: '0% levy & MLS (student / 485 / 482)',
        takeHome: 'Take-home pay',
        perFn: 'Fortnightly',
        perWk: 'Weekly',
        effective: 'Effective tax',
        barNet: 'Take-home',
        barTax: 'Income tax',
        barMed: 'Medicare',
        colItem: 'Breakdown',
        colYear: 'Year',
        colMonth: 'Month',
        colFortnight: 'Fortnight',
        colWeek: 'Week',
        rowGross: 'Gross',
        rowSacrifice: 'Salary sacrifice',
        rowTax: 'Income tax',
        rowMedicare: 'Medicare',
        rowMls: 'Medicare Levy Surcharge',
        rowHelp: 'HECS-HELP repayment',
        rowNet: 'Take-home',
        rowSuper: `Super (${superPct}%)`,
        advTitle: 'Advanced Settings',
        advHelp: 'HECS-HELP loan',
        advPrivateCover: 'Private hospital cover',
        advMlsType: 'MLS status',
        advSingle: 'Single',
        advFamily: 'Family',
        advDependents: 'Dependent children',
        advMlsExemptVisa: 'MLS exempt for WHM & non-residents',
        advMlsExemptMed: 'MLS exempt while Medicare exempt',
        advSacrifice: 'Salary sacrifice to super',
        advMaxConcessional: 'Maximise concessional super cap',
        advUnitYear: 'AUD / yr',
        advNoSuper: 'No Super Guarantee',
        advNoSuperHint: 'ABN / self-employed ($0 employer super)',
        advCustomSuper: 'Custom super rate',
        advDeductions: 'Work deductions',
        advStdDeduction: 'Apply $1,000 standard deduction',
        // Sticky bar
        stickyEdit: 'Edit',
        stickyPerYear: '/ yr',
        stickyTakeHome: 'Take-home',
        // Layer 2: Visual Dashboard
        dashEyebrow: 'Visual Overview',
        sliderLabel: 'Adjust salary',
        sliderHint: 'Drag to preview annual changes live',
        donutTitle: 'Total Package Split',
        donutCenterLabel: 'Total package',
        donutNet: 'Take-home pay',
        donutTax: 'Tax & levies',
        donutSuper: 'Total super',
        donutCapRemLabel: 'Remaining super cap',
        donutCapExcessLabel: 'Over concessional cap',
        taxBandTitle: 'Tax Band',
        superBandTitle: 'Superannuation Band',
        // Layer 3: Bento Insights
        insightsEyebrow: 'Tax & Pay Insights',
        taxCardKicker: 'Income Tax',
        taxCardTitle: 'Marginal Tax Brackets',
        taxCardLink: 'View tax rates',
        taxCardSoon: 'Soon',
        inflationCardTitle: 'Inflation Impact (5Y)',
        inflationCardCta: 'View inflation',
        taxAllocCardTitle: 'Where Your Tax Goes',
        taxAllocCardCta: 'View 14 functions',
        incomePctCardTitle: 'Income Percentile',
        incomePctCardCta: 'View distribution',
        upcomingKicker: 'More modules next',
        upcomingTitle: 'Coming in Phase 2',
        upcomingInflation: 'Inflation & Purchasing Power',
        upcomingGovSpend: 'Government Spending Split',
        upcomingPercentile: 'AU Income Percentile',
      };
}

export function getResidencyLabel(lang, residency) {
  const labels = getCalculatorLabels(lang);
  if (residency === 'whm') return labels.optWhm;
  if (residency === 'non_resident') return labels.optNonRes;
  return labels.optResident;
}

export function formatSacrificeHint(lang, incomeTaxSaved) {
  if (!incomeTaxSaved || incomeTaxSaved <= 0) return '';
  const fmt = formatAud(incomeTaxSaved);
  return lang === 'zh-TW'
    ? `預估省下所得稅約 ${fmt} / 年`
    : `Est. income tax saved: ~${fmt} / yr`;
}

export function formatConcessionalWarning(lang, financialYear, cap, excess) {
  const fyDisplay = financialYear.replace('-', '–');
  const capFmt = formatAud(cap);
  const excessFmt = formatAud(excess);
  return lang === 'zh-TW'
    ? `提醒：雇主提撥加薪資犧牲已超過 ${fyDisplay} 年度優惠提撥上限 ${capFmt}（超出 ${excessFmt}）。`
    : `Note: Total concessional super exceeds the ${fyDisplay} cap of ${capFmt} by ${excessFmt}.`;
}

export function formatTaxBandCopy(lang, bracketInfo) {
  const isZh = lang === 'zh-TW';
  const { current, next, marginalPct, amountToNext, taxableIncome, isTopBracket } = bracketInfo;

  const badge = isZh ? `${marginalPct}% 稅階` : `${marginalPct}% bracket`;
  const taxableSub = isZh
    ? `應稅所得 ${formatAud(taxableIncome)}`
    : `Taxable ${formatAud(taxableIncome)}`;

  const rangeStart = current.threshold === 0 ? '$0' : formatAud(current.threshold + 1);
  const rangeText =
    current.limit === null
      ? isZh
        ? `${formatAud(current.threshold + 1)} 以上`
        : `Over ${formatAud(current.threshold)}`
      : `${rangeStart} – ${formatAud(current.limit)}`;

  let nextText;
  if (isTopBracket || !next) {
    nextText = isZh ? '已達最高邊際稅率級距' : 'Top marginal bracket';
  } else {
    const nextPct = formatRatePct(next.rate);
    nextText = isZh
      ? `距離下一級距（${nextPct}%）還有 ${formatAud(amountToNext)}`
      : `${formatAud(amountToNext)} below next bracket (${nextPct}%)`;
  }

  return {
    badge,
    taxableSub,
    rangeText,
    nextText,
  };
}

export function formatSuperBandCopy(lang, pkg) {
  const isZh = lang === 'zh-TW';
  const capFmt = formatAud(pkg.concessionalCap);
  const usedPctFmt = `${pkg.usedPct.toFixed(1)}%`;

  const badge = isZh
    ? `已用 ${usedPctFmt}（上限 ${capFmt}）`
    : `${usedPctFmt} of ${capFmt} cap`;

  const employerPart = isZh
    ? `雇主提撥 ${formatAud(pkg.employerSuper)}`
    : `Employer ${formatAud(pkg.employerSuper)}`;

  const leftText =
    pkg.salarySacrifice > 0
      ? isZh
        ? `${employerPart} + 薪資犧牲 ${formatAud(pkg.salarySacrifice)}`
        : `${employerPart} + Sacrifice ${formatAud(pkg.salarySacrifice)}`
      : employerPart;

  const rightText = pkg.capExceeded
    ? isZh
      ? `超出上限 ${formatAud(pkg.excessCap)}`
      : `Over cap by ${formatAud(pkg.excessCap)}`
    : isZh
      ? `剩餘額度 ${formatAud(pkg.remainingCap)}`
      : `${formatAud(pkg.remainingCap)} remaining`;

  return {
    badge,
    leftText,
    rightText,
  };
}

export function formatTaxBracketSummary(lang, financialYear, bracketInfo) {
  const isZh = lang === 'zh-TW';
  const fyDisplay = financialYear.replace('-', '–');
  const { current, marginalPct, taxableIncome, isTopBracket } = bracketInfo;

  if (taxableIncome <= 0) {
    return isZh
      ? `輸入薪資即可查看應稅所得在 ${fyDisplay} 財年各稅率級距中的落點。`
      : `Enter a salary above $0 to see where your taxable income sits across FY ${fyDisplay} brackets.`;
  }

  const incFmt = formatAud(taxableIncome);
  const threshFmt = formatAud(current.threshold);
  const baseFmt = formatAud(current.base);

  if (current.rate === 0) {
    const limitFmt = formatAud(current.limit ?? 18200);
    return isZh
      ? `你的應稅所得為 ${incFmt}，落在 ${limitFmt} 免稅額內，目前邊際稅率為 0%。`
      : `Your taxable income of ${incFmt} sits within the ${limitFmt} tax-free threshold (0% marginal rate).`;
  }

  if (isZh) {
    if (current.base > 0) {
      const topNote = isTopBracket ? '最高 ' : '';
      return `應稅所得 ${incFmt} 目前落在${topNote}${marginalPct}% 邊際稅率級距：基本稅額 ${baseFmt}，超過 ${threshFmt} 的部分每 $1 課 ${marginalPct}%。`;
    }
    if (current.threshold > 0) {
      return `應稅所得 ${incFmt} 目前落在 ${marginalPct}% 邊際稅率級距：超過 ${threshFmt} 的部分每 $1 課 ${marginalPct}%。`;
    }
    return `應稅所得 ${incFmt} 目前落在 ${marginalPct}% 邊際稅率級距：從第 $1 起每元課 ${marginalPct}%。`;
  }

  if (current.base > 0) {
    const topNote = isTopBracket ? 'the top ' : '';
    return `At ${incFmt} taxable income, you're in ${topNote}${marginalPct}% bracket — ${baseFmt} plus ${marginalPct}¢ for every $1 over ${threshFmt}.`;
  }
  if (current.threshold > 0) {
    return `At ${incFmt} taxable income, your marginal rate is ${marginalPct}% — ${marginalPct}¢ for every $1 over ${threshFmt}.`;
  }
  return `At ${incFmt} taxable income, your marginal rate is ${marginalPct}% — ${marginalPct}¢ for every $1 from the first dollar.`;
}

export function getPageCopy(lang, fyDisplay, firstBracketPct, statutorySuperPct, salaryAmount = null) {
  const isZh = lang === 'zh-TW';
  const formattedAmt =
    salaryAmount && Number.isFinite(Number(salaryAmount))
      ? Number(salaryAmount).toLocaleString('en-AU')
      : null;

  if (isZh) {
    return {
      eyebrow: `${fyDisplay} 澳洲財年`,
      heading: '薪資總覽',
      sub: `ATO ${fyDisplay} 稅率，${firstBracketPct}% 稅階，${statutorySuperPct}% Super`,
      footer: `以 ATO ${fyDisplay} 公開稅率試算（含 LITO、HECS-HELP、MLS 與 Super 上限），僅供參考。`,
      title: formattedAmt
        ? `澳洲年薪 $${formattedAmt} 稅後實領試算（${fyDisplay}） | PayGauge`
        : `澳洲稅後薪資試算（${fyDisplay}）｜留學生時薪、打工度假實領計算機 | PayGauge`,
    };
  }

  return {
    eyebrow: `FY ${fyDisplay} Australia`,
    heading: 'Pay Overview',
    sub: `ATO ${fyDisplay} rates, ${firstBracketPct}% bracket, ${statutorySuperPct}% super`,
    footer: `FY ${fyDisplay} ATO rates, including LITO, HECS-HELP, MLS & Super caps. Estimate only.`,
    title: formattedAmt
      ? `$${formattedAmt} After Tax in Australia (${fyDisplay}) | PayGauge`
      : `Australia Pay Calculator (${fyDisplay}) | PayGauge`,
  };
}
