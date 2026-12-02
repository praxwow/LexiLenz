/* =========================================================================
 * LexiLenz — background service worker
 * Orchestrates: hotkeys, screen capture, OCR engines (offline PP-OCR v5 AI
 * via offscreen document / OCR.space API), translation, dictionary, search,
 * history and context menus.
 * ========================================================================= */

const DEFAULTS = {
  engine: 'auto',           // Offline-first; OCR.space Engine 3 auto-detect is the online fallback
  ocrLanguage: 'auto',      // language/script selected for offline model routing
  ocrSpaceLang: 'auto',      // OCR.space API language code
  targetLang: 'en',         // default translation target
  searchEngine: 'google',
  autoCopy: true,
  selTranslate: true,       // instant-translate popup for selected page text
  spellAssist: true,        // offline writing assist on editable page fields
  spellSuggest: true,       // spelling suggestions while typing
  spellAutoCorrect: true,   // correct a small curated list of common typos
  spellAutoComplete: true,  // word completions from the local dictionary
  spellLanguage: 'en-US',   // bundled dictionary language
  onlineServices: true,     // enabled by default; users can disable external services in Preferences
  theme: 'dark',
  customSnip: 'Alt+Shift+A' // single LexiLenz-owned capture shortcut
};

const PAGE_SCRIPT_FILES = ['vendor/spell/typo.js', 'content/spellassist.js', 'content/content.js'];

const SEARCH_URLS = {
  google:    q => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  bing:      q => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  duckduckgo:q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  youtube:   q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  wikipedia: q => `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`
};

/* ----------------------------- settings ---------------------------------- */

/* Keep credentials out of sync storage and inaccessible to content scripts. */
const privateStorageReady = (async () => {
  try {
    if (chrome.storage.local.setAccessLevel) {
      await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    }
  } catch { /* Older Chrome builds may not expose this method. */ }
})();

async function getSettings() {
  await privateStorageReady;
  let s = {};
  try { s = await chrome.storage.sync.get(DEFAULTS); }
  catch { s = await chrome.storage.local.get(DEFAULTS); }

  // Migrate a key saved by older versions in chrome.storage.sync.
  let localSecret = await chrome.storage.local.get({ ocrSpaceKey: '' });
  if (!localSecret.ocrSpaceKey) {
    try {
      const legacy = await chrome.storage.sync.get('ocrSpaceKey');
      if (legacy.ocrSpaceKey) {
        localSecret.ocrSpaceKey = String(legacy.ocrSpaceKey).slice(0, 256);
        await chrome.storage.local.set({ ocrSpaceKey: localSecret.ocrSpaceKey });
        await chrome.storage.sync.remove('ocrSpaceKey');
      }
    } catch { /* No legacy key or sync storage unavailable. */ }
  }

  const merged = { ...DEFAULTS, ...s, ocrSpaceKey: localSecret.ocrSpaceKey || '' };
  // One-time 1.1 migration: the 1.0 default was local-only PP-OCR. The chosen
  // architecture is offline-first with OCR.space fallback, so move that legacy
  // default to Auto while preserving an already selected cloud mode.
  const migration = await chrome.storage.local.get({ pixlenzMultilingualEngineMigrated: false });
  if (!migration.pixlenzMultilingualEngineMigrated) {
    if (merged.engine === 'ppocr') {
      merged.engine = 'auto';
      try { await chrome.storage.sync.set({ engine: 'auto' }); } catch { await chrome.storage.local.set({ engine: 'auto' }); }
    }
    await chrome.storage.local.set({ pixlenzMultilingualEngineMigrated: true });
  }
  // 1.1.2 migration: make automatic language detection the default for users
  // whose previous selection required cloud OCR because no verified local pack
  // existed (for example Malayalam). Explicit selections with offline packs stay.
  const languageMigration = await chrome.storage.local.get({ pixlenzAutoLanguageDefaultMigrated: false });
  if (!languageMigration.pixlenzAutoLanguageDefaultMigrated) {
    const onlineOnly = new Set(['as','bn','brx','doi','gu','kn','ks','ml','mni','or','pa','sat']);
    if (onlineOnly.has(merged.ocrLanguage)) {
      merged.ocrLanguage = 'auto';
      try { await chrome.storage.sync.set({ ocrLanguage: 'auto' }); }
      catch { await chrome.storage.local.set({ ocrLanguage: 'auto' }); }
    }
    await chrome.storage.local.set({ pixlenzAutoLanguageDefaultMigrated: true });
  }
  // 1.1.10: unify capture hotkey as one LexiLenz-owned shortcut. Older builds
  // exposed this as a separate optional in-page shortcut; promote it to the
  // single shortcut row while keeping any user-customized value.
  const shortcutMigration = await chrome.storage.local.get({ pixlenzUnifiedShortcutMigrated: false });
  if (!shortcutMigration.pixlenzUnifiedShortcutMigrated) {
    if (!String(merged.customSnip || '').trim()) {
      merged.customSnip = 'Alt+Shift+S';
      try { await chrome.storage.sync.set({ customSnip: merged.customSnip }); }
      catch { await chrome.storage.local.set({ customSnip: merged.customSnip }); }
    }
    await chrome.storage.local.set({ pixlenzUnifiedShortcutMigrated: true });
  }
  // LexiLenz 1.0 shortcut adjustment: move the previous default S to A while
  // preserving any shortcut the user deliberately customized.
  const shortcutAMigration = await chrome.storage.local.get({ pixlenzShortcutAltShiftAMigrated: false });
  if (!shortcutAMigration.pixlenzShortcutAltShiftAMigrated) {
    if (!String(merged.customSnip || '').trim() || merged.customSnip === 'Alt+Shift+S') {
      merged.customSnip = 'Alt+Shift+A';
      try { await chrome.storage.sync.set({ customSnip: merged.customSnip }); }
      catch { await chrome.storage.local.set({ customSnip: merged.customSnip }); }
    }
    await chrome.storage.local.set({ pixlenzShortcutAltShiftAMigrated: true });
  }
  // Migrate pre-PP-OCR settings (Tesseract engine no longer exists).
  if (merged.engine === 'offline' || merged.engine === undefined) merged.engine = 'auto';
  return merged;
}

async function saveSettings(patch) {
  await privateStorageReady;
  const clean = {};
  for (const k of Object.keys(DEFAULTS)) if (k in patch) clean[k] = patch[k];

  if (Object.prototype.hasOwnProperty.call(patch, 'ocrSpaceKey')) {
    await chrome.storage.local.set({ ocrSpaceKey: String(patch.ocrSpaceKey || '').trim().slice(0, 256) });
  }
  if (Object.keys(clean).length) {
    try { await chrome.storage.sync.set(clean); }
    catch { await chrome.storage.local.set(clean); }
  }
}

function isPopupSender(sender) {
  return !!(sender && sender.url === chrome.runtime.getURL('popup/popup.html'));
}

/* ----------------------------- helpers ----------------------------------- */

function notify(title, message) {
  try {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: title || 'LexiLenz',
      message: (message || '').slice(0, 400)
    });
  } catch { /* notifications may be unavailable */ }
}

async function injectContent(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPT_FILES });
}

async function tabsSend(tabId, message) {
  try { return await chrome.tabs.sendMessage(tabId, message); }
  catch { return null; }
}

async function openSearch(query, engine) {
  const key = SEARCH_URLS[engine] ? engine : 'google';
  const url = SEARCH_URLS[key](query || '');
  if (url) await chrome.tabs.create({ url });
}

/* Fetch a right-clicked image and normalize it for predictable OCR input.
   Sites commonly serve WebP/AVIF or very large optimized variants. OCR.space
   accepts standard JPEG/PNG more consistently, so decode and re-encode through
   OffscreenCanvas, downscaling only oversized images. */
async function urlToDataUrl(url) {
  const r = await fetch(url, { credentials: 'omit' });
  if (!r.ok) throw new Error(`image fetch failed (HTTP ${r.status})`);
  const blob = await r.blob();
  if (!blob.type || !blob.type.startsWith('image/')) {
    throw new Error(`The image URL returned ${blob.type || 'non-image content'}. Using the visible-image crop instead.`);
  }

  // Do not silently pass an undecodable original blob to OCR. If this decode
  // fails (e.g. a protected/optimized AVIF/WebP response), imageMenuOcr will
  // fall back to a screenshot crop of the image actually displayed in the tab.
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (e) {
    throw new Error(`Could not decode the source image (${blob.type}). Using the visible-image crop instead.`);
  }

  const maxDimension = 3000;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    bitmap.close();
    throw new Error('Image canvas unavailable. Using the visible-image crop instead.');
  }
  // Flatten transparent image pixels onto white for OCR engines.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const ocrBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.93 });
  const type = ocrBlob.type && ocrBlob.type.startsWith('image/') ? ocrBlob.type : 'image/jpeg';
  const buf = new Uint8Array(await ocrBlob.arrayBuffer());
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < buf.length; i += CH) {
    bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
  }
  return `data:${type};base64,${btoa(bin)}`;
}

/* ------------------------- offscreen OCR document ------------------------ */

async function hasOffscreen() {
  if (!chrome.runtime.getContexts) return false;
  const ctxs = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return ctxs.length > 0;
}

// Serialize offscreen creation. Multiple context-menu OCR requests can arrive
// together; without this lock, each may observe no document and race to create
// one, producing Chrome's "Only a single offscreen document may be created".
let offscreenCreationPromise = null;

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  if (offscreenCreationPromise) {
    await offscreenCreationPromise;
    return;
  }

  offscreenCreationPromise = (async () => {
    // Re-check after acquiring the shared promise in case another call finished
    // creation between the first context check and this point.
    if (await hasOffscreen()) return;
    try {
      await chrome.offscreen.createDocument({
        url: 'offscreen/offscreen.html',
        reasons: ['DOM_PARSER'],
        justification: 'Runs the offline PP-OCR engine (ONNX WASM) outside the service worker.'
      });
    } catch (e) {
      // Chrome can report a single-document conflict if the context became
      // visible while creation was in flight. Treat it as success only when the
      // document is actually present; otherwise surface the original failure.
      if (await hasOffscreen()) return;
      const message = String(e && e.message || e);
      if (/already exists|only a single offscreen document may be created/i.test(message)) {
        if (await hasOffscreen()) return;
      }
      throw e;
    }
  })();

  try {
    await offscreenCreationPromise;
  } finally {
    offscreenCreationPromise = null;
  }
}

/* Pending OCR requests awaiting the offscreen document result. */
const pendingOCR = new Map();

function askOffscreen(payload, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
    pendingOCR.set(id, { resolve, reject });
    chrome.runtime.sendMessage({ type: 'OCR_RUN', requestId: id, ...payload }).catch(() => {});
    setTimeout(() => {
      if (pendingOCR.has(id)) {
        pendingOCR.delete(id);
        reject(new Error('OCR timed out. Try a smaller selection or another engine.'));
      }
    }, timeoutMs);
  });
}

/* ------------------------------ OCR engines ------------------------------ */

async function ppocrOffline(image, tabId, ocrLanguage = 'auto') {
  await ensureOffscreen();
  const res = await askOffscreen({ image, tabId, ocrLanguage });
  if (res.error) throw new Error(res.error);
  return { text: res.text || '', confidence: Number.isFinite(res.confidence) ? res.confidence : 0 };
}

async function ocrSpace(image, s, language = 'auto') {
  if (!s.ocrSpaceKey) {
    throw new Error('OCR.space selected but no API key set. Open the LexiLenz popup to add a free key.');
  }
  const fd = new FormData();
  fd.append('base64Image', image);
  // Engine 3 supports 200+ languages. Use an explicit supported code when the
  // user selected a known language; retain auto-detection for mixed/unknown text.
  fd.append('language', language || 'auto');
  fd.append('OCREngine', '3');
  fd.append('scale', 'true');
  fd.append('isTable', 'false');
  const r = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    headers: { apikey: s.ocrSpaceKey },
    body: fd
  });
  const j = await r.json().catch(() => ({
    IsErroredOnProcessing: true, ErrorMessage: ['HTTP ' + r.status]
  }));
  if (j.IsErroredOnProcessing) {
    const msg = Array.isArray(j.ErrorMessage) ? j.ErrorMessage.join(' | ') : (j.ErrorMessage || ('HTTP ' + r.status));
    throw new Error('OCR.space: ' + msg);
  }
  return (j.ParsedResults || []).map(p => p.ParsedText || '').join('\n').trim();
}

const ONLINE_ONLY_SCRIPT_LANGUAGES = new Set(['as','bn','brx','doi','gu','kn','ks','ml','mni','or','pa','sat']);

const SCRIPT_PATTERNS = [
  ['Malayalam', /[\u0D00-\u0D7F]/u],
  ['Tamil', /[\u0B80-\u0BFF]/u],
  ['Telugu', /[\u0C00-\u0C7F]/u],
  ['Kannada', /[\u0C80-\u0CFF]/u],
  ['Gujarati', /[\u0A80-\u0AFF]/u],
  ['Gurmukhi (Punjabi)', /[\u0A00-\u0A7F]/u],
  ['Odia', /[\u0B00-\u0B7F]/u],
  ['Bengali–Assamese', /[\u0980-\u09FF]/u],
  ['Devanagari', /[\u0900-\u097F]/u],
  ['Meitei Mayek', /[\uABC0-\uABFF]/u],
  ['Ol Chiki', /[\u1C50-\u1C7F]/u],
  ['Arabic', /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/u],
  ['Hebrew', /[\u0590-\u05FF]/u],
  ['Thai', /[\u0E00-\u0E7F]/u],
  ['Hangul', /[\uAC00-\uD7AF\u1100-\u11FF]/u],
  ['Hiragana / Katakana', /[\u3040-\u30FF]/u],
  ['Han', /[\u3400-\u4DBF\u4E00-\u9FFF]/u],
  ['Cyrillic', /[\u0400-\u052F]/u],
  ['Greek', /[\u0370-\u03FF]/u],
  ['Latin', /[A-Za-z\u00C0-\u024F]/u]
];

function detectTextScript(text) {
  const value = String(text || '');
  const letters = Array.from(value).filter(ch => /\p{L}/u.test(ch));
  if (!letters.length) return '';
  // Han mixed with kana is a strong Japanese signal; Han alone is ambiguous.
  const hasHan = /[\u3400-\u4DBF\u4E00-\u9FFF]/u.test(value);
  const hasKana = /[\u3040-\u30FF]/u.test(value);
  if (hasHan && hasKana) return 'Japanese (Han + Kana)';
  const counts = SCRIPT_PATTERNS.map(([name, re]) => ({ name, count: letters.filter(ch => re.test(ch)).length }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count ? counts[0].name : '';
}

function describeDetectedLanguage(text) {
  const script = detectTextScript(text);
  if (!script) return '';
  const labels = {
    'Malayalam': 'Detected: Malayalam', 'Tamil': 'Detected: Tamil', 'Telugu': 'Detected: Telugu', 'Kannada': 'Detected: Kannada',
    'Gujarati': 'Detected: Gujarati', 'Gurmukhi (Punjabi)': 'Detected: Punjabi', 'Odia': 'Detected: Odia',
    'Meitei Mayek': 'Detected: Manipuri (Meitei)', 'Ol Chiki': 'Detected: Santali', 'Thai': 'Detected: Thai',
    'Hangul': 'Detected: Korean', 'Hiragana / Katakana': 'Detected: Japanese', 'Japanese (Han + Kana)': 'Detected: Japanese', 'Greek': 'Detected: Greek',
    'Hebrew': 'Detected: Hebrew', 'Latin': 'Latin script · language pending', 'Cyrillic': 'Cyrillic script · language uncertain',
    'Bengali–Assamese': 'Bengali–Assamese script · language uncertain',
    'Devanagari': 'Devanagari script · Hindi / Marathi / Nepali / Sanskrit',
    'Arabic': 'Arabic script · Arabic / Urdu / Sindhi / Persian',
    'Han': 'Han characters · Chinese / Japanese'
  };
  return labels[script] || `Detected: ${script}`;
}

function hasExpectedScript(text, language) {
  const checks = {
    ml: /[\u0D00-\u0D7F]/u, ta: /[\u0B80-\u0BFF]/u, te: /[\u0C00-\u0C7F]/u,
    kn: /[\u0C80-\u0CFF]/u, gu: /[\u0A80-\u0AFF]/u, pa: /[\u0A00-\u0A7F]/u,
    or: /[\u0B00-\u0B7F]/u, bn: /[\u0980-\u09FF]/u, as: /[\u0980-\u09FF]/u,
    hi: /[\u0900-\u097F]/u, mr: /[\u0900-\u097F]/u, ne: /[\u0900-\u097F]/u,
    sa: /[\u0900-\u097F]/u, ar: /[\u0600-\u06FF]/u, ur: /[\u0600-\u06FF]/u,
    sd: /[\u0600-\u06FF]/u, fa: /[\u0600-\u06FF]/u
  };
  return !checks[language] || checks[language].test(String(text || ''));
}

// OCR.space Engine 3 performs its own language detection. Its language-code
// parameters are legacy/fallback hints, so use `auto` for multilingual input.
async function ocrSpaceForSelectedLanguage(image, settings) {
  const language = settings.ocrLanguage || 'auto';
  const result = await ocrSpace(image, settings, 'auto');
  if (language !== 'auto' && result.trim() && !hasExpectedScript(result, language)) {
    throw new Error(`OCR.space did not return recognizable ${language} script text. Try a tighter crop or a clearer image.`);
  }
  return result;
}

function offlineAutoResultIsConfident(text, confidence) {
  const value = String(text || '').trim();
  if (!value || value.length < 4 || !Number.isFinite(confidence) || confidence < 0.90) return false;
  // The built-in recognizer is verified primarily for Latin, Han and Kana.
  // Other scripts must be routed to Engine 3 auto-detection, not shown as noise.
  const script = detectTextScript(value);
  if (!['Latin', 'Han', 'Hiragana / Katakana'].includes(script)) return false;
  const letters = Array.from(value).filter(ch => /\p{L}/u.test(ch));
  const pattern = SCRIPT_PATTERNS.find(([name]) => name === script)?.[1];
  const share = pattern && letters.length ? letters.filter(ch => pattern.test(ch)).length / letters.length : 0;
  return share >= 0.72;
}

async function runOCR(image, tabId) {
  const t0 = Date.now();
  const s = await getSettings();
  let text = '', engine = '', offlineErr = null, confidence = null, warning = '';
  const language = s.ocrLanguage || 'auto';
  const requiresOnline = ONLINE_ONLY_SCRIPT_LANGUAGES.has(language);

  if (s.engine === 'ocrspace') {
    if (!s.onlineServices) throw new Error('Enable Online services in LexiLenz settings before sending an image to OCR.space.');
    text = await ocrSpaceForSelectedLanguage(image, s);
    engine = 'OCR.space Engine 3 · auto-detected';
  } else if (requiresOnline) {
    if (!s.onlineServices || !s.ocrSpaceKey) {
      throw new Error(`${language.toUpperCase()} has no verified offline pack in this LexiLenz build. Enable Online services and configure your OCR.space API key for automatic language recognition.`);
    }
    text = await ocrSpaceForSelectedLanguage(image, s);
    engine = 'OCR.space Engine 3 · auto-detected';
  } else {
    let local = { text: '', confidence: 0 };
    try {
      local = await ppocrOffline(image, tabId, language);
      text = local.text;
      confidence = local.confidence;
      if (text.trim()) engine = language === 'auto' ? 'PP-OCR · offline' : 'PP-OCR multilingual · offline';
    } catch (e) { offlineErr = e; }

    // True language auto-detection is not provided by the bundled recognizer.
    // Keep offline-first for clear, high-confidence built-in scripts; route
    // uncertain/unrecognized scripts to OCR.space Engine 3 with language=auto.
    const shouldAutoDetectOnline = language === 'auto' && !offlineAutoResultIsConfident(text, confidence);
    const selectedPackIsUncertain = language !== 'auto' && text.trim() && confidence < 0.75;
    const shouldFallbackOnline = (!text.trim() || shouldAutoDetectOnline || selectedPackIsUncertain) && s.engine === 'auto' && s.onlineServices && s.ocrSpaceKey;
    if (shouldFallbackOnline) {
      try {
        const cloudText = await ocrSpace(image, s, 'auto');
        if (cloudText.trim()) {
          text = cloudText;
          confidence = null;
          engine = 'OCR.space Engine 3 · language auto-detected';
        } else if (!text.trim()) {
          throw new Error('OCR.space did not detect readable text in this image.');
        }
      } catch (e) {
        if (!text.trim()) offlineErr = offlineErr ? new Error(`${offlineErr.message || offlineErr}; online auto-detection: ${e.message || e}`) : e;
        else warning = `Automatic language detection could not reach OCR.space. Showing the local OCR result, which may be inaccurate. ${e.message || e}`;
      }
    }

    if (!text.trim() && offlineErr) {
      if (s.engine === 'auto' && (!s.onlineServices || !s.ocrSpaceKey)) {
        throw new Error(`${offlineErr.message || offlineErr} For scripts without an installed offline pack, enable Online services and configure OCR.space, or install the relevant offline pack in Language Manager.`);
      }
      throw offlineErr;
    }
    if (language === 'auto' && text.trim() && engine.startsWith('PP-OCR') && !offlineAutoResultIsConfident(text, confidence)) {
      warning = 'The offline result may be inaccurate. Enable Online services and configure OCR.space to auto-detect other languages and scripts.';
    }
  }

  return { text, engine: engine || 'OCR (no text detected)', confidence, detectedScript: detectTextScript(text), detectedLanguage: describeDetectedLanguage(text), warning, ms: Date.now() - t0 };
}

/* ------------------------------ translation ------------------------------ */

function guessSourceLanguage(text) {
  const q = String(text || '');
  const tests = [
    [/[\u3040-\u30ff]/u, 'ja'], [/[\uac00-\ud7af\u1100-\u11ff]/u, 'ko'],
    [/[\u4e00-\u9fff]/u, 'zh-CN'], [/[\u0600-\u06ff]/u, 'ar'],
    [/[\u0590-\u05ff]/u, 'he'], [/[\u0370-\u03ff]/u, 'el'],
    [/[\u0900-\u097f]/u, 'hi'], [/[\u0980-\u09ff]/u, 'bn'],
    [/[\u0a00-\u0a7f]/u, 'pa'], [/[\u0a80-\u0aff]/u, 'gu'],
    [/[\u0b80-\u0bff]/u, 'ta'], [/[\u0c00-\u0c7f]/u, 'te'],
    [/[\u0c80-\u0cff]/u, 'kn'], [/[\u0d00-\u0d7f]/u, 'ml'],
    [/[\u0b00-\u0b7f]/u, 'or'], [/[\uABC0-\uABFF]/u, 'mni'], [/[\u1C50-\u1C7F]/u, 'sat'],
    [/[\u0d80-\u0dff]/u, 'si'], [/[\u0e00-\u0e7f]/u, 'th'],
    [/[\u0e80-\u0eff]/u, 'lo'], [/[\u0400-\u04ff]/u, 'ru']
  ];
  for (const [re, code] of tests) if (re.test(q)) return code;
  // Latin-script selection fallback: English is the most useful neutral fallback
  // for the common English-to-local-language workflow. Google remains the primary
  // detector, so this is used only when both Google endpoints are unavailable.
  if (/[A-Za-z]/.test(q)) return 'en';
  return '';
}

function decodeGoogleTranslate(payload, fallbackSource) {
  if (!Array.isArray(payload)) return null;
  const detected = typeof payload[2] === 'string' ? payload[2] : fallbackSource;
  const pieces = Array.isArray(payload[0])
    ? payload[0].map(part => Array.isArray(part) ? (part[0] || '') : '').filter(Boolean)
    : [];
  const text = pieces.join('');
  return text ? { text, detected } : null;
}

async function fetchJsonWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function truncateUtf8(text, maxBytes) {
  const enc = new TextEncoder();
  let out = '';
  for (const ch of String(text || '')) {
    if (enc.encode(out + ch).length > maxBytes) break;
    out += ch;
  }
  return out;
}

const TRANSLATE_TIMEOUT_MS = 8000;
const TRANSLATE_BACKUP_DELAY_MS = 1500;

/* Primary Google endpoint (translate.googleapis.com, allowed by the manifest CSP). */
async function googleGtxTranslate(q, from, to) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(q)}`;
  const payload = await fetchJsonWithTimeout(url, TRANSLATE_TIMEOUT_MS);
  const parsed = decodeGoogleTranslate(payload, from === 'auto' ? '' : from);
  if (!parsed || !parsed.text) {
    const err = new Error('Google Translate returned no translation');
    if (typeof payload?.[2] === 'string') err.detected = payload[2];
    throw err;
  }
  return parsed;
}

/* Alternate Google endpoint (clients5.google.com). */
async function googleAltTranslate(q, from, to) {
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&q=${encodeURIComponent(q)}`;
  const payload = await fetchJsonWithTimeout(url, TRANSLATE_TIMEOUT_MS);
  let out = '', source = '';
  if (Array.isArray(payload)) {
    if (Array.isArray(payload[0]) && Array.isArray(payload[0][0])) {
      out = payload[0].map(part => (part && part[0]) || '').join('');
      source = (payload[0][0] && payload[0][0][1]) || '';
    } else if (Array.isArray(payload[0]) && typeof payload[0][0] === 'string') {
      out = payload[0][0]; source = payload[0][1] || '';
    } else if (typeof payload[0] === 'string') {
      out = payload[0]; source = payload[1] || '';
    }
  }
  if (!out) throw new Error('Google alternate endpoint returned no translation');
  return { text: out, detected: typeof source === 'string' ? source : '' };
}

/* Run `primary`; if it fails or is still pending after `delayMs`, also start
 * `backup`. Resolves with the first success, rejects with every error. */
function hedgedRequest(primary, backup, delayMs) {
  return new Promise((resolve, reject) => {
    const errors = [];
    let pending = 1, backupStarted = false, settled = false;
    const succeed = value => { if (settled) return; settled = true; clearTimeout(timer); resolve(value); };
    const fail = err => {
      errors.push(err);
      if (!backupStarted) startBackup();
      if (--pending === 0 && !settled) { settled = true; clearTimeout(timer); reject(errors); }
    };
    function startBackup() {
      if (backupStarted || settled) return;
      backupStarted = true;
      pending++;
      Promise.resolve().then(backup).then(succeed, fail);
    }
    const timer = setTimeout(startBackup, delayMs);
    Promise.resolve().then(primary).then(succeed, fail);
  });
}

async function doTranslate({ text, from = 'auto', to = 'en' }) {
  const errors = [];
  const q = String(text || '').trim().slice(0, 4500);
  if (!q) return { ok: false, error: 'Nothing to translate' };
  if (!to || to === 'auto') return { ok: false, error: 'Choose a target language in LexiLenz settings.' };
  from = from || 'auto';

  let detected = from !== 'auto' ? from : '';
  // Google first. If the main endpoint is slow or fails, the alternate one
  // starts too and whichever answers first wins, so a stalled request no
  // longer leaves the selection popup on "Translating…".
  try {
    const parsed = await hedgedRequest(
      () => googleGtxTranslate(q, from, to),
      () => googleAltTranslate(q, from, to),
      TRANSLATE_BACKUP_DELAY_MS
    );
    detected = parsed.detected || detected;
    if (detected && detected === to) return { ok: true, text: q, detected, note: 'Text is already in the target language.' };
    return { ok: true, text: parsed.text, detected };
  } catch (errs) {
    for (const e of [].concat(errs)) {
      if (e && e.detected && !detected) detected = e.detected;
      const label = /alternate/i.test(String(e && e.message)) ? 'Google alternate' : 'Google Translate';
      const message = String((e && e.message) || e);
      errors.push(/^Google/.test(message) ? message : `${label}: ${message}`);
    }
  }

  // MyMemory requires a concrete language pair. Prefer Google's detected source;
  // when Google is unreachable, use conservative Unicode-script detection.
  const src = detected || ((from && from !== 'auto') ? from : guessSourceLanguage(q));
  if (src && src !== to) {
    try {
      const safeText = truncateUtf8(q, 500);
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(safeText)}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(to)}&mt=1`;
      const payload = await fetchJsonWithTimeout(url, TRANSLATE_TIMEOUT_MS);
      const status = Number(payload && payload.responseStatus);
      const result = payload && payload.responseData && payload.responseData.translatedText;
      const valid = status === 200 && typeof result === 'string' && result.trim() &&
        !/myMemory\s+(?:warning|error)|quota exceeded|invalid language pair/i.test(result);
      if (valid) return { ok: true, text: result, detected: src, note: 'via MyMemory' };
      errors.push('MyMemory: ' + String((payload && payload.responseDetails) || ('response status ' + status)));
    } catch (e) { errors.push('MyMemory: ' + (e && e.message || e)); }
  } else if (src === to) {
    return { ok: true, text: q, detected: src, note: 'Text is already in the target language.' };
  } else {
    errors.push('Could not determine the source language for the fallback translator');
  }

  return { ok: false, error: 'Translation unavailable. Check your internet connection and try again. (' + errors.slice(0, 3).join(' · ') + ')' };
}

/* ------------------------------- dictionary ------------------------------ */

async function doMeaning({ word, sourceLang = 'auto', targetLang = 'en' }) {
  const w = (word || '').trim().replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
  if (!w || /\s/u.test(w)) return { ok: false, error: 'Select one word to look up its meaning.' };
  const to = targetLang || 'en';
  const requestedSource = sourceLang && sourceLang !== 'auto' ? sourceLang : 'auto';

  // First ask the multilingual dictionary endpoint to identify the word's
  // actual source language and return definitions/glosses in the chosen target.
  let detectedSource = requestedSource;
  let translated = null;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(requestedSource)}&tl=${encodeURIComponent(to)}&dt=bd&dt=t&q=${encodeURIComponent(w)}`;
    const payload = await fetchJsonWithTimeout(url, 12000);
    translated = decodeGoogleTranslate(payload, requestedSource);
    if (translated && translated.detected) detectedSource = translated.detected;
    const simple = [];
    const groups = Array.isArray(payload && payload[1]) ? payload[1] : [];
    for (const group of groups) {
      if (!Array.isArray(group)) continue;
      const pos = String(group[0] || 'Meaning');
      const candidates = Array.isArray(group[2]) ? group[2] : (Array.isArray(group[1]) ? group[1] : []);
      for (const candidate of candidates) {
        const def = typeof candidate === 'string' ? candidate : (candidate && (candidate.text || candidate.value));
        if (def && !simple.some(x => x.def === def)) simple.push({ pos, def: String(def) });
      }
    }
    if (simple.length) return { ok: true, simple: simple.slice(0, 8), alreadyTranslated: true, sourceLang: detectedSource, targetLang: to };
  } catch { /* continue to language-specific fallbacks */ }

  // dictionaryapi.dev is English-only. Use it only if automatic detection says
  // the selected word is English, never for Malayalam, Arabic, Hindi, etc.
  // Fetch fuller definitions before falling back to a one-word translated gloss.
  if (detectedSource === 'en' || requestedSource === 'en') {
    try {
      const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`);
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j) && j[0]) return { ok: true, entry: j[0], sourceLang: 'en', targetLang: to };
      }
    } catch { /* use translation fallback */ }
  }

  // If automatic translation already produced a target-language equivalent,
  // use it as a concise multilingual meaning when no detailed entry exists.
  if (translated && translated.text && translated.text.trim() &&
      translated.text.trim().toLocaleLowerCase() !== w.toLocaleLowerCase()) {
    return { ok: true, simple: [{ pos: 'Meaning / translation', def: translated.text }], alreadyTranslated: true, sourceLang: detectedSource, targetLang: to };
  }

  // General translation fallback provides a target-language gloss when the
  // dictionary provider has no entry for the selected source word.
  try {
    const gloss = await doTranslate({ text: w, from: detectedSource || requestedSource, to });
    if (gloss && gloss.ok && gloss.text && gloss.text.trim() &&
        gloss.text.trim().toLocaleLowerCase() !== w.toLocaleLowerCase()) {
      return { ok: true, simple: [{ pos: 'Meaning / translation', def: gloss.text }], alreadyTranslated: true, sourceLang: gloss.detected || detectedSource, targetLang: to };
    }
  } catch { /* report a useful error */ }

  return { ok: false, error: `No meaning could be found for “${w}” in the selected language. Try another target language or use Translate.` };
}

/* ---------------------------- hotkey handling ---------------------------- */

async function triggerOcr(action, requestedTabId = null) {
  try {
    let tab;
    if (Number.isInteger(requestedTabId)) tab = await chrome.tabs.get(requestedTabId);
    else [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !Number.isInteger(tab.id)) return;
    if (!/^https?:|^file:/i.test(tab.url || '')) {
      throw new Error('LexiLenz cannot run on browser pages like chrome:// or the Chrome Web Store.');
    }
    const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    await injectContent(tab.id);
    const mode = action === 'full' ? 'full' : (action === 'translate' ? 'translate' : 'snip');
    await tabsSend(tab.id, { type: 'WEBOCR_START', image, mode });
  } catch (e) {
    notify('LexiLenz', (e && e.message) || String(e));
  }
}

/* ----------------------------- context menus ----------------------------- */

chrome.runtime.onInstalled.addListener(() => {
  getSettings().catch(() => {});
  chrome.storage.local.remove('history').catch(() => {});   // history feature removed
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'webocr-image', title: 'LexiLenz: read text in this image', contexts: ['image'] });
    chrome.contextMenus.create({ id: 'webocr-sel-translate', title: 'LexiLenz: translate selected text', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'webocr-sel-search', title: 'LexiLenz: search "%s"', contexts: ['selection'] });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'webocr-sel-search' && info.selectionText) {
      const { searchEngine } = await getSettings();
      await openSearch(info.selectionText, searchEngine);
      return;
    }
    if (info.menuItemId === 'webocr-sel-translate' && info.selectionText && tab && Number.isInteger(tab.id)) {
      const frameId = Number.isInteger(info.frameId) ? info.frameId : 0;
      try { await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId] }, files: PAGE_SCRIPT_FILES }); } catch { /* already injected or restricted frame */ }
      try {
        await chrome.tabs.sendMessage(tab.id, { type: 'WEBOCR_TRANSLATE_SELECTION', text: String(info.selectionText).slice(0, 1000) }, { frameId });
      } catch { notify('LexiLenz', 'Could not reach this page. Reload it and try again.'); }
      return;
    }
    if (info.menuItemId === 'webocr-image' && tab && tab.id) {
      await imageMenuOcr(tab, info);
    }
  } catch (e) {
    notify('LexiLenz', (e && e.message) || String(e));
  }
});

/* Right-click "read text in this image":
   1. Try to fetch the original image file (best quality).
   2. Fallback: screenshot + auto-crop to the element's on-screen rectangle.   */
async function imageMenuOcr(tab, info) {
  const src = info.srcUrl || info.linkUrl || '';
  if (/^https?:/i.test(src)) {
    try {
      const dataUrl = await urlToDataUrl(src);
      await injectContent(tab.id);
      await tabsSend(tab.id, { type: 'WEBOCR_SHOW_RUN', image: dataUrl });
      return;
    } catch { /* fall through to screenshot path */ }
  }
  const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  await injectContent(tab.id);
  let rect = null;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [src],
      func: (srcUrl) => {
        const cands = [...document.images, ...document.querySelectorAll('video')];
        const key = (value, ignoreQuery = false) => {
          try {
            const u = new URL(value, location.href);
            u.hash = '';
            if (ignoreQuery) u.search = '';
            return u.origin + u.pathname + u.search;
          } catch { return String(value || ''); }
        };
        const exactKey = key(srcUrl);
        let el = cands.find(x => key(x.currentSrc || x.src || '') === exactKey);
        if (!el) {
          // CDN image URLs may be rewritten with optimization/query parameters.
          // Match the same origin+path, preferring the largest visible instance.
          const pathKey = key(srcUrl, true);
          el = cands.filter(x => key(x.currentSrc || x.src || '', true) === pathKey)
            .map(x => ({ x, r: x.getBoundingClientRect() }))
            .filter(v => v.r.width >= 10 && v.r.height >= 10 && v.r.bottom > 0 && v.r.right > 0 && v.r.top < innerHeight && v.r.left < innerWidth)
            .sort((a, b) => (b.r.width * b.r.height) - (a.r.width * a.r.height))[0]?.x;
        }
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const left = Math.max(0, r.left), top = Math.max(0, r.top);
        const right = Math.min(innerWidth, r.right), bottom = Math.min(innerHeight, r.bottom);
        if (right - left < 10 || bottom - top < 10) return null;
        // content/content.js cropAndRun expects x/y/w/h in CSS pixels.
        return { x: left, y: top, w: right - left, h: bottom - top };
      }
    });
    rect = (results && results[0] && results[0].result) || null;
  } catch { /* fall through */ }
  await tabsSend(tab.id, {
    type: 'WEBOCR_START',
    image,
    mode: rect ? 'element' : 'snip',
    rect
  });
}

/* ------------------------------ message router --------------------------- */

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  switch (msg.type) {
    case 'OCR_RUN':          // from offscreen document: wait, handled there
      return false;

    case 'OCR_RESULT': {     // from offscreen document: resolve pending OCR
      const p = pendingOCR.get(msg.requestId);
      if (p) {
        pendingOCR.delete(msg.requestId);
        p.resolve({ text: msg.text, confidence: msg.confidence, error: msg.error });
      }
      return false;
    }

    case 'OCR_PROGRESS': {   // offscreen -> forward to the requesting tab
      if (Number.isInteger(msg.tabId)) {
        tabsSend(msg.tabId, { type: 'WEBOCR_PROGRESS', status: msg.status, progress: msg.progress });
      }
      return false;
    }

    case 'WEBOCR_DOWNLOAD_MODEL': {
      (async () => {
        try {
          if (!isPopupSender(sender)) throw new Error('Language packs can only be downloaded from LexiLenz settings.');
          await ensureOffscreen();
          const result = await chrome.runtime.sendMessage({ type: 'MODEL_PACK_DOWNLOAD', modelKey: msg.modelKey, forceUpdate: !!msg.forceUpdate });
          if (!result || !result.ok) throw new Error(result?.error || 'Language pack download failed.');
          sendResponse(result);
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_MODEL_STATUS': {
      (async () => {
        try {
          if (!isPopupSender(sender)) throw new Error('Unavailable.');
          await ensureOffscreen();
          const result = await chrome.runtime.sendMessage({ type: 'MODEL_PACK_STATUS', modelKey: msg.modelKey });
          sendResponse(result || { ok: false });
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_MODEL_LIST': {
      (async () => {
        try {
          if (!isPopupSender(sender)) throw new Error('Unavailable.');
          await ensureOffscreen();
          const result = await chrome.runtime.sendMessage({ type: 'MODEL_PACK_LIST' });
          sendResponse(result || { ok: false });
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_MODEL_DELETE': {
      (async () => {
        try {
          if (!isPopupSender(sender)) throw new Error('Unavailable.');
          await ensureOffscreen();
          const result = await chrome.runtime.sendMessage({ type: 'MODEL_PACK_DELETE', modelKey: msg.modelKey });
          sendResponse(result || { ok: false });
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_MODEL_INVALIDATE': {
      (async () => {
        try {
          if (!isPopupSender(sender)) throw new Error('Unavailable.');
          await ensureOffscreen();
          const result = await chrome.runtime.sendMessage({ type: 'MODEL_PACK_INVALIDATE', modelKey: msg.modelKey });
          sendResponse(result || { ok: false });
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_RUN': {
      (async () => {
        try {
          const out = await runOCR(msg.image, sender && sender.tab && sender.tab.id);
          sendResponse({ ok: true, text: out.text, engine: out.engine, ms: out.ms, confidence: out.confidence, detectedScript: out.detectedScript, detectedLanguage: out.detectedLanguage, warning: out.warning });
        } catch (e) {
          sendResponse({ ok: false, error: (e && e.message) || String(e) });
        }
      })();
      return true;
    }

    case 'WEBOCR_COMMAND': {   // custom in-page hotkey from content/hotkeys.js
      if (sender && sender.tab && Number.isInteger(sender.tab.id) && msg.action === 'snip') {
        triggerOcr('snip', sender.tab.id);
      }
      return false;
    }

    case 'WEBOCR_TRANSLATE': {
      (async () => {
        try {
          const settings = await getSettings();
          if (!settings.onlineServices) { sendResponse({ ok: false, error: 'Online services are off. Enable them in LexiLenz settings to translate text.' }); return; }
          sendResponse(await doTranslate(msg));
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_MEANING': {
      (async () => {
        try {
          const settings = await getSettings();
          if (!settings.onlineServices) { sendResponse({ ok: false, error: 'Online services are off. Enable them in LexiLenz settings to look up word meanings.' }); return; }
          sendResponse(await doMeaning(msg));
        } catch (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); }
      })();
      return true;
    }

    case 'WEBOCR_SEARCH': {
      (async () => {
        await openSearch(msg.query, msg.engine);
        sendResponse({ ok: true });
      })();
      return true;
    }

    case 'WEBOCR_TEST_KEY': {
      (async () => {
        try {
          if (!isPopupSender(sender)) throw new Error('This action is available from the LexiLenz settings popup.');
          const s = await getSettings();
          if (!s.onlineServices) throw new Error('Enable Online services before testing OCR.space.');
          const text = await ocrSpace(msg.image, s);
          sendResponse({ ok: true, text });
        } catch (e) {
          sendResponse({ ok: false, error: (e && e.message) || String(e) });
        }
      })();
      return true;
    }

    case 'WEBOCR_GET_SETTINGS': {
      (async () => {
        const settings = await getSettings();
        // Only the extension's own settings page receives the OCR.space key.
        if (!isPopupSender(sender)) delete settings.ocrSpaceKey;
        sendResponse({ settings });
      })();
      return true;
    }

    case 'WEBOCR_SET_SETTINGS': {
      (async () => {
        if (!isPopupSender(sender)) { sendResponse({ ok: false, error: 'Settings can only be changed from the LexiLenz popup.' }); return; }
        await saveSettings(msg.patch || {});
        sendResponse({ ok: true });
      })();
      return true;
    }

  }
  return false;
});
