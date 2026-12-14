// src/lib/au/tax-rates-i18n.js
// Multi-locale UI copy and plain-language formatters for the
// standalone Australian Tax Rates & Formulas page (/au/tax-rates).

import { formatAud } from '../au-tax.js';
import { normalizeLocale, useTranslations } from '../../i18n/index.js';

export function formatFyDisplay(fy) {
  return String(fy || '').replace('-', '–');
}

export function formatSignedAud(n) {
  const rounded = Math.round(Number.isFinite(n) ? n : 0);
  if (rounded === 0) return '$0';
  return `${rounded > 0 ? '+' : '-'}${formatAud(Math.abs(rounded))}`;
}

export function formatBracketRange(lang, threshold, limit) {
  const { t } = useTranslations(lang);
  const start = threshold === 0 ? '$0' : formatAud(threshold + 1);
  if (limit === null) {
    return t('taxRates.bracketOver', { start });
  }
  return `${start} – ${formatAud(limit)}`;
}

export function formatBracketFormula(lang, { threshold, rate, ratePct, base }) {
  const { t } = useTranslations(lang);
  if (rate === 0) {
    return t('taxRates.formulaNil');
  }
  if (base > 0) {
    return t('taxRates.formulaBaseOver', {
      base: formatAud(base),
      threshold: formatAud(threshold),
      ratePct,
    });
  }
  if (threshold > 0) {
    return t('taxRates.formulaOver', {
      threshold: formatAud(threshold),
      ratePct,
    });
  }
  return t('taxRates.formulaFlat', { ratePct });
}

export function getTaxRatesLabels(lang) {
  const { dict } = useTranslations(lang);
  return {
    ...dict.taxRates,
    pageTitle: dict.meta.taxRatesTitle,
    metaDescription: dict.meta.taxRatesDescription,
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
  const code = normalizeLocale(lang);
  const { t } = useTranslations(code);
  const fyDisp = formatFyDisplay(rules.financialYear);
  const l = getTaxRatesLabels(code);

  // 1. Medicare Levy
  const m = rules.medicare;
  const medicareHeadline = m.appliesToResidency ? `${m.ratePct}%` : t('taxRates.ruleExempt');
  let medicareDetail;
  if (!m.appliesToResidency) {
    medicareDetail = {
      'zh-TW': '非居民與打工度假簽證（417/462）免徵 2% 健保稅，僅適用澳洲稅務居民。',
      'zh-CN': '非居民与打工度假签证（417/462）免征 2% 医保税，仅适用澳洲税务居民。',
      ko: '비거주자 및 워킹홀리데이(417/462) 비자는 2% 메디케어 세금이 면제되며 호주 세법상 거주자에게만 적용됩니다.',
      ja: '非居住者およびワーキングホリデー（417/462）は 2% メディケア税が免除され、豪州税務居住者のみ対象です。',
      en: 'Foreign residents and working holiday makers are exempt from the 2% Medicare levy (Australian residents only).',
    }[code];
  } else if (m.reduction) {
    const low = formatAud(m.reduction.singleLower);
    const high = formatAud(m.reduction.singleUpper);
    const srcYr = formatFyDisplay(m.reduction.sourceYear);
    const sapto = formatAud(m.reduction.saptoLower);
    const pRate = m.reduction.phaseInRatePct;
    medicareDetail = {
      'zh-TW': `單身應稅所得 ${low} 以下免繳；${low}–${high} 按超出部分 ${pRate}% 遞增減免，高於 ${high} 全額課 2%${m.reduction.isProvisional ? `（低收入門檻暫援用 ATO ${srcYr} 標準）` : `（長者 SAPTO 起點 ${sapto}）`}。`,
      'zh-CN': `单身应税所得 ${low} 以下免缴；${low}–${high} 按超出部分 ${pRate}% 递减征收，高于 ${high} 全额征收 2%${m.reduction.isProvisional ? `（低收入门槛暂沿用 ATO ${srcYr} 标准）` : `（长者 SAPTO 起点 ${sapto}）`}。`,
      ko: `싱글 과세소득 ${low} 이하 면제, ${low}–${high} 구간은 초과분의 ${pRate}% 단계 적용, ${high} 초과 시 2% 전액 부과${m.reduction.isProvisional ? ` (저소득 기준 ATO ${srcYr} 잠정 적용)` : ` (SAPTO 기준 ${sapto})`}.`,
      ja: `単身の課税所得 ${low} 以下は免除、${low}–${high} は超過分の ${pRate}% で段階課税、${high} 超は 2% 全額課税${m.reduction.isProvisional ? `（低所得基準は ATO ${srcYr} を暫定適用）` : `（SAPTO 基準 ${sapto}）`}。`,
      en: `Singles under ${low} pay $0; ${low}–${high} phases in at ${pRate}% over ${low}; full 2% above ${high}${m.reduction.isProvisional ? ` (thresholds provisional from FY ${srcYr})` : ` (SAPTO lower: ${sapto})`}.`,
    }[code];
  } else {
    medicareDetail = {
      'zh-TW': `澳洲稅務居民基本稅率為應稅所得 ${m.ratePct}%（適用 ${fyDisp} 財年），低收入納稅人依年度 ATO 公告適用減免。`,
      'zh-CN': `澳洲税务居民基本税率为应税所得 ${m.ratePct}%（适用 ${fyDisp} 财年），低收入纳税人按年度 ATO 公告适用减免。`,
      ko: `호주 세법상 거주자 기준 과세소득의 ${m.ratePct}% (${fyDisp} 회계연도)이며 저소득자는 ATO 연간 기준에 따라 감면됩니다.`,
      ja: `豪州税務居住者の標準税率は課税所得の ${m.ratePct}%（${fyDisp} 年度）で、低所得者には ATO の減免基準が適用されます。`,
      en: `Standard ${m.ratePct}% of taxable income for Australian residents in FY ${fyDisp}, with annual ATO low-income reductions.`,
    }[code];
  }

  // 2. MLS
  const mls = rules.mls;
  const mlsHeadline = `${formatAud(mls.singleBaseMax)}+`;
  const mlsRates = `${mls.ratesPct.tier1}% / ${mls.ratesPct.tier2}% / ${mls.ratesPct.tier3}%`;
  const mlsDetail = {
    'zh-TW': `無私人住院保險時課徵 ${mlsRates}：單身超過 ${formatAud(mls.singleBaseMax)}（高階 ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}）、家庭超過 ${formatAud(mls.familyBaseMax)}（第二名子女起每增 1 人 +${formatAud(mls.childIncrement)}）。`,
    'zh-CN': `无私人住院保险时征收 ${mlsRates}：单身超过 ${formatAud(mls.singleBaseMax)}（高档 ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}）、家庭超过 ${formatAud(mls.familyBaseMax)}（第二名子女起每增 1 人 +${formatAud(mls.childIncrement)}）。`,
    ko: `민간 입원 보험 미가입 시 ${mlsRates} 부과: 싱글 ${formatAud(mls.singleBaseMax)} 초과 (상위 구간 ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}), 가족 ${formatAud(mls.familyBaseMax)} 초과 (자녀 2명째부터 1인당 +${formatAud(mls.childIncrement)}).`,
    ja: `民間入院保険に未加入の場合 ${mlsRates} 課税：単身 ${formatAud(mls.singleBaseMax)} 超（上位 ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}）、家族 ${formatAud(mls.familyBaseMax)} 超（2人目以降の子1人につき +${formatAud(mls.childIncrement)}）。`,
    en: `Without private hospital cover, ${mlsRates} applies above ${formatAud(mls.singleBaseMax)} (single; tiers ${formatAud(mls.singleTier1Max)} / ${formatAud(mls.singleTier2Max)}) or ${formatAud(mls.familyBaseMax)} (family, +${formatAud(mls.childIncrement)} per child after the first).`,
  }[code];

  // 3. LITO
  const lito = rules.lito;
  const litoHeadline = lito.appliesToResidency
    ? t('taxRates.ruleUpTo', { amount: formatAud(lito.maxOffset) })
    : t('taxRates.ruleNa');
  let litoDetail;
  if (!lito.appliesToResidency) {
    litoDetail = {
      'zh-TW': 'LITO 僅限澳洲稅務居民享有，非居民與打工度假簽證不適用。',
      'zh-CN': 'LITO 仅限澳洲税务居民享有，非居民与打工度假签证不适用。',
      ko: 'LITO는 호주 세법상 거주자 전용 세액공제로, 비거주자 및 워킹홀리데이 비자에는 적용되지 않습니다.',
      ja: 'LITO は豪州税務居住者限定の税額控除であり、非居住者・ワーホリビザには適用されません。',
      en: 'LITO is available only to Australian tax residents (not WHM or non-residents).',
    }[code];
  } else {
    const activeExtra =
      lito.currentOffset > 0
        ? {
            'zh-TW': `目前年薪可折抵 ${formatAud(lito.currentOffset)}。`,
            'zh-CN': `当前年薪可抵扣 ${formatAud(lito.currentOffset)}。`,
            ko: ` 입력 연봉 기준 ${formatAud(lito.currentOffset)} 공제 적용.`,
            ja: ` 入力年収では ${formatAud(lito.currentOffset)} が控除されます。`,
            en: ` Applies ${formatAud(lito.currentOffset)} at entered salary.`,
          }[code]
        : '';
    litoDetail = {
      'zh-TW': `應稅所得 ${formatAud(lito.fullThreshold)} 以下享全額 ${formatAud(lito.maxOffset)}，${formatAud(lito.fullThreshold + 1)}–${formatAud(lito.midThreshold)} 每元遞減 5¢，至 ${formatAud(lito.maxIncome)} 歸零；僅可折抵所得稅、不可退現。${activeExtra}`,
      'zh-CN': `应税所得 ${formatAud(lito.fullThreshold)} 以下享全额 ${formatAud(lito.maxOffset)}，${formatAud(lito.fullThreshold + 1)}–${formatAud(lito.midThreshold)} 每元递减 5¢，至 ${formatAud(lito.maxIncome)} 归零；仅可抵扣个税、不可退现。${activeExtra}`,
      ko: `과세소득 ${formatAud(lito.fullThreshold)} 이하 전액 ${formatAud(lito.maxOffset)} 공제, ${formatAud(lito.fullThreshold + 1)}–${formatAud(lito.midThreshold)} 구간 $1당 5¢ 감소 후 ${formatAud(lito.maxIncome)}에서 종료(소득세만 공제, 현금 환급 불가).${activeExtra}`,
      ja: `課税所得 ${formatAud(lito.fullThreshold)} 以下は満額 ${formatAud(lito.maxOffset)}、${formatAud(lito.fullThreshold + 1)}–${formatAud(lito.midThreshold)} は $1 あたり 5¢ 減額され ${formatAud(lito.maxIncome)} で終了（所得税控除のみ・還付不可）。${activeExtra}`,
      en: `Full ${formatAud(lito.maxOffset)} up to ${formatAud(lito.fullThreshold)}; tapers 5¢/$1 to ${formatAud(lito.midThreshold)}, then 1.5¢/$1 to $0 at ${formatAud(lito.maxIncome)}. Non-refundable (income tax only).${activeExtra}`,
    }[code];
  }

  // 4. Superannuation
  const sup = rules.superannuation;
  const superHeadline = `${sup.ratePct}% SG`;
  const capText = formatAud(sup.concessionalCap);
  let mcbNote = '';
  if (sup.mcbPeriod === 'annual') {
    mcbNote = {
      'zh-TW': `，最高提撥基數上限（MCB）${formatAud(sup.mcbAmount)} / 年`,
      'zh-CN': `，最高缴纳基数上限（MCB）${formatAud(sup.mcbAmount)} / 年`,
      ko: `, 연간 최대 납입 기준 소득(MCB) ${formatAud(sup.mcbAmount)}`,
      ja: `、年間拠出上限基準所得（MCB）${formatAud(sup.mcbAmount)} / 年`,
      en: `, with a ${formatAud(sup.mcbAmount)}/yr max contribution base (MCB)`,
    }[code];
  } else if (sup.mcbPeriod === 'quarterly') {
    mcbNote = {
      'zh-TW': `，最高提撥基數（MCB）${formatAud(sup.mcbAmount)} / 季（年等值 ${formatAud(sup.mcbAnnualEquivalent)}）`,
      'zh-CN': `，最高缴纳基数（MCB）${formatAud(sup.mcbAmount)} / 季（年等值 ${formatAud(sup.mcbAnnualEquivalent)}）`,
      ko: `, 분기별 최대 기준 소득(MCB) ${formatAud(sup.mcbAmount)} (연 환산 ${formatAud(sup.mcbAnnualEquivalent)})`,
      ja: `、四半期拠出上限基準（MCB）${formatAud(sup.mcbAmount)} / 四半期（年換算 ${formatAud(sup.mcbAnnualEquivalent)}）`,
      en: `, with a ${formatAud(sup.mcbAmount)}/qtr MCB (${formatAud(sup.mcbAnnualEquivalent)}/yr)`,
    }[code];
  }
  const superDetail = {
    'zh-TW': `${fyDisp} 雇主法定最低提撥 ${sup.ratePct}%；年度稅前優惠提撥上限（Concessional Cap）為 ${capText}${mcbNote}。`,
    'zh-CN': `${fyDisp} 雇主法定最低缴纳 ${sup.ratePct}%；年度税前优惠缴纳上限（Concessional Cap）为 ${capText}${mcbNote}。`,
    ko: `${fyDisp} 회계연도 고용주 법정 최소 납입률 ${sup.ratePct}%, 연간 세제혜택 한도(Concessional Cap) ${capText}${mcbNote}.`,
    ja: `${fyDisp} 年度の雇用主法定拠出率は ${sup.ratePct}%、年間優遇拠出上限（Concessional Cap）は ${capText}${mcbNote}。`,
    en: `Statutory employer Super Guarantee is ${sup.ratePct}% in FY ${fyDisp}; annual concessional cap is ${capText}${mcbNote}.`,
  }[code];

  // 5. HECS-HELP
  const help = rules.help;
  const helpHeadline = `${formatAud(help.minRepaymentStart)}+`;
  const helpDetail =
    help.system === 'marginal'
      ? {
          'zh-TW': `還款所得超過 ${formatAud(help.nilMax)} 起徵（2025–26 起採邊際制消除跨階懸崖：起徵段超出部分 ${help.firstPaidRatePct}%，達 ${formatAud(help.topMin)} 以上按總額 ${help.topRatePct}%）。`,
          'zh-CN': `还款所得超过 ${formatAud(help.nilMax)} 起征（2025–26 起采用边际制消除跨档悬崖：起征档超出部分 ${help.firstPaidRatePct}%，达 ${formatAud(help.topMin)} 以上按总额 ${help.topRatePct}%）。`,
          ko: `상환 기준 소득 ${formatAud(help.nilMax)} 초과 시 개시 (2025–26부터 한계 구간제 적용: 초과분 ${help.firstPaidRatePct}%, ${formatAud(help.topMin)} 이상은 총액의 ${help.topRatePct}%).`,
          ja: `返済対象所得 ${formatAud(help.nilMax)} 超から開始（2025–26 より限界方式を導入：超過分 ${help.firstPaidRatePct}%、${formatAud(help.topMin)} 以上は総額の ${help.topRatePct}%）。`,
          en: `Starts above ${formatAud(help.nilMax)} under the marginal system (2025–26+, removing bracket cliffs): ${help.firstPaidRatePct}% over threshold, switching to ${help.topRatePct}% of total at ${formatAud(help.topMin)}+.`,
        }[code]
      : {
          'zh-TW': `還款所得達 ${formatAud(help.minRepaymentStart)} 起徵（${fyDisp} 採全額計徵制，依區間按總還款所得課徵 ${help.firstPaidRatePct}%–${help.topRatePct}%）。`,
          'zh-CN': `还款所得达 ${formatAud(help.minRepaymentStart)} 起征（${fyDisp} 采用全额计征制，按区间对总还款所得征收 ${help.firstPaidRatePct}%–${help.topRatePct}%）。`,
          ko: `상환 기준 소득 ${formatAud(help.minRepaymentStart)} 이상 시 개시 (${fyDisp} 총액 기준 구간별 ${help.firstPaidRatePct}%–${help.topRatePct}%).`,
          ja: `返済対象所得 ${formatAud(help.minRepaymentStart)} 以上から開始（${fyDisp} は総額課税方式で ${help.firstPaidRatePct}%–${help.topRatePct}%）。`,
          en: `Starts at ${formatAud(help.minRepaymentStart)} under the FY ${fyDisp} total-income schedule (${help.firstPaidRatePct}%–${help.topRatePct}% levied on total repayment income across ${help.tiersCount - 1} paid bands).`,
        }[code];

  // 6. 2026-27 Standard Work Deduction ($1,000)
  const sd = rules.standardDeduction;
  const stdHeadline = formatAud(sd.amount);
  const stdExtra = sd.isActiveForSelection
    ? sd.estimatedTaxSaved > 0
      ? {
          'zh-TW': `目前年薪套用可省稅約 ${formatAud(sd.estimatedTaxSaved)} / 年。`,
          'zh-CN': `当前年薪套用可省税约 ${formatAud(sd.estimatedTaxSaved)} / 年。`,
          ko: ` 현재 연봉 기준 약 ${formatAud(sd.estimatedTaxSaved)}/년 절세 가능.`,
          ja: ` 現在の年収では年間約 ${formatAud(sd.estimatedTaxSaved)} の節税効果。`,
          en: ` Saves approx. ${formatAud(sd.estimatedTaxSaved)}/yr at this salary.`,
        }[code]
      : ''
    : {
        'zh-TW': '僅適用於 2026–27 財年澳洲稅務居民。',
        'zh-CN': '仅适用于 2026–27 财年澳洲税务居民。',
        ko: ' 2026–27 회계연도 호주 세법상 거주자에게만 적용.',
        ja: ' 2026–27 年度の豪州税務居住者のみ対象です。',
        en: ' Applies to FY 2026–27 Australian tax residents only.',
      }[code];
  const stdDetail = {
    'zh-TW': `2026–27 財年起，澳洲稅務居民可直接申報 $1,000 工作費用標準扣除額（免附收據）；實際支出較高者仍可憑證列舉。${stdExtra}`,
    'zh-CN': `2026–27 财年起，澳洲税务居民可直接申报 $1,000 工作费用标准扣除额（免附收据）；实际支出较高者仍可凭票据实报。${stdExtra}`,
    ko: `2026–27 회계연도부터 호주 세법상 거주자는 영수증 없이 $1,000 업무 경비 표준 공제를 신청할 수 있습니다(실제 경비가 더 크면 증빙 청구 가능).${stdExtra}`,
    ja: `2026–27 年度より、豪州税務居住者は領収書不要で $1,000 の標準経費控除を申請可能（実費が上回る場合は実費申告も可）。${stdExtra}`,
    en: `From FY 2026–27, Australian tax residents may claim an instant $1,000 work-related standard deduction without receipts (or substantiate higher actual expenses).${stdExtra}`,
  }[code];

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
