import {
  ANIMATION_PRESETS,
  SPAWN_PATTERN_OPTIONS,
  type AnimationConfig,
  type SpawnPattern,
  type VisualEffectsConfig,
} from '../types/animation';

export interface SettingsPanelProps {
  isOpen: boolean;
  config: AnimationConfig;
  activePresetId: string;
  onApplyPreset: (presetId: string) => void;
  onUpdateConfig: (partial: Partial<AnimationConfig>) => void;
  onResetDefaults: () => void;
}

type NumericConfigKey =
  | 'gravity'
  | 'minFallSpeed'
  | 'maxFallSpeed'
  | 'spawnHeight'
  | 'horizontalDrift'
  | 'staggerDelay'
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

const SLIDER_FIELDS: SliderField[] = [
  {
    key: 'gravity',
    label: 'Gravity strength',
    min: 300,
    max: 4000,
    step: 50,
    unit: 'px/s²',
  },
  {
    key: 'minFallSpeed',
    label: 'Min falling speed',
    min: 20,
    max: 600,
    step: 10,
    unit: 'px/s',
  },
  {
    key: 'maxFallSpeed',
    label: 'Max falling speed',
    min: 300,
    max: 3500,
    step: 50,
    unit: 'px/s',
  },
  {
    key: 'spawnHeight',
    label: 'Spawn height',
    min: 40,
    max: 800,
    step: 20,
    unit: 'px',
  },
  {
    key: 'horizontalDrift',
    label: 'Horizontal drift',
    min: 0,
    max: 120,
    step: 2,
    unit: 'px',
  },
  {
    key: 'staggerDelay',
    label: 'Stagger delay',
    min: 0.1,
    max: 6.0,
    step: 0.1,
    unit: 's',
  },
  {
    key: 'totalDuration',
    label: 'Total duration',
    min: 1.5,
    max: 15.0,
    step: 0.5,
    unit: 's',
  },
  {
    key: 'speed',
    label: 'Animation speed',
    min: 0.25,
    max: 3.0,
    step: 0.05,
    unit: '×',
  },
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
  activePresetId,
  onApplyPreset,
  onUpdateConfig,
  onResetDefaults,
}: SettingsPanelProps) {
  if (!isOpen) return null;

  const activePatternMeta = SPAWN_PATTERN_OPTIONS.find(
    (opt) => opt.id === config.pattern
  );

  return (
    <aside className="settings-drawer" aria-label="Animation settings">
      <div className="settings-header">
        <h2 className="settings-title">Motion &amp; Visual Settings</h2>
        <button
          type="button"
          className="settings-reset-btn"
          onClick={onResetDefaults}
        >
          Defaults
        </button>
      </div>

      <div className="settings-section">
        <h3 className="settings-subtitle">Presets</h3>
        <div className="preset-grid">
          {ANIMATION_PRESETS.map((preset) => (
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
      </div>

      <div className="settings-section">
        <label className="settings-select">
          <span>Spawn pattern</span>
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
      </div>

      <div className="settings-sliders">
        {SLIDER_FIELDS.map((field) => {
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

      <div className="settings-section">
        <h3 className="settings-subtitle">Cinematic Effects</h3>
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

      <div className="settings-section">
        <label className="settings-toggle">
          <span>Animate invisible characters</span>
          <input
            type="checkbox"
            checked={config.includeInvisibleCharacters}
            onChange={(e) =>
              onUpdateConfig({ includeInvisibleCharacters: e.target.checked })
            }
          />
        </label>
        <p className="settings-note">
          Pure background-colored characters (#000000 on #000000) are skipped by
          default while preserving all grid row and column positions.
        </p>
      </div>
    </aside>
  );
}
