import type { EngineSnapshot } from '../types/animation';

export interface ProgressIndicatorProps {
  snapshot: EngineSnapshot;
  onSeek: (progress: number) => void;
}

export function ProgressIndicator({
  snapshot,
  onSeek,
}: ProgressIndicatorProps) {
  const percent = Math.round(snapshot.progress * 100);
  const sliderValue = Math.round(snapshot.progress * 1000);
  const activeCount = snapshot.fallingCount + snapshot.settlingCount;

  return (
    <section className="progress-pill" aria-label="Animation timeline and progress">
      <div className="progress-row">
        <span className="progress-stage">{snapshot.stageLabel}</span>
        <span className="progress-numbers">
          {percent}% · {snapshot.elapsedTime.toFixed(1)}s /{' '}
          {snapshot.totalTimelineDuration.toFixed(1)}s
        </span>
      </div>

      <div className="timeline-scrubber">
        <div className="progress-track" aria-hidden="true">
          <div
            className="progress-fill"
            style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={1000}
          step={1}
          value={sliderValue}
          disabled={snapshot.totalParticles === 0}
          aria-label="Timeline scrubber"
          aria-valuetext={`${percent}% — ${snapshot.stageLabel}`}
          onChange={(e) => onSeek(Number(e.target.value) / 1000)}
        />
      </div>

      <div className="progress-breakdown">
        <span>
          Landed <strong>{snapshot.landedCount.toLocaleString()}</strong>/
          {snapshot.totalParticles.toLocaleString()}
        </span>
        <span>
          Active <strong>{activeCount.toLocaleString()}</strong> · Wait{' '}
          <strong>{snapshot.waitingCount.toLocaleString()}</strong>
        </span>
      </div>
    </section>
  );
}
