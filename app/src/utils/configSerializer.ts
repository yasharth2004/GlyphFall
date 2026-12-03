import {
  DEFAULT_ANIMATION_CONFIG,
  DEFAULT_APPEARANCE_CONFIG,
  DEFAULT_BACKGROUND_CONFIG,
  FONT_FAMILY_OPTIONS,
  MOTION_STYLE_OPTIONS,
  REGION_OPTIONS,
  SPAWN_PATTERN_OPTIONS,
  type AnimationConfig,
  type AnimationRegion,
  type BackgroundStyle,
  type FontFamilyChoice,
  type MotionStyle,
  type SpawnPattern,
} from '../types/animation';

export interface ShareableConfigPayload {
  version: 1 | 2;
  config: AnimationConfig;
  rendering?: {
    transparentPngDefault?: boolean;
  };
}

const VALID_PATTERNS = new Set<SpawnPattern>(
  SPAWN_PATTERN_OPTIONS.map((opt) => opt.id)
);
const VALID_MOTIONS = new Set<MotionStyle>(
  MOTION_STYLE_OPTIONS.map((opt) => opt.id)
);
const VALID_REGIONS = new Set<AnimationRegion>(
  REGION_OPTIONS.map((opt) => opt.id)
);
const VALID_FONTS = new Set<FontFamilyChoice>(
  FONT_FAMILY_OPTIONS.map((opt) => opt.id)
);
const VALID_BG_STYLES = new Set<BackgroundStyle>(['solid', 'gradient', 'fade-in']);

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function asBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function sanitizeBackgroundColor(val: unknown): string {
  if (typeof val !== 'string') return 'source';
  const trimmed = val.trim();
  if (trimmed === 'source') return 'source';
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  return 'source';
}

export class ConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigValidationError';
  }
}

/**
 * Sanitizes v1 and v2 configuration objects into a valid Phase 7 AnimationConfig.
 */
export function sanitizeAnimationConfig(raw: unknown): AnimationConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ConfigValidationError('Configuration must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const motionStyle =
    typeof obj.motionStyle === 'string' &&
    VALID_MOTIONS.has(obj.motionStyle as MotionStyle)
      ? (obj.motionStyle as MotionStyle)
      : DEFAULT_ANIMATION_CONFIG.motionStyle;

  const pattern =
    typeof obj.pattern === 'string' && VALID_PATTERNS.has(obj.pattern as SpawnPattern)
      ? (obj.pattern as SpawnPattern)
      : DEFAULT_ANIMATION_CONFIG.pattern;

  const region =
    typeof obj.region === 'string' && VALID_REGIONS.has(obj.region as AnimationRegion)
      ? (obj.region as AnimationRegion)
      : DEFAULT_ANIMATION_CONFIG.region;

  const minFallSpeed = clampNum(
    obj.minFallSpeed,
    20,
    600,
    DEFAULT_ANIMATION_CONFIG.minFallSpeed
  );
  const maxFallSpeed = Math.max(
    minFallSpeed,
    clampNum(obj.maxFallSpeed, 300, 3500, DEFAULT_ANIMATION_CONFIG.maxFallSpeed)
  );

  const rawEffects =
    obj.effects && typeof obj.effects === 'object' && !Array.isArray(obj.effects)
      ? (obj.effects as Record<string, unknown>)
      : {};

  const rawApp =
    obj.appearance && typeof obj.appearance === 'object' && !Array.isArray(obj.appearance)
      ? (obj.appearance as Record<string, unknown>)
      : {};

  const rawBg =
    obj.background && typeof obj.background === 'object' && !Array.isArray(obj.background)
      ? (obj.background as Record<string, unknown>)
      : {};

  const fontFamily =
    typeof rawApp.fontFamily === 'string' &&
    VALID_FONTS.has(rawApp.fontFamily as FontFamilyChoice)
      ? (rawApp.fontFamily as FontFamilyChoice)
      : DEFAULT_APPEARANCE_CONFIG.fontFamily;

  const bgStyle =
    typeof rawBg.style === 'string' &&
    VALID_BG_STYLES.has(rawBg.style as BackgroundStyle)
      ? (rawBg.style as BackgroundStyle)
      : DEFAULT_BACKGROUND_CONFIG.style;

  return {
    motionStyle,
    pattern,
    region,
    gravity: clampNum(obj.gravity, 300, 4000, DEFAULT_ANIMATION_CONFIG.gravity),
    minFallSpeed,
    maxFallSpeed,
    spawnHeight: clampNum(
      obj.spawnHeight,
      40,
      800,
      DEFAULT_ANIMATION_CONFIG.spawnHeight
    ),
    horizontalDrift: clampNum(
      obj.horizontalDrift,
      0,
      120,
      DEFAULT_ANIMATION_CONFIG.horizontalDrift
    ),
    windStrength: clampNum(
      obj.windStrength,
      -160,
      160,
      DEFAULT_ANIMATION_CONFIG.windStrength
    ),
    staggerDelay: clampNum(
      obj.staggerDelay,
      0.1,
      6.0,
      DEFAULT_ANIMATION_CONFIG.staggerDelay
    ),
    totalDuration: clampNum(
      obj.totalDuration,
      1.5,
      15.0,
      DEFAULT_ANIMATION_CONFIG.totalDuration
    ),
    speed: clampNum(obj.speed, 0.25, 3.0, DEFAULT_ANIMATION_CONFIG.speed),
    includeInvisibleCharacters: asBool(
      obj.includeInvisibleCharacters,
      DEFAULT_ANIMATION_CONFIG.includeInvisibleCharacters
    ),
    effects: {
      motionTrails: asBool(
        rawEffects.motionTrails,
        DEFAULT_ANIMATION_CONFIG.effects.motionTrails
      ),
      velocityOpacity: asBool(
        rawEffects.velocityOpacity,
        DEFAULT_ANIMATION_CONFIG.effects.velocityOpacity
      ),
      landingHighlights: asBool(
        rawEffects.landingHighlights,
        DEFAULT_ANIMATION_CONFIG.effects.landingHighlights
      ),
      preFallDrift: asBool(
        rawEffects.preFallDrift,
        DEFAULT_ANIMATION_CONFIG.effects.preFallDrift
      ),
    },
    appearance: {
      sizeScale: clampNum(rawApp.sizeScale, 0.6, 1.6, DEFAULT_APPEARANCE_CONFIG.sizeScale),
      spacingScale: clampNum(
        rawApp.spacingScale,
        0.8,
        1.5,
        DEFAULT_APPEARANCE_CONFIG.spacingScale
      ),
      fontFamily,
      backgroundColor: sanitizeBackgroundColor(rawApp.backgroundColor),
      opacityScale: clampNum(
        rawApp.opacityScale,
        0.2,
        1.0,
        DEFAULT_APPEARANCE_CONFIG.opacityScale
      ),
      characterGlow: asBool(
        rawApp.characterGlow,
        DEFAULT_APPEARANCE_CONFIG.characterGlow
      ),
    },
    background: {
      style: bgStyle,
      ambientParticles: asBool(
        rawBg.ambientParticles,
        DEFAULT_BACKGROUND_CONFIG.ambientParticles
      ),
      arrivalGlow: asBool(
        rawBg.arrivalGlow,
        DEFAULT_BACKGROUND_CONFIG.arrivalGlow
      ),
    },
  };
}

export function exportConfigToJson(
  config: AnimationConfig,
  transparentPngDefault = false
): string {
  const payload: ShareableConfigPayload = {
    version: 2,
    config,
    rendering: {
      transparentPngDefault,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function importConfigFromJson(jsonText: string): {
  config: AnimationConfig;
  transparentPngDefault: boolean;
} {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    throw new ConfigValidationError('Imported JSON is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new ConfigValidationError('Invalid JSON syntax.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ConfigValidationError('Configuration file must contain a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  const configSource =
    record.config && typeof record.config === 'object' ? record.config : record;

  const recognizedKeys = [
    'motionStyle',
    'pattern',
    'region',
    'gravity',
    'minFallSpeed',
    'maxFallSpeed',
    'spawnHeight',
    'horizontalDrift',
    'windStrength',
    'staggerDelay',
    'totalDuration',
    'speed',
    'effects',
    'appearance',
    'background',
    'includeInvisibleCharacters',
  ];
  const srcObj = configSource as Record<string, unknown>;
  const hasKnownKey = recognizedKeys.some((k) => k in srcObj);
  if (!hasKnownKey) {
    throw new ConfigValidationError(
      'JSON does not contain valid Falling Typography configuration fields.'
    );
  }

  const config = sanitizeAnimationConfig(configSource);
  const rendering =
    record.rendering && typeof record.rendering === 'object'
      ? (record.rendering as Record<string, unknown>)
      : {};
  const transparentPngDefault = Boolean(rendering.transparentPngDefault);

  return { config, transparentPngDefault };
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeConfigToShareUrl(
  config: AnimationConfig,
  baseUrl: string
): string {
  const compact = {
    v: 2,
    m: config.motionStyle,
    p: config.pattern,
    r: config.region,
    g: config.gravity,
    v0: config.minFallSpeed,
    v1: config.maxFallSpeed,
    sh: config.spawnHeight,
    hd: config.horizontalDrift,
    ws: config.windStrength,
    sd: config.staggerDelay,
    td: config.totalDuration,
    sp: config.speed,
    inv: config.includeInvisibleCharacters ? 1 : 0,
    fx: [
      config.effects.motionTrails ? 1 : 0,
      config.effects.velocityOpacity ? 1 : 0,
      config.effects.landingHighlights ? 1 : 0,
      config.effects.preFallDrift ? 1 : 0,
    ],
    ap: config.appearance,
    bg: config.background,
  };

  const encoded = toBase64Url(JSON.stringify(compact));
  const url = new URL(baseUrl);
  url.searchParams.set('cfg', encoded);
  return url.toString();
}

export function decodeConfigFromUrl(searchOrHash: string): AnimationConfig | null {
  try {
    const query =
      searchOrHash.startsWith('?') || searchOrHash.startsWith('#')
        ? searchOrHash.slice(1)
        : searchOrHash;
    const params = new URLSearchParams(query);
    const encoded = params.get('cfg');
    if (!encoded) return null;

    const raw = JSON.parse(fromBase64Url(encoded)) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') return null;

    if ('p' in raw || 'g' in raw || 'm' in raw) {
      const fx = Array.isArray(raw.fx) ? raw.fx : [];
      return sanitizeAnimationConfig({
        motionStyle: raw.m,
        pattern: raw.p,
        region: raw.r,
        gravity: raw.g,
        minFallSpeed: raw.v0,
        maxFallSpeed: raw.v1,
        spawnHeight: raw.sh,
        horizontalDrift: raw.hd,
        windStrength: raw.ws,
        staggerDelay: raw.sd,
        totalDuration: raw.td,
        speed: raw.sp,
        includeInvisibleCharacters: Boolean(raw.inv),
        effects: {
          motionTrails: fx[0] !== undefined ? Boolean(fx[0]) : undefined,
          velocityOpacity: fx[1] !== undefined ? Boolean(fx[1]) : undefined,
          landingHighlights: fx[2] !== undefined ? Boolean(fx[2]) : undefined,
          preFallDrift: fx[3] !== undefined ? Boolean(fx[3]) : undefined,
        },
        appearance: raw.ap,
        background: raw.bg,
      });
    }

    return sanitizeAnimationConfig(raw);
  } catch {
    return null;
  }
}
