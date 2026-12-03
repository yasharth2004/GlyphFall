import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimationEngine } from '../engine/AnimationEngine';
import {
  ANIMATION_PRESETS,
  DEFAULT_ANIMATION_CONFIG,
  type AnimationConfig,
  type EngineSnapshot,
} from '../types/animation';

const INITIAL_SNAPSHOT: EngineSnapshot = {
  playbackState: 'idle',
  stageLabel: 'Empty canvas',
  elapsedTime: 0,
  totalTimelineDuration: DEFAULT_ANIMATION_CONFIG.totalDuration,
  progress: 0,
  totalParticles: 0,
  waitingCount: 0,
  fallingCount: 0,
  settlingCount: 0,
  landedCount: 0,
};

function getInitialConfig(): AnimationConfig {
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion) {
    return {
      ...DEFAULT_ANIMATION_CONFIG,
      effects: {
        motionTrails: false,
        velocityOpacity: false,
        landingHighlights: false,
        preFallDrift: false,
      },
    };
  }

  return {
    ...DEFAULT_ANIMATION_CONFIG,
    effects: { ...DEFAULT_ANIMATION_CONFIG.effects },
  };
}

export function useAnimationEngine() {
  const engineRef = useRef<AnimationEngine | null>(null);
  const [config, setConfig] = useState<AnimationConfig>(getInitialConfig);
  const [activePresetId, setActivePresetId] = useState<string>('cinematic-default');
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(INITIAL_SNAPSHOT);
  const [drawnCount, setDrawnCount] = useState<number>(0);

  if (!engineRef.current) {
    engineRef.current = new AnimationEngine();
    engineRef.current.updateConfig(config);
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

  const updateConfig = useCallback((partial: Partial<AnimationConfig>) => {
    setActivePresetId('custom');
    setConfig((prev) => ({
      ...prev,
      ...partial,
      effects: partial.effects
        ? { ...prev.effects, ...partial.effects }
        : prev.effects,
    }));
    engineRef.current?.updateConfig(partial);
  }, []);

  const applyPreset = useCallback((presetId: string) => {
    const preset = ANIMATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    setActivePresetId(preset.id);
    setConfig((prev) => {
      const next: AnimationConfig = {
        ...prev,
        ...preset.config,
        effects: preset.config.effects
          ? { ...prev.effects, ...preset.config.effects }
          : prev.effects,
      };
      engineRef.current?.updateConfig(next);
      return next;
    });
  }, []);

  const resetDefaults = useCallback(() => {
    const next = getInitialConfig();
    setActivePresetId('cinematic-default');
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
    applyPreset,
    resetDefaults,
  };
}
