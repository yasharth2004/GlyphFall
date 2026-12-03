import type { AnimationConfig } from '../types/animation';
import type { Particle } from '../types/particle';
import { clamp01 } from '../utils/easing';
import { resetParticleToSpawn, snapParticleToTarget } from './Particle';

export interface PhysicsStepStats {
  waitingCount: number;
  fallingCount: number;
  settlingCount: number;
  landedCount: number;
  activeFlashCount: number;
  averageProgress: number;
  allLanded: boolean;
  allWaiting: boolean;
}

export const LAND_FLASH_DURATION = 0.31;

export class PhysicsEngine {
  /**
   * Pure deterministic evaluation of every particle at an arbitrary timeline
   * time `elapsedTime` (in seconds, `[0, activeDuration + flashTail]`).
   * Guarantees identical particle coordinates at any progress value across
   * all frame rates, seeking, scrubbing, reverse playback, and resizing.
   */
  public evaluateAt(
    particles: Particle[],
    elapsedTime: number,
    config: AnimationConfig,
    options?: { suppressFlash?: boolean }
  ): PhysicsStepStats {
    const enableFlash =
      !options?.suppressFlash && config.effects.landingHighlights;
    const enableSway = config.effects.preFallDrift;
    const t = Math.max(0, elapsedTime);

    let waitingCount = 0;
    let fallingCount = 0;
    let settlingCount = 0;
    let landedCount = 0;
    let activeFlashCount = 0;
    let progressSum = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const k = p.kinematics;

      if (t <= p.startDelay) {
        resetParticleToSpawn(p);
        waitingCount++;
        continue;
      }

      const u = (t - p.startDelay) * k.timeScale;
      const landLocalTime = k.rawFallDuration;

      if (u >= landLocalTime) {
        const timeSinceLand = (u - landLocalTime) / k.timeScale;
        const flash =
          enableFlash && timeSinceLand < LAND_FLASH_DURATION
            ? Math.max(0, 1 - timeSinceLand / LAND_FLASH_DURATION)
            : 0;

        p.currentX = p.targetX;
        p.currentY = p.targetY;
        p.prevX = p.targetX;
        p.prevY = p.targetY;
        p.velocityX = 0;
        p.velocityY = 0;
        p.progress = 1;
        p.state = 'landed';
        p.landFlash = flash;

        if (flash > 0) activeFlashCount++;
        landedCount++;
        progressSum += 1;
        continue;
      }

      p.prevX = p.currentX;
      p.prevY = p.currentY;
      p.landFlash = 0;

      const spanY = Math.max(1, p.targetY - p.initialY);
      let distY: number;
      let velY: number;

      if (u < k.tSettleStart) {
        p.state = 'falling';
        fallingCount++;

        if (u <= k.tCap) {
          distY = k.v0 * u + 0.5 * k.g * u * u;
          velY = k.v0 + k.g * u;
        } else {
          distY = k.distCap + k.vMax * (u - k.tCap);
          velY = k.vMax;
        }
      } else {
        p.state = 'settling';
        settlingCount++;

        const s = clamp01((u - k.tSettleStart) / k.settleDuration);
        const inv = 1 - s;
        const eased = 1 - inv * inv * inv;
        distY = k.fallDist + k.settleDist * eased;
        velY = (3 * k.settleDist * inv * inv) / k.settleDuration;
      }

      const tau = clamp01(u / landLocalTime);
      const converge = Math.pow(1 - tau, 2.2);
      const swayAmp = enableSway
        ? Math.min(10, config.horizontalDrift * 0.28) *
          Math.pow(1 - tau, 1.8) *
          Math.sin(tau * Math.PI)
        : 0;

      p.currentY = Math.min(p.targetY, p.initialY + distY);
      p.currentX =
        p.targetX +
        p.driftOffset * converge +
        Math.sin(u * 4.2 + p.swayPhase) * swayAmp;

      p.velocityY = velY * k.timeScale;
      p.velocityX = 0;
      p.progress = clamp01(distY / spanY);
      progressSum += p.progress;
    }

    const total = particles.length;
    return {
      waitingCount,
      fallingCount,
      settlingCount,
      landedCount,
      activeFlashCount,
      averageProgress: total > 0 ? progressSum / total : 1,
      allLanded: total > 0 ? landedCount === total : true,
      allWaiting: total > 0 ? waitingCount === total : true,
    };
  }

  public snapAll(particles: Particle[]): PhysicsStepStats {
    for (let i = 0; i < particles.length; i++) {
      snapParticleToTarget(particles[i], false);
    }
    const total = particles.length;
    return {
      waitingCount: 0,
      fallingCount: 0,
      settlingCount: 0,
      landedCount: total,
      activeFlashCount: 0,
      averageProgress: 1,
      allLanded: true,
      allWaiting: total === 0,
    };
  }
}
