/* =========================================================================
 * LexiLenz — Writing Assist (in-page part)
 * Offline English completions, next-word predictions, spelling fixes,
 * confident autocorrect and light grammar checks for editable fields.
 * Ranking lives in assist-engine.js. Typed text never leaves the device;
 * personal words and learned usage are kept in extension storage through
 * the background worker.
 * ========================================================================= */
(() => {
  if (window.__lexiAssist) return;

  const DEFAULTS = {
    spellAssist: true,
    spellSuggest: true,
    spellAutoCorrect: true,
    spellAutoComplete: true,
    spellLearn: true,
    spellLanguage: 'auto',
    spellDisabledSites: []
  };
  const SETTING_KEYS = Object.keys(DEFAULTS);
  // Regions that write British spelling (colour, organise, travelling).
  const GB_REGIONS = new Set(['GB', 'UK', 'IN', 'AU', 'NZ', 'IE', 'ZA', 'SG', 'HK', 'PK', 'BD', 'LK', 'NP', 'NG', 'KE', 'GH', 'UG', 'TZ', 'ZW', 'ZM', 'MY', 'MT', 'CY', 'JM', 'TT', 'BW', 'NA', 'MU', 'FJ']);

  const SENSITIVE_HINTS = /(?:pass(?:word|wd|code|phrase)|pwd|e-?mail|user(?:name|[\s_-]?id)|login|log[\s_-]?in|sign[\s_-]?in|accounts?(?:[\s_-]|$)|card(?:[\s_-]?(?:number|no|holder))?|credit[\s_-]?card|cc[\s_-]?(?:num|number|csc|cvv|exp)|cvv|cvc|otp|one[\s_-]?time(?:[\s_-]?code)?|2fa|mfa|(?:^|[\s_-])auth(?:entication|orization)?(?:[\s_-]|$)|access[\s_-]?token|api[\s_-]?key|secrets?(?:[\s_-]|$)|ssn|social[\s_-]?security|tax[\s_-]?id|phone|mobile|telephone|\btel\b|street[\s_-]?address|postal[\s_-]?code|zip[\s_-]?code|iban|swift|routing[\s_-]?number|coupon|promo[\s_-]?code)/i;
  const SENSITIVE_AUTOCOMPLETE = /password|email|username|one-time-code|cc-|tel|street-address|postal-code|organization|given-name|family-name|(?:^|\s)name(?:\s|$)/i;
  const SENSITIVE_TYPES = new Set(['password', 'email', 'tel', 'url', 'number', 'date', 'datetime-local', 'month', 'week', 'time', 'color', 'file', 'range', 'hidden', 'button', 'submit', 'reset', 'image', 'checkbox', 'radio']);
  const CODE_EDITOR_SELECTOR = '.monaco-editor,.monaco-diff-editor,.CodeMirror,.cm-editor,.cm-content,.ace_editor,.ace_content,.ace_text-input,pre[contenteditable],code[contenteditable],[data-mode="ace"],[data-gramm="false"]';
  const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'TR', 'TABLE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'DD', 'DT', 'DL', 'FIGCAPTION', 'ADDRESS', 'MAIN', 'ASIDE', 'NAV']);
  const HOST_ID = 'lexilenz-assist-host';
  const LETTER = /[A-Za-z]/;
  const WORD_CHAR = /[A-Za-z'’]/;

  let settings = { ...DEFAULTS };
  let settingsReady = null;
  let engine = null;
  let enginePromise = null;
  let engineVariant = '';
  let userDataAt = 0;
  let incognito = false;
  try { incognito = !!(chrome.extension && chrome.extension.inIncognitoContext); } catch { /* unknown */ }

  let ui = null;
  let active = null;
  let evalTimer = 0;
  let evalToken = 0;
  let composing = false;
  let replacing = false;
  let toastTimer = 0;
  let lastUndo = null;
  let focusedField = null;
  const dismissed = new Set();
  const attached = new WeakSet();
  const learnQueue = { u: Object.create(null), b: Object.create(null), n: 0 };
  let learnTimer = 0;

  /* ------------------------------------------------------------------ */
  /* settings, extension messaging                                       */
  /* ------------------------------------------------------------------ */

  const alive = () => { try { return !!chrome.runtime?.id; } catch { return false; } };
  async function send(message) {
    if (!alive()) return null;
    try { return await chrome.runtime.sendMessage(message); } catch { return null; }
  }

  function applySettings(values) {
    if (!values || typeof values !== 'object') return;
    for (const key of SETTING_KEYS) {
      if (!(key in values) || values[key] === undefined) continue;
      if (Array.isArray(DEFAULTS[key])) settings[key] = Array.isArray(values[key]) ? values[key] : [];
      else if (typeof DEFAULTS[key] === 'boolean') settings[key] = values[key] !== false;
      else settings[key] = String(values[key]);
    }
  }

  function ensureSettings() {
    if (!settingsReady) {
      settingsReady = chrome.storage.sync.get(DEFAULTS)
        .then(applySettings)
        .catch(() => { /* defaults stay */ });
    }
    return settingsReady;
  }

  function siteEnabled() {
    return settings.spellAssist && !settings.spellDisabledSites.includes(location.hostname);
  }

  function variant() {
    if (settings.spellLanguage === 'en-GB') return 'GB';
    if (settings.spellLanguage === 'en-US') return 'US';
    for (const tag of navigator.languages || [navigator.language || '']) {
      const region = /^[a-z]{2,3}-([a-z]{2})\b/i.exec(tag);
      if (region) return GB_REGIONS.has(region[1].toUpperCase()) ? 'GB' : 'US';
    }
    return 'US';
  }

  /* ------------------------------------------------------------------ */
  /* engine and personal data                                            */
  /* ------------------------------------------------------------------ */

  async function fetchText(path) {
    const response = await fetch(chrome.runtime.getURL(path));
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return response.text();
  }

  function ensureEngine() {
    const wanted = variant();
    if (engine && engineVariant === wanted) return Promise.resolve(engine);
    if (enginePromise && engineVariant === wanted) return enginePromise;
    engineVariant = wanted;
    enginePromise = (async () => {
      if (typeof window.Typo !== 'function' || !window.LexiAssistEngine) throw new Error('Writing assist files are missing');
      const [aff, dic, words] = await Promise.all([
        fetchText('vendor/spell/en_US.aff'),
        fetchText(`vendor/spell/en_${wanted}.dic`),
        fetchText('vendor/spell/en_words.txt')
      ]);
      const dict = new window.Typo(`en_${wanted}`, aff, dic);
      if (!dict.loaded) throw new Error('Dictionary failed to load');
      const next = window.LexiAssistEngine.create({ dict, wordsText: words });
      if (engineVariant !== wanted) return engine;
      engine = next;
      userDataAt = 0;
      await refreshUserData();
      return engine;
    })().catch(error => {
      enginePromise = null;
      engineVariant = '';
      try { console.debug('LexiLenz Writing Assist unavailable:', error && error.message); } catch { /* ignore */ }
      return null;
    });
    return enginePromise;
  }

  async function refreshUserData(force) {
    if (!engine || (!force && Date.now() - userDataAt < 60000)) return;
    userDataAt = Date.now();
    const data = await send({ type: 'ASSIST_GET' });
    if (data && data.ok) {
      engine.setUser({
        personal: data.personal,
        ignored: data.ignored,
        learned: settings.spellLearn ? data.learned : { u: {}, b: {} }
      });
    }
  }

  function updateWord(op, word) {
    const w = String(word || '').replace(/’/g, "'").toLowerCase();
    if (!w) return;
    send({ type: 'ASSIST_WORD', op, word: w }).then(() => refreshUserData(true));
  }

  /* Learned usage: word counts and word pairs, kept on this device only. */
  function queueLearn(word, prev) {
    if (!settings.spellLearn || incognito || !engine) return;
    const w = word.replace(/’/g, "'").toLowerCase();
    if (!/^[a-z][a-z']{1,30}$/.test(w) || engine.typoFor(w)) return;
    learnQueue.u[w] = (learnQueue.u[w] || 0) + 1;
    const p = prev ? prev.replace(/’/g, "'").toLowerCase() : '';
    if (p && /^[a-z][a-z']{0,30}$/.test(p)) learnQueue.b[`${p} ${w}`] = (learnQueue.b[`${p} ${w}`] || 0) + 1;
    learnQueue.n++;
    engine.learnLocal(w, p);
    if (!learnTimer) learnTimer = setTimeout(flushLearning, 20000);
  }

  function flushLearning() {
    clearTimeout(learnTimer);
    learnTimer = 0;
    if (!learnQueue.n) return;
    const payload = { type: 'ASSIST_LEARN', u: learnQueue.u, b: learnQueue.b };
    learnQueue.u = Object.create(null);
    learnQueue.b = Object.create(null);
    learnQueue.n = 0;
    send(payload);
  }

  /* ------------------------------------------------------------------ */
  /* field detection                                                     */
  /* ------------------------------------------------------------------ */

  function directKind(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.tagName === 'TEXTAREA') return 'textarea';
    if (el.tagName === 'INPUT') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      return type === 'text' || type === 'search' ? 'input' : '';
    }
    return el.isContentEditable ? 'contenteditable' : '';
  }

  function onHost(...hosts) {
    const host = location.hostname.toLowerCase();
    return hosts.some(h => host === h || host.endsWith('.' + h));
  }

  // Gmail and WhatsApp turn native spellcheck off in their composers because
  // they run their own; LexiLenz is still allowed in those message bodies.
  function isTrustedComposer(el) {
    if (!el.isContentEditable) return false;
    const label = (el.getAttribute('aria-label') || el.getAttribute('aria-placeholder') || el.getAttribute('data-placeholder') || '').trim().toLowerCase();
    if (onHost('mail.google.com')) {
      return label === 'message body' || el.matches('[g_editable="true"],[role="textbox"][aria-multiline="true"]');
    }
    if (onHost('web.whatsapp.com')) {
      return /^(type a message|message)$/.test(label) ||
        (el.getAttribute('role') === 'textbox' && /^(1|10)$/.test(el.getAttribute('data-tab') || ''));
    }
    return false;
  }

  function isSensitive(el, trusted) {
    if (el.tagName === 'INPUT' && SENSITIVE_TYPES.has((el.getAttribute('type') || 'text').toLowerCase())) return true;
    if (el.disabled || el.readOnly) return true;
    if (!trusted && el.closest('[spellcheck="false"]')) return true;
    if (el.hasAttribute('list')) return true;
    if (SENSITIVE_AUTOCOMPLETE.test(el.getAttribute('autocomplete') || '')) return true;
    const role = (el.getAttribute('role') || '').toLowerCase();
    const ariaAuto = (el.getAttribute('aria-autocomplete') || 'none').toLowerCase();
    if (role === 'combobox' || (role === 'searchbox' && ariaAuto !== 'none') || ariaAuto !== 'none') return true;
    try {
      if (el.closest('[role="combobox"],[role="listbox"],[aria-autocomplete="list"],[aria-autocomplete="both"],[aria-autocomplete="inline"],[aria-haspopup="listbox"]')) return true;
    } catch { /* selector unsupported */ }
    const hints = [el.getAttribute('name'), el.id, el.getAttribute('aria-label'), el.getAttribute('placeholder'),
      typeof el.className === 'string' ? el.className : ''].filter(Boolean).join(' ');
    if (hints && SENSITIVE_HINTS.test(hints)) return true;
    const lang = el.closest('[lang]')?.getAttribute('lang');
    if (lang && !/^en\b/i.test(lang) && lang !== document.documentElement.getAttribute('lang')) return true;
    return false;
  }

  function fieldFor(target, allowInternal) {
    if (!target || target.nodeType !== 1 || !target.isConnected) return null;
    if (!allowInternal && target.closest(`#${HOST_ID}, #webocr-host`)) return null;
    let el = target;
    if (!directKind(el)) {
      const host = el.closest('[contenteditable]:not([contenteditable="false"])');
      if (!host || !host.isContentEditable) return null;
      el = host;
      // Use the outermost editable root, not an inner editable span.
      while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
    }
    if (!directKind(el)) return null;
    const trusted = isTrustedComposer(el);
    if (isSensitive(el, trusted)) return null;
    if (!trusted) {
      try { if (el.closest(CODE_EDITOR_SELECTOR)) return null; } catch { /* ignore */ }
    }
    return el;
  }

  function isFocused(el) {
    if (!el || !el.isConnected) return false;
    try {
      if (document.activeElement === el) return true;
      const root = el.getRootNode();
      if (root && root.activeElement === el) return true;
      if (el.isContentEditable && el.contains(root.activeElement || document.activeElement)) return true;
      return el.matches(':focus-within');
    } catch { return false; }
  }

  function deepActiveElement() {
    let node = document.activeElement;
    while (node && node.shadowRoot && node.shadowRoot.activeElement) node = node.shadowRoot.activeElement;
    return node;
  }

  /* ------------------------------------------------------------------ */
  /* text context around the caret                                       */
  /* ------------------------------------------------------------------ */

  function selectionFor(el) {
    const root = el.getRootNode();
    if (root && root !== document && typeof root.getSelection === 'function') {
      try { const sel = root.getSelection(); if (sel) return sel; } catch { /* fall through */ }
    }
    return window.getSelection();
  }

  function blockFor(el, node) {
    let cur = node.nodeType === 1 ? node : node.parentElement;
    while (cur && cur !== el) {
      if (BLOCK_TAGS.has(cur.tagName)) return cur;
      cur = cur.parentElement;
    }
    return el;
  }

  function lastTextIn(node) {
    if (!node) return null;
    if (node.nodeType === 3) return node;
    for (let child = node.lastChild; child; child = child.previousSibling) {
      const found = lastTextIn(child);
      if (found) return found;
    }
    return null;
  }

  /* { text, caret } for the caret's paragraph. For rich editors, line breaks
   * and nested blocks become "\n" so words never merge across lines. */
  function getContext(el, kind) {
    if (kind !== 'contenteditable') {
      const start = el.selectionStart, end = el.selectionEnd;
      if (start == null || start !== end) return null;
      return { el, kind, text: el.value, caret: end };
    }
    const sel = selectionFor(el);
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    let node = range.startContainer, offset = range.startOffset;
    if (!el.contains(node)) return null;
    if (node.nodeType !== 3) {
      const before = node.childNodes[offset - 1];
      node = lastTextIn(before);
      if (!node || (before && before.nodeName === 'BR')) return null;
      offset = node.nodeValue.length;
    }
    const block = blockFor(el, node);
    const segs = [];
    let text = '';
    let caret = -1;
    let lastBlock = null;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === 1) {
        if (n.tagName === 'BR' && text && !text.endsWith('\n')) text += '\n';
        continue;
      }
      const owner = blockFor(block, n);
      if (lastBlock && owner !== lastBlock && text && !text.endsWith('\n')) text += '\n';
      lastBlock = owner;
      if (n === node) caret = text.length + offset;
      segs.push({ node: n, start: text.length });
      text += n.nodeValue;
      if (text.length > 60000 && caret >= 0) break;
    }
    if (caret < 0) return null;
    return { el, kind, text, caret, segs };
  }

  function domPoint(ctx, offset, isEnd) {
    for (const seg of ctx.segs) {
      const len = seg.node.nodeValue.length;
      if (isEnd ? (offset > seg.start && offset <= seg.start + len) : (offset >= seg.start && offset < seg.start + len)) {
        return [seg.node, offset - seg.start];
      }
    }
    const last = ctx.segs[ctx.segs.length - 1];
    if (last && offset === last.start + last.node.nodeValue.length) return [last.node, offset - last.start];
    return null;
  }

  function wordBefore(text, end) {
    const m = /([A-Za-z][A-Za-z'’]*)$/.exec(text.slice(Math.max(0, end - 40), end));
    if (!m) return null;
    const start = end - m[1].length;
    const before = text[start - 1] || '';
    if (before && (/[\p{L}\p{N}_@#/\\$`~^|=<>{}[\]]/u.test(before) || (before === '.' && /\w/.test(text[start - 2] || '')))) return null;
    return { word: m[1], start, end };
  }

  /* Previous word, only when separated by plain spaces (same clause). */
  function previousWordAt(text, start) {
    const chunk = text.slice(Math.max(0, start - 40), start);
    const m = /([A-Za-z][A-Za-z'’]*)[ \t]+$/.exec(chunk);
    return m ? { word: m[1], start: start - chunk.length + m.index } : null;
  }
  const previousWord = (text, start) => previousWordAt(text, start)?.word || '';

  function looksLikeCode(word) {
    return /[A-Z]/.test(word.slice(1)) && word !== word.toUpperCase();   // camelCase, iPhone
  }

  /* More than half of the last few words unknown → probably not English
   * (Hinglish, Spanish…). Stay quiet instead of flagging everything. */
  function foreignText(text, caret) {
    const words = text.slice(Math.max(0, caret - 160), caret).match(/[A-Za-z][A-Za-z'’]*/g) || [];
    const recent = words.slice(-7, -1).filter(w => w.length > 1 && !looksLikeCode(w));
    if (recent.length < 3) return false;
    return recent.filter(w => !engine.isKnown(w)).length / recent.length > 0.5;
  }

  const sentenceStart = (text, start) => /(^|[.!?]\s+|\n\s*)$/.test(text.slice(Math.max(0, start - 4), start));

  function matchCase(template, word) {
    if (template.length > 1 && template === template.toUpperCase()) return word.toUpperCase();
    if (template[0] === template[0].toUpperCase() && word[0] === word[0].toLowerCase()) return word[0].toUpperCase() + word.slice(1);
    return word;
  }

  /* ------------------------------------------------------------------ */
  /* analysis: what to offer at the caret                                */
  /* ------------------------------------------------------------------ */

  function analyse(ctx) {
    const { text, caret } = ctx;
    if (caret > 0 && WORD_CHAR.test(text[caret] || '')) return null;      // caret inside a word
    if (foreignText(text, caret)) return null;

    // 1. Caret right after a word that is still being typed.
    const current = wordBefore(text, caret);
    if (current) {
      const { word, start } = current;
      if (word.length > 32 || /['’]$/.test(word) || looksLikeCode(word)) return null;
      if (word.length > 1 && word === word.toUpperCase()) return null;          // ALL CAPS
      const prev = previousWord(text, start);
      if (settings.spellAutoComplete) {
        const list = engine.complete(word, prev, 3);
        if (list.length) return model(ctx, 'complete', start, caret, word, list.map(c => matchCase(word, c.word)));
      }
      // Nothing starts with these letters: probably a typo in progress ("recie").
      if (settings.spellSuggest && word.length >= 4 && !engine.isKnown(word) && !engine.complete(word, '', 1).length) {
        const list = engine.fuzzyComplete(word, prev, 3);
        const found = list.length && model(ctx, 'suggest', start, caret, word, list.map(c => matchCase(word, c.word)));
        if (found) found.typing = true;
        return found || null;
      }
      return null;
    }

    // 2. A word was just finished (followed by a space or punctuation).
    const tail = /([A-Za-z][A-Za-z'’]*)([ \t.,!?;:)\]}"”]{1,2})$/.exec(text.slice(Math.max(0, caret - 40), caret));
    if (!tail) return null;
    const end = caret - tail[2].length;
    const done = wordBefore(text, end);
    if (!done || looksLikeCode(done.word)) return null;
    const { word, start } = done;
    const prevInfo = previousWordAt(text, start);
    const prev = prevInfo?.word || '';
    const capitalisedName = /^[A-Z]/.test(word) && !sentenceStart(text, start);

    if (settings.spellSuggest && !capitalisedName && word.length >= 3 && word !== word.toUpperCase() && !engine.isKnown(word)) {
      const list = engine.suggest(word, prev, 5);
      if (list.length) return model(ctx, 'suggest', start, end, word, list.map(c => matchCase(word, c.word)));
      return null;
    }
    if (settings.spellSuggest && prevInfo) {
      const issue = engine.grammar(prev, word);
      if (issue && issue.type === 'repeat') {
        return model(ctx, 'grammar', prevInfo.start, end, text.slice(prevInfo.start, end), [prev], 'Repeated word');
      }
      if (issue) {
        return model(ctx, 'grammar', prevInfo.start, end, text.slice(prevInfo.start, end), [`${issue.text} ${word}`], `Use “${issue.text}”`);
      }
    }
    if (settings.spellAutoComplete && tail[2] === ' ' && ctx.kind !== 'input') {
      const list = engine.predict(word, 3);
      if (list.length) return model(ctx, 'predict', caret, caret, '', list.map(c => c.word));
    }
    return null;
  }

  function model(ctx, mode, start, end, word, options, title) {
    const unique = [...new Set(options.filter(o => o && o !== word))];
    if (!unique.length) return null;
    return {
      mode, el: ctx.el, kind: ctx.kind, start, end, word, caret: ctx.caret, original: ctx.text.slice(start, end),
      options: unique, index: 0, navigated: false, title: title || '',
      key: `${mode}:${start}:${word}:${unique[0]}`
    };
  }

  async function evaluate(el) {
    const token = ++evalToken;
    await ensureSettings();
    if (token !== evalToken) return;
    if (!siteEnabled() || (!settings.spellSuggest && !settings.spellAutoComplete)) return hidePopup();
    const ready = await ensureEngine();
    if (token !== evalToken) return;
    if (!ready || composing || !isFocused(el)) return hidePopup();
    refreshUserData();
    const kind = directKind(el);
    const ctx = kind && getContext(el, kind);
    const found = ctx && analyse(ctx);
    if (!found || dismissed.has(found.key)) return hidePopup();
    showPopup(found);
  }

  function scheduleEvaluate(el, delay = 130) {
    clearTimeout(evalTimer);
    evalTimer = setTimeout(() => evaluate(el), delay);
  }

  /* ------------------------------------------------------------------ */
  /* editing                                                             */
  /* ------------------------------------------------------------------ */

  function dispatchInput(el, data) {
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText', data })); }
    catch { el.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  function setCaret(el, kind, offset) {
    if (kind !== 'contenteditable') {
      try { el.setSelectionRange(offset, offset); } catch { /* ignore */ }
      return;
    }
    const ctx = getContext(el, kind);
    const point = ctx && domPoint(ctx, offset, true);
    if (!point) return;
    const sel = selectionFor(el);
    const range = document.createRange();
    range.setStart(point[0], point[1]);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  /* Replace [start, end) of the caret's paragraph; keeps the editor's undo stack. */
  function replaceRange(el, kind, start, end, value) {
    replacing = true;
    try {
      try { el.focus({ preventScroll: true }); } catch { /* ignore */ }
      if (kind === 'contenteditable') {
        const ctx = getContext(el, kind);
        const a = ctx && domPoint(ctx, start, false);
        const b = ctx && domPoint(ctx, end, true);
        if (!a || !b) {
          if (start !== end || !ctx) return false;
        }
        const range = document.createRange();
        if (start === end) {
          const p = domPoint(ctx, start, true) || domPoint(ctx, start, false);
          if (!p) return false;
          range.setStart(p[0], p[1]);
          range.collapse(true);
        } else {
          range.setStart(a[0], a[1]);
          range.setEnd(b[0], b[1]);
        }
        const sel = selectionFor(el);
        sel.removeAllRanges();
        sel.addRange(range);
        let ok = false;
        try { ok = document.execCommand('insertText', false, value); } catch { ok = false; }
        if (!ok) {
          range.deleteContents();
          range.insertNode(document.createTextNode(value));
          dispatchInput(el, value);
        }
        return true;
      }
      el.setSelectionRange(start, end);
      let ok = false;
      try { ok = document.execCommand('insertText', false, value); } catch { ok = false; }
      if (!ok) {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        const next = el.value.slice(0, start) + value + el.value.slice(end);
        if (setter) setter.call(el, next); else el.value = next;
        el.setSelectionRange(start + value.length, start + value.length);
        dispatchInput(el, value);
      }
      return true;
    } finally {
      setTimeout(() => { replacing = false; }, 0);
    }
  }

  function acceptOption(index) {
    const m = active;
    if (!m || !m.options[index]) return;
    hidePopup();
    if (!isFocused(m.el)) return;
    const ctx = getContext(m.el, m.kind);
    if (!ctx || ctx.caret !== m.caret || ctx.text.slice(m.start, m.end) !== m.original) {
      scheduleEvaluate(m.el);
      return;
    }
    const choice = m.options[index];
    if (m.mode === 'complete' || m.mode === 'predict' || m.typing) {
      const after = ctx.text[m.end] || '';
      const value = choice + (after === '' || after === '\n' ? ' ' : '');
      replaceRange(m.el, m.kind, m.start, m.end, value);
      setCaret(m.el, m.kind, m.start + value.length);
      queueLearn(choice, previousWord(ctx.text, m.start));
      if (value.endsWith(' ')) scheduleEvaluate(m.el, 60);
    } else {
      replaceRange(m.el, m.kind, m.start, m.end, choice);
      setCaret(m.el, m.kind, m.caret + choice.length - (m.end - m.start));
    }
  }

  /* Autocorrect on space/punctuation, plus usage learning for the finished word. */
  function onWordFinished(el, kind, event) {
    if (!engine || !siteEnabled()) return false;
    const lineBreak = (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') && kind !== 'contenteditable';
    if (!lineBreak && (event.inputType !== 'insertText' || typeof event.data !== 'string' || !/^[ .,!?;:)\]}"”]$/.test(event.data))) return false;
    const ctx = getContext(el, kind);
    if (!ctx) return false;
    const end = ctx.caret - 1;
    const done = wordBefore(ctx.text, end);
    if (!done || looksLikeCode(done.word)) return false;
    let { word, start } = done;
    const prev = previousWord(ctx.text, start);
    const atStart = sentenceStart(ctx.text, start);
    const lower = word === word.toLowerCase();
    const capital = /^[A-Z][a-z']*$/.test(word);
    let corrected = false;

    if (settings.spellAutoCorrect && (lower || (capital && atStart)) && !foreignText(ctx.text, ctx.caret)) {
      let fix = engine.autocorrect(word, prev);
      // "i" → "I" only as a standalone word followed by a space ("i.e." stays).
      if (fix && word.length === 1 && event.data !== ' ') fix = null;
      if (fix) {
        const value = capital ? fix[0].toUpperCase() + fix.slice(1) : fix;
        if (value !== word && replaceRange(el, kind, start, start + word.length, value)) {
          const caretAfter = ctx.caret + value.length - word.length;
          setCaret(el, kind, caretAfter);
          // Capitals and apostrophes ("i" → "I", "dont" → "don't") need no toast; Ctrl+Z still undoes them.
          const trivial = value.toLowerCase().replace(/'/g, '') === word.toLowerCase().replace(/'/g, '');
          if (!trivial) showUndo(`Corrected “${word}” → “${value}”`, { el, kind, start, end: start + value.length, original: word, value, caretAfter });
          word = value;
          corrected = true;
        }
      }
    }
    queueLearn(word, prev);
    return corrected;
  }

  /* ------------------------------------------------------------------ */
  /* overlay                                                             */
  /* ------------------------------------------------------------------ */

  const CSS = `
    :host{all:initial}
    *{box-sizing:border-box}
    .lx{--bg:#fff;--fg:#1d232b;--mut:#6b7684;--line:#e3e7ec;--soft:#f2f5f8;--sel:#e7effc;--sel-line:#b9cdf1;--kbd:#eef1f5;
      --shadow:0 10px 30px rgba(20,30,45,.16),0 1px 3px rgba(20,30,45,.08);
      font:13px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:var(--fg);letter-spacing:-.003em}
    @media (prefers-color-scheme:dark){.lx{--bg:#1e2228;--fg:#eceff3;--mut:#9aa4b0;--line:#353c45;--soft:#262b32;--sel:#2b3a52;--sel-line:#4a6591;--kbd:#2e343c;
      --shadow:0 10px 30px rgba(0,0,0,.45),0 1px 3px rgba(0,0,0,.3)}}
    .pop{position:fixed;z-index:2147483647;pointer-events:auto;background:var(--bg);border:1px solid var(--line);
      border-radius:10px;box-shadow:var(--shadow);padding:4px;max-width:min(340px,calc(100vw - 16px));animation:in .09s ease-out}
    @keyframes in{from{opacity:0;transform:translateY(-2px)}}
    @media (prefers-reduced-motion:reduce){.pop{animation:none}}
    .pop[hidden],.toast[hidden],[hidden]{display:none!important}
    .head{display:flex;align-items:baseline;gap:6px;padding:4px 7px 5px;color:var(--mut);font-size:11px}
    .head b{color:var(--fg);font-weight:600}
    .head s{color:var(--mut);text-decoration-color:#d9534f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .list{display:flex;gap:2px}
    .pop.row .list{flex-direction:row;flex-wrap:wrap}
    .pop.col .list{flex-direction:column}
    .opt{display:flex;align-items:center;gap:8px;min-width:0;padding:5px 8px;border:1px solid transparent;border-radius:7px;
      background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;white-space:nowrap}
    .opt:hover{background:var(--soft)}
    .opt.sel{background:var(--sel);border-color:var(--sel-line)}
    .opt span{overflow:hidden;text-overflow:ellipsis}
    .pop.col .opt span{flex:1}
    kbd{font:600 9.5px/1 system-ui,sans-serif;color:var(--mut);background:var(--kbd);border-radius:4px;padding:3px 4px}
    .opt:not(.sel) kbd{display:none}
    .foot{display:flex;gap:12px;margin-top:3px;padding:5px 7px 2px;border-top:1px solid var(--line)}
    .link{padding:0;border:0;background:none;color:var(--mut);font:500 11px system-ui,sans-serif;cursor:pointer}
    .link:hover{color:var(--fg);text-decoration:underline}
    .toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;pointer-events:auto;display:flex;
      align-items:center;gap:12px;max-width:calc(100vw - 24px);padding:8px 8px 8px 13px;background:var(--bg);color:var(--fg);
      border:1px solid var(--line);border-radius:10px;box-shadow:var(--shadow);font-size:12.5px}
    .toast span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .toast button{flex:0 0 auto;padding:4px 10px;border:1px solid var(--line);border-radius:7px;background:var(--soft);
      color:var(--fg);font:600 11px system-ui,sans-serif;cursor:pointer}
  `;

  function ensureOverlay() {
    if (ui && ui.host.isConnected) return ui;
    if (!document.documentElement) return null;
    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><div class="lx">
      <div class="pop" role="listbox" aria-label="Writing suggestions" hidden>
        <div class="head" hidden></div><div class="list"></div>
        <div class="foot" hidden><button class="link" type="button" data-act="add">Add to dictionary</button><button class="link" type="button" data-act="ignore">Ignore</button></div>
      </div>
      <div class="toast" role="status" aria-live="polite" hidden><span></span><button type="button">Undo</button></div></div>`;
    document.documentElement.appendChild(host);
    const $ = s => root.querySelector(s);
    ui = { host, pop: $('.pop'), head: $('.head'), list: $('.list'), foot: $('.foot'), toast: $('.toast'), toastText: $('.toast span'), undo: $('.toast button') };
    const keepFocus = e => e.preventDefault();
    ui.pop.addEventListener('mousedown', keepFocus);
    ui.toast.addEventListener('mousedown', keepFocus);
    ui.pop.addEventListener('click', e => {
      const opt = e.target.closest('[data-i]');
      if (opt) return acceptOption(+opt.dataset.i);
      const act = e.target.closest('[data-act]');
      if (!act || !active) return;
      const word = active.word;
      hidePopup();
      if (act.dataset.act === 'add') { updateWord('add', word); notice(`Added “${word}” to your dictionary`); }
      else { updateWord('ignore', word); notice(`Ignoring “${word}”`); }
    });
    ui.undo.addEventListener('click', undoCorrection);
    return ui;
  }

  function caretRect(el, kind) {
    if (kind === 'contenteditable') {
      const sel = selectionFor(el);
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0).cloneRange();
        range.collapse(true);
        let rect = range.getClientRects()[0] || range.getBoundingClientRect();
        if (!rect || (!rect.top && !rect.left && !rect.height)) {
          const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
          rect = node && node.getBoundingClientRect();
        }
        if (rect) return { left: rect.left, top: rect.top, bottom: rect.top + (rect.height || 18) };
      }
      const r = el.getBoundingClientRect();
      return { left: r.left + 8, top: r.bottom - 22, bottom: r.bottom };
    }
    // Mirror the field to locate the caret inside inputs and textareas.
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const mirror = document.createElement('div');
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'textTransform',
      'textIndent', 'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth',
      'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'boxSizing', 'direction', 'tabSize']) mirror.style[p] = cs[p];
    Object.assign(mirror.style, {
      position: 'fixed', visibility: 'hidden', pointerEvents: 'none', overflow: 'hidden', margin: '0', borderStyle: 'solid',
      left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px',
      whiteSpace: el.tagName === 'INPUT' ? 'pre' : 'pre-wrap', overflowWrap: 'break-word'
    });
    mirror.textContent = el.value.slice(0, el.selectionEnd);
    const mark = document.createElement('span');
    mark.textContent = '\u200b';
    mirror.appendChild(mark);
    document.documentElement.appendChild(mirror);
    mirror.scrollTop = el.scrollTop;
    mirror.scrollLeft = el.scrollLeft;
    const r = mark.getBoundingClientRect();
    mirror.remove();
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3 || 18;
    const left = Math.min(Math.max(r.left, box.left + 2), box.right - 2);
    const top = Math.min(Math.max(r.top, box.top), box.bottom - lh);
    return { left, top, bottom: top + lh };
  }

  function showPopup(m) {
    if (!ensureOverlay()) return;
    active = m;
    const row = m.mode === 'complete' || m.mode === 'predict';
    ui.pop.className = 'pop ' + (row ? 'row' : 'col');
    ui.head.hidden = row;
    if (!row) {
      ui.head.innerHTML = '';
      const b = document.createElement('b');
      b.textContent = m.mode === 'grammar' ? m.title : 'Did you mean';
      ui.head.append(b);
      if (m.mode === 'suggest') { const s = document.createElement('s'); s.textContent = m.word; ui.head.append(s); }
    }
    ui.list.replaceChildren(...m.options.map((text, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt' + (i === m.index ? ' sel' : '');
      b.dataset.i = i;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(i === m.index));
      const span = document.createElement('span');
      span.textContent = text;
      const kbd = document.createElement('kbd');
      kbd.textContent = m.navigated ? 'Enter' : 'Tab';
      b.append(span, kbd);
      return b;
    }));
    ui.foot.hidden = m.mode !== 'suggest' || m.typing || m.word.length < 2;
    const caret = caretRect(m.el, m.kind);
    const pop = ui.pop;
    pop.hidden = false;
    pop.style.visibility = 'hidden';
    const w = pop.offsetWidth, h = pop.offsetHeight;
    const vw = innerWidth, vh = innerHeight;
    let left = Math.max(8, Math.min(caret.left - 6, vw - w - 8));
    let top = caret.bottom + 6;
    if (top + h > vh - 8) top = Math.max(8, caret.top - h - 6);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    pop.style.visibility = '';
  }

  function selectIndex(i) {
    active.index = i;
    ui.list.querySelectorAll('.opt').forEach((b, k) => {
      b.classList.toggle('sel', k === i);
      b.setAttribute('aria-selected', String(k === i));
      b.querySelector('kbd').textContent = active.navigated ? 'Enter' : 'Tab';
    });
  }

  function hidePopup() {
    evalToken++;
    active = null;
    if (ui) ui.pop.hidden = true;
  }

  function dismissPopup() {
    if (active) {
      dismissed.add(active.key);
      if (dismissed.size > 50) dismissed.delete(dismissed.values().next().value);
    }
    hidePopup();
  }

  function showToast(message, undo) {
    if (!ensureOverlay()) return;
    lastUndo = undo || null;
    ui.toastText.textContent = message;
    ui.undo.hidden = !undo;
    ui.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? 7000 : 2600);
  }
  const showUndo = (message, undo) => showToast(message, undo);
  const notice = message => showToast(message, null);

  function hideToast() {
    clearTimeout(toastTimer);
    if (ui) ui.toast.hidden = true;
    lastUndo = null;
  }

  function undoCorrection() {
    const u = lastUndo;
    hideToast();
    if (!u || !u.el.isConnected) return;
    const ctx = getContext(u.el, u.kind);
    if (!ctx || ctx.text.slice(u.start, u.end) !== u.value) return;
    if (WORD_CHAR.test(ctx.text[u.end] || '')) return;
    if (!replaceRange(u.el, u.kind, u.start, u.end, u.original)) return;
    setCaret(u.el, u.kind, ctx.caret + u.original.length - u.value.length);
    if (u.original.length > 1) {
      updateWord('ignore', u.original);
      notice(`Kept “${u.original}”. It won't be corrected again.`);
    }
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */

  function onKeyDown(event) {
    if (!active || event.isComposing || event.__lexiSeen) return;
    const field = active.el;
    if (event.currentTarget === document) {
      const path = event.composedPath ? event.composedPath() : [event.target];
      if (!path.includes(field)) return;
    } else if (event.currentTarget !== field) return;
    event.__lexiSeen = true;
    const stop = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const mods = event.ctrlKey || event.altKey || event.metaKey;
    switch (event.key) {
      case 'Tab':
        if (mods || event.shiftKey) return hidePopup();
        stop();
        return acceptOption(active.index);
      case 'Enter':
        if (!active.navigated || mods || event.shiftKey) return hidePopup();
        stop();
        return acceptOption(active.index);
      case 'Escape':
        stop();
        return dismissPopup();
      case 'ArrowDown':
      case 'ArrowUp': {
        const canMove = active.options.length > 1 && (active.kind === 'input' || active.mode === 'suggest');
        if (!canMove || mods) return hidePopup();
        stop();
        active.navigated = true;
        const n = active.options.length;
        return selectIndex((active.index + (event.key === 'ArrowDown' ? 1 : -1) + n) % n);
      }
      case 'ArrowLeft': case 'ArrowRight': case 'Home': case 'End': case 'PageUp': case 'PageDown':
        return hidePopup();
    }
  }

  function onInput(event) {
    const el = event.currentTarget;
    if (replacing || composing || event.isComposing) return;
    focusedField = el;
    if (!siteEnabled()) return hidePopup();
    const kind = directKind(el);
    if (!kind) return hidePopup();
    if (onWordFinished(el, kind, event)) hidePopup();
    scheduleEvaluate(el);
  }

  function attach(target) {
    const el = fieldFor(target, true);
    if (!el || attached.has(el)) return false;
    attached.add(el);
    el.addEventListener('input', onInput);
    el.addEventListener('keydown', onKeyDown, true);
    el.addEventListener('keyup', e => {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key) && !active) scheduleEvaluate(el, 250);
    });
    el.addEventListener('mouseup', () => { hidePopup(); scheduleEvaluate(el, 250); });
    el.addEventListener('focus', () => onFocus(el));
    el.addEventListener('blur', () => setTimeout(() => { if (active && active.el === el && !isFocused(el)) hidePopup(); }, 120));
    el.addEventListener('scroll', hidePopup, { passive: true });
    el.addEventListener('compositionstart', () => { composing = true; hidePopup(); });
    el.addEventListener('compositionend', () => { composing = false; scheduleEvaluate(el); });
    if (isFocused(el)) onFocus(el);
    return true;
  }

  function onFocus(el) {
    focusedField = el;
    ensureSettings().then(() => {
      if (siteEnabled() && (settings.spellSuggest || settings.spellAutoComplete || settings.spellAutoCorrect)) ensureEngine();
    });
  }

  function onStorageChanged(changes, area) {
    if (area !== 'sync') return;
    const next = {};
    let relevant = false;
    for (const key of SETTING_KEYS) if (key in changes) { next[key] = changes[key].newValue; relevant = true; }
    if (!relevant) return;
    if ('spellLanguage' in next && next.spellLanguage === undefined) next.spellLanguage = DEFAULTS.spellLanguage;
    applySettings(next);
    if ('spellLearn' in next) userDataAt = 0;
    hidePopup();
    if (!siteEnabled()) hideToast();
  }

  function boot() {
    ensureSettings();
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', event => {
      const origin = event.composedPath ? event.composedPath()[0] : event.target;
      const field = fieldFor(origin, false);
      if (field) attach(field);
    }, true);
    document.addEventListener('pointerdown', event => {
      if (active && ui && event.target !== ui.host) hidePopup();
    }, true);
    document.addEventListener('scroll', () => { if (active) hidePopup(); }, { capture: true, passive: true });
    addEventListener('resize', () => { if (active) hidePopup(); }, { passive: true });
    addEventListener('pagehide', () => { hidePopup(); hideToast(); flushLearning(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { hidePopup(); flushLearning(); } });
    try { chrome.storage.onChanged.addListener(onStorageChanged); } catch { /* unavailable */ }
    const current = fieldFor(deepActiveElement(), false);
    if (current) attach(current);
  }

  window.__lexiAssist = {
    attach,
    refresh() { if (focusedField && isFocused(focusedField)) scheduleEvaluate(focusedField); }
  };
  boot();
})();
