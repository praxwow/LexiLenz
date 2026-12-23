/* =========================================================================
 * LexiLenz — background service worker
 * Hotkey/context-menu capture, OCR routing (offline PP-OCR in the offscreen
 * document, optional OCR.space), translation, dictionary, search, settings
 * and Writing Assist word storage.
 * ========================================================================= */

const DEFAULTS = {
  engine: 'auto',            // auto = offline first, OCR.space fallback
  ocrLanguage: 'auto',
  targetLang: 'en',
  searchEngine: 'google',
  autoCopy: true,
  selTranslate: true,        // translation popup for selected page text
  onlineServices: true,
  theme: 'dark',
  customSnip: 'Alt+Shift+A',
  spellAssist: true,         // Writing assist (offline)
  spellSuggest: true,
  spellAutoCorrect: true,
  spellAutoComplete: true,
  spellLearn: true,          // learn word usage on this device
  spellLanguage: 'auto',     // auto | en-US | en-GB
  spellDisabledSites: []
};

const PAGE_SCRIPT_FILES = ['content/hotkeys.js', 'vendor/spell/typo.js', 'content/assist-engine.js', 'content/spellassist.js', 'content/content.js'];

const SEARCH_URLS = {
  google: q => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  bing: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
  duckduckgo: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  youtube: q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  wikipedia: q => `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`
};

/* ------------------------------- settings -------------------------------- */

// The OCR.space key and learned typing data stay out of reach of content scripts.
const privateStorageReady = chrome.storage.local.setAccessLevel
  ? chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {})
  : Promise.resolve();

async function getSettings() {
  await privateStorageReady;
  let s = {};
  try { s = await chrome.storage.sync.get(DEFAULTS); } catch { s = await chrome.storage.local.get(DEFAULTS); }
  const { ocrSpaceKey = '' } = await chrome.storage.local.get({ ocrSpaceKey: '' });
  return { ...DEFAULTS, ...s, ocrSpaceKey };
}

async function saveSettings(patch) {
  await privateStorageReady;
  const clean = {};
  for (const k of Object.keys(DEFAULTS)) if (k in patch) clean[k] = patch[k];
  if (Object.prototype.hasOwnProperty.call(patch, 'ocrSpaceKey')) {
    await chrome.storage.local.set({ ocrSpaceKey: String(patch.ocrSpaceKey || '').trim().slice(0, 256) });
  }
  if (Object.keys(clean).length) {
    try { await chrome.storage.sync.set(clean); } catch { await chrome.storage.local.set(clean); }
  }
}

/* One-time clean-up of values written by pre-release builds. */
async function migrateLegacy() {
  try {
    const legacy = await chrome.storage.sync.get(['ocrSpaceKey', 'engine', 'customSnip']);
    if (legacy.ocrSpaceKey) {
      const { ocrSpaceKey } = await chrome.storage.local.get({ ocrSpaceKey: '' });
      if (!ocrSpaceKey) await chrome.storage.local.set({ ocrSpaceKey: String(legacy.ocrSpaceKey).slice(0, 256) });
      await chrome.storage.sync.remove('ocrSpaceKey');
    }
    if (legacy.engine === 'offline') await chrome.storage.sync.set({ engine: 'auto' });
    if (legacy.customSnip === '') await chrome.storage.sync.remove('customSnip');
    await chrome.storage.local.remove(['history', 'pixlenzMultilingualEngineMigrated', 'pixlenzAutoLanguageDefaultMigrated',
      'pixlenzUnifiedShortcutMigrated', 'pixlenzShortcutAltShiftAMigrated']);
  } catch { /* nothing to migrate */ }
}

const isPopupSender = sender => !!(sender && sender.url && sender.url.startsWith(chrome.runtime.getURL('popup/')));

/* ------------------------- Writing Assist storage ------------------------ */

const ASSIST_KEYS = { personal: 'pixlenzSpellPersonalWords', ignored: 'pixlenzSpellIgnoredWords', learned: 'lexiLearned' };
const MAX_WORDS = 3000, MAX_LEARNED = 6000, MAX_PAIRS = 12000;
let assistState = null;
let assistSaveTimer = 0;

function cleanWords(list) {
  const out = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const w = String(raw == null ? '' : raw).trim().replace(/’/g, "'").toLowerCase();
    if (w && w.length <= 40 && /^[a-z][a-z' -]*$/.test(w)) out.add(w);
    if (out.size >= MAX_WORDS) break;
  }
  return Array.from(out);
}

function cleanCounts(obj, pattern) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    const n = Math.floor(+v);
    if (n > 0 && k.length <= 64 && pattern.test(k)) out[k] = Math.min(n, 1e6);
  }
  return out;
}

function keepTop(obj, max) {
  const entries = Object.entries(obj);
  if (entries.length <= max) return obj;
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, Math.floor(max * 0.9)));
}

const WORD_RE = /^[a-z][a-z']{0,30}$/;
const PAIR_RE = /^[a-z][a-z']{0,30} [a-z][a-z']{0,30}$/;

async function loadAssist() {
  if (assistState) return assistState;
  await privateStorageReady;
  const local = await chrome.storage.local.get({ [ASSIST_KEYS.personal]: [], [ASSIST_KEYS.ignored]: [], [ASSIST_KEYS.learned]: null });
  let personal = cleanWords(local[ASSIST_KEYS.personal]);
  let ignored = cleanWords(local[ASSIST_KEYS.ignored]);
  let dirty = false;
  // Earlier builds fell back to sync storage when content scripts could not write locally.
  try {
    const legacy = await chrome.storage.sync.get([ASSIST_KEYS.personal, ASSIST_KEYS.ignored]);
    if (legacy[ASSIST_KEYS.personal] || legacy[ASSIST_KEYS.ignored]) {
      personal = cleanWords([...personal, ...(legacy[ASSIST_KEYS.personal] || [])]);
      ignored = cleanWords([...ignored, ...(legacy[ASSIST_KEYS.ignored] || [])]);
      await chrome.storage.sync.remove([ASSIST_KEYS.personal, ASSIST_KEYS.ignored]);
      dirty = true;
    }
  } catch { /* sync unavailable */ }
  const learned = local[ASSIST_KEYS.learned] || {};
  assistState = { personal, ignored, learned: { u: cleanCounts(learned.u, WORD_RE), b: cleanCounts(learned.b, PAIR_RE) } };
  if (dirty) saveAssistSoon();
  return assistState;
}

function saveAssistSoon() {
  clearTimeout(assistSaveTimer);
  assistSaveTimer = setTimeout(async () => {
    if (!assistState) return;
    assistState.learned.u = keepTop(assistState.learned.u, MAX_LEARNED);
    assistState.learned.b = keepTop(assistState.learned.b, MAX_PAIRS);
    await chrome.storage.local.set({
      [ASSIST_KEYS.personal]: assistState.personal,
      [ASSIST_KEYS.ignored]: assistState.ignored,
      [ASSIST_KEYS.learned]: assistState.learned
    });
  }, 1200);
}

async function assistWord({ op, word }) {
  const state = await loadAssist();
  const [w] = cleanWords([word]);
  if (!w) return { ok: false, error: 'Invalid word.' };
  const without = list => list.filter(x => x !== w);
  if (op === 'add') { state.personal = [...without(state.personal), w]; state.ignored = without(state.ignored); }
  else if (op === 'ignore') { state.ignored = [...without(state.ignored), w]; state.personal = without(state.personal); }
  else if (op === 'remove') { state.personal = without(state.personal); state.ignored = without(state.ignored); }
  else return { ok: false, error: 'Unknown action.' };
  saveAssistSoon();
  return { ok: true };
}

async function assistLearn(msg, sender) {
  if (sender && sender.tab && sender.tab.incognito) return { ok: true, skipped: true };
  const settings = await getSettings();
  if (!settings.spellLearn || !settings.spellAssist) return { ok: true, skipped: true };
  const state = await loadAssist();
  const merge = (target, delta, pattern) => {
    for (const [k, v] of Object.entries(cleanCounts(delta, pattern))) target[k] = (target[k] || 0) + Math.min(v, 50);
  };
  merge(state.learned.u, msg.u, WORD_RE);
  merge(state.learned.b, msg.b, PAIR_RE);
  saveAssistSoon();
  return { ok: true };
}

async function assistClear({ what }) {
  const state = await loadAssist();
  if (what === 'learned' || what === 'all') state.learned = { u: {}, b: {} };
  if (what === 'words' || what === 'all') { state.personal = []; state.ignored = []; }
  saveAssistSoon();
  return { ok: true };
}

/* -------------------------------- helpers -------------------------------- */

function notify(message) {
  try {
    chrome.notifications.create({ type: 'basic', iconUrl: 'icons/icon128.png', title: 'LexiLenz', message: String(message || '').slice(0, 400) });
  } catch { /* notifications unavailable */ }
}

async function tabsSend(tabId, message, options) {
  try { return await chrome.tabs.sendMessage(tabId, message, options); } catch { return null; }
}

/* Inject the page scripts only when they are not running yet. */
async function ensureContent(tabId) {
  if (await tabsSend(tabId, { type: 'WEBOCR_PING' }, { frameId: 0 })) return;
  await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPT_FILES });
}

/* URL-like text opens the site; anything else goes to the chosen search engine. */
function detectWebsiteUrl(value) {
  let text = String(value == null ? '' : value).trim();
  if (!text || /\s/.test(text)) return null;
  text = text.replace(/^["'“”‘’<([{]+/, '').replace(/["'“”‘’>\])},.!?;:]+$/, '');
  if (!text) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    try {
      const u = new URL(text);
      return ['http:', 'https:'].includes(u.protocol) && u.hostname.includes('.') ? u.href : null;
    } catch { return null; }
  }
  const candidate = text.replace(/^\/\//, '');
  if (!/^((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,})(?::\d{1,5})?(?:[/?#]\S*)?$/i.test(candidate)) return null;
  try {
    const u = new URL(`https://${candidate}`);
    return u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}

async function openSearch(query, engine) {
  const text = String(query == null ? '' : query).trim();
  if (!text) return;
  const url = detectWebsiteUrl(text) || (SEARCH_URLS[engine] || SEARCH_URLS.google)(text);
  await chrome.tabs.create({ url });
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } catch (e) {
    throw e && e.name === 'AbortError' ? new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`) : e;
  } finally {
    clearTimeout(timer);
  }
}

/* Fetch a right-clicked image and re-encode it as JPEG for predictable OCR input. */
async function urlToDataUrl(url) {
  const r = await fetch(url, { credentials: 'omit' });
  if (!r.ok) throw new Error(`image fetch failed (HTTP ${r.status})`);
  const blob = await r.blob();
  if (!blob.type.startsWith('image/')) throw new Error('Not an image');
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const out = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.93 })).arrayBuffer());
  let bin = '';
  for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(bin)}`;
}

/* ------------------------- offscreen OCR document ------------------------ */

let offscreenCreation = null;
async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return contexts.length > 0;
}
async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  if (!offscreenCreation) {
    offscreenCreation = chrome.offscreen.createDocument({
      url: 'offscreen/offscreen.html',
      reasons: ['DOM_PARSER'],
      justification: 'Runs the offline OCR engine (ONNX Runtime WebAssembly) and decodes images.'
    }).catch(async e => { if (!(await hasOffscreen())) throw e; })
      .finally(() => { offscreenCreation = null; });
  }
  await offscreenCreation;
}

const pendingOCR = new Map();
function askOffscreen(payload, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pendingOCR.delete(id);
      reject(new Error('OCR timed out. Try a smaller selection or another engine.'));
    }, timeoutMs);
    pendingOCR.set(id, value => { clearTimeout(timer); resolve(value); });
    chrome.runtime.sendMessage({ type: 'OCR_RUN', requestId: id, ...payload }).catch(() => {});
  });
}

async function relayToOffscreen(message) {
  await ensureOffscreen();
  return (await chrome.runtime.sendMessage(message)) || { ok: false, error: 'No response from the OCR engine.' };
}

/* ------------------------------ OCR engines ------------------------------ */

let installingTab = null;   // tab that sees download progress while a pack auto-installs

async function ppocrOffline(image, tabId, ocrLanguage) {
  await ensureOffscreen();
  let res = await askOffscreen({ image, tabId, ocrLanguage });
  // First run: download the language pack this capture needs, then read again.
  if (res.missingPack) {
    installingTab = Number.isInteger(tabId) ? tabId : null;
    if (installingTab !== null) tabsSend(installingTab, { type: 'WEBOCR_PROGRESS', status: 'Downloading language pack (one time)…' }, { frameId: 0 });
    try {
      const out = await relayToOffscreen({ type: 'MODEL_PACK_DOWNLOAD', modelKey: res.missingPack });
      if (!out.ok) throw new Error(out.error || 'Language pack download failed.');
    } finally { installingTab = null; }
    res = await askOffscreen({ image, tabId, ocrLanguage });
  }
  if (res.error) throw new Error(res.error);
  return { text: res.text || '', confidence: Number.isFinite(res.confidence) ? res.confidence : 0 };
}

async function ocrSpace(image, s) {
  if (!s.ocrSpaceKey) throw new Error('OCR.space needs an API key. Add a free key in LexiLenz → Language Manager.');
  const fd = new FormData();
  fd.append('base64Image', image);
  fd.append('language', 'auto');   // Engine 3 detects the language itself
  fd.append('OCREngine', '3');
  fd.append('scale', 'true');
  const r = await fetch('https://api.ocr.space/parse/image', { method: 'POST', headers: { apikey: s.ocrSpaceKey }, body: fd });
  const j = await r.json().catch(() => ({ IsErroredOnProcessing: true, ErrorMessage: ['HTTP ' + r.status] }));
  if (j.IsErroredOnProcessing) {
    throw new Error('OCR.space: ' + (Array.isArray(j.ErrorMessage) ? j.ErrorMessage.join(' | ') : (j.ErrorMessage || 'HTTP ' + r.status)));
  }
  return (j.ParsedResults || []).map(p => p.ParsedText || '').join('\n').trim();
}

const ONLINE_ONLY_LANGUAGES = new Set(['as', 'bn', 'brx', 'doi', 'gu', 'kn', 'ks', 'ml', 'mni', 'or', 'pa', 'sat', 'online-auto']);

const SCRIPT_PATTERNS = [
  ['Malayalam', /[\u0D00-\u0D7F]/u, 'Malayalam'], ['Tamil', /[\u0B80-\u0BFF]/u, 'Tamil'],
  ['Telugu', /[\u0C00-\u0C7F]/u, 'Telugu'], ['Kannada', /[\u0C80-\u0CFF]/u, 'Kannada'],
  ['Gujarati', /[\u0A80-\u0AFF]/u, 'Gujarati'], ['Gurmukhi', /[\u0A00-\u0A7F]/u, 'Punjabi'],
  ['Odia', /[\u0B00-\u0B7F]/u, 'Odia'], ['Bengali–Assamese', /[\u0980-\u09FF]/u, ''],
  ['Devanagari', /[\u0900-\u097F]/u, ''], ['Meitei Mayek', /[\uABC0-\uABFF]/u, 'Manipuri'],
  ['Ol Chiki', /[\u1C50-\u1C7F]/u, 'Santali'], ['Arabic', /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/u, ''],
  ['Hebrew', /[\u0590-\u05FF]/u, 'Hebrew'], ['Thai', /[\u0E00-\u0E7F]/u, 'Thai'],
  ['Hangul', /[\uAC00-\uD7AF\u1100-\u11FF]/u, 'Korean'], ['Kana', /[\u3040-\u30FF]/u, 'Japanese'],
  ['Han', /[\u3400-\u4DBF\u4E00-\u9FFF]/u, ''], ['Cyrillic', /[\u0400-\u052F]/u, ''],
  ['Greek', /[\u0370-\u03FF]/u, 'Greek'], ['Latin', /[A-Za-z\u00C0-\u024F]/u, '']
];

function detectTextScript(text) {
  const value = String(text || '');
  const letters = Array.from(value).filter(ch => /\p{L}/u.test(ch));
  if (!letters.length) return null;
  if (/[\u3400-\u9FFF]/u.test(value) && /[\u3040-\u30FF]/u.test(value)) return { name: 'Kana', share: 1, language: 'Japanese' };
  let best = null;
  for (const [name, re, language] of SCRIPT_PATTERNS) {
    const count = letters.filter(ch => re.test(ch)).length;
    if (!best || count > best.count) best = { name, count, language };
  }
  return best.count ? { name: best.name, share: best.count / letters.length, language: best.language } : null;
}

function describeScript(script) {
  if (!script) return '';
  if (script.language) return `Detected: ${script.language}`;
  return {
    Latin: 'Latin script', Cyrillic: 'Cyrillic script', 'Bengali–Assamese': 'Bengali–Assamese script',
    Devanagari: 'Devanagari · Hindi / Marathi / Nepali', Arabic: 'Arabic script · Arabic / Urdu / Persian',
    Han: 'Han · Chinese / Japanese'
  }[script.name] || script.name;
}

function confidentOffline(text, confidence) {
  const value = String(text || '').trim();
  if (value.length < 4 || !(confidence >= 0.9)) return false;
  const script = detectTextScript(value);
  return !!script && ['Latin', 'Han', 'Kana'].includes(script.name) && script.share >= 0.72;
}

async function runOCR(image, tabId) {
  const t0 = Date.now();
  const s = await getSettings();
  const language = s.ocrLanguage || 'auto';
  const cloudAllowed = s.onlineServices && !!s.ocrSpaceKey;
  let text = '', engine = '', confidence = null, warning = '';

  if (s.engine === 'ocrspace' || ONLINE_ONLY_LANGUAGES.has(language)) {
    if (!s.onlineServices) throw new Error('Turn on Online services in LexiLenz settings to use OCR.space.');
    if (s.engine !== 'ocrspace' && !s.ocrSpaceKey) {
      throw new Error('This language has no offline pack yet. Add a free OCR.space key in LexiLenz → Language Manager to read it online.');
    }
    text = await ocrSpace(image, s);
    engine = 'OCR.space';
  } else {
    let offlineError = null;
    try {
      const local = await ppocrOffline(image, tabId, language);
      text = local.text;
      confidence = local.confidence;
      if (text.trim()) engine = 'PP-OCR · offline';
    } catch (e) { offlineError = e; }

    const uncertain = language === 'auto' ? !confidentOffline(text, confidence) : (text.trim() && confidence < 0.75);
    if ((!text.trim() || uncertain) && s.engine === 'auto' && cloudAllowed) {
      try {
        const cloud = await ocrSpace(image, s);
        if (cloud.trim()) { text = cloud; confidence = null; engine = 'OCR.space'; }
      } catch (e) {
        if (text.trim()) warning = 'OCR.space could not be reached; showing the offline result, which may be inaccurate.';
        else offlineError = offlineError || e;
      }
    }
    if (!text.trim() && offlineError) {
      if (s.engine === 'auto' && !cloudAllowed) {
        throw new Error(`${offlineError.message || offlineError} You can also add an OCR.space key for online recognition.`);
      }
      throw offlineError;
    }
    if (!warning && engine.startsWith('PP-OCR') && language === 'auto' && !confidentOffline(text, confidence)) {
      warning = 'This offline result may be inaccurate. Install the right language pack or add an OCR.space key.';
    }
  }
  const script = detectTextScript(text);
  return { text, engine: engine || 'No text detected', confidence, detectedScript: script ? script.name : '', detectedLanguage: describeScript(script), warning, ms: Date.now() - t0 };
}

/* ------------------------------ translation ------------------------------ */

function guessSourceLanguage(text) {
  const tests = [
    [/[\u3040-\u30ff]/u, 'ja'], [/[\uac00-\ud7af]/u, 'ko'], [/[\u4e00-\u9fff]/u, 'zh-CN'],
    [/[\u0600-\u06ff]/u, 'ar'], [/[\u0590-\u05ff]/u, 'he'], [/[\u0370-\u03ff]/u, 'el'],
    [/[\u0900-\u097f]/u, 'hi'], [/[\u0980-\u09ff]/u, 'bn'], [/[\u0a00-\u0a7f]/u, 'pa'],
    [/[\u0a80-\u0aff]/u, 'gu'], [/[\u0b80-\u0bff]/u, 'ta'], [/[\u0c00-\u0c7f]/u, 'te'],
    [/[\u0c80-\u0cff]/u, 'kn'], [/[\u0d00-\u0d7f]/u, 'ml'], [/[\u0b00-\u0b7f]/u, 'or'],
    [/[\u0d80-\u0dff]/u, 'si'], [/[\u0e00-\u0e7f]/u, 'th'], [/[\u0e80-\u0eff]/u, 'lo'], [/[\u0400-\u04ff]/u, 'ru']
  ];
  for (const [re, code] of tests) if (re.test(text)) return code;
  return /[A-Za-z]/.test(text) ? 'en' : '';
}

function decodeGoogle(payload) {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) return null;
  const text = payload[0].map(part => (Array.isArray(part) && part[0]) || '').join('');
  return text ? { text, detected: typeof payload[2] === 'string' ? payload[2] : '' } : null;
}

async function googleGtx(q, from, to) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(q)}`;
  const parsed = decodeGoogle(await fetchJson(url, 8000));
  if (!parsed) throw new Error('Google Translate returned no translation');
  return parsed;
}

async function googleAlt(q, from, to) {
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&q=${encodeURIComponent(q)}`;
  const p = await fetchJson(url, 8000);
  let text = '', detected = '';
  if (Array.isArray(p)) {
    if (Array.isArray(p[0]) && Array.isArray(p[0][0])) { text = p[0].map(x => (x && x[0]) || '').join(''); detected = p[0][0][1] || ''; }
    else if (Array.isArray(p[0])) { text = p[0][0] || ''; detected = p[0][1] || ''; }
    else if (typeof p[0] === 'string') { text = p[0]; detected = p[1] || ''; }
  }
  if (!text) throw new Error('Google alternate endpoint returned no translation');
  return { text, detected: typeof detected === 'string' ? detected : '' };
}

/* Start `primary`; if it fails or stalls for `delay` ms, race `backup` too. */
function hedged(primary, backup, delay) {
  return new Promise((resolve, reject) => {
    const errors = [];
    let pending = 1, backupStarted = false, done = false;
    const ok = v => { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
    const fail = e => { errors.push(e); startBackup(); if (--pending === 0 && !done) { done = true; reject(errors); } };
    const startBackup = () => { if (backupStarted || done) return; backupStarted = true; pending++; backup().then(ok, fail); };
    const timer = setTimeout(startBackup, delay);
    primary().then(ok, fail);
  });
}

function truncateUtf8(text, maxBytes) {
  const enc = new TextEncoder();
  let out = '';
  for (const ch of text) { if (enc.encode(out + ch).length > maxBytes) break; out += ch; }
  return out;
}

async function doTranslate({ text, from = 'auto', to = 'en' }) {
  const q = String(text || '').trim().slice(0, 4500);
  if (!q) return { ok: false, error: 'Nothing to translate' };
  if (!to || to === 'auto') return { ok: false, error: 'Choose a target language in LexiLenz settings.' };
  from = from || 'auto';
  const errors = [];
  let detected = from !== 'auto' ? from : '';
  try {
    const r = await hedged(() => googleGtx(q, from, to), () => googleAlt(q, from, to), 1500);
    detected = r.detected || detected;
    if (detected && detected === to) return { ok: true, text: q, detected, note: 'Text is already in the target language.' };
    return { ok: true, text: r.text, detected };
  } catch (errs) {
    for (const e of [].concat(errs)) errors.push(String((e && e.message) || e));
  }
  // MyMemory fallback needs a concrete source language.
  const src = detected || guessSourceLanguage(q);
  if (src === to) return { ok: true, text: q, detected: src, note: 'Text is already in the target language.' };
  if (src) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(truncateUtf8(q, 500))}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(to)}`;
      const p = await fetchJson(url, 8000);
      const result = p && p.responseData && p.responseData.translatedText;
      if (Number(p && p.responseStatus) === 200 && typeof result === 'string' && result.trim() && !/mymemory\s+(?:warning|error)|quota exceeded|invalid language pair/i.test(result)) {
        return { ok: true, text: result, detected: src, note: 'via MyMemory' };
      }
      errors.push('MyMemory: ' + ((p && p.responseDetails) || 'no result'));
    } catch (e) { errors.push('MyMemory: ' + ((e && e.message) || e)); }
  }
  return { ok: false, error: `Translation unavailable. Check your connection and try again. (${errors.slice(0, 2).join(' · ')})` };
}

/* Translate several short lines in one request (meaning definitions). */
async function translateLines({ lines, from = 'en', to = 'en' }) {
  const list = (Array.isArray(lines) ? lines : []).map(l => String(l || '').replace(/\s+/g, ' ').trim()).slice(0, 16);
  if (!list.length || to === from) return { ok: true, lines: list };
  const joined = await doTranslate({ text: list.join('\n'), from, to });
  const parts = joined.ok ? joined.text.split('\n').map(s => s.trim()) : [];
  if (parts.length === list.length) return { ok: true, lines: parts };
  const each = await Promise.all(list.map(l => doTranslate({ text: l, from, to })));
  return { ok: true, lines: each.map((r, i) => (r.ok && r.text) || list[i]) };
}

/* ------------------------------- dictionary ------------------------------ */

async function doMeaning({ word, sourceLang = 'auto', targetLang = 'en' }) {
  const w = String(word || '').trim().replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
  if (!w || /\s/u.test(w)) return { ok: false, error: 'Select one word to look up its meaning.' };
  const to = targetLang || 'en';
  let source = sourceLang && sourceLang !== 'auto' ? sourceLang : 'auto';
  let gloss = null;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(source)}&tl=${encodeURIComponent(to)}&dt=bd&dt=t&q=${encodeURIComponent(w)}`;
    const payload = await fetchJson(url, 10000);
    gloss = decodeGoogle(payload);
    if (gloss && gloss.detected) source = gloss.detected;
    const simple = [];
    for (const group of Array.isArray(payload && payload[1]) ? payload[1] : []) {
      if (!Array.isArray(group)) continue;
      const pos = String(group[0] || 'Meaning');
      for (const c of Array.isArray(group[2]) ? group[2] : (Array.isArray(group[1]) ? group[1] : [])) {
        const def = typeof c === 'string' ? c : (c && (c.text || c.value));
        if (def && !simple.some(x => x.def === def)) simple.push({ pos, def: String(def) });
      }
    }
    if (simple.length) return { ok: true, simple: simple.slice(0, 8), alreadyTranslated: true, sourceLang: source, targetLang: to };
  } catch { /* try the English dictionary next */ }

  // dictionaryapi.dev covers English words only.
  if (source === 'en') {
    try {
      const j = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`, 8000);
      if (Array.isArray(j) && j[0]) return { ok: true, entry: j[0], sourceLang: 'en', targetLang: to };
    } catch { /* fall back to a translated gloss */ }
  }
  if (!gloss) {
    const r = await doTranslate({ text: w, from: source, to });
    if (r.ok) gloss = r;
  }
  if (gloss && gloss.text && gloss.text.trim().toLocaleLowerCase() !== w.toLocaleLowerCase()) {
    return { ok: true, simple: [{ pos: 'Meaning / translation', def: gloss.text }], alreadyTranslated: true, sourceLang: source, targetLang: to };
  }
  return { ok: false, error: `No meaning found for “${w}”. Try another target language or use Translate.` };
}

/* ------------------------------- capture --------------------------------- */

async function triggerOcr(tabId) {
  try {
    const tab = Number.isInteger(tabId) ? await chrome.tabs.get(tabId) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    if (!tab || !Number.isInteger(tab.id)) return;
    if (!/^(https?|file):/i.test(tab.url || '')) throw new Error('LexiLenz cannot run on browser pages such as chrome:// or the Chrome Web Store.');
    const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    await ensureContent(tab.id);
    await tabsSend(tab.id, { type: 'WEBOCR_START', image, mode: 'snip' }, { frameId: 0 });
  } catch (e) {
    notify((e && e.message) || String(e));
  }
}

/* Right-click an image: use the original file when possible, else crop a screenshot. */
async function imageMenuOcr(tab, info) {
  const src = info.srcUrl || '';
  if (/^https?:/i.test(src)) {
    try {
      const dataUrl = await urlToDataUrl(src);
      await ensureContent(tab.id);
      await tabsSend(tab.id, { type: 'WEBOCR_SHOW_RUN', image: dataUrl }, { frameId: 0 });
      return;
    } catch { /* fall back to the visible pixels */ }
  }
  const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  await ensureContent(tab.id);
  let rect = null;
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [src],
      func: srcUrl => {
        const key = (v, noQuery) => { try { const u = new URL(v, location.href); u.hash = ''; if (noQuery) u.search = ''; return u.href; } catch { return String(v || ''); } };
        const imgs = [...document.images];
        let el = imgs.find(x => key(x.currentSrc || x.src) === key(srcUrl));
        if (!el) {
          el = imgs.filter(x => key(x.currentSrc || x.src, true) === key(srcUrl, true))
            .map(x => ({ x, r: x.getBoundingClientRect() }))
            .filter(v => v.r.width >= 10 && v.r.height >= 10 && v.r.bottom > 0 && v.r.top < innerHeight)
            .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0]?.x;
        }
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const left = Math.max(0, r.left), top = Math.max(0, r.top);
        const w = Math.min(innerWidth, r.right) - left, h = Math.min(innerHeight, r.bottom) - top;
        return w >= 10 && h >= 10 ? { x: left, y: top, w, h } : null;
      }
    });
    rect = res && res.result;
  } catch { /* snip manually instead */ }
  await tabsSend(tab.id, { type: 'WEBOCR_START', image, mode: rect ? 'element' : 'snip', rect }, { frameId: 0 });
}

/* ----------------------------- install / menus --------------------------- */

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'webocr-image', title: 'LexiLenz: read text in this image', contexts: ['image'] });
    chrome.contextMenus.create({ id: 'webocr-sel-translate', title: 'LexiLenz: translate selection', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'webocr-sel-search', title: 'LexiLenz: search or open “%s”', contexts: ['selection'] });
  });
  await migrateLegacy();
  if (reason === 'install') {
    // Make LexiLenz work in tabs that were already open, without a reload.
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'], discarded: false }).catch(() => []);
    for (const tab of tabs.slice(0, 60)) {
      chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: PAGE_SCRIPT_FILES }).catch(() => {});
    }
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'webocr-sel-search' && info.selectionText) {
      await openSearch(info.selectionText, (await getSettings()).searchEngine);
    } else if (info.menuItemId === 'webocr-sel-translate' && info.selectionText && tab) {
      const frameId = Number.isInteger(info.frameId) ? info.frameId : 0;
      const msg = { type: 'WEBOCR_TRANSLATE_SELECTION', text: String(info.selectionText).slice(0, 1000) };
      if (!(await tabsSend(tab.id, msg, { frameId }))) {
        await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId] }, files: PAGE_SCRIPT_FILES }).catch(() => {});
        if (!(await tabsSend(tab.id, msg, { frameId }))) notify('Could not reach this page. Reload it and try again.');
      }
    } else if (info.menuItemId === 'webocr-image' && tab) {
      await imageMenuOcr(tab, info);
    }
  } catch (e) {
    notify((e && e.message) || String(e));
  }
});

/* ------------------------------ message router --------------------------- */

const popupOnly = fn => (msg, sender) => {
  if (!isPopupSender(sender)) throw new Error('This action is only available from LexiLenz settings.');
  return fn(msg, sender);
};
const withOnline = fn => async msg => {
  if (!(await getSettings()).onlineServices) return { ok: false, error: 'Online services are off. Turn them on in LexiLenz settings.' };
  return fn(msg);
};

const HANDLERS = {
  WEBOCR_RUN: async (msg, sender) => ({ ok: true, ...(await runOCR(msg.image, sender.tab && sender.tab.id)) }),
  WEBOCR_TRANSLATE: withOnline(doTranslate),
  WEBOCR_TRANSLATE_LINES: withOnline(translateLines),
  WEBOCR_MEANING: withOnline(doMeaning),
  WEBOCR_SEARCH: async msg => { await openSearch(msg.query, msg.engine); return { ok: true }; },
  WEBOCR_GET_SETTINGS: async (msg, sender) => {
    const settings = await getSettings();
    if (!isPopupSender(sender)) delete settings.ocrSpaceKey;   // only settings see the key
    return { settings };
  },
  WEBOCR_SET_SETTINGS: popupOnly(async msg => { await saveSettings(msg.patch || {}); return { ok: true }; }),
  WEBOCR_TEST_KEY: popupOnly(async msg => {
    const s = await getSettings();
    if (!s.onlineServices) throw new Error('Turn on Online services before testing OCR.space.');
    return { ok: true, text: await ocrSpace(msg.image, s) };
  }),
  WEBOCR_DOWNLOAD_MODEL: popupOnly(msg => relayToOffscreen({ type: 'MODEL_PACK_DOWNLOAD', modelKey: msg.modelKey, forceUpdate: !!msg.forceUpdate })),
  WEBOCR_MODEL_STATUS: popupOnly(msg => relayToOffscreen({ type: 'MODEL_PACK_STATUS', modelKey: msg.modelKey })),
  WEBOCR_MODEL_LIST: popupOnly(() => relayToOffscreen({ type: 'MODEL_PACK_LIST' })),
  WEBOCR_MODEL_DELETE: popupOnly(msg => relayToOffscreen({ type: 'MODEL_PACK_DELETE', modelKey: msg.modelKey })),
  WEBOCR_MODEL_INVALIDATE: popupOnly(msg => relayToOffscreen({ type: 'MODEL_PACK_INVALIDATE', modelKey: msg.modelKey })),
  ASSIST_GET: async () => ({ ok: true, ...(await loadAssist()) }),
  ASSIST_WORD: assistWord,
  ASSIST_LEARN: assistLearn,
  ASSIST_CLEAR: popupOnly(assistClear)
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  if (msg.type === 'OCR_RESULT') {                      // offscreen → pending OCR
    const done = pendingOCR.get(msg.requestId);
    if (done) { pendingOCR.delete(msg.requestId); done({ text: msg.text, confidence: msg.confidence, error: msg.error, missingPack: msg.missingPack }); }
    return false;
  }
  if (msg.type === 'OCR_PROGRESS') {                    // offscreen → requesting tab
    if (Number.isInteger(msg.tabId)) tabsSend(msg.tabId, { type: 'WEBOCR_PROGRESS', status: msg.status, progress: msg.progress }, { frameId: 0 });
    return false;
  }
  if (msg.type === 'MODEL_PACK_PROGRESS') {             // offscreen → tab waiting on an auto-install
    if (installingTab !== null && msg.kind === 'model' && msg.total > 0) {
      tabsSend(installingTab, { type: 'WEBOCR_PROGRESS', status: 'Downloading language pack…', progress: msg.received / msg.total }, { frameId: 0 });
    }
    return false;
  }
  if (msg.type === 'WEBOCR_COMMAND') {                  // in-page shortcut (hotkeys.js)
    if (sender.tab && msg.action === 'snip') triggerOcr(sender.tab.id);
    return false;
  }
  const handler = HANDLERS[msg.type];
  if (!handler) return false;
  Promise.resolve()
    .then(() => handler(msg, sender))
    .then(sendResponse, e => sendResponse({ ok: false, error: (e && e.message) || String(e) }));
  return true;
});
