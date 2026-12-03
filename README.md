# OCR Reader by Buildiful®

Capture or upload an image, recognize its text, and listen to it aloud. A free, mobile-friendly browser tool.

## Use

- **Take photo** opens the phone's camera interface or a desktop camera preview. **Upload image** selects an existing image. OCR begins automatically after selection or capture.
- Choose the text language before scanning, or change it to scan again. Rotate sideways images if needed. For best results use clear, well-lit printed text. Recognition may be inaccurate, especially for handwriting, complex layouts or small text.
- Edit the recognized text or type/paste your own. Select **Read aloud** to begin speech, with pause, resume and stop. Resume restarts the current short passage. Voice and speed changes apply to the next reading.
- Voice availability depends on your browser and operating system. Matching on-device voices are preferred; online or unspecified voices require confirmation. Speech may stop if the device is locked or the tab goes into the background.
- JPG, PNG and WebP are recommended. Other image types work if supported by the browser; PDFs are not supported. OCR handles one image at a time.

## Run or deploy

No build step or API key. Serve this folder over HTTP on localhost for development:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/. For GitHub Pages, publish the contents of this folder (including `.nojekyll`) in the root of the `ocr-reader` repository. Camera and clipboard access normally require HTTPS or localhost. The official tool URL is https://buildiful.github.io/ocr-reader/.

## Dependencies and privacy

- [Tesseract.js 6.0.1](https://github.com/naptha/tesseract.js/tree/v6.0.1) and [Tesseract.js-core 6.0.0](https://github.com/naptha/tesseract.js-core) (Apache-2.0), loaded from pinned jsDelivr URLs when a scan is requested. Language models are loaded from versioned `@tesseract.js-data` packages (Apache-2.0 upstream Tesseract data). First scan needs network access; subsequent downloads depend on browser caching. No offline guarantee.
- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) for read-aloud; speech voice availability varies by device. OCR is local to the browser, not a remote OCR service. Images/text are not intentionally uploaded by the app or persisted; online speech voices may process text remotely. See [Privacy](privacy.html).
- Buildiful Analytics v2.1.0, unchanged from the supplied shell; see [ANALYTICS.md](ANALYTICS.md). Allowlisted events are `ocr_camera`, `ocr_upload`, `ocr_complete`, and `read_aloud`; no content or filenames are sent as custom event parameters. Verify GA4 property settings separately before deployment.

## License

Application code is MIT licensed. Buildiful® names, logos and brand assets are excluded; see [TRADEMARKS.md](TRADEMARKS.md). Third-party dependencies retain their respective licenses.
