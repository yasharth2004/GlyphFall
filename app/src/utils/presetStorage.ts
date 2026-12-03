import type { AnimationConfig, AnimationPreset } from '../types/animation';
import { sanitizeAnimationConfig } from './configSerializer';

const STORAGE_KEY = 'falling-typography:custom-presets:v1';

export function loadCustomPresets(): AnimationPreset[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid: AnimationPreset[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        item.label.trim().length > 0
      ) {
        try {
          valid.push({
            id: item.id,
            label: item.label.trim().slice(0, 40),
            isBuiltin: false,
            config: sanitizeAnimationConfig(item.config),
          });
        } catch {
          // Skip corrupted preset entries safely
        }
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: AnimationPreset[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    const customOnly = presets
      .filter((p) => !p.isBuiltin)
      .map((p) => ({
        id: p.id,
        label: p.label,
        config: p.config,
      }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully
  }
}

export function createCustomPreset(
  name: string,
  config: AnimationConfig
): AnimationPreset {
  const cleanName = name.trim().slice(0, 40) || 'Custom Preset';
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: cleanName,
    isBuiltin: false,
    config: {
      ...config,
      effects: { ...config.effects },
    },
  };
}
