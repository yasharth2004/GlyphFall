import { useCallback, useEffect, useState } from 'react';
import { AnimationCanvas } from './components/AnimationCanvas';
import {
  AnimationControls,
  type SampleOption,
  type ViewMode,
} from './components/AnimationControls';
import { HtmlReferenceView } from './components/HtmlReferenceView';
import { ProgressIndicator } from './components/ProgressIndicator';
import { SettingsPanel } from './components/SettingsPanel';
import { useAnimationEngine } from './hooks/useAnimationEngine';
import { HTMLParseError, parseHTMLTextImage } from './parser/HTMLImageParser';
import type { LayoutMetrics, ParsedSourceImage } from './types/source';

const BUILTIN_SAMPLES: SampleOption[] = [
  { id: 'index', label: 'index.html (63×125)', url: '/samples/index.html' },
  { id: 'index2', label: 'index2.html (100×200)', url: '/samples/index2.html' },
];

const BLOCKED_BINARY_EXT =
  /\.(png|jpe?g|gif|webp|bmp|ico|pdf|zip|gz|tar|mp4|mov|mp3|woff2?|ttf|exe)$/i;

export function App() {
  const [samples] = useState<SampleOption[]>(BUILTIN_SAMPLES);
  const [activeSampleId, setActiveSampleId] = useState<string>('index');
  const [sourceName, setSourceName] = useState<string>('index.html');
  const [source, setSource] = useState<ParsedSourceImage | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [layoutInfo, setLayoutInfo] = useState<{
    layout: LayoutMetrics;
    drawnCount: number;
  } | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('canvas');
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const {
    engine,
    snapshot,
    config,
    activePresetId,
    drawnCount,
    play,
    pause,
    resume,
    restart,
    reverse,
    reset,
    seek,
    skipToEnd,
    updateConfig,
    applyPreset,
    resetDefaults,
  } = useAnimationEngine();

  const loadHtmlString = useCallback((rawHtml: string, name: string) => {
    try {
      const parsed = parseHTMLTextImage(rawHtml);
      setSource(parsed);
      setSourceName(name);
      setError(null);
    } catch (err) {
      const msg =
        err instanceof HTMLParseError || err instanceof Error
          ? err.message
          : 'Failed to parse HTML source.';
      setError(msg);
    }
  }, []);

  const loadSample = useCallback(
    async (sample: SampleOption) => {
      try {
        setIsLoading(true);
        setError(null);
        const res = await fetch(sample.url);
        if (!res.ok) {
          throw new Error(`Unable to fetch ${sample.url} (${res.status}).`);
        }
        const htmlText = await res.text();
        setActiveSampleId(sample.id);
        loadHtmlString(htmlText, sample.label);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to load sample HTML.';
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [loadHtmlString]
  );

  useEffect(() => {
    void loadSample(BUILTIN_SAMPLES[0]);
  }, [loadSample]);

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (BLOCKED_BINARY_EXT.test(file.name)) {
        setError(
          `Unsupported file "${file.name}". Please upload an HTML or plain-text ASCII export file.`
        );
        return;
      }
      try {
        setIsLoading(true);
        const text = await file.text();
        setActiveSampleId('custom');
        loadHtmlString(text, file.name);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not read uploaded file.';
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [loadHtmlString]
  );

  const handleLayoutComputed = useCallback(
    (layout: LayoutMetrics, count: number) => {
      setLayoutInfo({ layout, drawnCount: count });
    },
    []
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && settingsOpen) {
        setSettingsOpen(false);
        return;
      }

      if (viewMode !== 'canvas') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'SELECT' ||
        tag === 'TEXTAREA' ||
        tag === 'BUTTON' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (
          snapshot.playbackState === 'playing' ||
          snapshot.playbackState === 'reversing'
        ) {
          pause();
        } else if (snapshot.playbackState === 'paused') {
          resume();
        } else {
          play();
        }
      } else if (
        e.code === 'KeyR' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        restart();
      } else if (
        e.code === 'KeyB' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        reverse();
      } else if (e.code === 'End') {
        e.preventDefault();
        skipToEnd();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seek(Math.max(0, snapshot.progress - 0.05));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seek(Math.min(1, snapshot.progress + 0.05));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewMode,
    settingsOpen,
    snapshot.playbackState,
    snapshot.progress,
    play,
    pause,
    resume,
    restart,
    reverse,
    skipToEnd,
    seek,
  ]);

  useEffect(() => {
    let dragCounter = 0;

    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter++;
      setIsDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsDragging(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDragging(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void handleUploadFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleUploadFile]);

  const activeDrawnCount =
    viewMode === 'canvas' ? drawnCount : (layoutInfo?.drawnCount ?? 0);

  const noRenderableParticlesNotice =
    source &&
    viewMode === 'canvas' &&
    snapshot.totalParticles === 0 &&
    !error
      ? source.metadata.invisibleColorCharacters > 0
        ? 'All non-whitespace characters match the background color. Enable "Animate invisible characters" in Settings to display them.'
        : 'This HTML file contains only whitespace characters and has no visible glyphs to animate.'
      : null;

  return (
    <main className="app-shell">
      {isLoading && (
        <div className="loading-pill" role="status" aria-live="polite">
          Parsing HTML source…
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {noRenderableParticlesNotice && (
        <div className="error-banner" role="status">
          <span>{noRenderableParticlesNotice}</span>
        </div>
      )}

      {isDragging && (
        <div className="drop-overlay">Drop HTML text-image file to reconstruct</div>
      )}

      {source && viewMode === 'canvas' && (
        <AnimationCanvas
          source={source}
          includeInvisibleCharacters={config.includeInvisibleCharacters}
          engine={engine}
          showIdleHint={
            snapshot.playbackState === 'idle' && snapshot.totalParticles > 0
          }
          onLayoutComputed={handleLayoutComputed}
          onRenderError={setError}
        />
      )}

      {source && viewMode === 'html' && <HtmlReferenceView source={source} />}

      {source && viewMode === 'split' && (
        <div className="split-stage">
          <div className="split-pane">
            <span className="pane-label">Original HTML (&lt;pre&gt;)</span>
            <HtmlReferenceView source={source} />
          </div>
          <div className="split-pane">
            <span className="pane-label">Static Canvas 2D</span>
            <AnimationCanvas
              source={source}
              includeInvisibleCharacters={config.includeInvisibleCharacters}
              onLayoutComputed={handleLayoutComputed}
              onRenderError={setError}
            />
          </div>
        </div>
      )}

      {source && viewMode === 'canvas' && (
        <ProgressIndicator snapshot={snapshot} onSeek={seek} />
      )}

      {source && (
        <aside className="hud-meta" aria-label="Source diagnostics">
          <div>
            <strong>{sourceName}</strong> · {source.metadata.sourceType}
          </div>
          <div>
            Grid: <strong>{source.metadata.rows}</strong> ×{' '}
            <strong>{source.metadata.cols}</strong> (
            {source.metadata.totalCharacters.toLocaleString()} chars)
          </div>
          <div>
            Particles: <strong>{snapshot.totalParticles.toLocaleString()}</strong>{' '}
            · Visible on screen:{' '}
            <strong>{activeDrawnCount.toLocaleString()}</strong>
          </div>
          {layoutInfo && (
            <div>
              Cell:{' '}
              <strong>
                {layoutInfo.layout.baseMetrics.charWidth.toFixed(2)}×
                {layoutInfo.layout.baseMetrics.lineHeight.toFixed(2)}px
              </strong>{' '}
              · Scale: <strong>{layoutInfo.layout.scale.toFixed(2)}×</strong>
            </div>
          )}
        </aside>
      )}

      <SettingsPanel
        isOpen={settingsOpen}
        config={config}
        activePresetId={activePresetId}
        onApplyPreset={applyPreset}
        onUpdateConfig={updateConfig}
        onResetDefaults={resetDefaults}
      />

      <AnimationControls
        samples={samples}
        activeSampleId={activeSampleId}
        isLoading={isLoading}
        onSelectSample={loadSample}
        onUploadFile={handleUploadFile}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        playbackState={snapshot.playbackState}
        pattern={config.pattern}
        speed={config.speed}
        hasParticles={snapshot.totalParticles > 0}
        onPlay={play}
        onPause={pause}
        onResume={resume}
        onRestart={restart}
        onReverse={reverse}
        onReset={reset}
        onSkipToEnd={skipToEnd}
        onChangePattern={(pattern) => updateConfig({ pattern })}
        onChangeSpeed={(speed) => updateConfig({ speed })}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setSettingsOpen((prev) => !prev)}
      />
    </main>
  );
}

export default App;
