// src/lib/tw/tw-i18n.js
// Multi-locale UI copy and formatters for Taiwan (/tw & /tw/tax-rates).
// Directly inherits standardized PayGauge labels from src/i18n/*.js so terminology
// aligns 1:1 with the Australian site across all 9 locales, overriding only
// Taiwan-specific statutory terms (勞保 / 健保 / 勞退 / 綜所稅 / 183天非居住者).

import { normalizeLocale, useTranslations } from '../../i18n/index.js';
import { formatTwd, getTwTaxTable } from './tw-tax.js';

export function formatTwYearLabel(year, lang) {
  const code = normalizeLocale(lang);
  const table = getTwTaxTable(year);
  if (code === 'zh-TW') return `${table.year}（民國 ${table.rocYear} 年）`;
  if (code === 'zh-CN') return `${table.year}（民国 ${table.rocYear} 年）`;
  return `${table.year} (ROC ${table.rocYear})`;
}

export function formatTwYearOption(lang, year) {
  return formatTwYearLabel(year, lang);
}

export function formatTwCompactTwd(n) {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  if (abs >= 1000000) {
    return 'NT$' + Number((num / 1000000).toFixed(2)) + 'M';
  }
  if (abs >= 1000) {
    const k = num / 1000;
    return 'NT$' + (Number.isInteger(k) ? k : Number(k.toFixed(1))) + 'k';
  }
  return 'NT$' + Math.round(num).toLocaleString('zh-TW');
}

export function interpolateTw(template, vars = {}) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : `{${key}}`
  );
}

export function formatSignedTwd(n) {
  const rounded = Math.round(Number.isFinite(n) ? n : 0);
  if (rounded === 0) return 'NT$0';
  return `${rounded > 0 ? '+' : '-'}${formatTwd(Math.abs(rounded))}`;
}

const TW_LOCALE_OVERRIDES = Object.freeze({
  'zh-TW': {
    taxYear: '年度',
    monthlyBtn: '月薪',
    annualBtn: '年薪',
    amountMonthly: '稅前月薪',
    amountAnnual: '稅前年薪',
    unitMonth: 'TWD / 月',
    unitYear: 'TWD / 年',
    optResident: '居住者（滿 183 天）',
    optNonResident: '非居住者（未滿 183 天）',
    guaranteedMonths: '保障月數',
    unitMonths: '個月',
    extraBonus: '額外獎金／年終',
    perMonth: '每月固定實領',
    marginalRate: '邊際稅率',
    barInsurance: '勞健保',
    barPension: '勞退自提',
    rowLaborInsurance: '勞保自付',
    rowNhi: '健保自付',
    rowSuppNhi: '二代健保補充保費',
    rowVolPension: '勞退自提',
    rowEmployerPension: '勞退提撥 (6%)',
    rowEmployerIns: '雇主負擔勞健保',
    rowEmployerTotal: '雇主總人事成本',
    donutTax: '稅與勞健保',
    donutPension: '勞工退休金',
    pensionBandTitle: '勞退提撥上限',
    pensionEmpLabel: '雇主提撥 (6%)',
    pensionRemLabel: '剩餘自提免稅額度',
    pensionIneligible: '不適用勞退新制',
    tiersCardTitle: '投保級距總覽',
    tiersCardCta: '查看費率與門檻',
    tierLi: '勞保級距',
    tierNhi: '健保級距',
    tierLp: '勞退級距',
    tierCapFmt: '上限 {cap}',
    advVolPension: '勞退自提比例（免稅扣除）',
    advVolTaxSaved: '預估省下所得稅約 {amount} / 年',
    advNhiDependents: '健保眷屬口數',
    advDep0: '本人',
    advDep1: '+1 口',
    advDep2: '+2 口',
    advDep3: '+3 口以上',
    advIncludeEi: '參加 1% 就業保險',
    advIncludeEiHint: '外籍移工／一般外籍白領可關閉',
    advLpEligible: '適用勞退新制（雇主提撥 6%）',
    advLpEligibleHint: '不適用勞退新制之外籍工作者可關閉',
    advExtraDeductions: '額外扣除額',
    trColRangeNet: '綜合所得淨額區間',
    trColRangeNonRes: '單月給付區間',
    trColFormula: '累進速算公式',
    trOver: '{start} 以上',
    trFormulaNet: '淨額 × {ratePct}% − {diff}',
    trFormulaNetNoDiff: '淨額 × {ratePct}%',
    trFormulaFlat: '給付總額 × {ratePct}%（就源扣繳）',
    trProvisionalNote:
      '註：116 年（2027）綜合所得稅級距與免稅／扣除額已正式定案沿用 115 年度標準；勞保與最低工資採 116 年官方表；116 年健保分級表尚未另行公告，暫行沿用 115 年官方標準。',
    trTableTitleNonRes: '非居住者（未滿 183 天）薪資就源扣繳率',
    trUpToLabel: '{end} 以下',
    trRuleZeroTaxDetail:
      '免稅額 {ex}（70 歲以上 {senior}）＋標準扣除額單身 {stdS}（配偶 {stdM}）＋薪資所得特別扣除額 {sal}。',
    trRuleNonResDetail:
      '在臺未滿 183 天者不適用免稅額與扣除額：單月給付總額在最低工資（{minW}）1.5 倍（{th}）以下扣繳 6%，超過則全額扣繳 18%。',
    trRuleLiDetail:
      '含 1% 就業保險合計 {withEi}%（不含就保 {noEi}%），勞工 20%・雇主 70%・政府 10%；月投保薪資上限 {cap}（共 {tiers} 級）。',
    trRuleNhiDetail:
      '第一類受僱者一般保險費率 5.17%（勞工 30%・雇主 60%・政府 10%）；投保金額下限 {floor}、上限 {cap}，眷屬超過 3 口以 3 口計。',
    trRuleSuppNhiDetail:
      '同年度累計獎金超過當月健保投保金額 4 倍之超出部分，計收 2.11% 補充保險費（單次計費上限 NT$10,000,000）。',
    trRuleLpDetail:
      '雇主依法另行提撥 6%，勞工可自願提繳 0–6% 免計入年度薪資所得課稅；月提繳工資上限 {cap}（年自提上限 NT$108,000）。',
    trRulesTitle: '免稅額、勞健保與法定門檻總覽',
    trRuleDeductionsTitle: '免稅額與標準扣除額',
    trRuleLiTitle: '勞工保險（勞保）',
    trRuleNhiTitle: '全民健康保險（健保）',
    trRuleSuppNhiTitle: '二代健保補充保費',
    trRuleLpTitle: '勞工退休金（勞退新制）',
    trRuleNonResTitle: '非居住者扣繳（<183 天）',
    trCompareTitle: '2026 vs. 2027 年度實領對照',
    trColYear: '年度',
    trColMinWage: '最低工資',
    trColSocialIns: '勞健保自付',
    trColDiff2026: '較 2026 實領',
    trColEmployerLp: '雇主勞退 (6%)',
    trBaselineTag: '基準年',
  },

  'zh-CN': {
    taxYear: '年度',
    monthlyBtn: '月薪',
    annualBtn: '年薪',
    amountMonthly: '税前月薪',
    amountAnnual: '税前年薪',
    unitMonth: 'TWD / 月',
    unitYear: 'TWD / 年',
    optResident: '居住者（满 183 天）',
    optNonResident: '非居住者（未满 183 天）',
    guaranteedMonths: '保障月数',
    unitMonths: '个月',
    extraBonus: '额外奖金／年终',
    perMonth: '每月固定实发',
    marginalRate: '边际税率',
    barInsurance: '劳健保',
    barPension: '劳退自提',
    rowLaborInsurance: '劳保自付',
    rowNhi: '健保自付',
    rowSuppNhi: '二代健保补充保费',
    rowVolPension: '劳退自提',
    rowEmployerPension: '劳退提拨 (6%)',
    rowEmployerIns: '雇主负担劳健保',
    rowEmployerTotal: '雇主总人事成本',
    donutTax: '税与劳健保',
    donutPension: '劳工退休金',
    pensionBandTitle: '劳退提拨上限',
    pensionEmpLabel: '雇主提拨 (6%)',
    pensionRemLabel: '剩余自提免税额度',
    pensionIneligible: '不适用劳退新制',
    tiersCardTitle: '投保级距总览',
    tiersCardCta: '查看费率与门槛',
    tierLi: '劳保级距',
    tierNhi: '健保级距',
    tierLp: '劳退级距',
    tierCapFmt: '上限 {cap}',
    advVolPension: '劳退自提比例（免税扣除）',
    advVolTaxSaved: '预估省下所得税约 {amount} / 年',
    advNhiDependents: '健保眷属口数',
    advDep0: '本人',
    advDep1: '+1 口',
    advDep2: '+2 口',
    advDep3: '+3 口以上',
    advIncludeEi: '参加 1% 就业保险',
    advIncludeEiHint: '外籍移工／一般外籍白领可关闭',
    advLpEligible: '适用劳退新制（雇主提拨 6%）',
    advLpEligibleHint: '不适用劳退新制之外籍工作者可关闭',
    advExtraDeductions: '额外扣除额',
    trColRangeNet: '综合所得净额区间',
    trColRangeNonRes: '单月给付区间',
    trColFormula: '累进速算公式',
    trOver: '{start} 以上',
    trFormulaNet: '净额 × {ratePct}% − {diff}',
    trFormulaNetNoDiff: '净额 × {ratePct}%',
    trFormulaFlat: '给付总额 × {ratePct}%（就源扣缴）',
    trProvisionalNote:
      '注：2027（民国 116 年）综合所得税级距与免税／扣除额已正式定案沿用 2026（民国 115 年）标准；劳保与最低工资采 2027 官方表；2027 健保分级表尚未另行公告，暂行沿用 2026 官方标准。',
    trTableTitleNonRes: '非居住者（未满 183 天）薪资就源扣缴率',
    trUpToLabel: '{end} 以下',
    trRuleZeroTaxDetail:
      '免税额 {ex}（70 岁以上 {senior}）＋标准扣除额单身 {stdS}（配偶 {stdM}）＋薪资所得特别扣除额 {sal}。',
    trRuleNonResDetail:
      '在台未满 183 天者不适用免税额与扣除额：单月给付总额在最低工资（{minW}）1.5 倍（{th}）以下扣缴 6%，超过则全额扣缴 18%。',
    trRuleLiDetail:
      '含 1% 就业保险合计 {withEi}%（不含就保 {noEi}%），劳工 20%・雇主 70%・政府 10%；月投保薪资上限 {cap}（共 {tiers} 级）。',
    trRuleNhiDetail:
      '第一类受雇者一般保险费率 5.17%（劳工 30%・雇主 60%・政府 10%）；投保金额下限 {floor}、上限 {cap}，眷属超过 3 口以 3 口计。',
    trRuleSuppNhiDetail:
      '同年度累计奖金超过当月健保投保金额 4 倍之超出部分，计收 2.11% 补充保险费（单次计费上限 NT$10,000,000）。',
    trRuleLpDetail:
      '雇主依法另行提拨 6%，劳工可自愿提缴 0–6% 免计入年度薪资所得课税；月提缴工资上限 {cap}（年自提上限 NT$108,000）。',
    trRulesTitle: '免税额、劳健保与法定门槛总览',
    trRuleDeductionsTitle: '免税额与标准扣除额',
    trRuleLiTitle: '劳工保险（劳保）',
    trRuleNhiTitle: '全民健康保险（健保）',
    trRuleSuppNhiTitle: '二代健保补充保费',
    trRuleLpTitle: '劳工退休金（劳退新制）',
    trRuleNonResTitle: '非居住者扣缴（<183 天）',
    trCompareTitle: '2026 vs. 2027 年度实发对照',
    trColYear: '年度',
    trColMinWage: '最低工资',
    trColSocialIns: '劳健保自付',
    trColDiff2026: '较 2026 实发',
    trColEmployerLp: '雇主劳退 (6%)',
    trBaselineTag: '基准年',
  },

  en: {
    taxYear: 'Tax year',
    monthlyBtn: 'Monthly',
    annualBtn: 'Annual',
    amountMonthly: 'Monthly gross salary',
    amountAnnual: 'Annual gross salary',
    unitMonth: 'TWD / mo',
    unitYear: 'TWD / yr',
    optResident: 'Resident (≥183 days)',
    optNonResident: 'Non-resident (<183 days)',
    guaranteedMonths: 'Guaranteed months',
    unitMonths: 'mos',
    extraBonus: 'Extra bonus',
    perMonth: 'Monthly take-home',
    marginalRate: 'Marginal rate',
    barInsurance: 'LI & NHI',
    barPension: 'Vol. pension',
    rowLaborInsurance: 'Labor Insurance',
    rowNhi: 'National Health Insurance (NHI)',
    rowSuppNhi: 'Supplementary Premium (NHI)',
    rowVolPension: 'Voluntary Labor Pension',
    rowEmployerPension: 'Labor Pension (6%)',
    rowEmployerIns: 'Employer LI & NHI',
    rowEmployerTotal: 'Employer total cost',
    donutTax: 'Tax & insurance',
    donutPension: 'Labor Pension',
    pensionBandTitle: 'Labor Pension Cap',
    pensionEmpLabel: 'Employer (6%)',
    pensionRemLabel: 'Remaining tax-free cap',
    pensionIneligible: 'Not eligible for Labor Pension',
    tiersCardTitle: 'Insured Wage Tiers',
    tiersCardCta: 'View rates & thresholds',
    tierLi: 'Labor Insurance (勞保)',
    tierNhi: 'NHI (健保)',
    tierLp: 'Labor Pension (勞退)',
    tierCapFmt: 'Cap {cap}',
    advVolPension: 'Voluntary Labor Pension (tax-exempt)',
    advVolTaxSaved: 'Est. income tax saved: ~{amount} / yr',
    advNhiDependents: 'NHI dependents',
    advDep0: 'Self',
    advDep1: '+1',
    advDep2: '+2',
    advDep3: '+3+',
    advIncludeEi: 'Include 1% Employment Insurance',
    advIncludeEiHint: 'Switch off for migrant / non-APRC foreign workers',
    advLpEligible: 'Eligible for Labor Pension (6%)',
    advLpEligibleHint: 'Switch off if excluded from the new pension system',
    advExtraDeductions: 'Extra deductions',
    trColRangeNet: 'Net taxable income',
    trColRangeNonRes: 'Monthly payment',
    trColFormula: 'Tax formula',
    trOver: '{start} and over',
    trFormulaNet: 'Net × {ratePct}% − {diff}',
    trFormulaNetNoDiff: 'Net × {ratePct}%',
    trFormulaFlat: 'Gross × {ratePct}% (flat withholding)',
    trProvisionalNote:
      'Note: 2027 (ROC 116) Individual Income Tax brackets and deductions are officially finalized (unchanged from 2026), and 2027 Labor Insurance & Minimum Wage tables are official. The 2027 NHI payroll schedule is not yet separately gazetted and provisionally applies 2026 tables.',
    trTableTitleNonRes: 'Non-resident (<183 days) Tax Withheld at Source',
    trUpToLabel: 'Up to {end}',
    trRuleZeroTaxDetail:
      'Exemptions {ex} (age 70+: {senior}) + Standard Deduction {stdS} (married {stdM}) + Special Deduction for Employment Income {sal}.',
    trRuleNonResDetail:
      'Stays under 183 days receive no exemptions or deductions: flat 6% withholding for monthly pay ≤ 1.5× Minimum Wage ({minW} → {th}), or 18% above.',
    trRuleLiDetail:
      '{withEi}% with 1% Employment Insurance ({noEi}% without); split 20% employee / 70% employer / 10% gov; monthly Salary Basis cap {cap} ({tiers} grades).',
    trRuleNhiDetail:
      'Category 1 Standard Premium rate 5.17% (30% employee / 60% employer / 10% gov); Salary Basis {floor}–{cap}; dependents capped at 3.',
    trRuleSuppNhiDetail:
      'Cumulative annual bonuses exceeding 4× monthly NHI Salary Basis incur 2.11% Supplementary Premium (single-payment cap NT$10,000,000).',
    trRuleLpDetail:
      'Employer contributes 6% on top of pay; employees may make Voluntary Labor Pension Contributions (0–6%) tax-exempt; monthly cap {cap} (NT$108,000/yr voluntary cap).',
    trRulesTitle: 'Deductions, Social Insurance & Statutory Caps',
    trRuleDeductionsTitle: 'Exemptions & Standard Deduction',
    trRuleLiTitle: 'Labor Insurance',
    trRuleNhiTitle: 'National Health Insurance (NHI)',
    trRuleSuppNhiTitle: 'Supplementary Premium (NHI)',
    trRuleLpTitle: 'Labor Pension (6%)',
    trRuleNonResTitle: 'Non-resident (<183 days)',
    trCompareTitle: '2026 vs. 2027 Year Comparison',
    trColYear: 'Tax year',
    trColMinWage: 'Min. wage',
    trColSocialIns: 'LI + NHI',
    trColDiff2026: 'vs. 2026 net',
    trColEmployerLp: 'Employer LP (6%)',
    trBaselineTag: 'Baseline',
  },

  ko: {
    taxYear: '과세연도',
    monthlyBtn: '월급',
    annualBtn: '연봉',
    amountMonthly: '세전 월급',
    amountAnnual: '세전 연봉',
    unitMonth: 'TWD / 월',
    unitYear: 'TWD / 년',
    optResident: '세법상 거주자 (183일 이상)',
    optNonResident: '비거주자 (183일 미만)',
    guaranteedMonths: '보장 개월 수',
    unitMonths: '개월',
    extraBonus: '추가 상여금',
    perMonth: '월 고정 실수령',
    marginalRate: '한계 세율',
    barInsurance: '노보·건보',
    barPension: '자발적 퇴직연금',
    rowLaborInsurance: '노동보험 (勞保)',
    rowNhi: '전민건강보험 (NHI)',
    rowSuppNhi: '추가 건강보험료 (補充保費)',
    rowVolPension: '근로자 자발적 퇴직연금 납입',
    rowEmployerPension: '근로자 퇴직연금 (勞退 6%)',
    rowEmployerIns: '고용주 부담 노보·건보',
    rowEmployerTotal: '고용주 총 인건비',
    donutTax: '세금 및 보험료',
    donutPension: '노동퇴직연금',
    pensionBandTitle: '퇴직연금 납입 한도',
    pensionEmpLabel: '고용주 납입 (6%)',
    pensionRemLabel: '잔여 비과세 자발납입 한도',
    pensionIneligible: '신제 퇴직연금 미적용',
    tiersCardTitle: '보험 등급 요약',
    tiersCardCta: '요율 및 기준 보기',
    tierLi: '노동보험 (勞保)',
    tierNhi: '건강보험 (健保)',
    tierLp: '노동퇴직연금 (勞退)',
    tierCapFmt: '상한 {cap}',
    advVolPension: '자발적 퇴직연금 납입률 (비과세)',
    advVolTaxSaved: '예상 절세액: 약 {amount} / 년',
    advNhiDependents: '부양가족 수 (최대 3명)',
    advDep0: '본인',
    advDep1: '+1명',
    advDep2: '+2명',
    advDep3: '+3명+',
    advIncludeEi: '1% 고용보험 가입',
    advIncludeEiHint: '일반 외국인 근로자는 해제 가능',
    advLpEligible: '신제 퇴직연금 적용 (6%)',
    advLpEligibleHint: '미적용 외국인 근로자는 해제',
    advExtraDeductions: '추가 공제액',
    trColRangeNet: '과세표준 구간',
    trColRangeNonRes: '월 지급액 구간',
    trColFormula: '누진 산출 공식',
    trOver: '{start} 이상',
    trFormulaNet: '과세표준 × {ratePct}% − {diff}',
    trFormulaNetNoDiff: '과세표준 × {ratePct}%',
    trFormulaFlat: '지급총액 × {ratePct}% (원천징수)',
    trProvisionalNote:
      '참고: 2027년(민국 116년) 종합소득세 구간·공제는 2026년 기준 유지로 공식 확정되었으며 노동보험·최저임금도 2027년 공식표를 사용합니다. 건강보험 등급표만 미공고로 2026년 기준을 잠정 적용합니다.',
    trTableTitleNonRes: '비거주자 (183일 미만) 원천징수 세율',
    trUpToLabel: '{end} 이하',
    trRuleZeroTaxDetail:
      '면세액 {ex} (70세 이상 {senior}) + 표준공제액 {stdS} (부부 {stdM}) + 근로소득 특별공제액 {sal}.',
    trRuleNonResDetail:
      '183일 미만 체류 시 공제 미적용: 월 총지급액이 최저임금({minW})의 1.5배({th}) 이하 6%, 초과 시 전액 18% 원천징수.',
    trRuleLiDetail:
      '고용보험 1% 포함 {withEi}% (미포함 {noEi}%), 근로자 20%·고용주 70%·정부 10%; 월 상한 {cap} ({tiers}등급).',
    trRuleNhiDetail:
      '제1류 직장가입자 일반 건강보험료율 5.17% (본인 30%·고용주 60%·정부 10%); 보수월액 {floor}–{cap}, 부양가족 최대 3명.',
    trRuleSuppNhiDetail:
      '연간 누적 상여금이 월 건강보험 보수월액의 4배를 초과하는 금액에 2.11% 추가 건강보험료 부과 (1회 상한 NT$10,000,000).',
    trRuleLpDetail:
      '고용주 6% 의무 적립, 근로자 자발적 퇴직연금 납입 0–6% 비과세; 월 상한 {cap} (연 자발납입 상한 NT$108,000).',
    trRulesTitle: '공제·사회보험 및 법정 기준 요약',
    trRuleDeductionsTitle: '면세액 및 표준공제액',
    trRuleLiTitle: '노동보험 (勞保)',
    trRuleNhiTitle: '전민건강보험 (NHI / 健保)',
    trRuleSuppNhiTitle: '추가 건강보험료 (補充保費)',
    trRuleLpTitle: '근로자 퇴직연금 (勞退 6%)',
    trRuleNonResTitle: '비거주자 (183일 미만)',
    trCompareTitle: '2026 vs. 2027 연도별 비교',
    trColYear: '연도',
    trColMinWage: '최저임금',
    trColSocialIns: '노보+건보',
    trColDiff2026: '2026 대비 실수령',
    trColEmployerLp: '고용주 퇴직연금 (6%)',
    trBaselineTag: '기준연도',
  },

  ja: {
    taxYear: '課税年度',
    monthlyBtn: '月給',
    annualBtn: '年収',
    amountMonthly: '額面月給',
    amountAnnual: '額面年収',
    unitMonth: 'TWD / 月',
    unitYear: 'TWD / 年',
    optResident: '居住者（183日以上）',
    optNonResident: '非居住者（183日未満）',
    guaranteedMonths: '支給月数',
    unitMonths: 'ヶ月',
    extraBonus: '追加賞与',
    perMonth: '毎月の手取り',
    marginalRate: '限界税率',
    barInsurance: '労保・健保',
    barPension: '任意拠出',
    rowLaborInsurance: '労働保険',
    rowNhi: '全民健康保険（全民健保）',
    rowSuppNhi: '補充保険料',
    rowVolPension: '労働者任意拠出',
    rowEmployerPension: '労働者退職年金 (6%)',
    rowEmployerIns: '雇用主負担 労保・健保',
    rowEmployerTotal: '雇用主総人件費',
    donutTax: '税・社会保険',
    donutPension: '労働退職金',
    pensionBandTitle: '労退拠出上限',
    pensionEmpLabel: '雇用主拠出 (6%)',
    pensionRemLabel: '非課税任意拠出の残枠',
    pensionIneligible: '労退新制対象外',
    tiersCardTitle: '保険等級サマリー',
    tiersCardCta: '料率と基準を見る',
    tierLi: '労働保険 (勞保)',
    tierNhi: '健康保険 (健保)',
    tierLp: '労働退職金 (勞退)',
    tierCapFmt: '上限 {cap}',
    advVolPension: '労退任意拠出率（非課税控除）',
    advVolTaxSaved: '推定節税額：約 {amount} / 年',
    advNhiDependents: '被扶養者数（上限3人）',
    advDep0: '本人',
    advDep1: '+1人',
    advDep2: '+2人',
    advDep3: '+3人+',
    advIncludeEi: '就業保険（1%）に加入',
    advIncludeEiHint: '外国人労働者等はオフ切替可',
    advLpEligible: '労退新制対象（雇用主 6%）',
    advLpEligibleHint: '対象外の外国籍労働者はオフ',
    advExtraDeductions: '追加控除額',
    trColRangeNet: '課税所得純額',
    trColRangeNonRes: '月額支給区分',
    trColFormula: '累進速算式',
    trOver: '{start} 以上',
    trFormulaNet: '純額 × {ratePct}% − {diff}',
    trFormulaNetNoDiff: '純額 × {ratePct}%',
    trFormulaFlat: '支給総額 × {ratePct}%（源泉徴収）',
    trProvisionalNote:
      '注：2027年（民国116年）の総合所得税区分・控除額は2026年基準の継続が正式確定しており、労働保険・最低賃金も2027年公式表を使用します。全民健康保険料額表のみ未公表のため2026年公式基準を暫定適用しています。',
    trTableTitleNonRes: '非居住者（183日未満）源泉徴収税率',
    trUpToLabel: '{end} 以下',
    trRuleZeroTaxDetail:
      '基礎控除（免税額）{ex}（70歳以上 {senior}）＋標準控除 {stdS}（夫婦 {stdM}）＋給与所得特別控除 {sal}。',
    trRuleNonResDetail:
      '183日未満の滞在は控除対象外：月額支給総額が最低賃金（{minW}）の1.5倍（{th}）以下は 6%、超過時は全額 18% 源泉徴収。',
    trRuleLiDetail:
      '就業保険 1% 込み {withEi}%（就業保険なし {noEi}%）、本人 20%・事業主 70%・政府 10%；標準報酬上限 {cap}（{tiers}等級）。',
    trRuleNhiDetail:
      '第1類被用者の一般保険料率 5.17%（本人 30%・事業主 60%・政府 10%）；標準報酬月額 {floor}–{cap}、被扶養者上限 3 人。',
    trRuleSuppNhiDetail:
      '年間累計賞与が標準報酬月額の 4 倍を超える部分に 2.11% の補充保険料を課徴（単回上限 NT$10,000,000）。',
    trRuleLpDetail:
      '事業主が給与外で 6% 拠出、従業員は 0–6% の労働者任意拠出が可能（非課税）；月額上限 {cap}（年上限 NT$108,000）。',
    trRulesTitle: '控除・社会保険・法定基準の概要',
    trRuleDeductionsTitle: '基礎控除（免税額）・標準控除',
    trRuleLiTitle: '労働保険',
    trRuleNhiTitle: '全民健康保険（全民健保）',
    trRuleSuppNhiTitle: '補充保険料',
    trRuleLpTitle: '労働者退職年金 (6%)',
    trRuleNonResTitle: '非居住者（183日未満）',
    trCompareTitle: '2026 vs. 2027 年度比較',
    trColYear: '年度',
    trColMinWage: '最低賃金',
    trColSocialIns: '労保＋健保',
    trColDiff2026: '2026年比手取り',
    trColEmployerLp: '雇用主労退 (6%)',
    trBaselineTag: '基準年',
  },

  es: {
    taxYear: 'Año fiscal',
    monthlyBtn: 'Mensual',
    annualBtn: 'Anual',
    amountMonthly: 'Salario bruto mensual',
    amountAnnual: 'Salario bruto anual',
    unitMonth: 'TWD / mes',
    unitYear: 'TWD / año',
    optResident: 'Residente fiscal (≥183 días)',
    optNonResident: 'No residente (<183 días)',
    guaranteedMonths: 'Meses garantizados',
    unitMonths: 'meses',
    extraBonus: 'Bono extra',
    perMonth: 'Neto mensual',
    marginalRate: 'Tasa marginal',
    barInsurance: 'LI y NHI',
    barPension: 'Pensión vol.',
    rowLaborInsurance: 'Seguro laboral',
    rowNhi: 'Seguro Nacional de Salud (NHI)',
    rowSuppNhi: 'Cuota complementaria (NHI)',
    rowVolPension: 'Aporte voluntario de pensión',
    rowEmployerPension: 'Pensión laboral (6%)',
    rowEmployerIns: 'LI y NHI empleador',
    rowEmployerTotal: 'Costo total empleador',
    donutTax: 'Impuestos y seguros',
    donutPension: 'Pensión Laboral',
    pensionBandTitle: 'Tope de Pensión Laboral',
    pensionEmpLabel: 'Empleador (6%)',
    pensionRemLabel: 'Cupo voluntario exento',
    pensionIneligible: 'No elegible para pensión',
    tiersCardTitle: 'Niveles de Cotización',
    tiersCardCta: 'Ver tasas y umbrales',
    tierLi: 'Seguro Laboral (勞保)',
    tierNhi: 'NHI (健保)',
    tierLp: 'Pensión Laboral (勞退)',
    tierCapFmt: 'Tope {cap}',
    advVolPension: 'Aporte voluntario de pensión (exento)',
    advVolTaxSaved: 'Ahorro fiscal est.: ~{amount} / año',
    advNhiDependents: 'Familiares dependientes (máx. 3)',
    advDep0: 'Titular',
    advDep1: '+1',
    advDep2: '+2',
    advDep3: '+3+',
    advIncludeEi: 'Incluir 1% Seguro de Empleo',
    advIncludeEiHint: 'Desactivar para trabajadores extranjeros sin APRC',
    advLpEligible: 'Elegible para Pensión Laboral (6%)',
    advLpEligibleHint: 'Desactivar si está excluido del nuevo sistema',
    advExtraDeductions: 'Deducciones extra',
    trColRangeNet: 'Ingreso neto gravable',
    trColRangeNonRes: 'Pago mensual',
    trColFormula: 'Fórmula fiscal',
    trOver: '{start} o más',
    trFormulaNet: 'Neto × {ratePct}% − {diff}',
    trFormulaNetNoDiff: 'Neto × {ratePct}%',
    trFormulaFlat: 'Bruto × {ratePct}% (retención fija)',
    trProvisionalNote:
      'Nota: Los tramos y deducciones del Impuesto a la renta 2027 están confirmados oficialmente (sin cambios frente a 2026), junto con Seguro laboral y salario mínimo 2027. Solo la tabla NHI 2027 aplica provisionalmente la base 2026.',
    trTableTitleNonRes: 'Retención en la fuente — No residente (<183 días)',
    trUpToLabel: 'Hasta {end}',
    trRuleZeroTaxDetail:
      'Exención personal {ex} (70+: {senior}) + Deducción estándar {stdS} (casado {stdM}) + Deducción especial por ingresos salariales {sal}.',
    trRuleNonResDetail:
      'Estancia menor a 183 días sin deducciones: retención del 6% hasta 1.5× salario mínimo ({minW} → {th}) y 18% por encima.',
    trRuleLiDetail:
      '{withEi}% con 1% Seguro de empleo ({noEi}% sin él); 20% empleado / 70% empleador / 10% gobierno; base salarial máx. {cap} ({tiers} niveles).',
    trRuleNhiDetail:
      'Cuota básica categoría 1 del 5.17% (30% empleado / 60% empleador / 10% gobierno); base salarial {floor}–{cap}; máx. 3 dependientes.',
    trRuleSuppNhiDetail:
      'Bonos anuales acumulados que superen 4× la base salarial NHI pagan 2.11% de cuota complementaria (tope NT$10,000,000).',
    trRuleLpDetail:
      'El empleador aporta 6%; aporte voluntario de pensión 0–6% exento del impuesto a la renta; tope mensual {cap} (tope anual voluntario NT$108,000).',
    trRulesTitle: 'Deducciones, Seguros y Topes Legales',
    trRuleDeductionsTitle: 'Exención personal y deducción estándar',
    trRuleLiTitle: 'Seguro laboral',
    trRuleNhiTitle: 'Seguro Nacional de Salud (NHI)',
    trRuleSuppNhiTitle: 'Cuota complementaria (NHI)',
    trRuleLpTitle: 'Pensión laboral (6%)',
    trRuleNonResTitle: 'No residente (<183 días)',
    trCompareTitle: 'Comparación 2026 vs. 2027',
    trColYear: 'Año',
    trColMinWage: 'Salario mín.',
    trColSocialIns: 'LI + NHI',
    trColDiff2026: 'vs. neto 2026',
    trColEmployerLp: 'Pensión empl. (6%)',
    trBaselineTag: 'Base',
  },

  vi: {
    taxYear: 'Năm tính thuế',
    monthlyBtn: 'Tháng',
    annualBtn: 'Năm',
    amountMonthly: 'Lương gộp tháng',
    amountAnnual: 'Lương gộp năm',
    unitMonth: 'TWD / tháng',
    unitYear: 'TWD / năm',
    optResident: 'Người cư trú (≥183 ngày)',
    optNonResident: 'Người không cư trú (<183 ngày)',
    guaranteedMonths: 'Số tháng lương đảm bảo',
    unitMonths: 'tháng',
    extraBonus: 'Thưởng thêm',
    perMonth: 'Thực nhận tháng',
    marginalRate: 'Thuế suất biên',
    barInsurance: 'BH LĐ & YT',
    barPension: 'Hưu trí tự nguyện',
    rowLaborInsurance: 'Bảo hiểm lao động',
    rowNhi: 'Bảo hiểm y tế toàn dân (NHI)',
    rowSuppNhi: 'Phí bảo hiểm bổ sung (NHI)',
    rowVolPension: 'Tự nguyện đóng quỹ hưu trí',
    rowEmployerPension: 'Quỹ hưu trí lao động (6%)',
    rowEmployerIns: 'BH chủ sử dụng đóng',
    rowEmployerTotal: 'Tổng chi phí chủ sử dụng',
    donutTax: 'Thuế & bảo hiểm',
    donutPension: 'Hưu trí Lao động',
    pensionBandTitle: 'Trần Hưu Trí Lao Động',
    pensionEmpLabel: 'Chủ sử dụng (6%)',
    pensionRemLabel: 'Hạn mức tự nguyện miễn thuế còn lại',
    pensionIneligible: 'Không thuộc diện hưu trí mới',
    tiersCardTitle: 'Mức Đóng Bảo Hiểm',
    tiersCardCta: 'Xem biểu thuế & ngưỡng',
    tierLi: 'Bảo hiểm Lao động (勞保)',
    tierNhi: 'BHYT NHI (健保)',
    tierLp: 'Hưu trí Lao động (勞退)',
    tierCapFmt: 'Trần {cap}',
    advVolPension: 'Tỷ lệ hưu trí tự nguyện (miễn thuế)',
    advVolTaxSaved: 'Ước tính tiết kiệm thuế: ~{amount} / năm',
    advNhiDependents: 'Số lượng người thân (tối đa 3)',
    advDep0: 'Bản thân',
    advDep1: '+1',
    advDep2: '+2',
    advDep3: '+3+',
    advIncludeEi: 'Tham gia 1% Bảo hiểm việc làm',
    advIncludeEiHint: 'Lao động nước ngoài không có APRC có thể tắt',
    advLpEligible: 'Áp dụng Hưu trí Lao động (6%)',
    advLpEligibleHint: 'Tắt nếu không thuộc diện hệ thống hưu trí mới',
    advExtraDeductions: 'Khấu trừ bổ sung',
    trColRangeNet: 'Thu nhập chịu thuế ròng',
    trColRangeNonRes: 'Thu nhập tháng',
    trColFormula: 'Công thức tính thuế',
    trOver: 'Từ {start} trở lên',
    trFormulaNet: 'Ròng × {ratePct}% − {diff}',
    trFormulaNetNoDiff: 'Ròng × {ratePct}%',
    trFormulaFlat: 'Tổng nhận × {ratePct}% (khấu trừ tại nguồn)',
    trProvisionalNote:
      'Lưu ý: Biểu thuế thu nhập tổng hợp năm 2027 đã được chốt chính thức giữ nguyên như năm 2026 cùng bảng Bảo hiểm lao động và mức lương cơ bản 2027; chỉ bảng phân cấp mức đóng BHYT 2027 tạm áp dụng theo năm 2026.',
    trTableTitleNonRes: 'Người không cư trú (<183 ngày) — Khấu trừ trực tiếp tại nguồn',
    trUpToLabel: 'Từ {end} trở xuống',
    trRuleZeroTaxDetail:
      'Mức miễn thuế {ex} (70+: {senior}) + Khấu trừ tiêu chuẩn {stdS} (vợ chồng {stdM}) + Khấu trừ đặc biệt thu nhập tiền lương {sal}.',
    trRuleNonResDetail:
      'Cư trú dưới 183 ngày không áp dụng miễn trừ: khấu trừ 6% nếu lương tháng ≤ 1,5× mức lương cơ bản ({minW} → {th}), và 18% nếu vượt mức.',
    trRuleLiDetail:
      '{withEi}% gồm 1% Bảo hiểm việc làm ({noEi}% không gồm); tỷ lệ 20% NLĐ / 70% chủ thuê / 10% nhà nước; trần {cap} ({tiers} bậc).',
    trRuleNhiDetail:
      'Phí bảo hiểm thông thường nhóm 1 là 5,17% (30% NLĐ / 60% chủ thuê / 10% nhà nước); mức đóng {floor}–{cap}; người thân tối đa 3.',
    trRuleSuppNhiDetail:
      'Tổng tiền thưởng năm vượt quá 4 lần mức đóng bảo hiểm tháng chịu 2,11% phí bảo hiểm bổ sung (trần NT$10,000,000).',
    trRuleLpDetail:
      'Chủ thuê đóng thêm 6%; tự nguyện đóng quỹ hưu trí 0–6% được miễn thuế; trần lương tháng {cap} (trần tự nguyện năm NT$108,000).',
    trRulesTitle: 'Miễn Trừ, Bảo Hiểm & Ngưỡng Luật Định',
    trRuleDeductionsTitle: 'Mức miễn thuế & khấu trừ tiêu chuẩn',
    trRuleLiTitle: 'Bảo hiểm lao động',
    trRuleNhiTitle: 'Bảo hiểm y tế toàn dân (NHI)',
    trRuleSuppNhiTitle: 'Phí bảo hiểm bổ sung (NHI)',
    trRuleLpTitle: 'Quỹ hưu trí lao động (6%)',
    trRuleNonResTitle: 'Người không cư trú (<183 ngày)',
    trCompareTitle: 'So Sánh Năm 2026 vs. 2027',
    trColYear: 'Năm',
    trColMinWage: 'Lương tối thiểu',
    trColSocialIns: 'BH LĐ + YT',
    trColDiff2026: 'So với 2026',
    trColEmployerLp: 'Hưu trí chủ đóng (6%)',
    trBaselineTag: 'Năm gốc',
  },

  th: {
    taxYear: 'ปีภาษี',
    monthlyBtn: 'รายเดือน',
    annualBtn: 'รายปี',
    amountMonthly: 'เงินเดือนก่อนหักภาษี',
    amountAnnual: 'รายได้รวมต่อปี',
    unitMonth: 'TWD / เดือน',
    unitYear: 'TWD / ปี',
    optResident: 'ผู้มีถิ่นที่อยู่ (≥183 วัน)',
    optNonResident: 'ผู้ไม่มีถิ่นที่อยู่ (<183 วัน)',
    guaranteedMonths: 'จำนวนเดือนการันตี',
    unitMonths: 'เดือน',
    extraBonus: 'โบนัสเพิ่มเติม',
    perMonth: 'รับสุทธิต่อเดือน',
    marginalRate: 'อัตราภาษีส่วนเพิ่ม',
    barInsurance: 'ประกันแรงงาน/สุขภาพ',
    barPension: 'สมทบเกษียณสมัครใจ',
    rowLaborInsurance: 'ประกันภัยแรงงาน',
    rowNhi: 'ระบบประกันสุขภาพ (NHI)',
    rowSuppNhi: 'เงินสมทบค่าประกันสุขภาพเพิ่มเติม',
    rowVolPension: 'เงินสมทบกองทุนบำนาญภาคสมัครใจ',
    rowEmployerPension: 'กองทุนบำเหน็จบำนาญแรงงาน (6%)',
    rowEmployerIns: 'ประกันส่วนนายจ้าง',
    rowEmployerTotal: 'ต้นทุนนายจ้างรวม',
    donutTax: 'ภาษีและประกัน',
    donutPension: 'กองทุนเกษียณแรงงาน',
    pensionBandTitle: 'เพดานกองทุนเกษียณ',
    pensionEmpLabel: 'นายจ้างสมทบ (6%)',
    pensionRemLabel: 'สิทธิ์สมทบลดหย่อนคงเหลือ',
    pensionIneligible: 'ไม่อยู่ในระบบกองทุนเกษียณ',
    tiersCardTitle: 'ระดับฐานเงินเดือนประกัน',
    tiersCardCta: 'ดูอัตราและเพดาน',
    tierLi: 'ประกันแรงงาน (勞保)',
    tierNhi: 'ประกันสุขภาพ NHI (健保)',
    tierLp: 'กองทุนเกษียณ (勞退)',
    tierCapFmt: 'เพดาน {cap}',
    advVolPension: 'อัตราสะสมเกษียณสมัครใจ (ลดหย่อนภาษี)',
    advVolTaxSaved: 'ประหยัดภาษีประมาณ {amount} / ปี',
    advNhiDependents: 'จำนวนสมาชิกในครอบครัว (สูงสุด 3 คน)',
    advDep0: 'ตนเอง',
    advDep1: '+1',
    advDep2: '+2',
    advDep3: '+3+',
    advIncludeEi: 'ร่วมประกันการจ้างงาน 1%',
    advIncludeEiHint: 'แรงงานต่างชาติทั่วไปสามารถปิดได้',
    advLpEligible: 'เข้าร่วมกองทุนเกษียณใหม่ (6%)',
    advLpEligibleHint: 'ปิดหากไม่เข้าเกณฑ์กองทุนเกษียณใหม่',
    advExtraDeductions: 'ค่าลดหย่อนเพิ่มเติม',
    trColRangeNet: 'เงินได้สุทธิที่ต้องเสียภาษี',
    trColRangeNonRes: 'รายรับต่อเดือน',
    trColFormula: 'สูตรคำนวณภาษี',
    trOver: 'ตั้งแต่ {start} ขึ้นไป',
    trFormulaNet: 'สุทธิ × {ratePct}% − {diff}',
    trFormulaNetNoDiff: 'สุทธิ × {ratePct}%',
    trFormulaFlat: 'ยอดจ่าย × {ratePct}% (หัก ณ ที่จ่าย)',
    trProvisionalNote:
      'หมายเหตุ: ขั้นอัตราภาษีเงินได้บุคคลธรรมดาปี 2027 ประกาศใช้อัตราเดิมของปี 2026 อย่างเป็นทางการแล้ว พร้อมตารางประกันภัยแรงงานและค่าจ้างขั้นต่ำปี 2027 ส่วนตารางฐานคำนวณระบบประกันสุขภาพปี 2027 ใช้เกณฑ์ปี 2026 ชั่วคราว',
    trTableTitleNonRes: 'ผู้ไม่มีถิ่นที่อยู่ (<183 วัน) — หักภาษี ณ ที่จ่าย',
    trUpToLabel: 'ไม่เกิน {end}',
    trRuleZeroTaxDetail:
      'ค่าลดหย่อนส่วนตัว {ex} (70 ปีขึ้นไป {senior}) + ค่าลดหย่อนมาตรฐาน {stdS} (คู่สมรส {stdM}) + ค่าลดหย่อนพิเศษเงินเดือน {sal}',
    trRuleNonResDetail:
      'พำนักไม่ถึง 183 วันไม่ได้รับค่าลดหย่อน: หัก ณ ที่จ่าย 6% เมื่อรายรับเดือนไม่เกิน 1.5 เท่าของค่าจ้างขั้นต่ำ ({minW} → {th}) และ 18% เมื่อเกินเกณฑ์',
    trRuleLiDetail:
      'รวมประกันการจ้างงาน 1% เป็น {withEi}% (ไม่รวม {noEi}%) แบ่งจ่าย ลูกจ้าง 20% / นายจ้าง 70% / รัฐ 10% เพดาน {cap} ({tiers} ระดับ)',
    trRuleNhiDetail:
      'เงินสมทบทั่วไปกลุ่ม 1 อัตรา 5.17% (ลูกจ้าง 30% / นายจ้าง 60% / รัฐ 10%) ฐานเงินคำนวณ {floor}–{cap} สมาชิกในครอบครัวสูงสุด 3 คน',
    trRuleSuppNhiDetail:
      'โบนัสสะสมทั้งปีส่วนที่เกิน 4 เท่าของฐานเงินคำนวณค่าประกันสุขภาพ เสียเงินสมทบเพิ่มเติม 2.11% (เพดานครั้งละ NT$10,000,000)',
    trRuleLpDetail:
      'นายจ้างสมทบ 6% และลูกจ้างสมทบภาคสมัครใจ 0–6% ลดหย่อนภาษีได้ เพดานฐานเดือนละ {cap} (สูงสุดปีละ NT$108,000)',
    trRulesTitle: 'ค่าลดหย่อน ประกันภัยแรงงาน ระบบประกันสุขภาพ และเพดานกฎหมาย',
    trRuleDeductionsTitle: 'ค่าลดหย่อนส่วนตัวและมาตรฐาน',
    trRuleLiTitle: 'ประกันภัยแรงงาน',
    trRuleNhiTitle: 'ระบบประกันสุขภาพ (NHI)',
    trRuleSuppNhiTitle: 'เงินสมทบค่าประกันสุขภาพเพิ่มเติม',
    trRuleLpTitle: 'กองทุนบำเหน็จบำนาญแรงงาน (6%)',
    trRuleNonResTitle: 'ผู้ไม่มีถิ่นที่อยู่ (<183 วัน)',
    trCompareTitle: 'เปรียบเทียบปี 2026 vs. 2027',
    trColYear: 'ปีภาษี',
    trColMinWage: 'ค่าแรงขั้นต่ำ',
    trColSocialIns: 'ประกันแรงงาน+NHI',
    trColDiff2026: 'เทียบสุทธิ 2026',
    trColEmployerLp: 'นายจ้างสมทบ (6%)',
    trBaselineTag: 'ปีฐาน',
  },

  id: {
    taxYear: 'Tahun pajak',
    monthlyBtn: 'Bulanan',
    annualBtn: 'Tahunan',
    amountMonthly: 'Gaji kotor bulanan',
    amountAnnual: 'Gaji kotor tahunan',
    unitMonth: 'TWD / bln',
    unitYear: 'TWD / thn',
    optResident: 'Penduduk tetap (≥183 hari)',
    optNonResident: 'Non-penduduk tetap (<183 hari)',
    guaranteedMonths: 'Bulan terjamin',
    unitMonths: 'bln',
    extraBonus: 'Bonus tambahan',
    perMonth: 'Gaji bersih bulanan',
    marginalRate: 'Tarif marginal',
    barInsurance: 'LI & NHI',
    barPension: 'Pensiun sukarela',
    rowLaborInsurance: 'Asuransi Tenaga Kerja',
    rowNhi: 'Asuransi Kesehatan Nasional (NHI)',
    rowSuppNhi: 'Premi tambahan (NHI)',
    rowVolPension: 'Iuran pensiun sukarela karyawan',
    rowEmployerPension: 'Dana pensiun tenaga kerja (6%)',
    rowEmployerIns: 'LI & NHI pemberi kerja',
    rowEmployerTotal: 'Total biaya pemberi kerja',
    donutTax: 'Pajak & asuransi',
    donutPension: 'Dana Pensiun',
    pensionBandTitle: 'Batas Dana Pensiun',
    pensionEmpLabel: 'Pemberi kerja (6%)',
    pensionRemLabel: 'Sisa kuota bebas pajak',
    pensionIneligible: 'Tidak termasuk skema pensiun',
    tiersCardTitle: 'Tingkat Upah Asuransi',
    tiersCardCta: 'Lihat tarif & batas',
    tierLi: 'Asuransi Tenaga Kerja (勞保)',
    tierNhi: 'NHI (健保)',
    tierLp: 'Dana Pensiun (勞退)',
    tierCapFmt: 'Batas {cap}',
    advVolPension: 'Iuran pensiun sukarela (bebas pajak)',
    advVolTaxSaved: 'Est. hemat pajak: ~{amount} / thn',
    advNhiDependents: 'Jumlah anggota keluarga (maks. 3)',
    advDep0: 'Sendiri',
    advDep1: '+1',
    advDep2: '+2',
    advDep3: '+3+',
    advIncludeEi: 'Ikut Asuransi pekerjaan 1%',
    advIncludeEiHint: 'Matikan untuk pekerja migran / asing non-APRC',
    advLpEligible: 'Berhak atas Dana Pensiun (6%)',
    advLpEligibleHint: 'Matikan jika tidak termasuk sistem pensiun baru',
    advExtraDeductions: 'Pengurang tambahan',
    trColRangeNet: 'Penghasilan kena pajak bersih',
    trColRangeNonRes: 'Pembayaran bulanan',
    trColFormula: 'Rumus pajak',
    trOver: '{start} ke atas',
    trFormulaNet: 'Bersih × {ratePct}% − {diff}',
    trFormulaNetNoDiff: 'Bersih × {ratePct}%',
    trFormulaFlat: 'Bruto × {ratePct}% (potong final)',
    trProvisionalNote:
      'Catatan: Tarif pajak penghasilan menyeluruh 2027 telah ditetapkan resmi mengikuti standar 2026 bersama tabel Asuransi Tenaga Kerja & upah minimum 2027; hanya tabel NHI 2027 yang sementara menggunakan standar 2026.',
    trTableTitleNonRes: 'Non-penduduk tetap (<183 hari) — Dipotong langsung dari sumber',
    trUpToLabel: 'Hingga {end}',
    trRuleZeroTaxDetail:
      'PTKP {ex} (usia 70+: {senior}) + Potongan standar {stdS} (menikah {stdM}) + Potongan khusus penghasilan gaji {sal}.',
    trRuleNonResDetail:
      'Tinggal <183 hari tanpa potongan pajak: dipotong 6% untuk gaji bulanan ≤ 1,5× upah minimum ({minW} → {th}), dan 18% di atas batas.',
    trRuleLiDetail:
      '{withEi}% termasuk Asuransi pekerjaan 1% ({noEi}% tanpa); 20% karyawan / 70% majikan / 10% pemerintah; batas {cap} ({tiers} tingkat).',
    trRuleNhiDetail:
      'Premi umum kategori 1 sebesar 5,17% (30% karyawan / 60% majikan / 10% pemerintah); nilai tanggungan {floor}–{cap}; maks. 3 anggota keluarga.',
    trRuleSuppNhiDetail:
      'Bonus tahunan kumulatif di atas 4× nilai tanggungan NHI dikenakan premi tambahan 2,11% (batas NT$10,000,000).',
    trRuleLpDetail:
      'Majikan menyetor 6%; iuran pensiun sukarela karyawan 0–6% bebas pajak; batas bulanan {cap} (batas sukarela tahunan NT$108,000).',
    trRulesTitle: 'Potongan, Asuransi & Batas Hukum',
    trRuleDeductionsTitle: 'PTKP & Potongan Standar',
    trRuleLiTitle: 'Asuransi Tenaga Kerja',
    trRuleNhiTitle: 'Asuransi Kesehatan Nasional (NHI)',
    trRuleSuppNhiTitle: 'Premi tambahan (NHI)',
    trRuleLpTitle: 'Dana pensiun tenaga kerja (6%)',
    trRuleNonResTitle: 'Non-penduduk tetap (<183 hari)',
    trCompareTitle: 'Perbandingan 2026 vs. 2027',
    trColYear: 'Tahun',
    trColMinWage: 'Upah min.',
    trColSocialIns: 'LI + NHI',
    trColDiff2026: 'vs. bersih 2026',
    trColEmployerLp: 'Pensiun prsh (6%)',
    trBaselineTag: 'Dasar',
  },
});

/**
 * Unified Taiwan Salary Calculator labels — inherits exact AU PayGauge terminology
 * from src/i18n/*.js and overrides only Taiwan-specific statutory items.
 */
export function getTwCalcLabels(lang) {
  const code = normalizeLocale(lang);
  const { dict } = useTranslations(code);
  const ov = TW_LOCALE_OVERRIDES[code] ?? TW_LOCALE_OVERRIDES.en;
  const c = dict.calculator;

  return {
    // Inherited verbatim from AU PayGauge dictionary for 100% cross-country consistency
    heading: c.heading,
    residency: c.residency,
    takeHome: c.takeHome,
    effective: c.effective,
    barNet: c.barNet,
    barTax: c.barTax,
    colItem: c.colItem,
    colYear: c.colYear,
    colMonth: c.colMonth,
    rowGross: c.rowGross,
    rowTax: c.rowTax,
    rowNet: c.rowNet,
    advTitle: c.advTitle,
    dashEyebrow: c.dashEyebrow,
    sliderLabel: c.sliderLabel,
    donutTitle: c.donutTitle,
    donutCenterLabel: c.donutCenterLabel,
    donutNet: c.donutNet,
    insightsEyebrow: c.insightsEyebrow,
    taxCardTitle: c.taxCardTitle,
    taxCardLink: c.taxCardLink,
    // Taiwan-specific statutory terms
    provisionalNote: ov.trProvisionalNote,
    ...ov,
  };
}

/**
 * Unified Taiwan Tax Rates Explorer labels — inherits exact AU PayGauge terminology
 * from src/i18n/*.js and overrides only Taiwan-specific statutory items.
 */
export function getTwTaxRatesLabels(lang) {
  const code = normalizeLocale(lang);
  const { dict } = useTranslations(code);
  const ov = TW_LOCALE_OVERRIDES[code] ?? TW_LOCALE_OVERRIDES.en;
  const tr = dict.taxRates;

  return {
    heading: tr.heading,
    fyLabel: ov.taxYear,
    yearLabel: ov.taxYear,
    residencyLabel: tr.residencyLabel,
    optResident: ov.optResident,
    optNonResident: ov.optNonResident,
    salaryLabel: tr.salaryLabel,
    unitYear: ov.unitYear,
    heroKicker: tr.heroKicker,
    statEffective: tr.statEffective,
    statIncomeTax: tr.statIncomeTax,
    statTakeHome: tr.statTakeHome,
    chartTitle: tr.chartTitle,
    chartLegendMarginal: tr.chartLegendMarginal,
    chartLegendEffective: tr.chartLegendEffective,
    sliderLabel: tr.sliderLabel,
    tableTitle: tr.tableTitle,
    tableTitleNonRes: ov.trTableTitleNonRes,
    colRange: ov.trColRangeNet,
    colRangeNet: ov.trColRangeNet,
    colRangeNonRes: ov.trColRangeNonRes,
    colRate: tr.colRate,
    colFormula: ov.trColFormula,
    badgeCurrent: tr.badgeCurrent,
    upToLabel: ov.trUpToLabel,
    overLabel: ov.trOver,
    overTemplate: ov.trOver,
    formulaNet: ov.trFormulaNet,
    formulaNetNoDiff: ov.trFormulaNetNoDiff,
    formulaFlat: ov.trFormulaFlat,
    provisionalNote: ov.trProvisionalNote,
    rulesTitle: ov.trRulesTitle,
    ruleZeroTaxTitle: ov.trRuleDeductionsTitle,
    ruleZeroTaxDetail: ov.trRuleZeroTaxDetail,
    ruleDeductionsTitle: ov.trRuleDeductionsTitle,
    ruleLiTitle: ov.trRuleLiTitle,
    ruleLiDetail: ov.trRuleLiDetail,
    ruleNhiTitle: ov.trRuleNhiTitle,
    ruleNhiDetail: ov.trRuleNhiDetail,
    ruleSuppNhiTitle: ov.trRuleSuppNhiTitle,
    ruleSuppNhiDetail: ov.trRuleSuppNhiDetail,
    ruleLpTitle: ov.trRuleLpTitle,
    ruleLpDetail: ov.trRuleLpDetail,
    ruleNonResTitle: ov.trRuleNonResTitle,
    ruleNonResDetail: ov.trRuleNonResDetail,
    compareTitle: ov.trCompareTitle,
    colYear: ov.trColYear,
    colMinWage: ov.trColMinWage,
    colMarginal: tr.colMarginal,
    colIncomeTax: tr.colIncomeTax,
    colSocialIns: ov.trColSocialIns,
    colTakeHome: tr.colTakeHome,
    colDiff2026: ov.trColDiff2026,
    colEmployerLp: ov.trColEmployerLp,
    baselineTag: ov.trBaselineTag,
    pageTitle: dict.meta.twTaxRatesTitle,
  };
}

export function formatTwBracketRange(lang, min, max, isNonResident = false) {
  const l = getTwTaxRatesLabels(lang);
  if (isNonResident) {
    if (max === null) return l.overTemplate.replace('{start}', formatTwd(min));
    return `≤ ${formatTwd(max)}`;
  }
  const start = min <= 0 ? 'NT$0' : formatTwd(min);
  if (max === null) {
    return l.overTemplate.replace('{start}', start);
  }
  return `${start} – ${formatTwd(max)}`;
}

export function formatTwBracketFormula(lang, row) {
  const l = getTwTaxRatesLabels(lang);
  if (row.isNonResident) {
    return l.formulaFlat.replace('{ratePct}', row.ratePct);
  }
  if (row.progressiveDifference > 0) {
    return l.formulaNet
      .replace('{ratePct}', row.ratePct)
      .replace('{diff}', formatTwd(row.progressiveDifference));
  }
  return l.formulaNetNoDiff.replace('{ratePct}', row.ratePct);
}

/**
 * Format the 6 statutory rules cards on /tw/tax-rates dynamically from `getTwTaxRatesSnapshot()`,
 * matching AU's formatRuleCardsCopy() structure and visual hierarchy 1:1.
 */
export function formatTwRuleCardsCopy(lang, snapshot) {
  const code = normalizeLocale(lang);
  const l = getTwTaxRatesLabels(code);
  const { table, taxSchedule, nhiSchedule, residency } = snapshot;
  const baseSingle =
    taxSchedule.exemption.general +
    taxSchedule.standardDeduction.single +
    taxSchedule.specialDeductions.salary;
  const li = table.laborInsurance;
  const lp = table.laborPension;
  const nr = table.nonResidentWithholding;
  const app = snapshot.calc?.applicable ?? {
    exemptionsAndDeductions: residency === 'resident',
    nonResidentWithholding: residency === 'nonResident',
    laborInsurance: true,
    nhiStandard: true,
    nhiSupplementary: true,
  };
  const nhiRate = nhiSchedule.generalRate ?? nhiSchedule.rate;
  const liCap = li.maxInsuredSalary ?? li.tiers[li.tiers.length - 1]?.insuredSalary ?? 0;
  const nhiCap =
    nhiSchedule.maxInsuredAmount ??
    nhiSchedule.tiers[nhiSchedule.tiers.length - 1]?.insuredAmount ??
    0;
  const lpCap = lp.maxMonthlyInsuredWage ?? lp.maxInsuredWage ?? 150000;

  const d1 = {
    'zh-TW': `單身上班族基本免稅門檻：免稅額 ${formatTwd(taxSchedule.exemption.general)}＋標準扣除額 ${formatTwd(taxSchedule.standardDeduction.single)}（配偶合併 ${formatTwd(taxSchedule.standardDeduction.married)}）＋薪資所得特別扣除額 ${formatTwd(taxSchedule.specialDeductions.salary)}。`,
    'zh-CN': `单身上班族基本免税门槛：免税额 ${formatTwd(taxSchedule.exemption.general)}＋标准扣除额 ${formatTwd(taxSchedule.standardDeduction.single)}（配偶合并 ${formatTwd(taxSchedule.standardDeduction.married)}）＋薪资所得特别扣除额 ${formatTwd(taxSchedule.specialDeductions.salary)}。`,
    ko: `싱글 근로자 기본 공제 합계: 면세액 ${formatTwd(taxSchedule.exemption.general)} + 표준공제액 ${formatTwd(taxSchedule.standardDeduction.single)} (부부합산 ${formatTwd(taxSchedule.standardDeduction.married)}) + 근로소득 특별공제액 ${formatTwd(taxSchedule.specialDeductions.salary)}.`,
    ja: `単身給与所得者の基礎控除合計：免税額 ${formatTwd(taxSchedule.exemption.general)}＋標準控除 ${formatTwd(taxSchedule.standardDeduction.single)}（夫婦合算 ${formatTwd(taxSchedule.standardDeduction.married)}）＋給与所得特別控除 ${formatTwd(taxSchedule.specialDeductions.salary)}。`,
    es: `Umbral libre base (soltero): exención personal ${formatTwd(taxSchedule.exemption.general)} + deducción estándar ${formatTwd(taxSchedule.standardDeduction.single)} (casado ${formatTwd(taxSchedule.standardDeduction.married)}) + deducción salarial ${formatTwd(taxSchedule.specialDeductions.salary)}.`,
    vi: `Ngưỡng miễn thuế cơ bản (độc thân): mức miễn thuế ${formatTwd(taxSchedule.exemption.general)} + khấu trừ tiêu chuẩn ${formatTwd(taxSchedule.standardDeduction.single)} (vợ chồng ${formatTwd(taxSchedule.standardDeduction.married)}) + khấu trừ đặc biệt thu nhập tiền lương ${formatTwd(taxSchedule.specialDeductions.salary)}.`,
    th: `เกณฑ์ยกเว้นภาษีขั้นพื้นฐาน (โสด): ค่าลดหย่อนส่วนตัว ${formatTwd(taxSchedule.exemption.general)} + ค่าลดหย่อนมาตรฐาน ${formatTwd(taxSchedule.standardDeduction.single)} (คู่สมรส ${formatTwd(taxSchedule.standardDeduction.married)}) + เงินเดือน ${formatTwd(taxSchedule.specialDeductions.salary)}`,
    id: `Batas bebas pajak dasar (lajang): PTKP ${formatTwd(taxSchedule.exemption.general)} + potongan standar ${formatTwd(taxSchedule.standardDeduction.single)} (menikah ${formatTwd(taxSchedule.standardDeduction.married)}) + potongan khusus gaji ${formatTwd(taxSchedule.specialDeductions.salary)}.`,
    en: `Single employee tax-free base: Exemptions ${formatTwd(taxSchedule.exemption.general)} + Standard Deduction ${formatTwd(taxSchedule.standardDeduction.single)} (married ${formatTwd(taxSchedule.standardDeduction.married)}) + Special Deduction for Employment Income ${formatTwd(taxSchedule.specialDeductions.salary)}.`,
  };

  const d2 = {
    'zh-TW': `普通事故 ${(li.ordinaryRate * 100).toFixed(1)}%＋就業保險 ${(li.employmentInsuranceRate * 100).toFixed(0)}%（合計 ${(li.combinedRate * 100).toFixed(1)}%），勞工負擔 20%、雇主 70%、政府 10%；投保薪資上限 ${formatTwd(liCap)}（${li.tiers.length} 級）。`,
    'zh-CN': `普通事故 ${(li.ordinaryRate * 100).toFixed(1)}%＋就业保险 ${(li.employmentInsuranceRate * 100).toFixed(0)}%（合计 ${(li.combinedRate * 100).toFixed(1)}%），劳工负担 20%、雇主 70%、政府 10%；投保薪资上限 ${formatTwd(liCap)}（${li.tiers.length} 级）。`,
    ko: `일반사고 ${(li.ordinaryRate * 100).toFixed(1)}% + 고용보험 ${(li.employmentInsuranceRate * 100).toFixed(0)}% (합계 ${(li.combinedRate * 100).toFixed(1)}%), 근로자 20%·고용주 70%·정부 10% 분담; 월 상한 ${formatTwd(liCap)}.`,
    ja: `普通事故 ${(li.ordinaryRate * 100).toFixed(1)}%＋就業保険 ${(li.employmentInsuranceRate * 100).toFixed(0)}%（合計 ${(li.combinedRate * 100).toFixed(1)}%）、本人 20%・事業主 70%・政府 10% 負担；月給上限 ${formatTwd(liCap)}。`,
    es: `Ordinario ${(li.ordinaryRate * 100).toFixed(1)}% + seguro de empleo ${(li.employmentInsuranceRate * 100).toFixed(0)}% (total ${(li.combinedRate * 100).toFixed(1)}%), reparto 20% empleado / 70% empleador / 10% gobierno; tope mensual ${formatTwd(liCap)}.`,
    vi: `Thông thường ${(li.ordinaryRate * 100).toFixed(1)}% + bảo hiểm việc làm ${(li.employmentInsuranceRate * 100).toFixed(0)}% (tổng ${(li.combinedRate * 100).toFixed(1)}%), tỷ lệ 20% NLĐ / 70% chủ thuê / 10% nhà nước; trần tháng ${formatTwd(liCap)}.`,
    th: `กรณีทั่วไป ${(li.ordinaryRate * 100).toFixed(1)}% + ประกันการจ้างงาน ${(li.employmentInsuranceRate * 100).toFixed(0)}% (รวม ${(li.combinedRate * 100).toFixed(1)}%) แบ่งจ่าย ลูกจ้าง 20% / นายจ้าง 70% / รัฐ 10% เพดาน ${formatTwd(liCap)}/เดือน`,
    id: `Umum ${(li.ordinaryRate * 100).toFixed(1)}% + asuransi pekerjaan ${(li.employmentInsuranceRate * 100).toFixed(0)}% (total ${(li.combinedRate * 100).toFixed(1)}%), porsi 20% karyawan / 70% majikan / 10% pemerintah; batas bulanan ${formatTwd(liCap)}.`,
    en: `Ordinary ${(li.ordinaryRate * 100).toFixed(1)}% + Employment Insurance ${(li.employmentInsuranceRate * 100).toFixed(0)}% (${(li.combinedRate * 100).toFixed(1)}% total), split 20% employee / 70% employer / 10% gov; monthly cap ${formatTwd(liCap)}.`,
  };

  const d3 = {
    'zh-TW': `第一類公、民營受僱者費率 ${(nhiRate * 100).toFixed(2)}%，勞工自付 30%、雇主 60%、政府 10%；眷屬超過 3 口以 3 口計，投保金額上限 ${formatTwd(nhiCap)}。`,
    'zh-CN': `第一类公、民营受雇者费率 ${(nhiRate * 100).toFixed(2)}%，劳工自付 30%、雇主 60%、政府 10%；眷属超过 3 口以 3 口计，投保金额上限 ${formatTwd(nhiCap)}。`,
    ko: `제1류 직장가입자 요율 ${(nhiRate * 100).toFixed(2)}% (본인 30%·고용주 60%·정부 10%); 부양가족 최대 3명까지 부과, 월 상한 ${formatTwd(nhiCap)}.`,
    ja: `第1類被用者料率 ${(nhiRate * 100).toFixed(2)}%（本人 30%・事業主 60%・政府 10%）；被扶養者は最大 3 人まで計上、標準報酬月額上限 ${formatTwd(nhiCap)}。`,
    es: `Cuota básica categoría 1 de ${(nhiRate * 100).toFixed(2)}% (30% empleado / 60% empleador / 10% gobierno); dependientes con tope de 3, base salarial máxima ${formatTwd(nhiCap)}.`,
    vi: `Phí bảo hiểm thông thường nhóm 1 là ${(nhiRate * 100).toFixed(2)}% (30% NLĐ / 60% chủ thuê / 10% nhà nước); người thân tính tối đa 3 người, trần tháng ${formatTwd(nhiCap)}.`,
    th: `เงินสมทบทั่วไปกลุ่ม 1 อัตรา ${(nhiRate * 100).toFixed(2)}% (ลูกจ้าง 30% / นายจ้าง 60% / รัฐ 10%) สมาชิกในครอบครัวสูงสุด 3 คน เพดาน ${formatTwd(nhiCap)}/เดือน`,
    id: `Premi umum kategori 1 sebesar ${(nhiRate * 100).toFixed(2)}% (30% karyawan / 60% majikan / 10% pemerintah); anggota keluarga maks. 3 orang, batas bulanan ${formatTwd(nhiCap)}.`,
    en: `Category 1 Standard Premium rate ${(nhiRate * 100).toFixed(2)}% (30% employee / 60% employer / 10% gov); dependents capped at 3; monthly Salary Basis cap ${formatTwd(nhiCap)}.`,
  };

  const d4 = {
    'zh-TW': `同年度累計獎金超過當月健保投保金額 ${nhiSchedule.supplementary.bonusMultiplier} 倍之超出部分，計收 ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% 補充保費（單次計費上限 ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}）。`,
    'zh-CN': `同年度累计奖金超过当月健保投保金额 ${nhiSchedule.supplementary.bonusMultiplier} 倍之超出部分，计收 ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% 补充保费（单次计费上限 ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}）。`,
    ko: `동일 연도 누적 상여금이 월 보수월액의 ${nhiSchedule.supplementary.bonusMultiplier}배를 초과하는 금액에 ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% 부과 (1회 상한 ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}).`,
    ja: `年間累計賞与が標準報酬月額の ${nhiSchedule.supplementary.bonusMultiplier} 倍を超える部分に ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% 課徴（単回上限 ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}）。`,
    es: `Bonos acumulados anuales que superen ${nhiSchedule.supplementary.bonusMultiplier}× la base salarial NHI pagan ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% de cuota complementaria (tope ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}).`,
    vi: `Tổng thưởng năm vượt quá ${nhiSchedule.supplementary.bonusMultiplier} lần mức đóng bảo hiểm tháng chịu phí bổ sung ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% phần vượt (trần ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}).`,
    th: `โบนัสสะสมทั้งปีส่วนที่เกิน ${nhiSchedule.supplementary.bonusMultiplier} เท่าของฐานเงินคำนวณค่าประกัน เสียเงินสมทบเพิ่มเติม ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% (เพดานครั้งละ ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)})`,
    id: `Bonus tahunan kumulatif di atas ${nhiSchedule.supplementary.bonusMultiplier}× nilai tanggungan NHI dikenakan premi tambahan ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% (batas ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}).`,
    en: `Cumulative annual bonuses exceeding ${nhiSchedule.supplementary.bonusMultiplier}× monthly NHI Salary Basis incur ${(nhiSchedule.supplementary.rate * 100).toFixed(2)}% Supplementary Premium (capped at ${formatTwd(nhiSchedule.supplementary.singlePaymentCap)}).`,
  };

  const d5 = {
    'zh-TW': `雇主依法另行提撥 6%（不扣員工薪資），勞工另可自願提繳 0–6% 並自當年度綜所稅總額全額免稅扣除；月提繳工資上限 ${formatTwd(lpCap)}（年自提上限 NT$108,000）。`,
    'zh-CN': `雇主依法另行提拨 6%（不扣员工薪资），劳工另可自愿提缴 0–6% 并自当年度综所税总额全额免税扣除；月提缴工资上限 ${formatTwd(lpCap)}（年自提上限 NT$108,000）。`,
    ko: `고용주 법정 6% 추가 적립(급여 외), 근로자 0–6% 자발적 납입분은 연 종합소득세 전액 비과세 공제; 월 기준 상한 ${formatTwd(lpCap)} (연 자발납입 상한 NT$108,000).`,
    ja: `事業主が給与外で 6% 拠出、従業員は 0–6% の労働者任意拠出が可能（全額所得控除対象）；月額基準上限 ${formatTwd(lpCap)}（年間任意拠出上限 NT$108,000）。`,
    es: `El empleador aporta 6% adicional; el empleado puede realizar un aporte voluntario de pensión (0–6%) exento; tope salarial mensual ${formatTwd(lpCap)} (tope anual voluntario NT$108,000).`,
    vi: `Chủ thuê đóng thêm 6%; người lao động có thể tự nguyện đóng quỹ hưu trí 0–6% được miễn thuế; trần lương tháng ${formatTwd(lpCap)} (trần tự nguyện năm NT$108,000).`,
    th: `นายจ้างสมทบเพิ่ม 6% และลูกจ้างสามารถสมทบภาคสมัครใจ 0–6% เพื่อหักลดหย่อนภาษีได้ เพดานฐานเดือนละ ${formatTwd(lpCap)} (สูงสุดปีละ NT$108,000)`,
    id: `Majikan menyetor 6% di luar gaji; karyawan dapat menyetor iuran pensiun sukarela 0–6% bebas pajak; batas upah bulanan ${formatTwd(lpCap)} (batas sukarela tahunan NT$108,000).`,
    en: `Employer contributes 6% on top of salary; employees may make Voluntary Labor Pension Contributions (0–6%) tax-exempt; monthly wage cap ${formatTwd(lpCap)} (NT$108,000/yr voluntary cap).`,
  };

  const d6 = {
    'zh-TW': `同一課稅年度在臺居留未滿 183 天者不適用免稅額與扣除額：單月薪資給付總額在最低工資 1.5 倍（${formatTwd(nr.threshold)}）以下扣繳 6%，超過則全額扣繳 18%。`,
    'zh-CN': `同一课税年度在台居留未满 183 天者不适用免税额与扣除额：单月薪资给付总额在最低工资 1.5 倍（${formatTwd(nr.threshold)}）以下扣缴 6%，超过则全额扣缴 18%。`,
    ko: `과세연도 내 대만 체류 183일 미만자는 공제 미적용: 월 총지급액이 최저임금 1.5배(${formatTwd(nr.threshold)}) 이하 6%, 초과 시 전액 18% 원천징수.`,
    ja: `同一課税年度の滞在183日未満は控除対象外：月額支給総額が最低賃金1.5倍（${formatTwd(nr.threshold)}）以下は 6%、超過時は全額 18% 源泉徴収。`,
    es: `Estancia menor a 183 días en el año fiscal sin exenciones ni deducciones: retención fija del 6% hasta 1.5× el salario mínimo (${formatTwd(nr.threshold)}/mes) y 18% por encima.`,
    vi: `Cư trú dưới 183 ngày/năm không áp dụng miễn trừ: khấu trừ trực tiếp tại nguồn 6% nếu lương tháng ≤ 1,5× mức lương cơ bản (${formatTwd(nr.threshold)}), và 18% nếu vượt mức.`,
    th: `พำนักไม่ถึง 183 วันในปีภาษีไม่ได้รับค่าลดหย่อน: หักภาษี ณ ที่จ่าย 6% เมื่อรายรับเดือนไม่เกิน 1.5 เท่าของค่าจ้างขั้นต่ำ (${formatTwd(nr.threshold)}) และ 18% เมื่อเกินเกณฑ์`,
    id: `Tinggal <183 hari/tahun tanpa potongan pajak: dipotong langsung 6% untuk gaji bulanan ≤ 1,5× upah minimum (${formatTwd(nr.threshold)}), dan 18% di atas batas.`,
    en: `Stays under 183 days in a taxable year get no exemptions or deductions: flat 6% Tax Withheld at Source for monthly pay ≤ 1.5× Minimum Wage (${formatTwd(nr.threshold)}), or 18% above it.`,
  };

  const allCards = [
    {
      id: 'deductions',
      visible: app.exemptionsAndDeductions,
      title: l.ruleDeductionsTitle,
      headline: formatTwd(baseSingle),
      detail: d1[code] ?? d1.en,
      accent: 'accent',
    },
    {
      id: 'non-res',
      visible: app.nonResidentWithholding,
      title: l.ruleNonResTitle,
      headline: formatTwd(nr.threshold),
      detail: d6[code] ?? d6.en,
      accent: 'accent',
    },
    {
      id: 'li',
      visible: app.laborInsurance,
      title: l.ruleLiTitle,
      headline: `${(li.combinedRate * 100).toFixed(1)}%`,
      detail: d2[code] ?? d2.en,
      accent: 'default',
    },
    {
      id: 'nhi',
      visible: app.nhiStandard,
      title: l.ruleNhiTitle,
      headline: `${(nhiRate * 100).toFixed(2)}%`,
      detail: d3[code] ?? d3.en,
      accent: 'default',
    },
    {
      id: 'supp-nhi',
      visible: app.nhiSupplementary,
      title: l.ruleSuppNhiTitle,
      headline: `${(nhiSchedule.supplementary.rate * 100).toFixed(2)}%`,
      detail: d4[code] ?? d4.en,
      accent: 'default',
    },
    {
      id: 'lp',
      visible: true,
      title: l.ruleLpTitle,
      headline: '6% + 6%',
      detail: d5[code] ?? d5.en,
      accent: 'super',
    },
  ];

  return allCards.filter((card) => card.visible);
}
