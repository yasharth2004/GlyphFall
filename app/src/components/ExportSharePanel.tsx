import { useRef, useState } from 'react';
import {
  detectVideoExportSupport,
  exportAnimatedGif,
  exportAnimatedWebM,
  exportStaticPng,
  triggerBlobDownload,
  type PngExportVariant,
  type VideoQualityTier,
} from '../export/MediaExporters';
import type { AnimationConfig } from '../types/animation';
import type { ParsedSourceImage } from '../types/source';
import {
  ConfigValidationError,
  encodeConfigToShareUrl,
  exportConfigToJson,
  importConfigFromJson,
} from '../utils/configSerializer';

export interface ExportSharePanelProps {
  isOpen: boolean;
  source: ParsedSourceImage | null;
  sourceName: string;
  config: AnimationConfig;
  transparentPngDefault: boolean;
  onChangeTransparentPngDefault: (val: boolean) => void;
  onImportConfig: (config: AnimationConfig, transparentDefault: boolean) => void;
  onClose: () => void;
}

export function ExportSharePanel({
  isOpen,
  source,
  sourceName,
  config,
  transparentPngDefault,
  onChangeTransparentPngDefault,
  onImportConfig,
  onClose,
}: ExportSharePanelProps) {
  const [pngVariant, setPngVariant] = useState<PngExportVariant>(
    transparentPngDefault ? 'transparent' : 'final'
  );
  const [pngWidth, setPngWidth] = useState<number>(1280);

  const [gifWidth, setGifWidth] = useState<number>(640);
  const [gifFps, setGifFps] = useState<10 | 15 | 24>(15);
  const [exportDuration, setExportDuration] = useState<number>(
    config.totalDuration
  );

  const [videoWidth, setVideoWidth] = useState<number>(960);
  const [videoFps, setVideoFps] = useState<24 | 30>(30);
  const [videoQuality, setVideoQuality] = useState<VideoQualityTier>('high');

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const videoSupport = detectVideoExportSupport();
  const baseSlug =
    sourceName
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || 'ascii-art';

  const isLargeSource = (source?.metadata.totalCharacters ?? 0) >= 15000;

  const handleExportPng = async () => {
    if (!source || isExporting) return;
    setErrorMessage(null);
    setStatusMessage('Rendering high-resolution PNG…');
    try {
      const { blob, width, height } = await exportStaticPng(source, {
        variant: pngVariant,
        width: pngWidth,
        includeInvisibleCharacters: config.includeInvisibleCharacters,
        appearance: config.appearance,
      });
      triggerBlobDownload(blob, `${baseSlug}-${pngVariant}-${width}x${height}.png`);
      setStatusMessage(`Exported PNG (${width}×${height}).`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'PNG export failed.'
      );
      setStatusMessage(null);
    }
  };

  const handleExportGif = async () => {
    if (!source || isExporting) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setExportProgress(0);
    setErrorMessage(null);
    setStatusMessage('Preparing GIF export…');

    try {
      const { blob, width, height, frames, durationMs } =
        await exportAnimatedGif(
          source,
          config,
          {
            width: gifWidth,
            fps: gifFps,
            durationSeconds: exportDuration,
          },
          (frac, msg) => {
            setExportProgress(frac);
            setStatusMessage(msg);
          },
          controller.signal
        );
      triggerBlobDownload(blob, `${baseSlug}-${config.pattern}.gif`);
      setStatusMessage(
        `Exported GIF (${width}×${height}, ${frames} frames in ${(
          durationMs / 1000
        ).toFixed(1)}s).`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage('GIF export cancelled.');
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'GIF export failed.'
        );
        setStatusMessage(null);
      }
    } finally {
      abortRef.current = null;
      setIsExporting(false);
    }
  };

  const handleExportWebM = async () => {
    if (!source || isExporting || !videoSupport.supported) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setExportProgress(0);
    setErrorMessage(null);
    setStatusMessage('Recording WebM stream…');

    try {
      const { blob, width, height, durationMs } = await exportAnimatedWebM(
        source,
        config,
        {
          width: videoWidth,
          fps: videoFps,
          durationSeconds: exportDuration,
          quality: videoQuality,
        },
        (frac, msg) => {
          setExportProgress(frac);
          setStatusMessage(msg);
        },
        controller.signal
      );
      triggerBlobDownload(blob, `${baseSlug}-${config.pattern}.webm`);
      setStatusMessage(
        `Exported WebM (${width}×${height} in ${(durationMs / 1000).toFixed(1)}s).`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage('WebM export cancelled.');
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'WebM export failed.'
        );
        setStatusMessage(null);
      }
    } finally {
      abortRef.current = null;
      setIsExporting(false);
    }
  };

  const handleExportJson = () => {
    const json = exportConfigToJson(config, transparentPngDefault);
    const blob = new Blob([json], { type: 'application/json' });
    triggerBlobDownload(blob, `${baseSlug}-config.json`);
    setErrorMessage(null);
    setStatusMessage('Exported configuration JSON.');
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const { config: imported, transparentPngDefault: transPref } =
        importConfigFromJson(text);
      onImportConfig(imported, transPref);
      setPngVariant(transPref ? 'transparent' : 'final');
      setExportDuration(imported.totalDuration);
      setErrorMessage(null);
      setStatusMessage(`Imported configuration from ${file.name}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof ConfigValidationError || err instanceof Error
          ? err.message
          : 'Failed to import configuration JSON.'
      );
      setStatusMessage(null);
    }
  };

  const handleCopyShareLink = async () => {
    const url = encodeConfigToShareUrl(
      config,
      `${window.location.origin}${window.location.pathname}`
    );
    setShareUrl(url);
    setErrorMessage(null);
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        setStatusMessage(
          'Copied shareable config link! Note: recipients must upload their own HTML source.'
        );
        return;
      } catch {
        // Fallback to showing the URL field below
      }
    }
    setStatusMessage(
      'Shareable URL generated below. Recipients must upload their own HTML source.'
    );
  };

  return (
    <aside className="export-drawer" aria-label="Export and sharing panel">
      <div className="settings-header">
        <h2 className="settings-title">Export &amp; Sharing</h2>
        <button
          type="button"
          className="settings-reset-btn"
          onClick={onClose}
          aria-label="Close export panel"
        >
          Close
        </button>
      </div>

      {errorMessage && (
        <div className="panel-alert error" role="alert">
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div className="panel-alert info" role="status">
          {statusMessage}
        </div>
      )}

      {isExporting && (
        <div className="export-progress-box">
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${Math.round(exportProgress * 100)}%` }}
            />
          </div>
          <button
            type="button"
            className="hud-btn"
            onClick={() => abortRef.current?.abort()}
          >
            Cancel Export
          </button>
        </div>
      )}

      <div className="settings-section">
        <h3 className="settings-subtitle">Static Image (PNG)</h3>
        <label className="settings-select">
          <span>Variant</span>
          <select
            value={pngVariant}
            onChange={(e) => {
              const val = e.target.value as PngExportVariant;
              setPngVariant(val);
              onChangeTransparentPngDefault(val === 'transparent');
            }}
          >
            <option value="final">Final Reconstructed</option>
            <option value="static">Original Static Grid</option>
            <option value="transparent">Transparent Background</option>
          </select>
        </label>
        <label className="settings-select">
          <span>Width</span>
          <select
            value={pngWidth}
            onChange={(e) => setPngWidth(Number(e.target.value))}
          >
            <option value={960}>960 px</option>
            <option value={1280}>1280 px</option>
            <option value={1920}>1920 px</option>
          </select>
        </label>
        <button
          type="button"
          className="hud-btn primary"
          disabled={!source || isExporting}
          onClick={handleExportPng}
        >
          Export PNG
        </button>
      </div>

      <div className="settings-section">
        <h3 className="settings-subtitle">Animated GIF</h3>
        <div className="export-two-col">
          <label className="settings-select-col">
            <span>Resolution</span>
            <select
              value={gifWidth}
              onChange={(e) => setGifWidth(Number(e.target.value))}
            >
              <option value={480}>480 px</option>
              <option value={640}>640 px</option>
              <option value={800}>800 px</option>
              <option value={960}>960 px</option>
            </select>
          </label>
          <label className="settings-select-col">
            <span>Frame rate</span>
            <select
              value={gifFps}
              onChange={(e) => setGifFps(Number(e.target.value) as 10 | 15 | 24)}
            >
              <option value={10}>10 fps</option>
              <option value={15}>15 fps</option>
              <option value={24}>24 fps</option>
            </select>
          </label>
        </div>
        <label className="settings-slider">
          <div className="settings-slider-top">
            <span>Export duration</span>
            <strong>{exportDuration.toFixed(1)} s</strong>
          </div>
          <input
            type="range"
            min={1.5}
            max={10.0}
            step={0.5}
            value={exportDuration}
            onChange={(e) => setExportDuration(Number(e.target.value))}
          />
        </label>
        {isLargeSource && (
          <p className="settings-note">
            Large 20,000-char source detected: 640px at 15fps is recommended for
            fast GIF encoding.
          </p>
        )}
        <button
          type="button"
          className="hud-btn"
          disabled={!source || isExporting}
          onClick={handleExportGif}
        >
          Export GIF
        </button>
      </div>

      <div className="settings-section">
        <h3 className="settings-subtitle">Video (WebM)</h3>
        {videoSupport.supported ? (
          <>
            <div className="export-two-col">
              <label className="settings-select-col">
                <span>Resolution</span>
                <select
                  value={videoWidth}
                  onChange={(e) => setVideoWidth(Number(e.target.value))}
                >
                  <option value={720}>720 px</option>
                  <option value={960}>960 px</option>
                  <option value={1280}>1280 px</option>
                </select>
              </label>
              <label className="settings-select-col">
                <span>Quality</span>
                <select
                  value={videoQuality}
                  onChange={(e) =>
                    setVideoQuality(e.target.value as VideoQualityTier)
                  }
                >
                  <option value="standard">Standard (2.5M)</option>
                  <option value="high">High (5M)</option>
                  <option value="ultra">Ultra (10M)</option>
                </select>
              </label>
            </div>
            <label className="settings-select">
              <span>Frame rate</span>
              <select
                value={videoFps}
                onChange={(e) => setVideoFps(Number(e.target.value) as 24 | 30)}
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
              </select>
            </label>
            <button
              type="button"
              className="hud-btn"
              disabled={!source || isExporting}
              onClick={handleExportWebM}
            >
              Export WebM Video
            </button>
          </>
        ) : (
          <p className="settings-note">{videoSupport.reason}</p>
        )}
      </div>

      <div className="settings-section">
        <h3 className="settings-subtitle">Share &amp; Config JSON</h3>
        <div className="export-two-col">
          <button
            type="button"
            className="hud-btn"
            onClick={handleExportJson}
          >
            Export JSON
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => jsonInputRef.current?.click()}
          >
            Import JSON
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void handleImportJsonFile(file);
                e.target.value = '';
              }
            }}
          />
        </div>
        <button
          type="button"
          className="hud-btn"
          onClick={handleCopyShareLink}
        >
          Copy Shareable Config Link
        </button>
        {shareUrl && (
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="share-url-input"
            aria-label="Shareable configuration URL"
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
        <p className="settings-note">
          Share links store only animation settings (never large HTML files).
          Recipients must upload or select an HTML source.
        </p>
      </div>
    </aside>
  );
}
