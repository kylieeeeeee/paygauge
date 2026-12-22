// src/lib/hk-ui/hk-income-percentile-i18n.js
// Complete 9-locale dictionary & formatters for /hk/income-percentile.
// Strictly follows docs/hk/glossary.md (population = Employed Persons / 就業人士, NEVER Taxpayers / 納稅人).

import { getDictionary, normalizeLocale } from '../../i18n/index.js';
import { formatToolPageTitle, getToolsForCountry } from '../site-nav.js';

function getHkToolHeading(toolId, lang) {
  const code = normalizeLocale(lang);
  const entry = getToolsForCountry('hk').find((t) => t.id === toolId);
  return entry?.labelsByLocale?.[code] ?? entry?.labelEn ?? '';
}

export const DEFAULT_HK_INCOME_PCT_SALARY = 360000;

export const HK_INCOME_PERCENTILE_TITLES = Object.freeze({
  en: 'Hong Kong Income Percentile | PayGauge',
  'zh-TW': '香港薪資百分位 | PayGauge',
  'zh-CN': '香港薪资百分位 | PayGauge',
  ko: '홍콩 소득 백분위 | PayGauge',
  ja: '香港給与パーセンタイル | PayGauge',
  es: 'Percentil Salarial de Hong Kong | PayGauge',
  vi: 'Phân Vị Thu Nhập Hồng Kông | PayGauge',
  th: 'ฮ่องกงเปอร์เซ็นไทล์รายได้ | PayGauge',
  id: 'Persentil Gaji Hong Kong | PayGauge',
});

export function getHkIncomePercentilePageTitle(lang = 'en') {
  const code = normalizeLocale(lang);
  return formatToolPageTitle('hk', getHkToolHeading('income-percentile', code), code);
}

const LABELS = Object.freeze({
  en: Object.freeze({
    heading: 'Income Percentile',
    basisLabel: 'Employed Persons Cohort',
    optExclFdh: 'Employed Persons (Excl. FDH)',
    optAll: 'All Employed Persons',
    salaryLabel: 'Annual Employment Earnings',
    unitYear: 'HKD / year (C&SD monthly × 12)',
    targetPctLabel: 'Jump to Percentile Milestone',
    heroKickerExclFdh: 'Higher than Hong Kong employed persons (excl. FDH)',
    heroKickerAll: 'Higher than all Hong Kong employed persons',
    statTopBand: 'Top Band',
    statVsMedian: 'vs. Official Median',
    statVsAehs: 'vs. AEHS Median',
    chartTitle: 'Hong Kong Employment Earnings Distribution (C&SD 2026 Q1)',
    legendYou: 'Your Earnings',
    legendMedian: 'GHS Median (P50)',
    legendAehs: 'AEHS Median (2025)',
    milestonesTitle: 'Key Employment Earnings Milestones (P10 – P99)',
    colMilestone: 'Percentile',
    colTopBand: 'Top Band',
    colAnnual: 'Annual Threshold',
    colMonthly: 'Monthly Equivalent',
    colGap: 'Gap vs. Current',
    colStatus: 'Status',
    anchorNoteTag: 'Official Median',
    statusReached: '✓ Reached',
    statusTarget: '—',
    topBandTpl: 'Top {pct}%',
  }),
  'zh-TW': Object.freeze({
    heading: '薪資百分位',
    basisLabel: '就業人士統計口徑',
    optExclFdh: '就業人士（剔除外傭）',
    optAll: '全體就業人士',
    salaryLabel: '全年就業收入',
    unitYear: 'HKD / 年（統計處月薪 × 12）',
    targetPctLabel: '快速切換目標百分位',
    heroKickerExclFdh: '高於全港就業人士比例（剔除外傭）',
    heroKickerAll: '高於全港就業人士比例',
    statTopBand: '排名前段',
    statVsMedian: '與官方中位數相比',
    statVsAehs: '與 AEHS 中位數相比',
    chartTitle: '全港就業人士收入分布曲線（政府統計處 2026 Q1）',
    legendYou: '你的年薪',
    legendMedian: '官方中位數（P50）',
    legendAehs: 'AEHS 中位數（2025）',
    milestonesTitle: '關鍵就業收入門檻表（P10 – P99）',
    colMilestone: '百分位',
    colTopBand: '排名前段',
    colAnnual: '門檻年薪',
    colMonthly: '換算月均薪資',
    colGap: '與目前年薪差距',
    colStatus: '狀態',
    anchorNoteTag: '官方中位數',
    statusReached: '✓ 已超越',
    statusTarget: '—',
    topBandTpl: '前 {pct}%',
  }),
  'zh-CN': Object.freeze({
    heading: '薪资百分位',
    basisLabel: '就业人士统计口径',
    optExclFdh: '就业人士（剔除外佣）',
    optAll: '全体就业人士',
    salaryLabel: '全年就业收入',
    unitYear: 'HKD / 年（统计处月薪 × 12）',
    targetPctLabel: '快速切换目标百分位',
    heroKickerExclFdh: '高于全港就业人士比例（剔除外佣）',
    heroKickerAll: '高于全港就业人士比例',
    statTopBand: '排名前段',
    statVsMedian: '与官方中位数相比',
    statVsAehs: '与 AEHS 中位数相比',
    chartTitle: '全港就业人士收入分布曲线（政府统计处 2026 Q1）',
    legendYou: '你的年薪',
    legendMedian: '官方中位数（P50）',
    legendAehs: 'AEHS 中位数（2025）',
    milestonesTitle: '关键就业收入门槛表（P10 – P99）',
    colMilestone: '百分位',
    colTopBand: '排名前段',
    colAnnual: '门槛年薪',
    colMonthly: '换算月均薪资',
    colGap: '与当前年薪差距',
    colStatus: '状态',
    anchorNoteTag: '官方中位数',
    statusReached: '✓ 已超越',
    statusTarget: '—',
    topBandTpl: '前 {pct}%',
  }),
  ko: Object.freeze({
    heading: '소득 백분위',
    basisLabel: '취업자 기준',
    optExclFdh: '취업자 (외국인 가사도우미 제외)',
    optAll: '전체 취업자',
    salaryLabel: '연간 취업 소득',
    unitYear: 'HKD / 년 (통계처 월소득 × 12)',
    targetPctLabel: '목표 백분위로 이동',
    heroKickerExclFdh: '홍콩 취업자 대비 상위 비율 (가사도우미 제외)',
    heroKickerAll: '홍콩 전체 취업자 대비 상위 비율',
    statTopBand: '상위 구간',
    statVsMedian: '공식 중앙값 대비',
    statVsAehs: 'AEHS 중앙값 대비',
    chartTitle: '홍콩 취업자 소득 분포 곡선 (C&SD 2026 Q1)',
    legendYou: '나의 연봉',
    legendMedian: '공식 중앙값 (P50)',
    legendAehs: 'AEHS 중앙값 (2025)',
    milestonesTitle: '주요 소득 백분위 기준표 (P10 – P99)',
    colMilestone: '백분위',
    colTopBand: '상위 구간',
    colAnnual: '기준 연봉',
    colMonthly: '월 환산 급여',
    colGap: '현재 연봉과 차이',
    colStatus: '상태',
    anchorNoteTag: '공식 중앙값',
    statusReached: '✓ 달성',
    statusTarget: '—',
    topBandTpl: '상위 {pct}%',
  }),
  ja: Object.freeze({
    heading: '給与パーセンタイル',
    basisLabel: '就業者区分',
    optExclFdh: '就業者（外国人家庭内労働者除く）',
    optAll: '全就業者',
    salaryLabel: '年間就業収入',
    unitYear: 'HKD / 年（統計処月収 × 12）',
    targetPctLabel: '目標パーセンタイルへ移動',
    heroKickerExclFdh: '香港就業者における上位割合（家庭内労働者除く）',
    heroKickerAll: '香港全就業者における上位割合',
    statTopBand: '上位ランク',
    statVsMedian: '公式中央値との差',
    statVsAehs: 'AEHS 中央値との差',
    chartTitle: '香港就業者の収入分布カーブ（C&SD 2026 Q1）',
    legendYou: 'あなたの年収',
    legendMedian: '公式中央値 (P50)',
    legendAehs: 'AEHS 中央値 (2025)',
    milestonesTitle: '主要パーセンタイル基準表（P10 – P99）',
    colMilestone: 'パーセンタイル',
    colTopBand: '上位ランク',
    colAnnual: '基準年収',
    colMonthly: '月収換算',
    colGap: '現在年収との差',
    colStatus: '状態',
    anchorNoteTag: '公式中央値',
    statusReached: '✓ 達成',
    statusTarget: '—',
    topBandTpl: '上位 {pct}%',
  }),
  es: Object.freeze({
    heading: 'Percentil Salarial',
    basisLabel: 'Grupo de personas empleadas',
    optExclFdh: 'Personas empleadas (excl. FDH)',
    optAll: 'Todas las personas empleadas',
    salaryLabel: 'Ingresos laborales anuales',
    unitYear: 'HKD / año (mensual C&SD × 12)',
    targetPctLabel: 'Ir al percentil objetivo',
    heroKickerExclFdh: 'Por encima de personas empleadas en HK (excl. FDH)',
    heroKickerAll: 'Por encima de todas las personas empleadas en HK',
    statTopBand: 'Rango superior',
    statVsMedian: 'vs. Mediana oficial',
    statVsAehs: 'vs. Mediana AEHS',
    chartTitle: 'Distribución de ingresos laborales en Hong Kong (C&SD 2026 T1)',
    legendYou: 'Tu salario',
    legendMedian: 'Mediana oficial (P50)',
    legendAehs: 'Mediana AEHS (2025)',
    milestonesTitle: 'Hitos clave de ingresos (P10 – P99)',
    colMilestone: 'Percentil',
    colTopBand: 'Rango',
    colAnnual: 'Umbral anual',
    colMonthly: 'Equivalente mensual',
    colGap: 'Diferencia actual',
    colStatus: 'Estado',
    anchorNoteTag: 'Mediana oficial',
    statusReached: '✓ Superado',
    statusTarget: '—',
    topBandTpl: 'Top {pct}%',
  }),
  vi: Object.freeze({
    heading: 'Phân Vị Thu Nhập',
    basisLabel: 'Nhóm người có việc làm',
    optExclFdh: 'Người có việc làm (trừ giúp việc)',
    optAll: 'Toàn bộ người có việc làm',
    salaryLabel: 'Thu nhập việc làm hàng năm',
    unitYear: 'HKD / năm (lương tháng C&SD × 12)',
    targetPctLabel: 'Chuyển nhanh đến mốc phân vị',
    heroKickerExclFdh: 'Cao hơn tỷ lệ người có việc làm tại HK (trừ giúp việc)',
    heroKickerAll: 'Cao hơn tỷ lệ toàn bộ người có việc làm tại HK',
    statTopBand: 'Nhóm dẫn đầu',
    statVsMedian: 'So với trung vị chính thức',
    statVsAehs: 'So với trung vị AEHS',
    chartTitle: 'Phân bố thu nhập người có việc làm Hồng Kông (C&SD Q1/2026)',
    legendYou: 'Thu nhập của bạn',
    legendMedian: 'Trung vị chính thức (P50)',
    legendAehs: 'Trung vị AEHS (2025)',
    milestonesTitle: 'Bảng mốc thu nhập chính (P10 – P99)',
    colMilestone: 'Phân vị',
    colTopBand: 'Nhóm top',
    colAnnual: 'Ngưỡng năm',
    colMonthly: 'Quy đổi tháng',
    colGap: 'Chênh lệch hiện tại',
    colStatus: 'Trạng thái',
    anchorNoteTag: 'Trung vị chính thức',
    statusReached: '✓ Đã vượt',
    statusTarget: '—',
    topBandTpl: 'Top {pct}%',
  }),
  th: Object.freeze({
    heading: 'เปอร์เซ็นไทล์รายได้',
    basisLabel: 'กลุ่มผู้มีงานทำ',
    optExclFdh: 'ผู้มีงานทำ (ไม่รวมลูกจ้างบ้านต่างชาติ)',
    optAll: 'ผู้มีงานทำทั้งหมด',
    salaryLabel: 'รายได้จากการจ้างงานต่อปี',
    unitYear: 'HKD / ปี (รายเดือน C&SD × 12)',
    targetPctLabel: 'ข้ามไปยังเปอร์เซ็นไทล์เป้าหมาย',
    heroKickerExclFdh: 'สูงกว่าสัดส่วนผู้มีงานทำในฮ่องกง (ไม่รวมลูกจ้างบ้าน)',
    heroKickerAll: 'สูงกว่าสัดส่วนผู้มีงานทำทั้งหมดในฮ่องกง',
    statTopBand: 'กลุ่มอันดับต้น',
    statVsMedian: 'เทียบค่ามัธยฐานทางการ',
    statVsAehs: 'เทียบค่ามัธยฐาน AEHS',
    chartTitle: 'เส้นโค้งการกระจายรายได้ผู้มีงานทำฮ่องกง (C&SD 2026 Q1)',
    legendYou: 'รายได้ของคุณ',
    legendMedian: 'ค่ามัธยฐานทางการ (P50)',
    legendAehs: 'ค่ามัธยฐาน AEHS (2025)',
    milestonesTitle: 'ตารางเกณฑ์รายได้สำคัญ (P10 – P99)',
    colMilestone: 'เปอร์เซ็นไทล์',
    colTopBand: 'อันดับต้น',
    colAnnual: 'เกณฑ์รายปี',
    colMonthly: 'เทียบเท่ารายเดือน',
    colGap: 'ส่วนต่างจากปัจจุบัน',
    colStatus: 'สถานะ',
    anchorNoteTag: 'ค่ามัธยฐานทางการ',
    statusReached: '✓ ผ่านเกณฑ์',
    statusTarget: '—',
    topBandTpl: 'ท็อป {pct}%',
  }),
  id: Object.freeze({
    heading: 'Persentil Gaji',
    basisLabel: 'Kelompok Pekerja',
    optExclFdh: 'Pekerja (Excl. PRT Asing)',
    optAll: 'Seluruh Pekerja',
    salaryLabel: 'Penghasilan Kerja Tahunan',
    unitYear: 'HKD / tahun (bulanan C&SD × 12)',
    targetPctLabel: 'Lompat ke Persentil Target',
    heroKickerExclFdh: 'Lebih tinggi dari pekerja Hong Kong (excl. PRT asing)',
    heroKickerAll: 'Lebih tinggi dari seluruh pekerja Hong Kong',
    statTopBand: 'Peringkat Atas',
    statVsMedian: 'vs. Median Resmi',
    statVsAehs: 'vs. Median AEHS',
    chartTitle: 'Kurva Distribusi Penghasilan Pekerja Hong Kong (C&SD Q1 2026)',
    legendYou: 'Penghasilan Anda',
    legendMedian: 'Median Resmi (P50)',
    legendAehs: 'Median AEHS (2025)',
    milestonesTitle: 'Tabel Ambang Penghasilan Utama (P10 – P99)',
    colMilestone: 'Persentil',
    colTopBand: 'Peringkat',
    colAnnual: 'Ambang Tahunan',
    colMonthly: 'Setara Bulanan',
    colGap: 'Selisih Saat Ini',
    colStatus: 'Status',
    anchorNoteTag: 'Median Resmi',
    statusReached: '✓ Terlampaui',
    statusTarget: '—',
    topBandTpl: 'Top {pct}%',
  }),
});

export function getHkIncomePercentileLabels(lang = 'en') {
  const code = normalizeLocale(lang);
  const base = LABELS[code] ?? LABELS.en;
  const auIp = getDictionary(code).incomePercentile;
  const heading = getHkToolHeading('income-percentile', code) || base.heading;
  return {
    ...base,
    heading,
    targetPctLabel: auIp.targetPctLabel,
    statVsMedian: auIp.statVsMedian,
    legendYou: auIp.legendYou,
    legendMedian: auIp.legendMedian,
    milestonesTitle: auIp.milestonesTitle,
    colMilestone: auIp.colMilestone,
    colTopBand: auIp.colTopBand,
    colAnnual: auIp.colAnnual,
    colGap: auIp.colGap,
    colStatus: auIp.colStatus,
    anchorNoteTag: auIp.anchorNoteTag,
    statusReached: auIp.statusReached,
    statusTarget: auIp.statusTarget,
  };
}

export function formatHkdWhole(val) {
  const n = Math.round(Number(val) || 0);
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString('en-US')}`;
}

export function formatSignedHkdWhole(val) {
  const n = Math.round(Number(val) || 0);
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString('en-US')}`;
}

export function formatHkTopBand(topPct, lang = 'en') {
  const l = getHkIncomePercentileLabels(lang);
  const clean = Math.max(0.1, Math.min(100, Number(topPct) || 0));
  const str = Number.isInteger(Number(clean.toFixed(1))) ? String(Math.round(clean)) : clean.toFixed(1);
  return l.topBandTpl.replace('{pct}', str);
}

export function formatHkDisplayPercentile2(res) {
  if (!res || res.annualEquivalent <= 0) return '0.00%';
  const rawPct = Math.min(99.9, Math.max(0, (res.rawCdf || 0) * 100));
  return `${rawPct.toFixed(2)}%`;
}
