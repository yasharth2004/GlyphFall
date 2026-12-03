import {
  DEFAULT_ANIMATION_CONFIG,
  type AnimationConfig,
  type AnimationStageLabel,
  type EngineSnapshot,
  type PlaybackState,
} from '../types/animation';
import type { LayoutMetrics, ParsedSourceImage } from '../types/source';
import { clamp01 } from '../utils/easing';
import { CanvasRenderer } from './CanvasRenderer';
import { ParticleManager } from './ParticleManager';
import {
  LAND_FLASH_DURATION,
  PhysicsEngine,
  type PhysicsStepStats,
} from './PhysicsEngine';

export type SnapshotListener = (snapshot: EngineSnapshot) => void;
export type FrameRenderListener = (drawnCount: number) => void;

export class AnimationEngine {
  private readonly particleManager = new ParticleManager();
  private readonly physicsEngine = new PhysicsEngine();
  private readonly renderer = new CanvasRenderer();

  private source: ParsedSourceImage | null = null;
  private layout: LayoutMetrics | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private config: AnimationConfig = {
    ...DEFAULT_ANIMATION_CONFIG,
    effects: { ...DEFAULT_ANIMATION_CONFIG.effects },
  };

  private playbackState: PlaybackState = 'idle';
  private activeDirection: 'playing' | 'reversing' = 'playing';
  private elapsedTime = 0;

  private rafId: number | null = null;
  private lastFrameTs: number | null = null;
  private lastSnapshotEmitTs = 0;
  private lastDrawnCount = 0;
  private autoPausedByVisibility = false;

  private snapshotListener: SnapshotListener | null = null;
  private frameListener: FrameRenderListener | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public setListeners(
    onSnapshot: SnapshotListener | null,
    onFrameRender?: FrameRenderListener | null
  ): void {
    this.snapshotListener = onSnapshot;
    this.frameListener = onFrameRender ?? null;
  }

  public getConfig(): AnimationConfig {
    return {
      ...this.config,
      effects: { ...this.config.effects },
    };
  }

  public getParticles() {
    return this.particleManager.getParticles();
  }

  public getPlaybackState(): PlaybackState {
    return this.playbackState;
  }

  public getActiveTimelineDuration(): number {
    return this.particleManager.getActiveTimelineDuration();
  }

  public setCanvasContext(
    ctx: CanvasRenderingContext2D | null,
    layout: LayoutMetrics | null
  ): void {
    this.ctx = ctx;
    if (layout) {
      this.handleResize(layout);
    } else {
      this.layout = null;
    }
  }

  public setSource(source: ParsedSourceImage, layout: LayoutMetrics): void {
    this.stopLoop();
    this.autoPausedByVisibility = false;
    this.source = source;
    this.layout = layout;
    this.elapsedTime = 0;
    this.playbackState = 'idle';
    this.activeDirection = 'playing';

    this.renderer.invalidateLandedCache();
    this.particleManager.buildParticles(source, layout, this.config);
    const stats = this.physicsEngine.evaluateAt(
      this.particleManager.getParticles(),
      0,
      this.config,
      { suppressFlash: true }
    );
    this.renderCurrentFrame();
    this.emitSnapshot(true, stats);
  }

  public handleResize(newLayout: LayoutMetrics): void {
    const oldDuration = this.particleManager.getActiveTimelineDuration();
    const currentProgress =
      oldDuration > 0 ? clamp01(this.elapsedTime / oldDuration) : 0;

    this.layout = newLayout;
    this.renderer.invalidateLandedCache();

    if (this.source && this.particleManager.getCount() === 0) {
      this.particleManager.buildParticles(this.source, newLayout, this.config);
    } else if (this.particleManager.getCount() > 0) {
      this.particleManager.updateLayout(newLayout, this.config);
    }

    const newDuration = this.particleManager.getActiveTimelineDuration();
    if (this.playbackState === 'completed') {
      this.elapsedTime = newDuration;
      this.physicsEngine.snapAll(this.particleManager.getParticles());
    } else {
      this.elapsedTime = currentProgress * newDuration;
      this.physicsEngine.evaluateAt(
        this.particleManager.getParticles(),
        this.elapsedTime,
        this.config,
        { suppressFlash: this.playbackState === 'idle' }
      );
    }

    this.renderCurrentFrame();
  }

  public updateConfig(partial: Partial<AnimationConfig>): void {
    const prev = this.config;
    const next: AnimationConfig = {
      ...prev,
      ...partial,
      effects: partial.effects
        ? { ...prev.effects, ...partial.effects }
        : { ...prev.effects },
    };
    this.config = next;

    if (!this.source || !this.layout) return;

    if (prev.includeInvisibleCharacters !== next.includeInvisibleCharacters) {
      const wasCompleted = this.playbackState === 'completed';
      const oldDur = this.particleManager.getActiveTimelineDuration();
      const progress = oldDur > 0 ? clamp01(this.elapsedTime / oldDur) : 0;

      this.stopLoop();
      this.renderer.invalidateLandedCache();
      this.particleManager.buildParticles(this.source, this.layout, next);

      const newDur = this.particleManager.getActiveTimelineDuration();
      if (wasCompleted) {
        this.elapsedTime = newDur;
        this.physicsEngine.snapAll(this.particleManager.getParticles());
        this.playbackState = 'completed';
      } else {
        this.elapsedTime = progress * newDur;
        this.physicsEngine.evaluateAt(
          this.particleManager.getParticles(),
          this.elapsedTime,
          next,
          { suppressFlash: this.playbackState === 'idle' }
        );
      }

      this.renderCurrentFrame();
      this.emitSnapshot(true);
      return;
    }

    const kinematicsChanged =
      prev.pattern !== next.pattern ||
      prev.gravity !== next.gravity ||
      prev.minFallSpeed !== next.minFallSpeed ||
      prev.maxFallSpeed !== next.maxFallSpeed ||
      prev.spawnHeight !== next.spawnHeight ||
      prev.horizontalDrift !== next.horizontalDrift ||
      prev.staggerDelay !== next.staggerDelay ||
      prev.totalDuration !== next.totalDuration;

    if (kinematicsChanged) {
      const oldDur = this.particleManager.getActiveTimelineDuration();
      const progress = oldDur > 0 ? clamp01(this.elapsedTime / oldDur) : 0;

      this.renderer.invalidateLandedCache();
      this.particleManager.applyConfig(this.source, this.layout, next);

      const newDur = this.particleManager.getActiveTimelineDuration();
      if (this.playbackState === 'completed') {
        this.elapsedTime = newDur;
        this.physicsEngine.snapAll(this.particleManager.getParticles());
      } else {
        this.elapsedTime = progress * newDur;
        this.physicsEngine.evaluateAt(
          this.particleManager.getParticles(),
          this.elapsedTime,
          next,
          { suppressFlash: this.playbackState === 'idle' }
        );
      }
      this.renderCurrentFrame();
      this.emitSnapshot(true);
      return;
    }

    if (
      prev.effects.motionTrails !== next.effects.motionTrails ||
      prev.effects.velocityOpacity !== next.effects.velocityOpacity ||
      prev.effects.landingHighlights !== next.effects.landingHighlights ||
      prev.effects.preFallDrift !== next.effects.preFallDrift
    ) {
      this.physicsEngine.evaluateAt(
        this.particleManager.getParticles(),
        this.elapsedTime,
        next,
        {
          suppressFlash:
            this.playbackState === 'idle' ||
            this.playbackState === 'completed',
        }
      );
      this.renderCurrentFrame();
    }
  }

  public play(): void {
    if (!this.source || !this.layout) return;

    if (this.playbackState === 'paused') {
      this.resume();
      return;
    }
    if (this.playbackState === 'playing') return;

    if (this.playbackState === 'completed') {
      this.elapsedTime = 0;
      this.renderer.invalidateLandedCache();
      this.particleManager.resetAllToSpawn();
    }

    this.autoPausedByVisibility = false;
    this.activeDirection = 'playing';
    this.playbackState = 'playing';
    this.emitSnapshot(true);
    this.startLoop();
  }

  public pause(): void {
    if (
      this.playbackState !== 'playing' &&
      this.playbackState !== 'reversing'
    ) {
      return;
    }
    this.autoPausedByVisibility = false;
    this.stopLoop();
    this.playbackState = 'paused';
    this.emitSnapshot(true);
  }

  public resume(): void {
    if (this.playbackState !== 'paused') return;
    this.autoPausedByVisibility = false;
    this.playbackState = this.activeDirection;
    this.emitSnapshot(true);
    this.startLoop();
  }

  public restart(): void {
    if (!this.source || !this.layout) return;
    this.stopLoop();
    this.autoPausedByVisibility = false;
    this.elapsedTime = 0;
    this.activeDirection = 'playing';
    this.playbackState = 'playing';
    this.renderer.invalidateLandedCache();
    this.particleManager.resetAllToSpawn();
    this.renderCurrentFrame();
    this.emitSnapshot(true);
    this.startLoop();
  }

  public reverse(): void {
    if (!this.source || !this.layout) return;
    if (this.playbackState === 'idle' && this.elapsedTime <= 0) return;

    this.stopLoop();
    this.autoPausedByVisibility = false;
    const activeDur = this.particleManager.getActiveTimelineDuration();
    if (this.elapsedTime > activeDur) {
      this.elapsedTime = activeDur;
    }
    this.activeDirection = 'reversing';
    this.playbackState = 'reversing';
    this.emitSnapshot(true);
    this.startLoop();
  }

  public reset(): void {
    this.stopLoop();
    this.autoPausedByVisibility = false;
    this.elapsedTime = 0;
    this.activeDirection = 'playing';
    this.playbackState = 'idle';
    this.renderer.invalidateLandedCache();
    this.particleManager.resetAllToSpawn();
    this.renderCurrentFrame();
    this.emitSnapshot(true);
  }

  /**
   * Deterministically seeks to a normalized timeline progress in `[0, 1]`.
   */
  public seek(normalizedProgress: number): void {
    if (!this.source || !this.layout) return;

    this.stopLoop();
    this.autoPausedByVisibility = false;

    const p = clamp01(normalizedProgress);
    const activeDur = this.particleManager.getActiveTimelineDuration();
    this.elapsedTime = p * activeDur;
    this.activeDirection = 'playing';

    this.renderer.invalidateLandedCache();
    const stats = this.physicsEngine.evaluateAt(
      this.particleManager.getParticles(),
      this.elapsedTime,
      this.config,
      { suppressFlash: p <= 0 || p >= 1 }
    );

    if (p <= 0) {
      this.playbackState = 'idle';
    } else if (p >= 1 || stats.allLanded) {
      this.playbackState = 'completed';
    } else {
      this.playbackState = 'paused';
    }

    this.renderCurrentFrame();
    this.emitSnapshot(true, stats);
  }

  public skipToEnd(): void {
    if (!this.source || !this.layout) return;

    this.stopLoop();
    this.autoPausedByVisibility = false;
    this.elapsedTime = this.particleManager.getActiveTimelineDuration();
    this.activeDirection = 'playing';
    this.playbackState = 'completed';

    this.renderer.invalidateLandedCache();
    const stats = this.physicsEngine.snapAll(
      this.particleManager.getParticles()
    );
    this.renderCurrentFrame();
    this.emitSnapshot(true, stats);
  }

  public dispose(): void {
    this.stopLoop();
    this.renderer.dispose();
    this.ctx = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange
      );
    }
  }

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      if (
        this.playbackState === 'playing' ||
        this.playbackState === 'reversing'
      ) {
        this.autoPausedByVisibility = true;
        this.stopLoop();
        this.playbackState = 'paused';
        this.emitSnapshot(true);
      }
    } else if (this.autoPausedByVisibility) {
      this.autoPausedByVisibility = false;
      if (this.playbackState === 'paused') {
        this.playbackState = this.activeDirection;
        this.emitSnapshot(true);
        this.startLoop();
      }
    }
  };

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTs = null;
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastFrameTs = null;
  }

  private tick = (timestamp: number): void => {
    this.rafId = null;

    if (
      this.playbackState !== 'playing' &&
      this.playbackState !== 'reversing'
    ) {
      return;
    }

    const rawDt =
      this.lastFrameTs === null ? 1 / 60 : (timestamp - this.lastFrameTs) / 1000;
    this.lastFrameTs = timestamp;

    const dt = Math.max(0.0001, Math.min(0.05, rawDt)) * this.config.speed;
    const particles = this.particleManager.getParticles();
    const activeDur = this.particleManager.getActiveTimelineDuration();
    const flashTail = this.config.effects.landingHighlights
      ? LAND_FLASH_DURATION
      : 0;

    let stats: PhysicsStepStats;
    if (this.playbackState === 'playing') {
      this.elapsedTime = Math.min(activeDur + flashTail, this.elapsedTime + dt);
      stats = this.physicsEngine.evaluateAt(
        particles,
        this.elapsedTime,
        this.config
      );
      this.renderCurrentFrame();

      if (stats.allLanded && stats.activeFlashCount === 0) {
        this.elapsedTime = activeDur;
        this.playbackState = 'completed';
        this.stopLoop();
        this.emitSnapshot(true, stats);
        return;
      }
    } else {
      this.elapsedTime = Math.max(0, this.elapsedTime - dt * 1.2);
      stats = this.physicsEngine.evaluateAt(
        particles,
        this.elapsedTime,
        this.config,
        { suppressFlash: true }
      );
      this.renderCurrentFrame();

      if (this.elapsedTime <= 0 || stats.allWaiting) {
        this.elapsedTime = 0;
        this.activeDirection = 'playing';
        this.playbackState = 'idle';
        this.stopLoop();
        this.emitSnapshot(true, stats);
        return;
      }
    }

    if (timestamp - this.lastSnapshotEmitTs >= 80) {
      this.lastSnapshotEmitTs = timestamp;
      this.emitSnapshot(false, stats);
    }

    this.rafId = window.requestAnimationFrame(this.tick);
  };

  private renderCurrentFrame(): void {
    if (!this.ctx || !this.source || !this.layout) return;
    const particles = this.particleManager.getParticles();
    this.lastDrawnCount = this.renderer.renderParticles(
      this.ctx,
      particles,
      this.source.metadata,
      this.layout,
      this.config.effects
    );
    this.frameListener?.(this.lastDrawnCount);
  }

  private computeStatsFromParticles(): PhysicsStepStats {
    const particles = this.particleManager.getParticles();
    let waitingCount = 0;
    let fallingCount = 0;
    let settlingCount = 0;
    let landedCount = 0;
    let activeFlashCount = 0;
    let progressSum = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      progressSum += p.progress;
      if (p.landFlash > 0) activeFlashCount++;
      if (p.state === 'waiting') waitingCount++;
      else if (p.state === 'falling') fallingCount++;
      else if (p.state === 'settling') settlingCount++;
      else landedCount++;
    }

    const total = particles.length;
    return {
      waitingCount,
      fallingCount,
      settlingCount,
      landedCount,
      activeFlashCount,
      averageProgress: total > 0 ? progressSum / total : 0,
      allLanded: total > 0 ? landedCount === total : true,
      allWaiting: total > 0 ? waitingCount === total : true,
    };
  }

  private resolveStageLabel(
    stats: PhysicsStepStats,
    progress: number
  ): AnimationStageLabel {
    if (this.playbackState === 'idle') return 'Empty canvas';
    if (this.playbackState === 'paused') return 'Paused';
    if (this.playbackState === 'reversing') return 'Reversing';
    if (this.playbackState === 'completed' || stats.allLanded) {
      return 'Complete image';
    }

    if (progress < 0.25) return 'Initial reconstruction';
    if (progress < 0.65) return 'Image becoming recognizable';
    return 'Most characters settled';
  }

  private emitSnapshot(force: boolean, precomputed?: PhysicsStepStats): void {
    if (!this.snapshotListener) return;
    if (!force && this.lastSnapshotEmitTs === 0) {
      this.lastSnapshotEmitTs = performance.now();
    }

    const stats = precomputed ?? this.computeStatsFromParticles();
    const total = this.particleManager.getCount();
    const activeDur = this.particleManager.getActiveTimelineDuration();
    const timelineProgress =
      activeDur > 0 ? clamp01(this.elapsedTime / activeDur) : 0;

    const progress =
      this.playbackState === 'completed' || stats.allLanded
        ? 1
        : this.playbackState === 'idle'
          ? 0
          : Math.min(0.999, timelineProgress);

    this.snapshotListener({
      playbackState: this.playbackState,
      stageLabel: this.resolveStageLabel(stats, progress),
      elapsedTime: Math.min(activeDur, this.elapsedTime),
      totalTimelineDuration: activeDur,
      progress,
      totalParticles: total,
      waitingCount: stats.waitingCount,
      fallingCount: stats.fallingCount,
      settlingCount: stats.settlingCount,
      landedCount: stats.landedCount,
    });
  }
}
