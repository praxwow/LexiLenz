/* =========================================================================
 * LexiLenz — Writing Assist
 * Offline English spelling suggestions, conservative typo correction and
 * word autocomplete for editable fields on web pages and the LexiLenz card.
 * Uses the bundled Typo.js engine and en_US Hunspell dictionary. No typed
 * text is sent anywhere; dictionary files are read from this extension.
 * ========================================================================= */
(() => {
  if (window.__pixlenzSpellAssistLoaded) return;
  window.__pixlenzSpellAssistLoaded = true;

  const DEFAULTS = {
    spellAssist: true,
    spellSuggest: true,
    spellAutoCorrect: true,
    spellAutoComplete: true,
    spellLanguage: 'en-US'
  };
  const SETTING_KEYS = Object.keys(DEFAULTS);
  const PERSONAL_KEY = 'pixlenzSpellPersonalWords';
  const IGNORED_KEY = 'pixlenzSpellIgnoredWords';
  const MAX_SUGGESTIONS = 5;
  const MAX_COMPLETIONS = 5;
  const MAX_PERSONAL_WORDS = 2000;
  const MAX_SUGGEST_WORD = 32;
  const SUGGEST_CACHE_LIMIT = 400;
  const SUGGEST_LETTERS = "abcdefghijklmnopqrstuvwxyz'";
  const MANROPE_FONT_PATH = 'vendor/fonts/manrope-latin.woff2';

  /* Only clear misspellings are auto-corrected. Ambiguous words (its/it's,
   * then/than, cant/can't, etc.) are deliberately absent. */
  const TYPO_MAP = Object.freeze({
    teh: 'the', adn: 'and', taht: 'that', thta: 'that', hte: 'the',
    recieve: 'receive', recieved: 'received', recieving: 'receiving',
    seperate: 'separate', seperated: 'separated', definately: 'definitely',
    definatly: 'definitely', occured: 'occurred', occuring: 'occurring',
    occurance: 'occurrence', occurrance: 'occurrence', hierachy: 'hierarchy',
    untill: 'until', becuase: 'because', becasue: 'because', bceause: 'because',
    thier: 'their', freind: 'friend', freinds: 'friends', beleive: 'believe',
    beleived: 'believed', belive: 'believe', acheive: 'achieve',
    acheived: 'achieved', acomodate: 'accommodate', acommodate: 'accommodate',
    adress: 'address', agressive: 'aggressive',
    apparant: 'apparent', appearence: 'appearance', arguement: 'argument',
    begining: 'beginning', calender: 'calendar', cemetary: 'cemetery',
    changable: 'changeable', collegue: 'colleague', comming: 'coming',
    committe: 'committee', comparision: 'comparison', concious: 'conscious',
    curiousity: 'curiosity', decison: 'decision', definate: 'definite',
    desparate: 'desperate', diffrent: 'different', dissappear: 'disappear',
    embarass: 'embarrass', embarassed: 'embarrassed', enviroment: 'environment',
    existance: 'existence', familar: 'familiar', finaly: 'finally',
    foriegn: 'foreign', fourty: 'forty', goverment: 'government',
    gaurd: 'guard', happend: 'happened', harrass: 'harass',
    immediatly: 'immediately', independant: 'independent', knowlege: 'knowledge',
    liason: 'liaison', libary: 'library', lisence: 'license', mabey: 'maybe',
    maintainance: 'maintenance', managment: 'management', millenium: 'millennium',
    neccessary: 'necessary', necesary: 'necessary', noticable: 'noticeable',
    occassion: 'occasion', occurence: 'occurrence', offical: 'official',
    oppurtunity: 'opportunity', parliment: 'parliament', persistant: 'persistent',
    posession: 'possession', prefered: 'preferred', priviledge: 'privilege',
    probaly: 'probably', proffesional: 'professional', pronounciation: 'pronunciation',
    publically: 'publicly', questionaire: 'questionnaire', realy: 'really',
    recomend: 'recommend', recomendation: 'recommendation', refered: 'referred',
    relevent: 'relevant', religous: 'religious', remeber: 'remember',
    resemblence: 'resemblance', resistence: 'resistance', rythym: 'rhythm',
    scedule: 'schedule', secratary: 'secretary', sieze: 'seize',
    similiar: 'similar', sincerly: 'sincerely', speach: 'speech',
    succesful: 'successful', sucessful: 'successful', supercede: 'supersede',
    surprize: 'surprise', temprature: 'temperature', tendancy: 'tendency',
    threshhold: 'threshold', tommorow: 'tomorrow', tounge: 'tongue',
    truely: 'truly', twelth: 'twelfth', tyrany: 'tyranny',
    unfortunatly: 'unfortunately', vaccum: 'vacuum', vegtable: 'vegetable',
    vehical: 'vehicle', visable: 'visible', wierd: 'weird', writting: 'writing',
    yatch: 'yacht', jsut: 'just', wnat: 'want', woudl: 'would',
    coudl: 'could', shoudl: 'should', shuold: 'should', wodner: 'wonder',
    alot: 'a lot', aswell: 'as well', atleast: 'at least', eachother: 'each other',
    incase: 'in case', infront: 'in front', ofcourse: 'of course',
    noone: 'no one', thankyou: 'thank you', everytime: 'every time',
    dont: "don't", doesnt: "doesn't", isnt: "isn't", wasnt: "wasn't",
    werent: "weren't", couldnt: "couldn't", wouldnt: "wouldn't",
    shouldnt: "shouldn't", didnt: "didn't", hasnt: "hasn't",
    havent: "haven't", hadnt: "hadn't", arent: "aren't",
    youre: "you're", theyre: "they're", weve: "we've"
  });

  /* Common words are ranked ahead of the rest for autocomplete. */
  const COMMON_WORDS = [
    'the', 'of', 'and', 'to', 'a', 'in', 'for', 'is', 'on', 'that', 'by', 'this',
    'with', 'you', 'it', 'not', 'or', 'be', 'are', 'from', 'at', 'as', 'your',
    'all', 'have', 'new', 'more', 'an', 'was', 'we', 'will', 'home', 'can', 'us',
    'about', 'if', 'page', 'my', 'has', 'search', 'free', 'but', 'our', 'one',
    'other', 'do', 'no', 'information', 'time', 'they', 'site', 'he', 'up', 'may',
    'what', 'which', 'their', 'news', 'out', 'use', 'any', 'there', 'see', 'only',
    'so', 'his', 'when', 'contact', 'here', 'business', 'who', 'web', 'also', 'now',
    'help', 'get', 'view', 'online', 'first', 'been', 'would', 'how', 'were', 'me',
    'services', 'some', 'these', 'click', 'its', 'like', 'service', 'than', 'find',
    'price', 'date', 'back', 'top', 'people', 'had', 'list', 'name', 'just', 'over',
    'state', 'year', 'day', 'into', 'email', 'two', 'health', 'world', 'next',
    'used', 'go', 'work', 'last', 'most', 'products', 'music', 'buy', 'data',
    'make', 'them', 'should', 'product', 'system', 'post', 'her', 'city', 'add',
    'policy', 'number', 'such', 'please', 'available', 'copyright', 'support',
    'message', 'after', 'best', 'software', 'then', 'good', 'video', 'well',
    'where', 'info', 'rights', 'public', 'books', 'high', 'school', 'through',
    'each', 'links', 'she', 'review', 'years', 'order', 'very', 'privacy', 'book',
    'items', 'company', 'read', 'group', 'need', 'many', 'user', 'said', 'does',
    'set', 'under', 'general', 'research', 'university', 'mail', 'full', 'map',
    'reviews', 'program', 'life', 'know', 'games', 'way', 'days', 'management',
    'part', 'could', 'great', 'united', 'hotel', 'real', 'item', 'international',
    'center', 'must', 'store', 'travel', 'comments', 'made', 'development',
    'report', 'off', 'member', 'details', 'line', 'terms', 'before', 'hotels',
    'did', 'send', 'type', 'because', 'local', 'those', 'using', 'results',
    'office', 'education', 'national', 'car', 'design', 'take', 'posted',
    'internet', 'address', 'community', 'within', 'states', 'area', 'want',
    'phone', 'shipping', 'reserved', 'subject', 'between', 'forum', 'family',
    'long', 'based', 'code', 'show', 'even', 'black', 'check', 'special',
    'prices', 'website', 'index', 'being', 'women', 'much', 'sign', 'file',
    'link', 'open', 'today', 'technology', 'south', 'case', 'project', 'same',
    'pages', 'version', 'section', 'own', 'found', 'sports', 'house', 'related',
    'security', 'both', 'county', 'american', 'photo', 'game', 'members',
    'power', 'while', 'care', 'network', 'down', 'computer', 'systems', 'three',
    'total', 'place', 'end', 'following', 'download', 'him', 'without', 'per',
    'access', 'think', 'north', 'resources', 'current', 'posts', 'big', 'media',
    'law', 'control', 'water', 'history', 'pictures', 'size', 'art', 'personal',
    'since', 'including', 'guide', 'shop', 'directory', 'board', 'location',
    'change', 'white', 'text', 'small', 'rating', 'rate', 'government', 'children',
    'during', 'usa', 'return', 'students', 'shopping', 'account', 'times', 'sites',
    'level', 'digital', 'profile', 'previous', 'form', 'events', 'love', 'old',
    'john', 'main', 'call', 'hours', 'image', 'department', 'title', 'description',
    'non', 'insurance', 'another', 'why', 'shall', 'property', 'class', 'cd',
    'still', 'money', 'quality', 'every', 'listing', 'content', 'country',
    'private', 'little', 'visit', 'save', 'tools', 'low', 'reply', 'customer',
    'december', 'compare', 'movies', 'include', 'college', 'value', 'article',
    'york', 'man', 'card', 'jobs', 'provide', 'food', 'source', 'author',
    'different', 'press', 'learn', 'sale', 'around', 'print', 'course', 'job',
    'canada', 'process', 'teen', 'room', 'stock', 'training', 'too', 'credit',
    'point', 'join', 'science', 'men', 'categories', 'advanced', 'west', 'sales',
    'look', 'english', 'left', 'team', 'estate', 'box', 'conditions', 'select',
    'windows', 'photos', 'gay', 'thread', 'week', 'category', 'note', 'live',
    'large', 'gallery', 'table', 'register', 'however', 'june', 'october',
    'november', 'market', 'library', 'really', 'action', 'start', 'series',
    'model', 'features', 'air', 'industry', 'plan', 'human', 'provided', 'yes',
    'required', 'second', 'hot', 'costs', 'movie', 'forums', 'march', 'la',
    'september', 'better', 'say', 'questions', 'july', 'yahoo', 'going', 'medical',
    'test', 'friend', 'come', 'dec', 'server', 'pc', 'study', 'application',
    'cart', 'staff', 'articles', 'feedback', 'again', 'play', 'looking', 'issues',
    'april', 'never', 'users', 'complete', 'street', 'topic', 'comment', 'financial',
    'things', 'working', 'against', 'standard', 'tax', 'person', 'below', 'mobile',
    'less', 'got', 'blog', 'party', 'payment', 'equipment', 'login', 'student',
    'let', 'programs', 'offers', 'legal', 'above', 'recent', 'park', 'stores',
    'side', 'act', 'problem', 'red', 'give', 'memory', 'performance', 'social',
    'q', 'august', 'quote', 'language', 'story', 'sell', 'options', 'experience',
    'rates', 'create', 'key', 'body', 'young', 'america', 'important', 'field',
    'few', 'east', 'paper', 'single', 'age', 'activities', 'club', 'example',
    'girls', 'additional', 'password', 'latest', 'something', 'road', 'gift',
    'question', 'changes', 'night', 'hard', 'texas', 'four', 'poker', 'status',
    'browse', 'issue', 'range', 'building', 'seller', 'court', 'february',
    'always', 'result', 'audio', 'light', 'write', 'war', 'novel', 'offer',
    'blue', 'groups', 'easy', 'given', 'files', 'event', 'release', 'analysis',
    'request', 'fax', 'china', 'making', 'picture', 'needs', 'possible', 'might',
    'professional', 'yet', 'month', 'major', 'star', 'areas', 'future', 'space',
    'committee', 'hand', 'sun', 'cards', 'problems', 'london', 'washington',
    'meeting', 'rss', 'become', 'interest', 'child', 'keep', 'enter', 'share',
    'similar', 'garden', 'schools', 'million', 'added', 'reference', 'companies',
    'listed', 'baby', 'learning', 'energy', 'run', 'delivery', 'net', 'popular',
    'term', 'film', 'stories', 'put', 'computers', 'journal', 'reports', 'co',
    'try', 'welcome', 'central', 'images', 'president', 'notice', 'god', 'original',
    'head', 'radio', 'until', 'cell', 'color', 'self', 'council', 'away', 'includes',
    'track', 'australia', 'discussion', 'archive', 'once', 'others', 'entertainment',
    'agreement', 'format', 'least', 'society', 'months', 'log', 'safety', 'friends',
    'sure', 'faq', 'trade', 'edition', 'cars', 'messages', 'marketing', 'tell',
    'further', 'updated', 'association', 'able', 'nice', 'trying', 'notes',
    'relative', 'says', 'forward', 'safe'
  ];

  const SENSITIVE_HINTS = /(?:pass(?:word|wd|code|phrase)|pwd|e-?mail|user(?:name|[\s_-]?id)|login|log[\s_-]?in|sign[\s_-]?in|accounts?(?:[\s_-]|$)|card(?:[\s_-]?(?:number|no|holder))?|credit[\s_-]?card|cc[\s_-]?(?:num|number|csc|cvv|exp)|cvv|cvc|otp|one[\s_-]?time(?:[\s_-]?code)?|2fa|mfa|(?:^|[\s_-])auth(?:entication|orization)?(?:[\s_-]|$)|access[\s_-]?token|api[\s_-]?key|secrets?(?:[\s_-]|$)|ssn|social[\s_-]?security|tax[\s_-]?id|phone|mobile|telephone|\btel\b|street[\s_-]?address|postal[\s_-]?code|zip[\s_-]?code|iban|swift|routing[\s_-]?number|coupon|promo[\s_-]?code)/i;
  const SENSITIVE_AUTOCOMPLETE = /password|email|username|one-time-code|cc-|tel|street-address|postal-code|organization|given-name|family-name|(?:^|\s)name(?:\s|$)/i;
  const CODE_EDITOR_SELECTOR = [
    '.monaco-editor', '.monaco-diff-editor', '.CodeMirror', '.cm-editor', '.cm-content',
    '.ace_editor', '.ace_content', '.ace_text-input', 'pre[contenteditable]',
    'code[contenteditable]', '[data-mode="ace"]', '[data-gramm="false"]'
  ].join(',');

  const WORD_CHAR = /[A-Za-z'’\-]/;
  const OVERLAY_ID = 'pixlenz-spellassist-host';

  let settings = { ...DEFAULTS };
  let personal = new Set();
  let ignored = new Set();
  let prefsPromise = null;

  let dictionary = null;
  let dictionaryPromise = null;
  let dictionaryWarned = false;
  let completionWords = null;
  let fontPromise = null;
  const commonRank = new Map();
  const suggestCache = new Map();

  let shadowHost = null;
  let shadowRoot = null;
  let ui = null;
  let active = null;
  let activeIndex = 0;
  let evalTimer = 0;
  let evalToken = 0;
  let focusedField = null;
  let composing = false;
  let replacing = false;
  let replacementUntil = 0;

  let toastTimer = 0;
  let lastUndo = null;

  const attached = new WeakSet();

  /* ------------------------------------------------------------------ */
  /* settings and personal word lists                                    */
  /* ------------------------------------------------------------------ */

  function cleanWordList(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    const seen = new Set();
    for (const raw of value) {
      const word = String(raw == null ? '' : raw).trim().toLowerCase();
      if (!word || word.length > 40) continue;
      if (!/^[a-z][a-z'’ -]*$/.test(word)) continue;
      if (seen.has(word)) continue;
      seen.add(word);
      out.push(word);
      if (out.length >= MAX_PERSONAL_WORDS) break;
    }
    return out;
  }

  function applySettings(values) {
    if (!values || typeof values !== 'object') return;
    const has = key => Object.prototype.hasOwnProperty.call(values, key);
    if (has('spellAssist')) settings.spellAssist = values.spellAssist !== false;
    if (has('spellSuggest')) settings.spellSuggest = values.spellSuggest !== false;
    if (has('spellAutoCorrect')) settings.spellAutoCorrect = values.spellAutoCorrect !== false;
    if (has('spellAutoComplete')) settings.spellAutoComplete = values.spellAutoComplete !== false;
    if (has('spellLanguage') && typeof values.spellLanguage === 'string') settings.spellLanguage = values.spellLanguage;
    if (has(PERSONAL_KEY)) personal = new Set(cleanWordList(values[PERSONAL_KEY]));
    if (has(IGNORED_KEY)) ignored = new Set(cleanWordList(values[IGNORED_KEY]));
  }

  function ensurePrefs() {
    if (!prefsPromise) {
      prefsPromise = (async () => {
        try {
          applySettings(await chrome.storage.sync.get(DEFAULTS));
        } catch {
          try { applySettings(await chrome.storage.local.get(DEFAULTS)); } catch { /* defaults stay in place */ }
        }
        // Personal and ignored words are device-local: the sync area caps a
        // single item at 8 KB, which a larger personal dictionary can exceed.
        try {
          applySettings(await chrome.storage.local.get({ [PERSONAL_KEY]: [], [IGNORED_KEY]: [] }));
        } catch { /* start with empty word lists */ }
      })();
    }
    return prefsPromise;
  }

  async function saveWordList(key, set) {
    const words = Array.from(set).slice(-MAX_PERSONAL_WORDS);
    try {
      await chrome.storage.local.set({ [key]: words });
    } catch {
      try { await chrome.storage.sync.set({ [key]: words }); } catch { /* keep the in-memory list */ }
    }
  }

  function onStorageChanged(changes, areaName) {
    if (!changes || (areaName !== 'sync' && areaName !== 'local')) return;
    const next = {};
    let relevant = false;
    for (const key of [...SETTING_KEYS, PERSONAL_KEY, IGNORED_KEY]) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        next[key] = changes[key].newValue;
        relevant = true;
      }
    }
    if (!relevant) return;

    applySettings(next);

    if (!settings.spellAssist) {
      hidePopup();
      hideToast();
      return;
    }
    if ((!settings.spellSuggest && !settings.spellAutoComplete) && !settings.spellAutoCorrect) {
      hidePopup();
      return;
    }
    if (active && active.el) {
      const el = active.el;
      hidePopup();
      scheduleEvaluate(el);
    } else if (focusedField && isFocused(focusedField)) {
      scheduleEvaluate(focusedField);
    }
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
    if (el.isContentEditable) return 'contenteditable';
    return '';
  }

  function kindOf(el) {
    const kind = directKind(el);
    if (kind) return kind;
    if (el && el.closest) {
      const host = el.closest('[contenteditable]:not([contenteditable="false"])');
      if (host && host.isContentEditable) return 'contenteditable';
    }
    return '';
  }

  // Gmail's compose editor commonly sets spellcheck="false" because Gmail
  // manages its own native spell-check UI. LexiLenz should still be allowed to
  // provide its own local Writing Assist in that specific message body.
  function isGmailComposeField(el) {
    try {
      const host = location.hostname.toLowerCase();
      if (host !== 'mail.google.com' && host !== 'gmail.com' && !host.endsWith('.googlemail.com')) return false;
      if (!el || !el.isContentEditable) return false;
      const label = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      const classes = typeof el.className === 'string' ? el.className : '';
      return label === 'message body'
        || el.matches('[g_editable="true"]')
        || /(?:^|\s)LW-avf(?:\s|$)/.test(classes)
        || el.matches('[contenteditable="true"][aria-multiline="true"][role="textbox"]');
    } catch {
      return false;
    }
  }

  // WhatsApp Web's message composer is a contenteditable textbox. Keep the
  // exception narrowly scoped to the actual message composer, not search or
  // contact fields, and allow its spellcheck=false attribute.
  function isWhatsAppMessageField(el) {
    try {
      if (location.hostname.toLowerCase() !== 'web.whatsapp.com') return false;
      if (!el || !el.isContentEditable) return false;
      const label = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      const placeholder = (el.getAttribute('data-placeholder') || el.getAttribute('aria-placeholder') || '').trim().toLowerCase();
      const role = (el.getAttribute('role') || '').toLowerCase();
      const dataTab = el.getAttribute('data-tab') || '';
      const hasMessageLabel = /^(type a message|message)$/i.test(label)
        || /^(type a message|message)$/i.test(placeholder);
      const isWhatsAppTextbox = role === 'textbox'
        && (el.matches('[contenteditable="true"]') || el.matches('[contenteditable=""]'));
      const hasComposerTab = dataTab === '10' || dataTab === '1';
      const hasKnownComposerClass = typeof el.className === 'string'
        && /(?:^|\s)(?:selectable-text|copyable-text)(?:\s|$)/.test(el.className);
      return hasMessageLabel || (isWhatsAppTextbox && (hasComposerTab || hasKnownComposerClass));
    } catch {
      return false;
    }
  }

  function isSensitiveField(el, allowGmailSpellcheck) {
    if (!el || el.nodeType !== 1) return true;

    if (el.tagName === 'INPUT') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      if (['password', 'email', 'tel', 'url', 'number', 'date', 'datetime-local', 'month', 'week', 'time', 'color', 'file', 'range', 'hidden', 'button', 'submit', 'reset', 'image'].includes(type)) return true;
    }

    if (el.disabled || el.readOnly) return true;
    if (!allowGmailSpellcheck && el.getAttribute('spellcheck') === 'false') return true;
    if (!allowGmailSpellcheck && el.closest('[spellcheck="false"]')) return true;
    if (el.hasAttribute('list')) return true;

    const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (autocomplete && SENSITIVE_AUTOCOMPLETE.test(autocomplete)) return true;

    const role = (el.getAttribute('role') || '').toLowerCase();
    const ariaAuto = (el.getAttribute('aria-autocomplete') || 'none').toLowerCase();
    if (role === 'combobox' || role === 'searchbox' && ariaAuto !== 'none') return true;
    if (ariaAuto === 'list' || ariaAuto === 'both' || ariaAuto === 'inline') return true;
    if ((el.getAttribute('aria-haspopup') || '').toLowerCase() === 'listbox') return true;
    try {
      if (el.closest('[role="combobox"], [role="listbox"], [aria-autocomplete="list"], [aria-autocomplete="both"], [aria-autocomplete="inline"], [aria-haspopup="listbox"]')) return true;
    } catch { /* ignore selector support issues */ }

    const hintSource = [
      el.getAttribute('name'),
      el.id,
      el.getAttribute('aria-label'),
      el.getAttribute('placeholder'),
      typeof el.className === 'string' ? el.className : ''
    ].filter(Boolean).join(' ');
    if (hintSource && SENSITIVE_HINTS.test(hintSource)) return true;

    return false;
  }

  function isInCodeEditor(el) {
    try {
      if (el.matches(CODE_EDITOR_SELECTOR)) return true;
      return !!el.closest(CODE_EDITOR_SELECTOR);
    } catch {
      return false;
    }
  }

  function fieldFor(target, allowInternal) {
    if (!target || target.nodeType !== 1 || !target.isConnected) return null;
    if (!allowInternal && target.closest && target.closest(`#${OVERLAY_ID}, #webocr-host`)) return null;

    let el = target;
    if (!directKind(el)) {
      const host = el.closest && el.closest('[contenteditable]:not([contenteditable="false"])');
      if (!host || !host.isContentEditable) return null;
      el = host;
    }
    if (!directKind(el)) return null;
    const gmailCompose = isGmailComposeField(el);
    const whatsappComposer = isWhatsAppMessageField(el);
    const allowNativeSpellcheckOverride = gmailCompose || whatsappComposer;
    if (isSensitiveField(el, allowNativeSpellcheckOverride)) return null;
    // Gmail and WhatsApp may disable browser spellcheck or carry grammar-tool
    // attributes. Allow LexiLenz only in their verified message composers.
    if (!allowNativeSpellcheckOverride && isInCodeEditor(el)) return null;
    return el;
  }

  function isFocused(el) {
    if (!el || !el.isConnected) return false;
    try {
      if (document.activeElement === el) return true;
      const root = el.getRootNode && el.getRootNode();
      if (root && root.activeElement === el) return true;
      return el.matches(':focus');
    } catch {
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* dictionary loading and lookup                                       */
  /* ------------------------------------------------------------------ */

  function buildCompletionIndex(dict) {
    if (!dict || !dict.dictionaryTable || typeof dict.dictionaryTable.keys !== 'function') return;
    const words = [];
    for (const word of dict.dictionaryTable.keys()) {
      if (word.length < 2 || word.length > 24) continue;
      if (!/^[a-z]+$/.test(word)) continue;
      words.push(word);
    }
    words.sort();
    completionWords = words;
  }

  function ensureDictionary() {
    if (dictionary) return Promise.resolve(dictionary);
    if (dictionaryPromise) return dictionaryPromise;

    dictionaryPromise = (async () => {
      const TypoCtor = window.Typo;
      if (typeof TypoCtor !== 'function') throw new Error('Typo.js is not available');
      if (!chrome || !chrome.runtime || !chrome.runtime.getURL) throw new Error('Extension runtime unavailable');

      const [affResponse, dicResponse] = await Promise.all([
        fetch(chrome.runtime.getURL('vendor/spell/en_US.aff')),
        fetch(chrome.runtime.getURL('vendor/spell/en_US.dic'))
      ]);
      if (!affResponse.ok || !dicResponse.ok) throw new Error('Writing-assist dictionary could not be loaded');
      const [affData, dicData] = await Promise.all([affResponse.text(), dicResponse.text()]);

      const dict = new TypoCtor('en_US', affData, dicData);
      if (!dict || !dict.loaded) throw new Error('Writing-assist dictionary failed to initialize');
      buildCompletionIndex(dict);
      dictionary = dict;
      return dict;
    })().catch(error => {
      dictionaryPromise = null;
      if (!dictionaryWarned) {
        dictionaryWarned = true;
        try { console.warn('LexiLenz Writing Assist: local dictionary unavailable.', error); } catch { /* ignore */ }
      }
      throw error;
    });

    return dictionaryPromise;
  }

  /* Load Manrope from the extension package as a buffer, so the page's CSP
   * and font-src rules cannot block it and no network request is needed. */
  function ensureManropeFont() {
    if (fontPromise) return fontPromise;
    fontPromise = (async () => {
      try {
        if (typeof FontFace !== 'function' || !document.fonts) return;
        if (!chrome || !chrome.runtime || !chrome.runtime.getURL) return;
        const response = await fetch(chrome.runtime.getURL(MANROPE_FONT_PATH));
        if (!response.ok) return;
        const buffer = await response.arrayBuffer();
        const face = new FontFace('Manrope', buffer, { weight: '200 800', style: 'normal' });
        const loaded = await face.load();
        document.fonts.add(loaded);
      } catch { /* fall back to system fonts */ }
    })();
    return fontPromise;
  }

  function maybeLoadDictionary() {
    if (!settings.spellAssist) return;
    ensureManropeFont();
    ensureDictionary().catch(() => {});
  }

  function completionScore(word, prefix) {
    const rank = commonRank.get(word);
    if (rank !== undefined) return rank;
    return 1000 + (word.length - prefix.length) * 5;
  }

  function findCompletions(prefix, limit) {
    if (!completionWords || prefix.length < 2) return [];
    let lo = 0;
    let hi = completionWords.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (completionWords[mid] < prefix) lo = mid + 1;
      else hi = mid;
    }
    const matches = [];
    for (let i = lo; i < completionWords.length; i++) {
      const word = completionWords[i];
      if (!word.startsWith(prefix)) break;
      if (word.length > prefix.length) matches.push(word);
      if (matches.length >= 4000) break;
    }
    matches.sort((a, b) => completionScore(a, prefix) - completionScore(b, prefix) || (a < b ? -1 : a > b ? 1 : 0));
    return matches.slice(0, limit);
  }

  function displayCase(template, candidate) {
    if (template && template[0] === template[0].toUpperCase() && template !== template.toUpperCase()) {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
    return candidate;
  }

  function suggestScore(candidate, lower) {
    const rank = commonRank.get(candidate);
    let score = rank !== undefined ? rank : 1000;
    if (candidate[0] !== lower[0]) score += 140;
    // Typos usually appear later in a word, so favor candidates that share a
    // longer prefix. This picks "referring" over "revering" for "refering".
    let prefix = 0;
    while (prefix < candidate.length && prefix < lower.length && candidate[prefix] === lower[prefix]) prefix++;
    score -= prefix * 6;
    if (candidate.length !== lower.length) score += 6;
    return score;
  }

  /* Typo.js's own suggest() searches an edit distance of two and can freeze a
   * page for seconds on long or unusual words. A bounded one-edit scan (all
   * deletions, transpositions, replacements and insertions) checks about
   * 1,000 candidates in a few milliseconds and covers the overwhelming
   * majority of real typing mistakes. The curated TYPO_MAP supplies the rest. */
  function oneEditSuggestions(dict, lower) {
    if (lower.length < 2 || lower.length > MAX_SUGGEST_WORD) return [];
    if (!/^[a-z']+$/.test(lower)) return [];

    const cached = suggestCache.get(lower);
    if (cached) {
      suggestCache.delete(lower);
      suggestCache.set(lower, cached);
      return cached;
    }

    const found = new Set();
    const push = candidate => {
      if (!candidate || candidate === lower || found.has(candidate)) return;
      if (candidate.length < 2) return;
      if (!/^[a-z][a-z' -]*$/.test(candidate)) return;
      try {
        if (dict.check(candidate)) found.add(candidate);
      } catch { /* ignore malformed candidates */ }
    };

    for (let i = 0; i < lower.length; i++) {
      const ch = lower[i];
      push(lower.slice(0, i) + lower.slice(i + 1));
      const next = lower[i + 1];
      if (next !== undefined && next !== ch) {
        push(lower.slice(0, i) + next + ch + lower.slice(i + 2));
      }
      for (const letter of SUGGEST_LETTERS) {
        if (letter !== ch) push(lower.slice(0, i) + letter + lower.slice(i + 1));
        push(lower.slice(0, i) + letter + lower.slice(i));
      }
    }
    for (const letter of SUGGEST_LETTERS) push(lower + letter);

    const ranked = Array.from(found);
    ranked.sort((a, b) => suggestScore(a, lower) - suggestScore(b, lower) || (a < b ? -1 : a > b ? 1 : 0));
    const result = ranked.slice(0, 10);

    if (suggestCache.size >= SUGGEST_CACHE_LIMIT) {
      suggestCache.delete(suggestCache.keys().next().value);
    }
    suggestCache.set(lower, result);
    return result;
  }

  function collectSuggestions(dict, lower, displayWord) {
    const out = [];
    const seen = new Set();
    const add = candidate => {
      if (!candidate) return;
      let value = String(candidate).trim().replace(/’/g, "'");
      if (!value || value.length > 40) return;
      if (!/^[a-z][a-z' -]*$/i.test(value)) return;
      if (/[A-Z]/.test(value)) return;
      if (value === lower) return;
      const key = value.toLowerCase();
      if (seen.has(key)) return;
      if (Math.abs(value.replace(/\s/g, '').length - lower.length) > 5) return;
      seen.add(key);
      out.push(displayCase(displayWord, value));
    };

    if (TYPO_MAP[lower]) add(TYPO_MAP[lower]);
    try {
      for (const suggestion of oneEditSuggestions(dict, lower)) add(suggestion);
    } catch { /* no suggestions */ }
    return out.slice(0, MAX_SUGGESTIONS);
  }

  /* ------------------------------------------------------------------ */
  /* text and caret helpers                                              */
  /* ------------------------------------------------------------------ */

  function caretContext(el, kind) {
    if (kind === 'contenteditable') {
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount || !selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      if (!el.contains(range.startContainer)) return null;
      let caret;
      try {
        const before = document.createRange();
        before.selectNodeContents(el);
        before.setEnd(range.startContainer, range.startOffset);
        caret = before.toString().length;
      } catch {
        return null;
      }
      return { text: el.textContent || '', caret, collapsed: true };
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start == null || end == null || start !== end) return null;
    return { text: el.value, caret: end, collapsed: true };
  }

  function isCodeLikeContext(text, start, end) {
    const before = text[start - 1] || '';
    const after = text[end] || '';
    if (/[@/\\_#=<>$`~^|{}[\]]/.test(before) || /[@/\\_#=<>$`~^|{}[\]]/.test(after)) return true;
    if (/[0-9]/.test(before) || /[0-9]/.test(after)) return true;
    if (before === '.' && /[A-Za-z0-9]/.test(text[start - 2] || '')) return true;
    if (after === '.' && /[A-Za-z0-9]/.test(text[end + 1] || '')) return true;
    const word = text.slice(start, end);
    if (/[A-Z]/.test(word.slice(1))) return true;
    return false;
  }

  function wordAtCaret(el, kind) {
    const context = caretContext(el, kind);
    if (!context) return null;
    const { text, caret } = context;
    if (caret <= 0 || caret > text.length) return null;
    if (!WORD_CHAR.test(text[caret - 1])) return null;
    if (caret < text.length && WORD_CHAR.test(text[caret])) return null; // caret is inside a word

    let start = caret;
    while (start > 0 && WORD_CHAR.test(text[start - 1])) start--;
    while (start < caret && !/[A-Za-z]/.test(text[start])) start++;
    if (start >= caret) return null;

    const word = text.slice(start, caret);
    if (!/^[A-Za-z][A-Za-z'’\-]*$/.test(word)) return null;
    if (/['’\-]$/.test(word)) return null;
    if (word.length > 32) return null;
    if (isCodeLikeContext(text, start, caret)) return null;
    return { text, start, end: caret, word };
  }

  function rangeFromOffsets(root, start, end) {
    let position = 0;
    let startNode = null;
    let startOffset = 0;
    let endNode = null;
    let endOffset = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const length = node.nodeValue.length;
      if (!startNode && position + length >= start) {
        startNode = node;
        startOffset = start - position;
      }
      if (!endNode && position + length >= end) {
        endNode = node;
        endOffset = end - position;
        break;
      }
      position += length;
    }
    if (!startNode || !endNode) return null;
    try {
      const range = document.createRange();
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset);
      return range;
    } catch {
      return null;
    }
  }

  function readRange(el, kind, start, end) {
    if (kind === 'contenteditable') {
      const range = rangeFromOffsets(el, start, end);
      return range ? range.toString() : '';
    }
    return el.value.slice(start, end);
  }

  function dispatchInput(el, text, inputType) {
    try {
      el.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        composed: true,
        inputType: inputType || 'insertReplacementText',
        data: text
      }));
    } catch {
      try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch { /* ignore */ }
    }
  }

  function setCaret(el, kind, offset) {
    const position = Math.max(0, offset);
    if (kind === 'contenteditable') {
      try { el.focus(); } catch { /* ignore */ }
      const range = rangeFromOffsets(el, position, position);
      if (!range) return;
      const selection = window.getSelection();
      if (!selection) return;
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    try {
      el.focus();
      const end = Math.max(0, Math.min(el.value.length, position));
      el.setSelectionRange(end, end);
    } catch { /* ignore */ }
  }

  function replaceRange(el, kind, start, end, text) {
    replacing = true;
    replacementUntil = performance.now() + 80;
    try {
      if (kind === 'contenteditable') {
        try { el.focus(); } catch { /* ignore */ }
        const range = rangeFromOffsets(el, start, end);
        if (!range) return false;
        const selection = window.getSelection();
        if (!selection) return false;
        selection.removeAllRanges();
        selection.addRange(range);
        let inserted = false;
        try { inserted = document.execCommand('insertText', false, text); } catch { inserted = false; }
        if (!inserted) {
          range.deleteContents();
          range.insertNode(document.createTextNode(text));
          dispatchInput(el, text);
        }
        setCaret(el, kind, start + text.length);
        return true;
      }

      try { el.focus(); } catch { /* ignore */ }
      el.setSelectionRange(start, end);
      let inserted = false;
      try { inserted = document.execCommand('insertText', false, text); } catch { inserted = false; }
      if (!inserted) {
        const prototype = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
        const nextValue = el.value.slice(0, start) + text + el.value.slice(end);
        if (descriptor && descriptor.set) descriptor.set.call(el, nextValue);
        else el.value = nextValue;
        dispatchInput(el, text);
      }
      setCaret(el, kind, start + text.length);
      return true;
    } finally {
      setTimeout(() => { replacing = false; }, 0);
    }
  }

  /* ------------------------------------------------------------------ */
  /* overlay                                                             */
  /* ------------------------------------------------------------------ */

  const OVERLAY_CSS = `
    :host { all: initial; }
    .ps-root, .ps-root * { box-sizing: border-box; }
    .ps-root {
      --ps-bg: #ffffff;
      --ps-bg-soft: #f3f6fa;
      --ps-text: #1b2027;
      --ps-muted: #66717e;
      --ps-border: #d7dde5;
      --ps-accent: #e9eff7;
      --ps-accent-border: #c7d4e4;
      --ps-shadow: 0 14px 34px rgba(24, 35, 50, .18);
      font-family: 'Manrope', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      letter-spacing: -.005em;
      color-scheme: light dark;
    }
    @media (prefers-color-scheme: dark) {
      .ps-root {
        --ps-bg: #1d2126;
        --ps-bg-soft: #252a31;
        --ps-text: #edf0f3;
        --ps-muted: #9aa5b1;
        --ps-border: #3a424c;
        --ps-accent: #2b333d;
        --ps-accent-border: #536273;
        --ps-shadow: 0 14px 34px rgba(0, 0, 0, .46);
      }
    }
    .ps-popup[hidden], .ps-toast[hidden] { display: none !important; }
    .ps-popup {
      position: fixed;
      z-index: 2147483647;
      min-width: 210px;
      max-width: min(330px, calc(100vw - 16px));
      padding: 7px;
      border: 1px solid var(--ps-border);
      border-radius: 11px;
      background: var(--ps-bg);
      color: var(--ps-text);
      box-shadow: var(--ps-shadow);
      pointer-events: auto;
      font-size: 13px;
      line-height: 1.4;
    }
    .ps-head {
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 2px 5px 6px;
    }
    .ps-title {
      flex: 1 1 auto;
      min-width: 0;
      color: var(--ps-text);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: .09em;
      text-transform: uppercase;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ps-lang {
      flex: 0 0 auto;
      color: var(--ps-muted);
      font-size: 9px;
      font-weight: 500;
      white-space: nowrap;
    }
    .ps-list { display: flex; flex-direction: column; gap: 1px; }
    .ps-option {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 7px 8px;
      border: 1px solid transparent;
      border-radius: 7px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .ps-option:hover, .ps-option.is-selected {
      border-color: var(--ps-accent-border);
      background: var(--ps-accent);
    }
    .ps-option:focus-visible { outline: 2px solid var(--ps-accent-border); outline-offset: 1px; }
    .ps-word {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      font-size: 13px;
      font-weight: 400;
    }
    .ps-use {
      flex: 0 0 auto;
      color: var(--ps-muted);
      font-size: 9px;
      font-weight: 500;
      letter-spacing: .03em;
      text-transform: uppercase;
    }
    .ps-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      margin-top: 5px;
      padding: 6px 8px 2px;
      border-top: 1px solid var(--ps-border);
    }
    .ps-actions[hidden] { display: none !important; }
    .ps-link {
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ps-muted);
      font-family: inherit;
      font-size: 10px;
      font-weight: 500;
      line-height: 1.45;
      text-align: left;
      cursor: pointer;
    }
    .ps-link:hover { color: var(--ps-text); text-decoration: underline; text-underline-offset: 2px; }
    .ps-hint {
      padding: 5px 8px 1px;
      color: var(--ps-muted);
      font-size: 9px;
      line-height: 1.4;
    }
    .ps-toast {
      position: fixed;
      left: 50%;
      bottom: 18px;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 12px;
      max-width: calc(100vw - 24px);
      padding: 9px 10px 9px 13px;
      border: 1px solid var(--ps-border);
      border-radius: 10px;
      background: var(--ps-bg);
      color: var(--ps-text);
      box-shadow: var(--ps-shadow);
      transform: translateX(-50%);
      pointer-events: auto;
      font-size: 12px;
      line-height: 1.4;
    }
    .ps-toast-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ps-undo {
      flex: 0 0 auto;
      padding: 4px 9px;
      border: 1px solid var(--ps-border);
      border-radius: 7px;
      background: var(--ps-bg-soft);
      color: var(--ps-text);
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
    }
    .ps-undo:hover { border-color: var(--ps-accent-border); background: var(--ps-accent); }
    .ps-undo[hidden] { display: none !important; }
    .ps-undo:focus-visible { outline: 2px solid var(--ps-accent-border); outline-offset: 2px; }
  `;

  function ensureOverlay() {
    if (shadowHost && shadowHost.isConnected && ui) return ui;
    if (!document.documentElement) return null;

    ensureManropeFont();
    const host = document.createElement('div');
    host.id = OVERLAY_ID;
    host.setAttribute('aria-hidden', 'false');
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = OVERLAY_CSS;
    root.appendChild(style);

    const wrap = document.createElement('div');
    wrap.className = 'ps-root';

    const popup = document.createElement('div');
    popup.className = 'ps-popup';
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', 'Writing suggestions');
    popup.hidden = true;

    const head = document.createElement('div');
    head.className = 'ps-head';
    const title = document.createElement('span');
    title.className = 'ps-title';
    title.textContent = 'Did you mean…';
    const lang = document.createElement('span');
    lang.className = 'ps-lang';
    lang.textContent = 'English (US) · offline';
    head.append(title, lang);

    const list = document.createElement('div');
    list.className = 'ps-list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Suggestions');

    const actions = document.createElement('div');
    actions.className = 'ps-actions';
    const addButton = document.createElement('button');
    addButton.className = 'ps-link';
    addButton.type = 'button';
    addButton.dataset.action = 'add';
    addButton.textContent = 'Add to dictionary';
    const ignoreButton = document.createElement('button');
    ignoreButton.className = 'ps-link';
    ignoreButton.type = 'button';
    ignoreButton.dataset.action = 'ignore';
    ignoreButton.textContent = 'Ignore this word';
    actions.append(addButton, ignoreButton);

    const hint = document.createElement('div');
    hint.className = 'ps-hint';
    hint.textContent = 'Tab / Enter to accept · Esc to dismiss';

    popup.append(head, list, actions, hint);

    const toast = document.createElement('div');
    toast.className = 'ps-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;
    const toastText = document.createElement('span');
    toastText.className = 'ps-toast-text';
    const undoButton = document.createElement('button');
    undoButton.className = 'ps-undo';
    undoButton.type = 'button';
    undoButton.textContent = 'Undo';
    toast.append(toastText, undoButton);

    wrap.append(popup, toast);
    root.appendChild(wrap);
    (document.documentElement || document.body).appendChild(host);

    ui = {
      host,
      root,
      wrap,
      popup,
      title,
      lang,
      list,
      actions,
      addButton,
      ignoreButton,
      hint,
      toast,
      toastText,
      undoButton
    };
    shadowHost = host;
    shadowRoot = root;
    wireOverlay();
    return ui;
  }

  function wireOverlay() {
    if (!ui) return;
    const keepFocus = event => event.preventDefault();
    ui.popup.addEventListener('pointerdown', keepFocus);
    ui.popup.addEventListener('mousedown', keepFocus);
    ui.toast.addEventListener('pointerdown', keepFocus);
    ui.toast.addEventListener('mousedown', keepFocus);

    ui.list.addEventListener('click', event => {
      const option = event.target.closest('[data-index]');
      if (!option) return;
      acceptOption(Number(option.dataset.index));
    });

    ui.popup.addEventListener('click', event => {
      const action = event.target.closest('[data-action]');
      if (!action) return;
      if (action.dataset.action === 'add') addActiveWord();
      else if (action.dataset.action === 'ignore') ignoreActiveWord();
    });

    ui.undoButton.addEventListener('click', undoCorrection);
  }

  function renderPopup() {
    if (!ui || !active) return;
    ui.title.textContent = active.mode === 'suggest' ? 'Did you mean…' : 'Word suggestions';
    ui.lang.textContent = 'English (US) · offline';
    ui.list.replaceChildren();
    active.options.forEach((option, index) => {
      const button = document.createElement('button');
      button.className = 'ps-option' + (index === activeIndex ? ' is-selected' : '');
      button.type = 'button';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === activeIndex));
      button.dataset.index = String(index);
      const word = document.createElement('span');
      word.className = 'ps-word';
      word.textContent = option;
      const use = document.createElement('span');
      use.className = 'ps-use';
      use.textContent = active.mode === 'suggest' ? 'Replace' : 'Complete';
      button.append(word, use);
      ui.list.append(button);
    });
    ui.actions.hidden = active.mode !== 'suggest';
    if (active.mode === 'suggest') {
      ui.addButton.textContent = `Add “${active.word}” to dictionary`;
      ui.ignoreButton.textContent = `Ignore “${active.word}”`;
    }
    ui.hint.textContent = active.mode === 'suggest'
      ? 'Tab / Enter to replace · Esc to dismiss'
      : 'Tab / Enter to complete · Esc to dismiss';
  }

  function updateActiveOption() {
    if (!ui || !active) return;
    const options = ui.list.querySelectorAll('.ps-option');
    options.forEach((option, index) => {
      const selected = index === activeIndex;
      option.classList.toggle('is-selected', selected);
      option.setAttribute('aria-selected', String(selected));
    });
  }

  function caretRectFor(el, kind) {
    if (!el || !el.isConnected) return null;
    if (kind === 'contenteditable') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount) {
        const range = selection.getRangeAt(0);
        if (el.contains(range.startContainer)) {
          let rect = range.getBoundingClientRect();
          if (!rect || (!rect.width && !rect.height && !rect.top && !rect.left)) {
            const clone = range.cloneRange();
            clone.collapse(true);
            rect = clone.getBoundingClientRect();
          }
          if (rect && (rect.width || rect.height || rect.top || rect.left)) {
            const height = rect.height || 18;
            return { left: rect.left, top: rect.top, right: rect.left + Math.max(1, rect.width), bottom: rect.top + height, height };
          }
        }
      }
      const fallback = el.getBoundingClientRect();
      return { left: fallback.left + 8, top: fallback.bottom - 20, right: fallback.right, bottom: fallback.bottom, height: 18 };
    }

    const computed = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const mirror = document.createElement('div');
    mirror.setAttribute('aria-hidden', 'true');
    mirror.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;z-index:-1;overflow:hidden;margin:0;';
    const properties = [
      'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'letterSpacing',
      'wordSpacing', 'textTransform', 'textIndent', 'lineHeight', 'paddingTop', 'paddingRight',
      'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth',
      'borderLeftWidth', 'boxSizing', 'direction', 'tabSize'
    ];
    for (const property of properties) mirror.style[property] = computed[property];
    mirror.style.position = 'fixed';
    mirror.style.left = rect.left + 'px';
    mirror.style.top = rect.top + 'px';
    mirror.style.width = Math.max(1, rect.width) + 'px';
    mirror.style.height = Math.max(1, rect.height) + 'px';
    mirror.style.visibility = 'hidden';
    mirror.style.pointerEvents = 'none';
    mirror.style.overflow = 'hidden';
    mirror.style.zIndex = '-1';
    mirror.style.whiteSpace = el.tagName === 'INPUT' ? 'pre' : 'pre-wrap';
    mirror.style.overflowWrap = 'break-word';
    mirror.style.wordBreak = 'break-word';
    mirror.textContent = el.value.slice(0, el.selectionEnd);
    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    marker.style.display = 'inline-block';
    marker.style.width = '0';
    marker.style.height = '1em';
    mirror.appendChild(marker);
    (document.documentElement || document.body).appendChild(mirror);
    mirror.scrollTop = el.scrollTop;
    mirror.scrollLeft = el.scrollLeft;

    const markerRect = marker.getBoundingClientRect();
    try { mirror.remove(); } catch { /* ignore */ }
    const lineHeight = parseFloat(computed.lineHeight) || parseFloat(computed.fontSize) * 1.35 || 18;
    let left = markerRect.left;
    let top = markerRect.top;
    if (left < rect.left - 2) left = rect.left + 2;
    if (left > rect.right + 2) left = rect.right - 2;
    if (top < rect.top - 2) top = rect.top + 2;
    if (top > rect.bottom + lineHeight) top = rect.bottom - lineHeight;
    return { left, top, right: left + 1, bottom: top + lineHeight, height: lineHeight };
  }

  function positionPopup(caret) {
    if (!ui || !caret) return false;
    const popup = ui.popup;
    popup.hidden = false;
    popup.style.visibility = 'hidden';
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 360;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 640;
    popup.style.maxWidth = Math.max(180, Math.min(330, viewportWidth - 16)) + 'px';
    const width = popup.offsetWidth || 240;
    const height = popup.offsetHeight || 140;
    let left = caret.left;
    if (left + width > viewportWidth - 8) left = viewportWidth - width - 8;
    left = Math.max(8, left);
    let top = caret.bottom + 6;
    if (top + height > viewportHeight - 8) top = caret.top - height - 6;
    if (top < 8) top = Math.min(Math.max(8, caret.bottom + 6), Math.max(8, viewportHeight - height - 8));
    popup.style.left = Math.round(left) + 'px';
    popup.style.top = Math.round(top) + 'px';
    popup.style.visibility = '';
    return true;
  }

  function hidePopup() {
    evalToken++;
    active = null;
    if (ui) {
      ui.popup.hidden = true;
      ui.popup.style.visibility = '';
    }
  }

  function showPopup(model) {
    if (!ensureOverlay()) return;
    active = model;
    activeIndex = 0;
    renderPopup();
    const caret = caretRectFor(model.el, model.kind);
    if (!caret) {
      hidePopup();
      return;
    }
    positionPopup(caret);
  }

  function messageForCorrection(original, corrected) {
    return `Corrected “${original}” to “${corrected}”.`;
  }

  function showUndoToast(message, undo) {
    if (!ensureOverlay()) return;
    lastUndo = undo;
    ui.toastText.textContent = message;
    ui.undoButton.hidden = false;
    ui.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 9000);
  }

  function showNotice(message) {
    if (!ensureOverlay()) return;
    lastUndo = null;
    ui.toastText.textContent = message;
    ui.undoButton.hidden = true;
    ui.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 3200);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    if (ui) ui.toast.hidden = true;
    lastUndo = null;
  }

  function undoCorrection() {
    const undo = lastUndo;
    if (!undo || !undo.el || !undo.el.isConnected) {
      hideToast();
      return;
    }
    if (readRange(undo.el, undo.kind, undo.start, undo.end) !== undo.corrected) {
      hideToast();
      return;
    }
    // Refuse to undo if the corrected word has since become part of a larger
    // word (for example "the" → "them"): only revert a standalone token.
    const beforeChar = readRange(undo.el, undo.kind, undo.start - 1, undo.start);
    const afterChar = readRange(undo.el, undo.kind, undo.end, undo.end + 1);
    if ((beforeChar && WORD_CHAR.test(beforeChar)) || (afterChar && WORD_CHAR.test(afterChar))) {
      hideToast();
      return;
    }
    if (!replaceRange(undo.el, undo.kind, undo.start, undo.end, undo.original)) {
      hideToast();
      return;
    }
    const caret = (undo.caretAfter || undo.start + undo.original.length) + (undo.original.length - undo.corrected.length);
    setCaret(undo.el, undo.kind, caret);
    hideToast();
    showNotice('Correction undone.');
  }

  /* ------------------------------------------------------------------ */
  /* suggestions                                                         */
  /* ------------------------------------------------------------------ */

  function collectSuggestionsForWord(dict, word) {
    const normalized = word.replace(/’/g, "'");
    const lower = normalized.toLowerCase();
    const capitalized = /^[A-Z][^A-Z]*$/.test(normalized) && normalized !== normalized.toLowerCase();
    return collectSuggestions(dict, lower, capitalized ? normalized : lower);
  }

  async function evaluate(el) {
    const token = ++evalToken;
    await ensurePrefs();
    if (token !== evalToken) return;
    if (!settings.spellAssist || (!settings.spellSuggest && !settings.spellAutoComplete)) {
      hidePopup();
      return;
    }
    if (composing || !isFocused(el)) {
      hidePopup();
      return;
    }
    const kind = kindOf(el);
    if (!kind) {
      hidePopup();
      return;
    }
    const info = wordAtCaret(el, kind);
    if (!info) {
      hidePopup();
      return;
    }

    const normalized = info.word.replace(/’/g, "'");
    const lower = normalized.toLowerCase();
    const allLower = normalized === normalized.toLowerCase();
    const capitalized = /^[A-Z][^A-Z]*$/.test(normalized) && !allLower;
    if (!allLower && !(capitalized && TYPO_MAP[lower])) {
      hidePopup();
      return;
    }
    if (personal.has(lower) || ignored.has(lower)) {
      hidePopup();
      return;
    }
    if (lower.length < 2) {
      hidePopup();
      return;
    }

    let dict;
    try {
      dict = await ensureDictionary();
    } catch {
      hidePopup();
      return;
    }
    if (token !== evalToken || !isFocused(el) || !el.isConnected) return;

    const fresh = wordAtCaret(el, kind);
    if (!fresh || fresh.word.replace(/’/g, "'").toLowerCase() !== lower) {
      hidePopup();
      return;
    }

    const known = dict.check(lower);
    const typo = TYPO_MAP[lower];

    if (settings.spellSuggest && !known && (typo || lower.length >= 3)) {
      const options = collectSuggestionsForWord(dict, fresh.word);
      if (options.length) {
        showPopup({ mode: 'suggest', el, kind, word: fresh.word, start: fresh.start, end: fresh.end, options });
        return;
      }
    }

    if (settings.spellAutoComplete && known && allLower && /^[a-z]+$/.test(normalized) && lower.length >= 2) {
      const options = findCompletions(lower, MAX_COMPLETIONS);
      if (options.length) {
        showPopup({ mode: 'complete', el, kind, word: fresh.word, start: fresh.start, end: fresh.end, options });
        return;
      }
    }

    hidePopup();
  }

  function scheduleEvaluate(el) {
    if (!el) return;
    clearTimeout(evalTimer);
    evalTimer = setTimeout(() => { evaluate(el); }, 210);
  }

  function acceptOption(index) {
    if (!active || !active.options || !active.options[index]) return;
    const model = active;
    if (!isFocused(model.el)) {
      hidePopup();
      return;
    }
    const fresh = wordAtCaret(model.el, model.kind);
    const current = fresh && fresh.start === model.start && fresh.end === model.end && fresh.word === model.word;
    if (!current) {
      hidePopup();
      scheduleEvaluate(model.el);
      return;
    }
    const replacement = model.options[index];
    hidePopup();
    replaceRange(model.el, model.kind, model.start, model.end, replacement);
    setCaret(model.el, model.kind, model.start + replacement.length);
  }

  function addActiveWord() {
    if (!active) return;
    const display = active.word;
    const word = display.replace(/’/g, "'").toLowerCase();
    if (!word) return;
    personal.add(word);
    ignored.delete(word);
    saveWordList(PERSONAL_KEY, personal);
    hidePopup();
    showNotice(`Added “${display}” to your dictionary.`);
  }

  function ignoreActiveWord() {
    if (!active) return;
    const display = active.word;
    const word = display.replace(/’/g, "'").toLowerCase();
    if (!word) return;
    ignored.add(word);
    personal.delete(word);
    saveWordList(IGNORED_KEY, ignored);
    hidePopup();
    showNotice(`Ignoring “${display}”.`);
  }

  /* ------------------------------------------------------------------ */
  /* automatic correction                                                */
  /* ------------------------------------------------------------------ */

  function maybeAutoCorrect(el, kind, event) {
    if (!settings.spellAssist || !settings.spellAutoCorrect) return false;
    if (!event || event.isComposing) return false;
    let delimiter = '';
    if (event.inputType === 'insertText' && typeof event.data === 'string' && event.data.length === 1) delimiter = event.data;
    else if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') delimiter = '\n';
    if (!delimiter || !/^[\s.,!?;:)\]}]$/.test(delimiter)) return false;

    const context = caretContext(el, kind);
    if (!context) return false;
    const text = context.text;
    const caret = context.caret;
    if (caret < 4) return false;
    const before = text.slice(0, caret);
    const match = before.match(/([A-Za-z][A-Za-z'’\-]{2,})[\s.,!?;:)\]}]$/);
    if (!match) return false;

    const word = match[1];
    const lower = word.replace(/’/g, "'").toLowerCase();
    if (personal.has(lower) || ignored.has(lower)) return false;
    const replacement = TYPO_MAP[lower];
    if (!replacement) return false;

    const allLower = word === word.toLowerCase();
    const capitalized = word[0] === word[0].toUpperCase() && word.slice(1) === word.slice(1).toLowerCase();
    if (!allLower && !capitalized) return false;

    const originalWord = word;
    const corrected = capitalized ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
    if (corrected === originalWord) return false;

    const wordStart = caret - match[0].length;
    const wordEnd = wordStart + originalWord.length;
    if (!replaceRange(el, kind, wordStart, wordEnd, corrected)) return false;

    const delta = corrected.length - originalWord.length;
    const caretAfter = caret + delta;
    setCaret(el, kind, caretAfter);
    showUndoToast(messageForCorrection(originalWord, corrected), {
      el,
      kind,
      start: wordStart,
      end: wordStart + corrected.length,
      original: originalWord,
      corrected,
      caretAfter
    });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* element listeners                                                   */
  /* ------------------------------------------------------------------ */

  function attach(el) {
    const field = fieldFor(el, true);
    if (!field || attached.has(field)) return false;
    attached.add(field);

    field.addEventListener('focus', onFieldFocus);
    field.addEventListener('input', onFieldInput);
    field.addEventListener('keyup', onFieldKeyUp);
    field.addEventListener('click', onFieldClick);
    field.addEventListener('blur', onFieldBlur);
    field.addEventListener('scroll', onFieldScroll, true);
    field.addEventListener('compositionstart', onCompositionStart);
    field.addEventListener('compositionend', onCompositionEnd);

    if (isFocused(field)) onFieldFocus({ currentTarget: field });
    return true;
  }

  function onFieldFocus(event) {
    const el = event.currentTarget;
    focusedField = el;
    ensurePrefs().then(() => {
      if (settings.spellAssist) maybeLoadDictionary();
    }).catch(() => {});
  }

  function onFieldInput(event) {
    const el = event.currentTarget;
    if (replacing || performance.now() < replacementUntil) return;
    if (composing || event.isComposing) return;
    focusedField = el;
    if (!settings.spellAssist) {
      hidePopup();
      return;
    }
    if (!settings.spellSuggest && !settings.spellAutoComplete && !settings.spellAutoCorrect) {
      hidePopup();
      return;
    }
    const kind = kindOf(el);
    if (!kind) {
      hidePopup();
      return;
    }
    if (maybeAutoCorrect(el, kind, event)) hidePopup();
    else scheduleEvaluate(el);
  }

  function onFieldKeyDown(event) {
    const documentCapture = event.currentTarget === document;
    const field = documentCapture ? active && active.el : event.currentTarget;
    if (!active || active.el !== field) return;

    // A document-level capture listener must only control keys while the
    // user's actual focus/event is inside LexiLenz's active text field.
    // Gmail moves keyboard interaction to recipient chips and native
    // autocomplete menus; never swallow those events based on a stale popup.
    if (documentCapture) {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
      if (!path.includes(field)) return;
      const focused = deepActiveElement();
      if (focused !== field && !(field.contains && field.contains(focused))) return;
    }
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!active.options.length) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      activeIndex = (activeIndex + delta + active.options.length) % active.options.length;
      updateActiveOption();
      return;
    }
    if (event.key === 'Tab' || event.key === 'Enter') {
      if (event.key === 'Tab' && (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey)) {
        hidePopup();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      acceptOption(activeIndex);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      hidePopup();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
      hidePopup();
    }
  }

  function onFieldKeyUp(event) {
    if (!active || active.el !== event.currentTarget) return;
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      hidePopup();
      scheduleEvaluate(event.currentTarget);
    }
  }

  function onFieldClick(event) {
    hidePopup();
    scheduleEvaluate(event.currentTarget);
  }

  function onFieldBlur(event) {
    const el = event.currentTarget;
    if (focusedField === el) focusedField = null;
    setTimeout(() => {
      if (active && active.el === el && !isFocused(el)) hidePopup();
    }, 90);
  }

  function onFieldScroll() {
    if (active) hidePopup();
  }

  function onCompositionStart() {
    composing = true;
    hidePopup();
  }

  function onCompositionEnd(event) {
    composing = false;
    scheduleEvaluate(event.currentTarget);
  }

  /* ------------------------------------------------------------------ */
  /* document listeners and boot                                         */
  /* ------------------------------------------------------------------ */

  function deepActiveElement() {
    let node = document.activeElement;
    // Descend through open shadow roots; closed roots retarget to their host
    // and are attached explicitly (the LexiLenz OCR card does this).
    while (node && node.shadowRoot && node.shadowRoot.activeElement) {
      node = node.shadowRoot.activeElement;
    }
    return node;
  }

  function currentFieldFromDocument() {
    if (focusedField && isFocused(focusedField)) return focusedField;
    const activeElement = deepActiveElement();
    const field = fieldFor(activeElement, false);
    return field && isFocused(field) ? field : null;
  }

  function boot() {
    ensurePrefs();
    for (const word of COMMON_WORDS) {
      if (!commonRank.has(word)) commonRank.set(word, commonRank.size);
    }

    // Capture shortcut keys at document level. Gmail and other rich editors
    // often handle Tab before a contenteditable's bubbling keydown listener.
    document.addEventListener('keydown', onFieldKeyDown, true);

    document.addEventListener('focusin', event => {
      const origin = typeof event.composedPath === 'function' ? event.composedPath()[0] : event.target;
      const field = fieldFor(origin, false);
      if (field) attach(field);
    }, true);

    document.addEventListener('pointerdown', event => {
      if (!active) return;
      if (ui && (event.target === ui.host || ui.host.contains(event.target))) return;
      hidePopup();
    }, true);

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && active) hidePopup();
    }, true);

    document.addEventListener('scroll', () => {
      if (active) hidePopup();
    }, true);

    window.addEventListener('resize', () => { if (active) hidePopup(); }, { passive: true });
    window.addEventListener('pagehide', () => { hidePopup(); hideToast(); }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { hidePopup(); hideToast(); } });

    try { chrome.storage.onChanged.addListener(onStorageChanged); } catch { /* storage events unavailable */ }

    const current = currentFieldFromDocument();
    if (current) attach(current);
  }

  window.__pixlenzSpellAssist = {
    version: '1.0.0',
    attach,
    isAttached(el) { return !!(el && attached.has(el)); },
    refresh() {
      const field = currentFieldFromDocument();
      if (field) scheduleEvaluate(field);
    }
  };

  boot();
})();
