/* =========================================================================
 * LexiLenz — custom in-page hotkey listener
 * Injected on every page (lightweight). Detects the user's custom key
 * combos recorded in the popup and tells the background to run OCR.
 * ========================================================================= */
(() => {
  if (window.__webocrHotkeys) return;
  window.__webocrHotkeys = true;

  const DEF = { customSnip: 'Alt+Shift+A' };
  let cache = { ...DEF };

  async function refresh() {
    try {
      let v;
      try { v = await chrome.storage.sync.get(DEF); }
      catch { v = await chrome.storage.local.get(DEF); }
      cache = { ...DEF, ...v };
      if (!String(cache.customSnip || '').trim()) cache.customSnip = DEF.customSnip;
    } catch { /* keep defaults */ }
  }
  chrome.storage.onChanged.addListener(() => refresh());
  refresh();

  /* Same normalisation as the popup recorder so strings always match. */
  function normKey(k) {
    if (!k) return '';
    const map = {
      ' ': 'Space', 'Escape': 'Esc', 'Enter': 'Enter', 'Tab': 'Tab',
      'Backspace': 'Backspace', 'Delete': 'Delete', 'Insert': 'Insert',
      'Home': 'Home', 'End': 'End', 'PageUp': 'PageUp', 'PageDown': 'PageDown'
    };
    if (k in map) return map[k];
    if (/^F\d{1,2}$/.test(k)) return k;
    if (k.length === 1) return k.toUpperCase();
    return '';
  }

  function comboFromEvent(e) {
    const key = normKey(e.key);
    if (!key) return '';
    const mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');
    return mods.concat([key]).join('+');
  }

  // All frames receive the content script; only the top frame should fire the shortcut.
  if (window !== window.top) return;

  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (!cache.customSnip) return;

    const combo = comboFromEvent(e);
    if (!combo) return;

    if (combo !== cache.customSnip) return;

    /* Don't hijack typing inside form fields unless the combo uses a
     * strong modifier (Ctrl/Alt/Meta) or an F-key. */
    const t = e.target;
    const editable = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
    const strong = e.ctrlKey || e.altKey || e.metaKey || /^F\d{1,2}$/.test(combo);
    if (editable && !strong) return;

    e.preventDefault();
    e.stopPropagation();
    chrome.runtime.sendMessage({ type: 'WEBOCR_COMMAND', action: 'snip' }).catch(() => {});
  }, true);
})();
