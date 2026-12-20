// src/lib/i18n.js
// Shared bilingual (EN / zh-TW) UI copy for PayGauge so SSR and client-side
// language switching stay in sync without reloading the page.

import { formatAud } from './au-tax.js';
import { formatRatePct } from './au-insights.js';
import { CURRENCY_LOCALE, interpolate, useTranslations } from '../i18n/index.js';
import { formatToolPageTitle } from './site-nav.js';

export function getCalculatorLabels(lang, superPct = '12') {
  const { dict } = useTranslations(lang);
  const c = dict.calculator;
  return {
    ...c,
    incSuper: interpolate(c.incSuper, { superPct }),
    rowSuper: interpolate(c.rowSuper, { superPct }),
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
  const { t } = useTranslations(lang);
  return t('calculator.sacrificeHint', { amount: formatAud(incomeTaxSaved) });
}

export function formatConcessionalWarning(lang, financialYear, cap, excess) {
  const { t } = useTranslations(lang);
  return t('calculator.concessionalWarn', {
    fyDisplay: financialYear.replace('-', '–'),
    cap: formatAud(cap),
    excess: formatAud(excess),
  });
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
  const { t } = useTranslations(lang);
  const capFmt = formatAud(pkg.concessionalCap);
  const usedPctFmt = `${pkg.usedPct.toFixed(1)}%`;

  const badge = t('calculator.superBadge', { usedPct: usedPctFmt, cap: capFmt });
  const employerPart = t('calculator.superEmpPart', { amount: formatAud(pkg.employerSuper) });
  const leftText =
    pkg.salarySacrifice > 0
      ? `${employerPart} + ${t('calculator.superSacPart', { amount: formatAud(pkg.salarySacrifice) })}`
      : employerPart;

  const rightText = pkg.capExceeded
    ? t('calculator.superOverRight', { amount: formatAud(pkg.excessCap) })
    : t('calculator.superRemRight', { amount: formatAud(pkg.remainingCap) });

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
  const { t } = useTranslations(lang);
  const formattedAmt =
    salaryAmount && Number.isFinite(Number(salaryAmount))
      ? Number(salaryAmount).toLocaleString(CURRENCY_LOCALE)
      : null;

  return {
    eyebrow: t('calculator.eyebrow', { fyDisplay }),
    heading: t('calculator.heading'),
    sub: t('calculator.sub', { fyDisplay, firstBracketPct, statutorySuperPct }),
    footer: t('footers.tax', { fyDisplay }),
    title: formattedAmt
      ? t('meta.salaryLongTailTitle', { amount: formattedAmt, fyDisplay })
      : formatToolPageTitle('au', t('calculator.heading'), lang),
  };
}
