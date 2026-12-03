import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimationCanvas } from './components/AnimationCanvas';
import {
  AnimationControls,
  type ViewMode,
} from './components/AnimationControls';
import { ExportSharePanel } from './components/ExportSharePanel';
import { HtmlReferenceView } from './components/HtmlReferenceView';
import { ProgressIndicator } from './components/ProgressIndicator';
import { SettingsPanel } from './components/SettingsPanel';
import {
  WorkspaceHeader,
  type SourceItem,
} from './components/WorkspaceHeader';
import { useAnimationEngine } from './hooks/useAnimationEngine';
import { HTMLParseError, parseHTMLTextImage } from './parser/HTMLImageParser';
import type { InspectedCharacterInfo } from './types/animation';
import type { LayoutMetrics, ParsedSourceImage } from './types/source';

const BUILTIN_SOURCES: SourceItem[] = [
  {
    id: 'index',
    label: 'index.html (63×125)',
    url: '/samples/index.html',
    isBuiltin: true,
  },
  {
    id: 'index2',
    label: 'index2.html (100×200)',
    url: '/samples/index2.html',
    isBuiltin: true,
  },
];

const BLOCKED_BINARY_EXT =
  /\.(png|jpe?g|gif|webp|bmp|ico|pdf|zip|gz|tar|mp4|mov|mp3|woff2?|ttf|exe)$/i;

export function App() {
  const [sources, setSources] = useState<SourceItem[]>(BUILTIN_SOURCES);
  const [activeSourceId, setActiveSourceId] = useState<string>('index');
  const [source, setSource] = useState<ParsedSourceImage | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [layoutInfo, setLayoutInfo] = useState<{
    layout: LayoutMetrics;
    drawnCount: number;
  } | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('canvas');
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [isPresentationMode, setIsPresentationMode] = useState<boolean>(false);
  const [inspectEnabled, setInspectEnabled] = useState<boolean>(false);
  const [inspected, setInspected] = useState<{
    info: InspectedCharacterInfo;
    x: number;
    y: number;
  } | null>(null);
  const [transparentPngDefault, setTransparentPngDefault] =
    useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);

  const {
    engine,
    snapshot,
    config,
    activePresetId,
    allPresets,
    loadedFromUrl,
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
    replaceFullConfig,
    resetAppearance,
    applyPreset,
    saveAsPreset,
    renameCustomPreset,
    deleteCustomPreset,
    restoreBuiltinPresets,
    resetDefaults,
  } = useAnimationEngine();

  useEffect(() => {
    if (loadedFromUrl) {
      setInfoNotice(
        'Loaded shared animation settings from URL. Recipients must upload or choose an HTML source separately.'
      );
    }
  }, [loadedFromUrl]);

  const activateSourceItem = useCallback(async (item: SourceItem) => {
    try {
      setIsLoading(true);
      setError(null);

      let htmlText = item.rawHtml;
      if (!htmlText && item.url) {
        const res = await fetch(item.url);
        if (!res.ok) {
          throw new Error(`Unable to fetch ${item.url} (${res.status}).`);
        }
        htmlText = await res.text();
      }

      if (!htmlText) {
        throw new Error('Selected source has no HTML content.');
      }

      const parsed = parseHTMLTextImage(htmlText);
      setSource(parsed);
      setActiveSourceId(item.id);
    } catch (err) {
      const msg =
        err instanceof HTMLParseError || err instanceof Error
          ? err.message
          : 'Failed to load HTML source.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void activateSourceItem(BUILTIN_SOURCES[0]);
  }, [activateSourceItem]);

  const handleSelectSource = useCallback(
    (id: string) => {
      const target = sources.find((s) => s.id === id);
      if (target) {
        void activateSourceItem(target);
      }
    },
    [sources, activateSourceItem]
  );

  const handleRenameSource = useCallback((id: string, newLabel: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, label: newLabel } : s))
    );
  }, []);

  const handleReloadSource = useCallback(
    (id: string) => {
      const target = sources.find((s) => s.id === id);
      if (target) {
        void activateSourceItem(target);
      }
    },
    [sources, activateSourceItem]
  );

  const handleRemoveSource = useCallback(
    (id: string) => {
      setSources((prev) => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter((s) => s.id !== id);
        if (activeSourceId === id && remaining.length > 0) {
          void activateSourceItem(remaining[0]);
        }
        return remaining;
      });
    },
    [activeSourceId, activateSourceItem]
  );

  const handleUploadFile = useCallback(async (file: File) => {
    if (BLOCKED_BINARY_EXT.test(file.name)) {
      setError(
        `Unsupported file "${file.name}". Please upload an HTML or plain-text ASCII export file.`
      );
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const text = await file.text();
      const parsed = parseHTMLTextImage(text);
      const id = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newItem: SourceItem = {
        id,
        label: file.name,
        rawHtml: text,
        isBuiltin: false,
      };
      setSources((prev) => [...prev, newItem]);
      setSource(parsed);
      setActiveSourceId(id);
    } catch (err) {
      const msg =
        err instanceof HTMLParseError || err instanceof Error
          ? err.message
          : 'Could not read uploaded HTML file.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const enterPresentationMode = useCallback(async () => {
    setSettingsOpen(false);
    setExportOpen(false);
    setViewMode('canvas');
    setIsPresentationMode(true);
    try {
      if (
        document.documentElement.requestFullscreen &&
        !document.fullscreenElement
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Graceful fallback to CSS fullscreen overlay if Fullscreen API is blocked
    }
  }, []);

  const exitPresentationMode = useCallback(async () => {
    setIsPresentationMode(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore exit errors
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsPresentationMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const handleLayoutComputed = useCallback(
    (layout: LayoutMetrics, count: number) => {
      setLayoutInfo({ layout, drawnCount: count });
    },
    []
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (isPresentationMode) {
          void exitPresentationMode();
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (exportOpen) {
          setExportOpen(false);
          return;
        }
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
      } else if (
        e.code === 'KeyI' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setInspectEnabled((prev) => {
          if (prev) setInspected(null);
          return !prev;
        });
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
    isPresentationMode,
    settingsOpen,
    exportOpen,
    snapshot.playbackState,
    snapshot.progress,
    exitPresentationMode,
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

  const activeSourceItem = sources.find((s) => s.id === activeSourceId);
  const activeSourceLabel = activeSourceItem?.label ?? 'ascii-art';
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
    <main className={`app-shell ${isPresentationMode ? 'presentation' : ''}`}>
      <input
        ref={fileUploadInputRef}
        type="file"
        accept=".html,.htm,text/html,.txt"
        hidden
        aria-label="Upload HTML ASCII file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleUploadFile(file);
            e.target.value = '';
          }
        }}
      />

      {!isPresentationMode && (
        <WorkspaceHeader
          sources={sources}
          activeSourceId={activeSourceId}
          isLoading={isLoading}
          onSelectSource={handleSelectSource}
          onRenameSource={handleRenameSource}
          onReloadSource={handleReloadSource}
          onRemoveSource={handleRemoveSource}
          onTriggerUpload={() => fileUploadInputRef.current?.click()}
          exportOpen={exportOpen}
          onToggleExport={() => {
            setExportOpen((prev) => !prev);
            setSettingsOpen(false);
          }}
          onEnterPresentation={() => void enterPresentationMode()}
        />
      )}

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

      {infoNotice && !error && !isPresentationMode && (
        <div className="info-banner" role="status">
          <span>{infoNotice}</span>
          <button type="button" onClick={() => setInfoNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      {noRenderableParticlesNotice && !isPresentationMode && (
        <div className="error-banner" role="status">
          <span>{noRenderableParticlesNotice}</span>
        </div>
      )}

      {isDragging && (
        <div className="drop-overlay">Drop HTML text-image file to load</div>
      )}

      <div className="workspace-stage">
        {source && viewMode === 'canvas' && (
          <AnimationCanvas
            source={source}
            includeInvisibleCharacters={config.includeInvisibleCharacters}
            appearance={config.appearance}
            engine={engine}
            showIdleHint={
              snapshot.playbackState === 'idle' && snapshot.totalParticles > 0
            }
            inspectEnabled={inspectEnabled && !isPresentationMode}
            onInspectCharacter={(info, clientX, clientY) => {
              if (!info) {
                setInspected(null);
              } else {
                setInspected({ info, x: clientX, y: clientY });
              }
            }}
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
                appearance={config.appearance}
                onLayoutComputed={handleLayoutComputed}
                onRenderError={setError}
              />
            </div>
          </div>
        )}

        {!isPresentationMode && inspectEnabled && inspected && viewMode === 'canvas' && (
          <div
            className="inspector-tooltip"
            style={{
              left: `${Math.min(window.innerWidth - 220, inspected.x + 14)}px`,
              top: `${Math.max(14, Math.min(window.innerHeight - 130, inspected.y - 12))}px`,
            }}
            role="status"
          >
            <div className="inspector-head">
              <span
                className="inspector-swatch"
                style={{ backgroundColor: inspected.info.color }}
              />
              <strong>
                Char &quot;{inspected.info.char === ' ' ? '␣' : inspected.info.char}&quot;
              </strong>
              <span>{inspected.info.color}</span>
            </div>
            <div>
              Grid: r{inspected.info.row}, c{inspected.info.col}
            </div>
            <div>
              Target: ({inspected.info.targetX.toFixed(1)},{' '}
              {inspected.info.targetY.toFixed(1)})
            </div>
            <div>State: {inspected.info.state}</div>
          </div>
        )}

        {!isPresentationMode && source && viewMode === 'canvas' && (
          <ProgressIndicator snapshot={snapshot} onSeek={seek} />
        )}

        {!isPresentationMode && source && (
          <aside className="hud-meta" aria-label="Source diagnostics">
            <div>
              <strong>{activeSourceLabel}</strong> · {source.metadata.sourceType}
            </div>
            <div>
              Grid: <strong>{source.metadata.rows}</strong> ×{' '}
              <strong>{source.metadata.cols}</strong> (
              {source.metadata.totalCharacters.toLocaleString()} chars)
            </div>
            <div>
              Particles: <strong>{snapshot.totalParticles.toLocaleString()}</strong>{' '}
              · Active screen:{' '}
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
      </div>

      {!isPresentationMode && (
        <SettingsPanel
          isOpen={settingsOpen}
          config={config}
          presets={allPresets}
          activePresetId={activePresetId}
          onApplyPreset={applyPreset}
          onSaveCustomPreset={saveAsPreset}
          onRenameCustomPreset={renameCustomPreset}
          onDeleteCustomPreset={deleteCustomPreset}
          onRestoreBuiltins={restoreBuiltinPresets}
          onResetAppearance={resetAppearance}
          onUpdateConfig={updateConfig}
          onResetDefaults={resetDefaults}
        />
      )}

      {!isPresentationMode && (
        <ExportSharePanel
          isOpen={exportOpen}
          source={source}
          sourceName={activeSourceLabel}
          config={config}
          transparentPngDefault={transparentPngDefault}
          onChangeTransparentPngDefault={setTransparentPngDefault}
          onImportConfig={(imported, transPref) => {
            replaceFullConfig(imported, 'imported');
            setTransparentPngDefault(transPref);
          }}
          onClose={() => setExportOpen(false)}
        />
      )}

      <AnimationControls
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        playbackState={snapshot.playbackState}
        motionStyle={config.motionStyle}
        pattern={config.pattern}
        speed={config.speed}
        hasParticles={snapshot.totalParticles > 0}
        inspectEnabled={inspectEnabled}
        onToggleInspect={() =>
          setInspectEnabled((prev) => {
            if (prev) setInspected(null);
            return !prev;
          })
        }
        isPresentationMode={isPresentationMode}
        onExitPresentation={() => void exitPresentationMode()}
        onPlay={play}
        onPause={pause}
        onResume={resume}
        onRestart={restart}
        onReverse={reverse}
        onReset={reset}
        onSkipToEnd={skipToEnd}
        onChangeMotionStyle={(motionStyle) => updateConfig({ motionStyle })}
        onChangePattern={(pattern) => updateConfig({ pattern })}
        onChangeSpeed={(speed) => updateConfig({ speed })}
        settingsOpen={settingsOpen}
        onToggleSettings={() => {
          setSettingsOpen((prev) => !prev);
          setExportOpen(false);
        }}
      />
    </main>
  );
}

export default App;
