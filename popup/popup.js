/* =========================================================================
 * LexiLenz — popup (settings)
 * ========================================================================= */

const TRANSLATE_TARGETS = [
  ['en', 'English'], ['ar', 'Arabic'], ['as', 'Assamese'], ['bn', 'Bengali'],
  ['brx', 'Bodo'], ['bg', 'Bulgarian'], ['my', 'Burmese'], ['zh-CN', 'Chinese (Simplified)'],
  ['zh-TW', 'Chinese (Traditional)'], ['hr', 'Croatian'], ['cs', 'Czech'], ['da', 'Danish'],
  ['doi', 'Dogri'], ['nl', 'Dutch'], ['tl', 'Filipino'], ['fi', 'Finnish'],
  ['fr', 'French'], ['de', 'German'], ['el', 'Greek'], ['gu', 'Gujarati'],
  ['he', 'Hebrew'], ['hi', 'Hindi'], ['hu', 'Hungarian'], ['id', 'Indonesian'],
  ['it', 'Italian'], ['ja', 'Japanese'], ['kn', 'Kannada'], ['ks', 'Kashmiri'],
  ['km', 'Khmer'], ['gom', 'Konkani'], ['ko', 'Korean'], ['lo', 'Lao'],
  ['mai', 'Maithili'], ['ms', 'Malay'], ['ml', 'Malayalam'], ['mni', 'Manipuri'],
  ['mr', 'Marathi'], ['ne', 'Nepali'], ['no', 'Norwegian'], ['or', 'Odia'],
  ['fa', 'Persian'], ['pl', 'Polish'], ['pt', 'Portuguese'], ['pa', 'Punjabi'],
  ['ro', 'Romanian'], ['ru', 'Russian'], ['sat', 'Santali'], ['sr', 'Serbian'],
  ['sd', 'Sindhi'], ['si', 'Sinhala'], ['sk', 'Slovak'], ['es', 'Spanish'],
  ['sv', 'Swedish'], ['ta', 'Tamil'], ['te', 'Telugu'], ['th', 'Thai'],
  ['tr', 'Turkish'], ['uk', 'Ukrainian'], ['ur', 'Urdu'], ['vi', 'Vietnamese']
];

const $ = id => document.getElementById(id);

const OCR_PACK_BY_LANGUAGE = {
  hi:'devanagari', mr:'devanagari', ne:'devanagari', sa:'devanagari', mai:'devanagari', gom:'devanagari',
  ur:'arabic', sd:'arabic', ar:'arabic', fa:'arabic', ps:'arabic', ug:'arabic', ku:'arabic', bal:'arabic',
  ta:'tamil', te:'telugu', en:'english', fr:'latin', de:'latin', es:'latin', it:'latin', pt:'latin', nl:'latin', pl:'latin', cs:'latin', da:'latin', et:'latin', hr:'latin', hu:'latin', id:'latin', ms:'latin', vi:'latin', sw:'latin', tl:'latin', tr:'latin', af:'latin', bs:'latin', uz:'latin', ro:'latin', sk:'latin', sl:'latin', sq:'latin', sv:'latin', no:'latin', fi:'latin', is:'latin', lt:'latin', lv:'latin', mt:'latin', ca:'latin', eu:'latin', gl:'latin', lb:'latin', rm:'latin', qu:'latin', oc:'latin', mi:'latin',
  ru:'eslav', uk:'eslav', be:'eslav', bg:'cyrillic', sr:'cyrillic', mk:'cyrillic', kk:'cyrillic', ky:'cyrillic', tg:'cyrillic', tt:'cyrillic', cv:'cyrillic', ba:'cyrillic', mhr:'cyrillic', mo:'cyrillic', udm:'cyrillic', kv:'cyrillic', os:'cyrillic', bua:'cyrillic', xal:'cyrillic', tyv:'cyrillic', sah:'cyrillic', kaa:'cyrillic', av:'cyrillic', dar:'cyrillic', inh:'cyrillic', ce:'cyrillic', lki:'cyrillic', lez:'cyrillic', tab:'cyrillic', ab:'cyrillic', ady:'cyrillic', kbd:'cyrillic', ko:'korean', th:'thai', el:'greek'
};
let activeModelKey = 'default';
let statusToken = 0;

/* Friendly names for the Language Manager list, in display order. */
const PACK_DISPLAY = {
  default:    { name: 'Chinese, English & Japanese', langs: 'Starter pack · used by Auto-detect', recommended: true },
  devanagari: { name: 'Devanagari', langs: 'Hindi, Marathi, Nepali, Sanskrit, Maithili, Konkani' },
  tamil:      { name: 'Tamil', langs: '' },
  telugu:     { name: 'Telugu', langs: '' },
  arabic:     { name: 'Arabic script', langs: 'Arabic, Persian, Urdu, Sindhi, Pashto, Uyghur, Kurdish' },
  latin:      { name: 'Latin script', langs: '40+ languages: French, German, Spanish, Italian, Turkish, Vietnamese…' },
  english:    { name: 'English only', langs: 'Use with OCR language set to English' },
  eslav:      { name: 'East Slavic', langs: 'Russian, Ukrainian, Belarusian' },
  cyrillic:   { name: 'Other Cyrillic', langs: 'Bulgarian, Serbian, Kazakh, Macedonian + more' },
  korean:     { name: 'Korean', langs: '' },
  thai:       { name: 'Thai', langs: '' },
  greek:      { name: 'Greek', langs: '' }
};
const PACK_ORDER = Object.keys(PACK_DISPLAY);

let libraryPacks = [];
const busyPacks = new Map();     // modelKey -> 'Installing' | 'Updating' | 'Removing'
const packProgress = new Map();  // modelKey -> '42%'

function modelKeyForLanguage(language) {
  if (!language || language === 'auto' || language === 'ja' || language.startsWith('zh')) return 'default';
  if (language === 'online-auto') return 'online';
  return OCR_PACK_BY_LANGUAGE[language] || 'online';
}

function packName(key) {
  const shown = PACK_DISPLAY[key];
  if (shown) return shown.name;
  const listed = libraryPacks.find(p => p.key === key);
  return (listed && (listed.shortLabel || listed.label)) || key;
}

function setModelStatus(message, state = '') {
  const el = $('modelPackStatus');
  el.textContent = message;
  el.className = 'status' + (state ? ' is-' + state : '');
}

/* Main-screen status for the selected OCR language. */
async function refreshModelStatus() {
  const token = ++statusToken;
  const key = modelKeyForLanguage($('ocrLanguage').value);
  activeModelKey = key;
  const button = $('downloadModel');
  $('modelPackApiLink').hidden = key !== 'online';
  if (key === 'online') {
    button.hidden = true;
    setModelStatus('No offline pack · reads with OCR.space when Online services and an API key are set.');
    return;
  }
  if (busyPacks.has(key)) {
    button.hidden = false;
    button.disabled = true;
    button.textContent = `${busyPacks.get(key)}…`;
    return;
  }
  button.disabled = false;
  button.textContent = key === 'default' ? 'Install starter pack' : 'Install offline pack';
  try {
    const result = await chrome.runtime.sendMessage({ type: 'WEBOCR_MODEL_STATUS', modelKey: key });
    if (token !== statusToken) return;
    if (result && result.ok === false) throw new Error(result.error || 'Unavailable.');
    if (result?.installed) {
      button.hidden = true;
      setModelStatus(`✓ Ready offline · ${packName(key)}`, 'ok');
    } else {
      button.hidden = false;
      setModelStatus(key === 'default'
        ? 'Not installed · Auto-detect needs this pack to read offline.'
        : `Not installed · the ${packName(key)} pack reads this language offline.`);
    }
  } catch (e) {
    if (token !== statusToken) return;
    button.hidden = false;
    setModelStatus('Could not check offline pack: ' + (e.message || e), 'error');
  }
}

/* Install / update / remove one pack. Shared by the main screen and the Language Manager. */
async function runPackAction(action, key) {
  const verb = action === 'delete' ? 'Removing' : action === 'update' ? 'Updating' : 'Installing';
  busyPacks.set(key, verb);
  packProgress.delete(key);
  renderModelLibrary();
  if (key === activeModelKey) refreshModelStatus();
  try {
    let out;
    if (action === 'delete') {
      out = await chrome.runtime.sendMessage({ type: 'WEBOCR_MODEL_DELETE', modelKey: key });
      if (!out?.ok) throw new Error(out?.error || 'Could not remove this pack.');
    } else {
      out = await chrome.runtime.sendMessage({ type: 'WEBOCR_DOWNLOAD_MODEL', modelKey: key, forceUpdate: action === 'update' });
      if (!out?.ok) throw new Error(out?.error || 'Download failed. Check your connection and try again.');
    }
    return out;
  } finally {
    busyPacks.delete(key);
    packProgress.delete(key);
    await refreshModelLibrary();
    await refreshModelStatus();
  }
}

async function downloadSelectedModel() {
  const key = activeModelKey;
  if (!key || key === 'online' || busyPacks.has(key)) return;
  setModelStatus('Downloading…', 'progress');
  try {
    await runPackAction('install', key);
  } catch (e) {
    $('downloadModel').textContent = 'Retry';
    setModelStatus(e.message || 'Download failed. Check your connection and try again.', 'error');
  }
}


function openModelDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('pixlenz-language-packs', 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('packs')) req.result.createObjectStore('packs', { keyPath: 'key' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not access model storage.'));
  });
}
function getStoredPack(key) {
  return openModelDb().then(db => new Promise((resolve, reject) => {
    const req = db.transaction('packs', 'readonly').objectStore('packs').get(key);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  }));
}
function putStoredPack(pack) {
  return openModelDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').put(pack);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  }));
}
function bytesToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}
function base64ToBuffer(encoded) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
async function sha256HexUi(buffer) {
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}
function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B','KB','MB','GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`;
}
function safeText(value) {
  return String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

function setManagerNotice(message, state = '') {
  const el = $('managerNotice');
  el.hidden = !message;
  el.textContent = message || '';
  el.classList.toggle('is-ok', state === 'ok');
}

function sortPacks(packs) {
  const rank = key => { const i = PACK_ORDER.indexOf(key); return i === -1 ? PACK_ORDER.length : i; };
  return packs.slice().sort((a, b) => rank(a.key) - rank(b.key));
}

function packActionButton(action, key, label, kind = '') {
  return `<button class="model-action${kind ? ' ' + kind : ''}" data-model-action="${action}" data-model-key="${safeText(key)}" type="button">${label}</button>`;
}

function packRowHtml(pack) {
  const key = pack.key;
  const shown = PACK_DISPLAY[key] || { name: pack.shortLabel || pack.label, langs: '' };
  const tag = shown.recommended && !pack.installed ? '<span class="pack-tag">Recommended</span>' : '';
  const langs = shown.langs ? `<small>${safeText(shown.langs)}</small>` : '';
  const state = pack.installed
    ? `<span class="model-pack-state is-installed">✓ Installed · ${formatBytes(pack.bytes)}${pack.updateAvailable ? ' · update available' : ''}</span>`
    : '';
  let actions;
  if (busyPacks.has(key)) {
    const pct = packProgress.get(key);
    actions = `<button class="model-action" data-busy-key="${safeText(key)}" type="button" disabled>${busyPacks.get(key)}${pct ? ' ' + pct : '…'}</button>`;
  } else if (pack.installed) {
    actions = (pack.updateAvailable ? packActionButton('update', key, 'Update', 'primary') : '') + packActionButton('delete', key, 'Remove', 'danger');
  } else {
    actions = packActionButton('install', key, 'Install', 'primary');
  }
  return `<div class="model-pack-row${pack.installed ? ' is-installed' : ''}"><div class="model-pack-copy"><strong>${safeText(shown.name)}${tag}</strong>${langs}${state}</div><div class="model-pack-actions">${actions}</div></div>`;
}

/* Draw the single language list, header summary and backup picker from libraryPacks. */
function renderModelLibrary() {
  if (!libraryPacks.length) return;
  $('modelLibraryList').innerHTML = libraryPacks.map(packRowHtml).join('');

  const installed = libraryPacks.filter(p => p.installed);
  const total = installed.reduce((sum, p) => sum + (p.bytes || 0), 0);
  $('modelStorageText').textContent = installed.length
    ? `${installed.length} installed · ${formatBytes(total)} on this device`
    : 'Install a language once and LexiLenz reads it without internet.';

  const select = $('backupPackSelect');
  const previous = select.value;
  select.innerHTML = installed.length
    ? installed.map(p => `<option value="${safeText(p.key)}">${safeText(packName(p.key))}</option>`).join('')
    : '<option value="">No packs installed yet</option>';
  if (installed.some(p => p.key === previous)) select.value = previous;
  select.disabled = !installed.length;
  $('backupPackButton').disabled = !installed.length;
}

async function refreshModelLibrary() {
  try {
    const result = await chrome.runtime.sendMessage({ type: 'WEBOCR_MODEL_LIST' });
    if (!result?.ok || !Array.isArray(result.packs)) throw new Error(result?.error || 'Could not load the language list.');
    libraryPacks = sortPacks(result.packs);
    renderModelLibrary();
  } catch (e) {
    if (!libraryPacks.length) $('modelLibraryList').innerHTML = `<p class="manager-status">${safeText(e.message || 'Language list unavailable.')} Close and reopen to try again.</p>`;
    else setManagerNotice(e.message || 'Language list unavailable.');
  }
}

async function manageModelAction(action, key) {
  if (!key || busyPacks.has(key)) return;
  if (action === 'delete' && !confirm(`Remove ${packName(key)}? You can install it again any time.`)) return;
  setManagerNotice('');
  try {
    await runPackAction(action, key);
    if (action !== 'delete') setManagerNotice(`${packName(key)} is ready offline.`, 'ok');
  } catch (e) {
    setManagerNotice(e.message || String(e));
  }
}

function setBackupStatus(message, ok = false) {
  const status = $('restoreModelStatus');
  status.hidden = !message;
  status.textContent = message || '';
  status.classList.toggle('is-installed', ok);
}

async function backupPack(key) {
  const button = $('backupPackButton');
  if (!key) return;
  button.disabled = true;
  setBackupStatus('Preparing backup…');
  try {
    const pack = await getStoredPack(key);
    if (!pack?.model || !pack?.dict) throw new Error('This pack is not installed.');
    const modelBuffer = pack.model instanceof ArrayBuffer ? pack.model : pack.model.buffer.slice(pack.model.byteOffset, pack.model.byteOffset + pack.model.byteLength);
    const payload = { format: 'pixlenz-model-pack', formatVersion: 1, modelKey: key, label: pack.label, modelFile: pack.modelFile, dictFile: pack.dictFile, revision: pack.revision, license: pack.license || 'Apache-2.0', createdAt: new Date().toISOString(), modelSha256: await sha256HexUi(modelBuffer), dictSha256: await sha256HexUi(new TextEncoder().encode(pack.dict).buffer), dict: pack.dict, modelBase64: bytesToBase64(modelBuffer) };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/vnd.pixlenz.pixpack+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `LexiLenz_${key}_backup.pixpack`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    setBackupStatus(`Saved LexiLenz_${key}_backup.pixpack to your downloads.`, true);
  } catch (e) {
    setBackupStatus(e.message || 'Could not create the backup.');
  } finally {
    button.disabled = !$('backupPackSelect').value;
  }
}

async function restoreModelBackup(file) {
  setBackupStatus('Checking backup…');
  try {
    if (!file || file.size > 120 * 1024 * 1024) throw new Error('Backup is missing or larger than the 120 MB restore limit.');
    const data = JSON.parse(await file.text());
    if (data.format !== 'pixlenz-model-pack' || data.formatVersion !== 1 || typeof data.modelKey !== 'string' || typeof data.modelBase64 !== 'string' || typeof data.dict !== 'string') throw new Error('This is not a valid LexiLenz model backup.');
    const statusList = await chrome.runtime.sendMessage({ type: 'WEBOCR_MODEL_LIST' });
    const catalogue = statusList?.packs?.find(p => p.key === data.modelKey);
    if (!catalogue) throw new Error('This backup belongs to a model family not supported by this LexiLenz version.');
    const model = base64ToBuffer(data.modelBase64);
    if (model.byteLength < 1000000 || !data.dict.trim()) throw new Error('The backup is incomplete.');
    const hash = await sha256HexUi(model);
    if (hash !== data.modelSha256) throw new Error('Model checksum verification failed. Backup was not restored.');
    const dictionaryHash = await sha256HexUi(new TextEncoder().encode(data.dict).buffer);
    if (data.dictSha256 && dictionaryHash !== data.dictSha256) throw new Error('Dictionary checksum verification failed. Backup was not restored.');
    const pack = { key: data.modelKey, model, dict: data.dict, label: catalogue.label, modelFile: data.modelFile || '', dictFile: data.dictFile || '', revision: data.revision || 'restored-backup', license: data.license || catalogue.license || 'Apache-2.0', installedAt: Date.now(), updatedAt: Date.now(), bytes: model.byteLength + new Blob([data.dict]).size };
    await putStoredPack(pack);
    const cacheReset = await chrome.runtime.sendMessage({ type: 'WEBOCR_MODEL_INVALIDATE', modelKey: data.modelKey });
    if (!cacheReset?.ok) throw new Error(cacheReset?.error || 'The restored pack was saved, but the active OCR cache could not be refreshed. Reopen LexiLenz before running OCR.');
    setBackupStatus(`${packName(data.modelKey)} restored and ready offline.`, true);
    await refreshModelLibrary();
    await refreshModelStatus();
  } catch (e) {
    setBackupStatus(e.message || 'Could not restore this backup.');
  } finally {
    $('restoreModelFile').value = '';
  }
}

async function loadSettings() {
  let s = {};
  try {
    const r = await chrome.runtime.sendMessage({ type: 'WEBOCR_GET_SETTINGS' });
    if (r && r.settings) s = r.settings;
  } catch { /* defaults */ }
  return s;
}

function saveSettings(patch) {
  return chrome.runtime.sendMessage({ type: 'WEBOCR_SET_SETTINGS', patch }).catch(() => null);
}

/* ---- single LexiLenz-owned shortcut recorder ----------------------------- */
function normKey(e) {
  const k = e.key || '';
  if (/^[a-z0-9]$/i.test(k)) return k.toUpperCase();
  // Option/AltGr turned the key into a symbol (macOS Option+Shift+A gives "Å"): use the physical key.
  const code = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || '');
  if (code) return code[1] || code[2];
  if (!k) return '';
  const map = {
    ' ': 'Space', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab',
    Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
    Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown'
  };
  if (k in map) return map[k];
  if (/^F\d{1,2}$/.test(k)) return k;
  if (k.length === 1) return k.toUpperCase();
  return '';
}

function comboFromEvent(e) {
  const key = normKey(e);
  if (!key) return '';
  const mods = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Meta');
  return mods.concat([key]).join('+');
}

const RESERVED = new Set([
  'Ctrl+T', 'Ctrl+W', 'Ctrl+N', 'Ctrl+Q', 'Ctrl+Shift+N', 'Ctrl+Shift+T',
  'Ctrl+Shift+W', 'Ctrl+Shift+Q', 'Ctrl+Tab', 'Ctrl+Shift+Tab',
  'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6', 'Ctrl+7', 'Ctrl+8', 'Ctrl+9',
  'Alt+Tab', 'F11', 'F12'
]);

let shortcutRecording = false;
let shortcutValue = 'Alt+Shift+A';

function renderShortcut() {
  $('shortcutValue').textContent = shortcutRecording ? 'Press keys…' : (shortcutValue || 'Not set');
  $('changeShortcut').textContent = shortcutRecording ? 'Listening…' : 'Change';
  $('changeShortcut').classList.toggle('recording', shortcutRecording);
  $('shortcutHint').hidden = !shortcutRecording;
  $('changeShortcut').setAttribute('aria-pressed', String(shortcutRecording));
}

function startShortcutRecording() {
  shortcutRecording = true;
  renderShortcut();
}

async function cancelShortcutRecording() {
  shortcutRecording = false;
  renderShortcut();
}

async function shortcutRecordingKeyHandler(e) {
  if (!shortcutRecording) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { await cancelShortcutRecording(); return; }
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
  const combo = comboFromEvent(e);
  if (!combo) return;
  if (!/(Ctrl|Alt|Meta)\+/.test(combo) && !/^F\d{1,2}$/.test(combo)) {
    $('shortcutHint').textContent = 'Use Ctrl, Alt or Meta with a key, or an F-key.';
    return;
  }
  if (RESERVED.has(combo)) {
    $('shortcutHint').textContent = `${combo} is commonly reserved by the browser. Try another combination.`;
    return;
  }
  shortcutValue = combo;
  shortcutRecording = false;
  await saveSettings({ customSnip: combo });
  renderShortcut();
  $('shortcutHint').hidden = false;
  $('shortcutHint').textContent = `Shortcut saved: ${combo}`;
  setTimeout(() => { if (!shortcutRecording) $('shortcutHint').hidden = true; }, 1800);
}

window.addEventListener('keydown', shortcutRecordingKeyHandler, true);

function makeTestImage() {
  const c = document.createElement('canvas');
  c.width = 340; c.height = 90;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 340, 90);
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 30px Arial';
  ctx.fillText('Hello LexiLenz 123', 24, 55);
  return c.toDataURL('image/png');
}


function wireInfoPopovers() {
  const entries = Array.from(document.querySelectorAll('.info-wrap')).map(wrap => {
    const button = wrap.querySelector('.info-btn');
    const panel = wrap.querySelector('.info-popover');
    if (!button || !panel) return null;
    // Portal explanatory panels to body so card and popup scroll containers cannot clip them.
    if (panel.parentElement !== document.body) document.body.appendChild(panel);
    return { wrap, button, panel };
  }).filter(Boolean);

  const closeAll = except => {
    entries.forEach(({ wrap, button, panel }) => {
      if (wrap === except) return;
      button.setAttribute('aria-expanded', 'false');
      panel.hidden = true;
      wrap.classList.remove('is-open');
    });
  };

  const positionPanel = (button, panel) => {
    const anchor = button.getBoundingClientRect();
    const margin = 8;
    const width = panel.offsetWidth || 270;
    const height = panel.offsetHeight || 100;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const left = Math.min(Math.max(margin, anchor.left - 6), maxLeft);
    let top = anchor.bottom + margin;
    if (top + height > window.innerHeight - margin) top = anchor.top - height - margin;
    top = Math.min(Math.max(margin, top), Math.max(margin, window.innerHeight - height - margin));
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
  };

  entries.forEach(({ wrap, button, panel }) => {
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const opening = panel.hidden;
      closeAll(wrap);
      panel.hidden = !opening;
      button.setAttribute('aria-expanded', String(opening));
      wrap.classList.toggle('is-open', opening);
      if (opening) positionPanel(button, panel);
    });
  });

  document.addEventListener('click', event => {
    const inside = entries.some(({ wrap, button, panel }) =>
      wrap.contains(event.target) || button.contains(event.target) || panel.contains(event.target));
    if (!inside) closeAll(null);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeAll(null);
  });
  window.addEventListener('resize', () => closeAll(null));
  document.addEventListener('scroll', () => closeAll(null), true);
}

function openLanguageManager(section = '') {
  const panel = $('languageManagerPanel');
  panel.hidden = false;
  $('languageManagerToggle').setAttribute('aria-expanded', 'true');
  refreshModelLibrary();
  if (section === 'api') $('apiKeyCard').open = true;
  panel.scrollIntoView({ block: 'start' });
  if (section === 'api') $('apiKeyCard').scrollIntoView({ block: 'nearest' });
}

function closeLanguageManager() {
  $('languageManagerPanel').hidden = true;
  $('languageManagerToggle').setAttribute('aria-expanded', 'false');
  setManagerNotice('');
}

function wireLanguageManager() {
  const panel = $('languageManagerPanel');
  $('languageManagerToggle').addEventListener('click', () => panel.hidden ? openLanguageManager() : closeLanguageManager());
  $('closeLanguageManager').addEventListener('click', closeLanguageManager);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden && !shortcutRecording) closeLanguageManager(); });
  document.querySelectorAll('[data-open-manager]').forEach(btn => {
    btn.addEventListener('click', () => openLanguageManager(btn.dataset.openManager));
  });
  // One delegated listener survives list re-renders.
  $('modelLibraryList').addEventListener('click', e => {
    const btn = e.target.closest('[data-model-action]');
    if (btn) manageModelAction(btn.dataset.modelAction, btn.dataset.modelKey);
  });
  $('backupPackButton').addEventListener('click', () => backupPack($('backupPackSelect').value));
  $('restoreModelFile').addEventListener('change', () => restoreModelBackup($('restoreModelFile').files?.[0]));
}

function wire() {
  wireInfoPopovers();
  wireLanguageManager();
  // engine radios
  document.querySelectorAll('input[name=engine]').forEach(r => {
    r.addEventListener('change', () => {
      saveSettings({ engine: r.value });
      updateEngineUI(r.value);
    });
  });

  $('ocrSpaceKey').addEventListener('change', () => saveSettings({ ocrSpaceKey: $('ocrSpaceKey').value.trim() }));
  $('ocrLanguage').addEventListener('change', async () => { await saveSettings({ ocrLanguage: $('ocrLanguage').value }); await refreshModelStatus(); });
  $('downloadModel').addEventListener('click', downloadSelectedModel);
  $('getKey').addEventListener('click', () => chrome.tabs.create({ url: 'https://ocr.space/ocrapi/freekey' }));
  $('testKey').addEventListener('click', async () => {
    const out = $('testOut');
    out.className = 'testout';
    out.textContent = 'testing…';
    await saveSettings({ ocrSpaceKey: $('ocrSpaceKey').value.trim() });
    const engine = document.querySelector('input[name=engine]:checked')?.value || 'auto';
    const isApi = engine === 'ocrspace';
    const type = isApi ? 'WEBOCR_TEST_KEY' : 'WEBOCR_RUN';
    if (!isApi) out.textContent = 'testing… (first run loads the AI models)';
    try {
      const r = await chrome.runtime.sendMessage({ type, image: makeTestImage() });
      if (r && r.ok) {
        out.className = 'testout ok';
        out.textContent = `✓ works — read: “${(r.text || '').trim().slice(0, 40)}”`;
      } else {
        out.className = 'testout err';
        out.textContent = `✕ ${r && r.error ? r.error.slice(0, 90) : 'failed'}`;
      }
    } catch (e) {
      out.className = 'testout err';
      out.textContent = '✕ ' + e.message;
    }
  });

  $('targetLang').addEventListener('change', () => saveSettings({ targetLang: $('targetLang').value }));
  $('searchEngine').addEventListener('change', () => saveSettings({ searchEngine: $('searchEngine').value }));
  $('themeToggle').addEventListener('change', () => {
    const theme = $('themeToggle').checked ? 'dark' : 'light';
    applyTheme(theme);
    saveSettings({ theme });
  });
  $('onlineServices').addEventListener('change', () => {
    const enabled = $('onlineServices').checked;
    updateOnlineUI(enabled);
    saveSettings({ onlineServices: enabled });
  });
  $('autoCopy').addEventListener('change', () => saveSettings({ autoCopy: $('autoCopy').checked }));
  $('selTranslate').addEventListener('change', () => saveSettings({ selTranslate: $('selTranslate').checked }));
  $('spellAssist').addEventListener('change', () => {
    updateWritingAssistUI();
    saveSettings({ spellAssist: $('spellAssist').checked });
  });
  ['spellSuggest', 'spellAutoCorrect', 'spellAutoComplete', 'spellLearn'].forEach(id => {
    $(id).addEventListener('change', () => saveSettings({ [id]: $(id).checked }));
  });
  $('spellLanguage').addEventListener('change', () => saveSettings({ spellLanguage: $('spellLanguage').value }));
  $('siteAssist').addEventListener('change', () => {
    const host = $('siteName').textContent;
    const sites = new Set(disabledSites);
    if ($('siteAssist').checked) sites.delete(host); else sites.add(host);
    disabledSites = Array.from(sites).slice(-200);
    saveSettings({ spellDisabledSites: disabledSites });
  });
  $('wordsToggle').addEventListener('click', () => {
    const open = $('wordsPanel').hidden;
    $('wordsPanel').hidden = !open;
    $('wordsToggle').setAttribute('aria-expanded', String(open));
  });
  $('wordsList').addEventListener('click', async e => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    await chrome.runtime.sendMessage({ type: 'ASSIST_WORD', op: 'remove', word: btn.dataset.remove });
    refreshWords();
  });
  $('clearLearned').addEventListener('click', async () => {
    if (!confirm('Forget what LexiLenz learned from your typing? Added and ignored words are kept.')) return;
    await chrome.runtime.sendMessage({ type: 'ASSIST_CLEAR', what: 'learned' });
    refreshWords();
  });
  $('clearWords').addEventListener('click', async () => {
    if (!confirm('Remove all added and ignored words?')) return;
    await chrome.runtime.sendMessage({ type: 'ASSIST_CLEAR', what: 'words' });
    refreshWords();
  });
  $('changeShortcut').addEventListener('click', () => {
    if (shortcutRecording) cancelShortcutRecording();
    else startShortcutRecording();
  });
}

function updateWritingAssistUI() {
  const enabled = $('spellAssist').checked;
  $('writingAssistOptions').classList.toggle('is-disabled', !enabled);
  ['spellSuggest', 'spellAutoCorrect', 'spellAutoComplete', 'spellLearn', 'spellLanguage', 'siteAssist', 'wordsToggle'].forEach(id => {
    $(id).disabled = !enabled;
  });
}

let disabledSites = [];

/* "Use on this site" switch for the active tab. */
async function initSiteToggle() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab && tab.url ? new URL(tab.url) : null;
    if (!url || !/^https?:$/.test(url.protocol)) return;
    $('siteName').textContent = url.hostname;
    $('siteAssist').checked = !disabledSites.includes(url.hostname);
    $('siteRow').hidden = false;
  } catch { /* no active web page */ }
}

/* Added / ignored words and a summary of learned usage. */
async function refreshWords() {
  const data = await chrome.runtime.sendMessage({ type: 'ASSIST_GET' }).catch(() => null);
  if (!data || !data.ok) { $('wordsSummary').textContent = 'Unavailable'; return; }
  const learnedCount = Object.keys(data.learned?.u || {}).length;
  const parts = [];
  if (data.personal.length) parts.push(`${data.personal.length} added`);
  if (data.ignored.length) parts.push(`${data.ignored.length} ignored`);
  if (learnedCount) parts.push(`${learnedCount.toLocaleString()} learned`);
  $('wordsSummary').textContent = parts.join(' · ') || 'None yet';
  const chip = (word, kind) => `<span class="chip ${kind}" title="${kind === 'ignored' ? 'Ignored' : 'Added'}">${safeText(word)}<button type="button" data-remove="${safeText(word)}" aria-label="Remove ${safeText(word)}">×</button></span>`;
  $('wordsList').innerHTML = data.personal.map(w => chip(w, 'added')).join('') + data.ignored.map(w => chip(w, 'ignored')).join('');
}

(async function init() {
  $('ver').textContent = `Version ${chrome.runtime.getManifest().version}`;
  const s = await loadSettings();

  document.querySelectorAll('input[name=engine]').forEach(r => { r.checked = r.value === s.engine; });
  updateEngineUI(s.engine);
  $('ocrSpaceKey').value = s.ocrSpaceKey || '';
  $('ocrLanguage').value = s.ocrLanguage || 'auto';
  $('themeToggle').checked = (s.theme || 'dark') === 'dark';
  applyTheme(s.theme || 'dark');
  $('searchEngine').value = s.searchEngine || 'google';
  $('onlineServices').checked = s.onlineServices !== false;
  updateOnlineUI($('onlineServices').checked);
  $('autoCopy').checked = s.autoCopy !== false;
  $('selTranslate').checked = s.selTranslate !== false;
  $('spellAssist').checked = s.spellAssist !== false;
  $('spellSuggest').checked = s.spellSuggest !== false;
  $('spellAutoCorrect').checked = s.spellAutoCorrect !== false;
  $('spellAutoComplete').checked = s.spellAutoComplete !== false;
  $('spellLearn').checked = s.spellLearn !== false;
  $('spellLanguage').value = ['en-US', 'en-GB'].includes(s.spellLanguage) ? s.spellLanguage : 'auto';
  disabledSites = Array.isArray(s.spellDisabledSites) ? s.spellDisabledSites : [];
  updateWritingAssistUI();

  $('targetLang').innerHTML = TRANSLATE_TARGETS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
  $('targetLang').value = s.targetLang || 'en';

  shortcutValue = String(s.customSnip || 'Alt+Shift+A').trim() || 'Alt+Shift+A';
  renderShortcut();
  wire();
  initSiteToggle();
  refreshWords();
  refreshModelStatus();
})();

function applyTheme(theme) {
  document.body.dataset.theme = theme === 'light' ? 'light' : 'dark';
}

function updateOnlineUI(enabled) {
  $('onlineState').textContent = enabled ? 'Translation, meanings and OCR.space fallback' : 'Off · only offline features work';
  $('onlineDisclosure').classList.toggle('is-disabled', !enabled);
  $('onlineDisclosureText').textContent = enabled
    ? 'Online services allow LexiLenz to send recognized or highlighted text to translation providers, selected words to dictionary/translation services, and images to OCR.space when cloud OCR is selected or local OCR needs fallback. Meaning lookups use your chosen target language. You can disable online services at any time; local OCR packs continue to work.'
    : 'Online translation, dictionary lookups and OCR.space fallback are paused. Installed offline OCR models continue to work locally. Turn this on to restore online features.';
}

function updateEngineUI(engine) {
  // The API key lives in the Language Manager (Online OCR section).
  $('ppocrNote').hidden = engine !== 'ppocr';
  $('onlineEngineNote').hidden = engine !== 'ocrspace';
}


/* Download progress from the offscreen document: show it on the pack's button
   in the Language Manager and in the main-screen status line. */
chrome.runtime.onMessage.addListener(msg => {
  if (!msg || msg.type !== 'MODEL_PACK_PROGRESS' || !busyPacks.has(msg.modelKey)) return;
  const key = msg.modelKey;
  let pct = '';
  if (msg.stage === 'complete') pct = '100%';
  else if (msg.kind === 'model' && msg.total > 0) pct = `${Math.min(100, Math.round(msg.received / msg.total * 100))}%`;
  else if (msg.stage !== 'starting') return;
  if (pct) packProgress.set(key, pct);
  const label = `${busyPacks.get(key)}${pct ? ' ' + pct : '…'}`;
  const btn = document.querySelector(`[data-busy-key="${CSS.escape(key)}"]`);
  if (btn) btn.textContent = label;
  if (key === activeModelKey) {
    $('downloadModel').textContent = label;
    setModelStatus(msg.stage === 'complete' ? 'Verifying download…' : 'Downloading…', 'progress');
  }
});
