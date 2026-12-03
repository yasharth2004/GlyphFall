import type { AnimationConfig } from '../types/animation';
import type { Particle } from '../types/particle';
import { clamp01, easeOutCubic } from '../utils/easing';
import { resetParticleToSpawn, snapParticleToTarget } from './Particle';

export interface PhysicsStepStats {
  activeRegionParticles: number;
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
   * time `elapsedTime` across all 6 motion styles and region masks.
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
    const opacityScale = config.appearance.opacityScale;
    const motionStyle = config.motionStyle;
    const t = Math.max(0, elapsedTime);

    let activeRegionParticles = 0;
    let waitingCount = 0;
    let fallingCount = 0;
    let settlingCount = 0;
    let landedCount = 0;
    let activeFlashCount = 0;
    let activeProgressSum = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const baseOpacity = p.opacity * opacityScale;

      if (!p.inActiveRegion) {
        p.currentX = p.targetX;
        p.currentY = p.targetY;
        p.prevX = p.targetX;
        p.prevY = p.targetY;
        p.velocityX = 0;
        p.velocityY = 0;
        p.progress = 1;
        p.renderOpacity = baseOpacity;
        p.landFlash = 0;
        p.state = 'landed';
        landedCount++;
        continue;
      }

      activeRegionParticles++;
      const k = p.kinematics;

      if (t <= p.startDelay) {
        resetParticleToSpawn(p);
        p.renderOpacity = baseOpacity;
        waitingCount++;
        continue;
      }

      const u = (t - p.startDelay) * k.timeScale;
      const landLocalTime = k.rawFallDuration;

      if (u + 1e-6 >= landLocalTime) {
        const timeSinceLand = Math.max(0, (u - landLocalTime) / k.timeScale);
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
        p.renderOpacity = baseOpacity;
        p.state = 'landed';
        p.landFlash = flash;

        if (flash > 0) activeFlashCount++;
        landedCount++;
        activeProgressSum += 1;
        continue;
      }

      p.prevX = p.currentX;
      p.prevY = p.currentY;
      p.landFlash = 0;

      const tau = clamp01(u / landLocalTime);
      const spanY = Math.max(1, p.targetY - p.initialY);

      if (motionStyle === 'fade') {
        const eased = easeOutCubic(tau);
        const drop = (14 + p.spawnOffset * 0.04) * (1 - eased);
        p.state = tau > 0.7 ? 'settling' : 'falling';
        if (p.state === 'falling') fallingCount++;
        else settlingCount++;

        p.currentX = p.targetX;
        p.currentY = p.targetY - drop;
        p.velocityX = 0;
        p.velocityY = 40 * (1 - tau);
        p.progress = tau;
        p.renderOpacity = baseOpacity * eased;
        activeProgressSum += p.progress;
        continue;
      }

      if (motionStyle === 'explosive') {
        const inv = Math.pow(1 - tau, 2.6);
        p.state = tau > 0.72 ? 'settling' : 'falling';
        if (p.state === 'falling') fallingCount++;
        else settlingCount++;

        p.currentX = p.targetX + p.explosionOffsetX * inv;
        p.currentY = p.targetY + p.explosionOffsetY * inv;
        p.velocityX = -p.explosionOffsetX * 2.6 * (1 - tau);
        p.velocityY = -p.explosionOffsetY * 2.6 * (1 - tau);
        p.progress = clamp01(1 - inv);
        p.renderOpacity = baseOpacity * easeOutCubic(Math.min(1, tau * 2.4));
        activeProgressSum += p.progress;
        continue;
      }

      if (motionStyle === 'swarm') {
        const inv = Math.pow(1 - tau, 2.2);
        const weave = Math.sin(tau * Math.PI * 2.5 + p.swayPhase) * 16 * (1 - tau);
        p.state = tau > 0.74 ? 'settling' : 'falling';
        if (p.state === 'falling') fallingCount++;
        else settlingCount++;

        p.currentX = p.targetX + p.explosionOffsetX * 0.45 * inv + weave;
        p.currentY =
          p.targetY +
          (p.initialY - p.targetY) * inv +
          Math.cos(tau * Math.PI * 2 + p.swayPhase) * 10 * (1 - tau);
        p.velocityX = 0;
        p.velocityY = 300 * (1 - tau);
        p.progress = clamp01(1 - inv);
        p.renderOpacity = baseOpacity;
        activeProgressSum += p.progress;
        continue;
      }

      // Gravity, Spiral, and Wind share vertical gravity-then-cubic-settle kinematics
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

      const converge = Math.pow(1 - tau, 2.2);
      const swayAmp = enableSway
        ? Math.min(10, config.horizontalDrift * 0.28) *
          Math.pow(1 - tau, 1.8) *
          Math.sin(tau * Math.PI)
        : 0;
      const swayX = Math.sin(u * 4.2 + p.swayPhase) * swayAmp;

      let extraX = 0;
      let extraY = 0;
      if (motionStyle === 'spiral') {
        const radius =
          Math.min(54, 16 + config.horizontalDrift * 0.8) *
          Math.pow(1 - tau, 1.65);
        const angle = p.swayPhase + tau * Math.PI * 3.5;
        extraX = Math.cos(angle) * radius;
        extraY = Math.sin(angle) * radius * 0.28;
      } else if (motionStyle === 'wind') {
        extraX =
          config.windStrength * Math.sin(tau * Math.PI) * (1 - tau * 0.45);
      }

      p.currentY = Math.min(p.targetY, p.initialY + distY + extraY);
      p.currentX = p.targetX + p.driftOffset * converge + swayX + extraX;
      p.velocityY = velY * k.timeScale;
      p.velocityX = 0;
      p.progress = clamp01(distY / spanY);
      p.renderOpacity = baseOpacity;
      activeProgressSum += p.progress;
    }

    const activeLanded = landedCount - (particles.length - activeRegionParticles);
    return {
      activeRegionParticles,
      waitingCount,
      fallingCount,
      settlingCount,
      landedCount,
      activeFlashCount,
      averageProgress:
        activeRegionParticles > 0
          ? activeProgressSum / activeRegionParticles
          : 1,
      allLanded:
        activeRegionParticles > 0
          ? activeLanded === activeRegionParticles
          : true,
      allWaiting:
        activeRegionParticles > 0
          ? waitingCount === activeRegionParticles
          : true,
    };
  }

  public snapAll(
    particles: Particle[],
    opacityScale = 1
  ): PhysicsStepStats {
    let activeRegionParticles = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.inActiveRegion) activeRegionParticles++;
      snapParticleToTarget(p, false);
      p.renderOpacity = p.opacity * opacityScale;
    }
    const total = particles.length;
    return {
      activeRegionParticles,
      waitingCount: 0,
      fallingCount: 0,
      settlingCount: 0,
      landedCount: total,
      activeFlashCount: 0,
      averageProgress: 1,
      allLanded: true,
      allWaiting: activeRegionParticles === 0,
    };
  }
}
