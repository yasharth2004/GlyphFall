import { describe, expect, it } from 'vitest';
import { DEFAULT_ANIMATION_CONFIG } from '../types/animation';
import {
  ConfigValidationError,
  decodeConfigFromUrl,
  encodeConfigToShareUrl,
  exportConfigToJson,
  importConfigFromJson,
  sanitizeAnimationConfig,
} from './configSerializer';
import {
  createCustomPreset,
  loadCustomPresets,
  saveCustomPresets,
} from './presetStorage';

describe('configSerializer & presetStorage', () => {
  it('exports and imports configuration JSON cleanly and validates malformed inputs', () => {
    const custom = {
      ...DEFAULT_ANIMATION_CONFIG,
      motionStyle: 'spiral' as const,
      pattern: 'center-outward' as const,
      region: 'center' as const,
      gravity: 2200,
      windStrength: -80,
      totalDuration: 6.5,
      includeInvisibleCharacters: true,
      effects: {
        motionTrails: false,
        velocityOpacity: true,
        landingHighlights: false,
        preFallDrift: true,
      },
      appearance: {
        ...DEFAULT_ANIMATION_CONFIG.appearance,
        sizeScale: 1.2,
        spacingScale: 1.1,
        characterGlow: true,
      },
      background: {
        style: 'gradient' as const,
        ambientParticles: true,
        arrivalGlow: true,
      },
    };

    const json = exportConfigToJson(custom, true);
    const imported = importConfigFromJson(json);

    expect(imported.config).toEqual(custom);
    expect(imported.transparentPngDefault).toBe(true);

    // Verify v1 backward compatibility (missing motionStyle, region, appearance, background)
    const v1Json = JSON.stringify({
      version: 1,
      config: {
        pattern: 'wave',
        gravity: 1600,
        totalDuration: 4.5,
      },
    });
    const v1Imported = importConfigFromJson(v1Json);
    expect(v1Imported.config.pattern).toBe('wave');
    expect(v1Imported.config.motionStyle).toBe('gravity');
    expect(v1Imported.config.region).toBe('all');
    expect(v1Imported.config.appearance.sizeScale).toBe(1.0);

    expect(() => importConfigFromJson('')).toThrow(ConfigValidationError);
    expect(() => importConfigFromJson('{bad json')).toThrow(ConfigValidationError);
    expect(() => importConfigFromJson('{"unrelated": 123}')).toThrow(
      ConfigValidationError
    );

    const clamped = sanitizeAnimationConfig({
      pattern: 'unknown-pattern',
      gravity: 999999,
      minFallSpeed: 500,
      maxFallSpeed: 100,
    });
    expect(clamped.pattern).toBe(DEFAULT_ANIMATION_CONFIG.pattern);
    expect(clamped.gravity).toBe(4000);
    expect(clamped.maxFallSpeed).toBeGreaterThanOrEqual(clamped.minFallSpeed);
  });

  it('roundtrips compact animation configuration through shareable URLs', () => {
    const custom = {
      ...DEFAULT_ANIMATION_CONFIG,
      pattern: 'wave' as const,
      speed: 1.5,
      horizontalDrift: 42,
      effects: {
        motionTrails: true,
        velocityOpacity: false,
        landingHighlights: true,
        preFallDrift: false,
      },
    };

    const urlStr = encodeConfigToShareUrl(custom, 'http://localhost:5173/');
    expect(urlStr.length).toBeLessThan(650);

    const parsedUrl = new URL(urlStr);
    const decoded = decodeConfigFromUrl(parsedUrl.search);
    expect(decoded).toEqual(custom);

    expect(decodeConfigFromUrl('?cfg=invalid_base64!!!')).toBeNull();
  });

  it('persists, loads, and removes custom presets in localStorage', () => {
    window.localStorage.clear();
    expect(loadCustomPresets()).toEqual([]);

    const preset = createCustomPreset('My Custom Rain', DEFAULT_ANIMATION_CONFIG);
    saveCustomPresets([preset]);

    const loaded = loadCustomPresets();
    expect(loaded.length).toBe(1);
    expect(loaded[0].label).toBe('My Custom Rain');
    expect(loaded[0].config).toEqual(DEFAULT_ANIMATION_CONFIG);

    saveCustomPresets([]);
    expect(loadCustomPresets()).toEqual([]);
  });
});
