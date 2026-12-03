import { useState } from 'react';
import {
  FONT_FAMILY_OPTIONS,
  MOTION_STYLE_OPTIONS,
  REGION_OPTIONS,
  SPAWN_PATTERN_OPTIONS,
  type AnimationConfig,
  type AnimationPreset,
  type AnimationRegion,
  type BackgroundStyle,
  type FontFamilyChoice,
  type MotionStyle,
  type SpawnPattern,
  type VisualEffectsConfig,
} from '../types/animation';

export interface SettingsPanelProps {
  isOpen: boolean;
  config: AnimationConfig;
  presets: AnimationPreset[];
  activePresetId: string;
  onApplyPreset: (presetId: string) => void;
  onSaveCustomPreset: (name: string) => void;
  onRenameCustomPreset: (id: string, name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onRestoreBuiltins: () => void;
  onResetAppearance: () => void;
  onUpdateConfig: (partial: Partial<AnimationConfig>) => void;
  onResetDefaults: () => void;
}

type NumericConfigKey =
  | 'gravity'
  | 'minFallSpeed'
  | 'maxFallSpeed'
  | 'spawnHeight'
  | 'horizontalDrift'
  | 'windStrength'
  | 'totalDuration'
  | 'speed';

interface SliderField {
  key: NumericConfigKey;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

const MOTION_SLIDERS: SliderField[] = [
  { key: 'gravity', label: 'Gravity strength', min: 300, max: 4000, step: 50, unit: 'px/s²' },
  { key: 'minFallSpeed', label: 'Min falling speed', min: 20, max: 600, step: 10, unit: 'px/s' },
  { key: 'maxFallSpeed', label: 'Max falling speed', min: 300, max: 3500, step: 50, unit: 'px/s' },
  { key: 'spawnHeight', label: 'Spawn distance', min: 40, max: 800, step: 20, unit: 'px' },
  { key: 'horizontalDrift', label: 'Horizontal drift', min: 0, max: 120, step: 2, unit: 'px' },
  { key: 'windStrength', label: 'Wind strength', min: -160, max: 160, step: 5, unit: 'px' },
  { key: 'totalDuration', label: 'Total duration', min: 1.5, max: 15.0, step: 0.5, unit: 's' },
  { key: 'speed', label: 'Animation speed', min: 0.25, max: 3.0, step: 0.05, unit: '×' },
];

const EFFECT_TOGGLES: { key: keyof VisualEffectsConfig; label: string }[] = [
  { key: 'motionTrails', label: 'Subtle motion trails' },
  { key: 'velocityOpacity', label: 'Velocity-based opacity' },
  { key: 'landingHighlights', label: 'Landing highlights' },
  { key: 'preFallDrift', label: 'Organic descent sway' },
];

export function SettingsPanel({
  isOpen,
  config,
  presets,
  activePresetId,
  onApplyPreset,
  onSaveCustomPreset,
  onRenameCustomPreset,
  onDeleteCustomPreset,
  onRestoreBuiltins,
  onResetAppearance,
  onUpdateConfig,
  onResetDefaults,
}: SettingsPanelProps) {
  const [newPresetName, setNewPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  if (!isOpen) return null;

  const builtinPresets = presets.filter((p) => p.isBuiltin);
  const customPresets = presets.filter((p) => !p.isBuiltin);
  const activeMotionMeta = MOTION_STYLE_OPTIONS.find(
    (m) => m.id === config.motionStyle
  );
  const activePatternMeta = SPAWN_PATTERN_OPTIONS.find(
    (opt) => opt.id === config.pattern
  );

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    onSaveCustomPreset(newPresetName);
    setNewPresetName('');
  };

  return (
    <aside className="settings-drawer" aria-label="Animation studio settings">
      <div className="settings-header">
        <h2 className="settings-title">Studio Controls</h2>
        <button
          type="button"
          className="settings-reset-btn"
          onClick={onResetDefaults}
        >
          Reset All
        </button>
      </div>

      {/* 1. Motion */}
      <details className="studio-section" open>
        <summary className="studio-summary">Motion</summary>
        <div className="studio-section-body">
          <label className="settings-select">
            <span>Motion style</span>
            <select
              value={config.motionStyle}
              onChange={(e) =>
                onUpdateConfig({ motionStyle: e.target.value as MotionStyle })
              }
            >
              {MOTION_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          {activeMotionMeta && (
            <p className="settings-note">{activeMotionMeta.description}</p>
          )}

          <div className="settings-sliders">
            {MOTION_SLIDERS.map((field) => {
              const val = config[field.key];
              return (
                <label key={field.key} className="settings-slider">
                  <div className="settings-slider-top">
                    <span>{field.label}</span>
                    <strong>
                      {Number.isInteger(field.step) ? val : val.toFixed(2)}{' '}
                      {field.unit}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={val}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      if (field.key === 'minFallSpeed' && num > config.maxFallSpeed) {
                        onUpdateConfig({ minFallSpeed: num, maxFallSpeed: num });
                      } else if (
                        field.key === 'maxFallSpeed' &&
                        num < config.minFallSpeed
                      ) {
                        onUpdateConfig({ maxFallSpeed: num, minFallSpeed: num });
                      } else {
                        onUpdateConfig({ [field.key]: num });
                      }
                    }}
                  />
                </label>
              );
            })}
          </div>

          {EFFECT_TOGGLES.map((item) => (
            <label key={item.key} className="settings-toggle">
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={config.effects[item.key]}
                onChange={(e) =>
                  onUpdateConfig({
                    effects: {
                      ...config.effects,
                      [item.key]: e.target.checked,
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      </details>

      {/* 2. Reconstruction Pattern */}
      <details className="studio-section">
        <summary className="studio-summary">Reconstruction Pattern</summary>
        <div className="studio-section-body">
          <label className="settings-select">
            <span>Pattern</span>
            <select
              value={config.pattern}
              onChange={(e) =>
                onUpdateConfig({ pattern: e.target.value as SpawnPattern })
              }
            >
              {SPAWN_PATTERN_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          {activePatternMeta && (
            <p className="settings-note">{activePatternMeta.description}</p>
          )}

          <label className="settings-slider">
            <div className="settings-slider-top">
              <span>Stagger delay</span>
              <strong>{config.staggerDelay.toFixed(1)} s</strong>
            </div>
            <input
              type="range"
              min={0.1}
              max={6.0}
              step={0.1}
              value={config.staggerDelay}
              onChange={(e) =>
                onUpdateConfig({ staggerDelay: Number(e.target.value) })
              }
            />
          </label>
        </div>
      </details>

      {/* 3. Appearance */}
      <details className="studio-section">
        <summary className="studio-summary">Appearance</summary>
        <div className="studio-section-body">
          <label className="settings-select">
            <span>Font family</span>
            <select
              value={config.appearance.fontFamily}
              onChange={(e) =>
                onUpdateConfig({
                  appearance: {
                    ...config.appearance,
                    fontFamily: e.target.value as FontFamilyChoice,
                  },
                })
              }
            >
              {FONT_FAMILY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="settings-slider">
            <div className="settings-slider-top">
              <span>Character size</span>
              <strong>{config.appearance.sizeScale.toFixed(2)}×</strong>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={config.appearance.sizeScale}
              onChange={(e) =>
                onUpdateConfig({
                  appearance: {
                    ...config.appearance,
                    sizeScale: Number(e.target.value),
                  },
                })
              }
            />
          </label>

          <label className="settings-slider">
            <div className="settings-slider-top">
              <span>Character spacing</span>
              <strong>{config.appearance.spacingScale.toFixed(2)}×</strong>
            </div>
            <input
              type="range"
              min={0.8}
              max={1.5}
              step={0.05}
              value={config.appearance.spacingScale}
              onChange={(e) =>
                onUpdateConfig({
                  appearance: {
                    ...config.appearance,
                    spacingScale: Number(e.target.value),
                  },
                })
              }
            />
          </label>

          <label className="settings-slider">
            <div className="settings-slider-top">
              <span>Character opacity</span>
              <strong>{Math.round(config.appearance.opacityScale * 100)}%</strong>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.0}
              step={0.05}
              value={config.appearance.opacityScale}
              onChange={(e) =>
                onUpdateConfig({
                  appearance: {
                    ...config.appearance,
                    opacityScale: Number(e.target.value),
                  },
                })
              }
            />
          </label>

          <label className="settings-select">
            <span>Background color</span>
            <div className="bg-color-row">
              <input
                type="color"
                aria-label="Custom background color"
                value={
                  config.appearance.backgroundColor === 'source'
                    ? '#000000'
                    : config.appearance.backgroundColor
                }
                onChange={(e) =>
                  onUpdateConfig({
                    appearance: {
                      ...config.appearance,
                      backgroundColor: e.target.value,
                    },
                  })
                }
              />
              <button
                type="button"
                className="settings-reset-btn"
                onClick={() =>
                  onUpdateConfig({
                    appearance: {
                      ...config.appearance,
                      backgroundColor: 'source',
                    },
                  })
                }
              >
                Source
              </button>
            </div>
          </label>

          <label className="settings-toggle">
            <span>Subtle character glow</span>
            <input
              type="checkbox"
              checked={config.appearance.characterGlow}
              onChange={(e) =>
                onUpdateConfig({
                  appearance: {
                    ...config.appearance,
                    characterGlow: e.target.checked,
                  },
                })
              }
            />
          </label>

          <label className="settings-toggle">
            <span>Animate invisible characters</span>
            <input
              type="checkbox"
              checked={config.includeInvisibleCharacters}
              onChange={(e) =>
                onUpdateConfig({
                  includeInvisibleCharacters: e.target.checked,
                })
              }
            />
          </label>

          <button
            type="button"
            className="hud-btn"
            onClick={onResetAppearance}
          >
            Reset to Original Appearance
          </button>
        </div>
      </details>

      {/* 4. Region Selection */}
      <details className="studio-section">
        <summary className="studio-summary">Region Selection</summary>
        <div className="studio-section-body">
          <label className="settings-select">
            <span>Active region</span>
            <select
              value={config.region}
              onChange={(e) =>
                onUpdateConfig({ region: e.target.value as AnimationRegion })
              }
            >
              {REGION_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <p className="settings-note">
            Only characters inside the selected region animate; unselected
            characters stay fixed at their exact destinations.
          </p>
        </div>
      </details>

      {/* 5. Background */}
      <details className="studio-section">
        <summary className="studio-summary">Background &amp; Atmosphere</summary>
        <div className="studio-section-body">
          <label className="settings-select">
            <span>Atmosphere</span>
            <select
              value={config.background.style}
              onChange={(e) =>
                onUpdateConfig({
                  background: {
                    ...config.background,
                    style: e.target.value as BackgroundStyle,
                  },
                })
              }
            >
              <option value="solid">Solid Background</option>
              <option value="gradient">Subtle Vignette Gradient</option>
              <option value="fade-in">Background Fade-In</option>
            </select>
          </label>

          <label className="settings-toggle">
            <span>Subtle ambient particles</span>
            <input
              type="checkbox"
              checked={config.background.ambientParticles}
              onChange={(e) =>
                onUpdateConfig({
                  background: {
                    ...config.background,
                    ambientParticles: e.target.checked,
                  },
                })
              }
            />
          </label>

          <label className="settings-toggle">
            <span>Arriving character glow</span>
            <input
              type="checkbox"
              checked={config.background.arrivalGlow}
              onChange={(e) =>
                onUpdateConfig({
                  background: {
                    ...config.background,
                    arrivalGlow: e.target.checked,
                  },
                })
              }
            />
          </label>
        </div>
      </details>

      {/* 6. Presets */}
      <details className="studio-section" open>
        <summary className="studio-summary">Presets</summary>
        <div className="studio-section-body">
          {customPresets.length > 0 && (
            <div className="settings-header">
              <span className="settings-note">Custom presets saved locally</span>
              <button
                type="button"
                className="settings-reset-btn"
                onClick={onRestoreBuiltins}
              >
                Restore Built-ins
              </button>
            </div>
          )}

          <div className="preset-grid">
            {builtinPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn ${activePresetId === preset.id ? 'active' : ''}`}
                onClick={() => onApplyPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {customPresets.length > 0 && (
            <div className="custom-preset-list">
              {customPresets.map((preset) => (
                <div key={preset.id} className="custom-preset-row">
                  {editingPresetId === preset.id ? (
                    <form
                      className="rename-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        onRenameCustomPreset(preset.id, editingName);
                        setEditingPresetId(null);
                      }}
                    >
                      <input
                        type="text"
                        value={editingName}
                        maxLength={40}
                        autoFocus
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => {
                          onRenameCustomPreset(preset.id, editingName);
                          setEditingPresetId(null);
                        }}
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      className={`preset-btn custom-preset-apply ${
                        activePresetId === preset.id ? 'active' : ''
                      }`}
                      onClick={() => onApplyPreset(preset.id)}
                    >
                      {preset.label}
                    </button>
                  )}
                  <button
                    type="button"
                    className="settings-reset-btn"
                    aria-label={`Rename ${preset.label}`}
                    onClick={() => {
                      setEditingPresetId(preset.id);
                      setEditingName(preset.label);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="settings-reset-btn"
                    aria-label={`Delete ${preset.label}`}
                    onClick={() => onDeleteCustomPreset(preset.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <form className="preset-save-form" onSubmit={handleSaveSubmit}>
            <input
              type="text"
              value={newPresetName}
              maxLength={40}
              placeholder="New preset name…"
              aria-label="New custom preset name"
              onChange={(e) => setNewPresetName(e.target.value)}
            />
            <button
              type="submit"
              className="settings-reset-btn"
              disabled={!newPresetName.trim()}
            >
              Save
            </button>
          </form>
        </div>
      </details>
    </aside>
  );
}
