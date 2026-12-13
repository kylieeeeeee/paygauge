// src/lib/i18n.js
// Shared bilingual (EN / zh-TW) UI copy for PayGauge so SSR and client-side
// language switching stay in sync without reloading the page.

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
        hoursHint: '學生簽 24h · 全職 38h',
        casual: '加上 25% Casual 加給',
        incSuper: `金額已含 ${superPct}% Super`,
        residency: '稅務身分',
        optResident: '稅務居民',
        optWhm: '打工度假 417·462',
        optNonRes: '非居民',
        medicareExempt: '免繳 2% 健保稅',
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
        advUnitYear: 'AUD / 年',
        advCustomSuper: '自訂 Super 比例',
        advDeductions: '年度可扣抵支出',
        advStdDeduction: '套用 $1,000 標準扣除額',
      }
    : {
        taxYear: 'Tax year',
        annualBtn: 'Annual',
        hourlyBtn: 'Hourly',
        amountAnnual: 'Gross salary',
        amountHourly: 'Hourly rate',
        hours: 'Hours / week',
        hoursHint: '24h student · 38h full-time',
        casual: '+25% casual loading',
        incSuper: `Includes ${superPct}% super`,
        residency: 'Tax status',
        optResident: 'Resident',
        optWhm: 'WHM 417/462',
        optNonRes: 'Non-resident',
        medicareExempt: 'Medicare exempt',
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
        advUnitYear: 'AUD / yr',
        advCustomSuper: 'Custom super rate',
        advDeductions: 'Work deductions',
        advStdDeduction: 'Apply $1,000 standard deduction',
      };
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
      heading: '澳洲稅後薪資試算',
      sub: `ATO ${fyDisplay} 稅率 · ${firstBracketPct}% 稅階 · ${statutorySuperPct}% Super`,
      footer: `以 ATO ${fyDisplay} 公開稅率試算（含 LITO、HECS-HELP、MLS 與 Super 上限），僅供參考。`,
      title: formattedAmt
        ? `澳洲年薪 $${formattedAmt} 稅後實領試算（${fyDisplay}） · Australia | PayGauge`
        : `澳洲稅後薪資試算（${fyDisplay}）｜留學生時薪、打工度假實領計算機 · Australia | PayGauge`,
    };
  }

  return {
    eyebrow: `FY ${fyDisplay} · Australia`,
    heading: 'Australia Pay Calculator',
    sub: `ATO ${fyDisplay} rates · ${firstBracketPct}% bracket · ${statutorySuperPct}% super`,
    footer: `FY ${fyDisplay} ATO rates · Includes LITO, HECS-HELP, MLS & Super caps. Estimate only.`,
    title: formattedAmt
      ? `$${formattedAmt} After Tax in Australia (${fyDisplay}) | PayGauge`
      : `Australia Pay Calculator (${fyDisplay}) | PayGauge`,
  };
}
