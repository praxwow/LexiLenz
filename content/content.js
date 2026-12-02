/* =========================================================================
 * LexiLenz — content script (loaded on supported pages and reinjected on demand)
 * • One hotkey → crosshair snip overlay (drag to select a text region)
 * • One minimal card with everything inline:
 *     🔍 Search bar (engine selectable) → opens results in a new tab
 *     ✍️ Recognized text (editable) + Copy / Listen
 *     🌐 Translation (auto-updates, target language selectable)
 *     📖 Meaning (word lookup)
 * • Select any text inside the card → quick bar: Search/Translate/Meaning/Copy
 * ========================================================================= */
(() => {
  if (window.__webocrLoaded) return;
  window.__webocrLoaded = true;

  /* ------------------------------------------------------------------ */
  /* languages & engines                                                 */
  /* ------------------------------------------------------------------ */

  const TRANSLATE_LANGS = [
    ['auto', 'Auto'], ['en', 'English'], ['hi', 'Hindi'], ['as', 'Assamese'], ['brx', 'Bodo'], ['doi', 'Dogri'], ['ks', 'Kashmiri'], ['mni', 'Manipuri'], ['or', 'Odia'], ['sat', 'Santali'], ['sd', 'Sindhi'], ['gom', 'Konkani'], ['mai', 'Maithili'], ['es', 'Spanish'],
    ['fr', 'French'], ['de', 'German'], ['zh-CN', 'Chinese (Simplified)'],
    ['zh-TW', 'Chinese (Traditional)'], ['ja', 'Japanese'], ['ko', 'Korean'],
    ['ru', 'Russian'], ['ar', 'Arabic'], ['pt', 'Portuguese'], ['it', 'Italian'],
    ['nl', 'Dutch'], ['tr', 'Turkish'], ['pl', 'Polish'], ['uk', 'Ukrainian'],
    ['vi', 'Vietnamese'], ['th', 'Thai'], ['id', 'Indonesian'], ['ur', 'Urdu'],
    ['bn', 'Bengali'], ['ta', 'Tamil'], ['te', 'Telugu'], ['ml', 'Malayalam'],
    ['mr', 'Marathi'], ['gu', 'Gujarati'], ['kn', 'Kannada'], ['pa', 'Punjabi'],
    ['fa', 'Persian'], ['he', 'Hebrew'], ['el', 'Greek'], ['cs', 'Czech'],
    ['sv', 'Swedish'], ['da', 'Danish'], ['fi', 'Finnish'], ['no', 'Norwegian'],
    ['hu', 'Hungarian'], ['ro', 'Romanian'], ['sk', 'Slovak'], ['bg', 'Bulgarian'],
    ['sr', 'Serbian'], ['hr', 'Croatian'], ['tl', 'Filipino'], ['ms', 'Malay'],
    ['ne', 'Nepali'], ['si', 'Sinhala'], ['my', 'Burmese'], ['km', 'Khmer'], ['lo', 'Lao']
  ];

  const SEARCH_ENGINES = [
    ['google', 'Google'], ['bing', 'Bing'], ['duckduckgo', 'DuckDuckGo'],
    ['youtube', 'YouTube'], ['wikipedia', 'Wikipedia']
  ];

  const CSS = `
  .wc-root{position:fixed;inset:0;pointer-events:none;z-index:2147483646;
    font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
    color:#e6eaf2;font-size:14px;}
  .wc-root *{box-sizing:border-box;}
  .wc-edittext,.wc-out{unicode-bidi:plaintext;text-align:start;}
  .wc-root [hidden]{display:none!important;}
  .wc-root button{font-family:inherit;}
  /* Monochrome inline SVG icon system: consistent stroke, size and theme contrast. */
  .wc-icon{width:14px;height:14px;display:inline-block;flex:0 0 auto;vertical-align:-2px;
    fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}
  .wc-icon.sm{width:12px;height:12px;}
  .wc-icon.md{width:15px;height:15px;}
  .wc-icon.lg{width:17px;height:17px;}
  .wc-root button .wc-icon{opacity:.94;}
  .wc-root button:disabled .wc-icon{opacity:.55;}

  /* ---------------- card ---------------- */
  .wc-card{pointer-events:auto;position:fixed;top:14px;right:14px;width:min(360px,calc(100vw - 28px));
    max-height:min(86vh,720px);display:flex;flex-direction:column;
    background:#1a1c20;border:1px solid #2e3237;border-radius:14px;overflow:hidden;
    box-shadow:0 12px 40px rgba(0,0,0,.5);}
  .wc-card.wc-light{background:#fafbfc;color:#24272c;border-color:#d8dce3;
    box-shadow:0 12px 40px rgba(40,45,55,.16);}
  .wc-head{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:grab;user-select:none;
    background:#26292f;color:#e6e8eb;flex:0 0 auto;border-bottom:1px solid #2e3237;}
  .wc-card.wc-light .wc-head{background:#eceef1;color:#24272c;border-bottom-color:#d8dce3;}
  .wc-logo{width:18px;height:18px;border-radius:6px;background:rgba(255,255,255,.14);
    display:inline-flex;align-items:center;justify-content:center;font-size:11px;flex:0 0 auto;}
  .wc-card.wc-light .wc-logo{background:rgba(0,0,0,.08);}
  .wc-title{font-weight:600;font-size:12.5px;letter-spacing:.3px;}
  .wc-spacer{flex:1;}
  .wc-ib{background:rgba(255,255,255,.14);border:0;color:#fff;width:22px;height:22px;border-radius:7px;
    cursor:pointer;font-size:11px;line-height:1;padding:0;flex:0 0 auto;}
  .wc-ib:hover{background:rgba(255,255,255,.3);}
  .wc-ib2{display:inline-flex;align-items:center;justify-content:center;gap:5px;background:transparent;border:0;color:#b5bbc3;cursor:pointer;font-size:12px;padding:3px 5px;line-height:1.2;}
  .wc-ib2:hover{color:#fff;}
  .wc-light .wc-ib2{color:#626a74;}
  .wc-light .wc-ib2:hover{color:#161a20;}
  .wc-body{flex:1;display:flex;flex-direction:column;gap:10px;overflow:auto;padding:10px 12px;min-height:0;}
  .wc-sec{display:flex;flex-direction:column;gap:6px;flex:0 0 auto;}
  .wc-sechead{display:flex;align-items:center;gap:6px;}
  .wc-seclabel{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;color:#8d9299;flex:1;}
  .wc-results-head{justify-content:space-between;flex-wrap:wrap;gap:8px;}
  .wc-mode-tabs{display:flex;align-items:center;gap:4px;min-width:0;}
  .wc-mode-tab{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:6px 9px;
    border:1px solid transparent;border-radius:8px;background:transparent;color:#9aa0a8;
    font:inherit;font-size:11.5px;line-height:1.2;font-weight:600;cursor:pointer;white-space:nowrap;}
  .wc-mode-tab:hover{background:#25292e;color:#e8ebef;}
  .wc-mode-tab.active{background:#292e34;border-color:#414850;color:#f1f3f5;}
  .wc-mode-tab .wc-mode-icon{display:inline-flex;align-items:center;justify-content:center;color:currentColor;line-height:1;}
  .wc-mode-tab[data-available="false"]{opacity:.48;cursor:pointer;}
  .wc-mode-tab[data-available="true"]{opacity:1;}
  .wc-light .wc-mode-tab{color:#626973;}
  .wc-light .wc-mode-tab:hover{background:#edf0f4;color:#252a31;}
  .wc-light .wc-mode-tab.active{background:#e8ecf1;border-color:#cbd2dc;color:#20252c;}
  .wc-translate-controls{flex:0 1 auto;}
  .wc-light .wc-seclabel{color:#6d737b;}
  .wc-arrow{color:#7d838b;font-size:11px;}
  .wc-inline{display:flex;gap:5px;align-items:center;min-width:0;}
  .wc-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;background:#2b2f34;border:1px solid #3a3f45;color:#dfe1e4;padding:6px 10px;border-radius:8px;
    cursor:pointer;font-size:12px;flex:0 0 auto;}
  .wc-light .wc-btn{background:#eef0f3;border-color:#d5d9e0;color:#2a2d33;}
  .wc-btn:hover{border-color:#6a7078;color:#fff;background:#34383e;}
  .wc-light .wc-btn:hover{background:#e2e5ea;border-color:#6a7078;color:#2a2d33;}
  .wc-btn.primary{background:#4a4f57;border-color:#545a63;color:#fff;}
  .wc-btn.primary:hover{background:#565c65;}
  .wc-btn.tiny{padding:4px 9px;font-size:11px;gap:5px;}
  .wc-root input[type=text],.wc-root select,.wc-root textarea{
    background:#131518;border:1px solid #2e3237;color:#dfe1e4;border-radius:8px;padding:6px 9px;font-size:12.5px;min-width:0;}
  .wc-light input[type=text],.wc-light select,.wc-light textarea{background:#fff;border-color:#d8dce3;color:#24272c;}
  .wc-root input[type=text]:focus,.wc-root select:focus,.wc-root textarea:focus{outline:none;border-color:#6a7078;}
  select.wc-mini{padding:4px 5px;font-size:11.5px;border-radius:7px;max-width:110px;}
  input.wc-word{flex:1;min-width:0;}
  .wc-row{display:flex;gap:6px;align-items:center;}
  .wc-out{white-space:pre-wrap;background:#131518;border:1px solid #2e3237;border-radius:9px;padding:8px 10px;
    font-size:12.5px;line-height:1.6;max-height:170px;overflow:auto;}
  .wc-root textarea.wc-edittext{display:block;width:100%;min-height:76px;max-height:180px;resize:vertical;line-height:1.5;white-space:pre-wrap;font:inherit;font-size:12.5px;}
  .wc-editmeta{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;color:#8d9299;flex-wrap:wrap;}
  .wc-editmeta-right{display:inline-flex;align-items:center;gap:8px;margin-left:auto;}
  .wc-lang-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border:1px solid #3a444d;border-radius:999px;background:#20262b;color:#b8d9f4;font-size:10px;font-weight:600;white-space:nowrap;}
  .wc-light .wc-lang-chip{background:#edf5fb;border-color:#d1e3f0;color:#315b78;}
  .wc-editmeta .wc-live{color:#79c99a;white-space:nowrap;}
  .wc-light .wc-out{background:#fff;border-color:#d8dce3;}
  .wc-out.wc-err{border-color:#e05260;color:#ff9aa5;}
  .wc-hint{font-size:11px;color:#8d9299;line-height:1.5;}
  .wc-status{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:5px 12px;font-size:11px;
    color:#9aa0a8;background:#1b1e22;border-top:1px solid #2e3237;}
  .wc-light .wc-status{background:#f3f4f6;border-top-color:#d8dce3;color:#5a6069;}
  .wc-status.wc-err{color:#ff9aa5;}
  .wc-status button{margin-left:auto;}
  .wc-spin{width:11px;height:11px;border:2px solid #3a3f45;border-top-color:#9aa0a8;border-radius:50%;
    animation:wcspin .8s linear infinite;flex:0 0 auto;}
  @keyframes wcspin{to{transform:rotate(360deg);}}

  /* meaning rendering */
  .wc-mword{font-size:15px;font-weight:700;display:flex;align-items:center;gap:7px;flex-wrap:wrap;}
  .wc-mphon{color:#8d9299;font-weight:400;font-size:12px;}
  .wc-mpos{color:#a3a9b1;font-size:11.5px;font-weight:600;margin-top:6px;font-style:italic;}
  .wc-mdefs{margin:3px 0 0;padding-left:16px;display:flex;flex-direction:column;gap:5px;}
  .wc-mdefs li{font-size:12.5px;line-height:1.55;}
  .wc-mex{color:#8d9299;font-style:italic;font-size:11.5px;margin-top:2px;}
  .wc-morig{color:#8d9299;font-size:11px;margin-top:1px;}
  .wc-msyn{margin-top:6px;font-size:11.5px;color:#8d9299;}
  .wc-chip{display:inline-block;background:#2b2f34;border:1px solid #3a3f45;color:#c9ccd1;border-radius:99px;
    padding:2px 8px;margin:2px 3px 2px 0;cursor:pointer;font-size:11px;}
  .wc-light .wc-chip{background:#eef0f3;border-color:#d5d9e0;color:#2a2d33;}
  .wc-chip:hover{border-color:#6a7078;color:#fff;}
  .wc-light .wc-chip:hover{color:#2a2d33;}
  .wc-speech-controls{margin-top:7px;gap:6px;}
  .wc-speech-controls button{min-width:64px;}
  .wc-mword .wc-ib{background:#2b2f34;width:22px;height:22px;font-size:10px;display:inline-flex;align-items:center;justify-content:center;}

  /* ---------------- selection quick bar ---------------- */
  .wc-selbar{pointer-events:auto;position:absolute;display:flex;gap:3px;background:#1f2226;border:1px solid #3a3f45;
    border-radius:10px;padding:3px;box-shadow:0 8px 24px rgba(0,0,0,.45);}
  .wc-light .wc-selbar{background:#fff;border-color:#d5d9e0;box-shadow:0 8px 24px rgba(40,45,55,.18);}
  .wc-selbar button{background:transparent;border:0;color:#c9ccd1;font-size:11px;padding:4px 8px;border-radius:7px;cursor:pointer;white-space:nowrap;}
  .wc-light .wc-selbar button{color:#2a2d33;}
  .wc-selbar button:hover{background:#2b2f34;color:#fff;}
  .wc-light .wc-selbar button:hover{background:#e8eaee;color:#2a2d33;}

  /* ---------------- toast ---------------- */
  .wc-toast{pointer-events:none;position:fixed;bottom:34px;left:50%;transform:translateX(-50%);
    background:#1f2226;color:#e3e5e8;border:1px solid #3a3f45;padding:7px 15px;border-radius:99px;font-size:12px;
    box-shadow:0 8px 24px rgba(0,0,0,.45);}

  /* ---------------- page-selection instant translate ---------------- */
  .wc-seldlg{pointer-events:auto;position:absolute;width:min(320px,calc(100vw - 24px));background:#1f2226;
    border:1px solid #3a3f45;border-radius:10px;padding:9px 11px;box-shadow:0 10px 28px rgba(0,0,0,.5);}
  .wc-light .wc-seldlg{background:#fff;border-color:#d5d9e0;box-shadow:0 10px 28px rgba(40,45,55,.18);}
  .wc-seldlgtext{font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:#e3e5e8;
    max-height:180px;overflow:auto;}
  .wc-light .wc-seldlgtext{color:#24272c;}
  .wc-seldlgfoot{display:flex;align-items:center;gap:2px;margin-top:6px;font-size:10.5px;color:#8d9299;}
  .wc-seldlglang{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .wc-selbtn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:22px;background:transparent;border:0;border-radius:6px;color:#8d9299;cursor:pointer;padding:0;}
  .wc-selbtn:hover{color:#e3e5e8;background:rgba(255,255,255,.07);}
  .wc-selbtn:focus-visible{outline:1px solid #6a7078;outline-offset:1px;}
  .wc-light .wc-selbtn{color:#8a8f97;}
  .wc-light .wc-selbtn:hover{color:#2a2d33;background:rgba(0,0,0,.05);}

  /* ---------------- snip overlay ---------------- */
  .wc-snip{position:fixed;inset:0;cursor:crosshair;user-select:none;z-index:2147483647;}
  .wc-snipsel{position:absolute;border:2px solid rgba(255,255,255,.92);border-radius:4px;background:rgba(255,255,255,.06);
    box-shadow:0 0 0 200vmax rgba(8,10,14,.5);}
  .wc-snipsel::after{content:'';position:absolute;inset:-6px;border:1px dashed rgba(255,255,255,.55);border-radius:6px;}
  .wc-snipbar{position:fixed;top:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;
    background:#1f2226;border:1px solid #3a3f45;border-radius:12px;padding:7px 12px;font-size:12px;color:#c9ccd1;
    box-shadow:0 10px 30px rgba(0,0,0,.5);cursor:default;user-select:none;}
  .wc-snipbar b{color:#fff;}
  .wc-snipselinfo{position:absolute;background:#3a3e45;color:#fff;font-size:10px;padding:1px 6px;border-radius:5px;transform:translateY(4px);}
  `;

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */

  let S = { engine: 'ppocr', targetLang: 'en', searchEngine: 'google', autoCopy: true, theme: 'dark', selTranslate: true, onlineServices: true };
  let ui = null;
  let activeImage = null;
  let lastCrop = null;
  let lastRect = null;      // viewport rect of the snipped area → card opens next to it
  let currentText = '';
  let transSource = null;   // null → translate currentText; selection → that text
  let originalOcrText = ''; // preserve the raw OCR result separately from user edits
  let translateSeq = 0;
  let meaningSeq = 0;
  let activeMeaningWord = '';
  let activeResultTab = 'translate';
  let busy = false;
  let snipActive = false;   // crosshair snip overlay is open
  let selSeq = 0;           // invalidates stale page-selection translation responses
  let selShownText = '';    // text currently shown in the selection popup
  let selShownDone = false; // that text finished translating
  let selPendingKey = '';   // prevents duplicate pointerup/mouseup requests
  let selCurrentText = '';  // page text the selection popup belongs to (used by its Search button)

  const q = id => ui.shadow.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attr = t => esc(t).replace(/`/g, '&#x60;');
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /* Is this content script still connected to the (current) extension?
   * When the extension is reloaded/updated at chrome://extensions, scripts
   * already running in open pages are orphaned — every sendMessage then
   * throws "Extension context invalidated". */
  function ctxValid() {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; }
  }

  const RECONNECT_MSG = 'LexiLenz was updated — reload this page (F5) to reconnect.';

  /* sendMessage with dead-context detection; never throws. */
  async function sendToBg(msg) {
    if (!ctxValid()) return { ok: false, invalidated: true, error: RECONNECT_MSG };
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch (e) {
      const m = String(e && e.message || e);
      if (/context invalidated|extension context/i.test(m)) return { ok: false, invalidated: true, error: RECONNECT_MSG };
      return { ok: false, error: m };
    }
  }

  let settingsLoaded = false;
  async function loadSettings() {
    try {
      // Never wait more than 3 s: a sleeping or stuck background worker must not
      // leave page features (selection translate) switched off.
      const r = await Promise.race([
        sendToBg({ type: 'WEBOCR_GET_SETTINGS' }),
        new Promise(resolve => setTimeout(() => resolve(null), 3000))
      ]);
      if (r && r.settings) S = { ...S, ...r.settings };
    } catch { /* defaults */ }
    finally { settingsLoaded = true; }
  }

  // Small inline SVG icons keep the floating card monochrome and sharp in both themes.
  function iconSvg(name, size = 'md') {
    const paths = {
      scan: '<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M7 9h10M7 12h10M7 15h6"/>',
      close: '<path d="m18 6-12 12M6 6l12 12"/>',
      copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
      search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
      globe: '<circle cx="12" cy="12" r="9.5"/><path d="M2.8 12h18.4M12 2.5c2.5 2.6 3.7 5.8 3.7 9.5s-1.2 6.9-3.7 9.5c-2.5-2.6-3.7-5.8-3.7-9.5s1.2-6.9 3.7-9.5Z"/>',
      book: '<path d="M12 7v14M12 7C9.5 4.7 6.2 4 3 5v14c3.2-1 6.5-.3 9 2M12 7c2.5-2.3 5.8-3 9-2v14c-3.2-1-6.5-.3-9 2"/>',
      volume: '<path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
      pause: '<path d="M8 5v14M16 5v14"/>',
      stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      bookText: '<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17H7.5A2.5 2.5 0 0 0 5 21.5v-17Z"/><path d="M5 4.5v17M9 7h7M9 10h7M9 13h5"/>',
      speaker: '<path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="m16 9 5 6m0-6-5 6"/>',
      expand: '<path d="M8 3H3v5M3 3l7 7M16 3h5v5m0-5-7 7M3 16v5h5m-5 0 7-7m11 2v5h-5m5 0-7-7"/>',
      spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/>'
    };
    return `<svg class="wc-icon ${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name] || paths.spark}</svg>`;
  }

  /* ------------------------------------------------------------------ */
  /* UI construction (closed shadow DOM)                                 */
  /* ------------------------------------------------------------------ */

  function ensureUI() {
    if (ui) return ui;
    const host = document.createElement('div');
    host.id = 'webocr-host';
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483646;width:0;height:0;';
    (document.documentElement || document.body).appendChild(host);
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    shadow.appendChild(style);
    const root = document.createElement('div');
    root.className = 'wc-root';
    shadow.appendChild(root);
    root.innerHTML = `
      <div class="wc-card" id="wcCard" hidden>
        <div class="wc-head" id="wcHead">
          <span class="wc-logo">${iconSvg('scan', 'sm')}</span>
          <span class="wc-title">LexiLenz</span>
          <span class="wc-spacer"></span>
          <button class="wc-ib" data-act="close" title="Close (Esc)" aria-label="Close">${iconSvg('close')}</button>
        </div>
        <div class="wc-body">
          <div class="wc-sec">
            <div class="wc-sechead">
              <span class="wc-seclabel">${iconSvg('scan', 'sm')} Recognized text · editable</span>
              <button class="wc-ib2" data-act="copySource" title="Copy source text">${iconSvg('copy', 'sm')} Copy</button>
            </div>
            <textarea class="wc-edittext" id="wcSourceText" dir="auto" spellcheck="true" placeholder="OCR text will appear here. If recognition fails, type or paste text here. Select one word in longer text, or enter a single word to reveal its meaning."></textarea>
            <div class="wc-editmeta"><span id="wcEditHint">Edit or enter text manually</span><span class="wc-editmeta-right"><span class="wc-lang-chip" id="wcDetectedLanguage" hidden></span><span class="wc-live">● Live update</span></span></div>
            <div class="wc-row wc-speech-controls">
              <button class="wc-btn tiny" data-act="speakSource" title="Read recognized or edited text aloud">${iconSvg('volume')} Listen</button>
              <button class="wc-btn tiny" data-act="pauseSpeech" title="Pause or resume reading">${iconSvg('pause')} Pause</button>
              <button class="wc-btn tiny" data-act="stopSpeech" title="Stop reading">${iconSvg('stop')} Stop</button>
            </div>
          </div>
          <div class="wc-sec">
            <div class="wc-sechead wc-results-head">
              <div class="wc-mode-tabs" role="tablist" aria-label="Text tools">
                <button class="wc-mode-tab active" id="wcTranslateTab" type="button" role="tab" aria-selected="true" data-mode="translate">
                  <span class="wc-mode-icon">${iconSvg('globe')}</span><span id="wcTrLabel">Translate</span>
                </button>
                <button class="wc-mode-tab" id="wcMeaningTab" type="button" role="tab" aria-selected="false" aria-disabled="false" data-available="false" data-mode="meaning" title="Select one word in longer text, or enter a single word">
                  <span class="wc-mode-icon">${iconSvg('book')}</span><span>Meaning</span>
                </button>
              </div>
              <div class="wc-inline wc-translate-controls">
                <select class="wc-mini" id="wcFrom" aria-label="Translate from"></select>
                <span class="wc-arrow" aria-hidden="true">→</span>
                <select class="wc-mini" id="wcTo" aria-label="Translate to"></select>
                <button class="wc-ib2" data-act="copyTranslation" title="Copy translation" aria-label="Copy translation">${iconSvg('copy')}</button>
                <button class="wc-ib2" data-act="speakTranslation" title="Read translation aloud" aria-label="Read translation aloud">${iconSvg('volume')}</button>
              </div>
            </div>
          </div>
          <div class="wc-sec" id="wcTranslatePanel" role="tabpanel" aria-labelledby="wcTranslateTab">
            <div class="wc-out" id="wcTransOut" dir="auto">—</div>
          </div>
          <div class="wc-sec" id="wcMeaningSection" role="tabpanel" aria-labelledby="wcMeaningTab" hidden>
            <div class="wc-sechead">
              <span class="wc-seclabel" id="wcMeaningLabel">${iconSvg('book', 'sm')} Meaning</span>
              <div class="wc-inline" style="flex:1">
                <input type="text" id="wcWord" dir="auto" class="wc-word" placeholder="Selected word" aria-label="Word meaning lookup">
                <button class="wc-btn tiny" data-act="doMeaning">Go</button>
                <button class="wc-ib2" data-act="hideMeaning" title="Hide meaning" aria-label="Hide meaning">${iconSvg('close')}</button>
              </div>
            </div>
            <div class="wc-out" id="wcMeanOut"><span class="wc-hint">Select one word in longer text, or enter a single word to see its meaning in your chosen target language.</span></div>
          </div>
          <div class="wc-sec">
            <div class="wc-inline">
              <input type="text" id="wcSearchInput" dir="auto" placeholder="Search…" style="flex:1">
              <select class="wc-mini" id="wcSearchEngine"></select>
              <button class="wc-btn primary" data-act="doSearch" title="Search" aria-label="Search">${iconSvg('search')}</button>
            </div>
          </div>
        </div>
        <div class="wc-status" id="wcStatus" hidden></div>
      </div>
      <div class="wc-selbar" id="wcSelbar" hidden>
        <button data-sel="search">${iconSvg('search')} Search</button>
        <button data-sel="translate">${iconSvg('globe')} Translate</button>
        <button data-sel="meaning">${iconSvg('book')} Meaning</button>
        <button data-sel="copy">${iconSvg('copy')} Copy</button>
      </div>
      <div class="wc-toast" id="wcToast" hidden></div>
      <div class="wc-seldlg" id="wcSelDlg" hidden>
        <div class="wc-seldlgtext" id="wcSelDlgText">…</div>
        <div class="wc-seldlgfoot">
          <span class="wc-seldlglang" id="wcSelDlgLang"></span>
          <button class="wc-selbtn" id="wcSelDlgSearch" type="button" title="Search" aria-label="Search selected text">${iconSvg('search')}</button>
          <button class="wc-selbtn" id="wcSelDlgCopy" type="button" title="Copy translation" aria-label="Copy translation">${iconSvg('copy')}</button>
        </div>
      </div>
    `;
    ui = { host, shadow, root, lastSel: '' };
    wireCard();
    try { window.__pixlenzSpellAssist?.attach(q('wcSourceText')); } catch { /* writing assist is optional */ }
    return ui;
  }

  /* ------------------------------------------------------------------ */
  /* card helpers                                                        */
  /* ------------------------------------------------------------------ */

  function showCard(anchorRect) {
    ensureUI();
    applyTheme();
    fillSelects();
    // Every newly opened OCR card starts on Translate, even if the previous
    // card was left on Meaning.
    setResultTab('translate');
    positionCardNear(anchorRect);
  }

  /* Place the card next to the snipped text: below the box when it fits,
   * above it otherwise; always clamped inside the viewport. */
  function positionCardNear(rect) {
    const card = q('wcCard');
    card.style.visibility = 'hidden';
    card.hidden = false;
    const w = card.offsetWidth, h = card.offsetHeight;
    const vw = innerWidth, vh = innerHeight;
    let left, top;
    if (rect && rect.w && rect.h) {
      left = rect.x + rect.w / 2 - w / 2;      // centered under the selection
      top = rect.y + rect.h + 10;
      if (top + h > vh - 8) top = rect.y - h - 10;   // not enough room below → above
      if (top < 8) top = Math.max(8, vh - h - 8);
      if (left + w > vw - 8) left = vw - w - 8;
      if (left < 8) left = 8;
    } else {
      left = vw - w - 14;
      top = 14;
    }
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    card.style.right = 'auto';
    card.style.visibility = '';
  }

  /* Pull the card back inside the viewport. Called after the card's content
   * changes size (translation, meaning, status bar) and on window resize,
   * so a growing card never gets clipped off-screen. Only ever moves the
   * card inward — it never re-expands downward when content shrinks. */
  function clampCard() {
    if (!ui) return;
    const card = q('wcCard');
    if (card.hidden) return;
    const w = card.offsetWidth || 360, h = card.offsetHeight || 0;
    let left = parseFloat(card.style.left);
    let top = parseFloat(card.style.top);
    if (!isFinite(left)) left = Math.max(8, innerWidth - w - 14);
    if (!isFinite(top)) top = 14;
    const maxLeft = Math.max(8, innerWidth - w - 8);
    const maxTop = Math.max(8, innerHeight - h - 8);
    const nl = Math.min(Math.max(left, 8), maxLeft);
    const nt = Math.min(Math.max(top, 8), maxTop);
    if (nl !== left) card.style.left = nl + 'px';
    if (nt !== top) card.style.top = nt + 'px';
  }

  function hideCard() {
    if (!ui) return;
    q('wcCard').hidden = true;
    q('wcSelbar').hidden = true;
    stopSpeak();
  }

  function applyTheme() {
    const light = S.theme === 'light';
    q('wcCard').classList.toggle('wc-light', light);
    ui.root.classList.toggle('wc-light', light);   // selbar/toast/seldlg live outside the card
  }

  function fillSelects() {
    const from = q('wcFrom');
    if (!from.options.length) {
      from.innerHTML = TRANSLATE_LANGS.map(([c, n]) => `<option value="${attr(c)}">${esc(n)}</option>`).join('');
      q('wcTo').innerHTML = TRANSLATE_LANGS.filter(([c]) => c !== 'auto').map(([c, n]) => `<option value="${attr(c)}">${esc(n)}</option>`).join('');
      q('wcSearchEngine').innerHTML = SEARCH_ENGINES.map(([c, n]) => `<option value="${attr(c)}">${esc(n)}</option>`).join('');
    }
    from.value = 'auto';
    q('wcTo').value = TRANSLATE_LANGS.some(([c]) => c === S.targetLang) ? S.targetLang : 'en';
    q('wcSearchEngine').value = SEARCH_ENGINES.some(([c]) => c === S.searchEngine) ? S.searchEngine : 'google';
  }

  let statusTimer = null;
  function setDetectedLanguage(label, { pending = false, source = '' } = {}) {
    const chip = q('wcDetectedLanguage');
    if (!chip) return;
    const value = String(label || '').trim();
    chip.hidden = !value;
    chip.innerHTML = value ? `${iconSvg('globe', 'sm')}<span>${esc(value)}</span>` : ''; 
    chip.title = source ? `Language identification: ${source}` : 'Detected language or script';
    chip.classList.toggle('wc-lang-pending', !!pending);
  }

  function languageNameFromCode(code) {
    const key = String(code || '').toLowerCase();
    const aliases = { 'zh-cn':'Chinese (Simplified)', 'zh-tw':'Chinese (Traditional)', 'zh':'Chinese', 'pt-br':'Portuguese (Brazil)', 'sr':'Serbian', 'jw':'Javanese', 'tl':'Filipino' };
    if (aliases[key]) return aliases[key];
    const found = TRANSLATE_LANGS.find(([c]) => String(c).toLowerCase() === key);
    return found ? found[1] : '';
  }

  function setStatus(text, opts = {}) {
    const bar = q('wcStatus');
    if (!text) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.classList.toggle('wc-err', !!opts.error);
    bar.innerHTML = (opts.spin ? '<div class="wc-spin"></div>' : '') + `<span>${esc(text)}</span>`;
    if (opts.error) {
      bar.innerHTML += `<button class="wc-btn tiny" data-act="retry" style="margin-left:auto">Retry</button>`;
    } else if (opts.ms) {
      statusTimer = setTimeout(() => { bar.hidden = true; clampCard(); }, 4000);
    }
    clampCard();
  }

  function toast(msg) {
    const t = q('wcToast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, 1600);
  }

  /* ------------------------------------------------------------------ */
  /* instant translation of selected page text                           */
  /* ------------------------------------------------------------------ */

  function hideSelDlg() {
    selSeq++;                                   // cancel any in-flight request
    selShownText = '';
    selShownDone = false;
    selPendingKey = '';
    selCurrentText = '';
    if (!ui) return;
    q('wcSelDlg').hidden = true;
  }

  function searchEngineName(code) {
    return (SEARCH_ENGINES.find(([c]) => c === code) || [null, 'Google'])[1];
  }

  /* Point the popup's Search button at the selected text and chosen engine. */
  function setSelSearchTarget(text) {
    selCurrentText = String(text || '').trim();
    const btn = q('wcSelDlgSearch');
    const label = `Search “${selCurrentText.slice(0, 40)}${selCurrentText.length > 40 ? '…' : ''}” with ${searchEngineName(S.searchEngine)}`;
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }

  /* Short definition lines from a WEBOCR_MEANING response. */
  function meaningLines(m, limit = 3) {
    if (!m || !m.ok) return [];
    if (Array.isArray(m.simple) && m.simple.length) {
      return m.simple.slice(0, limit).map(x => `${x.pos} · ${x.def}`);
    }
    const meanings = (m.entry && Array.isArray(m.entry.meanings)) ? m.entry.meanings : [];
    const lines = [];
    for (const mm of meanings) {
      const def = mm && Array.isArray(mm.definitions) && mm.definitions[0] && mm.definitions[0].definition;
      if (def) lines.push(`${mm.partOfSpeech || 'meaning'} · ${def}`);
      if (lines.length >= limit) break;
    }
    return lines;
  }

  /* Anchor the popup right under the selected text (above it when there is
   * no room below), always clamped inside the viewport. */
  function positionSelDlg(rect) {
    const dlg = q('wcSelDlg');
    const w = dlg.offsetWidth || 300, h = dlg.offsetHeight || 64;
    const vw = innerWidth, vh = innerHeight;
    let left = rect.left + rect.width / 2 - w / 2;
    let top = rect.bottom + 8;
    if (top + h > vh - 8) top = rect.top - h - 8;           // no room below → above
    if (top < 8) top = Math.max(8, vh - h - 8);
    if (left + w > vw - 8) left = vw - w - 8;
    if (left < 8) left = 8;
    dlg.style.left = left + 'px';
    dlg.style.top = top + 'px';
  }

  async function showSelDlg(rect, text) {
    ensureUI();
    applyTheme();
    const dlg = q('wcSelDlg');
    const to = S.targetLang || 'en';
    const requestKey = `${to}\u0000${text}`;
    // Identical selection already translated or currently being translated:
    // follow its position without issuing a duplicate network request.
    if ((text === selShownText && selShownDone || requestKey === selPendingKey) && !dlg.hidden) {
      positionSelDlg(rect);
      return;
    }
    dlg.hidden = false;
    setSelSearchTarget(text);
    if (!S.onlineServices) {
      selPendingKey = '';
      q('wcSelDlgText').textContent = 'Online services are off. Turn them on in LexiLenz settings to translate. You can still search this text.';
      q('wcSelDlgLang').textContent = '';
      q('wcSelDlgCopy').hidden = true;
      selShownText = text;
      selShownDone = true;
      positionSelDlg(rect);
      return;
    }
    selShownText = '';
    selShownDone = false;
    selPendingKey = requestKey;
    q('wcSelDlgCopy').hidden = true;
    q('wcSelDlgText').textContent = 'Translating…';
    const toName = (TRANSLATE_LANGS.find(x => x[0] === to) || [null, to])[1];
    q('wcSelDlgLang').textContent = `→ ${toName}`;
    positionSelDlg(rect);
    const seq = ++selSeq;
    const r = await sendToBg({ type: 'WEBOCR_TRANSLATE', text: text.slice(0, 1000), from: 'auto', to });
    if (seq !== selSeq || dlg.hidden) return;    // superseded by a newer selection or closed
    selPendingKey = '';
    const succeeded = !!(r && r.ok && String(r.text || '').trim());
    let displayText = succeeded ? r.text : ((r && r.error) || 'Translation failed.');
    if (succeeded && r.note && /already in the target language/i.test(r.note)) {
      // A single word already in the target language: show its meaning instead
      // of echoing the same word back (e.g. an English word with "Translate to: English").
      const word = cleanSingleWord(text);
      if (word) {
        q('wcSelDlgText').textContent = 'Looking up meaning…';
        const m = await sendToBg({ type: 'WEBOCR_MEANING', word, sourceLang: r.detected || 'auto', targetLang: to });
        if (seq !== selSeq || dlg.hidden) return;
        const lines = meaningLines(m);
        if (lines.length) {
          q('wcSelDlgLang').textContent = `Meaning · ${toName}`;
          q('wcSelDlgText').textContent = `${word}\n${lines.join('\n')}`;
          q('wcSelDlgCopy').hidden = false;
          selShownText = text;
          selShownDone = true;
          positionSelDlg(rect);
          return;
        }
      }
      displayText += `\n\nAlready in ${toName}. Change “Translate to” in LexiLenz settings to translate it into another language.`;
    }
    q('wcSelDlgText').textContent = displayText;
    q('wcSelDlgCopy').hidden = !succeeded;
    // Cache only successful translations; a failed result can be retried simply
    // by selecting the same text again.
    selShownText = succeeded ? text : '';
    selShownDone = succeeded;
    positionSelDlg(rect);                         // re-clamp after the text settles
  }

  /* ---- reading the page selection, including text inside Shadow DOM ----
   * Sites built from web components (MSN, YouTube, many news sites) keep their
   * text inside shadow roots. Chromium then reports document.getSelection() as
   * collapsed at the shadow host with an empty rectangle, although toString()
   * still returns the selected text. Read such selections through
   * getComposedRanges() with the shadow roots we know about, and fall back to
   * where the mouse was released when the page uses closed shadow roots. */
  let lastPointer = null;   // { x, y, pageX, pageY, roots: ShadowRoot[], ownUi }

  function shadowRootsInPath(e) {
    try { return (e.composedPath ? e.composedPath() : []).filter(n => n instanceof ShadowRoot); }
    catch { return []; }
  }

  function notePointer(e) {
    const ownUi = !!(ui && (e.target === ui.host || ui.host.contains(e.target)));
    const roots = shadowRootsInPath(e);
    if (e.type === 'pointerdown' || e.type === 'mousedown' || !lastPointer) {
      lastPointer = { x: e.clientX, y: e.clientY, pageX: e.clientX + scrollX, pageY: e.clientY + scrollY, roots, ownUi };
    } else {
      // pointerup: keep roots from both ends of a drag
      lastPointer = { x: e.clientX, y: e.clientY, pageX: e.clientX + scrollX, pageY: e.clientY + scrollY,
        roots: [...new Set([...lastPointer.roots, ...roots])], ownUi: ownUi || lastPointer.ownUi };
    }
  }

  function deepActiveElement() {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }

  function focusedShadowRoots() {
    const roots = [];
    let el = document.activeElement;
    while (el && el.shadowRoot) { roots.push(el.shadowRoot); el = el.shadowRoot.activeElement; }
    return roots;
  }

  function hasArea(r) { return !!(r && (r.width || r.height)); }

  /* Returns null (nothing selected), { own: true } (selection inside LexiLenz UI)
   * or { text, rect, node, approx } for a real page selection. */
  function readPageSelection() {
    // The last click/drag was inside LexiLenz's own popup or card: leave the popup alone.
    if (lastPointer && lastPointer.ownUi) return { own: true };
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const text = (sel.toString() || '').trim();
    if (!text) return null;

    if (!sel.isCollapsed) {
      const node = sel.anchorNode;
      if (ui && node && node.getRootNode() === ui.shadow) return { own: true };
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (hasArea(rect)) return { text, rect, node, approx: false };
    }

    // Selection lives in a shadow tree.
    const roots = [...new Set([...(lastPointer ? lastPointer.roots : []), ...focusedShadowRoots(), ...(ui ? [ui.shadow] : [])])];
    let node = null, rect = null;
    if (typeof sel.getComposedRanges === 'function') {
      let ranges = [];
      try { ranges = sel.getComposedRanges({ shadowRoots: roots }); }
      catch { try { ranges = sel.getComposedRanges(...roots); } catch { ranges = []; } }
      const sr = ranges && ranges[0];
      if (sr && !sr.collapsed && sr.startContainer && sr.startContainer.nodeType === Node.TEXT_NODE) {
        node = sr.startContainer;
        if (ui && node.getRootNode() === ui.shadow) return { own: true };
        try {
          const r = document.createRange();
          r.setStart(sr.startContainer, sr.startOffset);
          r.setEnd(sr.endContainer, sr.endOffset);
          rect = r.getBoundingClientRect();
        } catch { rect = null; }
      }
    }
    if (!node && lastPointer && lastPointer.ownUi) return { own: true };
    if (hasArea(rect)) return { text, rect, node, approx: false };
    if (!lastPointer) return null;
    // Closed shadow root or no composed-range support: anchor at the mouse release point.
    const x = lastPointer.pageX - scrollX, y = lastPointer.pageY - scrollY;
    return { text, rect: { left: x, right: x + 1, top: y - 12, bottom: y + 12, width: 1, height: 24 }, node: node || sel.anchorNode, approx: true };
  }

  function refreshSelectedTextTranslation() {
    try {
      if (!S.selTranslate || snipActive) { hideSelDlg(); return; }
      const picked = readPageSelection();
      if (!picked || picked.own) return;
      showSelDlg(picked.rect, picked.text.slice(0, 1000));
    } catch { /* selection may be unavailable on this page */ }
  }

  function initPageTranslate(settingsReady) {
    try { console.info('[LexiLenz] selection translate armed on this page'); } catch { /* ignore */ }

    const check = () => {
      try {
        if (!settingsLoaded && settingsReady) { settingsReady.then(check); return; }
        if (!S.selTranslate || snipActive) { hideSelDlg(); return; }
        const picked = readPageSelection();
        if (!picked) { hideSelDlg(); return; }                // deselected → the popup disappears
        if (picked.own) return;                               // selection inside our own UI → leave it alone
        // only skip when the selection itself lives inside a field being edited
        const ae = deepActiveElement();
        const node = picked.node;
        let textFieldSelection = false;
        try {
          textFieldSelection = !!ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) &&
            typeof ae.selectionStart === 'number' && ae.selectionEnd > ae.selectionStart;
        } catch { /* input types without text selection */ }
        const inField = textFieldSelection || (ae && ae !== document.body &&
          (ae.isContentEditable || /^(INPUT|TEXTAREA)$/.test(ae.tagName)) &&
          (node === ae || (ae.contains && node && ae.contains(node)) || (ae.isContentEditable && picked.approx)));
        if (inField) { hideSelDlg(); return; }
        showSelDlg(picked.rect, picked.text.slice(0, 1000));   // long selections: translate the first 1000 chars
      } catch { hideSelDlg(); }
    };

    const lazy = debounce(check, 160);           // selectionchange / keyboard selection settles
    const soon = () => setTimeout(check, 45);    // right after pointer or mouse release

    // Remember where the pointer went down/up and which shadow roots it passed through.
    document.addEventListener('pointerdown', notePointer, true);
    document.addEventListener('pointerup', notePointer, true);

    document.addEventListener('selectionchange', lazy, true);
    // primary trigger: releasing the mouse after a drag/double-click selection
    document.addEventListener('mouseup', e => {
      if (ui && ui.host.contains(e.target)) return;
      soon();
    }, true);
    document.addEventListener('pointerup', e => {
      if (ui && ui.host.contains(e.target)) return;
      soon();
    }, true);
    document.addEventListener('keyup', e => {
      if (e.key === 'Shift' || e.key.startsWith('Arrow')) soon();
    }, true);
    // clicking anywhere outside our UI collapses the selection → hide at once
    document.addEventListener('mousedown', e => {
      if (ui && ui.host.contains(e.target)) return;
      hideSelDlg();
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hideSelDlg(); }, true);
    // keep the popup glued to its text while the page scrolls
    window.addEventListener('scroll', debounce(() => {
      if (!ui || q('wcSelDlg').hidden) return;
      const picked = readPageSelection();
      if (picked && picked.own) return;
      if (!picked) { hideSelDlg(); return; }
      const r = picked.rect;
      if (r.bottom < -40 || r.top > innerHeight + 40) { hideSelDlg(); return; }   // text scrolled away
      positionSelDlg(r);
    }, 120), { passive: true, capture: true });
  }


  async function copyText(text, quiet) {
    text = (text || '').trim();
    if (!text) { toast('Nothing to copy'); return; }
    try {
      await navigator.clipboard.writeText(text);
      if (!quiet) toast('Copied ✓');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); if (!quiet) toast('Copied ✓'); }
      catch { toast('Copy failed'); }
      ta.remove();
    }
  }

  let speechQueue = [];
  let speechIndex = 0;
  let speechActive = false;

  function stopSpeak() {
    speechActive = false;
    speechQueue = [];
    speechIndex = 0;
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }

  function speechChunks(text, maxLen = 2200) {
    const chunks = [];
    let rest = String(text || '').trim();
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf(' ', maxLen);
      const sentenceCut = Math.max(rest.lastIndexOf('. ', maxLen), rest.lastIndexOf('! ', maxLen), rest.lastIndexOf('? ', maxLen), rest.lastIndexOf('\n', maxLen));
      if (sentenceCut > maxLen * 0.55) cut = sentenceCut + 1;
      if (cut < 1) cut = maxLen;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  }

  function speakNext() {
    if (!speechActive || speechIndex >= speechQueue.length) {
      speechActive = false;
      speechQueue = [];
      speechIndex = 0;
      toast('Finished reading');
      return;
    }
    const chunk = speechQueue[speechIndex++];
    const u = new SpeechSynthesisUtterance(chunk);
    u.lang = speechLang || 'en';
    u.onend = () => { if (speechActive) speakNext(); };
    u.onerror = e => {
      if (e && e.error === 'canceled') return;
      speechActive = false;
      toast('Read aloud unavailable');
    };
    window.speechSynthesis.speak(u);
  }

  let speechLang = 'en';
  function detectSpeechLanguage(text) {
    const t = String(text || '');
    const checks = [
      [/[\u3040-\u30ff]/u, 'ja-JP'], [/[\u4e00-\u9fff]/u, 'zh-CN'], [/[\uac00-\ud7af]/u, 'ko-KR'],
      [/[\u0600-\u06ff]/u, 'ar'], [/[\u0590-\u05ff]/u, 'he'], [/[\u0900-\u097f]/u, 'hi-IN'],
      [/[\u0980-\u09ff]/u, 'bn-IN'], [/[\u0a00-\u0a7f]/u, 'pa-IN'], [/[\u0a80-\u0aff]/u, 'gu-IN'],
      [/[\u0b00-\u0b7f]/u, 'or-IN'], [/[\u0b80-\u0bff]/u, 'ta-IN'], [/[\u0c00-\u0c7f]/u, 'te-IN'],
      [/[\u0c80-\u0cff]/u, 'kn-IN'], [/[\u0d00-\u0d7f]/u, 'ml-IN'], [/[\u0e00-\u0e7f]/u, 'th-TH'],
      [/[\u0400-\u04ff]/u, 'ru-RU'], [/[\u0370-\u03ff]/u, 'el-GR'], [/[\uABC0-\uABFF]/u, 'mni-IN'], [/[\u1C50-\u1C7F]/u, 'sat-IN']
    ];
    for (const [re, lang] of checks) if (re.test(t)) return lang;
    return 'en';
  }
  function speak(text, lang) {
    text = (text || '').trim();
    if (!text) { toast('Nothing to read'); return; }
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      toast('Read aloud is not supported in this browser'); return;
    }
    stopSpeak();
    speechQueue = speechChunks(text);
    speechIndex = 0;
    speechLang = lang || 'en';
    speechActive = true;
    speakNext();
    toast('Reading aloud…');
  }

  function pauseResumeSpeak() {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    if (synth.paused) { synth.resume(); toast('Reading resumed'); }
    else if (synth.speaking) { synth.pause(); toast('Reading paused'); }
    else if (speechQueue.length && speechActive) speakNext();
    else toast('Nothing is being read');
  }

  function selText() {
    try {
      const sel = ui.shadow.getSelection ? ui.shadow.getSelection() : null;
      const t = sel ? String(sel).trim() : '';
      if (t) return t;
    } catch { /* ignore */ }
    const d = document.getSelection();
    return d ? String(d).trim() : '';
  }

  /* ------------------------------------------------------------------ */
  /* OCR flow                                                            */
  /* ------------------------------------------------------------------ */

  async function runOCR(image) {
    showCard(lastRect);
    busy = true;
    currentText = '';
    originalOcrText = '';
    transSource = null;
    q('wcSourceText').value = '';
    q('wcEditHint').textContent = 'Recognizing text…';
    setDetectedLanguage('Detecting language…', { pending: true, source: 'script analysis and OCR language detection' });
    q('wcTrLabel').textContent = 'Translate';
    q('wcTransOut').textContent = '—';
    q('wcMeanOut').textContent = 'Select one word to see its meaning in your chosen language.';
    hideMeaningSection();
    setStatus('Preparing OCR engine…', { spin: true });
    const t0 = performance.now();
    const res = await sendToBg({ type: 'WEBOCR_RUN', image });
    busy = false;
    clearTimeout(statusTimer);
    if (res && res.ok) {
      currentText = res.text || '';
      originalOcrText = currentText;
      setDetectedLanguage(res.detectedLanguage || res.detectedScript || '', { source: res.detectedLanguage ? 'OCR/script analysis' : 'Unicode script analysis' });
      q('wcSourceText').value = currentText;
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      if (currentText.trim()) {
        q('wcEditHint').textContent = 'Review or correct the recognized text';
        setStatus(`${res.engine || 'OCR'}${res.detectedScript ? ' · ' + res.detectedScript : ''} · ${secs}s`, { ms: true });
        if (res.warning) q('wcEditHint').textContent = res.warning;
        afterTextFilled();
      } else {
        q('wcEditHint').textContent = 'No text recognized. Type or paste text above to continue.';
        setStatus('No text found — enter text manually or try another engine.', { error: true });
      }
    } else {
      setDetectedLanguage('Language not detected');
      q('wcEditHint').textContent = 'OCR failed. Type or paste text above to continue.';
      setStatus((res && res.error) || 'OCR failed. You can enter text manually.', { error: true });
    }
  }

  /* after OCR: automatic online lookups run when Online services is enabled. */
  function afterTextFilled() {
    const text = currentText.trim();
    q('wcSourceText').value = currentText;
    q('wcEditHint').textContent = 'Review or correct the recognized text';
    q('wcSearchInput').value = text.slice(0, 80);
    hideMeaningSection();
    if (S.onlineServices) {
      scheduleTranslate();
    } else {
      q('wcTransOut').textContent = 'Enable Online services in LexiLenz settings to translate.';
    }
    if (S.autoCopy) copyText(text, true);
    // A one-word OCR result is itself an unambiguous Meaning request. Open
    // Meaning without requiring the user to highlight the only word.
    const singleWord = cleanSingleWord(text);
    if (singleWord) showMeaningForWord(singleWord, { activate: false });
  }

  async function cropAndRun(rect) {
    let img = activeImage;
    if (rect) {
      const dpr = window.devicePixelRatio || 1;
      const im = new Image();
      await new Promise((resolve, reject) => {
        im.onload = resolve;
        im.onerror = () => reject(new Error('Could not decode the captured tab image for cropping.'));
        im.src = img;
        if (im.complete) {
          if (im.naturalWidth > 0) resolve();
          else reject(new Error('Captured tab image is empty or undecodable.'));
        }
      });
      let sx = Math.round(rect.x * dpr), sy = Math.round(rect.y * dpr);
      let w = Math.round(rect.w * dpr), h = Math.round(rect.h * dpr);
      sx = Math.max(0, Math.min(sx, im.naturalWidth - 1));
      sy = Math.max(0, Math.min(sy, im.naturalHeight - 1));
      w = Math.max(1, Math.min(w, im.naturalWidth - sx));
      h = Math.max(1, Math.min(h, im.naturalHeight - sy));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(im, sx, sy, w, h, 0, 0, w, h);
      img = c.toDataURL('image/png');
    }
    lastCrop = img;
    await runOCR(img);
  }

  /* ------------------------------------------------------------------ */
  /* snip overlay (crosshair)                                            */
  /* ------------------------------------------------------------------ */

  function beginSnip() {
    ensureUI();
    snipActive = true;
    hideSelDlg();
    const shadow = ui.shadow;
    const layer = document.createElement('div');
    layer.className = 'wc-snip';
    layer.innerHTML = `
      <div class="wc-snipsel" id="wcSnipSel" hidden><div class="wc-snipselinfo" id="wcSnipInfo"></div></div>
      <div class="wc-snipbar">
        <span>Drag to select text · <b>Enter</b> full screen · <b>Esc</b> cancel</span>
        <button class="wc-btn tiny" id="wcFullBtn">${iconSvg('expand')} Full screen</button>
      </div>`;
    shadow.appendChild(layer);

    const sel = layer.querySelector('#wcSnipSel');
    const info = layer.querySelector('#wcSnipInfo');
    const ac = new AbortController();
    const sig = { signal: ac.signal };
    let sx = 0, sy = 0, dragging = false, rect = null;

    const finish = (r) => {
      ac.abort();
      layer.remove();
      document.removeEventListener('keydown', onKey, true);
      snipActive = false;
      lastRect = r || null;
      if (r) cropAndRun(r);
    };
    const cancel = () => { stopSpeak(); finish(null); };
    const goFull = () => { stopSpeak(); finish(null); lastRect = null; cropAndRun(null); };

    const norm = (x1, y1, x2, y2) => ({
      x: Math.min(x1, x2), y: Math.min(y1, y2),
      w: Math.abs(x2 - x1), h: Math.abs(y2 - y1)
    });

    layer.addEventListener('mousedown', e => {
      if (e.target.closest('.wc-snipbar')) return;
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      sel.hidden = true;
      e.preventDefault();
    }, sig);
    layer.addEventListener('mousemove', e => {
      if (!dragging) return;
      rect = norm(sx, sy, e.clientX, e.clientY);
      sel.style.left = rect.x + 'px';
      sel.style.top = rect.y + 'px';
      sel.style.width = rect.w + 'px';
      sel.style.height = rect.h + 'px';
      sel.hidden = false;
      info.textContent = `${Math.round(rect.w)} × ${Math.round(rect.h)}`;
      info.style.left = '4px';
      info.style.top = (rect.h - 4) + 'px';
    }, sig);
    layer.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      if (rect && rect.w > 14 && rect.h > 14) finish(rect);
      else { sel.hidden = true; rect = null; }
    }, sig);
    layer.addEventListener('wheel', e => e.preventDefault(), { ...sig, passive: false });
    layer.addEventListener('contextmenu', e => { e.preventDefault(); cancel(); }, sig);
    layer.querySelector('#wcFullBtn').addEventListener('click', goFull, sig);

    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      else if (e.key === 'Enter') { e.preventDefault(); goFull(); }
    };
    document.addEventListener('keydown', onKey, true);
  }

  /* ------------------------------------------------------------------ */
  /* translate / meaning / search                                        */
  /* ------------------------------------------------------------------ */

  const scheduleTranslate = debounce(() => doTranslate(), 650);

  function cleanSingleWord(value) {
    // OCR providers sometimes include zero-width spaces or bidi formatting
    // marks. They are invisible in the editor but can make a visible single
    // word fail the one-word check.
    const normalized = String(value || '').normalize('NFKC').replace(/[\p{Cf}\u200B-\u200D\u2060\uFEFF]/gu, '');
    const word = normalized.trim().replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
    return /^[\p{L}\p{M}\p{N}]+(?:[’'ʼ-][\p{L}\p{M}\p{N}]+)*$/u.test(word) ? word : '';
  }

  function setResultTab(tab) {
    const meaningTab = q('wcMeaningTab');
    const meaningAvailable = meaningTab && !meaningTab.hidden && meaningTab.dataset.available === 'true';
    const next = tab === 'meaning' && meaningAvailable ? 'meaning' : 'translate';
    activeResultTab = next;
    const translateTab = q('wcTranslateTab');
    if (translateTab) {
      const active = next === 'translate';
      translateTab.classList.toggle('active', active);
      translateTab.setAttribute('aria-selected', String(active));
    }
    if (meaningTab) {
      const active = next === 'meaning';
      meaningTab.classList.toggle('active', active);
      meaningTab.setAttribute('aria-selected', String(active));
    }
    q('wcTranslatePanel').hidden = next !== 'translate';
    q('wcMeaningSection').hidden = next !== 'meaning';
    clampCard();
  }

  let autoMeaningLookupTimer = null;

  function hideMeaningSection() {
    clearTimeout(autoMeaningLookupTimer);
    autoMeaningLookupTimer = null;
    const tab = q('wcMeaningTab');
    if (tab) {
      tab.hidden = false; // keep the tab visible as a muted, clickable fallback action
      tab.disabled = false;
      tab.dataset.available = 'false';
      tab.setAttribute('aria-disabled', 'false');
      tab.title = 'Select one word in longer text, or enter a single word';
    }
    activeMeaningWord = '';
    meaningSeq++;
    setResultTab('translate');
  }

  function showMeaningForWord(word, { lookup = true, activate = false } = {}) {
    const clean = cleanSingleWord(word);
    if (!clean) return false;
    const section = q('wcMeaningSection');
    const tab = q('wcMeaningTab');
    tab.hidden = false;
    tab.disabled = false;
    tab.dataset.available = 'true';
    tab.setAttribute('aria-disabled', 'false');
    tab.title = 'Show the meaning of the selected word';
    const targetCode = q('wcTo').value || S.targetLang || 'en';
    const targetName = (TRANSLATE_LANGS.find(([code]) => code === targetCode) || ['en', 'English'])[1];
    q('wcMeaningLabel').innerHTML = `${iconSvg('book', 'sm')} Meaning · ${esc(targetName)}`;
    q('wcWord').value = clean;
    activeMeaningWord = clean;
    if (activate) setResultTab('meaning');
    if (lookup && S.onlineServices) doMeaning(clean, { activate });
    else if (!S.onlineServices) {
      q('wcMeanOut').className = 'wc-out wc-err';
      q('wcMeanOut').textContent = 'Enable Online services to look up meanings.';
    }
    clampCard();
    return true;
  }

  // Textarea selections are not exposed through document.getSelection().
  // Chrome can dispatch select/pointerup/mouseup/selectionchange at different
  // times (especially inside a closed shadow root). Read selectionStart/End
  // directly and re-check after the browser has committed the final range.
  function applyMeaningFromTextareaSelection() {
    const field = q('wcSourceText');
    if (!field || typeof field.selectionStart !== 'number' || typeof field.selectionEnd !== 'number') return false;
    const start = Math.min(field.selectionStart, field.selectionEnd);
    const end = Math.max(field.selectionStart, field.selectionEnd);
    if (end <= start) {
      // If the entire OCR/manual text is exactly one word, do not require
      // highlighting it. This covers short OCR results such as "Social".
      const wholeWord = cleanSingleWord(field.value.trim());
      if (wholeWord) {
        if (wholeWord !== activeMeaningWord || q('wcMeaningTab').dataset.available !== 'true') {
          showMeaningForWord(wholeWord, { activate: false });
        }
        return true;
      }
      if (activeMeaningWord) hideMeaningSection();
      return false;
    }
    const selected = field.value.slice(start, end).trim();
    const word = cleanSingleWord(selected);
    if (!word) {
      if (activeMeaningWord) hideMeaningSection();
      return false;
    }
    q('wcSearchInput').value = word;
    if (word !== activeMeaningWord || q('wcMeaningTab').dataset.available !== 'true') {
      showMeaningForWord(word, { activate: true });
    } else {
      // The same word may already have been prepared in the background while
      // Translate remained active. An explicit selection must still open it.
      q('wcMeaningTab').disabled = false;
      q('wcMeaningTab').dataset.available = 'true';
      q('wcMeaningTab').setAttribute('aria-disabled', 'false');
      setResultTab('meaning');
    }
    return true;
  }

  let meaningSelectionScanTimers = [];
  function scheduleMeaningSelectionScan() {
    meaningSelectionScanTimers.forEach(clearTimeout);
    meaningSelectionScanTimers = [];
    // Multiple short checks handle browsers that update textarea selection
    // after pointerup/mouseup rather than before the event handler runs.
    [0, 35, 100, 180].forEach(delay => {
      const timer = setTimeout(() => {
        meaningSelectionScanTimers = meaningSelectionScanTimers.filter(t => t !== timer);
        applyMeaningFromTextareaSelection();
      }, delay);
      meaningSelectionScanTimers.push(timer);
    });
  }


  function onSourceTextEdited() {
    currentText = q('wcSourceText').value;
    transSource = null; // edited OCR/manual text becomes the active translation source
    q('wcTrLabel').textContent = 'Translate';
    q('wcSearchInput').value = currentText.trim().slice(0, 300);
    q('wcEditHint').textContent = currentText.trim() ? `${currentText.length.toLocaleString()} characters · updating…` : 'Enter or paste text to begin';
    translateSeq++;
    hideMeaningSection();
    if (!currentText.trim()) {
      setDetectedLanguage('');
      q('wcTransOut').textContent = '—';
      return;
    }

    // When the complete editable OCR field contains one word, expose Meaning
    // automatically. For longer text, the user can select exactly one word.
    const singleWord = cleanSingleWord(currentText.trim());
    if (singleWord) {
      showMeaningForWord(singleWord, { lookup: false, activate: false });
      q('wcMeanOut').className = 'wc-out';
      q('wcMeanOut').textContent = 'Looking up meaning…';
      clearTimeout(autoMeaningLookupTimer);
      const requestedWord = singleWord;
      autoMeaningLookupTimer = setTimeout(() => {
        autoMeaningLookupTimer = null;
        if (activeMeaningWord === requestedWord &&
            cleanSingleWord(q('wcSourceText').value.trim()) === requestedWord &&
            q('wcMeaningTab').dataset.available === 'true') {
          doMeaning(requestedWord, { activate: false });
        }
      }, 550);
    }

    if (S.onlineServices) scheduleTranslate();
    else q('wcTransOut').textContent = 'Enable Online services in LexiLenz settings to translate text.';
  }

  async function doTranslate() {
    const requestId = ++translateSeq;
    const out = q('wcTransOut');
    if (!S.onlineServices) {
      out.className = 'wc-out wc-err';
      out.textContent = 'Online services are off. Enable them in LexiLenz settings to translate text.';
      return;
    }
    const src = (transSource != null ? transSource : currentText).trim();
    if (!src) { out.textContent = '—'; return; }
    out.className = 'wc-out';
    out.textContent = 'Translating…';
    const from = q('wcFrom').value, to = q('wcTo').value;
    const r = await sendToBg({ type: 'WEBOCR_TRANSLATE', text: src.slice(0, 4500), from, to });
    if (requestId !== translateSeq) return; // ignore stale responses after further edits
    if (r && r.ok) {
      out.textContent = r.text || '(empty)';
      const detectedName = languageNameFromCode(r.detected);
      if (detectedName) setDetectedLanguage(`Detected: ${detectedName}`, { source: 'translation provider language detection' });
    } else if (r && r.error) {
      out.className = 'wc-out wc-err';
      out.textContent = (r.error || 'Translation failed.').slice(0, 200);
    }
    clampCard();
  }

  /* Translate a list of English lines into the target language, one by one. */
  async function translateLines(lines, to) {
    const out = [];
    for (const ln of lines) {
      const r = await sendToBg({ type: 'WEBOCR_TRANSLATE', text: ln, from: 'en', to });
      out.push(r && r.ok && r.text ? r.text : ln);
    }
    return out;
  }

  async function doMeaning(word, { activate = false } = {}) {
    const requestId = ++meaningSeq;
    const w = cleanSingleWord(word || q('wcWord').value || '');
    if (!S.onlineServices) {
      q('wcMeanOut').className = 'wc-out wc-err';
      q('wcMeanOut').textContent = 'Online services are off. Enable them in LexiLenz settings to look up word meanings.';
      return;
    }
    const out = q('wcMeanOut');
    if (!w) { out.className = 'wc-out wc-err'; out.textContent = 'Type or select a word first.'; return; }
    q('wcMeaningTab').hidden = false;
    q('wcMeaningTab').disabled = false;
    q('wcMeaningTab').dataset.available = 'true';
    q('wcMeaningTab').setAttribute('aria-disabled', 'false');
    q('wcWord').value = w;
    activeMeaningWord = w;
    if (activate) setResultTab('meaning');
    out.className = 'wc-out';
    out.textContent = `Looking up “${w}”…`;
    const targetLanguage = q('wcTo').value || S.targetLang || 'en';
    const r = await sendToBg({ type: 'WEBOCR_MEANING', word: w, sourceLang: 'auto', targetLang: targetLanguage });
    if (requestId !== meaningSeq) return; // ignore results for words replaced while typing
    if (!r || !r.ok) {
      out.className = 'wc-out wc-err';
      out.textContent = (r && r.error) || 'No definition found.';
      return;
    }

    /* auto-translate definitions into the user's language */
    const to = q('wcTo').value || S.targetLang || 'en';
    if (r.entry && r.entry.meanings && r.entry.meanings.length) {
      const defs = [], exs = [];
      for (const m of r.entry.meanings.slice(0, 3)) {
        for (const d of (m.definitions || []).slice(0, 2)) { defs.push(d.definition || ''); exs.push(d.example || ''); }
      }
      const trTo = to;
      const [trDefs, trExs] = await Promise.all([
        to !== 'en' ? translateLines(defs, trTo) : Promise.resolve(defs),
        to !== 'en' ? translateLines(exs.filter(Boolean), trTo) : Promise.resolve(exs.filter(Boolean))
      ]);
      if (requestId !== meaningSeq) return;
      let exIdx = 0;
      for (let i = 0; i < defs.length; i++) {
        if (exs[i]) { exs[i] = { raw: exs[i], tr: trExs[exIdx++] || exs[i] }; }
      }
      renderMeaning(r.entry, { trDefs, exs, to: trTo });
    } else if (r.simple) {
      const trDefs = r.alreadyTranslated ? null : (to !== 'en' ? await translateLines(r.simple.map(d => d.def), to) : null);
      if (requestId !== meaningSeq) return;
      renderSimple(r.simple, w, r.phonetic, trDefs);
    } else {
      out.className = 'wc-out wc-err';
      out.textContent = 'No definition found.';
    }
  }

  function renderMeaning(entry, tr) {
    const out = q('wcMeanOut');
    out.className = 'wc-out';
    const phon = (entry.phonetic) || ((entry.phonetics || []).map(p => p.text).filter(Boolean)[0]) || '';
    let html = `<div class="wc-mword">${esc(entry.word)}`
      + (phon ? `<span class="wc-mphon">${esc(phon)}</span>` : '')
      + `</div>`;
    if (tr && tr.to && tr.to !== 'en') html += `<div class="wc-hint" style="margin-top:2px">${esc('in ' + tr.to)}</div>`;
    let di = 0;
    for (const m of (entry.meanings || []).slice(0, 3)) {
      html += `<div class="wc-mpos">${esc(m.partOfSpeech || '')}</div><ul class="wc-mdefs">`;
      for (const d of (m.definitions || []).slice(0, 2)) {
        const def = d.definition || '';
        const defTr = (tr && tr.trDefs && tr.trDefs[di] != null) ? tr.trDefs[di] : def;
        const exObj = tr && tr.exs ? tr.exs[di] : null;
        di++;
        const exampleText = exObj && typeof exObj === 'object' ? (exObj.tr || exObj.raw || '') : (typeof exObj === 'string' ? exObj : d.example || '');
        html += `<li>${esc(defTr)}${defTr !== def ? `<div class="wc-morig">${esc(def)}</div>` : ''}`
          + (exampleText ? `<div class="wc-mex">“${esc(exampleText)}”</div>` : '')
          + `</li>`;
      }
      html += `</ul>`;
      const syn = (m.synonyms || []).slice(0, 6);
      if (syn.length) html += `<div class="wc-msyn">Synonyms: ${syn.map(s => `<span class="wc-chip" data-act="useWord" data-word="${attr(s)}">${esc(s)}</span>`).join('')}</div>`;
    }
    html += `<div class="wc-row" style="margin-top:8px">
      <button class="wc-btn tiny" data-act="copyMeaning">${iconSvg('copy')} Copy</button>
    </div>`;
    out.innerHTML = html;
    clampCard();
  }

  function renderSimple(defs, word, phonetic, trDefs) {
    const out = q('wcMeanOut');
    out.className = 'wc-out';
    let html = `<div class="wc-mword">${esc(word)}${phonetic ? `<span class="wc-mphon">${esc(phonetic)}</span>` : ''}</div>`;
    let lastPos = '', di = 0;
    for (const d of defs) {
      if (d.pos && d.pos !== lastPos) { lastPos = d.pos; html += `<div class="wc-mpos">${esc(d.pos)}</div><ul class="wc-mdefs">`; }
      const defTr = (trDefs && trDefs[di] != null) ? trDefs[di] : d.def;
      di++;
      html += `<li>${esc(defTr)}${defTr !== d.def ? `<div class="wc-morig">${esc(d.def)}</div>` : ''}</li>`;
    }
    if (lastPos) html += `</ul>`;
    html += `<div class="wc-row" style="margin-top:8px">
      <button class="wc-btn tiny" data-act="copyMeaning">${iconSvg('copy')} Copy</button>
    </div>`;
    out.innerHTML = html;
    clampCard();
  }

  async function doSearch(query, engine) {
    const qy = (query != null ? query : q('wcSearchInput').value).trim();
    if (!qy) { toast('Nothing to search'); return; }
    const eng = engine || q('wcSearchEngine').value || S.searchEngine || 'google';
    await sendToBg({ type: 'WEBOCR_SEARCH', query: qy, engine: eng });
  }

  /* ------------------------------------------------------------------ */
  /* selection quick bar                                                 */
  /* ------------------------------------------------------------------ */

  function rootContainsNode(node) {
    try { return !!(node && ui && ui.root.contains(node.nodeType === 1 ? node : node.parentElement)); } catch { return false; }
  }

  const updateSelbar = debounce(() => {
    if (!ui || q('wcCard').hidden) return;
    // Selecting a word in the editable OCR textarea is handled by the Meaning tab.
    // Do not stack the generic floating selection quick bar over that same action.
    const sourceField = q('wcSourceText');
    if (sourceField && sourceField.selectionEnd > sourceField.selectionStart) {
      q('wcSelbar').hidden = true;
      return;
    }
    const text = selText();
    ui.lastSel = text;
    const bar = q('wcSelbar');
    if (!text) { bar.hidden = true; return; }
    const selection = (ui.shadow.getSelection && ui.shadow.getSelection()) || document.getSelection();
    const selectedNode = selection && selection.anchorNode;
    if (selectedNode && rootContainsNode(selectedNode)) {
      const oneWord = cleanSingleWord(text);
      if (oneWord && oneWord !== activeMeaningWord) showMeaningForWord(oneWord, { activate: true });
      else if (oneWord && activeResultTab !== 'meaning' && q('wcMeaningTab').dataset.available === 'true') setResultTab('meaning');
      else if (!oneWord) hideMeaningSection();
    }
    try {
      const sel = ui.shadow.getSelection ? ui.shadow.getSelection() : null;
      let r = null;
      if (sel && sel.rangeCount) r = sel.getRangeAt(0).getBoundingClientRect();
      if (!r || (!r.width && !r.height)) {
        const d = document.getSelection();
        if (d && d.rangeCount) r = d.getRangeAt(0).getBoundingClientRect();
      }
      if (!r) { bar.hidden = true; return; }
      const card = q('wcCard').getBoundingClientRect();
      const left = Math.max(card.left + 8, Math.min(r.left, card.right - bar.offsetWidth - 8));
      let top = r.top - 36;
      if (top < card.top + 4) top = r.bottom + 6;
      bar.style.left = left + 'px';
      bar.style.top = top + 'px';
      bar.hidden = false;
    } catch { bar.hidden = true; }
  }, 60);

  function wireCard() {
    const root = ui.root;

    root.addEventListener('click', e => {
      const selBtn = e.target.closest('[data-sel]');
      if (selBtn) {
        const text = ui.lastSel || selText();
        q('wcSelbar').hidden = true;
        if (!text) return;
        if (selBtn.dataset.sel === 'search') { q('wcSearchInput').value = text.slice(0, 300); doSearch(text.slice(0, 300)); }
        else if (selBtn.dataset.sel === 'translate') { transSource = text; q('wcTrLabel').textContent = 'Translate · selection'; doTranslate(); toast('Translating selection…'); }
        else if (selBtn.dataset.sel === 'meaning') { if (!showMeaningForWord(text, { activate: true })) toast('Select exactly one word to look up its meaning.'); }
        else if (selBtn.dataset.sel === 'copy') copyText(text);
        return;
      }

      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const arg = btn.dataset.word || btn.dataset.audio || '';

      switch (act) {
        case 'close': hideCard(); break;
        case 'retry': if (lastCrop) runOCR(lastCrop); break;
        case 'doSearch': doSearch(); break;
        case 'doTranslate': doTranslate(); break;
        case 'copyTranslation': copyText(q('wcTransOut').textContent); break;
        case 'copySource': copyText(q('wcSourceText').value); break;
        case 'speakSource': speak(q('wcSourceText').value, q('wcFrom').value === 'auto' ? detectSpeechLanguage(q('wcSourceText').value) : q('wcFrom').value); break;
        case 'speakTranslation': speak(q('wcTransOut').textContent, q('wcTo').value || S.targetLang || 'en'); break;
        case 'pauseSpeech': pauseResumeSpeak(); break;
        case 'stopSpeech': stopSpeak(); toast('Reading stopped'); break;
        case 'doMeaning': if (showMeaningForWord(q('wcWord').value, { lookup: false, activate: true })) doMeaning(q('wcWord').value, { activate: true }); break;
        case 'hideMeaning': hideMeaningSection(); clampCard(); break;
        case 'useWord': q('wcWord').value = arg; doMeaning(arg, { activate: true }); break;
        case 'copyMeaning': copyText(q('wcMeanOut').innerText); break;
      }
    });

    // Live editing: manual text and OCR corrections update dependent tools.
    q('wcSourceText').addEventListener('input', onSourceTextEdited);
    const sourceField = q('wcSourceText');
    ['select', 'mouseup', 'pointerup', 'keyup', 'touchend', 'dblclick', 'click'].forEach(eventName => {
      sourceField.addEventListener(eventName, scheduleMeaningSelectionScan, true);
    });
    sourceField.addEventListener('selectionchange', scheduleMeaningSelectionScan, true);
    // Also listen at the shadow root in capture phase. Some Chromium builds
    // retarget textarea pointer events before a bubbling listener sees them.
    ['pointerup', 'mouseup', 'keyup', 'touchend'].forEach(eventName => {
      ui.shadow.addEventListener(eventName, e => {
        if (e.composedPath && e.composedPath().includes(sourceField)) scheduleMeaningSelectionScan();
      }, true);
    });
    // Document selection changes cover text selected in non-editable result
    // areas inside the card, where textarea selectionStart/End is unavailable.
    document.addEventListener('selectionchange', () => {
      if (!ui || q('wcCard').hidden) return;
      const sel = ui.shadow.getSelection ? ui.shadow.getSelection() : document.getSelection();
      if (!sel || !sel.rangeCount) return;
      const anchor = sel.anchorNode;
      if (!rootContainsNode(anchor) || (sourceField && sourceField.selectionEnd > sourceField.selectionStart)) return;
      const word = cleanSingleWord(String(sel).trim());
      if (word && word !== activeMeaningWord) showMeaningForWord(word, { activate: true });
      else if (word && activeResultTab !== 'meaning' && q('wcMeaningTab').dataset.available === 'true') setResultTab('meaning');
    }, true);

    // live translation when languages change
    q('wcFrom').addEventListener('change', () => doTranslate());
    q('wcTo').addEventListener('change', () => {
      doTranslate();
      if (activeMeaningWord && q('wcMeaningTab').dataset.available === 'true' && !q('wcMeaningTab').hidden) {
        const targetName = (TRANSLATE_LANGS.find(([code]) => code === q('wcTo').value) || [null, q('wcTo').value])[1];
        q('wcMeaningLabel').innerHTML = `${iconSvg('book', 'sm')} Meaning · ${esc(targetName)}`;
        doMeaning(activeMeaningWord, { activate: activeResultTab === 'meaning' });
      }
    });
    q('wcTranslateTab').addEventListener('click', () => setResultTab('translate'));
    q('wcMeaningTab').addEventListener('click', () => {
      const field = q('wcSourceText');
      const start = field ? Math.min(field.selectionStart, field.selectionEnd) : 0;
      const end = field ? Math.max(field.selectionStart, field.selectionEnd) : 0;
      const selected = field && end > start ? field.value.slice(start, end) : '';
      // Manual fallback: if nothing is highlighted, accept the whole field
      // only when it contains exactly one word.
      const candidate = selected || (field ? field.value : '');
      const word = cleanSingleWord(candidate);
      if (word) showMeaningForWord(word, { activate: true });
      else toast('Select exactly one word in longer text to see its meaning.');
    });

    // page-selection popup: copy its translation (preventDefault on mousedown
    // keeps the page selection alive, so the click still lands)
    q('wcSelDlgCopy').addEventListener('mousedown', e => e.preventDefault());
    q('wcSelDlgCopy').addEventListener('click', () => copyText(q('wcSelDlgText').textContent));
    // Search the selected page text (not the translation) with the chosen engine.
    q('wcSelDlgSearch').addEventListener('mousedown', e => e.preventDefault());
    q('wcSelDlgSearch').addEventListener('click', () => {
      const text = selCurrentText.trim();
      if (!text) { toast('Nothing to search'); return; }
      doSearch(text.slice(0, 300), S.searchEngine || 'google');
    });

    // keep the card fully on-screen when the window resizes
    window.addEventListener('resize', debounce(clampCard, 120));

    // selection quick bar triggers
    root.addEventListener('mouseup', () => setTimeout(updateSelbar, 0));
    root.addEventListener('keyup', () => setTimeout(updateSelbar, 0));
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { q('wcSelbar').hidden = true; hideCard(); }
    });
    q('wcSearchInput').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
    q('wcWord').addEventListener('keydown', e => { if (e.key === 'Enter') doMeaning(undefined, { activate: true }); });

    // drag the card by its header
    const head = q('wcHead');
    head.addEventListener('mousedown', e => {
      if (e.target.closest('.wc-ib')) return;
      const card = q('wcCard');
      const r = card.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = ev => {
        card.style.left = Math.max(0, Math.min(innerWidth - 60, ev.clientX - dx)) + 'px';
        card.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px';
        card.style.right = 'auto';
      };
      const up = () => {
        document.removeEventListener('mousemove', move, true);
        document.removeEventListener('mouseup', up, true);
        clampCard();
      };
      document.addEventListener('mousemove', move, true);
      document.addEventListener('mouseup', up, true);
      e.preventDefault();
    });
  }

  /* ------------------------------------------------------------------ */
  /* messages from background                                            */
  /* ------------------------------------------------------------------ */

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;

    if (msg.type === 'WEBOCR_PING') { sendResponse({ ok: true }); return false; }

    if (msg.type === 'WEBOCR_TRANSLATE_SELECTION') {
      loadSettings().then(() => {
        const text = String(msg.text || '').trim().slice(0, 1000);
        if (!text) return;
        ensureUI();
        applyTheme();
        let rect = null;
        try { const picked = readPageSelection(); if (picked && !picked.own) rect = picked.rect; } catch { /* selection may have collapsed */ }
        if (!rect || (!rect.width && !rect.height)) {
          rect = { left: Math.max(8, innerWidth / 2 - 1), right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2, width: 2, height: 2 };
        }
        showSelDlg(rect, text);
      });
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'WEBOCR_PROGRESS') {
      if (msg.status && msg.progress != null) {
        setStatus(`${msg.status} ${Math.round(msg.progress * 100)}%`, { spin: true });
      } else if (msg.progress != null) {
        setStatus(`Recognizing… ${Math.round(msg.progress * 100)}%`, { spin: true });
      } else if (msg.status) {
        setStatus(msg.status, { spin: true });
      }
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'WEBOCR_START') {
      loadSettings().then(() => {
        activeImage = msg.image;
        if (msg.mode === 'element') { lastRect = msg.rect || null; cropAndRun(msg.rect || null); }
        else beginSnip();
      });
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'WEBOCR_SHOW_RUN') {
      loadSettings().then(() => {
        activeImage = msg.image;
        runOCR(msg.image);
      });
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  /* boot: refresh settings in the background and attach the page-selection
   * translator right away — it doesn't depend on the settings round-trip and
   * builds its UI lazily on first use, so a slow/failed settings load can
   * never leave it unattached. */
  const firstSettingsLoad = loadSettings();
  initPageTranslate(firstSettingsLoad);
  // Catch a selection that was already active when the script finished loading.
  firstSettingsLoad.then(() => setTimeout(refreshSelectedTextTranslation, 100));

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'sync') return;
      if (!['onlineServices', 'selTranslate', 'targetLang', 'theme', 'autoCopy', 'searchEngine', 'engine'].some(k => k in changes)) return;
      loadSettings().then(() => {
        if (!S.selTranslate) hideSelDlg();
        else if ('targetLang' in changes || 'onlineServices' in changes || 'selTranslate' in changes) {
          // A cached result belongs to the old language/setting state.
          selShownText = '';
          selShownDone = false;
          setTimeout(refreshSelectedTextTranslation, 80);
        }
      });
    });
  } catch { /* storage change notifications may be unavailable in restricted pages */ }

})();
