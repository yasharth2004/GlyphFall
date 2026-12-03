import type { EngineSnapshot } from '../types/animation';

export interface ProgressIndicatorProps {
  snapshot: EngineSnapshot;
}

export function ProgressIndicator({ snapshot }: ProgressIndicatorProps) {
  const percent = Math.round(snapshot.progress * 100);
  const activeCount = snapshot.fallingCount + snapshot.settlingCount;

  return (
    <div className="progress-pill" aria-label="Reconstruction progress">
      <div className="progress-row">
        <span className="progress-stage">{snapshot.stageLabel}</span>
        <span className="progress-numbers">
          {percent}% · {snapshot.elapsedTime.toFixed(1)}s
        </span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="progress-fill"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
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
    </div>
  );
}
