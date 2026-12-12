# PDF Editor Studio

A 100% client-side, zero-build, offline-first PDF editor, converter, and document utility studio built with pure static HTML, CSS, and vanilla JavaScript. Ready to deploy directly on Vercel and installable as a standalone WebAPK/PWA on Android, iOS, and desktop.

## Features

- **Native PDF & Word-Style Blank PDF Editor**
  - Precision font, exact vector color, and background fill scanning for native PDF text blocks.
  - Partial substring inline formatting (bold, italic, color, font size, font family) alongside whole-block editing.
  - Direct Microsoft Word-style typing on blank PDF pages (`Blank PDF`).
  - Floating text boxes, redaction, white-out eraser, highlights, underlines, strikeout, stamps, images, shapes/arrows, freehand drawings, and AcroForm fillable fields.
  - Coordinate-accurate lossless `pdf-lib` export across standard, cropped, and rotated (`90°`, `180°`, `270°`) PDFs.
  - Page organizer (rotate, reorder, duplicate, insert blank, append PDF, interactive crop, and delete with confirmation + 5-step structural undo) and smooth two-finger pinch-to-zoom on touchscreens.
- **23 Offline Converters & PDF Utilities (`Tools` Hub)**
  - **From PDF:** Word (`.docx` with native tables/colors/images), Excel (`.xlsx`), PowerPoint (`.pptx`), TXT, RTF, JPG, PNG.
  - **To PDF:** Word (`.docx`), Excel (`.xlsx`/`.xls`/`.csv`), PowerPoint (`.pptx`), TXT, RTF, Markdown (`.md`), Images (`.jpg`/`.png`/`.webp`/`.gif`/`.bmp`) with automatic Landscape A4 sizing for wide tables.
  - **Utilities:** Merge, Split, Reduce File Size (Compress), Compress to ZIP, Extract Pages, Crop Pages, E-Sign (draw/type/upload), Add Watermark, Remove Watermark.
- **Offline-First Storage & Action AI Assistant**
  - IndexedDB (`LocalVault`) document library and Recents with Studio Light / Obsidian Dark themes.
  - Bottom-left Action AI Assistant supporting local file conversions/utilities offline and optional Gemini cloud chat (`gemini-2.5-flash` default with model selector in Settings).
  - Hardened Service Worker (`sw.js`) and Web App Manifest (`manifest.json`) with dedicated one-tap WebAPK install modal.

## Project Structure

```text
.
├── index.html
├── manifest.json
├── sw.js
├── vercel.json
├── version.json
├── css/
│   └── styles.css
├── icons/
│   ├── apple-touch-icon.png
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-maskable-192.png
│   └── icon-maskable-512.png
└── js/
    ├── pwa-boot.js
    ├── config.js
    ├── editor-core.js
    ├── editor-tools.js
    ├── pdf-export.js
    ├── converters.js
    └── app.js
```

## Local Development

Serve the repository root with any static HTTP server (required for Service Worker registration and ES/deferred scripts):

```bash
python -m http.server 4173
# or
npx serve .
```

Then open `http://localhost:4173` in your browser.

## Offline WebAPK / PWA Installation

- **Android (Chrome / Edge / Brave):** Tap the **Install** icon in the header (or `⋮` → **Install app**) to install the standalone WebAPK via `manifest.json` and `sw.js`.
- **iOS / iPadOS (Safari):** Tap **Share** → **Add to Home Screen**.
- **Desktop (Chrome / Edge):** Click the install button in the address bar or use the in-app **Install App** modal.

## Deploying to Vercel

This project has zero build steps and serves directly from the repository root (`vercel.json` configures MIME types and `Service-Worker-Allowed: /` headers for `manifest.json`, `sw.js`, and `icons/`).

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com) with **Framework Preset: Other** and empty build/output overrides (root `.`).
3. Deploy — HTTPS, `manifest.json`, and `sw.js` are served immediately with WebAPK-ready headers.
