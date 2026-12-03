import type {
  AnimationConfig,
  AnimationRegion,
  SpawnPattern,
} from '../types/animation';
import type { Particle, ParticleKinematics } from '../types/particle';
import type { LayoutMetrics, ParsedSourceImage } from '../types/source';
import { clamp01 } from '../utils/easing';
import { getCellTargetCoordinates } from '../utils/fontMetrics';
import {
  createDefaultKinematics,
  createParticle,
  resetParticleToSpawn,
  snapParticleToTarget,
} from './Particle';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getSourceSeed(source: ParsedSourceImage): number {
  return (
    (source.metadata.rows * 73856093) ^
    (source.metadata.cols * 19349663) ^
    source.metadata.totalCharacters
  );
}

export function isCellInRegion(
  region: AnimationRegion,
  row: number,
  col: number,
  rows: number,
  cols: number
): boolean {
  switch (region) {
    case 'all':
      return true;
    case 'upper':
      return row < rows * 0.5;
    case 'lower':
      return row >= rows * 0.5;
    case 'left':
      return col < cols * 0.5;
    case 'right':
      return col >= cols * 0.5;
    case 'center':
      return (
        row >= rows * 0.25 &&
        row <= rows * 0.75 &&
        col >= cols * 0.25 &&
        col <= cols * 0.75
      );
  }
}

export function computePatternDelay(
  pattern: SpawnPattern,
  row: number,
  col: number,
  rows: number,
  cols: number,
  randVal: number,
  effectiveStagger: number
): number {
  const rowNorm = rows > 1 ? row / (rows - 1) : 0;
  const colNorm = cols > 1 ? col / (cols - 1) : 0;
  const dy = (rowNorm - 0.5) * 2;
  const dx = (colNorm - 0.5) * 2;
  const radial = Math.min(1, Math.hypot(dx, dy) / Math.SQRT2);

  let ratio = randVal;
  switch (pattern) {
    case 'natural-rain': {
      const colWave = 0.5 + 0.5 * Math.sin(colNorm * Math.PI * 3);
      ratio = randVal * 0.72 + rowNorm * 0.18 + colWave * 0.1;
      break;
    }
    case 'wave': {
      const ripple =
        0.5 + 0.5 * Math.sin(colNorm * Math.PI * 4 + rowNorm * 2.2);
      ratio = colNorm * 0.62 + ripple * 0.26 + randVal * 0.12;
      break;
    }
    case 'left-to-right': {
      ratio = colNorm * 0.86 + randVal * 0.14;
      break;
    }
    case 'right-to-left': {
      ratio = (1 - colNorm) * 0.86 + randVal * 0.14;
      break;
    }
    case 'top-to-bottom': {
      ratio = rowNorm * 0.86 + randVal * 0.14;
      break;
    }
    case 'bottom-to-top': {
      ratio = (1 - rowNorm) * 0.86 + randVal * 0.14;
      break;
    }
    case 'diagonal-wave': {
      const diag = (rowNorm + colNorm) * 0.5;
      ratio = diag * 0.86 + randVal * 0.14;
      break;
    }
    case 'circular-wave': {
      const ringWave = 0.5 + 0.5 * Math.sin(radial * Math.PI * 6);
      ratio = radial * 0.7 + ringWave * 0.2 + randVal * 0.1;
      break;
    }
    case 'center-outward': {
      ratio = radial * 0.84 + randVal * 0.16;
      break;
    }
    case 'outside-inward': {
      ratio = (1 - radial) * 0.84 + randVal * 0.16;
      break;
    }
    case 'randomized': {
      const stratified = ((row % 4) * 4 + (col % 4)) / 15;
      ratio = randVal * 0.82 + stratified * 0.18;
      break;
    }
  }

  return clamp01(ratio) * effectiveStagger;
}

function computeParticleKinematics(
  p: Particle,
  config: AnimationConfig,
  out: ParticleKinematics
): void {
  if (config.motionStyle === 'fade') {
    const fadeDuration = Math.max(0.45, Math.min(1.4, config.totalDuration * 0.35));
    out.v0 = 20;
    out.vMax = 60;
    out.g = 100;
    out.tCap = 0;
    out.distCap = 0;
    out.fallDist = 0;
    out.settleDist = 20;
    out.tSettleStart = 0;
    out.settleDuration = fadeDuration;
    out.rawFallDuration = fadeDuration;
    out.timeScale = 1;
    return;
  }

  const spanY = Math.max(1, p.targetY - p.initialY);
  const v0 = Math.max(20, config.minFallSpeed) * p.speedMultiplier;
  const vMax = Math.max(v0, config.maxFallSpeed * p.speedMultiplier);
  const g = Math.max(50, config.gravity) * p.gravityMultiplier;

  const settleDist = Math.min(
    spanY * 0.45,
    Math.max(32, Math.min(130, spanY * 0.16))
  );
  const fallDist = Math.max(1, spanY - settleDist);

  const tCap = Math.max(0, (vMax - v0) / g);
  const distCap = v0 * tCap + 0.5 * g * tCap * tCap;

  let tSettleStart: number;
  let vEntry: number;

  if (fallDist <= distCap) {
    tSettleStart = (-v0 + Math.sqrt(v0 * v0 + 2 * g * fallDist)) / g;
    vEntry = v0 + g * tSettleStart;
  } else {
    tSettleStart = tCap + (fallDist - distCap) / vMax;
    vEntry = vMax;
  }

  const settleDuration = Math.max(0.12, (settleDist * 3) / Math.max(40, vEntry));

  out.v0 = v0;
  out.vMax = vMax;
  out.g = g;
  out.tCap = tCap;
  out.distCap = distCap;
  out.fallDist = fallDist;
  out.settleDist = settleDist;
  out.tSettleStart = tSettleStart;
  out.settleDuration = settleDuration;
  out.rawFallDuration = tSettleStart + settleDuration;
  out.timeScale = 1;
}

export class ParticleManager {
  private particles: Particle[] = [];
  private activeTimelineDuration = 1;
  private gridCols = 0;
  private gridRows = 0;
  private gridLookup = new Int32Array(0);

  public getParticles(): Particle[] {
    return this.particles;
  }

  public getCount(): number {
    return this.particles.length;
  }

  public getActiveTimelineDuration(): number {
    return this.activeTimelineDuration;
  }

  public getParticleAtCell(row: number, col: number): Particle | null {
    if (
      row < 0 ||
      col < 0 ||
      row >= this.gridRows ||
      col >= this.gridCols
    ) {
      return null;
    }
    const idx = this.gridLookup[row * this.gridCols + col];
    return idx >= 0 && idx < this.particles.length ? this.particles[idx] : null;
  }

  private getEffectiveStagger(config: AnimationConfig): number {
    return Math.max(
      0.05,
      Math.min(config.staggerDelay, config.totalDuration * 0.68)
    );
  }

  private normalizeTimeline(totalDuration: number): number {
    if (this.particles.length === 0) {
      this.activeTimelineDuration = Math.max(0.5, totalDuration);
      return this.activeTimelineDuration;
    }

    let maxEnd = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.inActiveRegion) continue;
      const end = p.rawStartDelay + p.kinematics.rawFallDuration;
      if (end > maxEnd) maxEnd = end;
    }

    if (maxEnd <= 0) maxEnd = 0.5;

    const safeTotal = Math.max(0.4, totalDuration);
    const compression = maxEnd > safeTotal ? maxEnd / safeTotal : 1;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.startDelay = p.rawStartDelay / compression;
      p.kinematics.timeScale = compression;
    }

    this.activeTimelineDuration =
      compression > 1 ? safeTotal : Math.max(0.25, maxEnd);
    return this.activeTimelineDuration;
  }

  private rebuildGridLookup(rows: number, cols: number): void {
    this.gridRows = rows;
    this.gridCols = cols;
    const size = Math.max(0, rows * cols);
    if (this.gridLookup.length !== size) {
      this.gridLookup = new Int32Array(size);
    }
    this.gridLookup.fill(-1);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const pos = p.row * cols + p.col;
      if (pos >= 0 && pos < size) {
        this.gridLookup[pos] = i;
      }
    }
  }

  public buildParticles(
    source: ParsedSourceImage,
    layout: LayoutMetrics,
    config: AnimationConfig
  ): Particle[] {
    const rand = createSeededRandom(getSourceSeed(source));
    const effectiveStagger = this.getEffectiveStagger(config);
    const rows = Math.max(1, source.metadata.rows);
    const cols = Math.max(1, source.metadata.cols);
    const baseClearance = Math.max(24, layout.lineHeight * 2);
    const centerX = layout.offsetX + (cols * layout.charWidth) * 0.5;
    const centerY = layout.offsetY + (rows * layout.lineHeight) * 0.5;

    const created: Particle[] = [];
    const chars = source.characters;

    for (let i = 0; i < chars.length; i++) {
      const cell = chars[i];
      if (cell.isWhitespace) continue;
      if (!config.includeInvisibleCharacters && cell.isInvisible) continue;

      const target = getCellTargetCoordinates(cell.row, cell.col, layout);

      const spawnFactor = 0.15 + rand() * 2.15;
      const spawnOffset = Math.max(16, config.spawnHeight * spawnFactor);
      const initialY = -baseClearance - spawnOffset;

      const driftOffset = (rand() * 2 - 1) * config.horizontalDrift;
      const initialX = target.x + driftOffset;

      const rawStartDelay = computePatternDelay(
        config.pattern,
        cell.row,
        cell.col,
        rows,
        cols,
        rand(),
        effectiveStagger
      );

      const speedMultiplier = 0.8 + rand() * 0.45;
      const gravityMultiplier = 0.85 + rand() * 0.35;
      const swayPhase = rand() * Math.PI * 2;
      const burstFactor = 0.65 + rand() * 1.1;

      const dx = target.x - centerX;
      const dy = target.y - centerY;
      const len = Math.hypot(dx, dy) || 1;
      const radialScale = Math.max(120, config.spawnHeight * 0.85) * burstFactor;
      const explosionOffsetX =
        (dx / len) * radialScale + (rand() * 2 - 1) * 45;
      const explosionOffsetY =
        (dy / len) * radialScale + (rand() * 2 - 1) * 45;

      const inActiveRegion = isCellInRegion(
        config.region,
        cell.row,
        cell.col,
        rows,
        cols
      );

      const kinematics = createDefaultKinematics();

      const particle = createParticle({
        cell,
        targetX: target.x,
        targetY: target.y,
        initialX,
        initialY,
        driftOffset,
        spawnOffset,
        rawStartDelay,
        speedMultiplier,
        gravityMultiplier,
        swayPhase,
        explosionOffsetX,
        explosionOffsetY,
        inActiveRegion,
        scaledFontSize: layout.scaledFontSize,
        kinematics,
      });

      computeParticleKinematics(particle, config, kinematics);
      if (!inActiveRegion) {
        snapParticleToTarget(particle, false);
      }
      created.push(particle);
    }

    created.sort((a, b) => {
      if (a.color !== b.color) return a.color < b.color ? -1 : 1;
      return a.opacity - b.opacity;
    });

    this.particles = created;
    this.rebuildGridLookup(rows, cols);
    this.normalizeTimeline(config.totalDuration);
    return this.particles;
  }

  public updateLayout(layout: LayoutMetrics, config: AnimationConfig): void {
    const baseClearance = Math.max(24, layout.lineHeight * 2);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const newTarget = getCellTargetCoordinates(p.row, p.col, layout);
      const newInitialY = -baseClearance - p.spawnOffset;
      const newInitialX = newTarget.x + p.driftOffset;

      p.targetX = newTarget.x;
      p.targetY = newTarget.y;
      p.initialX = newInitialX;
      p.initialY = newInitialY;
      p.fontSize = layout.scaledFontSize;

      computeParticleKinematics(p, config, p.kinematics);
    }

    this.normalizeTimeline(config.totalDuration);
  }

  public applyConfig(
    source: ParsedSourceImage,
    layout: LayoutMetrics,
    config: AnimationConfig
  ): void {
    const rand = createSeededRandom(getSourceSeed(source));
    const effectiveStagger = this.getEffectiveStagger(config);
    const rows = Math.max(1, source.metadata.rows);
    const cols = Math.max(1, source.metadata.cols);
    const baseClearance = Math.max(24, layout.lineHeight * 2);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const spawnFactor = 0.15 + rand() * 2.15;
      p.spawnOffset = Math.max(16, config.spawnHeight * spawnFactor);
      p.driftOffset = (rand() * 2 - 1) * config.horizontalDrift;
      p.initialY = -baseClearance - p.spawnOffset;
      p.initialX = p.targetX + p.driftOffset;

      p.rawStartDelay = computePatternDelay(
        config.pattern,
        p.row,
        p.col,
        rows,
        cols,
        rand(),
        effectiveStagger
      );

      // Consume remaining random calls in consistent order
      rand();
      rand();
      rand();
      rand();
      rand();
      rand();

      p.inActiveRegion = isCellInRegion(
        config.region,
        p.row,
        p.col,
        rows,
        cols
      );

      computeParticleKinematics(p, config, p.kinematics);
      if (!p.inActiveRegion) {
        snapParticleToTarget(p, false);
      }
    }

    this.normalizeTimeline(config.totalDuration);
  }

  public resetAllToSpawn(): void {
    for (let i = 0; i < this.particles.length; i++) {
      resetParticleToSpawn(this.particles[i]);
    }
  }

  public snapAllToTargets(): void {
    for (let i = 0; i < this.particles.length; i++) {
      snapParticleToTarget(this.particles[i], false);
    }
  }
}
