import {
  MOTION_STYLE_OPTIONS,
  SPAWN_PATTERN_OPTIONS,
  type MotionStyle,
  type PlaybackState,
  type SpawnPattern,
} from '../types/animation';

export type ViewMode = 'canvas' | 'split' | 'html';

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2, 3];

export interface AnimationControlsProps {
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  playbackState: PlaybackState;
  motionStyle: MotionStyle;
  pattern: SpawnPattern;
  speed: number;
  hasParticles: boolean;
  inspectEnabled: boolean;
  onToggleInspect: () => void;
  isPresentationMode: boolean;
  onExitPresentation: () => void;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReverse: () => void;
  onReset: () => void;
  onSkipToEnd: () => void;
  onChangeMotionStyle: (style: MotionStyle) => void;
  onChangePattern: (pattern: SpawnPattern) => void;
  onChangeSpeed: (speed: number) => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
}

export function AnimationControls({
  viewMode,
  onChangeViewMode,
  playbackState,
  motionStyle,
  pattern,
  speed,
  hasParticles,
  inspectEnabled,
  onToggleInspect,
  isPresentationMode,
  onExitPresentation,
  onPlay,
  onPause,
  onResume,
  onRestart,
  onReverse,
  onReset,
  onSkipToEnd,
  onChangeMotionStyle,
  onChangePattern,
  onChangeSpeed,
  settingsOpen,
  onToggleSettings,
}: AnimationControlsProps) {
  const isCanvasMode = viewMode === 'canvas';
  const isRunning =
    playbackState === 'playing' || playbackState === 'reversing';
  const isPaused = playbackState === 'paused';
  const isIdle = playbackState === 'idle';
  const isCompleted = playbackState === 'completed';

  if (isPresentationMode) {
    return (
      <nav
        className="hud-bar presentation-bar"
        aria-label="Presentation playback controls"
      >
        <button
          type="button"
          className={`hud-btn ${isIdle ? 'primary' : ''}`}
          disabled={!hasParticles || playbackState === 'playing'}
          onClick={onPlay}
        >
          Play
        </button>
        <button
          type="button"
          className="hud-btn"
          disabled={!isRunning}
          onClick={onPause}
        >
          Pause
        </button>
        <button
          type="button"
          className={`hud-btn ${isPaused ? 'primary' : ''}`}
          disabled={!isPaused}
          onClick={onResume}
        >
          Resume
        </button>
        <button
          type="button"
          className="hud-btn"
          disabled={!hasParticles}
          onClick={onRestart}
        >
          Restart
        </button>
        <button
          type="button"
          className="hud-btn"
          onClick={onExitPresentation}
          title="Exit presentation mode (Esc)"
        >
          Exit (Esc)
        </button>
      </nav>
    );
  }

  return (
    <nav className="hud-bar" aria-label="Animation and view controls">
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
              <span>Motion</span>
              <select
                value={motionStyle}
                onChange={(e) =>
                  onChangeMotionStyle(e.target.value as MotionStyle)
                }
                aria-label="Motion style"
              >
                {MOTION_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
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

      {isCanvasMode && (
        <button
          type="button"
          className={`hud-btn ${inspectEnabled ? 'active' : ''}`}
          aria-pressed={inspectEnabled}
          title="Inspect characters on hover/tap (I)"
          onClick={onToggleInspect}
        >
          Inspect
        </button>
      )}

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
