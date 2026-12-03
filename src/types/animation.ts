export type PlaybackState =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'reversing'
  | 'completed';

export type MotionStyle =
  | 'gravity'
  | 'spiral'
  | 'wind'
  | 'swarm'
  | 'explosive'
  | 'fade';

export interface MotionStyleOption {
  id: MotionStyle;
  label: string;
  description: string;
}

export const MOTION_STYLE_OPTIONS: MotionStyleOption[] = [
  {
    id: 'gravity',
    label: 'Gravity Fall',
    description: 'Classic vertical acceleration with smooth deceleration onto targets.',
  },
  {
    id: 'spiral',
    label: 'Spiral Fall',
    description: 'Subtle helical spiral trajectory converging smoothly to final coordinates.',
  },
  {
    id: 'wind',
    label: 'Wind Effect',
    description: 'Horizontal wind drift during descent before locking into place.',
  },
  {
    id: 'swarm',
    label: 'Swarm Formation',
    description: 'Multi-directional curved trajectories weaving toward exact destinations.',
  },
  {
    id: 'explosive',
    label: 'Explosive Reconstruction',
    description: 'Characters emerge from outer radial dispersion and assemble inward.',
  },
  {
    id: 'fade',
    label: 'Smooth Fade',
    description: 'Gentle alpha emergence with a restrained downward settle at destination.',
  },
];

export type SpawnPattern =
  | 'natural-rain'
  | 'wave'
  | 'left-to-right'
  | 'right-to-left'
  | 'top-to-bottom'
  | 'bottom-to-top'
  | 'diagonal-wave'
  | 'circular-wave'
  | 'center-outward'
  | 'outside-inward'
  | 'randomized';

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
    id: 'left-to-right',
    label: 'Left to Right',
    description: 'Column-ordered sweep progressing smoothly from left edge to right.',
  },
  {
    id: 'right-to-left',
    label: 'Right to Left',
    description: 'Column-ordered sweep progressing smoothly from right edge to left.',
  },
  {
    id: 'top-to-bottom',
    label: 'Top to Bottom',
    description: 'Progressive row-by-row cascade from top edge to bottom.',
  },
  {
    id: 'bottom-to-top',
    label: 'Bottom to Top',
    description: 'Progressive cascade assembling upward from the bottom row.',
  },
  {
    id: 'diagonal-wave',
    label: 'Diagonal Wave',
    description: 'Diagonal wavefront sweeping from top-left to bottom-right.',
  },
  {
    id: 'circular-wave',
    label: 'Circular Wave',
    description: 'Concentric ripple rings expanding outward from the focal center.',
  },
  {
    id: 'center-outward',
    label: 'Center Outward',
    description: 'Particles near the focal center land first, expanding outward.',
  },
  {
    id: 'outside-inward',
    label: 'Outside Inward',
    description: 'Perimeter characters assemble first, closing inward to the center.',
  },
  {
    id: 'randomized',
    label: 'Random Scatter',
    description: 'Visually balanced randomized sequence across the full grid.',
  },
];

export type AnimationRegion =
  | 'all'
  | 'upper'
  | 'lower'
  | 'left'
  | 'right'
  | 'center';

export interface RegionOption {
  id: AnimationRegion;
  label: string;
}

export const REGION_OPTIONS: RegionOption[] = [
  { id: 'all', label: 'Entire Composition' },
  { id: 'upper', label: 'Upper Region' },
  { id: 'lower', label: 'Lower Region' },
  { id: 'left', label: 'Left Region' },
  { id: 'right', label: 'Right Region' },
  { id: 'center', label: 'Center Region' },
];

export type FontFamilyChoice =
  | 'source'
  | 'monospace'
  | '"JetBrains Mono", ui-monospace, monospace'
  | '"Fira Code", ui-monospace, monospace'
  | '"Courier New", Courier, monospace';

export const FONT_FAMILY_OPTIONS: { id: FontFamilyChoice; label: string }[] = [
  { id: 'source', label: 'Original Source Font' },
  { id: 'monospace', label: 'System Monospace' },
  { id: '"JetBrains Mono", ui-monospace, monospace', label: 'JetBrains Mono' },
  { id: '"Fira Code", ui-monospace, monospace', label: 'Fira Code' },
  { id: '"Courier New", Courier, monospace', label: 'Courier New' },
];

export interface AppearanceConfig {
  sizeScale: number;
  spacingScale: number;
  fontFamily: FontFamilyChoice;
  backgroundColor: string; // 'source' or hex color like '#000000'
  opacityScale: number;
  characterGlow: boolean;
}

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  sizeScale: 1.0,
  spacingScale: 1.0,
  fontFamily: 'source',
  backgroundColor: 'source',
  opacityScale: 1.0,
  characterGlow: false,
};

export type BackgroundStyle = 'solid' | 'gradient' | 'fade-in';

export interface BackgroundConfig {
  style: BackgroundStyle;
  ambientParticles: boolean;
  arrivalGlow: boolean;
}

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  style: 'solid',
  ambientParticles: false,
  arrivalGlow: false,
};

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
  motionStyle: MotionStyle;
  pattern: SpawnPattern;
  region: AnimationRegion;
  gravity: number;
  minFallSpeed: number;
  maxFallSpeed: number;
  spawnHeight: number;
  horizontalDrift: number;
  windStrength: number;
  staggerDelay: number;
  totalDuration: number;
  speed: number;
  includeInvisibleCharacters: boolean;
  effects: VisualEffectsConfig;
  appearance: AppearanceConfig;
  background: BackgroundConfig;
}

export const DEFAULT_ANIMATION_CONFIG: AnimationConfig = {
  motionStyle: 'gravity',
  pattern: 'natural-rain',
  region: 'all',
  gravity: 1750,
  minFallSpeed: 120,
  maxFallSpeed: 1450,
  spawnHeight: 240,
  horizontalDrift: 26,
  windStrength: 45,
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
  appearance: { ...DEFAULT_APPEARANCE_CONFIG },
  background: { ...DEFAULT_BACKGROUND_CONFIG },
};

export interface EngineSnapshot {
  playbackState: PlaybackState;
  stageLabel: AnimationStageLabel;
  elapsedTime: number;
  totalTimelineDuration: number;
  progress: number;
  totalParticles: number;
  activeRegionParticles: number;
  waitingCount: number;
  fallingCount: number;
  settlingCount: number;
  landedCount: number;
}

export interface InspectedCharacterInfo {
  char: string;
  row: number;
  col: number;
  color: string;
  targetX: number;
  targetY: number;
  state: string;
  inActiveRegion: boolean;
}

export interface AnimationPreset {
  id: string;
  label: string;
  isBuiltin?: boolean;
  config: AnimationConfig;
}

function makePresetConfig(
  overrides: Partial<Omit<AnimationConfig, 'effects' | 'appearance' | 'background'>> & {
    effects?: Partial<VisualEffectsConfig>;
    appearance?: Partial<AppearanceConfig>;
    background?: Partial<BackgroundConfig>;
  }
): AnimationConfig {
  return {
    ...DEFAULT_ANIMATION_CONFIG,
    ...overrides,
    effects: {
      ...DEFAULT_ANIMATION_CONFIG.effects,
      ...overrides.effects,
    },
    appearance: {
      ...DEFAULT_ANIMATION_CONFIG.appearance,
      ...overrides.appearance,
    },
    background: {
      ...DEFAULT_ANIMATION_CONFIG.background,
      ...overrides.background,
    },
  };
}

export const ANIMATION_PRESETS: AnimationPreset[] = [
  {
    id: 'cinematic',
    label: 'Cinematic',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'gravity',
      pattern: 'natural-rain',
      gravity: 1350,
      minFallSpeed: 95,
      maxFallSpeed: 1200,
      spawnHeight: 280,
      staggerDelay: 2.8,
      totalDuration: 6.5,
      background: { style: 'gradient', ambientParticles: true, arrivalGlow: true },
    }),
  },
  {
    id: 'rain',
    label: 'Rain',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'gravity',
      pattern: 'natural-rain',
    }),
  },
  {
    id: 'wave',
    label: 'Wave',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'wind',
      pattern: 'wave',
      windStrength: 40,
      gravity: 1500,
      totalDuration: 5.5,
      staggerDelay: 2.6,
    }),
  },
  {
    id: 'center-out',
    label: 'Center Out',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'explosive',
      pattern: 'center-outward',
      gravity: 1550,
      totalDuration: 5.2,
      staggerDelay: 2.4,
    }),
  },
  {
    id: 'spiral-vortex',
    label: 'Spiral Vortex',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'spiral',
      pattern: 'circular-wave',
      gravity: 1450,
      horizontalDrift: 34,
      totalDuration: 5.5,
      staggerDelay: 2.5,
    }),
  },
  {
    id: 'rapid',
    label: 'Rapid',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'gravity',
      pattern: 'top-to-bottom',
      gravity: 3400,
      minFallSpeed: 280,
      maxFallSpeed: 2600,
      spawnHeight: 160,
      horizontalDrift: 10,
      staggerDelay: 1.1,
      totalDuration: 2.4,
      speed: 1.35,
      effects: { landingHighlights: false, preFallDrift: false },
    }),
  },
  {
    id: 'minimal',
    label: 'Minimal',
    isBuiltin: true,
    config: makePresetConfig({
      motionStyle: 'fade',
      pattern: 'randomized',
      horizontalDrift: 0,
      totalDuration: 4.5,
      effects: {
        motionTrails: false,
        velocityOpacity: false,
        landingHighlights: false,
        preFallDrift: false,
      },
    }),
  },
];
