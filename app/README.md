# Falling Typography — ASCII Image Reconstruction Engine

An interactive Canvas 2D generative-art application that parses HTML-based ASCII / text-image exports, preserves every character's exact grid layout, font metrics, and colors, and reconstructs the artwork from thousands of falling typographic particles.

---

## 1. Project Overview & Main Features

- **Source-Accurate HTML Parsing:** Uses `DOMParser` to traverse `<pre>`, `<b>`, `<span>`, `<font>`, `<br>`, and block elements while preserving whitespace, line breaks, character order, opacity, font family/size/weight, and per-character colors.
- **Measured Monospace Layout:** Measures actual browser `<pre>` glyph advance width and line height, scaling uniformly to fit desktop, laptop, tablet, and mobile viewports without distorting the original aspect ratio.
- **Deterministic Closed-Form Physics Engine:** Every particle follows analytical gravity acceleration and smooth cubic deceleration into its exact `(targetX, targetY)` coordinate. Seeking, scrubbing, pausing, resuming, resizing, and reverse playback are deterministic across refresh rates.
- **Offscreen Landed-Layer Caching:** Permanently landed characters are stamped once onto an offscreen canvas layer so large compositions (`20,000+` characters) do not redraw stationary glyphs on every frame.
- **6 Selectable Motion Styles:** `Gravity Fall` (default), `Spiral Fall`, `Wind Effect`, `Swarm Formation`, `Explosive Reconstruction`, and `Smooth Fade`.
- **11 Reconstruction Patterns:** `Natural Rain`, `Wave Reconstruction`, `Left to Right`, `Right to Left`, `Top to Bottom`, `Bottom to Top`, `Diagonal Wave`, `Circular Wave`, `Center Outward`, `Outside Inward`, and `Random Scatter`.
- **Interactive Character Inspection:** O(1) Canvas grid hit-testing (`Inspect` toggle or `I` key, hover or tap) displays character value, `(row, col)`, color hex + swatch, target coordinates, and animation state without creating per-character DOM nodes.
- **Appearance & Atmosphere Customization:** Adjust character size, spacing, monospace font family, background color, opacity, subtle character glow, vignette gradient, background fade-in, ambient particles, and arrival glow—with a one-click **Reset to Original Appearance**.
- **Region-Based Animation:** Animate only the `Entire Composition`, `Upper`, `Lower`, `Left`, `Right`, or `Center` region while keeping unselected characters pinned at their destinations.
- **Toggleable Cinematic Effects:** Subtle motion trails, velocity-based opacity, fast-decaying landing highlights (zero permanent glow on the completed frame), and organic descent sway.
- **Interactive Timeline & Playback:** Play, Pause, Resume, Restart, Reverse, Skip to Completion, Reset, Speed (`0.25×`–`3×`), and live timeline scrubbing (`0%`–`100%`).
- **Invisible Character Optimization:** Pure background-colored characters (e.g., `#000000` on `#000000`) are skipped from animation/rendering by default while preserving their grid row and column coordinates, with a toggle in Settings.
- **Presets & Persistence:** Seven built-in presets (`Cinematic`, `Rain`, `Wave`, `Center Out`, `Spiral Vortex`, `Rapid`, `Minimal`) plus custom preset saving, renaming, and deletion in `localStorage` (backward-compatible with v1 & v2 JSON/URL configs).
- **Media Export & Sharing:** Export static PNGs (final, original static, or transparent background), animated GIF89a, WebM video (in supported browsers), configuration JSON files, and compact `?cfg=` shareable configuration URLs.
- **Presentation Mode:** Fullscreen distraction-free view with minimal playback controls and `Escape` exit.

---

## 2. Technology Stack

- **React 18** + **TypeScript 5**
- **Vite 5** (development server & production bundler)
- **HTML5 Canvas 2D API** + `requestAnimationFrame`
- **Vitest** + **jsdom** (automated test suite)
- Zero external animation, UI, or GIF-encoding runtime dependencies.

---

## 3. Folder Structure

```text
app/
  public/
    samples/
      index.html              # Copy of 63x125 sample (7,875 chars / 3,892 visible)
      index2.html             # Copy of 100x200 sample (20,000 chars / 10,268 visible)
  src/
    components/
      AnimationCanvas.tsx     # HiDPI Canvas 2D host & ResizeObserver
      AnimationControls.tsx   # Playback, pattern, speed, view mode & presentation bar
      ExportSharePanel.tsx    # PNG, GIF, WebM, JSON config & URL share drawer
      HtmlReferenceView.tsx   # Sanitized <pre> HTML reference renderer
      ProgressIndicator.tsx   # Interactive timeline scrubber & particle counts
      SettingsPanel.tsx       # Presets, physics sliders, effects & visibility toggles
      WorkspaceHeader.tsx     # App branding, session source manager & presentation trigger
    engine/
      AnimationEngine.ts      # rAF loop, visibility handling, seek, playback state machine
      CanvasRenderer.ts       # Batched static renderer & offscreen landed-layer cache
      Particle.ts             # Particle creation, reset & snap helpers
      ParticleManager.ts      # Grid-to-particle builder, pattern timing & resize remapping
      PhysicsEngine.ts        # Deterministic closed-form kinematics evaluator
    export/
      GifEncoder.ts           # Zero-dependency GIF89a encoder & palette quantizer
      MediaExporters.ts       # Static PNG, animated GIF & MediaRecorder WebM pipelines
    hooks/
      useAnimationEngine.ts   # React bridge with reduced-motion & URL config support
    parser/
      CharacterExtractor.ts   # Recursive DOM character & style extractor
      HTMLImageParser.ts      # Input validation, error handling & metadata builder
    styles/
      global.css
      animation.css
      controls.css
    types/
      animation.ts
      particle.ts
      source.ts
    utils/
      canvasUtils.ts          # DPR capping (<=2) & crisp font helper
      configSerializer.ts     # JSON validation/import/export & Base64URL share links
      easing.ts               # Easing curves & clamping
      fontMetrics.ts          # Browser <pre>/Canvas font measurement & proportional scaling
      presetStorage.ts        # localStorage CRUD for custom presets
    App.tsx
    main.tsx
  index.html
  package.json
  README.md
  tsconfig.json
  vite.config.ts
  vitest.config.ts
```

---

## 4. Installation & Commands

Run commands inside `app/`:

```bash
cd /Users/yasharthkesarwani/Downloads/ASCII_image/app
npm install
```

### Development Server
```bash
npm run dev
```

### Automated Tests
```bash
npm test
```

### Production Build & Local Preview
```bash
npm run build
npm run preview
```

---

## 5. Loading & Managing HTML Sources

- **Supplied Samples:** `public/samples/index.html` (`63×125`) and `public/samples/index2.html` (`100×200`) are preloaded in the header source dropdown (original workspace root files remain untouched).
- **Upload / Drag & Drop:** Click **Upload HTML** in the header or drop any `.html`/`.htm`/`.txt` file onto the window.
- **Session Source Actions:** Use **Rename** to label the source for the current session, **Reload** to re-parse the active source, or **Remove** to remove a source from the session list. Uploaded HTML is kept in memory only and never auto-persisted to `localStorage`.
- **View Modes:** Switch between **Canvas** (particle animation), **Compare Split** (original `<pre>` HTML beside static Canvas 2D), and **Original HTML**.

---

## 6. Animation Engine & Patterns

1. **Parsing & Metrics:** `HTMLImageParser` extracts a character grid and measures actual monospace cell dimensions via `measureSourceFontMetrics`.
2. **Precomputed Destinations:** `computeLayoutMetrics` computes a single uniform scale factor so every character lands at its exact proportional cell center `(targetX, targetY)`.
3. **Closed-Form Kinematics:** Each particle computes its freefall acceleration phase (`v0`, `g`, `vMax`) followed by a `C¹`-continuous cubic deceleration settling phase (`settleDist`, `settleDuration`), normalized to fit `totalDuration`. Evaluating `PhysicsEngine.evaluateAt(particles, t)` produces identical positions at any timestamp or scrubbed progress percentage.
4. **Spawn Patterns:**
   - **Natural Rain:** Widely varied heights, speeds, and staggered delays across the whole image.
   - **Wave Reconstruction:** Sweeping horizontal/diagonal waves across columns and rows.
   - **Center Outward:** Radial distance from the image center initiates center characters first.
   - **Randomized:** Stratified grid-balanced randomized sequence across all regions.
   - **Top to Bottom:** Progressive cascade from row `0` down to the bottom row.

---

## 7. Playback Controls & Keyboard Shortcuts

| Action | Control / Shortcut |
| --- | --- |
| Play / Pause / Resume | `Space` |
| Restart animation | `R` |
| Reverse playback | `B` |
| Skip to completed image | `End` |
| Toggle character inspection | `I` |
| Scrub timeline ±5% | `ArrowLeft` / `ArrowRight` |
| Timeline scrubbing | Drag top-left progress bar |
| Presentation mode | **Present** button (`Esc` to exit) |
| Close open drawers | `Esc` |

Shortcuts are automatically ignored while typing inside inputs, selects, or buttons.

---

## 8. Configuration Options & Presets

Available in **Settings**:
- **Presets:** `Cinematic`, `Rain`, `Wave`, `Center Out`, `Rapid`, `Minimal`, plus custom user presets saved to `localStorage` (`Save`, `Edit`, `×` delete, `Restore Built-ins`).
- **Physics & Timing:** `Gravity strength` (`300–4000 px/s²`), `Min falling speed` (`20–600 px/s`), `Max falling speed` (`300–3500 px/s`), `Spawn height` (`40–800 px`), `Horizontal drift` (`0–120 px`), `Stagger delay` (`0.1–6.0 s`), `Total duration` (`1.5–15.0 s`), `Animation speed` (`0.25–3.0×`).
- **Cinematic Effects:** `Subtle motion trails`, `Velocity-based opacity`, `Landing highlights`, `Organic descent sway`.
- **Visibility:** `Animate invisible characters` (includes pure background-colored characters such as `#000000`).

---

## 9. Export & Sharing Guide

Open **Export & Share** in the header:

- **PNG Export:** Exports `Final Reconstructed`, `Original Static Grid`, or `Transparent Background` PNG rendered directly by `CanvasRenderer` at `960px`, `1280px`, or `1920px` width (aspect-ratio preserved).
- **GIF Export:** Client-side GIF89a encoder with resolution (`480–960px`), frame rate (`10 / 15 / 24 fps`), duration slider, progress bar, and cancel button.
  - *Trade-off for 20,000-character sources:* Use `640px` at `15 fps` for fast client-side encoding; higher widths/FPS increase per-frame `getImageData` quantization and LZW time.
- **WebM Video Export:** Uses `canvas.captureStream()` + `MediaRecorder` (`VP9`/`VP8`) with Standard (`2.5 Mbps`), High (`5 Mbps`), or Ultra (`10 Mbps`) bitrate at `24` or `30 fps`. Automatically disabled with an explanatory message in browsers lacking WebM `MediaRecorder` support.
- **JSON Configuration:** Export or import validated `.json` configuration files without crashing on malformed inputs.
- **Shareable URLs:** Generates `?cfg=<base64url>` links containing **settings only** (large HTML files are never embedded in URLs; recipients load their own HTML source).

---

## 10. Browser Compatibility, Limitations & Troubleshooting

- **Browser Support:** Full features (Canvas 2D, File upload, Fullscreen API, PNG, GIF89a, WebM `MediaRecorder`, URL config) target modern Chromium-based browsers (Chrome/Edge). Safari/WebKit browsers without `video/webm` `MediaRecorder` support gracefully disable WebM export while keeping PNG and GIF89a active.
- **Accessibility:** Keyboard-focusable controls with `:focus-visible` outlines, ARIA labels, tab-visibility auto-pause/resume, and automatic `prefers-reduced-motion: reduce` detection.
- **Known Limitations:**
  - HTML sources that render purely via `<canvas>` without text nodes cannot be parsed into character particles.
  - Client-side WebM recording runs in real time against `captureStream()` pacing, so a 5-second WebM export takes ~5–6 seconds to record.
  - Shareable URLs carry configuration only—source HTML files remain local to your browser session.
- **Troubleshooting:**
  - *Empty screen after loading HTML:* Check the top-right diagnostic card; if all characters are `#000000`, enable **Settings → Animate invisible characters**.
  - *Slow GIF export on 20,000 characters:* Lower GIF resolution to `640px` or `480px` and `15 fps`.
