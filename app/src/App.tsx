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

export function App() {
  const [samples] = useState<SampleOption[]>(BUILTIN_SAMPLES);
  const [activeSampleId, setActiveSampleId] = useState<string>('index');
  const [sourceName, setSourceName] = useState<string>('index.html');
  const [source, setSource] = useState<ParsedSourceImage | null>(null);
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
    drawnCount,
    play,
    pause,
    resume,
    restart,
    reverse,
    reset,
    updateConfig,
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
      }
    },
    [loadHtmlString]
  );

  useEffect(() => {
    void loadSample(BUILTIN_SAMPLES[0]);
  }, [loadSample]);

  const handleUploadFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        setActiveSampleId('custom');
        loadHtmlString(text, file.name);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not read uploaded file.';
        setError(msg);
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
      if (e.code !== 'Space' || viewMode !== 'canvas') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') {
        return;
      }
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
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, snapshot.playbackState, play, pause, resume]);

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

  return (
    <main className="app-shell">
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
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
          showIdleHint={snapshot.playbackState === 'idle'}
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
        <ProgressIndicator snapshot={snapshot} />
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
        onUpdateConfig={updateConfig}
        onResetDefaults={resetDefaults}
      />

      <AnimationControls
        samples={samples}
        activeSampleId={activeSampleId}
        onSelectSample={loadSample}
        onUploadFile={handleUploadFile}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        playbackState={snapshot.playbackState}
        pattern={config.pattern}
        speed={config.speed}
        onPlay={play}
        onPause={pause}
        onResume={resume}
        onRestart={restart}
        onReverse={reverse}
        onReset={reset}
        onChangePattern={(pattern) => updateConfig({ pattern })}
        onChangeSpeed={(speed) => updateConfig({ speed })}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setSettingsOpen((prev) => !prev)}
      />
    </main>
  );
}

export default App;
