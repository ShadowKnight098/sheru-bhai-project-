/**
 * Announces status updates using native ariaNotify() when available,
 * falling back to a persistent polite ARIA live region.
 */
export function announcePolite(message: string): void {
  const anyDoc = document as unknown as { ariaNotify?: (text: string) => void };
  if (typeof anyDoc.ariaNotify === 'function') {
    try {
      anyDoc.ariaNotify(message);
      return;
    } catch {
      // fall through
    }
  }
  const region = document.getElementById('punchly-live-announcer');
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = message;
  });
}

/**
 * Keeps aria-invalid and aria-describedby synchronized with native :user-invalid
 * on forms (following modern-web-guidance validate-input-after-interaction).
 */
export function installUserInvalidAriaSync(): () => void {
  const linkError = (el: HTMLElement, shown: boolean) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const flagged = new WeakSet<Element>();
  const syncAria = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return;
    if (!target.matches('input, select, textarea')) return;
    let invalid = false;
    try {
      invalid = target.matches(':user-invalid');
    } catch {
      return;
    }
    if (invalid) {
      target.setAttribute('aria-invalid', 'true');
      linkError(target, true);
      flagged.add(target);
    } else if (flagged.has(target) || target.getAttribute('aria-invalid') !== 'true') {
      target.setAttribute('aria-invalid', 'false');
      linkError(target, false);
      flagged.delete(target);
    }
  };

  document.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

  const onBlur = (e: FocusEvent) => syncAria(e.target);
  const onInput = (e: Event) => {
    if (e.target instanceof HTMLElement && e.target.hasAttribute('aria-invalid')) {
      syncAria(e.target);
    }
  };
  const onChange = (e: Event) => syncAria(e.target);
  const onInvalid = (e: Event) => syncAria(e.target);

  document.addEventListener('blur', onBlur, true);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange, true);
  document.addEventListener('invalid', onInvalid, true);

  return () => {
    document.removeEventListener('blur', onBlur, true);
    document.removeEventListener('input', onInput);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('invalid', onInvalid, true);
  };
}
