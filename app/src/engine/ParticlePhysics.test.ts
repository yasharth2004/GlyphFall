import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { parseHTMLTextImage } from '../parser/HTMLImageParser';
import {
  DEFAULT_ANIMATION_CONFIG,
  SPAWN_PATTERN_OPTIONS,
  type SpawnPattern,
} from '../types/animation';
import {
  computeLayoutMetrics,
  getCellTargetCoordinates,
} from '../utils/fontMetrics';
import { AnimationEngine } from './AnimationEngine';
import { ParticleManager } from './ParticleManager';
import { PhysicsEngine } from './PhysicsEngine';

function loadSample(name: string): string {
  return readFileSync(
    resolve(__dirname, '../../public/samples', name),
    'utf-8'
  );
}

describe('ParticleManager & PhysicsEngine', () => {
  it('spawns all visible characters from index.html above viewport with distributed heights', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout = computeLayoutMetrics(source.metadata, 1280, 720);
    const manager = new ParticleManager();

    const particles = manager.buildParticles(
      source,
      layout,
      DEFAULT_ANIMATION_CONFIG
    );

    expect(particles.length).toBe(source.metadata.visibleCharacters);
    expect(particles.length).toBe(3892);

    const uniqueHeights = new Set<number>();
    for (const p of particles) {
      expect(p.initialY).toBeLessThan(0);
      expect(p.currentY).toBe(p.initialY);
      expect(p.currentX).toBe(p.initialX);
      expect(p.state).toBe('waiting');
      const expectedTarget = getCellTargetCoordinates(p.row, p.col, layout);
      expect(p.targetX).toBeCloseTo(expectedTarget.x, 5);
      expect(p.targetY).toBeCloseTo(expectedTarget.y, 5);
      uniqueHeights.add(Math.round(p.initialY));
    }

    expect(uniqueHeights.size).toBeGreaterThan(50);
  });

  it('includes invisible #000000 characters when toggle is enabled', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout = computeLayoutMetrics(source.metadata, 1280, 720);
    const manager = new ParticleManager();

    const particles = manager.buildParticles(source, layout, {
      ...DEFAULT_ANIMATION_CONFIG,
      includeInvisibleCharacters: true,
    });

    expect(particles.length).toBe(7875);
  });

  it('falls under gravity, decelerates without overshooting, and lands every particle at exact target', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout = computeLayoutMetrics(source.metadata, 1280, 720);
    const manager = new ParticleManager();
    const physics = new PhysicsEngine();

    const particles = manager.buildParticles(
      source,
      layout,
      DEFAULT_ANIMATION_CONFIG
    );

    const dt = 1 / 60;
    let elapsed = 0;
    let stats = physics.stepForward(
      particles,
      dt,
      elapsed,
      DEFAULT_ANIMATION_CONFIG
    );

    let sawFalling = false;
    let sawSettling = false;

    for (let frame = 0; frame < 600 && !stats.allLanded; frame++) {
      elapsed += dt;
      stats = physics.stepForward(
        particles,
        dt,
        elapsed,
        DEFAULT_ANIMATION_CONFIG
      );
      if (stats.fallingCount > 0) sawFalling = true;
      if (stats.settlingCount > 0) sawSettling = true;

      for (const p of particles) {
        if (p.currentY > p.targetY + 0.001) {
          throw new Error(`Particle overshot targetY: ${p.currentY} > ${p.targetY}`);
        }
      }
    }

    expect(sawFalling).toBe(true);
    expect(sawSettling).toBe(true);
    expect(stats.allLanded).toBe(true);
    expect(stats.landedCount).toBe(particles.length);

    for (const p of particles) {
      expect(p.state).toBe('landed');
      expect(p.currentX).toBe(p.targetX);
      expect(p.currentY).toBe(p.targetY);
    }
  });

  it('reverses landed particles back to their initial spawn positions', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout = computeLayoutMetrics(source.metadata, 1280, 720);
    const manager = new ParticleManager();
    const physics = new PhysicsEngine();

    const particles = manager.buildParticles(
      source,
      layout,
      DEFAULT_ANIMATION_CONFIG
    );
    manager.snapAllToTargets();

    const dt = 1 / 60;
    let reverseElapsed = 0;
    let stats = physics.stepReverse(
      particles,
      dt,
      reverseElapsed,
      DEFAULT_ANIMATION_CONFIG
    );

    for (let frame = 0; frame < 600 && !stats.allWaiting; frame++) {
      reverseElapsed += dt;
      stats = physics.stepReverse(
        particles,
        dt,
        reverseElapsed,
        DEFAULT_ANIMATION_CONFIG
      );
    }

    expect(stats.allWaiting).toBe(true);
    expect(stats.waitingCount).toBe(particles.length);
    for (const p of particles) {
      expect(p.state).toBe('waiting');
      expect(p.currentX).toBe(p.initialX);
      expect(p.currentY).toBe(p.initialY);
    }
  });

  it('remaps targets cleanly on resize without corrupting waiting, falling, or landed particles', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout1 = computeLayoutMetrics(source.metadata, 1280, 720);
    const layout2 = computeLayoutMetrics(source.metadata, 800, 600);
    const manager = new ParticleManager();
    const physics = new PhysicsEngine();

    const particles = manager.buildParticles(
      source,
      layout1,
      DEFAULT_ANIMATION_CONFIG
    );

    // Advance halfway so we have a mix of waiting/falling/landed particles
    let elapsed = 0;
    for (let i = 0; i < 110; i++) {
      elapsed += 1 / 60;
      physics.stepForward(particles, 1 / 60, elapsed, DEFAULT_ANIMATION_CONFIG);
    }

    const landedBefore = particles.filter((p) => p.state === 'landed').length;
    manager.updateLayout(layout2);
    const landedAfter = particles.filter((p) => p.state === 'landed').length;

    expect(landedAfter).toBe(landedBefore);
    for (const p of particles) {
      const expected = getCellTargetCoordinates(p.row, p.col, layout2);
      expect(p.targetX).toBeCloseTo(expected.x, 5);
      expect(p.targetY).toBeCloseTo(expected.y, 5);
      if (p.state === 'landed') {
        expect(p.currentX).toBeCloseTo(expected.x, 5);
        expect(p.currentY).toBeCloseTo(expected.y, 5);
      }
    }
  });

  it('handles 20,000 source characters (index2.html) within strict frame-budget performance', () => {
    const source = parseHTMLTextImage(loadSample('index2.html'));
    const layout = computeLayoutMetrics(source.metadata, 1440, 900);
    const manager = new ParticleManager();
    const physics = new PhysicsEngine();

    // Test full 20,000 characters (with invisible characters enabled)
    const particles = manager.buildParticles(source, layout, {
      ...DEFAULT_ANIMATION_CONFIG,
      includeInvisibleCharacters: true,
    });
    expect(particles.length).toBe(20000);

    const start = performance.now();
    let elapsed = 0;
    let stats = physics.stepForward(
      particles,
      1 / 60,
      elapsed,
      DEFAULT_ANIMATION_CONFIG
    );
    let frames = 1;
    while (!stats.allLanded && frames < 450) {
      elapsed += 1 / 60;
      stats = physics.stepForward(
        particles,
        1 / 60,
        elapsed,
        DEFAULT_ANIMATION_CONFIG
      );
      frames++;
    }
    const totalMs = performance.now() - start;
    const msPerFrame = totalMs / frames;

    expect(stats.allLanded).toBe(true);
    // Physics step for 20,000 particles should stay well under 16ms/frame
    expect(msPerFrame).toBeLessThan(16);
  });

  it('supports play, pause, resume, restart, reverse, and reset controls in AnimationEngine', () => {
    const source = parseHTMLTextImage(
      '<pre style="font-size:9px;background-color:#000000"><b style="color:#ffffff">101</b></pre>'
    );
    const layout = computeLayoutMetrics(source.metadata, 800, 600);
    const engine = new AnimationEngine();

    const mockCtx = {
      fillStyle: '#000000',
      globalAlpha: 1,
      font: '',
      textAlign: 'center',
      textBaseline: 'middle',
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    let rafCallback: FrameRequestCallback | null = null;
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb;
      return 1;
    });
    window.cancelAnimationFrame = vi.fn();

    try {
      engine.setCanvasContext(mockCtx, null);
      engine.setSource(source, layout);
      expect(engine.getPlaybackState()).toBe('idle');
      expect(engine.getParticles().length).toBe(3);

      // Play
      engine.play();
      expect(engine.getPlaybackState()).toBe('playing');
      expect(rafCallback).not.toBeNull();

      // Advance one frame and pause
      rafCallback!(16);
      rafCallback!(32);
      engine.pause();
      expect(engine.getPlaybackState()).toBe('paused');
      const pausedY = engine.getParticles().map((p) => p.currentY);

      // Resume preserves exact positions
      engine.resume();
      expect(engine.getPlaybackState()).toBe('playing');
      expect(engine.getParticles().map((p) => p.currentY)).toEqual(pausedY);

      // Advance until completed
      let guard = 0;
      while (engine.getPlaybackState() === 'playing' && guard < 600) {
        guard++;
        rafCallback?.(32 + guard * 16);
      }
      expect(engine.getPlaybackState()).toBe('completed');
      for (const p of engine.getParticles()) {
        expect(p.state).toBe('landed');
        expect(p.currentX).toBe(p.targetX);
        expect(p.currentY).toBe(p.targetY);
      }

      // Reverse returns to idle
      engine.reverse();
      expect(engine.getPlaybackState()).toBe('reversing');
      guard = 0;
      while (engine.getPlaybackState() === 'reversing' && guard < 600) {
        guard++;
        rafCallback?.(10000 + guard * 16);
      }
      expect(engine.getPlaybackState()).toBe('idle');
      for (const p of engine.getParticles()) {
        expect(p.state).toBe('waiting');
        expect(p.currentY).toBe(p.initialY);
      }

      // Restart & Reset
      engine.restart();
      expect(engine.getPlaybackState()).toBe('playing');
      rafCallback?.(20000);
      engine.reset();
      expect(engine.getPlaybackState()).toBe('idle');
      for (const p of engine.getParticles()) {
        expect(p.state).toBe('waiting');
      }
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      engine.dispose();
    }
  });

  it('verifies all 5 spawn patterns reconstruct both index.html and index2.html to exact targets with zero residual flash', () => {
    const samples = [
      { file: 'index.html', expectedVisible: 3892 },
      { file: 'index2.html', expectedVisible: 10268 },
    ];

    for (const sample of samples) {
      const source = parseHTMLTextImage(loadSample(sample.file));
      const layout = computeLayoutMetrics(source.metadata, 1440, 900);

      for (const opt of SPAWN_PATTERN_OPTIONS) {
        const pattern: SpawnPattern = opt.id;
        const config = {
          ...DEFAULT_ANIMATION_CONFIG,
          pattern,
        };
        const manager = new ParticleManager();
        const physics = new PhysicsEngine();
        const particles = manager.buildParticles(source, layout, config);

        expect(particles.length).toBe(sample.expectedVisible);

        // Pattern-specific ordering sanity checks
        if (pattern === 'top-to-bottom') {
          const topRows = particles.filter((p) => p.row < 10);
          const bottomRows = particles.filter(
            (p) => p.row > source.metadata.rows - 10
          );
          const avgTop =
            topRows.reduce((s, p) => s + p.startDelay, 0) / topRows.length;
          const avgBot =
            bottomRows.reduce((s, p) => s + p.startDelay, 0) /
            bottomRows.length;
          expect(avgTop).toBeLessThan(avgBot);
        } else if (pattern === 'center-outward') {
          const midR = source.metadata.rows / 2;
          const midC = source.metadata.cols / 2;
          const nearCenter = particles.filter(
            (p) => Math.abs(p.row - midR) < 8 && Math.abs(p.col - midC) < 12
          );
          const outer = particles.filter(
            (p) => p.row < 12 && (p.col < 15 || p.col > source.metadata.cols - 15)
          );
          if (nearCenter.length > 0 && outer.length > 0) {
            const avgCenter =
              nearCenter.reduce((s, p) => s + p.startDelay, 0) /
              nearCenter.length;
            const avgOuter =
              outer.reduce((s, p) => s + p.startDelay, 0) / outer.length;
            expect(avgCenter).toBeLessThan(avgOuter);
          }
        }

        // Run simulation until landed AND all landing highlights fade to 0
        let elapsed = 0;
        let stats = physics.stepForward(particles, 1 / 60, elapsed, config);
        for (
          let frame = 0;
          frame < 600 && !(stats.allLanded && stats.activeFlashCount === 0);
          frame++
        ) {
          elapsed += 1 / 60;
          stats = physics.stepForward(particles, 1 / 60, elapsed, config);
        }

        expect(stats.allLanded).toBe(true);
        expect(stats.activeFlashCount).toBe(0);
        expect(stats.averageProgress).toBe(1);
        const allExact = particles.every(
          (p) =>
            p.state === 'landed' &&
            p.landFlash === 0 &&
            p.currentX === p.targetX &&
            p.currentY === p.targetY
        );
        expect(allExact).toBe(true);
      }
    }
  });

  it('completes cleanly when all optional visual effects are disabled', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout = computeLayoutMetrics(source.metadata, 1280, 720);
    const config = {
      ...DEFAULT_ANIMATION_CONFIG,
      effects: {
        motionTrails: false,
        velocityOpacity: false,
        landingHighlights: false,
        preFallDrift: false,
      },
    };
    const manager = new ParticleManager();
    const physics = new PhysicsEngine();
    const particles = manager.buildParticles(source, layout, config);

    let elapsed = 0;
    let stats = physics.stepForward(particles, 1 / 60, elapsed, config);
    for (let f = 0; f < 600 && !stats.allLanded; f++) {
      elapsed += 1 / 60;
      stats = physics.stepForward(particles, 1 / 60, elapsed, config);
      expect(stats.activeFlashCount).toBe(0);
    }

    expect(stats.allLanded).toBe(true);
    expect(stats.activeFlashCount).toBe(0);
  });
});
