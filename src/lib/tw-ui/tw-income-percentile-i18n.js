// src/lib/tw-ui/tw-income-percentile-i18n.js
// 9-locale UI copy and TWD formatters for /tw/income-percentile
// and the /tw homepage Bento Income Percentile Preview Card.
// Strictly follows docs/tw/glossary.md: population is ALWAYS "Employees" (受僱員工),
// never "Taxpayers" (納稅人).

import { formatTwd } from '../tw/tw-tax.js';
import { normalizeLocale, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';

export const DEFAULT_TW_INCOME_PERCENTILE_SALARY = 720000;

export function formatTwdWhole(n, opts = {}) {
  return formatTwd(Math.round(Number.isFinite(Number(n)) ? Number(n) : 0), opts);
}

export function formatSignedTwdWhole(n, opts = {}) {
  const rounded = Math.round(Number.isFinite(Number(n)) ? Number(n) : 0);
  if (rounded === 0) return formatTwd(0, opts);
  return `${rounded > 0 ? '+' : '-'}${formatTwd(Math.abs(rounded), opts)}`;
}

export function formatMultiple(m) {
  const safe = Number.isFinite(Number(m)) ? Number(m) : 0;
  return `${safe.toFixed(2)}×`;
}

export function formatTwPercentilePreviewBadge(percentile, lang = 'en') {
  const { t } = useTranslations(lang);
  const safe = Math.max(0, Math.min(99.9, Number(percentile) || 0));
  return t('incomePercentile.previewBeats', { pct: safe.toFixed(1) });
}

export function formatTwTopBandLabel(percentile, lang = 'en') {
  const { dict } = useTranslations(lang);
  const safe = Math.max(0, Math.min(99.9, Number(percentile) || 0));
  if (safe <= 0) return '—';
  const topPct = Math.max(0.1, 100 - safe);
  const num = topPct < 1 ? topPct.toFixed(2) : topPct.toFixed(1);
  return `${dict.incomePercentile.topPrefix} ${num}%`;
}

export function formatTwMilestoneTopBandLabel(topPercentInt, lang = 'en') {
  const { dict } = useTranslations(lang);
  return `${dict.incomePercentile.topPrefix} ${topPercentInt}%`;
}

const TW_IP_OVERRIDES = Object.freeze({
  'zh-TW': {
    unitYear: 'TWD / 年',
    optAll: '全體受僱員工',
    optDomesticFullTime: '本國籍全時受僱員工',
    heroKickerAll: '高於全臺受僱員工比例',
    heroKickerFullTime: '高於本國籍全時受僱員工比例',
    statTopBand: '排名前段',
    statVsMedian: '與官方中位數相比',
    statVsMean: '與官方平均數相比',
    chartTitle: '受僱員工全年總薪資分布曲線（114 年）',
    milestonesTitle: 'P10 – P99 關鍵年薪門檻對照',
    colMonthlyEq: '換算月均薪資',
    colMethod: '推估口徑',
    methodOfficial: '官方分位數',
    methodPareto: 'Pareto 右尾推估',
    backToCalc: '返回中華民國薪資計算機',
    sourceNote:
      '資料來源：行政院主計總處（DGBAS）「114 年（2025）工業及服務業受僱員工全年總薪資中位數及分布統計結果」。百分位依官方十分位數（D1–D9）與四分位數錨點採分段線性插值，高薪右尾採 Pareto 分布推估；上限鎖定 99.9%。',
  },
  'zh-CN': {
    unitYear: 'TWD / 年',
    optAll: '全体受雇员工',
    optDomesticFullTime: '本地全职受雇员工',
    heroKickerAll: '高于全台受雇员工比例',
    heroKickerFullTime: '高于本地全职受雇员工比例',
    statTopBand: '排名前列',
    statVsMedian: '与官方中位数相比',
    statVsMean: '与官方平均数相比',
    chartTitle: '受雇员工全年总薪资分布曲线（2025 年）',
    milestonesTitle: 'P10 – P99 关键年薪门槛对照',
    colMonthlyEq: '折合月均薪资',
    colMethod: '估算口径',
    methodOfficial: '官方分位数',
    methodPareto: 'Pareto 右尾推估',
    backToCalc: '返回中华民国薪资计算器',
    sourceNote:
      '数据来源：行政院主计总处（DGBAS）「2025 年（民国 114 年）工业及服务业受雇员工全年总薪资中位数及分布统计结果」。百分位依官方十分位数（D1–D9）与四分位数锚点采分段线性插值，高薪右尾采 Pareto 分布推估；上限锁定 99.9%。',
  },
  en: {
    unitYear: 'TWD / yr',
    optAll: 'All Employees',
    optDomesticFullTime: 'Domestic Full-time Employees',
    heroKickerAll: 'Higher than Taiwan employees',
    heroKickerFullTime: 'Higher than Taiwan domestic full-time employees',
    statTopBand: 'Top Band',
    statVsMedian: 'vs. Official Median',
    statVsMean: 'vs. Official Mean',
    chartTitle: 'Annual Total Earnings Distribution of Employees (2025)',
    milestonesTitle: 'P10 – P99 Key Annual Earnings Milestones',
    colMonthlyEq: 'Monthly Equiv.',
    colMethod: 'Method',
    methodOfficial: 'Official Quantile',
    methodPareto: 'Pareto Right Tail',
    backToCalc: 'Back to Taiwan Pay Calculator',
    sourceNote:
      'Source: Directorate-General of Budget, Accounting and Statistics (DGBAS), 2025 (ROC 114) Median and Distribution of Annual Total Earnings of Industrial and Services Employees. Percentiles use piecewise-linear interpolation across official D1–D9 deciles & quartiles with a Pareto Type I right tail (display capped at 99.9%).',
  },
  ko: {
    unitYear: 'TWD / 년',
    optAll: '전체 임금근로자',
    optDomesticFullTime: '내국인 풀타임 임금근로자',
    heroKickerAll: '대만 전체 임금근로자 대비 상위 비율',
    heroKickerFullTime: '대만 내국인 풀타임 임금근로자 대비 상위 비율',
    statTopBand: '상위 구간',
    statVsMedian: '공식 중앙값 대비',
    statVsMean: '공식 평균값 대비',
    chartTitle: '임금근로자 연간 총급여 분포 곡선 (2025)',
    milestonesTitle: 'P10 – P99 주요 연봉 기준선',
    colMonthlyEq: '월 환산 급여',
    colMethod: '산출 방식',
    methodOfficial: '공식 분위수',
    methodPareto: 'Pareto 우측 꼬리 추정',
    backToCalc: '대만 급여 계산기로 돌아가기',
    sourceNote:
      '출처: 행정원 주계총처 (DGBAS) 2025년(민국 114년) 산업·서비스업 임금근로자 연간 총급여 중앙값 및 분포 통계. 공식 십분위수(D1–D9)·사분위수 구간 선형보간 및 상위 Pareto 분포 추정(표시 상한 99.9%).',
  },
  ja: {
    unitYear: 'TWD / 年',
    optAll: '全被雇用者',
    optDomesticFullTime: '本国籍フルタイム被雇用者',
    heroKickerAll: '台湾の全被雇用者に対する上位割合',
    heroKickerFullTime: '台湾の本国籍フルタイム被雇用者に対する上位割合',
    statTopBand: '上位ランク',
    statVsMedian: '公式中央値との比較',
    statVsMean: '公式平均値との比較',
    chartTitle: '被雇用者の年間総給与分布曲線（2025年）',
    milestonesTitle: 'P10 – P99 主要年収マイルストーン',
    colMonthlyEq: '月額換算',
    colMethod: '推計方式',
    methodOfficial: '公式分位点',
    methodPareto: 'Pareto 右裾推計',
    backToCalc: '台湾給与計算機へ戻る',
    sourceNote:
      '出典：行政院主計総処 (DGBAS)「2025年（民国114年）工業・サービス業被雇用者年間総給与中央値および分布統計」。公式十分位点（D1–D9）・四分位点の区分線形補間および高所得域の Pareto 分布推計（表示上限 99.9%）。',
  },
  es: {
    unitYear: 'TWD / año',
    optAll: 'Todos los empleados',
    optDomesticFullTime: 'Empleados tiempo completo local',
    heroKickerAll: 'Por encima de los empleados en Taiwán',
    heroKickerFullTime: 'Por encima de empleados de tiempo completo local',
    statTopBand: 'Rango superior',
    statVsMedian: 'vs. Mediana oficial',
    statVsMean: 'vs. Media oficial',
    chartTitle: 'Distribución salarial anual de empleados (2025)',
    milestonesTitle: 'Umbrales salariales clave P10 – P99',
    colMonthlyEq: 'Equiv. mensual',
    colMethod: 'Método',
    methodOfficial: 'Cuantil oficial',
    methodPareto: 'Cola Pareto',
    backToCalc: 'Volver a la calculadora de Taiwán',
    sourceNote:
      'Fuente: Dirección General de Presupuesto, Contabilidad y Estadísticas (DGBAS), 2025 (ROC 114) Mediana y distribución salarial anual de empleados. Interpolación lineal por tramos en deciles oficiales (D1–D9) y cuartiles con cola derecha Pareto (máx. 99.9%).',
  },
  vi: {
    unitYear: 'TWD / năm',
    optAll: 'Toàn bộ người lao động',
    optDomesticFullTime: 'Toàn thời gian bản địa',
    heroKickerAll: 'Cao hơn tỷ lệ người lao động tại Đài Loan',
    heroKickerFullTime: 'Cao hơn tỷ lệ người lao động toàn thời gian bản địa',
    statTopBand: 'Nhóm dẫn đầu',
    statVsMedian: 'So với trung vị',
    statVsMean: 'So với trung bình',
    chartTitle: 'Đường phân bố tổng lương năm của người lao động (2025)',
    milestonesTitle: 'Mốc tổng lương năm P10 – P99',
    colMonthlyEq: 'Quy đổi tháng',
    colMethod: 'Phương pháp',
    methodOfficial: 'Phân vị chính thức',
    methodPareto: 'Ước lượng đuôi Pareto',
    backToCalc: 'Quay lại công cụ tính lương Đài Loan',
    sourceNote:
      'Nguồn: Tổng cục Thống kê Đài Loan (DGBAS), Thống kê trung vị và phân bố tổng lương năm của người lao động năm 2025 (ROC 114). Nội suy tuyến tính từng đoạn theo thập phân vị D1–D9 & tứ phân vị chính thức kết hợp đuôi Pareto (trần 99.9%).',
  },
  th: {
    unitYear: 'TWD / ปี',
    optAll: 'ลูกจ้างทั้งหมด',
    optDomesticFullTime: 'ลูกจ้างเต็มเวลาสัญชาติไต้หวัน',
    heroKickerAll: 'สูงกว่าสัดส่วนลูกจ้างทั้งหมดในไต้หวัน',
    heroKickerFullTime: 'สูงกว่าสัดส่วนลูกจ้างเต็มเวลาสัญชาติไต้หวัน',
    statTopBand: 'อันดับกลุ่มบน',
    statVsMedian: 'เทียบค่ามัธยฐาน',
    statVsMean: 'เทียบค่าเฉลี่ย',
    chartTitle: 'เส้นโค้งการกระจายรายได้รวมต่อปีของลูกจ้าง (2025)',
    milestonesTitle: 'เกณฑ์รายได้รวมต่อปี P10 – P99',
    colMonthlyEq: 'เฉลี่ยต่อเดือน',
    colMethod: 'วิธีคำนวณ',
    methodOfficial: 'ควอนไทล์ทางการ',
    methodPareto: 'ประมาณการหาง Pareto',
    backToCalc: 'กลับไปที่เครื่องคำนวณเงินเดือนไต้หวัน',
    sourceNote:
      'แหล่งข้อมูล: สำนักงานงบประมาณ บัญชี และสถิติ (DGBAS) สถิติค่ามัธยฐานและการกระจายรายได้รวมต่อปีของลูกจ้างปี 2025 (ROC 114) คำนวณด้วยการประมาณค่าเชิงเส้นตามเดไซล์ D1–D9 และควอไทล์ทางการ ร่วมกับการแจกแจงแบบ Pareto (เพดานแสดงผล 99.9%)',
  },
  id: {
    unitYear: 'TWD / thn',
    optAll: 'Semua karyawan',
    optDomesticFullTime: 'Karyawan penuh waktu lokal',
    heroKickerAll: 'Lebih tinggi dari karyawan di Taiwan',
    heroKickerFullTime: 'Lebih tinggi dari karyawan penuh waktu lokal',
    statTopBand: 'Peringkat teratas',
    statVsMedian: 'vs. Median resmi',
    statVsMean: 'vs. Rata-rata resmi',
    chartTitle: 'Kurva Distribusi Gaji Tahunan Karyawan (2025)',
    milestonesTitle: 'Tonggak Gaji Tahunan P10 – P99',
    colMonthlyEq: 'Setara bulanan',
    colMethod: 'Metode',
    methodOfficial: 'Kuantil resmi',
    methodPareto: 'Ekor kanan Pareto',
    backToCalc: 'Kembali ke Kalkulator Gaji Taiwan',
    sourceNote:
      'Sumber: Direktorat Jenderal Anggaran, Akuntansi, dan Statistik (DGBAS), Statistik Median & Distribusi Gaji Tahunan Karyawan 2025 (ROC 114). Interpolasi linear bertahap pada desil resmi D1–D9 & kuartil dengan ekor Pareto (batas tampil 99.9%).',
  },
});

export function getTwIncomePercentileLabels(lang = 'en') {
  const code = normalizeLocale(lang);
  const { dict } = useTranslations(code);
  const ov = TW_IP_OVERRIDES[code] ?? TW_IP_OVERRIDES.en;
  const heading = ov.heading ?? dict.incomePercentile.heading;
  return {
    ...dict.incomePercentile,
    ...ov,
    pageTitle: formatToolPageTitle('tw', heading, code),
  };
}
