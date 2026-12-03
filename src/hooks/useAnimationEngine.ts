import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimationEngine } from '../engine/AnimationEngine';
import {
  ANIMATION_PRESETS,
  DEFAULT_ANIMATION_CONFIG,
  DEFAULT_APPEARANCE_CONFIG,
  type AnimationConfig,
  type AnimationPreset,
  type EngineSnapshot,
} from '../types/animation';
import { decodeConfigFromUrl } from '../utils/configSerializer';
import {
  createCustomPreset,
  loadCustomPresets,
  saveCustomPresets,
} from '../utils/presetStorage';

const INITIAL_SNAPSHOT: EngineSnapshot = {
  playbackState: 'idle',
  stageLabel: 'Empty canvas',
  elapsedTime: 0,
  totalTimelineDuration: DEFAULT_ANIMATION_CONFIG.totalDuration,
  progress: 0,
  totalParticles: 0,
  activeRegionParticles: 0,
  waitingCount: 0,
  fallingCount: 0,
  settlingCount: 0,
  landedCount: 0,
};

function cloneConfig(cfg: AnimationConfig): AnimationConfig {
  return {
    ...cfg,
    effects: { ...cfg.effects },
    appearance: { ...cfg.appearance },
    background: { ...cfg.background },
  };
}

function getInitialConfigState(): {
  config: AnimationConfig;
  presetId: string;
  loadedFromUrl: boolean;
} {
  if (typeof window !== 'undefined') {
    const shared =
      decodeConfigFromUrl(window.location.search) ??
      decodeConfigFromUrl(window.location.hash);
    if (shared) {
      return { config: shared, presetId: 'shared', loadedFromUrl: true };
    }
  }

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion) {
    return {
      presetId: 'minimal',
      loadedFromUrl: false,
      config: {
        ...cloneConfig(DEFAULT_ANIMATION_CONFIG),
        motionStyle: 'fade',
        effects: {
          motionTrails: false,
          velocityOpacity: false,
          landingHighlights: false,
          preFallDrift: false,
        },
      },
    };
  }

  return {
    presetId: 'rain',
    loadedFromUrl: false,
    config: cloneConfig(DEFAULT_ANIMATION_CONFIG),
  };
}

export function useAnimationEngine() {
  const initialRef = useRef<ReturnType<typeof getInitialConfigState> | null>(
    null
  );
  if (!initialRef.current) {
    initialRef.current = getInitialConfigState();
  }

  const engineRef = useRef<AnimationEngine | null>(null);
  const [config, setConfig] = useState<AnimationConfig>(
    initialRef.current.config
  );
  const [activePresetId, setActivePresetId] = useState<string>(
    initialRef.current.presetId
  );
  const [customPresets, setCustomPresets] = useState<AnimationPreset[]>(() =>
    loadCustomPresets()
  );
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(INITIAL_SNAPSHOT);
  const [drawnCount, setDrawnCount] = useState<number>(0);

  if (!engineRef.current) {
    engineRef.current = new AnimationEngine();
    engineRef.current.updateConfig(initialRef.current.config);
  }

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.setListeners(
      (nextSnapshot) => setSnapshot(nextSnapshot),
      (count) => setDrawnCount(count)
    );

    return () => {
      engine.setListeners(null, null);
      engine.dispose();
    };
  }, []);

  const allPresets = useMemo(
    () => [...ANIMATION_PRESETS, ...customPresets],
    [customPresets]
  );

  const updateConfig = useCallback((partial: Partial<AnimationConfig>) => {
    setActivePresetId('custom');
    setConfig((prev) => ({
      ...prev,
      ...partial,
      effects: partial.effects
        ? { ...prev.effects, ...partial.effects }
        : prev.effects,
      appearance: partial.appearance
        ? { ...prev.appearance, ...partial.appearance }
        : prev.appearance,
      background: partial.background
        ? { ...prev.background, ...partial.background }
        : prev.background,
    }));
    engineRef.current?.updateConfig(partial);
  }, []);

  const replaceFullConfig = useCallback(
    (nextConfig: AnimationConfig, presetId = 'imported') => {
      const cloned = cloneConfig(nextConfig);
      setActivePresetId(presetId);
      setConfig(cloned);
      engineRef.current?.updateConfig(cloned);
    },
    []
  );

  const resetAppearance = useCallback(() => {
    const nextAppearance = { ...DEFAULT_APPEARANCE_CONFIG };
    updateConfig({
      appearance: nextAppearance,
      includeInvisibleCharacters: false,
      effects: {
        ...config.effects,
        landingHighlights: DEFAULT_ANIMATION_CONFIG.effects.landingHighlights,
      },
    });
  }, [updateConfig, config.effects]);

  const applyPreset = useCallback(
    (presetId: string) => {
      const preset = allPresets.find((p) => p.id === presetId);
      if (!preset) return;

      const next = cloneConfig(preset.config);
      setActivePresetId(preset.id);
      setConfig(next);
      engineRef.current?.updateConfig(next);
    },
    [allPresets]
  );

  const saveAsPreset = useCallback(
    (name: string) => {
      const created = createCustomPreset(name, config);
      setCustomPresets((prev) => {
        const next = [...prev, created];
        saveCustomPresets(next);
        return next;
      });
      setActivePresetId(created.id);
    },
    [config]
  );

  const renameCustomPreset = useCallback((id: string, newName: string) => {
    const trimmed = newName.trim().slice(0, 40);
    if (!trimmed) return;
    setCustomPresets((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, label: trimmed } : p));
      saveCustomPresets(next);
      return next;
    });
  }, []);

  const deleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveCustomPresets(next);
      return next;
    });
    setActivePresetId((curr) => (curr === id ? 'custom' : curr));
  }, []);

  const restoreBuiltinPresets = useCallback(() => {
    setCustomPresets([]);
    saveCustomPresets([]);
    const def = ANIMATION_PRESETS[1] ?? ANIMATION_PRESETS[0];
    const next = cloneConfig(def.config);
    setActivePresetId(def.id);
    setConfig(next);
    engineRef.current?.updateConfig(next);
  }, []);

  const resetDefaults = useCallback(() => {
    const next = cloneConfig(DEFAULT_ANIMATION_CONFIG);
    setActivePresetId('rain');
    setConfig(next);
    engineRef.current?.updateConfig(next);
  }, []);

  const play = useCallback(() => engineRef.current?.play(), []);
  const pause = useCallback(() => engineRef.current?.pause(), []);
  const resume = useCallback(() => engineRef.current?.resume(), []);
  const restart = useCallback(() => engineRef.current?.restart(), []);
  const reverse = useCallback(() => engineRef.current?.reverse(), []);
  const reset = useCallback(() => engineRef.current?.reset(), []);
  const seek = useCallback(
    (progress: number) => engineRef.current?.seek(progress),
    []
  );
  const skipToEnd = useCallback(() => engineRef.current?.skipToEnd(), []);

  return {
    engine: engineRef.current,
    snapshot,
    config,
    activePresetId,
    allPresets,
    loadedFromUrl: initialRef.current.loadedFromUrl,
    drawnCount,
    play,
    pause,
    resume,
    restart,
    reverse,
    reset,
    seek,
    skipToEnd,
    updateConfig,
    replaceFullConfig,
    resetAppearance,
    applyPreset,
    saveAsPreset,
    renameCustomPreset,
    deleteCustomPreset,
    restoreBuiltinPresets,
    resetDefaults,
  };
}
