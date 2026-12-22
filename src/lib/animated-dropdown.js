// src/lib/animated-dropdown.js
// Shared client controller helper for src/components/inflation/AnimatedSelect.astro.

const CHECK_ICON_SVG =
  '<svg class="pg-dd-check" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
  '<path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />' +
  '</svg>';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Bind an AnimatedSelect popover dropdown and expose a clean get/set/setOptions API.
 */
export function createAnimatedDropdown(wrapperEl, { onOpen, onChange } = {}) {
  const input = wrapperEl?.querySelector('input[type="hidden"]');
  const trigger = wrapperEl?.querySelector('[data-pg-trigger]');
  const textEl = wrapperEl?.querySelector('[data-pg-text]');
  const menu = wrapperEl?.querySelector('[data-pg-menu]');

  if (!wrapperEl || !input || !trigger || !menu) {
    return {
      getValue: () => '',
      setValue() {},
      setOptions() {
        return '';
      },
      close() {},
      isOpen: () => false,
      wrapperEl: null,
    };
  }

  function getOptionButtons() {
    return [...menu.querySelectorAll('[data-pg-option]')];
  }

  function setOpen(nextOpen) {
    wrapperEl.classList.toggle('is-open', nextOpen);
    trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (nextOpen) {
      onOpen?.();
      const activeBtn = menu.querySelector('.pg-dd-option.active');
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function selectValue(nextVal, { emit = true } = {}) {
    const valStr = String(nextVal);
    const changed = input.value !== valStr;
    input.value = valStr;

    let matchedLabel = valStr;
    getOptionButtons().forEach((btn) => {
      const isMatch = btn.getAttribute('data-pg-option') === valStr;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      if (isMatch) {
        matchedLabel = btn.querySelector('span')?.textContent ?? valStr;
      }
    });
    if (textEl) textEl.textContent = matchedLabel;
    if (emit && changed) {
      onChange?.(valStr);
    }
  }

  function setOptions(items, preferredValue) {
    const current = preferredValue !== undefined ? String(preferredValue) : input.value;
    const availableValues = items.map((it) => String(it.value));
    const nextVal = availableValues.includes(current)
      ? current
      : availableValues[0] ?? '';

    menu.innerHTML = items
      .map((it) => {
        const valStr = String(it.value);
        const active = valStr === nextVal;
        return (
          `<li role="presentation">` +
          `<button type="button" role="option" class="pg-dd-option${active ? ' active' : ''}" ` +
          `data-pg-option="${escapeHtml(valStr)}" aria-selected="${active ? 'true' : 'false'}">` +
          `<span>${escapeHtml(it.label)}</span>${CHECK_ICON_SVG}</button></li>`
        );
      })
      .join('');

    selectValue(nextVal, { emit: false });
    return nextVal;
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !wrapperEl.classList.contains('is-open');
    setOpen(willOpen);
  });

  menu.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pg-option]');
    if (!btn) return;
    const val = btn.getAttribute('data-pg-option');
    setOpen(false);
    if (val !== null) {
      selectValue(val, { emit: true });
    }
    trigger.focus();
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const opts = getOptionButtons();
      const curIdx = opts.findIndex((o) => o.getAttribute('data-pg-option') === input.value);
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (curIdx + delta + opts.length) % opts.length;
      opts[nextIdx]?.focus();
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  });

  menu.addEventListener('keydown', (e) => {
    const opts = getOptionButtons();
    const focusedIdx = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      opts[(focusedIdx + 1) % opts.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(focusedIdx - 1 + opts.length) % opts.length]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      trigger.focus();
    }
  });

  return {
    getValue: () => input.value,
    setValue: (val) => selectValue(val, { emit: false }),
    setOptions,
    close: () => setOpen(false),
    isOpen: () => wrapperEl.classList.contains('is-open'),
    wrapperEl,
  };
}

/**
 * Close any open dropdown in `dropdowns` when clicking outside or pressing Escape.
 */
export function bindDropdownOutsideClose(dropdowns) {
  const list = dropdowns.filter((d) => d && d.wrapperEl);
  document.addEventListener('click', (e) => {
    list.forEach((dd) => {
      if (dd.isOpen() && !dd.wrapperEl.contains(e.target)) {
        dd.close();
      }
    });
  });
}
