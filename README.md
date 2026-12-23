<p align="center">
  <img src="icons/icon128.png" width="96" height="96" alt="LexiLenz icon">
</p>

<h1 align="center">LexiLenz</h1>

<p align="center"><strong>Snip any text on screen. Read it, translate it, write it right.</strong></p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-2563eb" alt="Version 1.0.0">
  <img src="https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white" alt="Chrome 116 or later">
  <img src="https://img.shields.io/badge/Manifest-V3-5C6BC0" alt="Manifest V3">
  <img src="https://img.shields.io/badge/license-MIT-16a34a" alt="MIT licence">
</p>

LexiLenz is a free Chrome extension that reads text you can see but can't select: text inside images, screenshots, posters, slides and paused videos. Press a shortcut, drag a box, and LexiLenz recognises the text on your computer. Then copy it, translate it, look up a word, listen to it or search it.

It also gives private English writing help as you type: word completions, next-word hints, spelling suggestions and fixes for obvious typos, all without sending your text anywhere.

![LexiLenz reading a Hindi notice offline and translating it to English](docs/images/card-hindi.png)

## Features

### Snip and read
- Press **Alt+Shift+A** on any page and drag over the text. The shortcut works while typing and can be changed in settings.
- Or right-click an image and choose **LexiLenz: read text in this image**.
- Fix any wrong letter directly in the result card. The translation updates as you edit.
- Auto-copy puts the recognised text on your clipboard. LexiLenz never reads the clipboard.

![The LexiLenz snipping overlay](docs/images/snip.png)

### Understand
- **Translate** into 60 languages (Google translation, with MyMemory as a backup).
- **Meaning**: select one word for a definition, with fuller English entries from Dictionary API.
- **Listen**: read aloud with your browser's built-in voices, with pause and stop.
- **Search** with Google, Bing, DuckDuckGo, YouTube or Wikipedia. A web address opens that site.
- **Translate selected text on pages**: highlight text on a website to see its translation.

### Writing assist (offline, English)
- Word completions and next-word hints. Press **Tab** to accept; **Enter** is never taken over.
- "Did you mean…" spelling suggestions, plus a/an and repeated-word checks.
- Auto-correct for clear typos ("teh" → "the", "recieve" → "receive") with an Undo button. Ctrl+Z works too.
- Learns the words you use most, on this device only.
- US English or UK/Indian English dictionary, your own word list, and a per-site on/off switch.
- Skips password, email, phone, payment and one-time-code fields, code editors and text marked as another language.

![Writing assist suggesting a completion and showing an autocorrect undo](docs/images/writing-assist.png)

## Languages

Recognition uses PaddleOCR's PP-OCRv5 models. Language packs are downloaded once from pinned Hugging Face revisions, checksum-verified, and stored in your browser.

| Pack | Covers | Mode |
| --- | --- | --- |
| Starter (recommended) | Chinese (Simplified and Traditional), English, Japanese | Offline |
| Latin script | 40+ languages, including French, German, Spanish, Portuguese, Italian, Turkish, Indonesian, Vietnamese | Offline |
| Devanagari | Hindi, Marathi, Nepali, Sanskrit, Maithili, Konkani | Offline |
| Tamil · Telugu | Tamil, Telugu | Offline |
| Arabic script | Arabic, Persian, Urdu, Sindhi, Pashto, Kurdish, Uyghur | Offline |
| Cyrillic · East Slavic | Russian, Ukrainian, Belarusian, Bulgarian, Serbian, Kazakh and others | Offline |
| Korean · Greek · Thai | One pack each | Offline |
| Other Indian scripts | Bengali, Assamese, Gujarati, Kannada, Malayalam, Odia, Punjabi, Manipuri, Santali, Bodo, Dogri, Kashmiri | Online via your OCR.space key |

In **Auto** mode LexiLenz reads offline first and only uses OCR.space when the result is uncertain or the script has no offline pack, and only if Online services is on and you've added your own key. **Offline only** never sends images anywhere.

See [MODEL_LIBRARY_GUIDE.txt](MODEL_LIBRARY_GUIDE.txt) for installing, updating, backing up and restoring packs.

## Install

LexiLenz is not on the Chrome Web Store yet.

1. [Download the ZIP](https://github.com/praxwow/LexiLenz/archive/refs/heads/main.zip) (or use **Code → Download ZIP** above) and unzip it, or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains `manifest.json`.
4. Pin LexiLenz to the toolbar.
5. Open LexiLenz settings → **Manage languages** and install the starter pack (about 17 MB) plus any script you need, for example Devanagari (about 8 MB).
6. Optional: add a free [OCR.space](https://ocr.space/ocrapi) key for scripts without an offline pack.

Tabs that were already open start working without a reload.

<p align="center"><img src="docs/images/settings.png" width="380" alt="LexiLenz settings"></p>

## Privacy

LexiLenz has no accounts, no analytics and no developer-run server.

| Data | Where it goes |
| --- | --- |
| Snipped areas and right-clicked images | Recognised on your device. Sent to OCR.space only with your key, Online services on, and OCR.space mode chosen or needed by Auto |
| Text you translate or look up | Google translation (MyMemory backup) and Dictionary API, only while Online services is on |
| What you type in text fields | Never leaves your device |
| Your words and learned typing | This browser profile only, never synced |
| OCR.space key | This browser profile only, never synced, not readable by web pages |
| Settings | Chrome storage, may sync through your Chrome account |

LexiLenz keeps no history of screenshots, recognised text or typed text. Full details: [PRIVACY_POLICY.html](PRIVACY_POLICY.html).

## Good to know

- Chrome blocks all extensions on its own pages (`chrome://`, the Chrome Web Store).
- Protected streaming video usually captures as black, so its frames can't be read.
- Clear printed text works best; zoom in before snipping very small text.
- Writing assist is English only in 1.0.0.

## Credits and licence

LexiLenz's own code is released under the [MIT licence](LICENSE). It bundles PaddleOCR.js (MIT), ONNX Runtime Web (MIT), the PP-OCRv5 text detector (Apache-2.0), Typo.js (BSD-3-Clause), Hunspell English dictionaries from SCOWL, a word list derived from wordfreq (CC BY-SA 4.0) and the Manrope typeface (OFL). See [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) and the [LICENSES](LICENSES/) folder.

Made by PraxWow at [GenCraftz](https://gencraftz.blogspot.com/). Feedback: [GenCraftz feedback page](https://gencraftz.blogspot.com/p/feedback.html) · Support: [Ko-fi](https://ko-fi.com/praxwow)
