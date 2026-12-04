import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { parseHTMLTextImage } from '../parser/HTMLImageParser';
import {
  ANIMATION_PRESETS,
  DEFAULT_ANIMATION_CONFIG,
  MOTION_STYLE_OPTIONS,
  REGION_OPTIONS,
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

function createMockCanvasCtx(): CanvasRenderingContext2D {
  return {
    fillStyle: '#000000',
    globalAlpha: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    canvas: { width: 1280, height: 720 },
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  } as unknown as CanvasRenderingContext2D;
}

describe('ParticleManager & PhysicsEngine', () => {
  it('finishes playback after the landing flash tail and allows replay', () => {
    const source = parseHTMLTextImage(
      '<pre style="font-size:9px;background-color:#000000"><b style="color:#ffffff">10101</b></pre>'
    );
    const layout = computeLayoutMetrics(source.metadata, 800, 600);
    const engine = new AnimationEngine();

    let rafCallback: FrameRequestCallback | null = null;
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb;
      return 1;
    });
    window.cancelAnimationFrame = vi.fn();

    try {
      engine.setCanvasContext(createMockCanvasCtx(), null);
      engine.setSource(source, layout);
      engine.play();

      let timestamp = 0;
      let guard = 0;
      while (engine.getPlaybackState() === 'playing' && guard < 2000) {
        const frame = rafCallback;
        expect(frame).not.toBeNull();
        timestamp += 50;
        frame!(timestamp);
        guard++;
      }

      expect(guard).toBeLessThan(2000);
      expect(engine.getPlaybackState()).toBe('completed');

      engine.play();
      expect(engine.getPlaybackState()).toBe('playing');
      expect(engine.getParticles().every((particle) => particle.state === 'waiting')).toBe(true);
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      engine.dispose();
    }
  });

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
    const duration = manager.getActiveTimelineDuration();

    let sawFalling = false;
    let sawSettling = false;
    let stats = physics.evaluateAt(particles, 0, DEFAULT_ANIMATION_CONFIG);

    const steps = 200;
    for (let s = 1; s <= steps; s++) {
      const t = (s / steps) * duration;
      stats = physics.evaluateAt(particles, t, DEFAULT_ANIMATION_CONFIG);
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

    const allExact = particles.every(
      (p) =>
        p.state === 'landed' &&
        p.currentX === p.targetX &&
        p.currentY === p.targetY
    );
    expect(allExact).toBe(true);
  });

  it('produces identical particle coordinates at deterministic progress values and across refresh rates', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const layout = computeLayoutMetrics(source.metadata, 1280, 720);
    const manager = new ParticleManager();
    const physics = new PhysicsEngine();

    const particles = manager.buildParticles(
      source,
      layout,
      DEFAULT_ANIMATION_CONFIG
    );
    const dur = manager.getActiveTimelineDuration();

    // Forward evaluation at 50%
    physics.evaluateAt(particles, dur * 0.5, DEFAULT_ANIMATION_CONFIG);
    const at50First = particles.map((p) => [p.currentX, p.currentY, p.state]);

    // Seek to 75%, then 25%, then back to 50%
    physics.evaluateAt(particles, dur * 0.75, DEFAULT_ANIMATION_CONFIG);
    physics.evaluateAt(particles, dur * 0.25, DEFAULT_ANIMATION_CONFIG);
    physics.evaluateAt(particles, dur * 0.5, DEFAULT_ANIMATION_CONFIG);
    const at50Second = particles.map((p) => [p.currentX, p.currentY, p.state]);

    expect(at50Second).toEqual(at50First);

    // Verify 60Hz vs 144Hz produces identical positions at the exact same elapsed time
    const engine60 = new AnimationEngine();
    const engine144 = new AnimationEngine();
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;

    const cbs: Record<number, FrameRequestCallback> = {};
    let nextId = 1;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextId++;
      cbs[id] = cb;
      return id;
    });
    window.cancelAnimationFrame = vi.fn((id: number) => {
      delete cbs[id];
    });

    try {
      engine60.setCanvasContext(createMockCanvasCtx(), null);
      engine60.setSource(source, layout);
      engine60.play();

      // 30 steps at ~16.666ms = 500ms
      let ts60 = 0;
      for (let i = 0; i <= 30; i++) {
        const lastKey = Number(Object.keys(cbs).pop());
        if (lastKey && cbs[lastKey]) {
          const fn = cbs[lastKey];
          delete cbs[lastKey];
          fn(ts60);
        }
        ts60 += 500 / 30;
      }

      engine144.setCanvasContext(createMockCanvasCtx(), null);
      engine144.setSource(source, layout);
      engine144.play();

      // 72 steps at ~6.944ms = 500ms
      let ts144 = 0;
      for (let i = 0; i <= 72; i++) {
        const lastKey = Number(Object.keys(cbs).pop());
        if (lastKey && cbs[lastKey]) {
          const fn = cbs[lastKey];
          delete cbs[lastKey];
          fn(ts144);
        }
        ts144 += 500 / 72;
      }

      const p60 = engine60.getParticles();
      const p144 = engine144.getParticles();
      for (let i = 0; i < 100; i++) {
        expect(p60[i].currentY).toBeCloseTo(p144[i].currentY, 3);
        expect(p60[i].currentX).toBeCloseTo(p144[i].currentX, 3);
      }
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      engine60.dispose();
      engine144.dispose();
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
    const dur1 = manager.getActiveTimelineDuration();
    physics.evaluateAt(particles, dur1 * 0.5, DEFAULT_ANIMATION_CONFIG);

    const landedBefore = particles.filter((p) => p.state === 'landed').length;
    manager.updateLayout(layout2, DEFAULT_ANIMATION_CONFIG);
    const dur2 = manager.getActiveTimelineDuration();
    physics.evaluateAt(particles, dur2 * 0.5, DEFAULT_ANIMATION_CONFIG);
    const landedAfter = particles.filter((p) => p.state === 'landed').length;

    expect(landedBefore).toBeGreaterThan(0);
    expect(landedAfter).toBeGreaterThan(0);

    // At 100% after resize, every particle must land on exact layout2 target
    physics.evaluateAt(particles, dur2, DEFAULT_ANIMATION_CONFIG, {
      suppressFlash: true,
    });
    const exactAfterResize = particles.every((p) => {
      const expected = getCellTargetCoordinates(p.row, p.col, layout2);
      return (
        p.state === 'landed' &&
        Math.abs(p.currentX - expected.x) < 1e-4 &&
        Math.abs(p.currentY - expected.y) < 1e-4
      );
    });
    expect(exactAfterResize).toBe(true);
  });

  it('supports play, pause, resume, seek, skipToEnd, reverse, restart, reset, and visibility auto-pause', () => {
    const source = parseHTMLTextImage(
      '<pre style="font-size:9px;background-color:#000000"><b style="color:#ffffff">10101</b></pre>'
    );
    const layout = computeLayoutMetrics(source.metadata, 800, 600);
    const engine = new AnimationEngine();

    let rafCallback: FrameRequestCallback | null = null;
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb;
      return 1;
    });
    window.cancelAnimationFrame = vi.fn();

    try {
      engine.setCanvasContext(createMockCanvasCtx(), null);
      engine.setSource(source, layout);
      expect(engine.getPlaybackState()).toBe('idle');
      expect(engine.getParticles().length).toBe(5);

      // Play & step
      engine.play();
      expect(engine.getPlaybackState()).toBe('playing');
      rafCallback!(16);
      rafCallback!(200);

      // Pause & Resume
      engine.pause();
      expect(engine.getPlaybackState()).toBe('paused');
      const pausedY = engine.getParticles().map((p) => p.currentY);

      engine.resume();
      expect(engine.getPlaybackState()).toBe('playing');
      expect(engine.getParticles().map((p) => p.currentY)).toEqual(pausedY);

      // Visibility hidden auto-pauses, visible auto-resumes
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(engine.getPlaybackState()).toBe('paused');

      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => false,
      });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(engine.getPlaybackState()).toBe('playing');

      // Deterministic Seek
      engine.seek(0.5);
      expect(engine.getPlaybackState()).toBe('paused');
      const seek50 = engine.getParticles().map((p) => p.currentY);
      engine.seek(0.8);
      engine.seek(0.5);
      expect(engine.getParticles().map((p) => p.currentY)).toEqual(seek50);

      // Skip to completion
      engine.skipToEnd();
      expect(engine.getPlaybackState()).toBe('completed');
      for (const p of engine.getParticles()) {
        expect(p.state).toBe('landed');
        expect(p.landFlash).toBe(0);
        expect(p.currentX).toBe(p.targetX);
        expect(p.currentY).toBe(p.targetY);
      }

      // Reverse back to idle
      engine.reverse();
      expect(engine.getPlaybackState()).toBe('reversing');
      let guard = 0;
      while (engine.getPlaybackState() === 'reversing' && guard < 600) {
        guard++;
        rafCallback?.(10000 + guard * 30);
      }
      expect(engine.getPlaybackState()).toBe('idle');
      for (const p of engine.getParticles()) {
        expect(p.state).toBe('waiting');
        expect(p.currentY).toBe(p.initialY);
      }

      // Restart & Reset
      engine.restart();
      expect(engine.getPlaybackState()).toBe('playing');
      rafCallback?.(25000);
      engine.reset();
      expect(engine.getPlaybackState()).toBe('idle');
    } finally {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => false,
      });
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      engine.dispose();
    }
  });

  it('verifies all 6 motion styles, all 11 patterns, and all presets reconstruct both samples cleanly', () => {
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

        const dur = manager.getActiveTimelineDuration();
        const stats = physics.evaluateAt(particles, dur, config, {
          suppressFlash: true,
        });

        expect(stats.allLanded).toBe(true);
        expect(stats.activeFlashCount).toBe(0);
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

    // Verify all 6 motion styles on index.html
    const sample1 = parseHTMLTextImage(loadSample('index.html'));
    const layout1 = computeLayoutMetrics(sample1.metadata, 1280, 720);
    for (const motionOpt of MOTION_STYLE_OPTIONS) {
      const cfg = {
        ...DEFAULT_ANIMATION_CONFIG,
        motionStyle: motionOpt.id,
      };
      const manager = new ParticleManager();
      const physics = new PhysicsEngine();
      const particles = manager.buildParticles(sample1, layout1, cfg);
      const dur = manager.getActiveTimelineDuration();

      // Mid-point evaluation differs from landed state
      const midStats = physics.evaluateAt(particles, dur * 0.4, cfg);
      expect(midStats.allLanded).toBe(false);

      // Final point lands every particle at exact destination
      const endStats = physics.evaluateAt(particles, dur, cfg, {
        suppressFlash: true,
      });
      expect(endStats.allLanded).toBe(true);
      const allExact = particles.every(
        (p) => p.currentX === p.targetX && p.currentY === p.targetY
      );
      expect(allExact).toBe(true);
    }

    // Verify all presets
    for (const preset of ANIMATION_PRESETS) {
      const cfg = preset.config;
      const manager = new ParticleManager();
      const physics = new PhysicsEngine();
      const particles = manager.buildParticles(sample1, layout1, cfg);
      const stats = physics.evaluateAt(
        particles,
        manager.getActiveTimelineDuration(),
        cfg,
        { suppressFlash: true }
      );
      expect(stats.allLanded).toBe(true);
    }
  });

  it('supports region-based animation, character inspection hit-testing, and appearance scaling', () => {
    const source = parseHTMLTextImage(loadSample('index.html'));
    const scaledLayout = computeLayoutMetrics(source.metadata, 1280, 720, 24, {
      ...DEFAULT_ANIMATION_CONFIG.appearance,
      sizeScale: 1.25,
      spacingScale: 1.15,
      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
    });
    const baseLayout = computeLayoutMetrics(source.metadata, 1280, 720);
    expect(scaledLayout.charWidth).not.toBeCloseTo(baseLayout.charWidth, 2);

    // Region tests
    for (const regionOpt of REGION_OPTIONS) {
      if (regionOpt.id === 'all') continue;
      const cfg = { ...DEFAULT_ANIMATION_CONFIG, region: regionOpt.id };
      const manager = new ParticleManager();
      const physics = new PhysicsEngine();
      const particles = manager.buildParticles(source, baseLayout, cfg);

      const statsAtZero = physics.evaluateAt(particles, 0, cfg, {
        suppressFlash: true,
      });
      const inactiveCount = particles.filter((p) => !p.inActiveRegion).length;
      const activeCount = particles.filter((p) => p.inActiveRegion).length;
      expect(inactiveCount).toBeGreaterThan(0);
      expect(activeCount).toBeGreaterThan(0);
      expect(statsAtZero.waitingCount).toBe(activeCount);
      expect(statsAtZero.landedCount).toBe(inactiveCount);

      // Unselected characters stay pinned at exact target at t=0
      const pinnedExact = particles
        .filter((p) => !p.inActiveRegion)
        .every((p) => p.currentX === p.targetX && p.currentY === p.targetY);
      expect(pinnedExact).toBe(true);
    }

    // Character inspection O(1) hit-testing via AnimationEngine
    const engine = new AnimationEngine();
    try {
      engine.setCanvasContext(createMockCanvasCtx(), null);
      engine.setSource(source, baseLayout);

      const sampleCell = source.lines[15][60];
      const target = getCellTargetCoordinates(15, 60, baseLayout);
      const hit = engine.inspectAtPoint(target.x, target.y);

      expect(hit).not.toBeNull();
      expect(hit?.row).toBe(15);
      expect(hit?.col).toBe(60);
      expect(hit?.char).toBe(sampleCell.char);
      expect(hit?.color).toBe(sampleCell.color);

      const miss = engine.inspectAtPoint(-100, -100);
      expect(miss).toBeNull();
    } finally {
      engine.dispose();
    }
  });

  it('benchmarks all 6 motion styles on 20,000-character index2.html against Gravity Fall', () => {
    const raw1 = loadSample('index.html');
    const raw2 = loadSample('index2.html');

    const tParse1Start = performance.now();
    const s1 = parseHTMLTextImage(raw1);
    const parse1Ms = performance.now() - tParse1Start;

    const tParse2Start = performance.now();
    const s2 = parseHTMLTextImage(raw2);
    const parse2Ms = performance.now() - tParse2Start;

    const l1 = computeLayoutMetrics(s1.metadata, 1440, 900);
    const l2 = computeLayoutMetrics(s2.metadata, 1440, 900);

    const runBench = (
      source: ReturnType<typeof parseHTMLTextImage>,
      layout: ReturnType<typeof computeLayoutMetrics>,
      includeInvisible: boolean,
      motionStyle = DEFAULT_ANIMATION_CONFIG.motionStyle
    ) => {
      const cfg = {
        ...DEFAULT_ANIMATION_CONFIG,
        motionStyle,
        includeInvisibleCharacters: includeInvisible,
      };
      const manager = new ParticleManager();
      const physics = new PhysicsEngine();

      const tBuildStart = performance.now();
      const particles = manager.buildParticles(source, layout, cfg);
      const buildMs = performance.now() - tBuildStart;

      const dur = manager.getActiveTimelineDuration();
      const frames = 120;
      const tSimStart = performance.now();
      for (let f = 0; f <= frames; f++) {
        physics.evaluateAt(particles, (f / frames) * dur, cfg);
      }
      const simMs = performance.now() - tSimStart;

      return {
        particles: particles.length,
        buildMs,
        avgFrameMs: simMs / (frames + 1),
      };
    };

    const bench1Visible = runBench(s1, l1, false);
    const bench2Visible = runBench(s2, l2, false);
    const bench2Full20k = runBench(s2, l2, true);

    console.info(
      `[BENCHMARK] index.html parse=${parse1Ms.toFixed(2)}ms | visible(${bench1Visible.particles}) build=${bench1Visible.buildMs.toFixed(2)}ms avgPhysics=${bench1Visible.avgFrameMs.toFixed(3)}ms/frame`
    );
    console.info(
      `[BENCHMARK] index2.html parse=${parse2Ms.toFixed(2)}ms | visible(${bench2Visible.particles}) build=${bench2Visible.buildMs.toFixed(2)}ms avgPhysics=${bench2Visible.avgFrameMs.toFixed(3)}ms/frame | full(${bench2Full20k.particles}) build=${bench2Full20k.buildMs.toFixed(2)}ms avgPhysics=${bench2Full20k.avgFrameMs.toFixed(3)}ms/frame`
    );

    for (const m of MOTION_STYLE_OPTIONS) {
      const res = runBench(s2, l2, true, m.id);
      console.info(
        `[MOTION BENCHMARK 20k] ${m.id}: build=${res.buildMs.toFixed(2)}ms avgPhysics=${res.avgFrameMs.toFixed(3)}ms/frame`
      );
      expect(res.avgFrameMs).toBeLessThan(8);
    }

    expect(bench2Full20k.particles).toBe(20000);
  });
});
