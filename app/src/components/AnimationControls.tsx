import { useRef } from 'react';
import {
  SPAWN_PATTERN_OPTIONS,
  type PlaybackState,
  type SpawnPattern,
} from '../types/animation';

export type ViewMode = 'canvas' | 'split' | 'html';

export interface SampleOption {
  id: string;
  label: string;
  url: string;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2, 3];

export interface AnimationControlsProps {
  samples: SampleOption[];
  activeSampleId: string;
  isLoading: boolean;
  onSelectSample: (sample: SampleOption) => void;
  onUploadFile: (file: File) => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  playbackState: PlaybackState;
  pattern: SpawnPattern;
  speed: number;
  hasParticles: boolean;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReverse: () => void;
  onReset: () => void;
  onSkipToEnd: () => void;
  onChangePattern: (pattern: SpawnPattern) => void;
  onChangeSpeed: (speed: number) => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
}

export function AnimationControls({
  samples,
  activeSampleId,
  isLoading,
  onSelectSample,
  onUploadFile,
  viewMode,
  onChangeViewMode,
  playbackState,
  pattern,
  speed,
  hasParticles,
  onPlay,
  onPause,
  onResume,
  onRestart,
  onReverse,
  onReset,
  onSkipToEnd,
  onChangePattern,
  onChangeSpeed,
  settingsOpen,
  onToggleSettings,
}: AnimationControlsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isCanvasMode = viewMode === 'canvas';
  const isRunning =
    playbackState === 'playing' || playbackState === 'reversing';
  const isPaused = playbackState === 'paused';
  const isIdle = playbackState === 'idle';
  const isCompleted = playbackState === 'completed';

  return (
    <nav className="hud-bar" aria-label="Animation and source controls">
      {isCanvasMode && (
        <>
          <div className="hud-group" role="group" aria-label="Playback controls">
            <button
              type="button"
              className={`hud-btn ${isIdle ? 'primary' : ''}`}
              disabled={!hasParticles || playbackState === 'playing'}
              title="Play animation (Space)"
              aria-label="Play animation"
              onClick={onPlay}
            >
              Play
            </button>
            <button
              type="button"
              className="hud-btn"
              disabled={!isRunning}
              title="Pause animation (Space)"
              aria-label="Pause animation"
              onClick={onPause}
            >
              Pause
            </button>
            <button
              type="button"
              className={`hud-btn ${isPaused ? 'primary' : ''}`}
              disabled={!isPaused}
              title="Resume animation (Space)"
              aria-label="Resume animation"
              onClick={onResume}
            >
              Resume
            </button>
            <button
              type="button"
              className="hud-btn"
              disabled={!hasParticles}
              title="Restart from beginning (R)"
              aria-label="Restart animation"
              onClick={onRestart}
            >
              Restart
            </button>
            <button
              type="button"
              className={`hud-btn ${playbackState === 'reversing' ? 'active' : ''}`}
              disabled={!hasParticles || isIdle}
              title="Reverse playback (B)"
              aria-label="Reverse animation"
              onClick={onReverse}
            >
              Reverse
            </button>
            <button
              type="button"
              className="hud-btn"
              disabled={!hasParticles || isCompleted}
              title="Skip to completed image (End)"
              aria-label="Skip to completion"
              onClick={onSkipToEnd}
            >
              Complete
            </button>
            <button
              type="button"
              className="hud-btn"
              disabled={isIdle}
              title="Reset to empty black screen"
              aria-label="Reset animation"
              onClick={onReset}
            >
              Reset
            </button>
          </div>

          <div className="hud-group">
            <label className="select-control">
              <span>Pattern</span>
              <select
                value={pattern}
                onChange={(e) => onChangePattern(e.target.value as SpawnPattern)}
                aria-label="Animation pattern"
              >
                {SPAWN_PATTERN_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="select-control">
              <span>Speed</span>
              <select
                value={speed}
                onChange={(e) => onChangeSpeed(Number(e.target.value))}
                aria-label="Animation speed"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}×
                  </option>
                ))}
              </select>
            </label>
          </div>

          <span className="hud-divider" aria-hidden="true" />
        </>
      )}

      <div className="hud-group" role="group" aria-label="Source files">
        {samples.map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={isLoading}
            className={`hud-btn ${activeSampleId === sample.id ? 'active' : ''}`}
            onClick={() => onSelectSample(sample)}
          >
            {sample.label}
          </button>
        ))}
        <button
          type="button"
          disabled={isLoading}
          className="hud-btn"
          onClick={() => fileInputRef.current?.click()}
        >
          Load HTML…
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".html,.htm,text/html"
          hidden
          aria-label="Upload HTML ASCII file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadFile(file);
              e.target.value = '';
            }
          }}
        />
      </div>

      <span className="hud-divider" aria-hidden="true" />

      <div className="hud-group" role="group" aria-label="View mode">
        <button
          type="button"
          className={`hud-btn ${viewMode === 'canvas' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('canvas')}
        >
          Canvas
        </button>
        <button
          type="button"
          className={`hud-btn ${viewMode === 'split' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('split')}
        >
          Compare Split
        </button>
        <button
          type="button"
          className={`hud-btn ${viewMode === 'html' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('html')}
        >
          Original HTML
        </button>
      </div>

      <span className="hud-divider" aria-hidden="true" />

      <button
        type="button"
        className={`hud-btn ${settingsOpen ? 'active' : ''}`}
        aria-expanded={settingsOpen}
        aria-label="Toggle animation settings"
        onClick={onToggleSettings}
      >
        Settings
      </button>
    </nav>
  );
}
