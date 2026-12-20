// src/lib/tw-ui/tw-tax-allocation-i18n.js
// 9-locale UI copy, official 9-function Taiwan budget names, budget-stage badges,
// and single-source-of-truth tax-to-allocation bridge for /tw/tax-allocation & /tw Bento card.

import {
  DEFAULT_TW_TAX_YEAR,
  SUPPORTED_TW_TAX_YEARS,
  calculateTwSalary,
  formatTwd,
} from '../tw/tw-tax.js';
import { calculateHistoricalTwIncomeTax } from '../tw/tw-historical-tax-data.js';
import {
  LATEST_TW_BUDGET_YEAR,
  TW_BUDGET_YEARS,
  calculateTwTaxAllocation,
  normalizeTwBudgetYear,
} from '../tw/tw-tax-allocation.js';
import { normalizeLocale, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';

export const DEFAULT_TW_TAX_ALLOCATION_SALARY = 1200000;

export function formatTwdWhole(n, opts = {}) {
  return formatTwd(Math.round(Number.isFinite(Number(n)) ? Number(n) : 0), opts);
}

export function formatTwd2(n, { showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'NT$' : '$');
  const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
  const sign = safe < 0 ? '-' : '';
  return (
    sign +
    sym +
    Math.abs(safe).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

/**
 * Official 9 Central Government General Budget expenditure functions (歲出政事別)
 * localized across all 9 supported locales.
 */
const TW_BUDGET_CATEGORY_NAMES = Object.freeze({
  'zh-TW': {
    'social-welfare': { full: '社會福利支出', short: '社會福利' },
    'education-science-culture': { full: '教育科學文化支出', short: '教育科學文化' },
    'economic-development': { full: '經濟發展支出', short: '經濟發展' },
    'national-defense': { full: '國防支出', short: '國防支出' },
    'general-administration': { full: '一般政務支出', short: '一般政務' },
    'retirement-and-condolence': { full: '退休撫卹支出', short: '退休撫卹' },
    'debt-obligations': { full: '債務支出', short: '債務支出' },
    'general-subsidies-and-others': { full: '一般補助及其他支出', short: '一般補助及其他' },
    'community-development-environment': { full: '社區發展及環境保護支出', short: '社區與環保' },
  },
  'zh-CN': {
    'social-welfare': { full: '社会福利支出', short: '社会福利' },
    'education-science-culture': { full: '教育科学文化支出', short: '教育科学文化' },
    'economic-development': { full: '经济发展支出', short: '经济发展' },
    'national-defense': { full: '国防支出', short: '国防支出' },
    'general-administration': { full: '一般政务支出', short: '一般政务' },
    'retirement-and-condolence': { full: '退休抚恤支出', short: '退休抚恤' },
    'debt-obligations': { full: '债务支出', short: '债务支出' },
    'general-subsidies-and-others': { full: '一般补助及其他支出', short: '一般补助及其他' },
    'community-development-environment': { full: '社区发展及环境保护支出', short: '社区与环保' },
  },
  en: {
    'social-welfare': { full: 'Social Welfare', short: 'Social Welfare' },
    'education-science-culture': { full: 'Education, Science and Culture', short: 'Education & Science' },
    'economic-development': { full: 'Economic Development', short: 'Economic Dev.' },
    'national-defense': { full: 'National Defense', short: 'National Defense' },
    'general-administration': { full: 'General Administration', short: 'General Admin' },
    'retirement-and-condolence': { full: 'Retirement and Condolence', short: 'Retirement' },
    'debt-obligations': { full: 'Obligations (Debt Service)', short: 'Debt Service' },
    'general-subsidies-and-others': { full: 'General Subsidies and Other Expenditures', short: 'Subsidies & Other' },
    'community-development-environment': { full: 'Community Development and Environmental Protection', short: 'Community & Env.' },
  },
  ko: {
    'social-welfare': { full: '사회복지 지출', short: '사회복지' },
    'education-science-culture': { full: '교육·과학·문화 지출', short: '교육·과학·문화' },
    'economic-development': { full: '경제발전 지출', short: '경제발전' },
    'national-defense': { full: '국방 지출', short: '국방' },
    'general-administration': { full: '일반정무 지출', short: '일반정무' },
    'retirement-and-condolence': { full: '퇴직·보훈 지출', short: '퇴직·보훈' },
    'debt-obligations': { full: '채무 상환 지출', short: '채무 지출' },
    'general-subsidies-and-others': { full: '일반보조 및 기타 지출', short: '일반보조·기타' },
    'community-development-environment': { full: '지역사회개발 및 환경보호 지출', short: '지역·환경보호' },
  },
  ja: {
    'social-welfare': { full: '社会福祉支出', short: '社会福祉' },
    'education-science-culture': { full: '教育科学文化支出', short: '教育科学文化' },
    'economic-development': { full: '経済発展支出', short: '経済発展' },
    'national-defense': { full: '国防支出', short: '国防' },
    'general-administration': { full: '一般政務支出', short: '一般政務' },
    'retirement-and-condolence': { full: '退職・恩給支出', short: '退職・恩給' },
    'debt-obligations': { full: '債務支出', short: '債務支出' },
    'general-subsidies-and-others': { full: '一般補助およびその他支出', short: '一般補助・その他' },
    'community-development-environment': { full: '地域開発および環境保護支出', short: '地域・環境保護' },
  },
  es: {
    'social-welfare': { full: 'Bienestar social', short: 'Bienestar social' },
    'education-science-culture': { full: 'Educación, ciencia y cultura', short: 'Educación y ciencia' },
    'economic-development': { full: 'Desarrollo económico', short: 'Desarrollo econ.' },
    'national-defense': { full: 'Defensa nacional', short: 'Defensa nacional' },
    'general-administration': { full: 'Administración general', short: 'Admin. general' },
    'retirement-and-condolence': { full: 'Jubilación y pensiones', short: 'Jubilación' },
    'debt-obligations': { full: 'Servicio de la deuda', short: 'Deuda pública' },
    'general-subsidies-and-others': { full: 'Subsidios generales y otros', short: 'Subsidios y otros' },
    'community-development-environment': { full: 'Desarrollo comunitario y medio ambiente', short: 'Comunidad y amb.' },
  },
  vi: {
    'social-welfare': { full: 'Chi phúc lợi xã hội', short: 'Phúc lợi xã hội' },
    'education-science-culture': { full: 'Chi giáo dục, khoa học và văn hóa', short: 'Giáo dục & KH' },
    'economic-development': { full: 'Chi phát triển kinh tế', short: 'Phát triển kinh tế' },
    'national-defense': { full: 'Chi quốc phòng', short: 'Quốc phòng' },
    'general-administration': { full: 'Chi hành chính chung', short: 'Hành chính chung' },
    'retirement-and-condolence': { full: 'Chi hưu trí và trợ cấp', short: 'Hưu trí & trợ cấp' },
    'debt-obligations': { full: 'Chi trả nợ công', short: 'Trả nợ công' },
    'general-subsidies-and-others': { full: 'Chi trợ cấp chung và chi khác', short: 'Trợ cấp & khác' },
    'community-development-environment': { full: 'Chi phát triển cộng đồng và môi trường', short: 'Cộng đồng & MT' },
  },
  th: {
    'social-welfare': { full: 'รายจ่ายสวัสดิการสังคม', short: 'สวัสดิการสังคม' },
    'education-science-culture': { full: 'รายจ่ายการศึกษา วิทยาศาสตร์ และวัฒนธรรม', short: 'การศึกษาและวิทย์' },
    'economic-development': { full: 'รายจ่ายพัฒนาเศรษฐกิจ', short: 'พัฒนาเศรษฐกิจ' },
    'national-defense': { full: 'รายจ่ายป้องกันประเทศ', short: 'ป้องกันประเทศ' },
    'general-administration': { full: 'รายจ่ายบริหารงานทั่วไป', short: 'บริหารทั่วไป' },
    'retirement-and-condolence': { full: 'รายจ่ายบำเหน็จบำนาญ', short: 'บำเหน็จบำนาญ' },
    'debt-obligations': { full: 'รายจ่ายชำระหนี้สาธารณะ', short: 'ชำระหนี้' },
    'general-subsidies-and-others': { full: 'รายจ่ายเงินอุดหนุนทั่วไปและอื่นๆ', short: 'เงินอุดหนุนและอื่นๆ' },
    'community-development-environment': { full: 'รายจ่ายพัฒนาชุมชนและสิ่งแวดล้อม', short: 'ชุมชนและสิ่งแวดล้อม' },
  },
  id: {
    'social-welfare': { full: 'Kesejahteraan sosial', short: 'Kesejahteraan' },
    'education-science-culture': { full: 'Pendidikan, sains, dan budaya', short: 'Pendidikan & Sains' },
    'economic-development': { full: 'Pembangunan ekonomi', short: 'Pembangunan Ekon.' },
    'national-defense': { full: 'Pertahanan nasional', short: 'Pertahanan' },
    'general-administration': { full: 'Administrasi umum', short: 'Admin. umum' },
    'retirement-and-condolence': { full: 'Pensiun dan santunan', short: 'Pensiun' },
    'debt-obligations': { full: 'Kewajiban utang', short: 'Layanan utang' },
    'general-subsidies-and-others': { full: 'Subsidi umum dan lainnya', short: 'Subsidi & lainnya' },
    'community-development-environment': { full: 'Pengembangan komunitas & lingkungan', short: 'Komunitas & Lingk.' },
  },
});

export function getTwBudgetCategoryDisplayName(cat, lang = 'en') {
  const code = normalizeLocale(lang);
  const map = TW_BUDGET_CATEGORY_NAMES[code] ?? TW_BUDGET_CATEGORY_NAMES.en;
  return map[cat.id]?.full ?? cat.nameEn ?? cat.nameZh ?? cat.id;
}

export function getTwBudgetCategoryShortName(cat, lang = 'en') {
  const code = normalizeLocale(lang);
  const map = TW_BUDGET_CATEGORY_NAMES[code] ?? TW_BUDGET_CATEGORY_NAMES.en;
  return map[cat.id]?.short ?? cat.nameEn ?? cat.nameZh ?? cat.id;
}

const TW_TA_OVERRIDES = Object.freeze({
  'zh-TW': {
    yearLabel: '預算年度',
    monthlyBtn: '月薪',
    annualBtn: '年薪',
    salaryLabelMonthly: '稅前月薪',
    salaryLabelAnnual: '稅前年薪',
    unitMonth: 'TWD / 月',
    unitYear: 'TWD / 年',
    optResident: '居住者（在臺滿 183 天）',
    optNonResident: '非居住者（在臺未滿 183 天）',
    heroKicker: '年度個人綜合所得稅應納稅額',
    heroKickerNonRes: '年度就源扣繳所得稅總額',
    stageEnacted: '法定預算數',
    stageProposal: '預算案',
    zeroTaxTitle: '目前試算結果為免稅（應納所得稅 $0）',
    zeroTaxDetail: '此年薪低於當年度單身基本免稅與扣除額門檻，因此中央政府總預算各政事別個人分攤稅額皆為 $0；下方仍列出該年度各政事別官方歲出佔比供參考。',
    chartTitle: '9 大政事別歲出分配',
    tableTitle: '中央政府總預算歲出政事別明細（共 9 大項）',
    backToCalc: '返回中華民國薪資計算機',
    sourceNote: '資料來源：行政院主計總處（DGBAS）「中央政府總預算歲出政事別預算比較總表（民國 90–116 年度曆年制主序列；排除追加減預算、特別預算及民國 88 下半年與 89 年度 18 個月過渡期）」。',
  },
  'zh-CN': {
    yearLabel: '预算年度',
    monthlyBtn: '月薪',
    annualBtn: '年薪',
    salaryLabelMonthly: '税前月薪',
    salaryLabelAnnual: '税前年薪',
    unitMonth: 'TWD / 月',
    unitYear: 'TWD / 年',
    optResident: '居住者（在台满 183 天）',
    optNonResident: '非居住者（在台未满 183 天）',
    heroKicker: '年度个人综合所得税应纳税额',
    heroKickerNonRes: '年度就源扣缴所得税总额',
    stageEnacted: '法定预算数',
    stageProposal: '预算案',
    zeroTaxTitle: '当前试算结果为免税（应纳所得税 $0）',
    zeroTaxDetail: '该年薪低于当年度单身基本免税与扣除额门槛，因此中央政府总预算各政事别个人分摊税额均为 $0；下方仍列出该年度官方岁出占比供参考。',
    chartTitle: '9 大政事功能别岁出分配',
    tableTitle: '中央政府总预算岁出政事别明细（共 9 大项）',
    backToCalc: '返回中华民国薪资计算器',
    sourceNote: '数据来源：行政院主计总处（DGBAS）「中央政府总预算岁出政事别预算比较总表（民国 90–116 年度历年制主序列；排除追加减预算、特别预算及民国 88 下半年与 89 年度 18 个月过渡期）」。',
  },
  en: {
    yearLabel: 'Budget year',
    monthlyBtn: 'Monthly',
    annualBtn: 'Annual',
    salaryLabelMonthly: 'Monthly gross salary',
    salaryLabelAnnual: 'Annual gross salary',
    unitMonth: 'TWD / mo',
    unitYear: 'TWD / yr',
    optResident: 'Resident (≥183 days)',
    optNonResident: 'Non-resident (<183 days)',
    heroKicker: 'Annual Individual Income Tax Allocated',
    heroKickerNonRes: 'Annual Tax Withheld at Source Allocated',
    stageEnacted: 'Enacted Budget',
    stageProposal: 'Budget Proposal',
    zeroTaxTitle: 'No Individual Income Tax Payable ($0)',
    zeroTaxDetail: 'At this income level, tax payable is $0 under the single-earner exemptions and deductions threshold. Official Central Government General Budget functional shares are still shown below.',
    chartTitle: '9 Central Government Expenditure Functions',
    tableTitle: 'Full Central Government General Budget Breakdown (9 Functions)',
    backToCalc: 'Back to Taiwan Pay Calculator',
    sourceNote: 'Source: Directorate-General of Budget, Accounting and Statistics (DGBAS), Central Government General Budget — Annual Expenditures by Function (ROC 90–116 / 2001–2027 calendar-year series; excludes Supplementary General Budgets, Special Budgets, and the 18-month ROC 88 H2 & 89 transition period).',
  },
  ko: {
    yearLabel: '예산연도',
    monthlyBtn: '월급',
    annualBtn: '연봉',
    salaryLabelMonthly: '세전 월급',
    salaryLabelAnnual: '세전 연봉',
    unitMonth: 'TWD / 월',
    unitYear: 'TWD / 년',
    optResident: '세법상 거주자 (183일 이상)',
    optNonResident: '비거주자 (183일 미만)',
    heroKicker: '연간 종합소득세 배분 총액',
    heroKickerNonRes: '연간 원천징수세액 배분 총액',
    stageEnacted: '법정 확정예산',
    stageProposal: '예산안',
    zeroTaxTitle: '현재 납부할 종합소득세가 없습니다 ($0)',
    zeroTaxDetail: '해당 연봉은 당해 단신 기본 공제 기준 이하로 개인 배분 세액이 $0입니다. 아래에서 해당 연도 중앙정부 총예산 기능별 공식 비중을 확인할 수 있습니다.',
    chartTitle: '중앙정부 9대 기능별 세출 배분',
    tableTitle: '중앙정부 총예산 기능별 세출 상세 (9대 항목)',
    backToCalc: '대만 급여 계산기로 돌아가기',
    sourceNote: '출처: 행정원 주계총처 (DGBAS) 중앙정부 총예산 기능별 세출 비교총표 (2001–2027 / 민국 90–116년 역년 기준; 추가경정예산·특별예산 및 18개월 전환기 제외).',
  },
  ja: {
    yearLabel: '予算年度',
    monthlyBtn: '月給',
    annualBtn: '年収',
    salaryLabelMonthly: '額面月給',
    salaryLabelAnnual: '額面年収',
    unitMonth: 'TWD / 月',
    unitYear: 'TWD / 年',
    optResident: '居住者（183日以上）',
    optNonResident: '非居住者（183日未満）',
    heroKicker: '年間総合所得税の配分額',
    heroKickerNonRes: '年間源泉徴収税額の配分額',
    stageEnacted: '法定予算',
    stageProposal: '予算案',
    zeroTaxTitle: '納付税額は $0（非課税）です',
    zeroTaxDetail: '単身の基礎控除・標準控除等の枠内のため個人配分税額は $0 です。参考として当該年度の中央政府総予算の政事別構成比を下表に表示しています。',
    chartTitle: '9大政事別歳出の配分',
    tableTitle: '中央政府総予算・政事別歳出の内訳（全9区分）',
    backToCalc: '台湾給与計算機へ戻る',
    sourceNote: '出典：行政院主計総処 (DGBAS)「中央政府総予算・歳出政事別予算比較総表」（2001–2027年／民国90–116年度暦年系列；補正予算・特別予算および18か月移行期を除外）。',
  },
  es: {
    yearLabel: 'Año presupuestario',
    monthlyBtn: 'Mensual',
    annualBtn: 'Anual',
    salaryLabelMonthly: 'Salario bruto mensual',
    salaryLabelAnnual: 'Salario bruto anual',
    unitMonth: 'TWD / mes',
    unitYear: 'TWD / año',
    optResident: 'Residente fiscal (≥183 días)',
    optNonResident: 'No residente (<183 días)',
    heroKicker: 'Impuesto a la renta anual asignado',
    heroKickerNonRes: 'Retención en la fuente anual asignada',
    stageEnacted: 'Presupuesto aprobado',
    stageProposal: 'Proyecto de presupuesto',
    zeroTaxTitle: 'Impuesto a pagar: $0 (exento)',
    zeroTaxDetail: 'Con este salario no se genera Impuesto a la renta a pagar bajo el umbral individual; los porcentajes oficiales de las 9 funciones presupuestarias se muestran como referencia.',
    chartTitle: 'Asignación por 9 funciones presupuestarias',
    tableTitle: 'Desglose del Presupuesto General del Gobierno Central (9 funciones)',
    backToCalc: 'Volver a la calculadora de Taiwán',
    sourceNote: 'Fuente: Dirección General de Presupuesto, Contabilidad y Estadísticas (DGBAS), Presupuesto General del Gobierno Central — Gastos anuales por función (2001–2027 / ROC 90–116; excluye presupuestos suplementarios, especiales y el período de transición de 18 meses).',
  },
  vi: {
    yearLabel: 'Năm ngân sách',
    monthlyBtn: 'Tháng',
    annualBtn: 'Năm',
    salaryLabelMonthly: 'Lương gộp hàng tháng',
    salaryLabelAnnual: 'Lương gộp hàng năm',
    unitMonth: 'TWD / tháng',
    unitYear: 'TWD / năm',
    optResident: 'Người cư trú (≥183 ngày)',
    optNonResident: 'Người không cư trú (<183 ngày)',
    heroKicker: 'Thuế thu nhập tổng hợp năm được phân bổ',
    heroKickerNonRes: 'Thuế khấu trừ tại nguồn năm được phân bổ',
    stageEnacted: 'Ngân sách luật định',
    stageProposal: 'Dự thảo ngân sách',
    zeroTaxTitle: 'Số thuế phải nộp là $0 (miễn thuế)',
    zeroTaxDetail: 'Mức thu nhập này nằm dưới ngưỡng miễn trừ cơ bản cá nhân nên số tiền phân bổ là $0; tỷ trọng 9 nhóm chi ngân sách chính thức vẫn hiển thị bên dưới để tham khảo.',
    chartTitle: 'Phân bổ chi ngân sách theo 9 chức năng',
    tableTitle: 'Chi tiết Tổng ngân sách chính quyền trung ương (9 chức năng)',
    backToCalc: 'Quay lại công cụ tính lương Đài Loan',
    sourceNote: 'Nguồn: Tổng cục Thống kê Đài Loan (DGBAS), Tổng ngân sách chính quyền trung ương — Chi ngân sách theo chức năng (2001–2027 / ROC 90–116; không gồm ngân sách bổ sung, ngân sách đặc biệt và giai đoạn chuyển tiếp 18 tháng).',
  },
  th: {
    yearLabel: 'ปีงบประมาณ',
    monthlyBtn: 'รายเดือน',
    annualBtn: 'รายปี',
    salaryLabelMonthly: 'เงินเดือนก่อนหักภาษี',
    salaryLabelAnnual: 'รายได้รวมต่อปี',
    unitMonth: 'TWD / เดือน',
    unitYear: 'TWD / ปี',
    optResident: 'ผู้มีถิ่นที่อยู่ (≥183 วัน)',
    optNonResident: 'ผู้ไม่มีถิ่นที่อยู่ (<183 วัน)',
    heroKicker: 'ภาษีเงินได้บุคคลธรรมดารายปีที่จัดสรร',
    heroKickerNonRes: 'ภาษีหัก ณ ที่จ่ายรายปีที่จัดสรร',
    stageEnacted: 'งบประมาณตามกฎหมาย',
    stageProposal: 'ร่างงบประมาณ',
    zeroTaxTitle: 'ภาษีที่ต้องชำระคือ $0 (ได้รับการยกเว้น)',
    zeroTaxDetail: 'ระดับรายได้นี้ต่ำกว่าเกณฑ์ค่าลดหย่อนพื้นฐานสำหรับคนโสด ยอดจัดสรรจึงเป็น $0 โดยยังคงแสดงสัดส่วนรายจ่ายงบประมาณแผ่นดินทั้ง 9 ด้านเพื่อการอ้างอิง',
    chartTitle: 'การจัดสรรรายจ่ายประจำปี 9 ด้านหลัก',
    tableTitle: 'รายละเอียดงบประมาณแผ่นดินรัฐบาลกลาง (9 ลักษณะงาน)',
    backToCalc: 'กลับไปที่เครื่องคำนวณเงินเดือนไต้หวัน',
    sourceNote: 'แหล่งข้อมูล: สำนักงานงบประมาณ บัญชี และสถิติ (DGBAS) งบประมาณแผ่นดินรัฐบาลกลาง รายจ่ายประจำปีตามลักษณะงาน (พ.ศ. 2544–2570 / ปี 2001–2027 ไม่รวมงบประมาณเพิ่มเติม งบประมาณพิเศษ และช่วงเปลี่ยนผ่าน 18 เดือน)',
  },
  id: {
    yearLabel: 'Tahun anggaran',
    monthlyBtn: 'Bulanan',
    annualBtn: 'Tahunan',
    salaryLabelMonthly: 'Gaji kotor bulanan',
    salaryLabelAnnual: 'Gaji kotor tahunan',
    unitMonth: 'TWD / bln',
    unitYear: 'TWD / thn',
    optResident: 'Penduduk tetap (≥183 hari)',
    optNonResident: 'Non-penduduk tetap (<183 hari)',
    heroKicker: 'Pajak Penghasilan Tahunan Dialokasikan',
    heroKickerNonRes: 'Pajak Dipotong di Sumber Tahunan Dialokasikan',
    stageEnacted: 'Anggaran Disahkan',
    stageProposal: 'Rancangan Anggaran',
    zeroTaxTitle: 'Pajak Terutang $0 (Bebas Pajak)',
    zeroTaxDetail: 'Penghasilan ini berada di bawah batas PTKP & potongan standar individu sehingga alokasi pajak sebesar $0; proporsi resmi 9 fungsi anggaran tetap ditampilkan sebagai referensi.',
    chartTitle: 'Alokasi Belanja Pemerintah Pusat (9 Fungsi)',
    tableTitle: 'Rincian Anggaran Umum Pemerintah Pusat (9 Fungsi)',
    backToCalc: 'Kembali ke Kalkulator Gaji Taiwan',
    sourceNote: 'Sumber: Direktorat Jenderal Anggaran, Akuntansi, dan Statistik (DGBAS), Anggaran Umum Pemerintah Pusat — Belanja Tahunan Berdasarkan Fungsi (2001–2027 / ROC 90–116; tidak termasuk anggaran tambahan, anggaran khusus, dan masa transisi 18 bulan).',
  },
});

export function getTwBudgetStageLabel(stage, lang = 'en') {
  const code = normalizeLocale(lang);
  const ov = TW_TA_OVERRIDES[code] ?? TW_TA_OVERRIDES.en;
  return stage === 'proposal' ? ov.stageProposal : ov.stageEnacted;
}

export function getTwTaxAllocationLabels(lang = 'en') {
  const code = normalizeLocale(lang);
  const { dict } = useTranslations(code);
  const ov = TW_TA_OVERRIDES[code] ?? TW_TA_OVERRIDES.en;
  const heading = ov.heading ?? dict.taxAllocation.heading;
  return {
    ...dict.taxAllocation,
    ...ov,
    pageTitle: formatToolPageTitle('tw', heading, code),
  };
}

/**
 * Single-source-of-truth tax-to-budget allocation calculation for Taiwan.
 * - For 2026–2027 (or nonResident), calls `calculateTwSalary()` directly.
 * - For historical budget years 2001–2025 (resident), calls `calculateHistoricalTwIncomeTax()`.
 */
export function computeTwTaxAllocationSnapshot({
  salary = DEFAULT_TW_TAX_ALLOCATION_SALARY,
  mode = 'annual',
  year = LATEST_TW_BUDGET_YEAR,
  residency = 'resident',
} = {}) {
  const cleanAmount = Math.max(0, Number(salary) || 0);
  const activeMode = mode === 'monthly' ? 'monthly' : 'annual';
  const annualGross = activeMode === 'monthly' ? cleanAmount * 12 : cleanAmount;
  const activeResidency = residency === 'nonResident' ? 'nonResident' : 'resident';

  let budgetYearKey;
  try {
    budgetYearKey = normalizeTwBudgetYear(year);
  } catch {
    budgetYearKey = LATEST_TW_BUDGET_YEAR;
  }

  let annualTax = 0;
  let effectiveTaxRatePct = 0;

  if (activeResidency === 'nonResident' || SUPPORTED_TW_TAX_YEARS.includes(budgetYearKey)) {
    const taxYear = SUPPORTED_TW_TAX_YEARS.includes(budgetYearKey)
      ? budgetYearKey
      : DEFAULT_TW_TAX_YEAR;
    const salaryRes = calculateTwSalary({
      year: taxYear,
      inputMode: activeMode,
      monthlySalary: activeMode === 'monthly' ? cleanAmount : undefined,
      annualSalary: activeMode === 'annual' ? cleanAmount : undefined,
      guaranteedMonths: 12,
      extraBonus: 0,
      residency: activeResidency,
      includeEmploymentInsurance: true,
      laborPensionEligible: activeResidency === 'resident',
      voluntaryPensionRate: 0,
      nhiDependents: 0,
      extraDeductions: 0,
    });
    annualTax = salaryRes.annual.incomeTax;
    effectiveTaxRatePct =
      salaryRes.annual.gross > 0 ? (annualTax / salaryRes.annual.gross) * 100 : 0;
  } else {
    const histRes = calculateHistoricalTwIncomeTax(annualGross, budgetYearKey);
    annualTax = histRes.incomeTax;
    effectiveTaxRatePct = histRes.effectiveTaxRatePct;
  }

  const allocation = calculateTwTaxAllocation({
    annualTax,
    year: budgetYearKey,
  });

  return {
    budgetYearKey,
    mode: activeMode,
    inputAmount: cleanAmount,
    annualGross,
    residency: activeResidency,
    annualTax,
    effectiveTaxRatePct,
    allocation,
  };
}

export { LATEST_TW_BUDGET_YEAR, TW_BUDGET_YEARS };
