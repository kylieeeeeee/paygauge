// src/lib/calculator-ui/sticky-bar.js
// Manages the top sticky salary bar visibility, smooth scroll-back, and live figures.

import { formatAud } from '../au-tax.js';
import { useTranslations } from '../../i18n/index.js';

export function createStickyBarController(root, { controlsEl, amountInputEl }) {
  const bar = root.querySelector('[data-sticky-bar]');
  if (!bar) {
    return { update() {} };
  }

  const elFy = bar.querySelector('[data-sticky="fy"]');
  const elGross = bar.querySelector('[data-sticky="gross"]');
  const elNet = bar.querySelector('[data-sticky="net"]');
  const elEdit = bar.querySelector('[data-sticky="edit"]');

  function syncTopOffset() {
    const header = document.querySelector('header');
    const h = header ? header.getBoundingClientRect().height : 60;
    bar.style.setProperty('--sticky-bar-top', `${Math.round(h)}px`);
    return h;
  }

  function setVisible(visible) {
    bar.classList.toggle('is-visible', visible);
    bar.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function checkVisibility() {
    if (!controlsEl) return;
    const headerHeight = syncTopOffset();
    const rect = controlsEl.getBoundingClientRect();
    // Show sticky bar once the main controls card has scrolled above the header
    setVisible(rect.bottom < headerHeight + 12);
  }

  syncTopOffset();

  if (controlsEl && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      () => {
        checkVisibility();
      },
      { threshold: [0, 0.05, 0.15] }
    );
    observer.observe(controlsEl);
  }

  window.addEventListener('scroll', checkVisibility, { passive: true });
  window.addEventListener('resize', checkVisibility, { passive: true });
  checkVisibility();

  if (elEdit && controlsEl) {
    elEdit.addEventListener('click', () => {
      const headerHeight = syncTopOffset();
      const targetTop = Math.max(
        0,
        controlsEl.getBoundingClientRect().top + window.scrollY - headerHeight - 18
      );
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
      if (amountInputEl) {
        window.setTimeout(() => {
          amountInputEl.focus({ preventScroll: true });
          amountInputEl.select?.();
        }, 380);
      }
    });
  }

  return {
    update({ lang, financialYear, annualGross, annualNet }) {
      const fyDisplay = financialYear.replace('-', '–');
      if (elFy) {
        elFy.textContent = useTranslations(lang).t('calculator.fyChip', { fyDisplay });
      }
      if (elGross) {
        elGross.textContent = formatAud(annualGross);
      }
      if (elNet) {
        elNet.textContent = formatAud(annualNet);
      }
    },
  };
}
