import type { Particle, ParticleKinematics } from '../types/particle';
import type { ParsedCharacter } from '../types/source';

export interface ParticleInitParams {
  cell: ParsedCharacter;
  targetX: number;
  targetY: number;
  initialX: number;
  initialY: number;
  driftOffset: number;
  spawnOffset: number;
  rawStartDelay: number;
  speedMultiplier: number;
  gravityMultiplier: number;
  swayPhase: number;
  explosionOffsetX: number;
  explosionOffsetY: number;
  inActiveRegion: boolean;
  scaledFontSize: number;
  kinematics: ParticleKinematics;
}

export function createDefaultKinematics(): ParticleKinematics {
  return {
    v0: 120,
    vMax: 1450,
    g: 1750,
    tCap: 0.76,
    distCap: 590,
    fallDist: 500,
    settleDist: 80,
    tSettleStart: 0.65,
    settleDuration: 0.25,
    rawFallDuration: 0.9,
    timeScale: 1,
  };
}

export function createParticle(params: ParticleInitParams): Particle {
  const { cell } = params;
  return {
    character: cell.char,
    row: cell.row,
    col: cell.col,
    targetX: params.targetX,
    targetY: params.targetY,
    initialX: params.initialX,
    initialY: params.initialY,
    currentX: params.initialX,
    currentY: params.initialY,
    prevX: params.initialX,
    prevY: params.initialY,
    velocityX: 0,
    velocityY: 0,
    rawStartDelay: params.rawStartDelay,
    startDelay: params.rawStartDelay,
    speedMultiplier: params.speedMultiplier,
    gravityMultiplier: params.gravityMultiplier,
    driftOffset: params.driftOffset,
    spawnOffset: params.spawnOffset,
    swayPhase: params.swayPhase,
    explosionOffsetX: params.explosionOffsetX,
    explosionOffsetY: params.explosionOffsetY,
    inActiveRegion: params.inActiveRegion,
    landFlash: 0,
    progress: params.inActiveRegion ? 0 : 1,
    opacity: cell.opacity,
    renderOpacity: cell.opacity,
    color: cell.color,
    fontSize: params.scaledFontSize,
    fontWeight: cell.fontWeight,
    fontFamily: cell.fontFamily,
    state: params.inActiveRegion ? 'waiting' : 'landed',
    kinematics: params.kinematics,
  };
}

export function resetParticleToSpawn(p: Particle): void {
  if (!p.inActiveRegion) {
    snapParticleToTarget(p, false);
    return;
  }
  p.currentX = p.initialX;
  p.currentY = p.initialY;
  p.prevX = p.initialX;
  p.prevY = p.initialY;
  p.velocityX = 0;
  p.velocityY = 0;
  p.landFlash = 0;
  p.progress = 0;
  p.renderOpacity = p.opacity;
  p.state = 'waiting';
}

export function snapParticleToTarget(p: Particle, triggerFlash = false): void {
  p.currentX = p.targetX;
  p.currentY = p.targetY;
  p.prevX = p.targetX;
  p.prevY = p.targetY;
  p.velocityX = 0;
  p.velocityY = 0;
  p.landFlash = triggerFlash ? 1 : 0;
  p.progress = 1;
  p.renderOpacity = p.opacity;
  p.state = 'landed';
}
