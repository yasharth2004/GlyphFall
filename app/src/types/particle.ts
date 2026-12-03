export type ParticleState = 'waiting' | 'falling' | 'settling' | 'landed';

export interface ParticleKinematics {
  v0: number;
  vMax: number;
  g: number;
  tCap: number;
  distCap: number;
  fallDist: number;
  settleDist: number;
  tSettleStart: number;
  settleDuration: number;
  rawFallDuration: number;
  timeScale: number;
}

export interface Particle {
  character: string;
  row: number;
  col: number;
  targetX: number;
  targetY: number;
  initialX: number;
  initialY: number;
  currentX: number;
  currentY: number;
  prevX: number;
  prevY: number;
  velocityX: number;
  velocityY: number;
  rawStartDelay: number;
  startDelay: number;
  speedMultiplier: number;
  gravityMultiplier: number;
  driftOffset: number;
  spawnOffset: number;
  swayPhase: number;
  explosionOffsetX: number;
  explosionOffsetY: number;
  inActiveRegion: boolean;
  landFlash: number;
  progress: number;
  opacity: number;
  renderOpacity: number;
  color: string;
  fontSize: number;
  fontWeight: string;
  fontFamily: string;
  state: ParticleState;
  kinematics: ParticleKinematics;
}
