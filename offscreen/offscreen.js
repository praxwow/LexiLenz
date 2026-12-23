/* =========================================================================
 * LexiLenz — offline OCR runtime (offscreen document)
 * Recognition models are optional, user-managed IndexedDB packs. The shared
 * detector and inference runtime remain installed with the extension.
 * ========================================================================= */

let ortModule = null;
let paddleModule = null;
let detectorBuffer = null;
let activeService = null;
let activeServiceKey = '';
let initPromise = null;

const HF_BASE = 'https://huggingface.co/OllmOne/PP-OCRv5/resolve/c829ee2/';
const STARTER_BASE = 'https://huggingface.co/x3zvawq/paddleocr-js-onnx/resolve/51c2133/ppocr_v5_mobile/';
const MODEL_PACKS = {
  default: { label: 'Chinese (Simplified & Traditional) · English · Japanese', shortLabel: 'Chinese · English · Japanese', model: 'PP-OCRv5_mobile_rec_infer.onnx', dict: 'ppocrv5_dict.txt', base: STARTER_BASE, revision: '51c2133', license: 'Apache-2.0', modelSha256: '86b1f8bffa31748e0d6364a98af983bbd33b92523141d4a02fa587b4b66b54af', dictSha256: '7680a8a77c6617aba27bc9c52d320f451ae7871613a43b5358ac4a68c88d87c0', description: 'Starter recognition model for Chinese, English and Japanese.' },
  arabic: { label: 'Arabic · Persian · Urdu · Sindhi', model: 'arabic_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_arabic_dict.txt', reverseText: true },
  cyrillic: { label: 'Cyrillic languages', model: 'cyrillic_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_cyrillic_dict.txt' },
  devanagari: { label: 'Devanagari · Hindi · Marathi · Nepali · Sanskrit · Maithili · Konkani', model: 'devanagari_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_devanagari_dict.txt' },
  greek: { label: 'Greek', model: 'el_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_el_dict.txt' },
  english: { label: 'English', model: 'en_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_en_dict.txt' },
  eslav: { label: 'East Slavic · Russian · Ukrainian · Belarusian', model: 'eslav_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_eslav_dict.txt' },
  korean: { label: 'Korean', model: 'korean_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_korean_dict.txt' },
  latin: { label: 'Latin-script languages · 40+', model: 'latin_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_latin_dict.txt' },
  tamil: { label: 'Tamil', model: 'ta_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_ta_dict.txt' },
  telugu: { label: 'Telugu', model: 'te_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_te_dict.txt' },
  thai: { label: 'Thai', model: 'th_pp-ocrv5_mobile_rec.onnx', dict: 'ppocrv5_th_dict.txt' }
};

const LANGUAGE_TO_PACK = {
  ar: 'arabic', fa: 'arabic', ur: 'arabic', sd: 'arabic', ps: 'arabic', ug: 'arabic', ku: 'arabic', bal: 'arabic',
  hi: 'devanagari', mr: 'devanagari', ne: 'devanagari', sa: 'devanagari', mai: 'devanagari', bho: 'devanagari', gom: 'devanagari', bh: 'devanagari', mah: 'devanagari',
  ta: 'tamil', te: 'telugu',
  en: 'english', fr: 'latin', de: 'latin', es: 'latin', it: 'latin', pt: 'latin', nl: 'latin', pl: 'latin', cs: 'latin', cy: 'latin', da: 'latin', et: 'latin', ga: 'latin', hr: 'latin', hu: 'latin', id: 'latin', ms: 'latin', vi: 'latin', sw: 'latin', tl: 'latin', tr: 'latin', af: 'latin', bs: 'latin', uz: 'latin', ro: 'latin', sk: 'latin', sl: 'latin', sq: 'latin', sv: 'latin', no: 'latin', fi: 'latin', is: 'latin', lt: 'latin', lv: 'latin', mt: 'latin', ca: 'latin', eu: 'latin', gl: 'latin', lb: 'latin', rm: 'latin', qu: 'latin', oc: 'latin', mi: 'latin',
  ru: 'eslav', uk: 'eslav', be: 'eslav', bg: 'cyrillic', sr: 'cyrillic', mk: 'cyrillic', kk: 'cyrillic', ky: 'cyrillic', tg: 'cyrillic', tt: 'cyrillic', cv: 'cyrillic', ba: 'cyrillic', mhr: 'cyrillic', mo: 'cyrillic', udm: 'cyrillic', kv: 'cyrillic', os: 'cyrillic', bua: 'cyrillic', xal: 'cyrillic', tyv: 'cyrillic', sah: 'cyrillic', kaa: 'cyrillic', av: 'cyrillic', dar: 'cyrillic', inh: 'cyrillic', ce: 'cyrillic', lki: 'cyrillic', lez: 'cyrillic', tab: 'cyrillic', ab: 'cyrillic', ady: 'cyrillic', kbd: 'cyrillic',
  ko: 'korean', el: 'greek', th: 'thai'
};

function packForLanguage(language) {
  if (!language || language === 'auto') return 'default';
  if (language === 'ja' || language === 'zh' || language === 'zh-CN' || language === 'zh-TW') return 'default';
  return LANGUAGE_TO_PACK[language] || 'online';
}

function openPackDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('pixlenz-language-packs', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open language-pack storage.'));
  });
}

async function idbGet(key) {
  const db = await openPackDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('packs', 'readonly').objectStore('packs').get(key);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

async function idbPut(value) {
  const db = await openPackDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').put(value);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function idbAll() {
  const db = await openPackDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('packs', 'readonly').objectStore('packs').getAll();
    req.onsuccess = () => { db.close(); resolve(req.result || []); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

async function idbDelete(key) {
  const db = await openPackDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').delete(key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

async function fetchWithProgress(url, modelKey, kind, cacheMode = 'force-cache') {
  const response = await fetch(url, { cache: cacheMode, credentials: 'omit' });
  if (!response.ok) throw new Error(`Language model download failed (${response.status}).`);
  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body || !response.body.getReader) return await response.arrayBuffer();
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  let lastReport = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    const now = Date.now();
    if (now - lastReport > 250) {   // a few progress messages per second, not one per chunk
      lastReport = now;
      chrome.runtime.sendMessage({ type: 'MODEL_PACK_PROGRESS', modelKey, kind, received, total }).catch(() => {});
    }
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes.buffer;
}

/* One download per pack at a time (settings and an auto-install can overlap). */
const downloadsInFlight = new Map();
function downloadPack(modelKey, forceUpdate = false) {
  if (!downloadsInFlight.has(modelKey)) {
    downloadsInFlight.set(modelKey, downloadPackNow(modelKey, forceUpdate).finally(() => downloadsInFlight.delete(modelKey)));
  }
  return downloadsInFlight.get(modelKey);
}

async function downloadPackNow(modelKey, forceUpdate) {
  const cfg = MODEL_PACKS[modelKey];
  if (!cfg) throw new Error('Unknown offline language pack.');
  const effectiveRevision = cfg.revision || 'c829ee2';
  const existing = await idbGet(modelKey);
  if (existing?.model && existing?.dict && !forceUpdate && existing.revision === effectiveRevision) {
    return { ok: true, installed: true, unchanged: true, modelKey, label: cfg.label };
  }
  chrome.runtime.sendMessage({ type: 'MODEL_PACK_PROGRESS', modelKey, stage: 'starting' }).catch(() => {});
  const base = cfg.base || HF_BASE;
  const [model, dictBuffer] = await Promise.all([
    fetchWithProgress(base + cfg.model, modelKey, 'model', forceUpdate ? 'no-store' : 'force-cache'),
    fetchWithProgress(base + cfg.dict, modelKey, 'dictionary', forceUpdate ? 'no-store' : 'force-cache')
  ]);
  const dict = new TextDecoder().decode(dictBuffer);
  if (model.byteLength < 1000000 || !dict.trim() || dict.trim().split(/\r?\n/).filter(Boolean).length < 20) {
    throw new Error('Downloaded language pack is incomplete or invalid. The existing installed version has been kept.');
  }
  if (cfg.modelSha256 && (await sha256Hex(model)) !== cfg.modelSha256) throw new Error('Model checksum verification failed. The existing installed version has been kept.');
  if (cfg.dictSha256 && (await sha256Hex(dictBuffer)) !== cfg.dictSha256) throw new Error('Dictionary checksum verification failed. The existing installed version has been kept.');
  // Atomic IndexedDB put: the prior pack remains available until validation finishes.
  await idbPut({ key: modelKey, model, dict, label: cfg.label, modelFile: cfg.model, dictFile: cfg.dict, revision: effectiveRevision, license: cfg.license || 'Apache-2.0', installedAt: existing?.installedAt || Date.now(), updatedAt: Date.now(), bytes: model.byteLength + dictBuffer.byteLength });
  if (activeService && activeServiceKey === modelKey) { try { await activeService.destroy(); } catch {} activeService = null; activeServiceKey = ''; }
  chrome.runtime.sendMessage({ type: 'MODEL_PACK_PROGRESS', modelKey, stage: 'complete' }).catch(() => {});
  return { ok: true, installed: true, modelKey, label: cfg.label, bytes: model.byteLength + dictBuffer.byteLength, revision: effectiveRevision };
}

async function listManagedPacks() {
  const stored = await idbAll();
  const byKey = new Map(stored.map(item => [item.key, item]));
  return Object.entries(MODEL_PACKS).map(([key, cfg]) => {
    const item = byKey.get(key);
    return { key, label: cfg.label, shortLabel: cfg.shortLabel || cfg.label, description: cfg.description || '', revision: cfg.revision || 'c829ee2', license: cfg.license || 'Apache-2.0', installed: !!(item?.model && item?.dict), bytes: item?.model?.byteLength ? item.model.byteLength + new Blob([item.dict || '']).size : 0, installedAt: item?.installedAt || 0, installedRevision: item?.revision || '', updateAvailable: !!(item?.model && item?.revision !== (cfg.revision || 'c829ee2')) };
  });
}

async function deleteManagedPack(modelKey) {
  if (!MODEL_PACKS[modelKey]) throw new Error('Unknown language pack.');
  if (activeService && activeServiceKey === modelKey) {
    try { await activeService.destroy(); } catch { /* release ONNX sessions before deletion */ }
    activeService = null;
    activeServiceKey = '';
  }
  await idbDelete(modelKey);
  return { ok: true, modelKey, deleted: true };
}

async function invalidateManagedPack(modelKey) {
  if (!MODEL_PACKS[modelKey]) throw new Error('Unknown language pack.');
  if (activeService && activeServiceKey === modelKey) {
    try { await activeService.destroy(); } catch { /* release cached model session */ }
    activeService = null;
    activeServiceKey = '';
  }
  return { ok: true, modelKey, invalidated: true };
}

async function getRuntime() {
  if (ortModule && paddleModule && detectorBuffer) return;
  if (!initPromise) {
    initPromise = (async () => {
      ortModule = await import(chrome.runtime.getURL('vendor/ort/ort.wasm.bundle.min.mjs'));
      try {
        ortModule.env.wasm.numThreads = 1;
        ortModule.env.wasm.proxy = false;
        ortModule.env.wasm.wasmPaths = chrome.runtime.getURL('vendor/ort/');
        ortModule.env.wasm.wasmBinary = await fetch(chrome.runtime.getURL('vendor/ort/ort-wasm-simd-threaded.wasm')).then(r => r.arrayBuffer());
      } catch { /* keep runtime defaults */ }
      paddleModule = await import(chrome.runtime.getURL('vendor/paddleocr/index.mjs'));
      detectorBuffer = await fetch(chrome.runtime.getURL('vendor/models/PP-OCRv5_mobile_det_infer.onnx')).then(r => {
        if (!r.ok) throw new Error('Bundled text detector is missing.');
        return r.arrayBuffer();
      });
    })().catch(e => { initPromise = null; throw e; });
  }
  return initPromise;
}

async function getService(language) {
  await getRuntime();
  const modelKey = packForLanguage(language);
  if (modelKey === 'online') throw new Error('No compatible offline model is available for this script. Install a supported pack or enable Online services and configure OCR.space.');
  if (activeService && activeServiceKey === modelKey) return activeService;

  if (activeService) {
    try { await activeService.destroy(); } catch { /* release old model sessions */ }
    activeService = null;
    activeServiceKey = '';
  }

  let recBuffer, dictText, reverseText = false;
  const pack = await idbGet(modelKey);
  if (!pack?.model || !pack?.dict) {
    const label = MODEL_PACKS[modelKey]?.label || 'Selected language';
    const error = new Error(`${label} offline model is not installed. Open LexiLenz Language Manager and install this pack first.`);
    error.missingPack = modelKey;
    throw error;
  }
  recBuffer = pack.model;
  dictText = pack.dict;
  reverseText = !!MODEL_PACKS[modelKey]?.reverseText;

  activeService = await paddleModule.PaddleOcrService.createInstance({
    ort: ortModule,
    modelPreset: 'PP-OCRv5_mobile',
    detection: { modelBuffer: detectorBuffer },
    recognition: {
      modelBuffer: recBuffer,
      charactersDictionary: paddleModule.parseRecognitionDictionary(dictText),
      channelOrder: 'bgr',
      outputSelectionStrategy: 'ctc-logits',
      imageHeight: 48,
      imageWidth: 320,
      useSpaceChar: true,
      reverseText
    }
  });
  activeServiceKey = modelKey;
  return activeService;
}

/* dataURL -> { width, height, data: RGBA Uint8Array } */
function pixelsFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height);
        resolve({ width: c.width, height: c.height, data: d.data });
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('image decode failed'));
    img.src = dataUrl;
  });
}

async function handleOCR(msg) {
  const reply = payload => chrome.runtime.sendMessage({ type: 'OCR_RESULT', requestId: msg.requestId, ...payload }).catch(() => {});
  try {
    const svc = await getService(msg.ocrLanguage || 'auto');
    const pixels = await pixelsFromDataUrl(msg.image);
    let detectedCount = 0;
    let recIndex = 0;
    const results = await svc.recognize(pixels, {
      onProgress: ev => {
        let status = '';
        let progress = null;
        if (ev && ev.type === 'det') {
          status = 'detecting text · ' + (ev.stage || '');
          if (ev.stage === 'postprocess' && typeof ev.detectedCount === 'number') detectedCount = ev.detectedCount;
        } else if (ev && ev.type === 'rec') {
          if (ev.stage === 'item') {
            recIndex += 1;
            status = 'reading text · line ' + recIndex + (detectedCount ? '/' + detectedCount : '');
            if (detectedCount > 0) progress = recIndex / detectedCount;
          } else status = 'reading text · ' + (ev.stage || '');
        }
        if (status) chrome.runtime.sendMessage({ type: 'OCR_PROGRESS', tabId: msg.tabId, status, progress }).catch(() => {});
      }
    });
    const out = svc.processRecognition(results);
    reply({ text: (out && out.text) || '', confidence: (out && Number.isFinite(out.confidence)) ? out.confidence : 0 });
  } catch (e) { reply({ error: String((e && e.message) || e), missingPack: e && e.missingPack }); }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  const trustedBackground = !!(sender && sender.id === chrome.runtime.id && !sender.tab);
  if (msg.type === 'OCR_RUN' && msg.requestId) { handleOCR(msg); return false; }
  if (msg.type === 'MODEL_PACK_DOWNLOAD') {
    if (!trustedBackground) { sendResponse({ ok: false, error: 'Language-pack downloads must be requested through LexiLenz settings.' }); return false; }
    downloadPack(msg.modelKey, !!msg.forceUpdate).then(result => sendResponse(result)).catch(e => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }
  if (msg.type === 'MODEL_PACK_STATUS') {
    if (!trustedBackground) { sendResponse({ ok: false, error: 'Unavailable.' }); return false; }
    (async () => {
      try {
        const key = msg.modelKey;
        if (!MODEL_PACKS[key]) { sendResponse({ ok: true, installed: false, unsupported: true }); return; }
        const pack = await idbGet(key);
        sendResponse({ ok: true, installed: !!(pack?.model && pack?.dict), label: MODEL_PACKS[key].label, revision: pack?.revision || '', currentRevision: MODEL_PACKS[key].revision || 'c829ee2' });
      } catch (e) { sendResponse({ ok: false, error: e?.message || String(e) }); }
    })();
    return true;
  }
  if (msg.type === 'MODEL_PACK_LIST') {
    if (!trustedBackground) { sendResponse({ ok: false, error: 'Unavailable.' }); return false; }
    listManagedPacks().then(packs => sendResponse({ ok: true, packs })).catch(e => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }
  if (msg.type === 'MODEL_PACK_DELETE') {
    if (!trustedBackground) { sendResponse({ ok: false, error: 'Unavailable.' }); return false; }
    deleteManagedPack(msg.modelKey).then(result => sendResponse(result)).catch(e => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }
  if (msg.type === 'MODEL_PACK_INVALIDATE') {
    if (!trustedBackground) { sendResponse({ ok: false, error: 'Unavailable.' }); return false; }
    invalidateManagedPack(msg.modelKey).then(result => sendResponse(result)).catch(e => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }
  return false;
});
