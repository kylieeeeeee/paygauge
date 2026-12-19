// src/lib/global-home-i18n.js
// 9-language copy for the PayGauge minimalist global landing page (/).

import { normalizeLocale } from '../i18n/index.js';

export const GLOBAL_HOME_I18N = Object.freeze({
  en: Object.freeze({
    title: 'PayGauge | Global After-Tax Salary, Tax Rates & Purchasing Power',
    description:
      'Choose a country or region to calculate after-tax salary, income tax rates, inflation purchasing power, public budget tax allocation, and national income percentiles using official public datasets.',
    subtitle: 'Global after-tax salary, tax rates & purchasing power',
    chooseRegionAria: 'Choose a country or region',
    globalLabel: 'Global',
  }),
  'zh-TW': Object.freeze({
    title: 'PayGauge | 跨國稅後薪資、稅率與購買力試算',
    description:
      '選擇國家或地區，依官方公開數據試算稅後薪資、歷年所得稅率、通膨購買力、政府稅金去向與全國薪資百分位。',
    subtitle: '跨國稅後薪資、稅率與購買力試算',
    chooseRegionAria: '選擇國家或地區',
    globalLabel: '全球',
  }),
  'zh-CN': Object.freeze({
    title: 'PayGauge | 跨国税后薪资、税率与购买力试算',
    description:
      '选择国家或地区，依据官方公开数据试算税后薪资、历年所得税率、通胀购买力、政府税金去向与全国薪资百分位。',
    subtitle: '跨国税后薪资、税率与购买力试算',
    chooseRegionAria: '选择国家或地区',
    globalLabel: '全球',
  }),
  ko: Object.freeze({
    title: 'PayGauge | 글로벌 세후 급여, 세율 및 구매력 계산기',
    description:
      '국가 또는 지역을 선택해 공식 공공 데이터 기반 세후 급여, 소득세율, 물가 구매력, 정부 세금 사용처, 전국 소득 백분위를 계산하세요.',
    subtitle: '글로벌 세후 급여, 세율 및 구매력 계산기',
    chooseRegionAria: '국가 또는 지역 선택',
    globalLabel: '글로벌',
  }),
  ja: Object.freeze({
    title: 'PayGauge | 世界の手取り給与・税率・購買力試算',
    description:
      '国・地域を選択し、政府公式データに基づき手取り給与、所得税率、インフレ購買力、税金の使途、全国所得パーセンタイルを試算できます。',
    subtitle: '世界の手取り給与・税率・購買力試算',
    chooseRegionAria: '国・地域を選択',
    globalLabel: 'グローバル',
  }),
  es: Object.freeze({
    title: 'PayGauge | Salario neto global, tasas impositivas y poder adquisitivo',
    description:
      'Elige un país o región para calcular salario neto, tasas impositivas, inflación, destino de impuestos y percentiles de ingresos con datos oficiales.',
    subtitle: 'Salario neto global, tasas impositivas y poder adquisitivo',
    chooseRegionAria: 'Elige un país o región',
    globalLabel: 'Global',
  }),
  vi: Object.freeze({
    title: 'PayGauge | Tính lương thực lĩnh, thuế suất & sức mua toàn cầu',
    description:
      'Chọn quốc gia hoặc khu vực để tính lương thực lĩnh, thuế suất, sức mua lạm phát, phân bổ ngân sách thuế và phân vị thu nhập theo dữ liệu chính thức.',
    subtitle: 'Tính lương thực lĩnh, thuế suất & sức mua toàn cầu',
    chooseRegionAria: 'Chọn quốc gia hoặc khu vực',
    globalLabel: 'Toàn cầu',
  }),
  th: Object.freeze({
    title: 'PayGauge | คำนวณเงินเดือนสุทธิ อัตราภาษี และกำลังซื้อทั่วโลก',
    description:
      'เลือกประเทศหรือภูมิภาคเพื่อคำนวณเงินเดือนสุทธิ อัตราภาษี เงินเฟ้อ การจัดสรรภาษี และเปอร์เซ็นไทล์รายได้จากข้อมูลภาครัฐ',
    subtitle: 'คำนวณเงินเดือนสุทธิ อัตราภาษี และกำลังซื้อทั่วโลก',
    chooseRegionAria: 'เลือกประเทศหรือภูมิภาค',
    globalLabel: 'ทั่วโลก',
  }),
  id: Object.freeze({
    title: 'PayGauge | Kalkulator Gaji Bersih, Tarif Pajak & Daya Beli Global',
    description:
      'Pilih negara atau wilayah untuk menghitung gaji bersih, tarif pajak, inflasi daya beli, alokasi anggaran pajak, dan persentil pendapatan dari data resmi.',
    subtitle: 'Kalkulator gaji bersih, tarif pajak & daya beli global',
    chooseRegionAria: 'Pilih negara atau wilayah',
    globalLabel: 'Global',
  }),
});

export function getGlobalHomeText(lang = 'en') {
  const code = normalizeLocale(lang);
  return GLOBAL_HOME_I18N[code] ?? GLOBAL_HOME_I18N.en;
}
