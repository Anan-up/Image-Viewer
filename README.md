<p align="center">
  <img width="100%" src="https://repository-images.githubusercontent.com/1368446179/676b2820-9511-4dc3-b2e8-380dbeb0ee2c" alt="Image Viewer · Anan Island pixel art">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Built%20with-HTML-32699a?style=flat-square&amp;labelColor=1e3553" alt="Built with · HTML">
  <img src="https://img.shields.io/badge/Files-Local%20only-137768?style=flat-square&amp;labelColor=1e3553" alt="Files · Local only">
</p>

<p align="center">
  <strong><a href="#user-content-guide">Guide</a> · <a href="image-viewer.html">Source</a> · <a href="LICENSE">License</a> · <a href="https://github.com/Anan-up#user-content-01-studio">Anan Island</a></strong><br>
  <sub>English · <a href="README_Simplified_Chinese.md">Simplified Chinese</a> · <a href="README_Classical_Chinese.md">Traditional Chinese</a></sub>
</p>

> **Design note** · Point at a tiny detail and turn the mouse wheel. The viewer keeps that point under your cursor as the image grows, saving you a trip back across the frame.

<a name="guide"></a>

# Image Viewer

**[Download v0.2 · HTML](https://github.com/Anan-up/Image-Viewer/releases/download/v0.2/image-viewer.html)** · [Portable ZIP](https://github.com/Anan-up/Image-Viewer/releases/download/v0.2/Image-Viewer-v0.2.zip) · [Release notes](https://github.com/Anan-up/Image-Viewer/releases/tag/v0.2)

Open local images and folders in a single HTML file. Zoom, pan or rotate without uploading your photos or changing the originals. The viewer works offline with no installation or build step.

**New in v0.2** · Large folders load thumbnails as you scroll. Fit mode keeps the full image clear of both toolbars, and zooming stays anchored to the pointer. Paste an image with `Ctrl+V` or `Cmd+V` and press `?` for shortcuts.

---

## Table of Contents

- [Quick Start](#quick-start)
- [Features](#features)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Mouse / Touch Controls](#mouse--touch-controls)
- [Privacy & Security](#privacy--security)
- [Browser Support](#browser-support)
- [Technical Implementation](#technical-implementation)
- [Known Limits & Trade-offs](#known-limits--trade-offs)
- [File Structure](#file-structure)
- [Regression Tests](#regression-tests)
- [FAQ](#faq)
- [Screenshot](#screenshot)
- [License](#license)

---

## Quick Start

1. Download [`image-viewer.html`](https://github.com/Anan-up/Image-Viewer/releases/download/v0.2/image-viewer.html) or extract it from the portable ZIP.
2. Double-click the file to open it in your browser.
3. Drag in images or a folder, use the file or folder picker, or paste a copied image with `Ctrl+V` / `Cmd+V`.

Press `?` to see the shortcuts. The viewer works offline without any installation.

---

## Features

| Category | Description |
|---|---|
| **Multi-format** | JPG / JPEG / PNG / GIF / WebP / SVG / BMP / ICO / AVIF / TIFF, subject to each browser's own decoding capability |
| **Fully local** | Images are read via `URL.createObjectURL` — **no server involved, no upload** |
| **Folder browsing** | Drag in or select a folder to include subfolders. Each batch sorts naturally by path, so `2.jpg` comes before `10.jpg` |
| **Display** | The layout adapts to narrow screens and follows your system’s light or dark theme |
| **Free zoom** | Wheel / pinch / toolbar buttons, with pointer-anchored zooming |
| **Pan** | Click-and-drag; single-finger drag on touch screens |
| **Rotate** | Rotate clockwise by 90°. Fit mode recalculates the scale, while manual zoom keeps its magnification |
| **Fit / Actual size** | One-click toggle between "fit to window" and "1:1 original pixels" |
| **Thumbnail strip** | Switch images or remove one from the list. Only nearby thumbnails load as you scroll |
| **Immersive mode** | Zoom past the fit scale to hide the bars. Move to the top or bottom edge to reveal them |
| **Fullscreen** | Native Fullscreen API, with a `webkit` prefix fallback |
| **Keyboard accessibility** | Focusable controls, screen-reader labels and a built-in shortcut guide |
| **Smooth animation** | Eased transitions for zoom / rotate, automatically disabled while dragging and pinching to stay responsive |

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Ctrl+V` / `Cmd+V` | Paste an image from the clipboard |
| `←` / `PageUp` | Previous image |
| `→` / `Space` / `PageDown` | Next image |
| `Home` / `End` | First / last image |
| `+` / `=` | Zoom in |
| `-` / `_` | Zoom out |
| `0` / `f` / `F` | Fit to window |
| `1` | Actual size (100%) |
| `r` / `R` | Rotate 90° clockwise |
| `Delete` / `Backspace` | Remove the current image from the list |
| `?` | Show keyboard shortcuts |
| `Esc` | Close the shortcut guide first, then exit fullscreen if active. With neither open, clear the list and cancel pending imports |

> With a button or thumbnail focused, **`Space` activates that control**. Removing or clearing images leaves the original files untouched.

---

## Mouse / Touch Controls

**Mouse**

- Roll the wheel over an image to zoom around the pointer. Over the thumbnail strip, the wheel scrolls through the list.
- Hold left button and drag: pan
- Double-click: toggle between "fit to window" and "actual size"
- Hover over a thumbnail and click `×` to remove it from the list
- When zoomed in, move the cursor to the top / bottom edge of the screen: temporarily summon the toolbar

**Touch**

- Drag with one finger to pan
- Tap `×` on a thumbnail to remove that image from the list
- Two-finger pinch: zoom (anchored on the midpoint of the two fingers, combined with overall two-finger translation)
- When zoomed in, move a finger to the top / bottom edge: temporarily summon the toolbar

---

## Privacy & Security

- **Local files** are displayed through object URLs created with `URL.createObjectURL(file)`. Pasting uses the image data supplied by the browser when you paste.
- **Offline use** requires only the HTML file. The viewer makes no uploads or external requests.
- **Cleanup** releases each object URL as soon as both the main view and thumbnail strip stop using it.

---

## Browser Support

Designed for modern Chromium, Firefox and Safari browsers on desktop and mobile. Folder import, clipboard images, fullscreen and individual image formats depend on browser support. If a folder drop fails, try the folder picker or select individual files.

---

## Technical Implementation

A few key design points, for future maintenance:

### 1. A single transform, with the origin pinned to the top-left

All zoom / pan / rotate operations are combined into one CSS `transform`:

```css
.stage { transform-origin: 0 0; }
```

```js
const { tx, ty, scale, rot } = state;
stage.style.transform =
  `translate(${tx}px, ${ty}px) scale(${scale}) rotate(${rot}deg)`;
```

Inside `.stage`, the image self-centers with `translate(-50%,-50%)`, so that `(tx, ty)` is always exactly "the image center in viewport coordinates". Zoom / rotate math is therefore completely decoupled from it.

### 2. Pointer-anchored zoom

Let `m` be the pointer's screen coordinates, `T` the current translation, and `k` the zoom factor:

```
T' = m - k · (m - T)
```

This formula keeps the image point under the pointer stationary before and after zooming (`k = 1` is identity, with no jump).

### 3. Stable coordinates and fit mode

The viewport covers the entire window. Only the bars move in immersive mode, so the pointer and image stay in the same coordinate system.

Fit mode takes the actual height of the toolbar and thumbnail strip into account. The formulas below use the rotated width `w` and height `h` to calculate the initial scale and center. The viewer then applies its zoom limits.

```text
availableHeight = windowHeight - toolbarHeight - thumbnailHeight
fitScale = min(windowWidth / w, availableHeight / h)
centerY = toolbarHeight + availableHeight / 2
```

### 4. Thumbnail rendering

The strip keeps the active thumbnail, the visible thumbnails and a buffer of up to three on each side. The current image shares its object URL with its thumbnail. Scrolling that thumbnail out of view keeps the full image open.

### 5. Gesture state machine

`pointers: Map<pointerId, {x, y}>` tracks every pointer and dispatches by count:

| Pointer count | Behavior |
|---|---|
| 1 | Pan |
| 2 | Pinch zoom |
| ≥3 | Ignore extra fingers, freeze the current zoom baseline (to avoid jitter) |

On release, it steps down one level at a time: `3 → 2` unconditionally rebuilds the pinch baseline, `2 → 1` becomes pan, `1 → 0` ends the gesture and restores transition animation — ruling out any frozen "neither dragging nor zooming" state.

---

## Known Limits & Trade-offs

- **Duplicates** are identified by relative path, file size and last modification time. Both folder import methods keep the top-level folder name. Importing `trip/2.jpg` separately as `2.jpg` can yield a second entry.
- **Order** follows Chinese locale sorting with numeric comparison within each batch. New batches go at the end, preserving the order of images already open.
- **Unreadable files** are reported and skipped. Other readable images can still open.
- **Large folders** still keep file references in memory. Only the rendered thumbnail count is limited to the area around the visible strip.

---

## File Structure

```text
.
├── image-viewer.html              # Standalone viewer
├── image-viewer.png               # Screenshot
├── tests/viewer.cjs               # Optional browser regression tests
├── README.md
├── README_Simplified_Chinese.md
├── README_Classical_Chinese.md
└── LICENSE
```

---

## Regression Tests

For development, install Node.js and run these commands from the repository root. The viewer itself needs no packages.

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/viewer.cjs
```

To use an existing Edge installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the full path of its executable and skip the Chromium installation step.

---

## FAQ

**Will this change the original files?**

No. Rotating, removing an image or clearing the list only affects the current session.

**Why do some images fail to open?**

A file may be damaged, or the browser may lack a decoder for that format, such as TIFF. Try opening the file directly in the same browser.

**Can I copy just the HTML file?**

Yes. The styles, JavaScript and SVG icons are all inline.

---

## Screenshot

![project-screenshot](image-viewer.png)

## License

[MIT](LICENSE)
