LexiLenz 1.0
Read it. Understand it. Write it.

LexiLenz is a Chrome extension that brings image text recognition, translation, word meanings, read-aloud, and offline English writing assistance into your browser.

It can read text from a screen capture or an image, help you understand selected text on a webpage, and offer spelling and word suggestions while you write.
Features
OCR: read text from images and your screen
- Capture and read: use LexiLenz to capture a screen region and recognize its text.
- Right-click image OCR: right-click an image and choose LexiLenz: read text in this image. LexiLenz tries to process the original image and can fall back to capturing and cropping the visible image.
- Editable recognition result: recognized text appears in an editable floating card, so you can correct it before copying, translating, searching, or listening.
- Copy text: copy the recognized result with one click.
- Automatic copy: optionally copy OCR text to the clipboard after recognition.
- Live result updates: OCR text can update in the result card as processing completes.
- Works with image text: posters, graphics, screenshots, scanned pages, menus, slides, and other images containing readable text.
OCR quality depends on image clarity, font, layout, contrast, and the selected recognition model.
Three OCR modes
Choose the recognition mode in Settings:
- PP-OCR AI Offline: uses the locally installed recognition model. Images are processed on your device.
- OCR.space API Online: sends the selected image to OCR.space for cloud recognition. An OCR.space API key is required.
- Auto (recommended): tries local OCR first and can use OCR.space as an online fallback when Online services are enabled and an API key is configured.
Online fallback is not automatic when Online services are disabled or no API key is configured.
Multilingual recognition with downloadable model packs
LexiLenz uses a managed language-model library. Recognition models and character dictionaries are downloaded when you install a pack and stored in your browser's IndexedDB.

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

Important: not every language in the OCR language selector has a verified offline model. Some scripts, including Bengali, Gujarati, Kannada, Malayalam, Punjabi, and Odia, may require OCR.space online recognition. Choose the relevant language and check the pack status in the Recognition section before using Offline mode.
Language Manager
Manage OCR language packs from the globe icon or Manage languages in Settings.
- Install, update, or remove supported language packs.
- View installed pack count and storage usage.
- See installation progress.
- Save an installed pack as a .pixpack backup.
- Restore a .pixpack backup on another browser profile or computer.
- Model and dictionary data are checksum-verified during backup restoration.
Previously installed language packs are stored in the browser profile and remain available after extension updates unless you remove them or clear the browser's extension data.
Translate selected webpage text
- Highlight text on a webpage to open the translation popup (when enabled).
- Use the right-click menu LexiLenz: translate selected text.
- Choose the target language in Settings.
- Translation can use Google translation endpoints, with MyMemory as a fallback when available.
Selected text is sent to the translation provider when you request translation.
Word meanings and dictionary lookup
- Select a single word in the OCR result to look up its meaning.
- Request a meaning or translated gloss in your chosen target language.
- Multilingual lookup can use Google's dictionary/translation endpoint.
- English words may also use Dictionary API for fuller definitions.
Meaning lookup sends the requested word to the relevant online provider.
Read aloud
Listen to recognized, edited, or translated text using your browser's built-in speech synthesis.
- Listen
- Pause and resume
- Stop
LexiLenz uses voices available in your browser or operating system; it does not require a separate text-to-speech account.
Search
Search recognized or selected text with your preferred provider:
- Google
- Bing
- DuckDuckGo
- YouTube
- Wikipedia
The provider can be changed in Settings. Search actions open the selected provider and send it the query you chose.
Offline English Writing Assist
LexiLenz includes local English writing assistance for supported text fields, text areas, rich-text editors, and the LexiLenz OCR card.
- Spelling suggestions: show suggestions for misspelled words.
- Common typo correction: corrects a curated set of clear, common typing mistakes.
- Word completions: suggest possible word completions while typing.
- Personal dictionary: add words you want treated as valid.
- Ignore words: choose words you do not want flagged.
- Undo correction: undo an automatic correction when available.
- Local processing: spelling checks, suggestions, and completions use the bundled English dictionary and run on your device.
Writing Assist is English-focused in this release. It does not send typed text to LexiLenz servers or third-party writing services. It avoids password, payment, one-time-code, and other sensitive fields, along with code-like editors where appropriate. Website editors differ, so behavior may vary by site.
Preferences and convenience
- Dark theme toggle
- Custom LexiLenz capture keyboard shortcut (default: Alt+Shift+A)
- Target translation language
- Preferred search provider
- OCR engine and OCR language selection
- Auto-copy toggle
- Selected-page-text translation toggle
- Online services toggle
- Writing Assist master toggle and separate controls for suggestions, typo correction, and completions
Install
Load the extension in Chrome
1. Download or clone this repository.
2. Open chrome://extensions in Chrome.
3. Turn on Developer mode.
4. Select Load unpacked.
5. Choose the extension folder containing manifest.json.
After loading, pin LexiLenz to the browser toolbar for easy access.
Install an OCR language pack
1. Open LexiLenz Settings.
2. Open Language Manager using the globe icon or Manage languages.
3. Install Chinese, English & Japanese for the recommended starter recognition pack.
4. Install additional packs for the scripts you need.
5. Wait for the pack to show as installed.
The starter recognition pack is a separate download and is not included in the extension ZIP. You need to install it before local OCR can recognize English, Chinese, or Japanese.
Set up online OCR (optional)
1. Create an OCR.space API key through OCR.space.
2. Open LexiLenz Settings and expand Online OCR · OCR.space.
3. Enter your key and use Test to check it.
4. Enable Online services if you want cloud OCR or Auto-mode fallback.
The API key is stored in Chrome's local extension storage. It is not encrypted by LexiLenz; protect access to your browser profile. OCR.space usage and any charges are governed by your OCR.space account.
How to use
Read an image
1. Right-click an image.
2. Choose LexiLenz: read text in this image.
3. Review or edit the text in the LexiLenz card.
4. Copy, translate, look up a word, or listen to the result.
Read a screen region
1. Press the LexiLenz capture shortcut (default Alt+Shift+A) or start capture from the extension.
2. Select the area you want to read.
3. Review the OCR result and use the available actions.
Translate webpage text
1. Highlight the text you want to understand.
2. Use the translation popup or right-click and choose LexiLenz: translate selected text.
3. Read the translation in your selected target language.
Privacy and data handling
LexiLenz is designed to keep local features local and make online processing explicit through its settings and actions.
- Local OCR: when using an installed offline pack, the image is processed on your device.
- Cloud OCR: when OCR.space is selected or used as an enabled Auto fallback, the selected image is sent to OCR.space.
- Translation and meaning: the text or word you request to translate or look up is sent to the relevant provider, such as Google or MyMemory.
- Writing Assist: spelling checks, suggestions, completions, and personal/ignored word lists are handled locally.
- No OCR history: LexiLenz does not save OCR images or recognized results as persistent history.
- Clipboard: Auto-copy writes the recognized text to your clipboard when enabled; LexiLenz does not read clipboard contents.
- Settings: preferences are stored through Chrome extension storage. The OCR.space key is stored in chrome.storage.local.
- Language downloads: model packs are downloaded from the pinned model repositories when you install or update them.
See [PRIVACY_POLICY.html](PRIVACY_POLICY.html) for the detailed policy and external-service descriptions.
Troubleshooting
OCR says a language pack is not installed
- Open Language Manager and install the pack required for your selected OCR language.
- For Auto-detect, install the Chinese/English/Japanese starter pack.
- If your script has no offline pack, enable Online services and configure OCR.space, or choose a supported offline pack.
Right-click image OCR does not recognize text
- Make sure the image is large and clear enough to read.
- Confirm the correct offline pack is installed, or configure OCR.space for online OCR.
- Try the image capture fallback or use the screen-region capture shortcut.
- Some websites use protected, dynamically rendered, or unusual image sources that may limit direct image processing.
Online OCR does not work
- Check that Online services is enabled.
- Confirm the OCR.space API key is entered and passes Test.
- Check your network and OCR.space account usage.
Writing Assist does not appear
- Confirm Writing Assist and the desired sub-features are enabled.
- Try a normal text field or supported rich-text editor.
- Some websites use custom editors or restricted frames that may not support extension input assistance.
Permissions
LexiLenz requests browser permissions needed to capture and process images, show context-menu actions, store preferences and language packs, and provide its optional page-text and writing features.

The extension uses website access to operate on supported pages. It does not use that access to create persistent browsing history.
Included documentation
- [MODEL_LIBRARY_GUIDE.txt](MODEL_LIBRARY_GUIDE.txt) — install and manage OCR packs
- [PRIVACY_POLICY.html](PRIVACY_POLICY.html) — privacy and external-service details
- [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) — bundled components and model notices
- [](LICENSES/) — third-party license texts
Project notes
- Minimum Chrome version in the manifest: 116
- Manifest format: Manifest V3
- Language packs are managed separately from the extension package.
- Offline recognition coverage depends on the installed model pack.
