/* =========================================================================
 * LexiLenz — Writing Assist engine (pure logic, no DOM)
 * Ranks completions, spelling fixes and next-word predictions using:
 *   • the bundled Hunspell dictionary (validity, via Typo.js)
 *   • a word-frequency list (vendor/spell/en_words.txt, most common first)
 *   • a keyboard- and typo-aware weighted edit distance
 *   • short phrase context (built-in phrases + what this user types)
 * Everything runs locally. Exposed as globalThis.LexiAssistEngine.
 * ========================================================================= */
(function (root) {
  'use strict';
  if (root.LexiAssistEngine) return;

  /* Clear misspellings only. Ambiguous words (its/it's, then/than, cant…) are absent. */
  const TYPO_MAP = Object.freeze({
    teh: 'the', adn: 'and', taht: 'that', thta: 'that', hte: 'the', wiht: 'with',
    recieve: 'receive', recieved: 'received', recieving: 'receiving', reciept: 'receipt',
    seperate: 'separate', seperated: 'separated', seperately: 'separately', definately: 'definitely',
    definatly: 'definitely', definitly: 'definitely', occured: 'occurred', occuring: 'occurring',
    occurance: 'occurrence', occurrance: 'occurrence', occurence: 'occurrence', hierachy: 'hierarchy',
    untill: 'until', becuase: 'because', becasue: 'because', bceause: 'because', beacuse: 'because',
    thier: 'their', freind: 'friend', freinds: 'friends', beleive: 'believe', beleived: 'believed',
    belive: 'believe', acheive: 'achieve', acheived: 'achieved', acomodate: 'accommodate',
    acommodate: 'accommodate', accomodate: 'accommodate', accomodation: 'accommodation',
    adress: 'address', agressive: 'aggressive', apparant: 'apparent', appearence: 'appearance',
    arguement: 'argument', begining: 'beginning', calender: 'calendar', cemetary: 'cemetery',
    changable: 'changeable', collegue: 'colleague', collegues: 'colleagues', comming: 'coming',
    committe: 'committee', comparision: 'comparison', concious: 'conscious', curiousity: 'curiosity',
    decison: 'decision', definate: 'definite', desparate: 'desperate', diffrent: 'different',
    dissappear: 'disappear', embarass: 'embarrass', embarassed: 'embarrassed', embarassing: 'embarrassing',
    enviroment: 'environment', existance: 'existence', familar: 'familiar', finaly: 'finally',
    foriegn: 'foreign', fourty: 'forty', goverment: 'government', gaurd: 'guard', happend: 'happened',
    harrass: 'harass', immediatly: 'immediately', independant: 'independent', knowlege: 'knowledge',
    liason: 'liaison', libary: 'library', mabey: 'maybe', maintainance: 'maintenance',
    managment: 'management', millenium: 'millennium', neccessary: 'necessary', necesary: 'necessary',
    neccesary: 'necessary', noticable: 'noticeable', occassion: 'occasion', offical: 'official',
    oppurtunity: 'opportunity', oportunity: 'opportunity', parliment: 'parliament',
    persistant: 'persistent', posession: 'possession', prefered: 'preferred', priviledge: 'privilege',
    probaly: 'probably', probabaly: 'probably', proffesional: 'professional', profesional: 'professional',
    pronounciation: 'pronunciation', publically: 'publicly', questionaire: 'questionnaire', realy: 'really',
    recomend: 'recommend', reccomend: 'recommend', recomendation: 'recommendation', refered: 'referred',
    relevent: 'relevant', religous: 'religious', remeber: 'remember', resemblence: 'resemblance',
    resistence: 'resistance', rythym: 'rhythm', scedule: 'schedule', shedule: 'schedule',
    secratary: 'secretary', sieze: 'seize', similiar: 'similar', sincerly: 'sincerely', speach: 'speech',
    succesful: 'successful', sucessful: 'successful', successfull: 'successful', supercede: 'supersede',
    surprize: 'surprise', temprature: 'temperature', tendancy: 'tendency', threshhold: 'threshold',
    tommorow: 'tomorrow', tommorrow: 'tomorrow', tomorow: 'tomorrow', tounge: 'tongue', truely: 'truly',
    twelth: 'twelfth', tyrany: 'tyranny', unfortunatly: 'unfortunately', vaccum: 'vacuum',
    vegtable: 'vegetable', vehical: 'vehicle', visable: 'visible', wierd: 'weird', writting: 'writing',
    yatch: 'yacht', jsut: 'just', wnat: 'want', woudl: 'would', coudl: 'could', shoudl: 'should',
    shuold: 'should', wodner: 'wonder', waht: 'what', whcih: 'which', wich: 'which', thnak: 'thank',
    thnaks: 'thanks', thansk: 'thanks', knwo: 'know', konw: 'know', abotu: 'about', aobut: 'about',
    yuo: 'you', yuor: 'your', tihs: 'this', thsi: 'this', ahve: 'have', hvae: 'have', becaue: 'because',
    alot: 'a lot', aswell: 'as well', atleast: 'at least', eachother: 'each other', incase: 'in case',
    infront: 'in front', ofcourse: 'of course', noone: 'no one', thankyou: 'thank you',
    everytime: 'every time', inorder: 'in order',
    dont: "don't", doesnt: "doesn't", isnt: "isn't", wasnt: "wasn't", werent: "weren't",
    couldnt: "couldn't", wouldnt: "wouldn't", shouldnt: "shouldn't", didnt: "didn't", hasnt: "hasn't",
    havent: "haven't", hadnt: "hadn't", arent: "aren't", youre: "you're", theyre: "they're",
    weve: "we've", youve: "you've", theyve: "they've", thats: "that's", whats: "what's",
    im: "I'm", ive: "I've", i: 'I', "i'm": "I'm", "i've": "I've", "i'll": "I'll",
    "i'd": "I'd"
  });

  /* Informal, modern and Indian-English words people type on purpose; never flagged. */
  const CASUAL = new Set(('ok okay lol haha hahaha hehe hmm hmmm yeah yep yup nope nah gonna wanna gotta kinda sorta ' +
    'dunno gotcha cuz coz bcoz bruh lowkey btw fyi asap pls plz thx thnx ty omg idk tbh imo brb ttyl np jk ikr omw nvm ' +
    'ofc tmrw tmr msg pics vids ppl abt ya ah oh uh um wow hey hi bye ' +
    'email emails online website app apps wifi blog vlog selfie emoji emojis hashtag podcast login logout signup ' +
    'username inbox frontend backend async webhook dropdown checkbox tooltip screenshot screenshots smartphone ' +
    'touchscreen blockchain crypto bitcoin covid onboarding offboarding upskill reskill deliverables stakeholder ' +
    'stakeholders roadmap standup kanban webinar dashboards chatbot unsubscribe ' +
    'ji yaar acha accha haan nahi kya hai bhai didi theek thik namaste lakh lakhs crore crores rupee rupees ' +
    'chai dosa biryani paneer roti dal sabzi diwali holi eid bollywood ipl upi aadhaar').split(' '));

  /* Short built-in phrase knowledge: "previous next1 next2 …" (most likely first). */
  const PHRASES = `+thank you
+thanks for again so
+looking forward
+forward to
+best regards wishes
+kind regards
+warm regards
+let me us
+me know
please find let check see send confirm
+find attached the
as soon well per much long
+soon as
in order addition case fact the
+order to
of course the
on the behalf
+other hand
how are is about do much
are you
do you not
would like be you
could you please be
can you please
like to
hope you this that
+feel free
+free to
+make sure
+going to
+want to
+need to
+able to
+look forward into
at the least all
+due to
+according to
+based on
+each other
+lot of
+good morning luck night
+happy birthday new
+talk to soon
+see you
+behalf of
+take care
+no problem
nice to day
have a been
had a been
i am have will think was would hope can
i'm sorry not going
we will are have
it is was will
there is are was
this is was
that is was
will be
would be
should be
could be
has been
had been
in the
of the
to the be
for the your
with the
from the
by the
one of
some of
part of
+because of
+instead of
in terms
+terms of
+well as
so much
very much
`;

  const VOWELS = 'aeiouy';
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const ROW_SHIFT = [0, 0.25, 0.75];
  const KEY_POS = Object.create(null);
  ROWS.forEach((row, y) => { for (let x = 0; x < row.length; x++) KEY_POS[row[x]] = [x + ROW_SHIFT[y], y]; });
  const SOUND_ALIKE = new Set(['ck', 'kc', 'cs', 'sc', 'sz', 'zs', 'iy', 'yi', 'fv', 'vf']);

  function nearKeys(a, b) {
    const p = KEY_POS[a], q = KEY_POS[b];
    if (!p || !q) return false;
    const dy = Math.abs(p[1] - q[1]);
    const dx = Math.abs(p[0] - q[0]);
    return dy === 0 ? dx <= 1.01 : dy === 1 && dx <= 0.8;
  }

  /* Letters map to codes 0-25, apostrophe to 26, anything else to 27. */
  const ALPHA = "abcdefghijklmnopqrstuvwxyz'";
  const NCODE = 28;
  const codeOf = ch => { const i = ALPHA.indexOf(ch); return i === -1 ? 27 : i; };
  const toCodes = s => { const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = codeOf(s[i]); return out; };

  const IS_VOWEL = Uint8Array.from({ length: NCODE }, (_, i) => 'aeiou'.includes(ALPHA[i] || '#') ? 1 : 0);

  /* Substitution costs: neighbouring keys and vowel swaps are cheap typos. */
  const SUB = new Float32Array(NCODE * NCODE);
  for (let x = 0; x < NCODE; x++) {
    for (let y = 0; y < NCODE; y++) {
      const a = ALPHA[x] || '', b = ALPHA[y] || '';
      let c = 1;
      if (x === y) c = 0;
      else if (nearKeys(a, b)) c = 0.6;
      else if (a && b && VOWELS.includes(a) && VOWELS.includes(b)) c = 0.7;
      else if (SOUND_ALIKE.has(a + b)) c = 0.75;
      SUB[x * NCODE + y] = c;
    }
  }

  /* Weighted optimal-string-alignment distance on code arrays, with cut-off.
   * Deleting a typed letter that doubles a neighbour ("untill") or inserting a
   * missed double letter ("ocured") costs less than other edits. */
  const ROW_A = new Float32Array(64), ROW_B = new Float32Array(64), ROW_C = new Float32Array(64);
  const DEL = new Float32Array(64), INS = new Float32Array(64);
  function editCodes(a, b, max) {
    const n = a.length, m = b.length;
    if (Math.abs(n - m) * 0.45 > max || n > 60 || m > 60) return Infinity;
    for (let i = 0; i < n; i++) DEL[i] = (i > 0 && a[i] === a[i - 1]) || (i + 1 < n && a[i] === a[i + 1]) ? 0.45 : 1;
    for (let j = 0; j < m; j++) INS[j] = (j > 0 && b[j] === b[j - 1]) || (j + 1 < m && b[j] === b[j + 1]) ? 0.45 : IS_VOWEL[b[j]] ? 0.8 : 1;
    let prev2 = ROW_A, prev = ROW_B, cur = ROW_C;
    prev[0] = 0;
    for (let j = 1; j <= m; j++) prev[j] = prev[j - 1] + INS[j - 1];
    for (let i = 1; i <= n; i++) {
      const ca = a[i - 1], del = DEL[i - 1], row = ca * NCODE;
      cur[0] = prev[0] + del;
      let rowMin = cur[0];
      for (let j = 1; j <= m; j++) {
        const cb = b[j - 1];
        let v = prev[j - 1] + SUB[row + cb];
        const d = prev[j] + del;
        if (d < v) v = d;
        const ins = cur[j - 1] + INS[j - 1];
        if (ins < v) v = ins;
        if (i > 1 && j > 1 && ca !== cb && ca === b[j - 2] && a[i - 2] === cb) {
          const tr = prev2[j - 2] + 0.55;
          if (tr < v) v = tr;
        }
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return Infinity;
      const t = prev2; prev2 = prev; prev = cur; cur = t;
    }
    return prev[m];
  }
  const editCost = (a, b, max = 3) => editCodes(toCodes(a), toCodes(b), max);

  const lower = w => String(w || '').replace(/’/g, "'").toLowerCase();
  // People rarely mistype the first letter, except by swapping the first two ("teh", "adn").
  const firstLetterPenalty = (typed, cand) =>
    typed[0] === cand[0] ? 0 : (typed[0] === cand[1] && typed[1] === cand[0]) ? 0.15 : 0.5;

  /* "prev next1 next2" lines; a leading "+" marks a phrase strong enough to
   * predict the next word right after a space. */
  function parsePhrases(text) {
    const map = new Map();
    const strong = new Set();
    for (const line of text.split('\n')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 2) continue;
      let key = parts[0];
      if (key[0] === '+') { key = key.slice(1); strong.add(key); }
      const list = map.get(key) || [];
      parts.slice(1).forEach(w => { if (!list.includes(w)) list.push(w); });
      map.set(key, list);
    }
    return { map, strong };
  }

  const PHRASE_DATA = parsePhrases(PHRASES);
  // Never predict right after these: a popup after every "to " would be noise.
  const NO_PREDICT = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'and', 'or', 'but', 'is', 'it', 'i']);

  function create({ dict, wordsText }) {
    const display = new Map();   // lower key → display form (e.g. "london" → "London")
    const rank = new Map();      // lower key → frequency rank (0 = most common)
    const keys = [];             // lower keys in frequency order
    for (const line of String(wordsText || '').split('\n')) {
      const word = line.trim();
      if (!word) continue;
      const key = lower(word);
      if (rank.has(key)) continue;
      rank.set(key, keys.length);
      display.set(key, word);
      keys.push(key);
    }
    const sorted = keys.slice().sort();
    const codes = keys.map(toCodes);
    const maskOf = c => { let m = 0; for (let i = 0; i < c.length; i++) m |= 1 << c[i]; return m; };
    const masks = Int32Array.from(codes, maskOf);
    const popcount = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
    const validCache = new Map();
    const suggestCache = new Map();

    let personal = new Set();
    let ignored = new Set();
    let uni = Object.create(null);   // learned word counts
    let bi = new Map();              // prev → Map(next → count)
    const phrases = PHRASE_DATA.map;

    function setUser(data = {}) {
      if (Array.isArray(data.personal)) personal = new Set(data.personal.map(lower));
      if (Array.isArray(data.ignored)) ignored = new Set(data.ignored.map(lower));
      if (data.learned && typeof data.learned === 'object') {
        uni = Object.assign(Object.create(null), data.learned.u || {});
        bi = new Map();
        for (const pair in (data.learned.b || {})) {
          const space = pair.indexOf(' ');
          if (space > 0) addBigram(pair.slice(0, space), pair.slice(space + 1), +data.learned.b[pair] || 0);
        }
      }
      suggestCache.clear();
    }

    function addBigram(p, w, n) {
      let next = bi.get(p);
      if (!next) { next = new Map(); next.total = 0; bi.set(p, next); }
      next.set(w, (next.get(w) || 0) + n);
      next.total += n;
    }

    function learnLocal(word, prev) {
      const w = lower(word);
      if (!w) return;
      uni[w] = (uni[w] || 0) + 1;
      if (prev) addBigram(lower(prev), w, 1);
    }

    /* Valid for the active dictionary (en-US or en-GB). */
    function dictValid(word) {
      let v = validCache.get(word);
      if (v === undefined) {
        try { v = !!dict.check(word); } catch { v = false; }
        if (validCache.size > 20000) validCache.clear();
        validCache.set(word, v);
      }
      return v;
    }

    function isKnown(word) {
      const w = lower(word);
      if (!w) return true;
      if (personal.has(w) || ignored.has(w) || CASUAL.has(w)) return true;
      if ((uni[w] || 0) >= 3 && !TYPO_MAP[w]) return true;
      const plain = String(word).replace(/’/g, "'");
      if (dictValid(plain)) return true;
      // Names typed in lowercase ("delhi", "instagram") are not misspellings; don't nag.
      return plain === w && w.length > 1 && dictValid(w[0].toUpperCase() + w.slice(1));
    }

    const freqScore = key => {
      const r = rank.get(key);
      return -Math.log((r === undefined ? 60000 : r) + 50);
    };
    const learnedBonus = key => (uni[key] ? 0.9 * Math.log(1 + uni[key]) : 0) + (personal.has(key) ? 1.5 : 0);

    function contextBonus(prev, key) {
      if (!prev) return 0;
      const p = lower(prev);
      let bonus = 0;
      const list = phrases.get(p);
      if (list) {
        const i = list.indexOf(key);
        if (i !== -1) bonus += 4 - Math.min(i, 4) * 0.4;
      }
      const next = bi.get(p);
      const k = next && next.get(key);
      if (k) bonus += Math.min(4.5, 1.4 * Math.log(1 + k) + 3 * k / (next.total + 1));
      return bonus;
    }

    function prefixRange(p) {
      let lo = 0, hi = sorted.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < p) lo = mid + 1; else hi = mid; }
      let end = lo;
      while (end < sorted.length && sorted[end].startsWith(p)) end++;
      return [lo, end];
    }

    function surface(key) {
      return display.get(key) || key;
    }

    /* Completions for a word being typed. Returns [] when not worth showing. */
    function complete(prefix, prev, limit = 3) {
      const p = lower(prefix);
      if (!p || !/^[a-z][a-z']*$/.test(p)) return [];
      const pl = lower(prev);
      const predicted = pl ? (phrases.get(pl) || []).some(w => w.startsWith(p) && w !== p) : false;
      const learnedNext = pl && bi.get(pl);
      const learnedPrev = !!learnedNext && Array.from(learnedNext.keys()).some(w => w.startsWith(p) && w !== p);
      if (p.length < 3 && !predicted && !learnedPrev) return [];

      const cands = new Map();
      const consider = key => {
        if (key.length <= p.length || cands.has(key)) return;
        const shown = surface(key);
        if (!personal.has(key) && !uni[key] && !dictValid(shown)) return;
        cands.set(key, freqScore(key) + learnedBonus(key) + contextBonus(prev, key));
      };
      const [lo, hi] = prefixRange(p);
      for (let i = lo; i < hi && i - lo < 4000; i++) consider(sorted[i]);
      for (const w of personal) if (w.startsWith(p)) consider(w);
      for (const w in uni) if (uni[w] >= 2 && w.startsWith(p)) consider(w);
      if (!cands.size) return [];

      const ranked = Array.from(cands, ([key, score]) => ({ key, score }))
        .sort((a, b) => b.score - a.score);
      const best = ranked[0];
      // The typed text is already a likely word: only offer clearly better,
      // longer completions ("inform" → "information", not "you" → "your").
      if (isKnown(p)) {
        const own = freqScore(p) + learnedBonus(p) + contextBonus(prev, p);
        if (best.key.length - p.length < 2 && contextBonus(prev, best.key) < 2) return [];
        if (best.score - own < 0.4) return [];
      }
      return ranked.slice(0, limit).map(c => ({ word: surface(c.key), score: c.score }));
    }

    /* "recie" → receive, received… : words whose beginning is one small typo
     * away from what has been typed so far. Used when nothing starts with it. */
    function fuzzyComplete(prefix, prev, limit = 3) {
      const p = lower(prefix);
      if (p.length < 4 || !/^[a-z]+$/.test(p)) return [];
      const pc = toCodes(p);
      const found = [];
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (key.length < p.length || (key[0] !== p[0] && key[0] !== p[1])) continue;
        const kc = codes[i];
        const limitCost = p.length >= 5 ? 0.9 : 0.7;
        let best = Infinity;
        for (let L = p.length - 1; L <= p.length + 1; L++) {
          if (L < 3 || L > kc.length) continue;
          const c = editCodes(pc, kc.subarray(0, L), limitCost);
          if (c < best) best = c;
        }
        best += firstLetterPenalty(p, key);
        if (best > limitCost) continue;
        const shown = surface(key);
        if (!dictValid(shown)) continue;
        found.push({ word: shown, score: freqScore(key) + learnedBonus(key) + contextBonus(prev, key) - best * 3 });
      }
      return found.sort((a, b) => b.score - a.score).slice(0, limit);
    }

    /* Next-word predictions after a finished word. Only confident ones. */
    function predict(prev, limit = 3) {
      const p = lower(prev);
      if (!p || NO_PREDICT.has(p)) return [];
      const scores = new Map();
      if (PHRASE_DATA.strong.has(p)) (phrases.get(p) || []).forEach((w, i) => scores.set(w, 3 - i * 0.3));
      const next = bi.get(p);
      if (next) {
        for (const [w, k] of next) {
          if (k < 4 || k / next.total < 0.5) continue;
          scores.set(w, (scores.get(w) || 0) + 2 + Math.log(k));
        }
      }
      return Array.from(scores, ([key, score]) => ({ key, score }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(c => ({ word: c.key === 'i' ? 'I' : surface(c.key), score: c.score }));
    }

    function oneEditVariants(w) {
      const letters = "abcdefghijklmnopqrstuvwxyz'";
      const out = new Set();
      for (let i = 0; i <= w.length; i++) {
        if (i < w.length) out.add(w.slice(0, i) + w.slice(i + 1));
        if (i < w.length - 1) out.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
        for (const c of letters) {
          if (i < w.length) out.add(w.slice(0, i) + c + w.slice(i + 1));
          out.add(w.slice(0, i) + c + w.slice(i));
        }
      }
      out.delete(w);
      return out;
    }

    /* Ranked corrections for a misspelled word: [{ word, cost, score }] (lower score = better). */
    function suggest(word, prev, limit = 5) {
      const w = lower(word);
      if (!w || w.length > 32 || !/^[a-z][a-z']*$/.test(w)) return [];
      const cacheKey = w + '|' + lower(prev);
      if (suggestCache.has(cacheKey)) return suggestCache.get(cacheKey).slice(0, limit);

      const found = new Map();
      const add = (shown, cost) => {
        const key = lower(shown);
        if (key === w && shown === word) return;
        const prevCost = found.get(key);
        if (!prevCost || cost < prevCost.cost) found.set(key, { word: shown, cost });
      };
      if (TYPO_MAP[w]) add(TYPO_MAP[w], 0);
      const cap = w[0].toUpperCase() + w.slice(1);
      if (cap !== word && dictValid(cap) && !dictValid(w)) add(cap, 0.05);
      if (w.length <= 5 && dictValid(w.toUpperCase()) && !dictValid(w)) add(w.toUpperCase(), 0.1);

      const max = w.length <= 3 ? 1.05 : w.length <= 5 ? 1.6 : 2.1;
      const wc = toCodes(w), wm = maskOf(wc);
      // Each edit changes at most two letters of the letter set, so a large
      // letter-set difference rules a word out before the costly comparison.
      const maxBits = Math.floor(max / 0.45) * 2;
      const consider = (key, kc) => {
        let c = editCodes(wc, kc, max);
        if (c === Infinity) return;
        c += firstLetterPenalty(w, key);
        if (c > max) return;
        const shown = surface(key);
        if (!personal.has(key) && !dictValid(shown)) return;
        add(shown, c);
      };
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (Math.abs(key.length - w.length) > 2 || popcount(wm ^ masks[i]) > maxBits) continue;
        consider(key, codes[i]);
      }
      personal.forEach(key => consider(key, toCodes(key)));
      // Rare but valid words just one edit away (not in the frequency list).
      if (w.length >= 4 && found.size < limit) {
        for (const v of oneEditVariants(w)) {
          if (!rank.has(v) && dictValid(v)) add(v, editCodes(wc, toCodes(v), 2.5) + firstLetterPenalty(w, v));
        }
      }

      const typedLower = word === w;
      const ranked = Array.from(found.values()).map(c => {
        const key = lower(c.word);
        // A name ("Polly") is an unlikely fix for a lowercase word, unless only the capital differs.
        const nameCost = typedLower && /^[A-Z]/.test(c.word) && key !== w ? 1.5 : 0;
        const score = c.cost * 2.6 + nameCost - 0.45 * freqScore(key) - learnedBonus(key) - 0.6 * contextBonus(prev, key);
        return { word: c.word, cost: c.cost, score };
      }).sort((a, b) => a.score - b.score);
      if (suggestCache.size > 300) suggestCache.delete(suggestCache.keys().next().value);
      suggestCache.set(cacheKey, ranked.slice(0, 8));
      return ranked.slice(0, limit);
    }

    /* A replacement only when the fix is near-certain; otherwise null. */
    function autocorrect(word, prev) {
      const w = lower(word);
      if (personal.has(w) || ignored.has(w)) return null;
      if (TYPO_MAP[w]) return TYPO_MAP[w];
      if (w.length < 5 || isKnown(word)) return null;
      const list = suggest(word, prev, 3);
      const best = list[0];
      if (!best || best.cost > 0.62) return null;
      const r = rank.get(lower(best.word));
      if (r === undefined || r > 12000) return null;
      const second = list[1];
      if (second && second.score - best.score < 1.6) return null;
      return best.word;
    }

    /* Light grammar checks on the two most recent words. */
    function grammar(prev, word) {
      const p = lower(prev), w = lower(word);
      if (!p || !w) return null;
      if (p === w && !REPEAT_OK.has(w)) return { type: 'repeat', text: word };
      if ((p === 'a' || p === 'an') && /^[a-z]/.test(w) && isKnown(w) && w.length > 1) {
        const want = wantsAn(w) ? 'an' : 'a';
        if (want !== p) return { type: 'article', text: (prev[0] === 'A' ? want[0].toUpperCase() + want.slice(1) : want) };
      }
      return null;
    }

    return { isKnown, complete, fuzzyComplete, predict, suggest, autocorrect, grammar, setUser, learnLocal, typoFor: w => TYPO_MAP[lower(w)] || null };
  }

  const REPEAT_OK = new Set(['that', 'had', 'is', 'do', 'very', 'so', 'bye', 'no', 'ha', 'la', 'really', 'many', 'go', 'yes', 'well', 'more', 'far', 'long', 'again', 'now', 'oh', 'hey', 'wait', 'please', 'never', 'cha']);
  // Vowel letters with a consonant sound ("a user", "a one-off") and silent-h words ("an hour").
  const AN_EXCEPT = /^(?:uni(?:corn|cycl|f|on|qu|son|t|vers|later|sex)|unan|use|usu|uti|ura|ure|uro|ute|ubiq|ukr|eu|ewe|one|once)/;
  const AN_SILENT_H = /^(?:hour|honest|honou?r|heir)/;
  function wantsAn(w) {
    if (AN_SILENT_H.test(w)) return true;
    if (/^[aeiou]/.test(w)) return !AN_EXCEPT.test(w);
    return false;
  }

  root.LexiAssistEngine = { create, editCost, TYPO_MAP };
})(typeof globalThis !== 'undefined' ? globalThis : window);
