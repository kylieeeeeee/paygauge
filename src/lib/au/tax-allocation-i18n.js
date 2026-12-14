// src/lib/au/tax-allocation-i18n.js
// Bilingual (EN / zh-TW) copy and formatting helpers for /au/tax-allocation
// and the homepage Tax Allocation Bento preview card.

export const DEFAULT_TAX_ALLOCATION_SALARY = 80000;

export function getTaxAllocationLabels(lang = 'en') {
  const isZh = lang === 'zh-TW';
  return isZh
    ? {
        pageTitle: '澳洲政府稅金去向試算（聯邦預算分配） | PayGauge',
        metaDescription:
          '輸入年薪與稅務身分，依澳洲聯邦預算 FY 2026–27（Budget Paper No. 1, Statement 6, Table 6.3）精確拆分個人所得稅在 14 項政府支出的年、月、週、日去向。',
        heading: '政府稅金去向',
        residencyLabel: '稅務身分',
        optResident: '稅務居民',
        optWhm: '打工度假 417/462',
        optNonRes: '非居民',
        fyLabel: '報稅財年',
        salaryLabel: '稅前年薪',
        unitYear: 'AUD / 年',
        medicareToggleLabel: '納入 2% 健保稅（Medicare Levy）',
        sliderLabel: '微調年薪',
        heroKickerIncomeOnly: '個人年度所得稅（不含 Medicare Levy）',
        heroKickerWithMedicare: '個人所得稅＋Medicare Levy',
        statMonthly: '每月分攤稅額',
        statDaily: '每日分攤稅額',
        statEffectiveRate: '實際稅率',
        statTopCategory: '最大支出項目',
        perWeekSuffix: '/ 週',
        perYearSuffix: '/ 年',
        effectiveTaxPrefix: '佔總年薪',
        chartTitle: '主要政府支出分配比例',
        tableTitle: '主要政府支出明細',
        colRank: '#',
        colCategory: '政府支出類別',
        colShare: '佔比',
        colAnnual: '年金額',
        colMonthly: '月金額',
        colWeekly: '週金額',
        colDaily: '日金額',
        rowTotal: '合計',
        remainingSummaryLabel: '其餘 8 項政府支出（合併）',
        expandTableBtn: '展開其餘 8 項明細（共 14 項）',
        collapseTableBtn: '收合其餘 8 項明細',
        sourceText:
          '資料來源：Australian Federal Budget FY 2026–27（Budget Paper No. 1, Statement 6, Table 6.3）。僅分攤個人所得稅（可選納入 2% Medicare Levy），不含 HECS-HELP 學貸還款。',
        zeroTaxNotice: '目前輸入年薪之應納稅額為 $0，下方仍保留官方 FY 2026–27 各功能支出佔比供參考。',
        ctaBackTitle: '想進一步試算實領薪資、Super 與進階扣除項目？',
        ctaBackButton: '前往完整薪資計算機',
        previewTitle: '政府稅金去向',
        previewCta: '查看 14 項完整去向',
        previewZeroBadge: '$0 稅額',
        otherFunctionsLabel: '其餘項目',
      }
    : {
        pageTitle: 'Where Your Tax Goes in Australia (Federal Budget Breakdown) | PayGauge',
        metaDescription:
          'See how your Australian income tax is allocated across all 14 federal government spending functions using official FY 2026–27 Budget Paper No. 1 Statement 6 data.',
        heading: 'Where Your Tax Goes',
        residencyLabel: 'Tax residency',
        optResident: 'Resident',
        optWhm: 'Working Holiday',
        optNonRes: 'Non-Resident',
        fyLabel: 'Financial year',
        salaryLabel: 'Annual gross salary',
        unitYear: 'AUD / yr',
        medicareToggleLabel: 'Include 2% Medicare Levy',
        sliderLabel: 'Adjust salary',
        heroKickerIncomeOnly: 'Annual Personal Income Tax (excl. Medicare Levy)',
        heroKickerWithMedicare: 'Personal Income Tax + Medicare Levy',
        statMonthly: 'Monthly tax share',
        statDaily: 'Daily tax share',
        statEffectiveRate: 'Effective tax rate',
        statTopCategory: 'Largest destination',
        perWeekSuffix: '/ wk',
        perYearSuffix: '/ yr',
        effectiveTaxPrefix: 'of gross pay',
        chartTitle: 'Federal Spending Breakdown',
        tableTitle: 'Government Spending Breakdown',
        colRank: '#',
        colCategory: 'Spending Function',
        colShare: 'Share',
        colAnnual: 'Annual',
        colMonthly: 'Monthly',
        colWeekly: 'Weekly',
        colDaily: 'Daily',
        rowTotal: 'Total',
        remainingSummaryLabel: 'Remaining 8 spending functions (combined)',
        expandTableBtn: 'Show remaining 8 functions (14 total)',
        collapseTableBtn: 'Show top 6 only',
        sourceText:
          'Source: Australian Federal Budget FY 2026–27 (Budget Paper No. 1, Statement 6, Table 6.3). Allocates personal income tax (optionally including 2% Medicare Levy); excludes HECS-HELP repayments.',
        zeroTaxNotice: 'Estimated tax payable is $0 at this salary; official FY 2026–27 budget shares are still shown below.',
        ctaBackTitle: 'Want the full take-home pay, Superannuation & HECS breakdown?',
        ctaBackButton: 'Open Salary Calculator',
        previewTitle: 'Where Your Tax Goes',
        previewCta: 'Explore all 14 functions',
        previewZeroBadge: '$0 tax',
        otherFunctionsLabel: 'All other functions',
      };
}

export function getCategoryDisplayName(cat, lang = 'en') {
  if (lang === 'zh-TW') {
    if (cat.id === 'other-purposes') return '其他用途（州政府撥款與公債利息）';
    return cat.nameZh;
  }
  if (cat.id === 'other-purposes') {
    return 'Other purposes (State GST grants & public debt interest)';
  }
  return cat.nameEn;
}

export function getCategoryShortName(cat, lang = 'en') {
  if (lang === 'zh-TW') {
    const shortMap = {
      'social-security-and-welfare': '社會安全與福利',
      'other-purposes': '州政府撥款與公債利息',
      health: '醫療與衛生',
      education: '教育',
      defence: '國防',
      'general-public-services': '一般公共服務',
      'transport-and-communication': '交通與通訊',
      'fuel-and-energy': '燃料與能源',
      'other-economic-affairs': '其他經濟事務',
      'housing-and-community-amenities': '住宅與社區設施',
      'public-order-and-safety': '公共秩序與安全',
      'recreation-and-culture': '娛樂與文化',
      'mining-manufacturing-and-construction': '礦業、製造與營建',
      'agriculture-forestry-and-fishing': '農林漁業',
    };
    return shortMap[cat.id] ?? cat.nameZh;
  }
  const shortEn = {
    'social-security-and-welfare': 'Social security & welfare',
    'other-purposes': 'Other purposes (GST & debt)',
    health: 'Health',
    education: 'Education',
    defence: 'Defence',
    'general-public-services': 'General public services',
    'transport-and-communication': 'Transport & comms',
    'fuel-and-energy': 'Fuel & energy',
    'other-economic-affairs': 'Other economic affairs',
    'housing-and-community-amenities': 'Housing & community',
    'public-order-and-safety': 'Public order & safety',
    'recreation-and-culture': 'Recreation & culture',
    'mining-manufacturing-and-construction': 'Mining & manufacturing',
    'agriculture-forestry-and-fishing': 'Agriculture & forestry',
  };
  return shortEn[cat.id] ?? cat.nameEn;
}

export function formatAud2(n) {
  return (
    '$' +
    Number(n || 0).toLocaleString('en-AU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatAudWhole(n) {
  return '$' + Math.round(Number(n || 0)).toLocaleString('en-AU');
}
