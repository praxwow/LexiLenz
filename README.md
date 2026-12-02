<h1>LexiLenz <sup><sub>1.0</sub></sup></h1><p><strong>Read it. Understand it. Write it.</strong></p><p>A language toolkit for your browser.<br>
Extract text from images, translate what you read, and write with confidence.</p><p>
  <img src="https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white" alt="Chrome Extension">
  <img src="https://img.shields.io/badge/Manifest-V3-5C6BC0" alt="Manifest V3">
  <img src="https://img.shields.io/badge/OCR-Offline%20%2B%20Online-168B72" alt="Offline and online OCR">
  <img src="https://img.shields.io/badge/Writing%20Assist-Local-7B61A8" alt="Local Writing Assist">
</p></div>✨ What is LexiLenz?
LexiLenz brings image text recognition, translation, word meanings, read-aloud, and English writing assistance into one convenient Chrome extension.

Read text from an image or screen region, understand selected webpage text, and get spelling and word suggestions while you type. Use supported OCR models offline, or connect optional online services when you need them.
<table>
  <tr>
    <td width="50%">
      <h3>🔎 Read</h3>
      Recognize text in images, screenshots, posters, and screen captures.
    </td>
    <td width="50%">
      <h3>🌍 Understand</h3>
      Translate selected text and look up word meanings.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>✍️ Write</h3>
      Get local English spelling suggestions, typo corrections, and word completions.
    </td>
    <td width="50%">
      <h3>🔊 Listen</h3>
      Hear recognized, edited, or translated text using browser speech.
    </td>
  </tr>
</table>🚀 Features
🔎 OCR · Read text anywhere
- Capture a screen region and recognize its text.
- Right-click an image and choose LexiLenz: read text in this image.
- Edit recognized text in the floating result card.
- Copy text, search it, translate it, look up words, or read it aloud.
- Optional auto-copy to clipboard.
- Supports text in screenshots, posters, graphics, scanned pages, menus, slides, and other images.
OCR quality depends on image clarity, font, layout, contrast, and the selected recognition model.
🧠 Choose how OCR works
Mode	What it does
PP-OCR AI Offline	Recognizes text with an installed local model. Image processing stays on your device.
OCR.space API Online	Sends the selected image to OCR.space for cloud recognition. Requires an API key.
Auto	Tries local OCR first and may use OCR.space as a fallback when Online services and an API key are enabled.


Online fallback is unavailable when Online services are disabled or no API key is configured.
🌐 Multilingual OCR packs
Install supported recognition packs from the built-in Language Manager. Models and character dictionaries are downloaded on demand and stored in your browser's IndexedDB.

Available offline pack groups in this release:
- Chinese (Simplified and Traditional), English, and Japanese starter pack
- Arabic, Persian, Urdu, and Sindhi
- Cyrillic languages
- Devanagari languages, including Hindi, Marathi, Nepali, Sanskrit, Maithili, and Konkani
- Greek
- English-only pack
- East Slavic languages, including Russian, Ukrainian, and Belarusian
- Korean
- Latin-script languages (40+)
- Tamil
- Telugu
- Thai
The Chinese/English/Japanese starter pack is shared and installed as one pack. The OCR runtime and shared text detector are bundled with the extension; recognition packs are separate downloads.
Offline language note: Not every language in the selector has a verified offline model. Some scripts, including Bengali, Gujarati, Kannada, Malayalam, Punjabi, and Odia, may require OCR.space online recognition. Check the pack status in Recognition settings before using Offline mode.

📦 Language Manager
Manage language packs from the globe icon or Manage languages in Settings.
- Install, update, or remove supported packs.
- View installed pack count and storage usage.
- Follow installation progress.
- Export a pack as a .pixpack backup.
- Restore a backup on another browser profile or computer.
- Model and dictionary data are checksum-verified during restore.
Installed packs are stored in the browser profile and remain available after extension updates unless removed or browser extension data is cleared.
🌍 Translation & word meanings
- Highlight webpage text to open the translation popup (when enabled).
- Use the right-click menu LexiLenz: translate selected text.
- Choose your target language in Settings.
- Translation can use Google translation endpoints, with MyMemory as a fallback when available.
- Select a word in the OCR card to request a meaning or translated gloss.
- Multilingual lookup can use Google's dictionary/translation endpoint; English words may also use Dictionary API for fuller definitions.
Text or words you request to translate or look up are sent to the relevant online provider.
🔊 Read aloud
Listen to recognized, edited, or translated text using your browser's built-in speech synthesis.
- Listen
- Pause and resume
- Stop
LexiLenz uses voices available in your browser or operating system. No separate text-to-speech account is required.
🔤 Search
Search recognized or selected text with your preferred provider:

Google · Bing · DuckDuckGo · YouTube · Wikipedia

Choose your provider in Settings. Search actions open the provider and send the query you selected.
✍️ Offline English Writing Assist
Local English writing assistance works in supported text fields, text areas, rich-text editors, and the LexiLenz OCR card.
- Spelling suggestions for misspelled words
- Common typo correction for clear, frequent typing mistakes
- Word completions while typing
- Personal dictionary to add words you use
- Ignore words you don't want flagged
- Undo correction when available
- Local processing with the bundled English dictionary
Writing Assist is English-focused in this release. It does not send typed text to LexiLenz servers or third-party writing services. It avoids password, payment, one-time-code, and other sensitive fields, along with code-like editors where appropriate. Website editors differ, so behavior may vary by site.
⚙️ Preferences & convenience
- Dark theme
- Custom capture shortcut (default: Alt+Shift+A)
- Translation target language
- Preferred search provider
- OCR engine and language
- Auto-copy toggle
- Selected-text translation toggle
- Online services toggle
- Writing Assist master toggle and individual controls for suggestions, typo correction, and completions
🧩 Install
Load in Chrome
1. Download or clone this repository.
2. Open chrome://extensions in Chrome.
3. Enable Developer mode.
4. Click Load unpacked.
5. Select the extension folder containing manifest.json.
Pin LexiLenz to the Chrome toolbar for quick access.
Install an OCR language pack
1. Open LexiLenz Settings.
2. Open Language Manager using the globe icon or Manage languages.
3. Install Chinese, English & Japanese, the recommended starter pack.
4. Install additional packs for the scripts you need.
5. Wait until the pack shows as installed.
The starter recognition pack is a separate download and is not included in the extension ZIP. Install it before using local OCR for English, Chinese, or Japanese.
Optional: set up online OCR
1. Get an OCR.space API key from OCR.space.
2. Open Settings and expand Online OCR · OCR.space.
3. Enter the key and click Test.
4. Enable Online services if you want cloud OCR or Auto-mode fallback.
The API key is stored in Chrome's local extension storage. LexiLenz does not encrypt the key itself; protect access to your browser profile. OCR.space usage and any charges are governed by your OCR.space account.
🪄 How to use
<details>
<summary><strong>Read text from an image</strong></summary>1. Right-click an image.
2. Choose LexiLenz: read text in this image.
3. Review or edit the text in the LexiLenz card.
4. Copy, translate, look up a word, or listen to the result.
</details><details>
<summary><strong>Read a screen region</strong></summary>1. Press the LexiLenz capture shortcut (default Alt+Shift+A) or start capture from the extension.
2. Select the area you want to read.
3. Review the OCR result and use the available actions.
</details><details>
<summary><strong>Translate webpage text</strong></summary>1. Highlight the text you want to understand.
2. Use the translation popup or right-click and choose LexiLenz: translate selected text.
3. Read the translation in your selected target language.
</details>🔐 Privacy & data handling
LexiLenz is designed to keep local features local and make online processing clear through settings and user actions.
Feature	Data handling
Local OCR	With an installed offline pack, image recognition runs on your device.
Cloud OCR	When OCR.space is selected or used as an enabled Auto fallback, the selected image is sent to OCR.space.
Translation & meaning	The text or word you request is sent to the relevant provider, such as Google or MyMemory.
Writing Assist	Spelling, suggestions, completions, and personal/ignored word lists are handled locally.
OCR history	LexiLenz does not save OCR images or recognized results as persistent history.
Clipboard	Auto-copy writes recognized text to your clipboard when enabled. LexiLenz does not read clipboard contents.
Settings	Preferences use Chrome extension storage. The OCR.space key is stored in chrome.storage.local.
Language packs	Models are downloaded from the pinned model repositories when installed or updated.


See [PRIVACY_POLICY.html](PRIVACY_POLICY.html) for the full privacy policy and external-service details.
🛠 Troubleshooting
<details>
<summary><strong>OCR says a language pack is not installed</strong></summary>- Open Language Manager and install the pack required for your selected OCR language.
- For Auto-detect, install the Chinese/English/Japanese starter pack.
- If your script has no offline pack, enable Online services and configure OCR.space, or choose a supported offline pack.
</details><details>
<summary><strong>Right-click image OCR does not recognize text</strong></summary>- Use an image with clear, high-resolution text.
- Confirm the correct offline pack is installed, or configure OCR.space for online OCR.
- Try screen-region capture as an alternative.
- Some websites use protected, dynamically rendered, or unusual image sources that may limit direct image processing.
</details><details>
<summary><strong>Online OCR does not work</strong></summary>- Check that Online services is enabled.
- Confirm the OCR.space API key is entered and passes Test.
- Check your network and OCR.space account usage.
</details><details>
<summary><strong>Writing Assist does not appear</strong></summary>- Confirm Writing Assist and the desired sub-features are enabled.
- Try a normal text field or supported rich-text editor.
- Some websites use custom editors or restricted frames that may not support extension input assistance.
</details>🧾 Permissions
LexiLenz requests browser permissions needed to capture and process images, show context-menu actions, store preferences and language packs, and provide optional page-text and writing features.

Website access lets LexiLenz operate on supported pages. It is not used to create persistent browsing history.
📚 Documentation
- [MODEL_LIBRARY_GUIDE.txt](MODEL_LIBRARY_GUIDE.txt) · install and manage OCR packs
- [PRIVACY_POLICY.html](PRIVACY_POLICY.html) · privacy and external-service details
- [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) · bundled components and model notices
- [](LICENSES/) · third-party license texts
📌 Project details
- Release: LexiLenz 1.0
- Platform: Chrome extension
- Manifest: Version 3
- Minimum Chrome version: 116
- Language packs: Managed separately from the extension package
- Offline OCR: Depends on the installed compatible model pack
<div align="center"><strong>LexiLenz</strong>

<sub>Read it. Understand it. Write it.</sub>
</div>
