// src/lib/tw-ui/tw-inflation-i18n.js
// 9-locale UI copy and TWD formatters for PayGauge Taiwan Inflation (/tw/inflation)
// and the /tw homepage Inflation Bento Preview Card.

import { TW_CPI_METADATA } from '../tw/tw-cpi.js';
import { formatTwd } from '../tw/tw-tax.js';
import { normalizeLocale, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';

export const DEFAULT_TW_INFLATION_AMOUNT = 720000;
export const DEFAULT_TW_PAST_SALARY = 600000;
export const DEFAULT_TW_CURR_SALARY = 720000;

export function formatTwdExact(n, { decimals = 0, showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'NT$' : '$');
  const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (decimals <= 0) {
    return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
  }
  return (
    sign +
    sym +
    abs.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );
}

export function formatTwdWhole(n, opts = {}) {
  return formatTwd(Math.round(Number.isFinite(Number(n)) ? Number(n) : 0), opts);
}

export function formatSignedPct(pct, decimals = 2) {
  const safe = Number.isFinite(Number(pct)) ? Number(pct) : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(decimals)}%`;
}

const MONTH_LABELS = Object.freeze({
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  'zh-TW': ['1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'],
  'zh-CN': ['1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'],
  ko: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
  ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  vi: ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'],
  th: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
});

export function formatTwMonthOptionLabel(lang, monthOrAnnual) {
  const code = normalizeLocale(lang);
  const { dict } = useTranslations(code);
  if (monthOrAnnual === 'annual') {
    return dict.inflation.quarterAnnual;
  }
  const m = Number(monthOrAnnual);
  const list = MONTH_LABELS[code] ?? MONTH_LABELS.en;
  return list[m - 1] ?? String(monthOrAnnual);
}

export function formatTwPeriodDisplay(lang, periodDesc) {
  if (!periodDesc) return '';
  const code = normalizeLocale(lang);
  const { t } = useTranslations(code);
  if (periodDesc.type === 'year') {
    return t('inflation.periodYearAvg', { year: periodDesc.year });
  }
  const mm = String(periodDesc.month).padStart(2, '0');
  if (code === 'zh-TW') {
    return `${periodDesc.year}-${mm}（民國 ${periodDesc.rocYear} 年 ${periodDesc.month} 月）`;
  }
  if (code === 'zh-CN') {
    return `${periodDesc.year}-${mm}（民国 ${periodDesc.rocYear} 年 ${periodDesc.month} 月）`;
  }
  const monthName = formatTwMonthOptionLabel(code, periodDesc.month);
  return `${monthName} ${periodDesc.year}`;
}

export function formatTwYearsSpan(lang, yearsElapsed) {
  const { t } = useTranslations(lang);
  const abs = Math.abs(Number.isFinite(yearsElapsed) ? yearsElapsed : 0);
  const formatted = Number.isInteger(abs) ? String(abs) : String(Number(abs.toFixed(2)));
  return abs === 1 ? t('inflation.yearsUnitOne') : t('inflation.yearsUnit', { count: formatted });
}

export function formatTwInflationPreviewCopy(lang, trend) {
  const { dict, t } = useTranslations(lang);
  const cumPct = formatSignedPct(trend.cumulativeInflationPct, 1);
  const badge = t('inflation.previewBadge', { cumPct });
  return {
    title: dict.calculator.inflationCardTitle,
    badge,
    cta: dict.calculator.inflationCardCta,
  };
}

const TW_INFLATION_OVERRIDES = Object.freeze({
  'zh-TW': {
    unitYear: 'TWD / 年',
    unitCurrency: 'TWD',
    sourceNote: `資料來源：行政院主計總處（DGBAS）消費者物價總指數（民國 70 年 1 月至 115 年 11 月，共 ${TW_CPI_METADATA.monthCount} 個月；基期：民國 110 年 = 100）。`,
  },
  'zh-CN': {
    unitYear: 'TWD / 年',
    unitCurrency: 'TWD',
    sourceNote: `数据来源：行政院主计总处（DGBAS）消费者物价总指数（1981 年 1 月至 2026 年 11 月，共 ${TW_CPI_METADATA.monthCount} 个月；基期：2021 年 = 100）。`,
  },
  en: {
    unitYear: 'TWD / yr',
    unitCurrency: 'TWD',
    sourceNote: `Source: Directorate-General of Budget, Accounting and Statistics (DGBAS) Consumer Price Index (CPI), Jan 1981 – Nov 2026 (${TW_CPI_METADATA.monthCount} months; base: 2021 = 100).`,
  },
  ko: {
    unitYear: 'TWD / 년',
    unitCurrency: 'TWD',
    sourceNote: `출처: 행정원 주계총처 (DGBAS) 소비자물가지수 (CPI) (1981년 1월–2026년 11월, 총 ${TW_CPI_METADATA.monthCount}개월; 기준: 2021년 = 100).`,
  },
  ja: {
    unitYear: 'TWD / 年',
    unitCurrency: 'TWD',
    sourceNote: `出典：行政院主計総処 (DGBAS) 消費者物価指数 (CPI)（1981年1月〜2026年11月、全${TW_CPI_METADATA.monthCount}か月；基準：2021年＝100）。`,
  },
  es: {
    unitYear: 'TWD / año',
    unitCurrency: 'TWD',
    sourceNote: `Fuente: Dirección General de Presupuesto, Contabilidad y Estadísticas (DGBAS) Índice de Precios al Consumidor (IPC / CPI), ene 1981 – nov 2026 (${TW_CPI_METADATA.monthCount} meses; base: 2021 = 100).`,
  },
  vi: {
    unitYear: 'TWD / năm',
    unitCurrency: 'TWD',
    sourceNote: `Nguồn: Tổng cục Thống kê Đài Loan (DGBAS) Chỉ số giá tiêu dùng (CPI), tháng 1/1981 – tháng 11/2026 (${TW_CPI_METADATA.monthCount} tháng; gốc: 2021 = 100).`,
  },
  th: {
    unitYear: 'TWD / ปี',
    unitCurrency: 'TWD',
    sourceNote: `แหล่งข้อมูล: สำนักงานงบประมาณ บัญชี และสถิติ (DGBAS) ดัชนีราคาผู้บริโภค (CPI) ม.ค. 1981 – พ.ย. 2026 (${TW_CPI_METADATA.monthCount} เดือน; ปีฐาน 2021 = 100)`,
  },
  id: {
    unitYear: 'TWD / thn',
    unitCurrency: 'TWD',
    sourceNote: `Sumber: Direktorat Jenderal Anggaran, Akuntansi, dan Statistik (DGBAS) Indeks Harga Konsumen (IHK / CPI), Jan 1981 – Nov 2026 (${TW_CPI_METADATA.monthCount} bulan; dasar: 2021 = 100).`,
  },
});

export function getTwInflationPageLabels(lang) {
  const code = normalizeLocale(lang);
  const { dict } = useTranslations(code);
  const ov = TW_INFLATION_OVERRIDES[code] ?? TW_INFLATION_OVERRIDES.en;
  const heading = ov.heading ?? dict.inflation.heading;
  return {
    ...dict.inflation,
    ...ov,
    pageTitle: formatToolPageTitle('tw', heading, code),
  };
}

export function formatTwRealWageGapNote(lang, res) {
  const { t } = useTranslations(lang);
  if (res.isZeroBaseSalary) {
    return t('inflation.rwGapMatched');
  }
  const absGap = formatTwdWhole(Math.abs(res.realGapAmount));
  if (res.status === 'ahead') return t('inflation.rwGapAhead', { amount: absGap });
  if (res.status === 'matched') return t('inflation.rwGapMatched');
  return t('inflation.rwGapBehind', { amount: absGap });
}
