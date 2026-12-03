export type PlaybackState =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'reversing'
  | 'completed';

export type SpawnPattern =
  | 'natural-rain'
  | 'wave'
  | 'center-outward'
  | 'randomized'
  | 'top-to-bottom';

export interface SpawnPatternOption {
  id: SpawnPattern;
  label: string;
  description: string;
}

export const SPAWN_PATTERN_OPTIONS: SpawnPatternOption[] = [
  {
    id: 'natural-rain',
    label: 'Natural Rain',
    description: 'Independent heights, speeds, and organic timing across the canvas.',
  },
  {
    id: 'wave',
    label: 'Wave Reconstruction',
    description: 'Successive horizontal sweeping waves reveal the composition.',
  },
  {
    id: 'center-outward',
    label: 'Center Outward',
    description: 'Particles near the focal center descend first, expanding outward.',
  },
  {
    id: 'randomized',
    label: 'Randomized',
    description: 'Visually balanced randomized sequence across the full grid.',
  },
  {
    id: 'top-to-bottom',
    label: 'Top to Bottom',
    description: 'Progressive row-by-row cascade from top edge to bottom.',
  },
];

export interface VisualEffectsConfig {
  motionTrails: boolean;
  velocityOpacity: boolean;
  landingHighlights: boolean;
  preFallDrift: boolean;
}

export type AnimationStageLabel =
  | 'Empty canvas'
  | 'Initial reconstruction'
  | 'Image becoming recognizable'
  | 'Most characters settled'
  | 'Complete image'
  | 'Reversing'
  | 'Paused';

export interface AnimationConfig {
  pattern: SpawnPattern;
  gravity: number;
  minFallSpeed: number;
  maxFallSpeed: number;
  spawnHeight: number;
  horizontalDrift: number;
  staggerDelay: number;
  totalDuration: number;
  speed: number;
  includeInvisibleCharacters: boolean;
  effects: VisualEffectsConfig;
}

export const DEFAULT_ANIMATION_CONFIG: AnimationConfig = {
  pattern: 'natural-rain',
  gravity: 1750,
  minFallSpeed: 120,
  maxFallSpeed: 1450,
  spawnHeight: 240,
  horizontalDrift: 26,
  staggerDelay: 2.2,
  totalDuration: 5.0,
  speed: 1.0,
  includeInvisibleCharacters: false,
  effects: {
    motionTrails: true,
    velocityOpacity: true,
    landingHighlights: true,
    preFallDrift: true,
  },
};

export interface EngineSnapshot {
  playbackState: PlaybackState;
  stageLabel: AnimationStageLabel;
  elapsedTime: number;
  totalTimelineDuration: number;
  progress: number;
  totalParticles: number;
  waitingCount: number;
  fallingCount: number;
  settlingCount: number;
  landedCount: number;
}

export interface AnimationPreset {
  id: string;
  label: string;
  config: Partial<AnimationConfig>;
}

export const ANIMATION_PRESETS: AnimationPreset[] = [
  {
    id: 'cinematic-default',
    label: 'Cinematic Default',
    config: {
      pattern: 'natural-rain',
      gravity: 1750,
      minFallSpeed: 120,
      maxFallSpeed: 1450,
      spawnHeight: 240,
      horizontalDrift: 26,
      staggerDelay: 2.2,
      totalDuration: 5.0,
      speed: 1.0,
      effects: {
        motionTrails: true,
        velocityOpacity: true,
        landingHighlights: true,
        preFallDrift: true,
      },
    },
  },
  {
    id: 'gentle-drift',
    label: 'Gentle Drift',
    config: {
      pattern: 'wave',
      gravity: 900,
      minFallSpeed: 70,
      maxFallSpeed: 800,
      spawnHeight: 280,
      horizontalDrift: 48,
      staggerDelay: 3.2,
      totalDuration: 7.0,
      speed: 1.0,
      effects: {
        motionTrails: true,
        velocityOpacity: true,
        landingHighlights: true,
        preFallDrift: true,
      },
    },
  },
  {
    id: 'high-speed-cascade',
    label: 'Fast Cascade',
    config: {
      pattern: 'top-to-bottom',
      gravity: 3200,
      minFallSpeed: 240,
      maxFallSpeed: 2400,
      spawnHeight: 180,
      horizontalDrift: 12,
      staggerDelay: 1.4,
      totalDuration: 3.0,
      speed: 1.25,
      effects: {
        motionTrails: true,
        velocityOpacity: true,
        landingHighlights: true,
        preFallDrift: false,
      },
    },
  },
  {
    id: 'radial-bloom',
    label: 'Center Bloom',
    config: {
      pattern: 'center-outward',
      gravity: 1500,
      minFallSpeed: 100,
      maxFallSpeed: 1200,
      spawnHeight: 220,
      horizontalDrift: 20,
      staggerDelay: 2.4,
      totalDuration: 5.5,
      speed: 1.0,
      effects: {
        motionTrails: true,
        velocityOpacity: true,
        landingHighlights: true,
        preFallDrift: true,
      },
    },
  },
];
